// The pieces every floor screen is made of: the bright studio header, the light tube, white panels with rows, chips.
import { Children, Fragment, createElement, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions, type TextStyle } from "react-native";
import { floor, floorArt, floorHeading } from "@autodeck/ui/tokens";
import { Icon, Logo } from "@autodeck/ui/native";
import type { CarLook } from "@autodeck/core";
import { CarPicture } from "./CarPicture";

/** Space kept free at the bottom of a page for the tab bar. */
export const BAR_SPACE = 104;
export const WIDE = 900;
/** The chosen tab. React Native Web drops accessibilityState, so without this neither a screen reader nor a side swipe can tell. */
const here = (on: boolean): object => (Platform.OS === "web" && on ? { "aria-current": "true" } : {});
/** Marks a part for the finger movements in @autodeck/ui/web (touch.ts). */
export const mark = (...parts: ("page" | "pull" | "tabs" | "close")[]): object => (Platform.OS === "web" ? { dataSet: Object.fromEntries(parts.map((p) => [p, "1"])) } : {});
export const heading = (size: number): TextStyle => ({ ...floorHeading, fontSize: size, lineHeight: Math.round(size * 1.15), color: floor.ink });
const web = (style: object) => style as object;

/** A page: the header first, the rest below it. On a wide screen the header stands on the left and the lists on the right. */
export function FloorPage({ hall, children, label, docked }: { hall: ReactNode; children?: ReactNode; label?: string; docked?: boolean }) {
  const wide = useWindowDimensions().width >= WIDE;
  return (
    <ScrollView {...(docked ? mark("page") : mark("page", "pull"))} accessibilityLabel={label} style={{ flex: 1, backgroundColor: floor.ground }} contentContainerStyle={wide
      ? { flexDirection: "row", alignItems: "flex-start", gap: 28, padding: 28, paddingBottom: 48, width: "100%", maxWidth: 1180, alignSelf: "center" }
      : { paddingBottom: BAR_SPACE, width: "100%", ...(docked ? { paddingBottom: 132 + NAV_ROOM } : {}), maxWidth: 640, alignSelf: "center" }}>
      <View style={wide ? { width: "44%", borderRadius: 28, overflow: "hidden" } : {}}>{hall}</View>
      <View style={wide ? { flex: 1, minWidth: 0, gap: 24 } : { paddingHorizontal: 16, paddingTop: 18, gap: 20 }}>{children}</View>
    </ScrollView>
  );
}

/** The bright studio: white light falling on a pale floor. `low` is the short version for pages without a car. */
export function Hall({ children, low }: { children: ReactNode; low?: boolean }) {
  return (
    <View style={{ paddingBottom: 20, overflow: "hidden", ...web({ backgroundImage: low ? floorArt.hallLow : floorArt.hall }) }}>
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 210, flexDirection: "row", justifyContent: "space-around", paddingHorizontal: 26, opacity: low ? 0.7 : 1, ...web({ maskImage: "linear-gradient(black 40%, transparent)", WebkitMaskImage: "linear-gradient(black 40%, transparent)" }) }}>
        {[0, 1, 2, 3, 4].map((i) => <View key={i} style={{ width: 4, borderRadius: 4, backgroundColor: floor.onInk, ...web({ boxShadow: low ? floorArt.tubeGlowLow : floorArt.tubeGlow }) }} />)}
      </View>
      {children}
    </View>
  );
}

/** The AUTODECK word, the same drawing as on the sign-in screen. */
export function Wordmark() {
  return Platform.OS === "web" ? createElement("img", { src: "/sign-in/wordmark.svg", alt: "AutoDeck", width: 112, style: { display: "block", height: "auto", marginLeft: 4 } }) : <Logo height={24} />;
}

/** Logo on a main page, Back on a page opened from another. */
export function TopBar({ onBack, right }: { onBack?: (() => void) | undefined; right?: ReactNode }) {
  return (
    <View style={{ height: 52, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ minHeight: 44, minWidth: 44, marginLeft: -4, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="back" color={floor.ink} size={22} />
          <Text style={{ fontSize: 13, fontWeight: "600", color: floor.ink }}>Back</Text>
        </Pressable>
      ) : <Wordmark />}
      <View style={{ flexDirection: "row", alignItems: "center" }}>{right}</View>
    </View>
  );
}

/** A plain icon at the top right of a page. */
export function TopIcon({ icon, label, onPress }: { icon: "message" | "more"; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={22} color={floor.ink} /></Pressable>;
}

/** The main button as a black disc, beside the field it belongs to. */
export function RoundAction({ icon, label, onPress }: { icon: "find"; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: floor.ink, opacity: pressed ? 0.8 : 1 })}><Icon name={icon} size={22} color={floor.onInk} /></Pressable>;
}

/** The tab bar and the space round it. */
const NAV_ROOM = 58;
/** The main button on a phone, always in reach at the bottom, over the tab bar. `step`: one step of a longer task, where the tab bar makes way (see the tabs layout). */
export function Dock({ children, step }: { children: ReactNode; step?: boolean }) {
  return (
    <View testID="step-dock" style={{ position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center", backgroundColor: "rgba(244,246,248,.9)", ...web({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", boxShadow: floorArt.dockEdge, paddingBottom: `calc(${step ? 0 : NAV_ROOM}px + env(safe-area-inset-bottom))` }) }}>
      <View style={{ width: "100%", maxWidth: 640, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 }}>{children}</View>
    </View>
  );
}

/** Mine or All, kept on this phone. */
export function ScopeSwitch({ showAll, onChange }: { showAll: boolean; onChange: (all: boolean) => void }) {
  return <Segment label="Which cars to show" width={128} value={showAll ? "all" : "mine"} options={[{ id: "mine", label: "Mine" }, { id: "all", label: "All" }]} onChange={(v) => onChange(v === "all")} />;
}

export function Segment<T extends string>({ value, options, onChange, label, width, disabled, tabs }: { /** These are the tabs of the page: a side swipe moves between them. */ tabs?: boolean; disabled?: boolean; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string; width?: number }) {
  return (
    <View {...(tabs ? mark("tabs") : {})} accessibilityLabel={label} style={{ flexDirection: "row", gap: 3, padding: 3, borderRadius: 24, backgroundColor: floor.track, ...(width ? { width } : {}) }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} {...here(on)} accessibilityRole="button" accessibilityLabel={o.label} accessibilityState={{ selected: on }} disabled={disabled} onPress={() => onChange(o.id)}
            hitSlop={{ top: 5, bottom: 5 }} style={{ flex: 1, minHeight: 34, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: on ? floor.onInk : "transparent", ...web(on ? { boxShadow: "0 1px 3px rgba(0,0,0,.2)" } : {}) }}>
            <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: on ? floor.ink : floor.soft }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The car at the top of a page, standing on its own shadow. */
export function HallCar({ look, name, onPress }: { look: CarLook; name: string; onPress?: () => void }) {
  const inside = (
    <>
      <View style={{ position: "absolute", left: "4%", right: "4%", bottom: 0, height: "20%", ...web({ backgroundImage: "radial-gradient(closest-side, rgba(26,32,43,.58), rgba(26,32,43,0))" }) }} />
      <CarPicture key={look} look={look} view="three" width="100%" move="roll" style={{ position: "relative" }} />
    </>
  );
  const box = { width: "88%", maxWidth: 440, alignSelf: "center", marginTop: -6 } as const;
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}`} onPress={onPress} style={box}>{inside}</Pressable> : <View style={box}>{inside}</View>;
}

/** How far the visit is, as a tube of light. */
export function Tube({ progress, garage, label }: { progress: number; garage?: boolean; label: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const slide = web({ transform: `translateX(${percent - 100}%)`, transitionProperty: "transform", transitionDuration: ".5s", transitionTimingFunction: "cubic-bezier(.2,.8,.2,1)" });
  const full = { position: "absolute", top: 0, bottom: 0, left: 0, width: "100%" } as const;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} style={{ height: 8, marginTop: 8, marginRight: 5 }}>
      <View style={{ height: 8, borderRadius: 8, overflow: "hidden", backgroundColor: floor.tubeOff, ...web({ boxShadow: "inset 0 1px 2px rgba(0,0,0,.2)" }) }}>
        <View style={{ ...full, borderRadius: 8, ...web({ backgroundImage: garage ? floorArt.garageFill : floorArt.studioFill }), ...slide }} />
      </View>
      <View pointerEvents="none" style={{ ...full, ...slide }}>
        <View style={{ position: "absolute", right: -6, top: -4, width: 16, height: 16, ...web({ backgroundImage: garage ? floorArt.garageDot : floorArt.studioDot }) }} />
      </View>
    </View>
  );
}

/** Where this car is in its own kind of work: one short bar and one word for each stage. */
export function StageLine({ steps, garage }: { steps: ReadonlyArray<{ label: string; state: "done" | "now" | "next" }>; garage?: boolean }) {
  const now = steps.find((s) => s.state === "now");
  return (
    <View accessible accessibilityLabel={now ? `Now: ${now.label}` : "All done"} style={{ flexDirection: "row", gap: 6, marginTop: 10 }}>
      {steps.map((s) => (
        <View key={s.label} style={{ flex: 1, minWidth: 0, gap: 5 }}>
          <View style={{ height: 4, borderRadius: 4, backgroundColor: s.state === "done" ? floor.ink : s.state === "now" ? (garage ? floor.garage : floor.studio) : floor.tubeOff }} />
          <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: s.state === "now" ? "600" : "400", color: s.state === "next" ? floor.soft : floor.ink }}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** One thing to tick. Dashed while the part is still on its way. */
export function TickRow({ on, label, sub, waiting, onPress, end, first }: { on: boolean; label: string; sub?: string | undefined; waiting?: boolean; onPress?: (() => void) | undefined; end?: ReactNode; first?: boolean }) {
  return (
    <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: first ? 0 : 1, borderTopColor: floor.line }}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={sub ? `${label}, ${sub}` : label} aria-checked={on} accessibilityState={{ checked: on, disabled: !onPress }} disabled={!onPress} onPress={onPress} style={{ flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: on ? 0 : 2, borderStyle: waiting ? "dashed" : "solid", borderColor: floor.barOff, backgroundColor: on ? floor.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
          {on ? <Icon name="check" size={14} color={floor.onInk} /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, color: floor.ink }}>{label}</Text>
          {sub ? <Text numberOfLines={2} style={{ fontSize: 12, lineHeight: 18, color: floor.soft }}>{sub}</Text> : null}
        </View>
      </Pressable>
      {end}
    </View>
  );
}

/** The words under the car: name, one line, where it is now, how long. */
export function HallWords({ title, sub, now, note, late, onPress, end, children }: { title: string; /** One short button beside the words, on the right. */ end?: ReactNode; onPress?: (() => void) | undefined; sub?: string | undefined; now?: string | undefined; note?: string | undefined; late?: boolean | undefined; children?: ReactNode }) {
  const words = (
    <>
      <Text accessibilityRole="header" numberOfLines={2} style={{ ...heading(21), lineHeight: 25 }}>{title}</Text>
      {sub ? <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 20, color: floor.soft, marginTop: 3 }}>{sub}</Text> : null}
    </>
  );
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
      {/* The picture above is the button for keyboards and screen readers; a tap on the words does the same. */}
      {end ? <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><View style={{ flex: 1, minWidth: 0 }}>{words}</View>{end}</View> : onPress ? <Pressable focusable={false} onPress={onPress}>{words}</Pressable> : words}
      {now ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 10, marginTop: 14 }}>
          <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: floor.ink, flexShrink: 1 }}>{now}</Text>
          {note ? <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: late ? "600" : "400", color: late ? floor.late : floor.soft }}>{note}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Section({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      {title ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text accessibilityRole="header" style={heading(15)}>{title}</Text>
          {note ? <Text style={{ fontSize: 12, fontWeight: "600", color: floor.soft }}>{note}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export const panel = { backgroundColor: floor.card, borderRadius: 16, borderWidth: 1, borderColor: floor.panelEdge, ...web({ boxShadow: "0 12px 20px -16px rgba(43,51,66,.25)" }) } as const;

/** A white panel; a hairline goes between its rows. Empty rows are skipped. */
export function Panel({ children, label }: { children: ReactNode; label?: string }) {
  const rows = Children.toArray(children);
  if (!rows.length) return null;
  return (
    <View accessibilityLabel={label} style={{ ...panel, paddingHorizontal: 14 }}>
      {rows.map((r, i) => <Fragment key={i}>{i ? <View style={{ height: 1, backgroundColor: floor.line }} /> : null}{r}</Fragment>)}
    </View>
  );
}

/** One line of a panel. `end` says what tapping does or how long is left; `endSub` sits under it. */
export function ListRow({ look, title, sub, end, endSub, tone = "link", onPress, label, long, wrap }: { /** The second line may run on, up to four lines. */ long?: boolean; /** The first line may take as many as it needs. */ wrap?: boolean; look?: CarLook | undefined; title: string; sub?: string | undefined; end?: string | undefined; endSub?: string | undefined; tone?: "link" | "ink" | "late"; onPress?: (() => void) | undefined; label?: string | undefined }) {
  const inside = (
    <>
      {look ? <CarPicture look={look} view="side" width={64} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text {...(wrap ? {} : { numberOfLines: 1 })} style={{ fontSize: 14, lineHeight: 20, fontWeight: "500", color: floor.ink }}>{title}</Text>
        {sub ? <Text numberOfLines={long ? 4 : 1} style={{ fontSize: 12, lineHeight: 18, color: floor.soft }}>{sub}</Text> : null}
      </View>
      {end ? (
        <View style={{ alignItems: "flex-end", flexShrink: 0, maxWidth: "46%" }}>
          <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 20, fontWeight: "600", color: tone === "late" ? floor.late : tone === "link" ? floor.link : floor.ink }}>{end}</Text>
          {endSub ? <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 18, color: floor.soft }}>{endSub}</Text> : null}
        </View>
      ) : null}
    </>
  );
  const box = { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 7 } as const;
  if (!onPress) return <View style={box}>{inside}</View>;
  return <Pressable accessibilityRole="button" {...(label ? { accessibilityLabel: label } : {})} onPress={onPress} style={({ pressed }) => ({ ...box, opacity: pressed ? 0.6 : 1 })}>{inside}</Pressable>;
}

/** A row of choices that slides sideways; the picked one is black. */
export function Chips<T extends string>({ value, options, onChange, label, tabs }: { tabs?: boolean; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <ScrollView {...(tabs ? mark("tabs") : {})} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label} style={{ marginHorizontal: -16, marginVertical: -4, flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 16, paddingVertical: 4 }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} {...here(on)} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(o.id)}
            hitSlop={{ top: 4, bottom: 4 }} style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: "center", borderWidth: 1, borderColor: on ? floor.ink : floor.choiceEdge, backgroundColor: on ? floor.ink : floor.card }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: on ? floor.onInk : floor.ink }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** White typing field with a clear edge, for the places that need their own layout. */
export const field = { minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 14, borderWidth: 1.5, borderColor: floor.fieldEdge, backgroundColor: floor.onInk, fontSize: 16, lineHeight: 21, color: floor.ink } as const;

/** What just happened, or what went wrong, in one line. */
export function Note({ children, bad }: { children: ReactNode; bad?: boolean }) {
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ fontSize: 13, lineHeight: 20, fontWeight: "600", color: bad ? floor.late : floor.ink }}>{children}</Text>;
}

/** A quiet second action written as text. */
export function TextLink({ label, onPress, disabled, danger }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={{ minHeight: 44, minWidth: 44, justifyContent: "center", opacity: disabled ? 0.5 : 1 }}><Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: danger ? floor.late : floor.link }}>{label}</Text></Pressable>;
}

export function Quiet({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: 13, lineHeight: 20, color: floor.soft }}>{children}</Text>;
}
