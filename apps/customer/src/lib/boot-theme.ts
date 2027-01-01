// The customer palette: dark glass over the studio world, the one AutoDeck orange.
// Imported first in the root layout so it is in place before any screen module reads colour tokens.
import { applyCustomerRaised } from "@autodeck/ui/tokens";
import { applyCustomerRaisedTheme } from "@autodeck/ui/theme";
import { applyCustomerWorld } from "./customer-world";

applyCustomerRaised();
applyCustomerRaisedTheme();
applyCustomerWorld();
