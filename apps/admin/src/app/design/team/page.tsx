"use client";

// Static preview (no data, no auth). Sample records only.
import type { Employee } from "@autodeck/core";
import { StaffShell } from "../../../experience/StaffShell";
import { TeamView } from "../../../experience/TeamView";
import "../../../experience/shell.css";

const E = (id: string, name: string, phone: string, pinSet: boolean, authUid: string, terminatedAt: string | null = null) => ({ id, name, phone, phoneKey: phone, pinSet, role: "studio", authUid, terminatedAt, active: !terminatedAt, studioId: "main" }) as unknown as Employee;
const ROWS = [
  E("2", "Vikram Solanki", "9876543210", true, "u1"),
  E("3", "Imran Shaikh", "9825011122", false, ""),
  E("4", "Pooja Rana", "9909012345", true, "u3"),
  E("5", "Rahul Vora", "9712300001", true, "u4", "2026-08-01T00:00:00Z"),
];

export default function Preview() {
  return (
    <StaffShell pathname="/staff" office role="admin" who="studio@autodeck.example" home="/design/team" onSignOut={() => {}}>
      <TeamView staff={ROWS} loading={false} error={null} message={null} busy={false} onAdd={() => {}} onPin={() => {}} onTeam={() => {}} onRemove={() => {}} />
    </StaffShell>
  );
}
