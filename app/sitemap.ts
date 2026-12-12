import type { MetadataRoute } from "next";
import { createAnonClient } from "@/lib/supabase/anon";
import { postPath } from "@/lib/blog-paths";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://samuelgyasi.com";

// Rebuild hourly so newly published posts appear (otherwise the post list is frozen at build time).
export const revalidate = 3600;

const staticRoutes = [
  "",
  "/leadership",
  "/my-story",
  "/gallery",
  "/contact",
  "/links",
  "/blog",
  "/leadership/blog",
  "/digital-technologies/blog",
  "/transformation/blog",
  "/privacy-policy",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${siteUrl}${route}`,
    lastModified: new Date(),
  }));

  try {
    const supabase = createAnonClient();
    const { data } = await supabase
      .from("main_blog_posts")
      .select("slug, category, created_at")
      .eq("published", true);

    const postEntries: MetadataRoute.Sitemap = (data ?? []).map((post) => ({
      url: `${siteUrl}${postPath(post.category, post.slug)}`,
      lastModified: new Date(post.created_at),
    }));

    return [...staticEntries, ...postEntries];
  } catch {
    return staticEntries;
  }
}
