import { KeramikDetailFacts, KeramikComparisonRows } from "./KeramikFacts";
import { AppBar } from "../AppBar";
import { ColourProductMedia } from "./ColourProductMedia";
import { ServiceChoiceCard } from "./ServiceChoiceCard";
import { presentationTitle, presentationScope, presentationCare, presentationCareIsTips } from "../../lib/service-presentation";
import { displayBrand } from "./display-labels";
import { choiceMediaURLs, brandLogoURL } from "../../lib/choice-media-web";
import { ServiceCategoryTabs, servicesLandingCSS } from "./ServicesLanding";
import { ServicesRoot, servicesRootCSS } from "./ServicesRoot";
import { reportScroll, resetNavScroll } from "../../lib/nav-scroll";
import { useExperienceRuntime } from "./runtime";
import { experienceCSS, sharedHeaderCSS, themedPanelsCSS, withMinType } from "./styles";
import { serviceThemeCSS } from "./theme";
import { LiveCartReview } from "./LiveCartReview";
import { LiveExtras } from "./LiveExtras";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { APP_PAGES, searchItems } from "../../lib/app-search";
import { correctedQuery } from "@autodeck/core";
import { STORE_RELEASE_ENABLED } from "../../lib/release-gates";

import { areaMedia } from "./area-assets";

import { media } from "./assets";

import type { Home, MenuService } from "./model";
import {
  homes,
  labels,
  inHome,
  inFamily,
  families,
  qualifier,
  toggleCompare,
  detailZones,
  garageZones,
  protection,
  compareSafe,
  alternatives,
  nextComparison,
  focusedComparison,
  visitTime,
  tierPicks,
  needs,
  type Need,
} from "./model";
import { TierPicks, tierPicksCSS } from "./TierPicks";

const homeTitles: Record<Home, string> = {
  washing: "Choose your wash",
  detailing: "Choose an area",
  paint: "Choose your protection",
  garage: "Choose what needs care",
  modifications: "Choose films & finishes",
};

function Mark({ kind = "plus" }: { kind?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      {kind === "close" ? (
        <path d="m6 6 12 12M18 6 6 18" />
      ) : kind === "check" ? (
        <path d="m5 12 4 4L19 6" />
      ) : kind === "compare" ? (
        <>
          <path d="M8 4v16M16 4v16M4 9h8M12 15h8" />
        </>
      ) : kind === "cart" ? (
        <>
          <path d="M3 4h2l3 12h11l2-8H6" />
          <circle cx="9" cy="20" r="1" />
          <circle cx="18" cy="20" r="1" />
        </>
      ) : kind === "info" ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6M12 7v1" />
        </>
      ) : kind === "rotate" ? (
        <>
          <path d="M3 12a9 9 0 1 0 3-6.7" />
          <path d="M3 4v5h5" />
        </>
      ) : kind === "bookmark" ? (
        <path d="M7 4h10v16l-5-4-5 4Z" />
      ) : kind === "grid" ? (
        <>
          <rect x="4" y="4" width="6" height="6" rx="1" />
          <rect x="14" y="4" width="6" height="6" rx="1" />
          <rect x="4" y="14" width="6" height="6" rx="1" />
          <rect x="14" y="14" width="6" height="6" rx="1" />
        </>
      ) : (
        <path d="M12 5v14M5 12h14" />
      )}
    </svg>
  );
}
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
          <span className="eyebrow">{compact ? "COMPARE" : title === "Your cart" ? "CART" : "SERVICE DETAILS"}</span>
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
function AreaVisual({ family }: { family: string }) {
  const image = areaMedia[family];
  return (
    <div className="area-visual" key={family}>
      {image ? (
        <img src={image} alt={family + " service area illustration"} />
      ) : (
        <div className="area-abstract">
          <Mark kind="grid" />
        </div>
      )}
      <div className="photo-shade" />
      <div className="photo-copy">
        <span className="eyebrow">SELECTED SERVICE AREA</span>
        <h2>{family}</h2>
      </div>
    </div>
  );
}
function FactList({ items, className = "" }: { items: string[]; className?: string }) {
  return (
    <ul className={"facts compact-facts " + className}>
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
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
  const initial = runtime.path.home as Home;
  const [home, setHome] = useState<Home>(homes.includes(initial) ? initial : "detailing");
  const [root, setRoot] = useState(!runtime.path.home);
  const [search, setSearch] = useState("");
  const [zone, setZone] = useState(initial === "garage" ? "routine" : "glass");
  const [areaFamily, setAreaFamily] = useState(initial === "garage" ? "Routine service" : "Glass");
  const [detailReturn, setDetailReturn] = useState<"cart" | null>(null);
  const [family, setFamily] = useState("Exterior wash");
  const [washId, setWashId] = useState("");
  const [paint, setPaint] = useState<keyof typeof protection>("Ceramic");
  const [brand, setBrand] = useState("");
  const [mod, setMod] = useState("Colour PPF");
  const [modIndex, setModIndex] = useState(0);
  const [compare, setCompare] = useState<string[]>([]);
  const cart = runtime.cart;
  const [cartNotice, setCartNotice] = useState("");
  const [cartProblem, setCartProblem] = useState(false);
  const [cartAnnouncement, setCartAnnouncement] = useState("");
  const [modal, setModal] = useState<"detail" | "compare" | "types" | "cart" | null>(null);
  // The cart, detail and compare panels are modal <dialog>s that close only when they unmount. Visited tabs stay mounted,
  // so leaving this screen (Proceed, Sign in to book, Choose your car, another tab) would leave a hidden modal dialog open,
  // and an open modal dialog makes every other screen unclickable. Close the panel whenever this screen loses focus.
  // The cart itself is not touched.
  useFocusEffect(useCallback(() => () => setModal(null), []));
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail = all.find((s) => s.id === detailId) ?? null;
  const [toast, setToast] = useState("");
  const [allView, setAllView] = useState(false);
  const [careOpen, setCareOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const close = () => {
    if (modal === "detail" && detailReturn) {
      setModal(detailReturn);
      setDetailReturn(null);
    } else setModal(null);
  };
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2400);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const p = runtime.path;
    if (p.home) {
      setHome(p.home);
      setRoot(false);
      if (p.home === "washing" && p.family) setFamily(p.family);
      if (p.home === "paint" && ["Ceramic", "PPF", "PPS"].includes(p.family || "")) setPaint(p.family as keyof typeof protection);
      if (p.home === "modifications" && p.family) setMod(p.family);
      setBrand(p.brand || "");
      if ((p.home === "garage" || p.home === "detailing") && p.family) {
        const zones = p.home === "garage" ? garageZones : detailZones;
        const z = zones.find((candidate) => candidate.families.includes(p.family!));
        if (z) {
          setZone(z.id);
          setAreaFamily(p.family);
          setAllView(false);
        } else setAllView(true);
      }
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
    const own = (e.target as HTMLElement).closest(".need-chips,.tier-row,.service-area-shortcuts,.focus-tabs,.option-steps,.area-tabs,.area-family-tabs,.type-tabs,.chapter-tabs,.comparison-table,input,select");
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
    setZone(h === "garage" ? "routine" : "glass");
    setAreaFamily(h === "garage" ? "Routine service" : "Glass");
    setDetailReturn(null);
    setCompare([]);
    setAllView(false);
    setBrand("");
    setModal(null);
    requestAnimationFrame(() => {
      main.current?.scrollTo({ top: 0 });
      main.current?.focus();
    });
  }
  function chooseNeed(n: Need) {
    changeHome(n.home);
    if (!n.family) return;
    runtime.onPath({ home: n.home, family: n.family });
    if (n.home === "washing") {
      setFamily(n.family);
      setWashId("");
    }
    if (n.home === "paint") setPaint(n.family as keyof typeof protection);
    if (n.home === "modifications") setMod(n.family);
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
    const replacement = result.replacedIds.length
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
    return eligibleForCart(s) && cart.ids.includes(s.id) ? "Remove" : actionLabel(s);
  }
  function openCart() {
    setCartNotice("");
    setDetailReturn(null);
    setModal("cart");
  }
  function compareService(s: MenuService) {
    const seed = all.find((x) => x.id === compare[0]);
    if (
      seed &&
      (seed.customerMenu.home !== s.customerMenu.home ||
        seed.customerMenu.family !== s.customerMenu.family ||
        seed.comparisonScope !== s.comparisonScope)
    ) {
      setCompare([s.id]);
      setToast("New comparison: " + s.customerMenu.family + ". Previous comparison cleared.");
      return;
    }
    if (compare.length === 2 && !compare.includes(s.id)) {
      setToast("Two options selected. Change an option in Compare.");
      setModal("compare");
      return;
    }
    setCompare((ids) => nextComparison(all, ids, s));
  }
  function selectZone(z: string) {
    const item = (home === "garage" ? garageZones : detailZones).find((x) => x.id === z)!;
    runtime.onPath({ home, family: item.families[0] });
    setZone(z);
    setAreaFamily(item.families[0]!);
    setAllView(false);
    requestAnimationFrame(() => {
      if (window.innerWidth < 760)
        document
          .querySelector(".area-panel")
          ?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
  }
  function showDetail(s: MenuService) {
    setDetailReturn(null);
    setDetailId(s.id);
    setModal("detail");
  }
  function revisit(s: MenuService) {
    setDetailReturn("cart");
    setDetailId(s.id);
    setModal("detail");
  }
  function canCompare(s: MenuService) {
    return alternatives(all, s).length > 1;
  }
  const current = inHome(all, home);
  const pair = compareSafe(all, compare);
  const zoneItems = home === "garage" ? garageZones : detailZones;
  const activeZone = zoneItems.find((z) => z.id === zone) || zoneItems[0]!;
  const effectiveFamily = activeZone.families.includes(areaFamily) ? areaFamily : activeZone.families[0]!;
  const mapped = current.filter((s) => s.customerMenu.family === effectiveFamily);
  const candidates = pair[0] ? alternatives(all, pair[0]) : [];
  const washChoices = inFamily(all, "washing", family);
  const washPicks = tierPicks(washChoices);
  const washTiers = new Map(washPicks.map((p) => [p.service.id, p.tier === "Recommended" ? "Our pick" : p.tier]));
  const washPick = washPicks[1]?.service;
  const wash = washChoices.find((s) => s.id === washId) || washPick || washChoices[0];
  const paintChoices = inFamily(all, "paint", paint).filter((s) => paint !== "PPF" || s.comparisonScope === "full_body");
  const brands = [...new Set(paintChoices.map(displayBrand))];
  const products = paintChoices.filter((s) => !brand || displayBrand(s) === brand);
  const aftercareService =
    paint === "Ceramic"
      ? (all.find((s) => s.id === "svc-coating-maintenance") ?? null)
      : paint === "PPF"
        ? (all.find((s) => s.id === "svc-brand-kovalent-overlay") ?? null)
        : null;
  const mods = inFamily(all, "modifications", mod);
  const modService = mods[modIndex] || mods[0];
  // Film family words ("Colour PPF", "Wraps", "Window tint") are already named by the tab and gallery.
  const filmTitle = (s: MenuService) => presentationTitle(s).replace(/\s*(Colour PPF|Window tint)\s*$/i, "").trim() || s.name;
  const detailRows = (s: MenuService, filtered = false) => {
    const scope = presentationScope(s);
    return (
      <>
        <div className="service-meta">
          {displayBrand(s) !== "AutoDeck" ? <span>{displayBrand(s)}</span> : null}
          {visitTime(s) ? <span>{visitTime(s)}</span> : null}
          <strong>{menuPrice(s)}</strong>
        </div>
        <KeramikDetailFacts serviceId={s.id} />
        <h3 className="facts-title">What you get</h3>
        <ul className="facts">
          {scope.included.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        {presentationCare(s).length ? (
          <div className="scope-limits">
            <h3 className="facts-title">{presentationCareIsTips(s) ? "Good to know" : "Not included"}</h3>
            <FactList items={presentationCare(s)} />
          </div>
        ) : null}
        {qualifier(s) ? <p className="condition">{qualifier(s)}</p> : null}
      </>
    );
  };
  const serviceRow = (s: MenuService, opts: { care?: boolean; contextFamily?: string } = {}) => (
    <ServiceChoiceCard
      key={s.id}
      service={s}
      price={menuPrice(s)}
      compareAllowed={canCompare(s)}
      compared={compare.includes(s.id)}
      selected={cart.ids.includes(s.id)}
      actionLabel={(eligibleForCart(s) ? (cart.ids.includes(s.id) ? "Remove from cart " : "Add to cart ") : actionLabel(s) + " ") + s.name}
      actionText={shortAction(s)}
      care={opts.care ? presentationCare(s).join(" ") : undefined}
      contextFamily={opts.contextFamily}
      onDetails={() => showDetail(s)}
      onCompare={() => compareService(s)}
      onAction={() => cartAction(s)}
    />
  );
  const resultList = (records: MenuService[], opts: { care?: boolean; contextFamily?: string } = {}) => (
    <div className="results">{records.map((s) => serviceRow(s, opts))}</div>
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
          experienceCSS + previewThemeCSS + servicesLandingCSS + servicesRootCSS + choiceCSS + protectionOneViewCSS + themedPanelsCSS + sharedHeaderCSS + tierPicksCSS,
        )}
      </style>
      <div className="app">
        <header className="shared-header">
          <div className="shared-header-bar">
            <AppBar
              title="Services"
              onBack={runtime.onBack}
              inlineBack
              trailing={
                <button className="cart-counter" onClick={openCart} aria-label={"Open cart, " + cart.ids.length + " services"}>
                  <Mark kind="cart" />
                  {cart.ids.length}
                  <span>Cart</span>
                </button>
              }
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
        {compare.length ? (
          <div className="compare-tray">
            <div>
              <span className="mini-label">{pair[0]?.customerMenu.family}</span>
              <strong>{pair.length} of 2 options</strong>
            </div>
            <button className="primary" onClick={() => setModal("compare")}>
              Compare options
            </button>
            <button className="icon-btn" aria-label="Clear comparison" onClick={() => setCompare([])}>
              <Mark kind="close" />
            </button>
          </div>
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
              {matches.length ? resultList(matches) : pages.length ? null : <p className="empty-note">Nothing matches. Try another word or clear the search.</p>}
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
          <div className="category-tabs-wrap">
            <ServiceCategoryTabs selected={home} onBrowse={browse} />
          </div>
          <div className="page-heading">
            <h1>{homeTitles[home]}</h1>
          </div>
            </>
          )}
          {root ? null : (
            <>
              {home === "washing" ? (
                <section className="wash-layout">
                  <div className="wash-visual">
                    <img
                      key={family}
                      src={family === "Interior cleaning" ? media.interior : family === "Complete wash" ? media.complete : media.washing}
                      alt={family + " service illustration"}
                    />
                    <div className="photo-shade" />
                    <div className="photo-copy">
                      <span className="eyebrow">CHOOSE YOUR FOCUS</span>
                      <h2>{family === "Exterior wash" ? "Exterior" : family === "Interior cleaning" ? "Interior" : "Inside & out"}</h2>
                      <p>
                        {family === "Exterior wash"
                          ? "Compare the wash, wax and sealant options."
                          : family === "Interior cleaning"
                            ? "Explore vacuuming and deep cleaning."
                            : "Explore complete interior and exterior care."}
                      </p>
                    </div>
                  </div>
                  <div className="experience-panel">
                    <div className="focus-tabs area-chips" aria-label="Washing focus">
                      {["Exterior wash", "Interior cleaning", "Complete wash"].map((f, i) => (
                        <button
                          key={f}
                          aria-label={"Focus " + f}
                          aria-pressed={family === f}
                          onClick={() => {
                            runtime.onPath({ home: "washing", family: f });
                            setFamily(f);
                            setWashId("");
                          }}
                        >
                          {["Exterior", "Interior", "Complete"][i]}
                        </button>
                      ))}
                    </div>
                    <div className="panel-pad">
                      <div className="option-steps" aria-label="Wash options">
                        {washChoices.map((s, i) => (
                          <button
                            key={s.id}
                            aria-label={"Explore wash " + s.name}
                            aria-pressed={wash?.id === s.id}
                            onClick={() => setWashId(s.id)}
                          >
                            <span className={washTiers.get(s.id) === "Our pick" ? "tier-step-pick" : undefined}>{washTiers.get(s.id) ?? i + 1}</span>
                            {presentationTitle(s)}
                          </button>
                        ))}
                      </div>
                      {wash ? (
                        <div className="focus-product" data-service-id={wash.id} key={wash.id}>
                          <h2 data-original-name={wash.name}>{presentationTitle(wash)}</h2>
                          {detailRows(wash, true)}
                          <div className="action-row">
                            <button className="primary" onClick={() => cartAction(wash)} aria-label={actionLabel(wash) + " " + wash.name}>
                              {shortAction(wash)}
                            </button>
                            {washChoices.length > 1 ? (
                              <button
                                className="secondary"
                                onClick={() => {
                                  setCompare(focusedComparison(all, wash!));
                                  setModal("compare");
                                }}
                              >
                                <Mark kind="compare" />
                                Compare
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </section>
              ) : null}
              {home === "detailing" || home === "garage" ? (
                <section className="mapped-layout">
                  <div className="area-navigation">
                    <div className="area-tabs">
                      {zoneItems.map((z) => (
                        <button
                          key={z.id}
                          aria-label={"Explore " + z.label}
                          aria-pressed={!allView && zone === z.id}
                          onClick={() => selectZone(z.id)}
                        >
                          {z.label}
                        </button>
                      ))}
                    </div>
                    <p className="map-disclaimer">
                      {home === "garage"
                        ? "Explore services. The studio confirms diagnosis after assessment."
                        : "Choose a surface, then compare its treatments."}
                    </p>
                  </div>
                  <div className="area-panel">
                    {!allView ? (
                      <>
                        <AreaVisual family={effectiveFamily} />
                        {activeZone.families.length > 1 ? (
                          <div className="area-family-tabs" aria-label="Selected area surfaces">
                            {activeZone.families.map((f) => (
                              <button
                                key={f}
                                aria-label={"Show surface " + f}
                                aria-pressed={f === effectiveFamily}
                                onClick={() => {
                                  runtime.onPath({ home, family: f });
                                  setAreaFamily(f);
                                }}
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </>
                    ) : null}
                    <div className="mapped-results">
                      {allView ? (
                        <div className="section-line">
                          <h2 tabIndex={-1}>{labels[home]}</h2>
                        </div>
                      ) : null}
                      {resultList(allView ? current : mapped)}
                    </div>
                  </div>
                </section>
              ) : null}
              {home === "paint" && (!runtime.path.work || runtime.path.work === "full_body") ? (
                <section className="paint-layout">
                  <div className="protection-explorer">
                    <div className="type-tabs area-chips" aria-label="Protection type">
                      {(["Ceramic", "PPF", "PPS"] as const).map((p, i) => (
                        <button
                          aria-label={"Explore protection " + p}
                          aria-pressed={p === paint}
                          key={p}
                          onClick={() => {
                            runtime.onPath({ home: "paint", family: p });
                            setPaint(p);
                            setBrand("");
                          }}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <div className="paint-visual">
                      <img key={paint} src={paint === "Ceramic" ? media.ceramicHero : paint === "PPS" ? media.pps : media.paint} alt={paint + " protection service illustration"} />
                      <div className="photo-shade" />
                      <div className="photo-copy">
                        <span className="eyebrow">{paint.toUpperCase()}</span>
                        <h2>{protection[paint].title}</h2>
                      </div>
                    </div>
                    <div className="protection-copy" key={paint}>
                      <div className="protection-actions-line">
                        <button className="secondary" onClick={() => setModal("types")}>
                          <Mark kind="compare" />
                          Compare types
                        </button>
                        <button className="text-btn protection-aftercare" aria-pressed={careOpen} onClick={() => setCareOpen((v) => !v)}>
                          Aftercare
                        </button>
                      </div>
                      <dl className="structured-facts">
                        <div>
                          <dt>What it is</dt>
                          <dd>{protection[paint].summary}</dd>
                        </div>
                        <div>
                          <dt>Where it shines</dt>
                          <dd>{protection[paint].scope}</dd>
                        </div>
                      </dl>
                      {careOpen ? (
                        <div className="aftercare-panel">
                          <h3>Aftercare, made easy</h3>
                          <FactList items={protection[paint].care.split(/(?<=[.!?])\s+/)} />
                          {aftercareService ? (
                            <button className="text-btn aftercare-link" onClick={() => showDetail(aftercareService)}>
                              {paint === "Ceramic" ? "Ceramic maintenance" : "Kovalent Overlay"}
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="product-explorer">
                    {!brand ? (
                      <>
                        <TierPicks
                          title={"Quick picks for " + paint}
                          picks={tierPicks(paintChoices)}
                          price={menuPrice}
                          selected={(s) => cart.ids.includes(s.id)}
                          actionText={shortAction}
                          onAction={cartAction}
                          onDetails={showDetail}
                        />
                        <div className="section-line">
                          <h2>Or choose a brand</h2>
                        </div>
                        <div className="brand-grid">
                          {brands.map((b) => {
                            const mark = b === "AutoDeck" ? null : brandLogoURL(b);
                            return (
                              <button
                                key={b}
                                className="brand-card"
                                aria-label={"Show " + b + " products"}
                                onClick={() => {
                                  runtime.onPath({ home: "paint", family: paint, brand: b });
                                  setBrand(b);
                                }}
                              >
                                {mark ? (
                                  <span className="brand-card-logo" style={{ background: mark.background }}>
                                    <img src={mark.logo} alt={b + " logo"} />
                                  </span>
                                ) : (
                                  <span className="brand-card-logo choice-ad">
                                    <img className="ad-day" src={media.adDay} alt="AD logo" />
                                    <img className="ad-night" src={media.adNight} alt="AD logo" />
                                  </span>
                                )}
                                <span className="brand-card-name">{b}</span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="mini-label">Tap a brand to see only its products. Stock and warranty require studio confirmation.</p>
                      </>
                    ) : (
                      <>
                        <div className="section-line">
                          <h2 tabIndex={-1}>{brand}</h2>
                          <button
                            className="text-btn"
                            onClick={() => {
                              runtime.onPath({ home: "paint", family: paint });
                              setBrand("");
                            }}
                          >
                            All brands
                          </button>
                        </div>
                        {resultList(products, { contextFamily: paint })}
                        <p className="mini-label">Stock and warranty require studio confirmation.</p>
                      </>
                    )}
                  </div>
                </section>
              ) : null}
              {home === "modifications" && modService ? (
                <section className="mods-layout">
                  <div className="mods-gallery">
                    <img
                      key={mod}
                      src={mod === "Colour PPF" ? media.colour : mod === "Window tint" ? media.tint : media.wraps}
                      alt={mod + " application illustration"}
                    />
                    <div className="photo-shade" />
                    <div className="photo-copy">
                      <span className="eyebrow">EXPLORE THE MATERIAL</span>
                      <h2>{mod}</h2>
                      <p>
                        {mod === "Colour PPF"
                          ? "Colour protection films"
                          : mod === "Wraps"
                            ? "Vinyl films and finishes"
                            : "Automotive window films"}
                      </p>
                    </div>
                  </div>
                  <div className="mods-panel">
                    <div className="chapter-tabs" aria-label="Film family">
                      {["Colour PPF", "Wraps", "Window tint"].map((f) => (
                        <button
                          key={f}
                          aria-label={"Explore material " + f}
                          aria-pressed={mod === f}
                          onClick={() => {
                            runtime.onPath({ home: "modifications", family: f });
                            setMod(f);
                            setModIndex(0);
                          }}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                    <div className="panel-pad">
                      {mod === "Window tint" ? (
                        resultList(mods)
                      ) : (
                        <>
                          <div className="section-line">
                            <span className="eyebrow">EXPLORE EXACT OPTIONS</span>
                            {mods.length > 1 ? (
                              <button
                                className="text-btn"
                                aria-label="Compare film options"
                                onClick={() => {
                                  setCompare(focusedComparison(all, modService));
                                  setModal("compare");
                                }}
                              >
                                <Mark kind="compare" />
                                Compare
                              </button>
                            ) : null}
                          </div>
                          <div className="option-steps">
                            {mods.map((s, i) => (
                              <button
                                key={s.id}
                                aria-label={"Explore film " + s.name}
                                onClick={() => setModIndex(i)}
                                aria-pressed={modService.id === s.id}
                              >
                                {filmTitle(s)}
                              </button>
                            ))}
                          </div>
                          <div className="focus-product" data-service-id={modService.id} key={modService.id}>
                            <ColourProductMedia service={modService} />
                            <h2 data-original-name={modService.name}>{filmTitle(modService)}</h2>
                            {detailRows(modService, true)}
                            {mod === "Colour PPF" ? (
                              <div className="legal-chips" aria-label="Colour film facts">
                                <span>
                                  <Mark kind="check" />
                                  Colour change you can register
                                </span>
                                <span>
                                  <Mark kind="info" />
                                  Update the RC after a full change
                                </span>
                                <span>
                                  <Mark kind="rotate" />
                                  Removable. Repainted panels checked first
                                </span>
                              </div>
                            ) : null}
                            <div className="action-row">
                              <button
                                className="primary"
                                onClick={() => cartAction(modService)}
                                aria-label={actionLabel(modService) + " " + modService.name}
                              >
                                {shortAction(modService)}
                              </button>
                              {mods.length > 1 ? (
                                <button
                                  className="secondary"
                                  onClick={() => {
                                    setCompare(focusedComparison(all, modService));
                                    setModal("compare");
                                  }}
                                >
                                  <Mark kind="compare" />
                                  Compare
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </section>
              ) : null}
              <LiveExtras home={home} family={home === "paint" ? paint : undefined} />
              {/* One honest note per page instead of a label on every photo (audit, Dec 2026). */}
              <p className="source-note">Photos are illustrations, not your car or our past work.</p>
            </>
          )}
        </main>
      </div>
      {modal ? (
        <Modal
          compact={modal === "compare"}
          title={
            modal === "detail"
              ? detail
                ? presentationTitle(detail)
                : "Service"
              : modal === "compare"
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
          {modal === "detail" && !detail ? <p>This service is no longer available. Close this view to continue browsing.</p> : null}
          {modal === "detail" && detail ? (
            <>
              <span className="mini-label">
                {labels[detail.customerMenu.home]} / {detail.customerMenu.family}
              </span>
              {detailRows(detail)}
              <div className="modal-actions">
                <button className="primary" onClick={() => cartAction(detail)} aria-label={actionLabel(detail) + " " + detail.name}>
                  {shortAction(detail)}
                </button>
                {canCompare(detail) ? (
                  <button
                    className="secondary"
                    onClick={() => {
                      const list = alternatives(all, detail);
                      setCompare([
                        detail.id,
                        ...list
                          .filter((s) => s.id !== detail.id)
                          .slice(0, 1)
                          .map((s) => s.id),
                      ]);
                      setDetailReturn(null);
                      setModal("compare");
                    }}
                  >
                    Compare options
                  </button>
                ) : null}
              </div>
              <p className="mini-label">Adding to cart does not book or charge.</p>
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
              {(["Ceramic", "PPF", "PPS"] as const).map((p) => (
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
                        setPaint(p);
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
          {modal === "cart" ? <LiveCartReview onClose={close} onDetails={(s) => revisit(s)} /> : null}
        </Modal>
      ) : null}
      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}

const choiceCSS = `
.services-experience .choice-card{padding:12px;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:7px}
.services-experience .choice-content{display:contents}
.services-experience .choice-top{display:grid;grid-template-columns:minmax(0,1fr) 44px;align-items:start;gap:10px;min-width:0;width:100%}
.services-experience .choice-has-image .choice-top{grid-template-columns:68px minmax(0,1fr) 44px}
.services-experience .choice-has-image .choice-copy{grid-column:2}
.services-experience .choice-side-media{grid-column:1;grid-row:1;position:relative;width:68px;align-self:stretch;min-height:0;overflow:hidden}
.services-experience .choice-copy{grid-column:1;grid-row:1;min-width:0;padding-top:2px}
.services-experience .choice-copy h3{font-size:13px;line-height:18px;margin:0 0 5px;letter-spacing:0}
.services-experience .choice-copy p{font-size:11px;line-height:16px;color:var(--muted);margin:0}
.services-experience .choice-details{grid-column:-2;grid-row:1;width:44px;min-width:44px;height:44px;min-height:44px;display:grid;place-items:center;border:0;background:transparent;color:var(--muted);padding:0;margin:-5px 0 0}
.services-experience .choice-bottom{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;margin-left:0;flex-wrap:wrap}
.services-experience .choice-actions{display:flex;align-items:center;justify-content:flex-start;gap:10px;min-width:0;flex-wrap:wrap}
.services-experience .choice-actions button{width:auto;min-width:max-content;max-width:none;min-height:44px;font-size:11px;padding:6px 10px;white-space:nowrap;line-height:18px;flex-shrink:0}
.services-experience .choice-price{font-size:13px;line-height:18px;color:var(--accent);text-align:right;flex-shrink:0;max-width:100%;margin-left:auto}
.services-experience .choice-product{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.services-experience .choice-brand{display:flex;width:46px;min-height:23px;padding:2px;align-items:center;justify-content:center;border-radius:4px;box-sizing:border-box}
.services-experience .choice-brand img{width:42px;height:19px;object-fit:contain}
.services-experience .choice-has-image .choice-brand{width:68px;flex:0 0 68px}
.services-experience .choice-has-image .choice-brand img{width:58px;height:24px}
.services-experience .scope-limits{font-size:12px;line-height:18px;color:var(--muted);margin:12px 0}
.services-experience .product-brand-heading{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:12px}.services-experience .product-brand-heading h2{margin:0}.services-experience .product-brand-heading label{font-size:14px;line-height:20px;font-weight:650;color:var(--ink);flex-shrink:0}
.services-experience .choice-brand-filter{display:flex;flex-direction:column;gap:8px}.services-experience .choice-brand-filter>span{font-size:14px;line-height:20px;font-weight:650;color:var(--ink)}.services-experience .choice-brand-filter select{min-height:44px;font-size:13px;font-weight:500;border:1px solid var(--muted);cursor:pointer}

.services-experience .choice-eyebrow{display:block;font-size:12px;line-height:15px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin:0 0 2px}
.services-experience .choice-side-logo{align-self:start;height:41px;border-radius:6px}
.services-experience .choice-side-logo .choice-product{inset:6px;width:calc(100% - 12px);height:calc(100% - 12px)}
.services-experience .choice-care{font-size:12px;line-height:17px;color:var(--muted);margin:6px 0 0}
.services-experience.theme-day .ad-night,.services-experience.theme-night .ad-day{display:none}
.services-experience .choice-ad{background:transparent}
.services-experience .choice-monogram{background:#15171B;border:1px solid var(--accent);color:var(--accent)}
.services-experience .choice-monogram>span{font-weight:800;font-size:12px;letter-spacing:.04em}
.services-experience .brand-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:14px}
.services-experience .brand-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:14px 8px;border:1px solid var(--line);border-radius:16px;background:var(--panel);min-height:96px;cursor:pointer;color:var(--ink)}
.services-experience .brand-card:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media(hover:hover){.services-experience .brand-card:hover{border-color:var(--accent)}}
.services-experience .brand-card-logo{display:flex;width:88px;height:36px;padding:2px;align-items:center;justify-content:center;border-radius:7px;box-sizing:border-box}
.services-experience .brand-card-logo img{width:84px;height:30px;object-fit:contain}
.services-experience .brand-card-logo.choice-monogram{width:88px;height:36px;border-radius:7px;display:flex;align-items:center;justify-content:center}
.services-experience .brand-card-name{font-size:12px;line-height:16px;color:var(--muted)}
.services-experience .paint-visual{position:relative;overflow:hidden;border-radius:18px;border:1px solid var(--line);margin-bottom:14px}
.services-experience .paint-visual img{display:block;width:100%;height:190px;object-fit:cover}
.services-experience .protection-actions-line{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}
.services-experience .aftercare-panel{border:1px solid var(--accent);border-radius:16px;background:var(--panel);padding:12px;margin-top:12px}
.services-experience .aftercare-panel h3{font-size:14px;line-height:20px;margin:0 0 6px}
.services-experience .aftercare-link{text-decoration:underline}
.services-experience .legal-chips{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.services-experience .legal-chips>span{display:inline-flex;align-items:center;gap:6px;font-size:12px;line-height:16px;color:var(--ink);border:1px solid var(--line);border-radius:20px;padding:6px 10px}
.services-experience .legal-chips svg{width:14px;height:14px;color:var(--accent)}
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
