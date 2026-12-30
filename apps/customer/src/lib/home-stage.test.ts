import { describe, expect, it } from "vitest";
import { PAY_TO_KEEP, dayWords, homeStage, waitsForPay, type HomeStageInput } from "./home-stage";

const base: HomeStageInput = { hasCar: true, event: null, headline: "Creta is due a wash", need: true, book: "Book a wash, ₹900", shine: null, directions: true };
const event = (over: Partial<NonNullable<HomeStageInput["event"]>>) => homeStage({ ...base, event: { kicker: "Live now", title: "Working on it", detail: "Since 4 pm", ...over } });

describe("the scene on Home", () => {
  it("asks for the payment while an unpaid time is only held, and for nothing else", () => {
    const b = { status: "PENDING", payMode: "online", paymentStatus: "unpaid" } as const;
    expect([waitsForPay(b), waitsForPay({ ...b, payMode: "studio" }), waitsForPay({ ...b, status: "CONFIRMED" }), waitsForPay({ ...b, paymentStatus: "partial" })]).toEqual([true, false, false, false]);
    const s = event({ kicker: "Next visit", detail: PAY_TO_KEEP });
    expect([s.title, s.main]).toEqual(["Pay to keep your time", { label: "Pay now", act: "event" }]);
  });
  it("asks for a car first, and still lets people look around", () => {
    const s = homeStage({ ...base, hasCar: false });
    expect(s.main).toEqual({ label: "Add your car", act: "addCar" });
    expect(s.other?.act).toBe("services");
    expect(s.tags).toBe(false);
  });
  it("offers the wash the car is due for, with the real price in the button", () => {
    const s = homeStage(base);
    expect(s.title).toBe("Creta is due a wash");
    expect(s.main).toEqual({ label: "Book a wash, ₹900", act: "book" });
    expect(s.tags).toBe(true);
  });
  it("shows minutes only in the last two hours, else the stage in words", () => {
    expect(event({ minutes: 67 }).title).toBe("67 min to go");
    for (const minutes of [null, 0, 121]) expect(event({ minutes }).title).toBe("Working on it");
  });
  it("keeps the car covered until the customer opens a finished visit", () => {
    const s = event({ done: true });
    expect([s.picture, s.title, s.main?.act]).toEqual(["covered", "It is ready", "event"]);
  });
  it("never says see you for a visit the studio has not confirmed", () => {
    expect(event({ kicker: "Next visit", detail: "Waiting for the studio to confirm", day: "tomorrow" }).title).toBe("Not confirmed yet");
    expect(event({ kicker: "Next visit", detail: "Confirmed", day: "tomorrow" }).title).toBe("See you tomorrow");
  });
  it("puts a yes and a bill in front of everything else", () => {
    expect(event({ kicker: "Needs your OK", title: "Your price is ready" })).toMatchObject({ title: "We need your yes", sub: "Your price is ready", main: { act: "event" } });
    expect(event({ kicker: "Payment due" })).toMatchObject({ title: "Your bill is ready", main: { act: "event" } });
  });
});

describe("dayWords", () => {
  it("speaks about a date the way people do", () => {
    expect(dayWords("2026-12-24", "2026-12-24")).toBe("today");
    expect(dayWords("2026-12-25", "2026-12-24")).toBe("tomorrow");
    expect(dayWords("2026-12-28", "2026-12-24")).toBe("on Monday");
    expect(dayWords("2027-01-06", "2026-12-24")).toBe("on 6 January");
  });
});
