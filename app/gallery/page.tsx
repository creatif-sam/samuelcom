import type { Metadata } from "next";
import { Navbar } from "@/components/organisms/Navbar";
import { SiteFooter } from "@/components/organisms/SiteFooter";
import { getAllPhotos } from "@/lib/gallery";
import { GalleryClient } from "./GalleryClient";

// Uploads from the dashboard also refresh this page straight away (see /api/gallery/revalidate)
export const revalidate = 300;

const description =
  "Download photos of Samuel Kobina Gyasi for event flyers, programmes, posters and articles: headshots, speaking and event photos.";

export const metadata: Metadata = {
  title: "Photo Gallery",
  description,
  alternates: { canonical: "/gallery" },
  openGraph: { title: "Photo Gallery | Samuel Kobina Gyasi", description, url: "/gallery" },
};

export default async function GalleryPage() {
  const photos = await getAllPhotos();
  return (
    <>
      <Navbar />
      <main id="main">
        <GalleryClient photos={photos} />
      </main>
      <SiteFooter />
    </>
  );
}
