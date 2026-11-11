/** A post is checked in two steps: its shape, then the brand's copy rules. */

import { checkBrandRules } from "./brand-rules.ts";
import type { Post } from "./post.ts";
import { parsePost } from "./schema.ts";

export interface CheckedPost {
  slug: string;
  post: Post | null;
  errors: string[];
}

export function checkPost(raw: unknown, slug: string): CheckedPost {
  const { post, errors } = parsePost(raw, slug);
  if (!post) return { slug, post: null, errors };
  const brandErrors = checkBrandRules(post);
  return { slug, post: brandErrors.length > 0 ? null : post, errors: brandErrors };
}
