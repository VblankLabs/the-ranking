import { describe, expect, it } from "vitest";
import { getPrefixFallbackQuery, matchesPartialQuery } from "./search";
import { getItunesCoverUrl } from "./itunes";

describe("partial query matching helpers", () => {
  it("matches truncated trailing words like dragon ball figh -> Dragon Ball FighterZ", () => {
    expect(matchesPartialQuery("Dragon Ball FighterZ", "dragon ball figh")).toBe(
      true,
    );
    expect(matchesPartialQuery("Dragon Ball Z: Kakarot", "dragon ball figh")).toBe(
      false,
    );
  });

  it("ignores accents, punctuation, and case", () => {
    expect(
      matchesPartialQuery("Pokémon: Legends Arceus", "pokemon arc"),
    ).toBe(true);
    expect(
      matchesPartialQuery("The Legend of Zelda: Breath of the Wild", "zelda brea"),
    ).toBe(true);
  });

  it("derives a broader prefix query only for multi-word inputs", () => {
    expect(getPrefixFallbackQuery("dragon ball figh")).toBe("dragon ball");
    expect(getPrefixFallbackQuery("elden")).toBeNull();
    expect(getPrefixFallbackQuery("   ")).toBeNull();
  });

  it("upgrades both music 100x100bb and movie 67x100bb iTunes artwork URLs", () => {
    expect(
      getItunesCoverUrl("https://is1-ssl.mzstatic.com/image/thumb/x/67x100bb.jpg"),
    ).toBe("https://is1-ssl.mzstatic.com/image/thumb/x/600x600bb.jpg");
    expect(
      getItunesCoverUrl("https://is1-ssl.mzstatic.com/image/thumb/x/100x100bb.jpg"),
    ).toBe("https://is1-ssl.mzstatic.com/image/thumb/x/600x600bb.jpg");
  });
});
