// Studio palette (Studio board, Dec 2026): light grey ground, white cards, one orange accent.
// Imported first in the root layout so it is in place before any screen module reads colour tokens.
import { applyStudioWhiteTheme } from "@autodeck/ui/theme";
import { applyStudioFloor } from "@autodeck/ui";

applyStudioWhiteTheme();
applyStudioFloor();
