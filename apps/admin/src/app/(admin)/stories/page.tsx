import { redirect } from "next/navigation";

// Stories are part of Home and Club. Old links still land there.
export default function StoriesPage() { redirect("/offers"); }
