import { invoke } from "@tauri-apps/api/core";

export interface OpenLibraryDoc {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  subject?: string[];
}

export async function searchOpenLibrary(
  query: string,
  page = 1,
): Promise<OpenLibraryDoc[]> {
  if (!query.trim()) return [];
  const results = await invoke<OpenLibraryDoc[]>("openlibrary_search", {
    query,
    page,
  });
  return Array.isArray(results) ? results : [];
}

export function getOpenLibraryCoverUrl(coverId?: number): string {
  return coverId
    ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
    : "";
}

export function openLibraryResultToMetadata(doc: OpenLibraryDoc) {
  return {
    year: doc.first_publish_year,
    author: doc.author_name?.slice(0, 2).join(", ") || undefined,
    genre: doc.subject?.slice(0, 3).join(", ") || undefined,
  };
}
