import { all, one } from "../lib/dom";
// Only the steps for the phone in your hand.
const phone = (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) ? "iphone" : /android/i.test(navigator.userAgent) ? "android" : "";
if (phone) { for (const s of all("[data-phone]")) s.hidden = s.dataset.phone !== phone; one("[data-install]")!.classList.add("mine"); }
