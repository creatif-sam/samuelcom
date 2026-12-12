// Gallery types and helpers that are safe to use in browser components.

export type GalleryCategory = "headshot" | "speaking" | "event";

export interface Photo {
  /** Stable key: the image URL/path */
  src: string;
  width: number;
  height: number;
  alt: string;
  caption?: string;
  category: GalleryCategory;
}

export const CATEGORY_LABELS: Record<GalleryCategory, string> = {
  headshot: "Headshots",
  speaking: "Speaking",
  event: "Events & Moments",
};

/** "samuel-kobina-gyasi-speaking-rabat" style file name for downloads. */
export function downloadName(photo: Pick<Photo, "caption" | "alt" | "category">, index: number) {
  const words = (photo.caption ?? CATEGORY_LABELS[photo.category])
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `samuel-kobina-gyasi-${words || "photo"}-${index + 1}`;
}
