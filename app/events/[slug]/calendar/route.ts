import { buildIcs, getEventBySlug } from "@/lib/events";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://samuelgyasi.com";

// "Add to calendar": a one-event .ics file any calendar app can open
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event) return new Response("Event not found", { status: 404 });
  return new Response(buildIcs(event, SITE), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.slug}.ics"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
