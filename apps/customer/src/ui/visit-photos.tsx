// The two photos of a visit: when the car came in and when it was ready, with what staff noted on arrival.
import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import type { ServiceJob } from "@autodeck/core";
import { readPrivatePhoto } from "../lib/private-photo-service";
import { Kicker, Pane, Skeleton, T } from "./kit";

export function VisitPhoto({ jobId, path, label }: { jobId: string; path: string; label: string }) {
  const { colors } = useExperienceTheme();
  const [state, setState] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    readPrivatePhoto("carPhoto", jobId, path).then((url) => { if (alive) setState({ path, url }); }, () => { if (alive) setState({ path, url: null }); });
    return () => { alive = false; };
  }, [jobId, path]);
  const now = state?.path === path ? state : null;
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      {!now ? <Skeleton height={130} /> : now.url ? <Image source={{ uri: now.url }} accessibilityLabel={label} resizeMode="cover" onError={() => setState({ path, url: null })} style={{ width: "100%", height: 130, borderRadius: 16, backgroundColor: colors.borderSubtle }} />
        : <View style={{ height: 130, borderRadius: 16, borderWidth: 1, borderColor: colors.borderSubtle, alignItems: "center", justifyContent: "center", padding: 8 }}><T role="caption" tone="secondary" style={{ textAlign: "center" }}>Photo could not load</T></View>}
      <T role="caption" tone="secondary">{label}</T>
    </View>
  );
}

export function VisitPhotos({ job }: { job: Pick<ServiceJob, "id" | "arrival" | "readyPhoto"> }) {
  const before = job.arrival?.photo ?? null;
  const after = job.readyPhoto?.path ?? null;
  const notes = [typeof job.arrival?.odometer === "number" ? `${job.arrival.odometer.toLocaleString("en-IN")} km on arrival.` : null, job.arrival?.damage ? `Already on the car: ${job.arrival.damage}` : null].filter((x) => x !== null);
  if (!before && !after && !notes.length) return null;
  return (
    <Pane pad="inset">
      <View testID="visit-photos" style={{ gap: 12 }}>
        <Kicker>{before && after ? "Before and after" : "Your car"}</Kicker>
        {before || after ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            {before ? <VisitPhoto jobId={job.id} path={before} label="When it came in" /> : null}
            {after ? <VisitPhoto jobId={job.id} path={after} label="When it was ready" /> : null}
          </View>
        ) : null}
        {notes.map((n) => <T key={n} role="caption" tone="secondary">{n}</T>)}
      </View>
    </Pane>
  );
}
