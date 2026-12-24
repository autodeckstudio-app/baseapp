import { redirect } from "next/navigation";

// A counter sale is a panel on the Store. Old links still open it.
export default function CounterSalePage() { redirect("/store?sell=1"); }
