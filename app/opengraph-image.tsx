import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "Samuel Kobina Gyasi, Leader & Group Intelligence Facilitator";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Mirrors the homepage hero: name on top, round portrait in the middle, the six
// areas of work joined to it like a network. Everything is centred so the image
// still reads when WhatsApp crops link previews to a square.

const W = 1200;
const STAGE_H = 330;
const R = 150; // portrait radius
const CX = W / 2;
const CY = STAGE_H / 2;
const PILL_EDGE = 95; // gap between the pill columns and the portrait centre line, beyond R

const ROWS = [
  { left: "Event & Logistics Coordination", right: "Collective Intelligence", dy: -100 },
  { left: "Leadership", right: "Research", dy: 0 },
  { left: "Mentorship", right: "Teaching", dy: 100 },
];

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
  const photo = await readFile(join(process.cwd(), "public", "photo-hero.png"));
  const photoSrc = `data:image/png;base64,${photo.toString("base64")}`;

  // Ubuntu (the site's body font) covers every other line; without it the subset
  // Playfair font would leak into them, so all three load or none do.
  const bodyText = [SUBTITLE, SITE, ...ROWS.flatMap((r) => [r.left, r.right])].join("");
  const [bold, italic, body] = await Promise.all([
    loadFont("Playfair+Display:wght@900", "Samuel Gyasi"),
    loadFont("Playfair+Display:ital,wght@1,900", "Kobina"),
    loadFont("Ubuntu:wght@400", bodyText + bodyText.toUpperCase()),
  ]);
  const custom = Boolean(bold && italic && body);
  const fonts = custom
    ? [
        { name: "Ubuntu", data: body!, weight: 400 as const, style: "normal" as const },
        { name: "Playfair", data: bold!, weight: 900 as const, style: "normal" as const },
        { name: "Playfair", data: italic!, weight: 900 as const, style: "italic" as const },
      ]
    : undefined;

  const photoH = Math.round((2 * R * 820) / 642); // photo-hero.png is 642×820
  const pillEnd = R + PILL_EDGE; // distance from centre line to the inner end of each pill

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          color: "#f5f3ef",
          fontFamily: custom ? "Ubuntu" : "sans-serif",
          backgroundColor: "#0b1230",
          backgroundImage:
            "radial-gradient(circle at 50% 62%, rgba(84,108,250,0.28), transparent 45%)",
        }}
      >
        <div
          style={{
            display: "flex",
            marginTop: 44,
            fontSize: 70,
            fontWeight: 900,
            letterSpacing: -1,
            fontFamily: custom ? "Playfair" : "sans-serif",
          }}
        >
          <span>Samuel&nbsp;</span>
          <span style={{ color: "#7c8ffc", fontStyle: "italic" }}>Kobina</span>
          <span>&nbsp;Gyasi</span>
        </div>
        <div style={{ display: "flex", marginTop: 8, fontSize: 26, color: "rgba(245,243,239,0.72)" }}>
          {SUBTITLE}
        </div>

        <div style={{ display: "flex", position: "relative", width: W, height: STAGE_H, marginTop: 22 }}>
          {ROWS.flatMap((row) => {
            const y = CY + row.dy;
            // where the connector meets the circle
            const edge = Math.sqrt(R * R - row.dy * row.dy);
            const lineLen = pillEnd - edge;
            return (["left", "right"] as const).map((side) => {
              const pillPos = side === "left" ? { right: CX + pillEnd } : { left: CX + pillEnd };
              const linePos = side === "left" ? { left: CX - pillEnd } : { left: CX + edge };
              const dotPos = side === "left" ? { left: CX - edge - 5 } : { left: CX + edge - 5 };
              return (
                <div key={side + row.dy} style={{ display: "flex", position: "absolute", top: 0, left: 0, width: W, height: STAGE_H }}>
                  <div style={{ position: "absolute", top: y - 1, width: lineLen, height: 2, backgroundColor: "rgba(124,143,252,0.55)", ...linePos }} />
                  <div style={{ position: "absolute", top: y - 5, width: 10, height: 10, borderRadius: 999, backgroundColor: "#7c8ffc", ...dotPos }} />
                  <div
                    style={{
                      position: "absolute",
                      top: y - 24,
                      height: 48,
                      display: "flex",
                      alignItems: "center",
                      padding: "0 20px",
                      borderRadius: 999,
                      backgroundColor: "#121b45",
                      border: "1px solid rgba(124,143,252,0.35)",
                      fontSize: 20,
                      color: "#f5f3ef",
                      ...pillPos,
                    }}
                  >
                    {row[side]}
                  </div>
                </div>
              );
            });
          })}

          {/* Portrait: soft halo, brand-blue ring, photo cropped to a circle */}
          <div
            style={{
              position: "absolute",
              left: CX - R - 14,
              top: CY - R - 14,
              width: 2 * R + 28,
              height: 2 * R + 28,
              borderRadius: 999,
              backgroundColor: "rgba(84,108,250,0.14)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: 2 * R + 6,
                height: 2 * R + 6,
                borderRadius: 999,
                backgroundColor: "#546cfa",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  position: "relative",
                  width: 2 * R,
                  height: 2 * R,
                  borderRadius: 999,
                  overflow: "hidden",
                  backgroundColor: "#121b45",
                  display: "flex",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoSrc}
                  width={2 * R}
                  height={photoH}
                  style={{ position: "absolute", left: 0, top: -Math.round((photoH - 2 * R) * 0.12) }}
                  alt=""
                />
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", marginTop: 16, fontSize: 20, letterSpacing: 4, color: "#7c8ffc", textTransform: "uppercase" }}>
          {SITE}
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
