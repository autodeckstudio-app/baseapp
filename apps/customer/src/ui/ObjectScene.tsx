// A page that stands at a place in the studio: the Club lounge, or the Store's shelf wall.
import type { ReactNode } from "react";
import { Scene } from "./stage";
import { useWorld } from "./use-world";

export function ObjectScene({ picture, bar, gutter, children, testID }: { picture: "club" | "store"; bar: ReactNode; gutter: number; children: ReactNode; testID?: string }) {
  useWorld({ spot: picture, dim: 0 });
  return <Scene kind="low" gutter={gutter} bar={bar} {...(testID ? { testID } : {})}>{children}</Scene>;
}
