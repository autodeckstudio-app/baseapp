// Services landing, phase 1 design (Dec 2026). Web only: one featured card,
// five service areas with real option counts and prices, packages from the
// catalogue, how a visit works, and a way to ask. Nothing here is invented:
// counts and prices come from the live menu, and empty sources hide.
import React from "react";
import type { Service } from "@autodeck/core";
import { comboCards } from "../../lib/booking-ideas";
import { STUDIO_INFO } from "../../lib/studio-info";
import { media, toolsObject } from "./assets";
import type { Home, MenuService } from "./model";
import { homeSummary, summaryLine } from "./root-summary";
export { homeSummary, summaryLine } from "./root-summary";

const AREAS: Array<{ home: Home; word: string; line: string; image: string }> = [
  { home: "washing", word: "Wash", line: "Foam wash to a full inside-out clean.", image: media.washing },
  { home: "paint", word: "Protect", line: "Ceramic coating or clear paint film.", image: media.paint },
  { home: "detailing", word: "Detail", line: "Glass, wheels, leather and trim.", image: media.detailing },
  { home: "garage", word: "Repair", line: "Checks and repairs by our mechanics.", image: media.garage },
  { home: "modifications", word: "Modifications", line: "Tint, colour film and styling.", image: media.modifications },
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
      <img src={toolsObject} alt="" />
      <div><h1>Services</h1><p>{p.carName ? `Prices for your ${p.carName}` : "Add your car for exact prices"}</p></div>
      <button type="button" className="sr-pill" onClick={p.onChooseCar} aria-label={p.carName ? "Change car" : "Add car"}>{p.carName ? "Change" : "Add car"}</button>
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
      </span>
    </button> : null}

    {p.carName && p.ideas?.length ? <section className="sr-section" data-testid="services-for-car">
      <h2>For your {p.carName}</h2>
      <div className="sr-list">{p.ideas.map(({ service, reason }) => <button type="button" key={service.id} className="sr-idea" onClick={() => p.onOpen(service.id)} aria-label={`Open ${service.name}. ${reason}`}>
        <span><strong>{service.name}</strong><span>{reason}</span></span>
        {p.priceOf(service) ? <b>{p.priceOf(service)}</b> : null}
      </button>)}</div>
    </section> : null}

    <section className="sr-section">
      <h2>Everything we do</h2>
      <div className="sr-list">{AREAS.map((a) => { const sum = homeSummary(p.services, p.price, a.home); return <button type="button" key={a.home} className="sr-area" onClick={() => p.onBrowse(a.home)} aria-label={`Browse ${a.word}`}>
        <img src={a.image} alt="" />
        <span className="sr-area-copy"><strong>{a.word}</strong><span>{a.line}</span></span>
        <b>{sum.from ? `from ${sum.from}` : "Quote"}</b>
      </button>; })}</div>
    </section>

    {combos.length ? <section className="sr-section">
      <div className="sr-row-head"><h2>Done together</h2><span>One visit</span></div>
        <div className="sr-list">{combos.map((c) => { const price = p.priceOf(c.service); return <button type="button" key={c.service.id} className="sr-combo" onClick={() => p.onOpen(c.service.id)} aria-label={`Open ${c.service.name}`}>
          <span><strong>{c.service.name}</strong><span>{c.parts.join(" + ")}</span></span>
          {price ? <b>{price}</b> : null}
        </button>; })}</div>
    </section> : null}

    <section className="sr-section">
      <h2>How a visit works</h2>
      <ol className="sr-steps">{STEPS.map(([t, l, d]) => <li key={t}><span className="sr-step-icon">{icon(d)}</span><span><strong>{t}</strong><span>{l}</span></span></li>)}</ol>
    </section>

    <ul className="sr-promises">{PROMISES.map(([t, d]) => <li key={t}>{icon(d)}<span>{t}</span></li>)}</ul>

    <section className="sr-ask">
      <h2>Not sure what your car needs?</h2>
      <p>Send a photo. We reply with an honest suggestion.</p>
      <div>{wa ? <a className="sr-primary" href={wa} target="_blank" rel="noreferrer">Ask on WhatsApp</a> : null}
      <button type="button" className="sr-link" onClick={() => p.onBrowse("garage")}>Book a check-up</button></div>
    </section>
    </>}
  </div>;
}

export const servicesRootCSS = `
.services-experience .sr{white-space:normal;max-width:560px;margin:0 auto;padding:8px 20px 24px;display:flex;flex-direction:column;gap:24px}
.services-experience .sr h2{margin:0;font-size:17px;line-height:22px;font-weight:700;letter-spacing:-.4px;color:var(--ink)}
.services-experience .sr-head{display:flex;align-items:center;gap:12px;min-height:44px}
.services-experience .sr-head>img{flex:none;width:44px;height:44px;object-fit:contain}
.services-experience .sr-head>div{flex:1;min-width:0;display:grid;gap:1px}
.services-experience .sr-head h1{margin:0;font-size:20px;line-height:26px;font-weight:800;letter-spacing:-.6px;color:var(--ink)}
.services-experience .sr-head p{margin:0;font-size:13px;line-height:18px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.services-experience .sr-pill{flex:none;min-height:44px;padding:0;border:0;background:transparent;font-size:14px;font-weight:600;color:var(--accent)}
.services-experience .sr-link{border:0;background:transparent;padding:0;min-height:44px;font:inherit;font-size:14px;font-weight:600;color:var(--accent);cursor:pointer}
.services-experience .sr-search{margin-top:-12px}
.services-experience .sr-search .search-field{display:block;margin:0}
.services-experience .sr-search input{width:100%;box-sizing:border-box;height:44px;min-height:44px;border-radius:22px;border:0;background-color:var(--panel);padding:0 16px 0 40px;font-size:16px;color:var(--ink);background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%238E8E93' stroke-width='2' viewBox='0 0 24 24'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.5-3.5'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:14px center}
.services-experience .sr button,.services-experience .sr span{white-space:normal}
.services-experience .sr-feature{position:relative;display:block;width:100%;height:112px;overflow:hidden;border:0;border-radius:16px;padding:0;background:var(--raised);color:white;text-align:left;cursor:pointer}
.services-experience .sr-feature img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.services-experience .sr-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 20%,rgba(0,0,0,.8) 100%)}
.services-experience .sr-feature-copy{position:absolute;left:14px;right:14px;bottom:12px;display:flex;flex-direction:column;gap:1px}
.services-experience .sr-feature-copy small{font-size:12px;line-height:16px;font-weight:600;letter-spacing:1px;opacity:.85}
.services-experience .sr-feature-copy strong{font-size:18px;line-height:24px;font-weight:800;letter-spacing:-.5px}
.services-experience .sr-feature-copy span{font-size:13px;line-height:18px;opacity:.88}
.services-experience .sr-section{display:flex;flex-direction:column;gap:8px}
.services-experience .sr-list{border:1px solid var(--line);border-radius:16px;background:var(--panel);padding:0 12px;overflow:hidden}
.services-experience .sr-area,.services-experience .sr-idea,.services-experience .sr-combo{width:100%;min-height:60px;border:0;border-bottom:1px solid var(--line);background:transparent;padding:6px 0;display:flex;align-items:center;gap:12px;text-align:left;color:var(--ink);cursor:pointer}
.services-experience .sr-idea,.services-experience .sr-combo{min-height:52px}
.services-experience .sr-list>button:last-child{border-bottom:0}
.services-experience .sr-area img{flex:none;width:64px;height:48px;border-radius:12px;object-fit:cover}
.services-experience .sr-area>span,.services-experience .sr-idea>span,.services-experience .sr-combo>span{flex:1;min-width:0;display:grid}
.services-experience .sr-area strong,.services-experience .sr-idea strong,.services-experience .sr-combo strong{font-size:15px;line-height:20px;font-weight:600;letter-spacing:-.1px}
.services-experience .sr-area span span,.services-experience .sr-idea span span,.services-experience .sr-combo span span{font-size:13px;line-height:18px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.services-experience .sr-area b,.services-experience .sr-idea b,.services-experience .sr-combo b{flex:none;font-size:13px;line-height:18px;font-weight:600;white-space:nowrap}
.services-experience .sr-row-head{display:flex;justify-content:space-between;align-items:baseline}
.services-experience .sr-row-head span{font-size:13px;color:var(--muted)}
.services-experience .sr-steps{list-style:none;margin:0;padding:4px 12px;border:1px solid var(--line);border-radius:16px;background:var(--panel)}
.services-experience .sr-steps li{display:flex;align-items:center;gap:12px;min-height:48px;padding:4px 0}
.services-experience .sr-steps li+li{border-top:1px solid var(--line)}
.services-experience .sr-steps li>span:last-child{flex:1;min-width:0;display:grid}
.services-experience .sr-steps strong{font-size:14px;line-height:19px;font-weight:600;color:var(--ink)}
.services-experience .sr .sr-steps li>span:last-child>span{font-size:13px;line-height:18px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.services-experience .sr-step-icon{flex:none;width:32px;height:32px;color:var(--accent);display:flex;align-items:center;justify-content:center}
.services-experience .sr-promises{list-style:none;margin:0;padding:12px 0;border:1px solid var(--line);border-radius:16px;background:var(--panel);display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.services-experience .sr-promises li+li{border-left:1px solid var(--line)}
.services-experience .sr-promises li{padding:0 6px;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;color:var(--ink);font-size:12px;line-height:16px;font-weight:500}
.services-experience .sr-ask{display:grid;gap:2px;border:1px solid var(--line);border-radius:16px;background:var(--panel);padding:14px}
.services-experience .sr-ask p{margin:0;font-size:13px;line-height:18px;color:var(--muted)}
.services-experience .sr-ask>div{display:flex;align-items:center;gap:20px;margin-top:8px}
.services-experience .sr-primary{min-height:44px;padding:0 18px;border-radius:22px;background:var(--ink);color:var(--bg);font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:center;text-decoration:none}
@media(min-width:760px){.services-experience .sr{max-width:720px}}
`;
