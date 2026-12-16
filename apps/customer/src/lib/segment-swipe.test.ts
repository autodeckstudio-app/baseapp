import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { swipeTarget } from "./segment-swipe-core";

const keys = ["active", "upcoming", "past"] as const;

describe("swipeable booking tabs", () => {
  it("swipe left goes to the next tab, right to the previous", () => {
    expect(swipeTarget(keys, "active", -120, 5)).toBe("upcoming");
    expect(swipeTarget(keys, "upcoming", -120, 5)).toBe("past");
    expect(swipeTarget(keys, "past", 120, 5)).toBe("upcoming");
    expect(swipeTarget(keys, "upcoming", 120, 5)).toBe("active");
  });
  it("does nothing at either end", () => {
    expect(swipeTarget(keys, "past", -150, 0)).toBeNull();
    expect(swipeTarget(keys, "active", 150, 0)).toBeNull();
  });
  it("ignores short drags and mostly vertical scrolling", () => {
    expect(swipeTarget(keys, "active", -20, 0)).toBeNull();
    expect(swipeTarget(keys, "active", -100, 90)).toBeNull();
  });
  it("Bookings is one page (live now, upcoming, past visits), with no tabs to swipe", () => {
    const src = readFileSync(join(__dirname, "../app/(tabs)/bookings/index.tsx"), "utf8");
    expect(src).not.toContain("<TabPills");
    expect(src).not.toContain("useSegmentSwipe(");
    for (const t of ["Live now", "Upcoming", "Past visits"]) expect(src).toContain(`<SectionTitle>${t}</SectionTitle>`);
    expect(src.indexOf("Live now")).toBeLessThan(src.indexOf("<SectionTitle>Upcoming"));
    expect(src.indexOf("<SectionTitle>Upcoming")).toBeLessThan(src.indexOf("Past visits"));
  });
  it("every tab can be swiped to its neighbours, whatever the list holds", () => {
    const next: Record<string, string | null> = { active: "upcoming", upcoming: "past", past: null };
    const prev: Record<string, string | null> = { active: null, upcoming: "active", past: "upcoming" };
    for (const k of keys) {
      expect(swipeTarget(keys, k, -140, 4)).toBe(next[k]);
      expect(swipeTarget(keys, k, 140, 4)).toBe(prev[k]);
    }
  });
});

describe('Garage detail swipe tabs',()=>{const k=['upcoming','history','documents']as const;it('moves both ways without wrapping or capturing vertical drags',()=>{expect(swipeTarget(k,'upcoming',-100,4)).toBe('history');expect(swipeTarget(k,'history',-100,4)).toBe('documents');expect(swipeTarget(k,'documents',100,4)).toBe('history');expect(swipeTarget(k,'upcoming',100,4)).toBeNull();expect(swipeTarget(k,'documents',-100,4)).toBeNull();expect(swipeTarget(k,'history',20,120)).toBeNull();});it('screen wires taps and swipes to same state, disables gestures for edit forms, before any loading return',()=>{const src=readFileSync(join(__dirname,'../app/(tabs)/garage/[id].tsx'),'utf8');expect(src).toContain('useSegmentSwipe(["upcoming","history","documents"]as const,()=>tabRef.current,setTab)');expect(src).toContain('!editing&&!docOpen&&!docEditing&&!protEdit?detailSwipe.handlers:{}');expect(src.indexOf('useSegmentSwipe([')).toBeLessThan(src.indexOf('return <Loading'));expect(src).toContain('value={tab} onChange={setTab}');});});
