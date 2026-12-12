import { ImageResponse } from "next/og";
import { join } from "node:path";
import sharp from "sharp";

export const alt = "Samuel Kobina Gyasi presenting at a UM6P Vision 2030 event";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Mirrors the homepage hero: the first slider photo full-bleed, with the name and
// role over a dark fade along the bottom. The text is centred so it still reads
// when WhatsApp crops link previews to a square; Samuel's face sits in that square too.

const W = 1200;
const H = 630;
const PHOTO = "gallery/um6p-vision-2030.webp"; // 1600×1066, face at about 71% across, 30% down
const PHOTO_TOP = 60; // after scaling to 1200×800, crop this much off the top to keep the face clear

const SUBTITLE = "Leader & Group Intelligence Facilitator";
const SITE = "samuelgyasi.com";

// Playfair Display for the name, as on the site. Fetched at build time; if that
// fails the image falls back to the built-in sans-serif instead of breaking the build.
async function loadFont(spec: string, text: string) {
  try {
    const css = await (
      await fetch(`https://fonts.googleapis.com/css2?family=${spec}&text=${encodeURIComponent(text)}`)
    ).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    return await (await fetch(url)).arrayBuffer();
  } catch {
    return null;
  }
}

export default async function OpengraphImage() {
  // The OG renderer can't read WebP, so crop and convert the photo to JPEG first.
  const photo = await sharp(join(process.cwd(), "public", PHOTO))
    .resize(W, Math.round((W * 1066) / 1600))
    .extract({ left: 0, top: PHOTO_TOP, width: W, height: H })
    .jpeg({ quality: 88 })
    .toBuffer();
  const photoSrc = `data:image/jpeg;base64,${photo.toString("base64")}`;

  // Ubuntu (the site's body font) covers the other lines; without it the subset
  // Playfair font would leak into them, so all three load or none do.
  const bodyText = SUBTITLE + SITE;
  const [bold, italic, body] = await Promise.all([
    loadFont("Playfair+Display:wght@900", "Samuel Gyasi"),
    loadFont("Playfair+Display:ital,wght@1,900", "Kobina"),
    loadFont("Ubuntu:wght@500", bodyText + bodyText.toUpperCase()),
  ]);
  const custom = Boolean(bold && italic && body);
  const fonts = custom
    ? [
        { name: "Ubuntu", data: body!, weight: 500 as const, style: "normal" as const },
        { name: "Playfair", data: bold!, weight: 900 as const, style: "normal" as const },
        { name: "Playfair", data: italic!, weight: 900 as const, style: "italic" as const },
      ]
    : undefined;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: "#05091c",
          color: "#ffffff",
          fontFamily: custom ? "Ubuntu" : "sans-serif",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photoSrc} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
        {/* Dark fade along the bottom, where the text sits */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: W,
            height: H,
            backgroundImage:
              "linear-gradient(to top, rgba(5,9,28,0.95) 0%, rgba(5,9,28,0.78) 30%, rgba(5,9,28,0.2) 62%, rgba(5,9,28,0) 80%)",
          }}
        />

        <div
          style={{
            position: "absolute",
            left: 0,
            bottom: 40,
            width: W,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", fontSize: 21, letterSpacing: 3, color: "#b9c3ff", textTransform: "uppercase" }}>
            {SUBTITLE}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 10,
              fontSize: 56,
              fontWeight: 900,
              letterSpacing: -1,
              fontFamily: custom ? "Playfair" : "sans-serif",
            }}
          >
            <span>Samuel&nbsp;</span>
            <span style={{ color: "#9aa8ff", fontStyle: "italic" }}>Kobina</span>
            <span>&nbsp;Gyasi</span>
          </div>
          <div style={{ display: "flex", marginTop: 14, fontSize: 19, letterSpacing: 4, color: "rgba(255,255,255,0.75)", textTransform: "uppercase" }}>
            {SITE}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
