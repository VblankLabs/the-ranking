import { describe, expect, it } from "vitest";
import { parseCsvRows, parseImportInput, parsePlainTextList } from "./importers";

describe("importers", () => {
  it("parses plain text lists with optional years and bullets", () => {
    const items = parsePlainTextList(
      "- Blade Runner (1982)\n2. Spirited Away - 2001\nThe Matrix\n\n",
    );
    expect(items).toEqual([
      { title: "Blade Runner", metadata: { year: 1982 } },
      { title: "Spirited Away", metadata: { year: 2001 } },
      { title: "The Matrix", metadata: {} },
    ]);
  });

  it("parses RFC-4180 CSV with quoted commas and escaped quotes", () => {
    const rows = parseCsvRows(
      'Title,Year,Notes\n"Hello, World",2020,"A ""quoted"" note"\n',
    );
    expect(rows).toEqual([
      ["Title", "Year", "Notes"],
      ["Hello, World", "2020", 'A "quoted" note'],
    ]);
  });

  it("auto-detects official Letterboxd CSV exports and deduplicates", () => {
    const letterboxdCsv = [
      "Date,Name,Year,Letterboxd URI",
      "2025-01-01,Parasite,2019,https://boxd.it/hTha",
      '2025-01-02,"Good, Bad and Ugly",1966,https://boxd.it/2950',
      "2025-01-03,Parasite,2019,https://boxd.it/hTha",
    ].join("\n");

    const parsed = parseImportInput(letterboxdCsv, ["good, bad and ugly"]);
    expect(parsed.format).toBe("letterboxd");
    expect(parsed.items).toEqual([
      { title: "Parasite", metadata: { year: 2019 } },
    ]);
    expect(parsed.skippedDuplicates).toBe(2);
  });

  it("parses generic CSV with author/director metadata", () => {
    const genericCsv = "Title,Year,Author\nDune,1965,Frank Herbert\n";
    const parsed = parseImportInput(genericCsv);
    expect(parsed.format).toBe("csv");
    expect(parsed.items).toEqual([
      { title: "Dune", metadata: { year: 1965, author: "Frank Herbert" } },
    ]);
  });
});
