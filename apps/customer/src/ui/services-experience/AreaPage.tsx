// Every service area opens the same way (Dec 2026): a photo with the name, one row of filters, then every option
// as a row that can be compared at a glance. Protection adds three picks and a choice of brand, because its menu is long.
import React from "react";
import { areaMedia } from "./area-assets";
import { media } from "./assets";
import { brandLogoURL } from "../../lib/choice-media-web";
import { displayBrand } from "./display-labels";
import { alternatives, protection, type Home, type MenuService, type Tier } from "./model";
import { areaTitles, brandsOf, groupFor, ladder, paintTitles, type AreaGroup, type Paint } from "./area-page";
import { homeSummary, summaryLine } from "./root-summary";

type Row = (s: MenuService, opts?: { tier?: Tier | undefined; contextFamily?: string; showBrand?: boolean }) => React.ReactNode;

const familyMedia: Record<string, string> = {
  "Exterior wash": media.washing, "Interior cleaning": media.interior, "Complete wash": media.complete,
  Ceramic: media.ceramicHero, PPF: media.paint, PPS: media.pps,
  "Colour PPF": media.colour, Wraps: media.wraps, "Window tint": media.tint, ...areaMedia,
};
const LADDER_HOMES: Home[] = ["washing", "paint"];
/** A list this short needs no brand step. */
const SHORT_LIST = 5;

export function AreaPage({ home, services, groups, groupId, brand, price, row, onGroup, onBrand, onCompare, onCompareTypes, checkup, extras }: {
  home: Home; services: MenuService[]; groups: AreaGroup[]; groupId: string | null; brand: string;
  price: (s: MenuService) => string; row: Row; onGroup: (group: AreaGroup | null) => void; onBrand: (brand: string) => void;
  onCompare: (service: MenuService) => void; onCompareTypes: () => void;
  checkup?: { price: string | null; onBook: () => void } | undefined; extras?: React.ReactNode;
}) {
  const paint = home === "paint";
  const group = groups.find((g) => g.id === groupId) ?? (paint ? groupFor(groups, "Ceramic") ?? groups[0] ?? null : null);
  const kind = paint && group && group.id in protection ? (group.id as Paint) : null;
  const shown = group ? [group] : groups;
  const sum = homeSummary(services, price, home);
  const title = kind ? paintTitles[kind] : group && group.id !== "more" ? group.label : areaTitles[home].title;
  const compare = (list: MenuService[], first?: MenuService) => {
    const seed = first ?? list.find((s) => alternatives(services, s).length > 1);
    return seed && alternatives(services, seed).length > 1 ? <button type="button" className="ap-link" onClick={() => onCompare(seed)} aria-label={`Compare ${seed.customerMenu.family}`}>Compare</button> : null;
  };
  const head = (text: string, extra?: React.ReactNode) => <div className="ap-head"><h2>{text}</h2>{extra}</div>;
  return <div className="ap">
    <section className="ap-hero">
      <img key={title} src={(group && familyMedia[group.families[0]!]) || media[home]} alt="" />
      <span className="ap-shade" />
      <div><h1>{title}</h1><p>{group && !kind ? `${group.services.length} ${group.services.length === 1 ? "option" : "options"}` : kind ? protection[kind].line : summaryLine(sum)}</p></div>
    </section>
    {groups.length > 1 ? <div className="ap-chips" role="group" aria-label="Filter">
      {paint ? null : <button type="button" aria-pressed={!group} aria-label="Show all" onClick={() => onGroup(null)}>All</button>}
      {groups.map((g) => <button type="button" key={g.id} aria-pressed={g.id === group?.id} aria-label={`Show ${g.label}`} onClick={() => onGroup(g)}>{g.label}</button>)}
    </div> : null}
    {kind ? <button type="button" className="ap-ask" onClick={onCompareTypes}><span><strong>Not sure which one?</strong><span>Ceramic, film and spray</span></span><i>Compare types</i></button> : null}
    {checkup ? <button type="button" className="ap-ask" onClick={checkup.onBook}><span><strong>Not sure what to fix?</strong><span>We check, then quote.</span></span><i>{checkup.price ? `Check-up · ${checkup.price}` : "Ask the studio"}</i></button> : null}
    {shown.map((g) => paint ? <PaintGroup key={g.id} group={g} brand={brand} row={row} head={head} compare={compare} onBrand={onBrand} care={kind ? protection[kind].care : null} />
      : <section className="ap-section" key={g.id}>
        {head(g.label, compare(g.services))}
        <div className="ap-list">{((tiers) => g.services.map((s) => row(s, { tier: tiers?.get(s.id) === "Recommended" ? "Recommended" : undefined })))(LADDER_HOMES.includes(home) ? ladder(g.services) : null)}</div>
        {g.note ? <p className="ap-note">{g.note}</p> : null}
      </section>)}
    {extras}
    <p className="ap-note">Photos are illustrations, not your car or our past work.</p>
  </div>;
}

function PaintGroup({ group, brand, row, head, compare, onBrand, care }: { group: AreaGroup; brand: string; row: Row; head: (text: string, extra?: React.ReactNode) => React.ReactNode; compare: (list: MenuService[], first?: MenuService) => React.ReactNode; onBrand: (brand: string) => void; care: string | null }) {
  const list = group.id === "PPF" ? group.services.filter((s) => s.comparisonScope === "full_body") : group.services;
  const tiers = ladder(list), picks = list.filter((s) => tiers.has(s.id)).sort((a, b) => a.basePrice - b.basePrice);
  const long = list.length > SHORT_LIST, brands = brandsOf(list), family = group.families[0]!;
  const chosen = list.filter((s) => displayBrand(s) === brand);
  return <>
    {long && picks.length ? <section className="ap-section">{head("Start here", compare(list, picks[1]))}<div className="ap-list">{picks.map((s) => row(s, { tier: tiers.get(s.id), contextFamily: family }))}</div></section> : null}
    {long ? <section className="ap-section" id="ap-brands">
      {head("Choose by brand")}
      <div className="ap-brands">{brands.map((b) => {
        const mark = b === "AutoDeck" ? null : brandLogoURL(b);
        return <button type="button" key={b} aria-pressed={b === brand} aria-label={`Show ${b} products`} onClick={() => onBrand(b === brand ? "" : b)}>
          {mark ? <span style={{ background: mark.background }}><img src={mark.logo} alt="" /></span> : <span>{b}</span>}
          <small>{b}</small>
        </button>;
      })}</div>
      {chosen.length ? <div className="ap-list">{chosen.map((s) => row(s, { contextFamily: family, showBrand: false }))}</div> : null}
    </section> : list.length ? <section className="ap-section">{head(`${list.length} ${list.length === 1 ? "option" : "options"}`, compare(list))}<div className="ap-list">{list.map((s) => row(s, { contextFamily: family }))}</div></section> : null}
    {care ? <details className="ap-care"><summary>Looking after it</summary><p>{care}</p><p>We confirm stock and warranty with you before booking.</p></details> : null}
  </>;
}

export const areaPageCSS = `
.services-experience .app{position:relative}
.services-experience main{padding-bottom:calc(116px + env(safe-area-inset-bottom,0px))}
.services-experience .has-bar main{padding-bottom:calc(188px + env(safe-area-inset-bottom,0px))}
.services-experience .ap-nav{position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:6px;padding:0 20px;background:var(--bg)}
.services-experience .ap-nav>nav{flex:1;min-width:0}
.services-experience .ap-back{flex:none;width:36px;height:44px;padding:0;margin-left:-8px;display:grid;place-items:center;color:var(--ink)}
.services-experience .ap{white-space:normal;max-width:720px;margin:0 auto;padding:8px 20px 0;display:flex;flex-direction:column;gap:22px}
.services-experience .ap button,.services-experience .ap span{white-space:normal}
.services-experience .ap-hero{position:relative;overflow:hidden;height:96px;border-radius:16px;background:var(--raised);color:white}
.services-experience .ap-hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.services-experience .ap-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,10,12,0) 25%,rgba(10,10,12,.55) 62%,rgba(10,10,12,.92) 100%)}
.services-experience .ap-hero>div{position:absolute;left:14px;right:14px;bottom:10px;display:grid;gap:1px}
.services-experience .ap-hero h1{font-size:20px;line-height:26px;font-weight:800;letter-spacing:-.6px;color:white}
.services-experience .ap-hero p{font-size:13px;line-height:18px;color:rgba(255,255,255,.88);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.services-experience .ap-hero b{font-size:13px;line-height:18px;font-weight:600}
.services-experience .ap-chips{display:flex;gap:8px;margin:-14px -20px -10px;padding:0 20px;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}
.services-experience .ap-chips::-webkit-scrollbar{display:none}
.services-experience .ap-chips button{flex:none;min-height:44px;padding:0 2px;margin-right:12px;background:transparent;color:var(--muted);font-size:14px;font-weight:500;white-space:nowrap}
.services-experience .ap-chips button[aria-pressed=true]{color:var(--ink);font-weight:700;box-shadow:inset 0 -2px 0 var(--accent)}
.services-experience .ap-ask{width:100%;min-height:56px;padding:8px 12px;border:1px solid var(--line);border-radius:16px;background:var(--panel);display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;color:var(--ink)}
.services-experience .ap-ask>span{min-width:0;display:grid}
.services-experience .ap-ask strong{font-size:14px;line-height:19px;font-weight:600}
.services-experience .ap-ask>span>span{font-size:13px;line-height:18px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.services-experience .ap-ask i{flex:none;font-style:normal;font-size:14px;line-height:20px;font-weight:600;color:var(--accent)}
.services-experience .ap-section{display:flex;flex-direction:column;gap:8px;scroll-margin-top:56px}
.services-experience .ap-head{display:flex;align-items:center;justify-content:space-between;gap:12px;height:26px}
.services-experience .ap-head h2{font-size:17px;line-height:22px;font-weight:700;letter-spacing:-.4px;color:var(--ink)}
.services-experience .ap-link{flex:none;padding:0;min-height:44px;font-size:14px;font-weight:600;color:var(--accent)}
.services-experience .ap-list{border:1px solid var(--line);border-radius:16px;background:var(--panel);padding:0 12px;overflow:hidden}
.services-experience .ap-row{display:flex;align-items:center;gap:10px;min-height:72px;padding:8px 0;border:0;border-radius:0;background:transparent;border-bottom:1px solid var(--line)}
.services-experience .ap-row:last-child{border-bottom:0}
.services-experience .ap-row-open{flex:1;min-width:0;padding:0;display:flex;align-items:center;gap:12px;text-align:left}
.services-experience .ap-shot{flex:none;width:48px;height:48px;border-radius:12px;object-fit:cover;background:var(--raised)}
.services-experience .ap-mono{display:grid;place-items:center;font-size:14px;font-weight:700;color:var(--muted)}
.services-experience .ap-logo{display:grid;place-items:center;padding:4px;overflow:hidden}
.services-experience .ap-logo img{max-width:100%;max-height:100%;object-fit:contain}
.services-experience .ap-copy{flex:1;min-width:0;display:grid;gap:1px}
.services-experience .ap-copy em{font-style:normal;font-size:12px;line-height:16px;font-weight:600;color:var(--accent)}
.services-experience .ap .ap-copy small{font-size:12px;line-height:16px;font-weight:500;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.services-experience .ap-copy strong{font-size:15px;line-height:20px;font-weight:600;letter-spacing:-.1px;color:var(--ink);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.services-experience .ap .ap-points{font-size:13px;line-height:18px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.services-experience .ap-add{position:relative;isolation:isolate;flex:none;min-width:44px;min-height:44px;padding:0 14px;background:transparent;font-size:14px;font-weight:600;color:var(--ink);white-space:nowrap}
.services-experience .ap-add:before{content:"";position:absolute;inset:5px 0;border:1px solid var(--line);border-radius:17px}
.services-experience .ap-add[aria-pressed=true]:before{border-color:var(--accent);background:var(--soft);z-index:-1}
.services-experience .ap .ap-price{font-size:13px;line-height:18px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.services-experience .ap-price b{font-size:14px;font-weight:700;color:var(--ink)}
.services-experience .ap-add[aria-pressed=true]{color:var(--accent)}
.services-experience .ap-brands{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.services-experience .ap-brands button{min-width:0;min-height:44px;padding:4px;border-radius:12px;border:1px solid var(--line);background:var(--panel);display:grid;justify-items:center;gap:2px}
.services-experience .ap-brands button[aria-pressed=true]{border-color:var(--ink)}
.services-experience .ap-brands button>span{width:100%;height:32px;padding:2px;border-radius:8px;display:grid;place-items:center;overflow:hidden;font-size:12px;font-weight:600}
.services-experience .ap-brands img{max-width:100%;max-height:26px;object-fit:contain}
.services-experience .ap-brands small{font-size:12px;line-height:16px;color:var(--muted)}
.services-experience .ap-care{border:1px solid var(--line);border-radius:16px;background:var(--panel);padding:0 12px}
.services-experience .ap-care summary{min-height:44px;display:flex;align-items:center;justify-content:space-between;font-size:14px;font-weight:600;cursor:pointer;list-style:none}
.services-experience .ap-care summary::-webkit-details-marker{display:none}
.services-experience .ap-care summary:after{content:"Show";font-size:14px;color:var(--accent)}
.services-experience .ap-care[open] summary:after{content:"Hide"}
.services-experience .ap-care p{padding-bottom:10px;font-size:13px;line-height:19px;color:var(--muted)}
.services-experience .ap-note{font-size:12px;line-height:17px;color:var(--muted)}
.services-experience .ap .live-supplement{margin:0;display:grid;gap:8px}
.services-experience .ap .live-supplement h2{margin:0;font-size:17px;line-height:22px;font-weight:700;letter-spacing:-.4px}
.services-experience .ap-bar{position:absolute;z-index:5;left:16px;right:16px;bottom:calc(68px + env(safe-area-inset-bottom,0px));max-width:560px;margin:0 auto;padding:4px 4px 4px 16px;border-radius:26px;background:var(--panel);box-shadow:0 8px 24px rgba(0,0,0,.16);display:flex;align-items:center;justify-content:space-between;gap:12px}
.services-experience .ap-bar>span{font-size:14px;font-weight:600;color:var(--ink)}
.services-experience .ap-bar button{min-height:44px;padding:0 18px;border-radius:22px;background:var(--ink);color:var(--bg);font-size:14px;font-weight:600;white-space:nowrap}
.services-experience .ap .choice-sr{position:absolute}
@media(min-width:760px){.services-experience .ap-hero{height:140px}}
`;
