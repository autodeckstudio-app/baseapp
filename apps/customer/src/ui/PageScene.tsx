// How a page without a picture opens: its name, one line of live detail and its own object, or one short action.
import type { ReactNode } from "react";
import { pageScenes, type PageSceneName } from "../lib/page-scenes";
import type { FloatingObjectName } from "./FloatingObject";
import { HeadRow, StagePill } from "./stage";

export function PageScene({ scene, title, sub, action }: { scene: PageSceneName; title: string; sub?: string | null; action?: { label: string; onPress: () => void } | undefined }) {
  return <HeadRow testID={`scene-${scene}`} title={title} sub={sub} object={pageScenes[scene].object} trailing={action ? <StagePill {...action} /> : undefined} />;
}

/** For the quieter pages: the same row with the page's own object. `trailing` holds one short action. */
export function ObjectHeader({ object, title, sub, trailing }: { object: FloatingObjectName; title: string; sub?: string | null; trailing?: ReactNode }) {
  return <HeadRow testID="tab-head" title={title} sub={sub} object={object} trailing={trailing} />;
}
