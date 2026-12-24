import { KeramikComparisonRows } from "./KeramikFacts";
import { AppBar } from "../AppBar";
import { AreaPage, areaPageCSS } from "./AreaPage";
import { ServiceRow } from "./ServiceRow";
import { areaGroups, groupFor, type Paint } from "./area-page";
import { presentationTitle, presentationScope, presentationCare } from "../../lib/service-presentation";
import { ServiceCategoryTabs, categoryTabsCSS } from "./ServiceCategoryTabs";
import { ServicesRoot, servicesRootCSS } from "./ServicesRoot";
import { reportScroll, resetNavScroll } from "../../lib/nav-scroll";
import { useExperienceRuntime } from "./runtime";
import { experienceCSS, sharedHeaderCSS, themedPanelsCSS, withMinType } from "./styles";
import { serviceThemeCSS } from "./theme";
import { LiveCartReview, liveCartCSS } from "./LiveCartReview";
import { LiveExtras } from "./LiveExtras";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { APP_PAGES, searchItems } from "../../lib/app-search";
import { correctedQuery } from "@autodeck/core";
import { STORE_RELEASE_ENABLED } from "../../lib/release-gates";
import { checkupService } from "../../lib/garage-page";

import type { Home, MenuService } from "./model";
import { alternatives, compareSafe, focusedComparison, inFamily, inHome, labels, protection, qualifier, tierPicks } from "./model";

const Mark = ({ kind }: { kind: "close" | "back" }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={kind === "back" ? 2.2 : 1.5} aria-hidden="true">
    <path d={kind === "back" ? "m15 5-7 7 7 7" : "m6 6 12 12M18 6 6 18"} />
  </svg>
);
function Modal({
  title,
  children,
  onClose,
  compact = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    if (!dialog?.open) dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    ref.current?.querySelector("h2")?.focus({ preventScroll: true });
    if (ref.current) ref.current.scrollTop = 0;
  }, [title]);
  return (
    <dialog
      ref={ref}
      className={compact ? "comparison-modal" : undefined}
      aria-label={compact ? "Compare " + title : title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-head">
        <div>
          <span className="eyebrow">{compact ? "COMPARE" : title === "Your cart" ? "CART" : "PROTECTION"}</span>
          <h2 tabIndex={-1}>{title}</h2>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close panel">
          <Mark kind="close" />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
function ComparisonChoices({
  pair,
  candidates,
  onChange,
}: {
  pair: MenuService[];
  candidates: MenuService[];
  onChange: (slot: number, id: string) => void;
}) {
  const [open, setOpen] = useState(pair.length < 2);
  return (
    <details className="comparison-choices" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Change options</summary>
      <div className="comparison-choice-row">
        {[0, 1].map((slot) => (
          <label className="select-label" key={slot}>
            Option {slot + 1}
            <select
              aria-label={slot === 0 ? "First comparison option" : "Second comparison option"}
              value={pair[slot]?.id || ""}
              onChange={(e) => onChange(slot, e.target.value)}
            >
              <option value="" disabled>
                Choose an option
              </option>
              {candidates.map((s) => (
                <option value={s.id} key={s.id} disabled={pair.some((p) => p.id === s.id) && pair[slot]?.id !== s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </details>
  );
}
export function ExperienceView() {
  const router = useRouter();
  const runtime = useExperienceRuntime(),
    all = runtime.services,
    previewMode = runtime.theme,
    previewThemeCSS = serviceThemeCSS(previewMode),
    eligibleForCart = runtime.eligible,
    menuPrice = runtime.price;
  const [home, setHome] = useState<Home>(runtime.path.home ?? "washing");
  const [root, setRoot] = useState(!runtime.path.home);
  const [search, setSearch] = useState("");
  // The open filter of the area page. null shows every section.
  const [groupId, setGroupId] = useState<string | null>(null);
  const [brand, setBrand] = useState("");
  const [compare, setCompare] = useState<string[]>([]);
  const cart = runtime.cart;
  const [cartNotice, setCartNotice] = useState("");
  const [cartProblem, setCartProblem] = useState(false);
  const [cartAnnouncement, setCartAnnouncement] = useState("");
  const [modal, setModal] = useState<"compare" | "types" | "cart" | null>(null);
  // The cart, detail and compare panels are modal <dialog>s that close only when they unmount. Visited tabs stay mounted,
  // so leaving this screen (Proceed, Sign in to book, Choose your car, another tab) would leave a hidden modal dialog open,
  // and an open modal dialog makes every other screen unclickable. Close the panel whenever this screen loses focus.
  // The cart itself is not touched.
  useFocusEffect(useCallback(() => () => setModal(null), []));
  const main = useRef<HTMLElement>(null);
  const close = () => setModal(null);
  useEffect(() => {
    const p = runtime.path;
    if (p.home) {
      setHome(p.home);
      setRoot(false);
      setBrand(p.brand || "");
      setGroupId(groupFor(areaGroups(all, p.home), p.family)?.id ?? null);
    } else setRoot(true);
    setModal(null);
  }, [runtime.path.home, runtime.path.family, runtime.path.brand, runtime.path.work]);
  useEffect(() => {
    resetNavScroll();
    return resetNavScroll;
  }, []);
  // Order of the top tabs. Swiping left/right on the page moves to the next/previous tab.
  const tabOrder: (Home | null)[] = [null, "washing", "paint", "detailing", "garage", "modifications"];
  function browse(h: Home | null) {
    if (h) return changeHome(h);
    runtime.onPath({});
    setRoot(true);
    setSearch("");
    setCompare([]);
    setModal(null);
    requestAnimationFrame(() => main.current?.scrollTo({ top: 0 }));
  }
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]!;
    // Strips that scroll sideways keep their own swipe.
    const own = (e.target as HTMLElement).closest(".service-area-shortcuts,.ap-chips,.sr-rail,.comparison-table,input,select");
    swipe.current = own || modal ? null : { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    const t = e.changedTouches[0];
    if (!start || !t || search.trim()) return;
    const dx = t.clientX - start.x, dy = t.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const at = tabOrder.indexOf(root ? null : home);
    const next = tabOrder[at + (dx < 0 ? 1 : -1)];
    if (next !== undefined) browse(next);
  };
  // Selected tab in each sideways strip stays visible (centred), without moving the page up or down.
  useEffect(() => {
    main.current?.parentElement?.querySelectorAll<HTMLElement>('[aria-current="page"],[aria-pressed="true"]').forEach((b) => {
      const strip = b.parentElement;
      if (strip && strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: b.offsetLeft - strip.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
    });
  });
  function changeHome(h: Home) {
    runtime.onPath({ home: h });
    setHome(h);
    setRoot(false);
    setSearch("");
    setCartNotice("");
    setGroupId(null);
    setCompare([]);
    setBrand("");
    setModal(null);
    requestAnimationFrame(() => {
      main.current?.scrollTo({ top: 0 });
      main.current?.focus();
    });
  }
  function cartAction(s: MenuService) {
    setCartProblem(false);
    if (!eligibleForCart(s)) {
      if (s.customerMenu.home === "modifications" && s.customerMenu.bookingMode !== "walk_in" && s.customerMenu.bookingMode !== "coordination" && runtime.onQuote) {
        runtime.onQuote(s.id);
        return;
      }
      runtime.onOpen(s.id);
      return;
    }
    const was = cart.ids.includes(s.id);
    const result = cart.toggle(s);
    setCartProblem(!result.ok || result.replacedIds.length > 0);
    const replacement = result.note ? result.note : result.replacedIds.length
      ? "Replaced " + result.replacedIds.map((id) => all.find((x) => x.id === id)?.name || id).join(", ") + " with " + s.name + "."
      : "";
    setCartNotice(result.error || (!result.ok ? "This selection could not be changed." : replacement));
    setCartAnnouncement(result.error || replacement || (was ? "Removed " : "Added ") + s.name + (was ? " from" : " to") + " your cart.");
  }

  function actionLabel(s: MenuService) {
    return eligibleForCart(s)
      ? cart.ids.includes(s.id)
        ? "Remove from cart"
        : "Add to cart"
      : s.customerMenu.bookingMode === "walk_in"
        ? "Walk-in info"
        : s.customerMenu.bookingMode === "coordination"
          ? "Arrange timing"
          : s.customerMenu.home === "modifications"
            ? "Get a quote"
            : "Discuss";
  }
  function shortAction(s: MenuService) {
    return eligibleForCart(s) ? (cart.ids.includes(s.id) ? "Remove" : "Add") : actionLabel(s);
  }
  function openCart() {
    setCartNotice("");
    setModal("cart");
  }
  const groups = areaGroups(all, home);
  const checkup = home === "garage" ? checkupService(runtime.original) : null;
  const pair = compareSafe(all, compare);
  const candidates = pair[0] ? alternatives(all, pair[0]) : [];
  const serviceRow: React.ComponentProps<typeof AreaPage>["row"] = (s, opts = {}) => (
    <ServiceRow
      key={s.id}
      service={s}
      price={menuPrice(s)}
      added={cart.ids.includes(s.id)}
      actionLabel={actionLabel(s) + " " + s.name}
      actionText={shortAction(s)}
      onOpen={() => runtime.onOpen(s.id)}
      onAction={() => cartAction(s)}
      {...opts}
    />
  );
  const query = search.trim().toLowerCase();
  const searchText = (s: MenuService) => [s.name, presentationTitle(s), s.brand, s.customerMenu.family, labels[s.customerMenu.home], s.description, ...presentationScope(s).included].filter(Boolean).join(" ").toLowerCase();
  const find = (words: string) => all.filter((s) => searchText(s).includes(words));
  const appPages = APP_PAGES.filter((pg) => STORE_RELEASE_ENABLED || (pg.id !== "store" && pg.id !== "store-orders"));
  const typed = query ? find(query) : [];
  // Nothing under the typed words: try the closest spelling before saying so.
  const respelled = query && !typed.length && !searchItems(appPages, search).length ? correctedQuery(query, [...all.map(searchText), ...appPages.flatMap((pg) => [pg.title, pg.words])]) : null;
  const matches = respelled ? find(respelled) : typed;
  // The one search box in the app: it also finds the app's own pages (bills, Club, help...).
  const pages = searchItems(appPages, respelled ?? search);
  const showing = respelled && (matches.length || pages.length) ? respelled : null;
  return (
    <div className={"services-experience " + (previewMode === "light" ? "theme-day" : "theme-night")}>
      <style>
        {withMinType(
          experienceCSS + previewThemeCSS + categoryTabsCSS + servicesRootCSS + choiceCSS + protectionOneViewCSS + themedPanelsCSS + sharedHeaderCSS + areaPageCSS + liveCartCSS,
        )}
      </style>
      <div className={"app" + (cart.ids.length ? " has-bar" : "")}>
        <header className="shared-header">
          <div className="shared-header-bar">
            <AppBar
              title="Services"
            />
          </div>
        </header>
        {cartNotice && !modal ? (
          <p className="cart-feedback" role="status">
            {cartNotice}
            <button className="text-btn" aria-label="Dismiss cart message" onClick={() => setCartNotice("")}>
              Dismiss
            </button>
          </p>
        ) : null}
        <span className="choice-sr" role="status" aria-live="polite">
          {cartAnnouncement}
        </span>
        <main ref={main} tabIndex={-1} onScroll={(event) => reportScroll(event.currentTarget.scrollTop)} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {runtime.refreshError ? (
            <p className="catalogue-refresh" role="status">
              Services could not refresh. The shown menu may be out of date.{" "}
              <button className="text-btn" onClick={runtime.onRefresh}>
                Try again
              </button>
            </p>
          ) : null}
          {root ? (
            <ServicesRoot
              services={runtime.services}
              original={runtime.original}
              price={runtime.price}
              priceOf={runtime.priceLabel}
              carName={runtime.pricingVehicle.vehicle ? `${runtime.pricingVehicle.vehicle.make} ${runtime.pricingVehicle.vehicle.model}` : null}
              onChooseCar={runtime.onChooseCar}
              onBrowse={changeHome}
              onOpen={runtime.onOpen}
              ideas={runtime.ideas ?? []}
              search={<label className="search-field"><input type="search" aria-label="Search all services" placeholder="Wash, ceramic, film, AC..." value={search} onChange={(e) => setSearch(e.target.value)} /></label>}
              results={query ? (            <section className="search-results">
              <div className="section-line">
                <span className="mini-label">{matches.length} matching {matches.length === 1 ? "service" : "services"}</span>
                <button className="text-btn" onClick={() => setSearch("")}>
                  Clear search
                </button>
              </div>
              {showing ? <p className="empty-note" role="status">Showing results for {showing}</p> : null}
              {matches.length ? <div className="ap-section">{matches.map((s) => serviceRow(s))}</div> : pages.length ? null : <p className="empty-note">Nothing matches. Try another word or clear the search.</p>}
              {pages.length ? (
                <>
                  <div className="section-line"><span className="mini-label">In the app</span></div>
                  <div className="results">
                    {pages.map((pg) => (
                      <button key={pg.id} type="button" className="text-btn" style={{ display: "block", textAlign: "left", padding: "10px 0", minHeight: 44 }} onClick={() => router.navigate(pg.href as never)}>
                        <strong>{pg.title}</strong> · {pg.detail}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </section>
              ) : undefined}
            />
          ) : (
            <>
              <div className="ap-nav">
                <button type="button" className="ap-back" aria-label="Back" onClick={runtime.onBack ?? (() => browse(null))}>
                  <Mark kind="back" />
                </button>
                <ServiceCategoryTabs selected={home} onBrowse={browse} />
              </div>
              {home === "paint" && runtime.path.work && runtime.path.work !== "full_body" ? (
                <div className="ap"><LiveExtras home={home} family="PPF" /></div>
              ) : (
                <AreaPage
                  home={home}
                  services={all}
                  groups={groups}
                  groupId={groupId}
                  brand={brand}
                  price={menuPrice}
                  row={serviceRow}
                  onGroup={(g) => {
                    runtime.onPath(g ? { home, family: g.families[0] } : { home });
                    setGroupId(g?.id ?? null);
                    setBrand("");
                  }}
                  onBrand={(b) => {
                    const family = groups.find((g) => g.id === groupId)?.families[0] ?? "Ceramic";
                    runtime.onPath({ home, family, ...(b ? { brand: b } : {}) });
                    setBrand(b);
                  }}
                  onCompare={(s) => {
                    const picks = tierPicks(inFamily(all, s.customerMenu.home, s.customerMenu.family));
                    setCompare(picks[1] && picks[2] && picks[1].service.id === s.id ? [s.id, picks[2].service.id] : focusedComparison(all, s));
                    setModal("compare");
                  }}
                  onCompareTypes={() => setModal("types")}
                  checkup={home === "garage" && !groupId ? {
                    price: checkup ? menuPrice(all.find((s) => s.id === checkup.id)!) : null,
                    onBook: () => (checkup ? router.push({ pathname: "/(tabs)/checkup", params: { serviceId: checkup.id } }) : runtime.onHelp("Garage check-up")),
                  } : undefined}
                  extras={<LiveExtras home={home} family={home === "paint" ? (groups.find((g) => g.id === groupId)?.families[0] ?? "Ceramic") : undefined} />}
                />
              )}
            </>
          )}
        </main>
        {cart.ids.length ? (
          <div className="ap-bar" role="region" aria-label="Your cart">
            <span>{cart.ids.length} {cart.ids.length === 1 ? "service" : "services"} added</span>
            <button type="button" className="cart-open" onClick={openCart}>Review and book</button>
          </div>
        ) : null}
      </div>
      {modal ? (
        <Modal
          compact={modal === "compare"}
          title={
            modal === "compare"
                ? pair[0]?.customerMenu.family || "Compare options"
                : modal === "types"
                  ? "Three ways to protect"
                  : "Your cart"
          }
          onClose={close}
        >
          {cartNotice ? (
            <>
              <p className={modal === "compare" && !cartProblem ? "comparison-live" : "cart-feedback"} role="status">
                {cartNotice}
              </p>
              {modal === "compare" && !cartProblem ? <span className="comparison-updated">Cart updated</span> : null}
            </>
          ) : null}
          {modal === "compare" ? (
            <section className="compact-comparison" aria-label="Structured service comparison">
              <ComparisonChoices
                pair={pair}
                candidates={candidates}
                onChange={(slot, id) =>
                  setCompare((ids) => {
                    const copy = [...ids];
                    if (!id || copy.includes(id)) return copy;
                    copy[slot] = id;
                    return copy.filter(Boolean);
                  })
                }
              />
              <table className="comparison-table" aria-label={(pair[0]?.customerMenu.family || "Service") + " option comparison"}>
                <colgroup>
                  <col className="comparison-label-column" />
                  <col />
                  <col />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col" className="comparison-row-label">
                      Option
                    </th>
                    {[0, 1].map((slot) => (
                      <th
                        scope="col"
                        key={slot}
                        data-comparison-id={pair[slot]?.id || ""}
                        data-original-name={pair[slot]?.name || ""}
                        className={pair[slot] && cart.ids.includes(pair[slot].id) ? "comparison-selected" : ""}
                      >
                        <h3>{pair[slot] ? presentationTitle(pair[slot]) : "Choose an option"}</h3>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr data-comparison-row="price">
                    <th scope="row">Price</th>
                    {[0, 1].map((slot) => (
                      <td key={slot}>
                        {pair[slot] ? (
                          <strong className="comparison-price">{menuPrice(pair[slot])}</strong>
                        ) : (
                          <span className="comparison-missing">Select option</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  {pair.some((s) => s.brand) ? (
                    <tr data-comparison-row="brand">
                      <th scope="row">Brand</th>
                      {[0, 1].map((slot) => (
                        <td key={slot}>{pair[slot]?.brand || "Not listed"}</td>
                      ))}
                    </tr>
                  ) : null}
                  <KeramikComparisonRows services={pair} />
                  <tr data-comparison-row="scope">
                    <th scope="row">What you get</th>
                    {[0, 1].map((slot) => (
                      <td key={slot}>
                        {pair[slot] ? (
                          <ul className="comparison-scope">
                            {presentationScope(pair[slot]).included.map((line, i) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ul>
                        ) : (
                          <span className="comparison-missing">Select an option above.</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  {pair.some((s) => qualifier(s) || presentationCare(s).length) ? (
                    <tr data-comparison-row="conditions">
                      <th scope="row">Good to know</th>
                      {[0, 1].map((slot) => (
                        <td key={slot}>
                          {pair[slot]
                            ? [...presentationCare(pair[slot]!), qualifier(pair[slot]!)].filter(Boolean).join(" ") ||
                              "Confirm with the studio"
                            : "Select option"}
                        </td>
                      ))}
                    </tr>
                  ) : null}
                  <tr className="comparison-action-row" data-comparison-row="actions">
                    <th scope="row">Action</th>
                    {[0, 1].map((slot) => (
                      <td key={slot}>
                        {pair[slot] ? (
                          <button
                            className="primary"
                            onClick={() => cartAction(pair[slot]!)}
                            aria-label={actionLabel(pair[slot]!) + " " + pair[slot].name}
                          >
                            {shortAction(pair[slot]!)}
                          </button>
                        ) : null}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
              <p className="comparison-footnote">
                {pair.some((s) => s.id === "svc_12599d616b1d7ca131ab7249cf46141f" || s.id === "svc_a57eab7c55c8b31aaa52cc6463fc94b4") ? (
                  <>Manufacturer-published facts. Unverified details stay blank. </>
                ) : null}
                Compare only. Actions stay separate.
              </p>
            </section>
          ) : null}
          {modal === "types" ? (
            <section className="protection-one-view" aria-label="Protection application comparison">
              {(["Ceramic", "PPF", "PPS"] as Paint[]).map((p) => (
                <article key={p} className="protection-method">
                  <div className="protection-method-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 48 48"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {p === "Ceramic" ? (
                        <>
                          <path d="M24 7c-4 7-11 14-11 21a11 11 0 0 0 22 0c0-7-7-14-11-21Z" />
                          <path d="M18 29c0 4 2 6 5 6" />
                        </>
                      ) : p === "PPF" ? (
                        <>
                          <path d="M10 34V12h20l8 8v17H14" />
                          <path d="M30 12v9h8M10 34c0-5 8-5 8 0v3h20M18 37h-4c-5 0-5-6 0-6" />
                        </>
                      ) : (
                        <>
                          <path d="M13 18h12v20H13zM16 18v-6h10l5 5M21 12V8h10M31 8v5" />
                          <path d="M35 16h1M39 13h1M40 19h1M44 16h1" />
                        </>
                      )}
                    </svg>
                  </div>
                  <div className="protection-method-copy">
                    <span className="eyebrow">{p}</span>
                    <h3>{protection[p].title}</h3>
                    <p>{protection[p].summary}</p>
                    <p className="method-scope">{protection[p].scope}</p>
                    <button
                      className="text-btn method-explore"
                      onClick={() => {
                        runtime.onPath({ home: "paint", family: p });
                        setGroupId(p);
                        setBrand("");
                        close();
                      }}
                    >
                      Explore {p}
                      <span>
                        {inFamily(all, "paint", p).length} {inFamily(all, "paint", p).length === 1 ? "option" : "options"}
                      </span>
                    </button>
                  </div>
                </article>
              ))}
              <p className="protection-method-note">Coverage and warranty depend on the exact product.</p>
            </section>
          ) : null}
          {modal === "cart" ? <LiveCartReview onClose={close} onDetails={(s) => { close(); runtime.onOpen(s.id); }} /> : null}
        </Modal>
      ) : null}
    </div>
  );
}

const choiceCSS = `
.services-experience .choice-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
`;

const protectionOneViewCSS = `
.services-experience dialog:has(.protection-one-view){max-width:570px}
.protection-one-view{display:flex;flex-direction:column;gap:10px}
.protection-method{display:grid;grid-template-columns:48px minmax(0,1fr);gap:12px;padding:13px;border:1px solid var(--line);border-radius:16px;background:var(--panel)}
.protection-method-icon{width:48px;height:48px;border-radius:12px;background:var(--soft);color:var(--ink);display:flex;align-items:center;justify-content:center}
.protection-method-icon svg{width:34px;height:34px}
.protection-method h3{font-size:15px;line-height:20px;margin:2px 0 6px}
.protection-method p{font-size:12px;line-height:17px;margin:0}
.protection-method p.method-scope{color:var(--muted);margin-top:5px}
.protection-method .eyebrow{font-size:10px}
.protection-method .method-explore{display:flex;width:100%;align-items:center;justify-content:space-between;gap:8px;padding:8px 0 0;font-size:12px;min-height:30px;text-align:left}
.protection-method .method-explore span{font-size:10px;color:var(--muted)}
.protection-method-note{font-size:11px;line-height:17px;color:var(--muted);margin:2px 2px 0}
@media(max-width:420px){.protection-method{padding:10px;gap:10px;grid-template-columns:38px minmax(0,1fr)}.protection-method-icon{width:38px;height:38px}.protection-method-icon svg{width:29px;height:29px}.protection-method h3{font-size:14px;line-height:19px}.protection-one-view{gap:8px}}
`;
