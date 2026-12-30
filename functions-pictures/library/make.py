"""One real photo of a car becomes that car in every paint it is sold in. See README.md.

  python make.py <folder of cut-outs> <folder with sam-encoder.onnx and sam-decoder.onnx> [id ...]
"""
import json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image

HERE = Path(__file__).parent
REPO = HERE.parent.parent
OUT = REPO / "apps/customer/public/cars/real"
# Paint in good light, linear RGB.
PAINT = {
    "white": (.80, .81, .82), "silver": (.42, .44, .46), "grey": (.105, .112, .122), "black": (.010, .010, .012), "red": (.40, .012, .018),
    "blue": (.018, .060, .26), "green": (.030, .075, .048), "brown": (.095, .040, .022), "orange": (.62, .11, .010), "gold": (.42, .31, .13),
}
linear = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
screen = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.clip(v, 0, None) ** (1 / 2.4) - .055)
soften = lambda o: np.where(o > .8, .8 + (1 - np.exp(-(o - .8) / .2)) * .2, o)


class Parts:
    """Finds the parts that are never painted (glass, wheels, lamps, the plate) from points picked by eye, on a 1000 x 750 view."""
    def __init__(self, folder):
        import onnxruntime as ort
        self.enc, self.dec = (ort.InferenceSession(str(Path(folder) / f"sam-{n}.onnx"), providers=["CPUExecutionProvider"]) for n in ("encoder", "decoder"))

    def find(self, a, groups):
        alpha = a[..., 3:] / 255
        rgb, (h, w) = a[..., :3] * alpha + 128 * (1 - alpha), a.shape[:2]
        s = min(1024 / w, 684 / h)
        to = np.array([[s, 0, 0], [0, s, 0]], np.float32)
        x = cv2.warpAffine(rgb.astype(np.float32), to, (1024, 684), flags=cv2.INTER_LINEAR)
        e = self.enc.run(None, {self.enc.get_inputs()[0].name: x})[0]
        back = np.linalg.inv(np.vstack([to, [0, 0, 1]]))[:2].astype(np.float32)
        out = np.zeros((h, w), np.float32)
        for g in groups:
            if isinstance(g, dict):
                cv2.fillPoly(out, [np.array([[x * w / 1000, y * h / 750] for x, y in g["shape"]], np.int32)], 1)
                continue
            points = [(p[0] * w / 1000 * s, p[1] * h / 750 * s) for p in g] + [(0, 0)]
            labels = [p[2] if len(p) > 2 else 1 for p in g] + [-1]
            m = self.dec.run(None, {
                "image_embeddings": e, "point_coords": np.array([points], np.float32), "point_labels": np.array([labels], np.float32),
                "mask_input": np.zeros((1, 1, 256, 256), np.float32), "has_mask_input": np.zeros(1, np.float32), "orig_im_size": np.array([684, 1024], np.float32)})[0][0, 0]
            if (m > 0).mean() > .13:
                print("  too much, left out:", g)
                continue
            out = np.maximum(out, cv2.warpAffine(m.astype(np.float32), back, (w, h), borderValue=-9) > 0)
        return cv2.GaussianBlur(cv2.dilate(out, np.ones((3, 3))), (0, 0), .8)


def from_red(a, name, keep, _):
    """A red or orange car: every pixel is its paint in some light, plus a colourless reflection on top. Swap the paint, keep the reflection."""
    c, seen = linear(a[..., :3] / 255.), a[..., 3] > 200
    light = c.mean(-1, keepdims=True)
    hue = c - light
    n = np.linalg.norm(hue, axis=-1)
    m = seen & (n / (light[..., 0] * 2 + .02) > .35) & (keep < .05)
    d = (hue * (n * m)[..., None]).sum((0, 1))
    d /= np.linalg.norm(d)
    for _ in range(4):
        same = m & ((hue @ d) / (n + 1e-6) > .93)
        d = (hue * (n * same)[..., None]).sum((0, 1))
        d /= np.linalg.norm(d)
    k = hue @ d
    t = np.percentile(k[same], 85)
    was = np.median(c[same & (k > t * .85) & (k < t * 1.15)], 0)
    p = was - was.mean()
    k = hue @ (p / np.linalg.norm(p))
    own = np.clip((k / (n + 1e-6) - .80) / .12, 0, 1) * np.clip((n / (light[..., 0] + .01) - .10) / .15, 0, 1)
    own = cv2.GaussianBlur(own.astype(np.float32), (0, 0), .8) * (1 - keep)
    shade = np.clip(k, 0, None) / np.linalg.norm(p) * own
    rest = c - shade[..., None] * was
    rest = rest * (1 - own[..., None]) + rest.mean(-1, keepdims=True) * own[..., None]
    shade = np.where(shade > 1, 1 + (shade - 1) * .35, shade)
    if name in ("white", "silver", "gold"):
        shade = shade ** .75
    return soften(shade[..., None] * np.array(PAINT[name]) + np.clip(rest, 0, None)) * (own > .004)[..., None] + c * (own <= .004)[..., None]


def from_white(a, name, keep, dark):
    """A white car: the paint is what is left once glass, wheels and lamps are kept out and dark trim is passed over."""
    c = linear(a[..., :3] / 255.)
    light = c.mean(-1)
    full = np.percentile(light[(a[..., 3] > 200) & (keep < .05) & (light > .15)], 70)
    shade = light / full
    own = np.clip((shade - dark) / (dark + .04), 0, 1) * (1 - keep) * (1 - np.clip((np.abs(c - light[..., None]).max(-1) / (light + .02) - .8) / .3, 0, 1))
    own = cv2.GaussianBlur(own.astype(np.float32), (0, 0), .7)[..., None]
    lit = np.minimum(shade, 1.12)[..., None]
    o = lit * (np.array(PAINT[name]) + (.012 if name in ("black", "grey") else 0)) + (np.maximum(shade - 1.12, 0) * full * .8)[..., None]
    return soften(o) * own + c * (1 - own)


def picture(a, name, how, keep, dark=.12):
    if how == name:
        return Image.fromarray(a.astype("uint8"), "RGBA")
    r = a.copy()
    r[..., :3] = np.clip(screen({"red": from_red, "white": from_white}[how](a, name, keep, dark)), 0, 1) * 255
    return Image.fromarray(r.round().astype("uint8"), "RGBA")


def write_lists(cars):
    rows = "".join("  %s,\n" % json.dumps([c["id"], c["make"], "|".join(c["models"]), c["from"], c.get("to", 0), " ".join(c["paints"])], ensure_ascii=False) for c in sorted(cars, key=lambda c: c["id"]))
    (REPO / "packages/core/src/car-library-list.ts").write_text("// Written by functions-pictures/library/make.py from cars.json. Do not edit by hand.\n"
        "export const library: ReadonlyArray<readonly [id: string, make: string, models: string, from: number, to: number, paints: string]> = [\n" + rows + "];\n")
    named = [c for c in cars if c["photo"].get("page")]
    (REPO / "apps/site/src/data/car-photos.json").write_text(json.dumps([{"car": c["make"] + " " + c["models"][0], **c["photo"]} for c in sorted(named, key=lambda c: c["id"])], ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    cars = json.loads((HERE / "cars.json").read_text())
    if len(sys.argv) > 2:
        cuts, parts, only = Path(sys.argv[1]), Parts(sys.argv[2]), sys.argv[3:]
        for c in cars:
            f = cuts / f"{c['id']}.webp"
            if not f.exists() or (only and c["id"] not in only):
                continue
            a = np.asarray(Image.open(f).convert("RGBA")).astype(float)
            keep = parts.find(a, c.get("keep", []))
            for p in c["paints"]:
                whole = picture(a, p, c["how"], keep, c.get("dark", .12))
                whole.resize((1000, 750), Image.LANCZOS).save(OUT / f"{c['id']}-{p}.webp", quality=76, alpha_quality=75, method=6)
                small = whole.crop(whole.getchannel("A").point(lambda v: 255 if v > 200 else 0).getbbox())
                small.thumbnail((240, 160))
                small.save(OUT / f"{c['id']}-{p}-s.webp", quality=78, method=6)
            print(c["id"], *c["paints"], sum(x.stat().st_size for x in OUT.glob(c["id"] + "-*.webp")) // 1024, "KB")
    write_lists(cars)
