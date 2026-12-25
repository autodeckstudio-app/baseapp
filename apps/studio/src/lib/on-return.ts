// Runs work each time the person comes back to the app after using something else on the phone.
import { AppState } from "react-native";

export function onReturn(work: () => void): () => void {
  let away = false;
  const watch = AppState.addEventListener("change", (now) => {
    if (now !== "active") { away = true; return; }
    if (away) { away = false; work(); }
  });
  return () => watch.remove();
}
