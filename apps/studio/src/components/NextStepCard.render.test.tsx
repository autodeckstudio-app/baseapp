import React from "react";
import { create, act } from "react-test-renderer";
import { it, expect, vi } from "vitest";
import { NextStepCard } from "./NextStepCard";
import { NEXT_STEP_LABEL } from "../lib/next-step";

it("shows the car, where it stands and one next-step button that opens the job", async () => {
  const open = vi.fn();
  let r: any;
  await act(async () => { r = create(<NextStepCard car="Hyundai Creta" detail="Regular Wash · Asha" place="Bay 7" stage="Working on it" next={NEXT_STEP_LABEL.IN_PROGRESS!} onPress={open} />); });
  const text = JSON.stringify(r.toJSON());
  for (const t of ["Hyundai Creta", "Bay 7", "Working on it", "Work done, check it"]) expect(text).toContain(t);
  const buttons = r.root.findAll((n: any) => n.props.accessibilityRole === "button" && typeof n.props.onPress === "function");
  expect(new Set(buttons.map((b: any) => b.props.accessibilityLabel)).size).toBe(1);
  expect(buttons[0].props.accessibilityLabel).toBe("Work done, check it, Hyundai Creta");
  await act(async () => buttons[0].props.onPress());
  expect(open).toHaveBeenCalledTimes(1);
  await act(async () => r.unmount());
});

it("marks a late car in its stage line", async () => {
  let r: any;
  await act(async () => { r = create(<NextStepCard car="Kia Seltos" stage="Working on it" stageNote="20 min late" late next="Work done, check it" onPress={() => {}} />); });
  expect(JSON.stringify(r.toJSON())).toContain("Working on it · 20 min late");
  await act(async () => r.unmount());
});
