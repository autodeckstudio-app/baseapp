import { redirect } from "next/navigation";

// Spending is part of Money. Old links still land there.
export default function ExpensesPage() { redirect("/payments?show=out"); }
