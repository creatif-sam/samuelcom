import { createAnonClient } from "@/lib/supabase/anon";
import { galleryPhotos as builtInPhotos } from "@/app/my-story/_gallery-data";
import type { GalleryCategory, Photo } from "@/lib/gallery-shared";

export type { GalleryCategory, Photo };

// The built-in photos predate categories; sort them by what their description says.
const SPEAKING = /speaking|podium|preaching|presenting|stage|facilitating|pulpit|ministering|leading worship|session/i;

function categorise(alt: string): GalleryCategory {
  if (/portrait/i.test(alt)) return "headshot";
  if (SPEAKING.test(alt)) return "speaking";
  return "event";
}

export const BUILT_IN_PHOTOS: Photo[] = builtInPhotos.map((p) => ({ ...p, category: categorise(p.alt) }));

interface GalleryRow {
  url: string;
  width: number;
  height: number;
  alt: string;
  caption: string | null;
  category: GalleryCategory;
}

/** Photos added from the dashboard (newest first). Empty if the table is missing or unreachable. */
export async function getUploadedPhotos(): Promise<Photo[]> {
  try {
    const db = createAnonClient();
    const { data, error } = await db
      .from("gallery_photos")
      .select("url,width,height,alt,caption,category")
      .eq("published", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return (data as GalleryRow[]).map((r) => ({
      src: r.url,
      width: r.width,
      height: r.height,
      alt: r.alt,
      caption: r.caption ?? undefined,
      category: r.category,
    }));
  } catch {
    return [];
  }
}

/** Everything on /gallery: uploads first, then the built-in set. */
export async function getAllPhotos(): Promise<Photo[]> {
  const uploaded = await getUploadedPhotos();
  return [...uploaded, ...BUILT_IN_PHOTOS];
}
