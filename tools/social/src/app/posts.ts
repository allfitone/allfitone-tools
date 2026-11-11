/**
 * The posts, as the browser sees them: every `posts/<slug>/post.json`, validated.
 * The CLI reads the same files from disk; both go through `checkPost`.
 */

import { checkPost } from "../check.ts";
import type { CheckedPost } from "../check.ts";

const files = import.meta.glob<unknown>("/posts/*/post.json", { eager: true, import: "default" });

export const posts: CheckedPost[] = Object.entries(files)
  .map(([path, raw]) => checkPost(raw, path.split("/").at(-2) ?? ""))
  .sort((a, b) => b.slug.localeCompare(a.slug));

export function findPost(slug: string): CheckedPost | undefined {
  return posts.find((post) => post.slug === slug);
}
