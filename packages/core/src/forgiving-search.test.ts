import { describe, expect, it } from "vitest";
import { correctedQuery, editDistance } from "./forgiving-search.js";

const menu = ["Ceramic coating", "Paint protection film", "Foam wash", "Interior cleaning", "Wheel alignment", "Window tint"];

describe("search that forgives spelling mistakes", () => {
  it("finds the word that was meant", () => {
    expect(correctedQuery("ceramik", menu)).toBe("ceramic");
    expect(correctedQuery("interrior cleening", menu)).toBe("interior cleaning");
    expect(correctedQuery("whele", menu)).toBe("wheel");
    expect(correctedQuery("tnit", menu)).toBe("tint");
  });
  it("leaves a word alone when it is right or only half typed", () => {
    expect(correctedQuery("ceramic", menu)).toBeNull();
    expect(correctedQuery("cera", menu)).toBeNull();
  });
  it("does not guess from short words or unrelated ones", () => {
    expect(correctedQuery("wsh", menu)).toBeNull();
    expect(correctedQuery("helicopter", menu)).toBeNull();
    expect(correctedQuery("", menu)).toBeNull();
  });
  it("counts a swapped pair of letters as one mistake", () => {
    expect(editDistance("foam", "faom")).toBe(1);
    expect(editDistance("wash", "washing", 2)).toBe(3);
  });
});
