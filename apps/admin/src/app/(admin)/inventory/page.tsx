import { redirect } from "next/navigation";

// Stock is part of the Store. Old links still land there.
export default function InventoryPage() { redirect("/store?show=workshop"); }
