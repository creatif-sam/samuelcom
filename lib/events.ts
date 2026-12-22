// Events: shared types, queries and date helpers for the public pages, the
// registration API and the dashboard.
import { createAnonClient } from "@/lib/supabase/anon";

export const EVENT_TIMEZONE = "Africa/Casablanca";
export const EVENT_TZ_LABEL = "Morocco time";

export type EventKind = "workshop" | "talk" | "training" | "conference" | "other";
export type EventMode = "in_person" | "online" | "hybrid";
export type FieldType = "text" | "textarea" | "select" | "radio" | "checkbox";

export const KIND_LABELS: Record<EventKind, string> = {
  workshop: "Workshop",
  talk: "Talk",
  training: "Training",
  conference: "Conference",
  other: "Event",
};
export const MODE_LABELS: Record<EventMode, string> = {
  in_person: "In person",
  online: "Online",
  hybrid: "Hybrid",
};
export const FIELD_LABELS: Record<FieldType, string> = {
  text: "Short answer",
  textarea: "Long answer",
  select: "Dropdown",
  radio: "Multiple choice (one)",
  checkbox: "Checkboxes (several)",
};

export interface AgendaItem { time: string; title: string; note?: string }
export interface FormField {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  options?: string[];
}

/** An event as visitors see it (no private confirmation note). */
export interface PublicEvent {
  id: string;
  slug: string;
  title: string;
  kind: EventKind;
  mode: EventMode;
  summary: string | null;
  description: string | null;
  flyer_url: string | null;
  starts_at: string;
  ends_at: string | null;
  venue: string | null;
  city: string | null;
  capacity: number | null;
  registration_open: boolean;
  registration_deadline: string | null;
  agenda: AgendaItem[];
  form_fields: FormField[];
}

/** The full row, as the dashboard reads and writes it. */
export interface EventRow extends PublicEvent {
  flyer_path: string | null;
  confirmation_note: string | null;
  published: boolean;
  created_at: string;
  updated_at: string;
}

export interface Registration {
  id: string;
  event_id: string;
  name: string;
  email: string;
  phone: string | null;
  organisation: string | null;
  answers: Record<string, string | string[]>;
  wants_updates: boolean;
  status: "confirmed" | "waitlist" | "cancelled";
  created_at: string;
}

// Visitors may only read these columns (the setup SQL grants exactly these)
export const PUBLIC_COLUMNS =
  "id,slug,title,kind,mode,summary,description,flyer_url,starts_at,ends_at,venue,city,capacity,registration_open,registration_deadline,agenda,form_fields";

export const FLYER_BUCKET = "main_blog_images";

/** The moment an event is over: its end, or its start when no end is set. */
export function endsAt(e: Pick<PublicEvent, "starts_at" | "ends_at">): number {
  return new Date(e.ends_at ?? e.starts_at).getTime();
}

export function isPast(e: Pick<PublicEvent, "starts_at" | "ends_at">, now = Date.now()): boolean {
  return endsAt(e) < now;
}

/** Why registration is closed, or null if visitors can register. */
export function closedReason(e: PublicEvent, now = Date.now()): string | null {
  if (isPast(e, now)) return "This event has ended.";
  if (!e.registration_open) return "Registration for this event is closed.";
  if (e.registration_deadline && new Date(e.registration_deadline).getTime() < now) return "The registration deadline has passed.";
  return null;
}

export async function getPublishedEvents(): Promise<PublicEvent[]> {
  try {
    const db = createAnonClient();
    const { data, error } = await db.from("events").select(PUBLIC_COLUMNS).eq("published", true).order("starts_at", { ascending: true });
    if (error) return [];
    return (data ?? []) as unknown as PublicEvent[];
  } catch {
    return [];
  }
}

export async function getEventBySlug(slug: string): Promise<PublicEvent | null> {
  try {
    const db = createAnonClient();
    const { data, error } = await db.from("events").select(PUBLIC_COLUMNS).eq("published", true).eq("slug", slug).maybeSingle();
    if (error) return null;
    return (data as unknown as PublicEvent) ?? null;
  } catch {
    return null;
  }
}

/** Confirmed registrations per event, for "seats left". */
export async function getSeatCounts(): Promise<Record<string, number>> {
  try {
    const db = createAnonClient();
    const { data, error } = await db.rpc("event_seat_counts");
    if (error || !data) return {};
    return Object.fromEntries((data as { event_id: string; taken: number }[]).map((r) => [r.event_id, Number(r.taken)]));
  } catch {
    return {};
  }
}

export function seatsLeft(e: PublicEvent, counts: Record<string, number>): number | null {
  if (e.capacity == null) return null;
  return Math.max(0, e.capacity - (counts[e.id] ?? 0));
}

// ── Formatting (always in Morocco time, whoever is reading) ──
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: EVENT_TIMEZONE, ...opts });
export const formatDay = (iso: string) => fmt({ day: "2-digit" }).format(new Date(iso));
export const formatMonth = (iso: string) => fmt({ month: "short" }).format(new Date(iso)).toUpperCase();
export const formatDate = (iso: string) => fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
export const formatShortDate = (iso: string) => fmt({ day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
export const formatTime = (iso: string) => fmt({ hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

export function formatTimeRange(e: Pick<PublicEvent, "starts_at" | "ends_at">): string {
  const start = formatTime(e.starts_at);
  if (!e.ends_at) return start;
  const sameDay = formatShortDate(e.starts_at) === formatShortDate(e.ends_at);
  return sameDay ? `${start} – ${formatTime(e.ends_at)}` : `${start} – ${formatShortDate(e.ends_at)}, ${formatTime(e.ends_at)}`;
}

export function placeLine(e: Pick<PublicEvent, "mode" | "venue" | "city">): string {
  const where = [e.venue, e.city].filter(Boolean).join(", ");
  if (e.mode === "online") return where ? `Online · ${where}` : "Online";
  if (e.mode === "hybrid") return where ? `${where} and online` : "Hybrid: in person and online";
  return where || "Venue to be announced";
}

// ── Calendar file ──
const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function buildIcs(e: PublicEvent, siteUrl: string): string {
  const end = e.ends_at ?? new Date(new Date(e.starts_at).getTime() + 2 * 3600_000).toISOString();
  const url = `${siteUrl}/events/${e.slug}`;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//samuelgyasi.com//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.id}@samuelgyasi.com`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(e.starts_at)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(e.title)}`,
    `DESCRIPTION:${icsText([e.summary, url].filter(Boolean).join("\n\n"))}`,
    `LOCATION:${icsText(placeLine(e))}`,
    `URL:${url}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function slugify(t: string): string {
  return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "").trim().replace(/[\s-]+/g, "-").slice(0, 80).replace(/-$/, "");
}
