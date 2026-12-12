import type { Metadata } from "next";
import MyStoryPageClient from "./MyStoryPageClient";
import { getUploadedPhotos } from "@/lib/gallery";

// Picks up photos added from the dashboard (also refreshed on demand after uploads)
export const revalidate = 300;

export const metadata: Metadata = {
  title: "My Story",
  description:
    "The personal journey of Samuel Kobina Gyasi from Ghana to Morocco, and the experiences that shaped a leader, scholar, and facilitator.",
  alternates: { canonical: "/my-story" },
  openGraph: {
    title: "My Story | Samuel Kobina Gyasi",
    description:
      "The personal journey of Samuel Kobina Gyasi from Ghana to Morocco, and the experiences that shaped a leader, scholar, and facilitator.",
    url: "/my-story",
  },
};

export default async function MyStoryPage() {
  const uploaded = await getUploadedPhotos();
  return <MyStoryPageClient uploadedPhotos={uploaded} />;
}
