import { redirect } from "next/navigation";

// People who wrote to us are a filter on Customers; the reply is on their own page. Old links still land there.
export default function MessagesPage() { redirect("/customers?show=wrote"); }
