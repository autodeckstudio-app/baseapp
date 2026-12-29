// Stands in for Razorpay's server in the browser tests, inside the functions emulator only.
//
// Loaded with NODE_OPTIONS=--require by `pnpm qa:journeys` (scripts/qa.mjs). Our own code runs
// unchanged: it creates an order, and checks the signature the payment window hands back. Only the
// answers Razorpay itself would send come from here. It does nothing outside the functions emulator,
// and nothing for a project whose id does not start with "demo-".
//
// The payment window (checkout.js) is stood in for by qa/e2e/journey-kit.ts.
const { createHash } = require("node:crypto");

const HOST = "https://api.razorpay.com/v1";
const on = process.env.FUNCTIONS_EMULATOR === "true" && /^demo-/.test(process.env.GCLOUD_PROJECT ?? "");

if (on) {
  const real = globalThis.fetch;
  const answer = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const id = (kind, from) => `${kind}_${createHash("sha256").update(from).digest("hex").slice(0, 14)}`;
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith(HOST)) return real(input, init);
    const path = url.slice(HOST.length);
    const body = init.body ? JSON.parse(String(init.body)) : {};
    if (init.method === "POST" && path === "/orders") return answer({ id: id("order", body.receipt), amount: body.amount, currency: body.currency, receipt: body.receipt, status: "created" });
    if (path.startsWith("/orders?receipt=")) return answer({ items: [] });
    if (/^\/orders\/[^/]+\/payments$/.test(path)) return answer({ items: [] });
    // Anything else is a call these tests did not plan for: fail loudly, never reach the real service.
    console.error(`razorpay-stand-in: no answer for ${init.method ?? "GET"} ${path.split("?")[0]}`);
    return answer({ error: { description: "Not part of the browser tests." } }, 501);
  };
}
