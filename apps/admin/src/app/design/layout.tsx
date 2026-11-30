// The /design pages are internal sample screens. They stay available on
// preview deployments and locally (behind the session gate in middleware),
// and are not served on the live site.
import { notFound } from "next/navigation";
import { designPreviewAllowed } from "./designPreviewAllowed";

export default function DesignLayout({ children }: { children: React.ReactNode }) {
  if (!designPreviewAllowed(process.env)) notFound();
  return children;
}
