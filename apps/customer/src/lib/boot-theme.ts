// Initialise the customer-only garage theme before route styles are created.
// Imported first in the root layout so it is in place before any screen module reads colour tokens.
import { applyCustomerRaised } from "@autodeck/ui/tokens";
import { applyCustomerRaisedTheme } from "@autodeck/ui/theme";

applyCustomerRaised();
applyCustomerRaisedTheme();

import {applyCustomerSoftNight} from './customer-night';
applyCustomerSoftNight();
import {applyCustomerGlacier} from './customer-glacier';
applyCustomerGlacier();
