// A low studio scene about a thing, not a car: the Club card, or the bottles on the studio shelf.
import type { ReactNode } from "react";
import { Scene, ScenePhoto } from "./stage";

const PICTURES = { club: "/scenes/club.webp", store: "/scenes/store.webp" } as const;

export function ObjectScene({ picture, bar, gutter, children, testID }: { picture: keyof typeof PICTURES; bar: ReactNode; gutter: number; children: ReactNode; testID?: string }) {
  return <Scene kind="low" gutter={gutter} bar={bar} back={<ScenePhoto src={PICTURES[picture]} />} {...(testID ? { testID } : {})}>{children}</Scene>;
}
