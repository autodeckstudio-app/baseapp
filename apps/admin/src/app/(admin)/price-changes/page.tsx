import { redirect } from "next/navigation";

// Price changes are part of Who changed what. Old links still land there.
export default function PriceChangesPage() { redirect("/audit?show=prices"); }
