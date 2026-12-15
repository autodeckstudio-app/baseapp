// The one bottom tab bar for Customer, Studio and Admin (consistency audit, 15 Dec 2026): a white bar, radius 20,
// 64px plus the safe area, 12px labels, 22px line icons, and an orange pill behind the active item.
// Customer keeps the AD monogram as its Home item. Admin (Next, plain CSS) mirrors these numbers in polish.css.
export const TAB_BAR = {
  height: 64,
  radius: 20,
  inset: 12,
  gap: 8,
  maxWidth: 480,
  icon: 22,
  label: 12,
  itemRadius: 14,
  background: "#FFFFFF",
  border: "rgba(22,24,28,0.08)",
  shadow: "0 10px 30px -12px rgba(22,24,28,0.25)",
  activePill: "#EC8638",
  activeInk: "#1A1410",
  inactiveInk: "#626871",
} as const;
