// A low studio scene about a thing, not a car: the Club card, or the bottles on the studio shelf.
import type { ReactNode } from "react";
import { OwnerCover } from "./OwnerCover";
import { Scene, ScenePhoto } from "./stage";

const PICTURES = { club: "/scenes/club.webp", store: "/scenes/store.webp" } as const;

export function ObjectScene({ picture, bar, gutter, children, testID }: { picture: keyof typeof PICTURES; bar: ReactNode; gutter: number; children: ReactNode; testID?: string }) {
  if (testID === "you-scene") return <OwnerCover testID={testID} gutter={gutter} bar={bar} title="You" image={<ScenePhoto src="/services/cabin.webp" />} />;
  return <Scene kind="low" gutter={gutter} bar={bar} back={<ScenePhoto src={PICTURES[picture]} />} {...(testID ? { testID } : {})}>{children}</Scene>;
}
