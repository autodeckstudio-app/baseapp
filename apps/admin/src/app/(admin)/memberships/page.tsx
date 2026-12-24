import { redirect } from "next/navigation";

// The Club is part of Home and Club. Old links still land there.
export default function MembershipsPage() { redirect("/offers?show=club"); }
