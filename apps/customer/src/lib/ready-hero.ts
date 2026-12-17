/** Words for the Car ready hero. Times are India time; studio close is 7 pm on Sunday and 9 pm other days. */
export function readyHero({ model, readyAt, now = Date.now() }: { model?: string | null | undefined; readyAt?: string | null | undefined; now?: number }): { pill: string | null; title: string; line: string } {
  const ist = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...o });
  const time = (iso: string) => ist(new Date(iso), { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([AP])M$/i, (_, a: string) => ` ${a.toLowerCase()}m`);
  const sunday = ist(new Date(now), { weekday: "short" }) === "Sun";
  const name = model?.trim();
  return {
    pill: readyAt && !Number.isNaN(Date.parse(readyAt)) ? `Ready since ${time(readyAt)}` : null,
    title: name ? `Your ${name} is ready` : "Your car is ready",
    line: `Collect by ${sunday ? "7 pm" : "9 pm"} · AutoDeck Studio`,
  };
}
