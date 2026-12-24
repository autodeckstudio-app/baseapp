import React from "react";
import { presentationScope, presentationTitle } from "../../lib/service-presentation";
import { brandLogoURL, choiceMediaURLs } from "../../lib/choice-media-web";
import { serviceRowArt } from "../../lib/service-row-art";
import { media as appMedia } from "./assets";
import { cardIdentity, displayBrand } from "./display-labels";
import { visitTime, type MenuService, type Tier } from "./model";

/** One service, the same everywhere in Services: what it is, what you get, how long, the price and one action.
 * The row opens the service; the small button adds it without leaving the list. */
export function ServiceRow({ service: s, price, tier, added, actionText, actionLabel, contextFamily, showBrand = true, onOpen, onAction }: {
  service: MenuService; price: string; tier?: Tier | undefined; added: boolean; actionText: string; actionLabel: string;
  contextFamily?: string | undefined; showBrand?: boolean; onOpen: () => void; onAction: () => void;
}) {
  const brand = displayBrand(s), branded = brand !== "AutoDeck";
  const shot = choiceMediaURLs(s.id)?.product ?? null, mark = branded ? brandLogoURL(s.brand ?? null) : null;
  const art = shot || mark ? null : serviceRowArt(s.id, s.customerMenu.home, s.customerMenu.family);
  const full = contextFamily ? cardIdentity(s, contextFamily).title : presentationTitle(s);
  // The brand is named once: as the small line above, or by the logo beside it.
  const own = branded && full.toLowerCase().startsWith(brand.toLowerCase() + " ") ? full.slice(brand.length + 1) : full;
  const name = own.charAt(0).toUpperCase() + own.slice(1);
  const points = presentationScope(s).included.filter((x) => x.toLowerCase() !== full.toLowerCase()).slice(0, 3).join(" · ");
  const amount = /₹/.test(price), time = visitTime(s);
  const small = [tier && tier !== "Recommended" ? tier : null, branded && showBrand && name !== brand ? brand : null].filter(Boolean).join(" · ");
  return <article className={"ap-row" + (tier === "Recommended" ? " is-pick" : "") + (added ? " is-added" : "")} data-service-id={s.id}>
    <button type="button" className="ap-row-open" onClick={onOpen} aria-label={`Open ${s.name}, ${price}`}>
      {shot ? <img className="ap-shot" src={shot} alt="" /> : mark ? <span className="ap-shot ap-logo" style={{ background: mark.background }}><img src={mark.logo} alt="" /></span> : art ? <img className="ap-shot" src={art} alt="" loading="lazy" /> : <span className="ap-shot ap-mono" aria-hidden="true">{branded ? brand.slice(0, 2) : "AD"}</span>}
      <span className="ap-copy">
        {tier === "Recommended" || small ? <small>{tier === "Recommended" ? <em>Our pick</em> : null}{tier === "Recommended" && small ? " · " : ""}{small}</small> : null}
        <strong>{name}</strong>
        {points ? <span className="ap-points">{points}</span> : null}
        {amount || time ? <span className="ap-price">{amount ? <b>{price}</b> : null}{time ? `${amount ? " · " : ""}${time}` : ""}</span> : null}
      </span>
    </button>
    <button type="button" className="ap-add" aria-pressed={added} aria-label={actionLabel} onClick={onAction}>{added ? "Added" : actionText}</button>
  </article>;
}
