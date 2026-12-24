"use client";
// Cars coming in are the first column of the Cars board. This address still opens it, on the same day.
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ComingInPage() {
  const router = useRouter();
  useEffect(() => { router.replace(`/jobs${window.location.search}`); }, [router]);
  return <p role="status" className="of-soft">Opening cars</p>;
}
