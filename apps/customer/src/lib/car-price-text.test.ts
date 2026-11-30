import { it, expect } from "vitest";
import { carPriceText, SIGN_IN_FOR_PRICE } from "./cars-home";
const inr = (p: number) => `₹${p / 100}`;
it("asking prices are never shown publicly; guests are asked to sign in", () => {
  expect(carPriceText({ askingPrice: undefined as never, priceHidden: true }, false, inr)).toBe(SIGN_IN_FOR_PRICE);
  expect(carPriceText({ askingPrice: undefined as never, priceHidden: true }, true, inr)).toBe("Price on request");
  expect(carPriceText({ askingPrice: undefined as never, priceHidden: true }, true, inr, "Ask price")).toBe("Ask price");
  expect(carPriceText({ askingPrice: 50000000, priceHidden: false }, true, inr)).toBe("₹500000");
});
