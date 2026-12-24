import { redirect } from "next/navigation";

// Days worked now live with each person on Team. Old links still land there.
export default function AttendancePage() { redirect("/staff"); }
