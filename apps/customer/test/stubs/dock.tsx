// The bar at the foot of a page, for tests that replace the kit with plain names: its buttons are plain "Button"s too.
import React from "react";

type Action = { label: string; onPress: () => void; disabled?: boolean; busy?: boolean };
const button = (a: Action | null | undefined) => (a ? React.createElement("Button", { key: a.label, ...a }) : null);

export const DOCK_ROOM = 152;
export const STEP_ROOM = 92;
export const DockBar = ({ children }: { children?: React.ReactNode }) => React.createElement("DockBar", null, children);
export const DockButton = (a: Action) => button(a);
export const Dock = ({ price, sub, note, main, other }: { price?: string | null; sub?: string | null; note?: React.ReactNode; main?: Action; other?: Action | null }) =>
  React.createElement("Dock", { price, sub }, note, button(other), button(main));
