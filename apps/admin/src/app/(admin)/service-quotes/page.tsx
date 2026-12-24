import { redirect } from "next/navigation";

// Prices customers asked for sit with the garage prices on Quotes. Old links still land there.
export default function ServiceQuotesPage() { redirect("/garage-prices"); }
