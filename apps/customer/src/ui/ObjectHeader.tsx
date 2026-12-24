// How a page without a picture opens: its name, one line of live detail and its own object, or one short action.
import type { ReactNode } from "react";
import type { FloatingObjectName } from "./FloatingObject";
import { HeadRow } from "./stage";

/** `trailing` holds one short action. */
export function ObjectHeader({ object, title, sub, trailing }: { object: FloatingObjectName; title: string; sub?: string | null; trailing?: ReactNode }) {
  return <HeadRow testID="tab-head" title={title} sub={sub} object={object} trailing={trailing} />;
}
