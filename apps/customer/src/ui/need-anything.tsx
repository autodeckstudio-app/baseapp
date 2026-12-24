import { Linking } from "react-native";
import { STUDIO_INFO } from "../lib/studio-info";
import { Panel, PanelRow, Section } from "./floor";

/** Ways to reach the studio, on every screen where the car is with us. */
export function NeedAnything({ onHelp, onProblem, onWrite }: { onHelp: () => void; onProblem?: () => void; onWrite?: () => void }) {
  return <Section name="Need anything?" testID="need-anything">
    <Panel>
      {onWrite ? <PanelRow key="write" object="document" title="Message the studio" word="Write" onPress={onWrite} /> : null}
      <PanelRow key="call" object="bell" title="Call the studio" word="Call" onPress={() => void Linking.openURL(`tel:${STUDIO_INFO.phone}`)} />
      {onProblem ? <PanelRow key="problem" object="tools" title="Report a problem" word="Tell us" onPress={onProblem} /> : null}
      <PanelRow key="help" object="services" title="Help" word="Open" onPress={onHelp} />
    </Panel>
  </Section>;
}
