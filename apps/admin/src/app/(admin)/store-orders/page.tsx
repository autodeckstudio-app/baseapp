import { redirect } from "next/navigation";

// Orders are part of the Store. Old links still land there.
export default function StoreOrdersPage() { redirect("/store?show=orders"); }
