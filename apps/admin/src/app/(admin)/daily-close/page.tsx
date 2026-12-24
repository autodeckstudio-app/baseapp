import { redirect } from "next/navigation";

// Closing the day is a panel on Money. Old links still open it.
export default function DailyClosePage() { redirect("/payments?close=1"); }
