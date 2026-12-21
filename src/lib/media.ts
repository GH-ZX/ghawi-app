/*
 * Where a project's screens live under public/media. The folder is the
 * project's id, unless its pictures were replaced: optimised images are cached
 * for a week, so new pictures need a new address to show at once.
 */
const FOLDERS: Record<string, string> = { storefront: "game-store", "gh-cash": "gh-cash-2" };

export const mediaFolder = (id: string) => `/media/${FOLDERS[id] ?? id}`;
