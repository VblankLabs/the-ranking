import type { MediaItem } from "../types";

export type ImportFormat = "letterboxd" | "csv" | "text";

export interface ParsedImportItem {
  title: string;
  metadata: MediaItem["metadata"];
}

export interface ImportParseResult {
  format: ImportFormat;
  items: ParsedImportItem[];
  skippedDuplicates: number;
}

function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, " ");
}

function parseYear(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const match = raw.trim().match(/\b(18\d{2}|19\d{2}|20\d{2}|21\d{2})\b/);
  if (!match) return undefined;
  const year = Number(match[1]);
  return Number.isFinite(year) ? year : undefined;
}

export function parseCsvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const normalized = input.replace(/^\uFEFF/, "");

  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field.trim());
      field = "";
    } else if (char === "\r" && next === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else if (char === "\n" || char === "\r") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);

  return rows;
}

export function parsePlainTextList(input: string): ParsedImportItem[] {
  const lines = input.replace(/^\uFEFF/, "").split(/\r?\n/);
  const items: ParsedImportItem[] = [];

  for (const rawLine of lines) {
    const cleaned = rawLine
      .trim()
      .replace(/^[-*•]\s+/, "")
      .replace(/^\d+[.)]\s+/, "")
      .trim();
    if (!cleaned) continue;

    let title = cleaned;
    let year: number | undefined;

    const parenMatch = cleaned.match(/^(.+?)\s*\((\d{4})\)\s*$/);
    if (parenMatch) {
      title = parenMatch[1].trim();
      year = parseYear(parenMatch[2]);
    } else {
      const dashMatch = cleaned.match(/^(.+?)\s+-\s+(\d{4})\s*$/);
      if (dashMatch) {
        title = dashMatch[1].trim();
        year = parseYear(dashMatch[2]);
      }
    }

    if (title) {
      items.push({
        title,
        metadata: year ? { year } : {},
      });
    }
  }

  return items;
}

function findHeaderIndex(headers: string[], candidates: string[]): number {
  return headers.findIndex((header) => candidates.includes(header));
}

export function parseImportInput(
  content: string,
  existingTitles: string[] = [],
  mode: "auto" | "text" | "csv" = "auto",
): ImportParseResult {
  const existingKeys = new Set(existingTitles.map(normalizeTitleKey));
  const seenKeys = new Set<string>();
  let format: ImportFormat;
  let rawItems: ParsedImportItem[] = [];

  if (mode === "text") {
    format = "text";
    rawItems = parsePlainTextList(content);
  } else {
    const rows = parseCsvRows(content);
    const headers = (rows[0] ?? []).map((cell) => cell.trim().toLowerCase());
    const isLetterboxd =
      headers.includes("name") &&
      (headers.includes("letterboxd uri") ||
        (headers.includes("year") &&
          (headers.includes("date") || headers.includes("rating"))));

    const titleCol = findHeaderIndex(headers, [
      "name",
      "title",
      "titulo",
      "título",
      "item",
    ]);

    if (rows.length >= 2 && (isLetterboxd || titleCol !== -1)) {
      format = isLetterboxd ? "letterboxd" : "csv";
      const yearCol = findHeaderIndex(headers, ["year", "año", "ano", "release year"]);
      const notesCol = findHeaderIndex(headers, [
        "notes",
        "description",
        "descripcion",
        "descripción",
        "review",
      ]);
      const ratingCol = findHeaderIndex(headers, ["rating", "score"]);
      const authorCol = findHeaderIndex(headers, ["author", "autor"]);
      const directorCol = findHeaderIndex(headers, ["director"]);
      const artistCol = findHeaderIndex(headers, ["artist", "artista"]);
      const genreCol = findHeaderIndex(headers, ["genre", "genero", "género"]);

      const effectiveTitleCol = titleCol !== -1 ? titleCol : 0;

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const title = (row[effectiveTitleCol] ?? "").trim();
        if (!title) continue;

        const metadata: MediaItem["metadata"] = {};
        if (yearCol !== -1) {
          const year = parseYear(row[yearCol]);
          if (year) metadata.year = year;
        }
        if (notesCol !== -1 && row[notesCol]) metadata.description = row[notesCol];
        if (ratingCol !== -1 && row[ratingCol]) metadata.rating = row[ratingCol];
        if (authorCol !== -1 && row[authorCol]) metadata.author = row[authorCol];
        if (directorCol !== -1 && row[directorCol]) metadata.director = row[directorCol];
        if (artistCol !== -1 && row[artistCol]) metadata.artist = row[artistCol];
        if (genreCol !== -1 && row[genreCol]) metadata.genre = row[genreCol];

        rawItems.push({ title, metadata });
      }
    } else {
      format = "text";
      rawItems = parsePlainTextList(content);
    }
  }

  const items: ParsedImportItem[] = [];
  let skippedDuplicates = 0;

  for (const entry of rawItems) {
    const key = normalizeTitleKey(entry.title);
    if (!key) continue;
    if (existingKeys.has(key) || seenKeys.has(key)) {
      skippedDuplicates += 1;
      continue;
    }
    seenKeys.add(key);
    items.push(entry);
  }

  return { format, items, skippedDuplicates };
}
