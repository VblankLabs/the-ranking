import { describe, expect, it } from "vitest";
import { EN_DICT, ES_DICT, translate } from "./i18n";

describe("i18n dictionaries", () => {
  it("keeps ES and EN translation keys strictly identical", () => {
    const esKeys = Object.keys(ES_DICT).sort();
    const enKeys = Object.keys(EN_DICT).sort();
    expect(enKeys).toEqual(esKeys);
  });

  it("interpolates placeholders correctly", () => {
    expect(
      translate("en", "import.previewSummary", { count: 12, skipped: 3 }),
    ).toBe("12 new · 3 duplicates skipped");
    expect(
      translate("es", "import.previewSummary", { count: 12, skipped: 3 }),
    ).toBe("12 nuevos · 3 duplicados omitidos");
  });
});
