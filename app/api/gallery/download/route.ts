import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";

export const runtime = "nodejs";

// Only our own photos can be fetched: built-in files under /public, or uploads
// in the site's Supabase storage. Anything else is refused (no open proxy).
const LOCAL = /^\/(gallery|my-story)\/[\w.-]+\.(webp|png|jpe?g)$|^\/photo-hero\.png$/i;
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const REMOTE_PREFIX = supabaseUrl ? `${supabaseUrl}/storage/v1/object/public/main_blog_images/gallery/` : null;

function cleanName(raw: string | null) {
  const name = (raw ?? "samuel-kobina-gyasi-photo").toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 80);
  return name || "samuel-kobina-gyasi-photo";
}

export async function GET(req: NextRequest) {
  const src = req.nextUrl.searchParams.get("src") ?? "";
  const name = cleanName(req.nextUrl.searchParams.get("name"));

  let url: URL;
  if (LOCAL.test(src)) {
    url = new URL(src, req.nextUrl.origin);
  } else if (REMOTE_PREFIX && src.startsWith(REMOTE_PREFIX) && !src.includes("..")) {
    url = new URL(src);
  } else {
    return NextResponse.json({ error: "Unknown photo" }, { status: 400 });
  }

  const res = await fetch(url, { cache: "force-cache" });
  if (!res.ok) return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  const input = Buffer.from(await res.arrayBuffer());

  // PNGs keep their transparency; everything else becomes a JPEG that any flyer tool opens
  const isPng = /\.png$/i.test(url.pathname);
  const img = sharp(input).rotate();
  const output = isPng
    ? await img.png({ compressionLevel: 9 }).toBuffer()
    : await img.flatten({ background: "#ffffff" }).jpeg({ quality: 92, mozjpeg: true }).toBuffer();

  return new NextResponse(new Uint8Array(output), {
    headers: {
      "Content-Type": isPng ? "image/png" : "image/jpeg",
      "Content-Disposition": `attachment; filename="${name}.${isPng ? "png" : "jpg"}"`,
      "Cache-Control": "public, max-age=86400, s-maxage=604800",
    },
  });
}
