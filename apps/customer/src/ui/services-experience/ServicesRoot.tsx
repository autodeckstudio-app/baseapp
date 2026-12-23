// Services landing, phase 1 design (Dec 2026). Web only: one featured card,
// five service areas with real option counts and prices, packages from the
// catalogue, how a visit works, and a way to ask. Nothing here is invented:
// counts and prices come from the live menu, and empty sources hide.
import React from "react";
import type { Service } from "@autodeck/core";
import { comboCards } from "../../lib/booking-ideas";
import { STUDIO_INFO } from "../../lib/studio-info";
import { media } from "./assets";
import type { Home, MenuService } from "./model";
import { homeSummary, summaryLine } from "./root-summary";
export { homeSummary, summaryLine } from "./root-summary";

const AREAS: Array<{ home: Home; word: string; line: string; image: string }> = [
  { home: "washing", word: "Wash", line: "Foam wash to a full inside-out clean.", image: media.washing },
  { home: "paint", word: "Protect", line: "Ceramic coating or clear paint film.", image: media.paint },
  { home: "detailing", word: "Detail", line: "Glass, wheels, leather and trim.", image: media.detailing },
  { home: "garage", word: "Repair", line: "Checks and repairs by our mechanics.", image: media.garage },
  { home: "modifications", word: "Personalise", line: "Tint, colour film and styling.", image: media.modifications },
];
const STEPS: Array<[string, string, string]> = [
  ["Book in a minute", "Pick a service, a day and a time.", "M7 3v3M17 3v3M4 8h16M5 5h14v15H5z"],
  ["Drop off, or we collect", "Ask for pickup when you book.", "M3 14l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5v4H3zM7 18v2M17 18v2"],
  ["Follow it live", "Received, in progress, checked, ready.", "M4 7h3l2-2h6l2 2h3v12H4zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"],
  ["Handover", "See the result, pay, drive away.", "M5 12l4 4 10-10"],
];
const PROMISES: Array<[string, string]> = [
  ["Price agreed before work", "M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6"],
  ["Brand warranties", "M12 3l8 3v6c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V6z"],
  ["Live updates as we work", "M4 7h3l2-2h6l2 2h3v12H4zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"],
];
const icon = (d: string, stroke = "currentColor") => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.9" aria-hidden="true"><path d={d} /></svg>;

export function ServicesRoot(p: {
  services: MenuService[];
  original: Service[];
  price: (s: MenuService) => string;
  priceOf: (s: Service) => string | null | undefined;
  carName: string | null;
  search: React.ReactNode;
  onChooseCar: () => void;
  onBrowse: (home: Home) => void;
  onOpen: (id: string) => void;
  /** What this car had before or is due for. Empty hides the section. */
  ideas?: Array<{ service: Service; reason: string }>;
  /** Search results replace the sections while a search is typed. */
  results?: React.ReactNode;
}) {
  const paint = homeSummary(p.services, p.price, "paint");
  const hasCeramic = p.services.some((s) => s.active && s.customerMenu.home === "paint");
  const combos = comboCards(p.original).slice(0, 6);
  const wa = STUDIO_INFO.whatsapp ? `https://wa.me/${STUDIO_INFO.whatsapp}?text=${encodeURIComponent("Hi AutoDeck, what does my car need? I am sending a photo.")}` : null;
  return <div className="sr">
    <div className="sr-head">
      <h1>Services</h1>
      <p>{p.carName ? <>Priced for your {p.carName} {"·"} </> : <>Add your car for exact prices {"·"} </>}<button type="button" className="sr-link" onClick={p.onChooseCar}>{p.carName ? "Change" : "Add car"}</button></p>
    </div>
    <div className="sr-search">{p.search}</div>
    {p.results ? <div className="sr-results">{p.results}</div> : <>

    {hasCeramic ? <button type="button" className="sr-feature" onClick={() => p.onBrowse("paint")} aria-label="Take a look at paint protection">
      <img src={media.ceramicHero} alt="" />
      <span className="sr-shade" />
      <span className="sr-feature-copy">
        <small>{p.carName ? `FOR YOUR ${p.carName.toUpperCase()}` : "PROTECT YOUR PAINT"}</small>
        <strong>Ceramic and paint film</strong>
        <span>Deep gloss and easier washes{paint.from ? `, from ${paint.from}` : ""}.</span>
        <em>Take a look</em>
      </span>
    </button> : null}

    {p.carName && p.ideas?.length ? <section className="sr-section" data-testid="services-for-car">
      <h2>For your {p.carName}</h2>
      {p.ideas.map(({ service, reason }) => <button type="button" key={service.id} className="sr-idea" onClick={() => p.onOpen(service.id)} aria-label={`Open ${service.name}. ${reason}`}>
        <span><strong>{service.name}</strong><span>{reason}</span></span>
        {p.priceOf(service) ? <b>{p.priceOf(service)}</b> : null}
      </button>)}
    </section> : null}

    <section className="sr-section">
      <h2>Everything we do</h2>
      {AREAS.map((a) => { const sum = homeSummary(p.services, p.price, a.home); return <button type="button" key={a.home} className="sr-area" onClick={() => p.onBrowse(a.home)} aria-label={`Browse ${a.word}`}>
        <img src={a.image} alt="" />
        <span className="sr-side-shade" />
        <span className="sr-area-copy"><strong>{a.word}</strong><span>{a.line}</span><b>{summaryLine(sum)}</b></span>
        <span className="sr-go" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.4"><path d="m9 6 6 6-6 6" /></svg></span>
      </button>; })}
    </section>

    {combos.length ? <section className="sr-section sr-bleed">
      <div className="sr-row-head"><h2>Done together</h2><span>One visit</span></div>
      <div className="sr-rail">
        {combos.map((c) => { const price = p.priceOf(c.service); return <button type="button" key={c.service.id} className="sr-combo" onClick={() => p.onOpen(c.service.id)} aria-label={`Open ${c.service.name}`}>
          <strong>{c.service.name}</strong>
          <span>{c.parts.join(" + ")}</span>
          {price ? <b>{price}</b> : null}
        </button>; })}
      </div>
    </section> : null}

    <section className="sr-section">
      <h2>How a visit works</h2>
      <ol className="sr-steps">{STEPS.map(([t, l, d]) => <li key={t}><span className="sr-step-icon">{icon(d)}</span><span><strong>{t}</strong><span>{l}</span></span></li>)}</ol>
    </section>

    <ul className="sr-promises">{PROMISES.map(([t, d]) => <li key={t}>{icon(d)}<span>{t}</span></li>)}</ul>

    <section className="sr-ask">
      <h2>Not sure what your car needs?</h2>
      <p>Send a photo. We reply with an honest suggestion.</p>
      {wa ? <a className="sr-primary" href={wa} target="_blank" rel="noreferrer">Ask on WhatsApp</a> : null}
      <button type="button" className="sr-link" onClick={() => p.onBrowse("garage")}>Or book a check-up</button>
    </section>
    </>}
  </div>;
}

export const servicesRootCSS = `
.services-experience .sr{white-space:normal;max-width:560px;margin:0 auto;padding:8px 20px 40px;display:flex;flex-direction:column;gap:32px}
.services-experience .sr h2{margin:0;font-size:24px;line-height:1.1;font-weight:800;letter-spacing:-.6px;color:var(--ink)}
.services-experience .sr-head{text-align:center;display:grid;gap:8px;padding-top:18px}
.services-experience .sr-head h1{margin:0;font-size:40px;line-height:1;font-weight:800;letter-spacing:-1.4px;color:var(--ink)}
.services-experience .sr-head p{margin:0;font-size:15px;color:var(--muted)}
.services-experience .sr-link{border:0;background:transparent;padding:0;min-height:44px;font:inherit;font-weight:600;color:var(--accent);cursor:pointer}
.services-experience .sr-search{margin-top:-14px}
.services-experience .sr-search .search-field{display:block;margin:0}
.services-experience .sr-search input{width:100%;box-sizing:border-box;min-height:50px;border-radius:25px;border:1px solid var(--line);background-color:var(--panel);padding:12px 16px 12px 44px;font-size:16px;color:var(--ink);background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' fill='none' stroke='%238E8E93' stroke-width='2' viewBox='0 0 24 24'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.5-3.5'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:16px center}
.services-experience .sr button,.services-experience .sr span{white-space:normal}
.services-experience .sr-feature,.services-experience .sr-area{position:relative;display:block;width:100%;overflow:hidden;border:0;padding:0;background:var(--raised);color:white;text-align:left;cursor:pointer}
.services-experience .sr-feature{height:300px;border-radius:30px;box-shadow:0 24px 50px rgba(0,0,0,.16)}
.services-experience .sr-feature img,.services-experience .sr-area img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.services-experience .sr-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 35%,rgba(0,0,0,.78) 100%)}
.services-experience .sr-feature-copy{position:absolute;left:22px;right:22px;bottom:22px;display:flex;flex-direction:column;gap:6px}
.services-experience .sr-feature-copy small{font-size:12px;font-weight:600;letter-spacing:2px;opacity:.85}
.services-experience .sr-feature-copy strong{font-size:28px;line-height:1.05;font-weight:800;letter-spacing:-1px}
.services-experience .sr-feature-copy span{font-size:14px;opacity:.88}
.services-experience .sr-feature-copy em{font-style:normal;margin-top:8px;align-self:flex-start;min-height:40px;padding:0 18px;border-radius:20px;background:white;color:black;display:flex;align-items:center;font-size:14px;font-weight:600}
.services-experience .sr-section{display:flex;flex-direction:column;gap:14px}
.services-experience .sr-idea{width:100%;min-height:72px;border:0;border-radius:24px;background:var(--panel);padding:16px 18px;display:flex;align-items:center;justify-content:space-between;gap:14px;text-align:left;color:var(--ink);cursor:pointer}
.services-experience .sr-idea>span{display:flex;flex-direction:column;gap:3px;min-width:0}
.services-experience .sr-idea strong{font-size:16px;font-weight:600}
.services-experience .sr-idea span span{font-size:13px;color:var(--muted)}
.services-experience .sr-idea b{flex:none;font-size:16px;font-weight:700}
.services-experience .sr-area{height:170px;border-radius:28px}
.services-experience .sr-side-shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.72) 0%,rgba(0,0,0,.15) 72%)}
.services-experience .sr-area-copy{position:absolute;left:22px;top:0;bottom:0;max-width:220px;display:flex;flex-direction:column;justify-content:center;gap:6px}
.services-experience .sr-area-copy strong{font-size:30px;line-height:1;font-weight:800;letter-spacing:-1px}
.services-experience .sr-area-copy span{font-size:14px;line-height:1.35;opacity:.9}
.services-experience .sr-area-copy b{font-size:13px;font-weight:600;margin-top:4px}
.services-experience .sr-go{position:absolute;right:18px;bottom:18px;width:40px;height:40px;border-radius:20px;background:rgba(255,255,255,.22);backdrop-filter:blur(14px);display:flex;align-items:center;justify-content:center}
.services-experience .sr-bleed{margin:0 -20px}
.services-experience .sr-row-head{display:flex;justify-content:space-between;align-items:baseline;padding:0 20px}
.services-experience .sr-row-head span{font-size:14px;color:var(--muted)}
.services-experience .sr-rail{display:flex;gap:12px;overflow-x:auto;padding:0 20px 6px;scrollbar-width:none}
.services-experience .sr-rail::-webkit-scrollbar{display:none}
.services-experience .sr-combo{flex:none;width:250px;border-radius:26px;border:0;background:var(--panel);padding:18px;display:flex;flex-direction:column;gap:10px;text-align:left;color:var(--ink);cursor:pointer}
.services-experience .sr-combo strong{font-size:17px;font-weight:600}
.services-experience .sr-combo span{font-size:13px;line-height:1.4;color:var(--muted);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.services-experience .sr-combo b{font-size:20px;font-weight:800;letter-spacing:-.5px;margin-top:auto}
.services-experience .sr-steps{list-style:none;margin:0;padding:8px 18px;border-radius:28px;background:var(--panel)}
.services-experience .sr-steps li{display:flex;align-items:center;gap:14px;padding:14px 0;border-top:1px solid var(--line)}
.services-experience .sr-steps li:first-child{border-top:0}
.services-experience .sr-steps li>span:last-child{display:flex;flex-direction:column;gap:2px}
.services-experience .sr-steps strong{font-size:16px;font-weight:600;color:var(--ink)}
.services-experience .sr-steps li>span:last-child>span{font-size:13px;color:var(--muted)}
.services-experience .sr-step-icon{flex:none;width:44px;height:44px;border-radius:22px;background:var(--accent-soft,rgba(229,100,15,.12));color:var(--accent);display:flex;align-items:center;justify-content:center}
.services-experience .sr-promises{list-style:none;margin:-8px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.services-experience .sr-promises li{border-radius:22px;background:var(--panel);padding:16px 8px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;color:var(--ink);font-size:13px;font-weight:600;line-height:1.3}
.services-experience .sr-ask{border-radius:30px;padding:24px;border:1px solid var(--line);background:var(--panel);display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}
.services-experience .sr-ask p{margin:0;font-size:15px;line-height:1.45;color:var(--muted)}
.services-experience .sr-primary{margin-top:8px;width:100%;min-height:52px;border-radius:26px;background:var(--ink);color:var(--bg);font-size:16px;font-weight:600;display:flex;align-items:center;justify-content:center;text-decoration:none}
@media(min-width:760px){.services-experience .sr{max-width:720px}}
`;
