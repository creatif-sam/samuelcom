// Posts are stored with a category key; some areas live at a different address.
// "intellectuality" was renamed to Digital Technologies, but existing posts keep the old key.
const CATEGORY_PATH: Record<string, string> = {
  intellectuality: "digital-technologies",
};

/** URL segment for a category's blog, e.g. "digital-technologies" for "intellectuality". */
export function categoryPath(category: string): string {
  return CATEGORY_PATH[category] ?? category;
}

/** Address of a single post, e.g. /digital-technologies/blog/my-post. */
export function postPath(category: string, slug: string): string {
  return `/${categoryPath(category)}/blog/${slug}`;
}
