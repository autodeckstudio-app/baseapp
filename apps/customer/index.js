// The app starts here so the customer palette is in place before any page reads a colour: the router opens the page
// files before the root layout, and a pane made then would stay white.
import "./src/lib/boot-theme";
import "expo-router/entry";
