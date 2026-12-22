import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createAnonClient } from "@/lib/supabase/anon";
import {
  buildIcs, closedReason, formatDate, formatTimeRange, getEventBySlug, placeLine, EVENT_TZ_LABEL,
  type FormField, type PublicEvent,
} from "@/lib/events";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_FILL_MS = 3000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 4;
const hits = new Map<string, number[]>();

const FROM = process.env.RESEND_FROM_EMAIL ?? "impact@samuelgyasi.com";
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://samuelgyasi.com";

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > RATE_LIMIT_MAX;
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Keep only answers to this event's own questions, and check the required ones. */
function readAnswers(fields: FormField[], raw: unknown): { answers: Record<string, string | string[]>; missing?: string } {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const answers: Record<string, string | string[]> = {};
  for (const f of fields) {
    const v = input[f.id];
    if (f.type === "checkbox") {
      const picked = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && (f.options ?? []).includes(x)) : [];
      if (picked.length) answers[f.id] = picked;
      else if (f.required) return { answers, missing: f.label };
    } else {
      let text = clean(v, f.type === "textarea" ? 2000 : 300);
      if ((f.type === "select" || f.type === "radio") && text && !(f.options ?? []).includes(text)) text = "";
      if (text) answers[f.id] = text;
      else if (f.required) return { answers, missing: f.label };
    }
  }
  return { answers };
}

function confirmationEmail(e: PublicEvent, name: string, status: string, note: string | null) {
  const url = `${SITE}/events/${e.slug}`;
  const waitlist = status === "waitlist";
  const when = `${formatDate(e.starts_at)}, ${formatTimeRange(e)} (${EVENT_TZ_LABEL})`;
  const where = placeLine(e);
  const lead = waitlist
    ? `Thank you for your interest in ${e.title}. The event is full, so you are on the waiting list. If a seat opens, you will hear from us.`
    : `You are registered for ${e.title}. We look forward to seeing you.`;
  const noteText = note ? `\n\n${note}` : "";
  const text = `Hello ${name},\n\n${lead}\n\nWhen: ${when}\nWhere: ${where}${noteText}\n\nEvent page: ${url}\n\nSamuel Kobina Gyasi\nRefined by Purpose. Working to Transform.`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#0b1230">
  <div style="background:#0b1230;padding:28px 32px;border-radius:14px 14px 0 0">
    <p style="margin:0 0 8px;color:#f2b705;font-size:12px;font-weight:700;letter-spacing:.2em;text-transform:uppercase">${waitlist ? "Waiting list" : "You're registered"}</p>
    <h1 style="margin:0;color:#ffffff;font-family:Georgia,serif;font-size:26px;line-height:1.25">${esc(e.title)}</h1>
  </div>
  <div style="border:1px solid #e3e6f0;border-top:0;padding:28px 32px;border-radius:0 0 14px 14px">
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6">Hello ${esc(name)},</p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6">${esc(lead)}</p>
    <p style="margin:0 0 6px;font-size:14px"><strong>When:</strong> ${esc(when)}</p>
    <p style="margin:0 0 20px;font-size:14px"><strong>Where:</strong> ${esc(where)}</p>
    ${note ? `<div style="background:#fff8e1;border-radius:10px;padding:14px 16px;margin:0 0 20px;font-size:14px;line-height:1.6;white-space:pre-line">${esc(note)}</div>` : ""}
    <a href="${url}" style="display:inline-block;background:#f2b705;color:#0b1230;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;font-size:14px">View the event</a>
    ${waitlist ? "" : `<p style="margin:20px 0 0;font-size:13px;color:#4a5170">The attached calendar file adds the event to your calendar.</p>`}
    <p style="margin:24px 0 0;font-size:13px;color:#4a5170">Samuel Kobina Gyasi<br>Refined by Purpose. Working to Transform.</p>
  </div>
</div>`;
  return { text, html };
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (isRateLimited(ip)) return NextResponse.json({ error: "Too many attempts. Please try again in a minute." }, { status: 429 });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  if (body.website) return NextResponse.json({ status: "confirmed" }); // honeypot
  if (typeof body.startedAt !== "number" || Date.now() - body.startedAt < MIN_FILL_MS) {
    return NextResponse.json({ error: "Please try again." }, { status: 400 });
  }

  const slug = clean(body.slug, 100);
  const event = slug ? await getEventBySlug(slug) : null;
  if (!event) return NextResponse.json({ error: "This event could not be found." }, { status: 404 });
  const closed = closedReason(event);
  if (closed) return NextResponse.json({ error: closed }, { status: 409 });

  const name = clean(body.name, 120);
  const email = clean(body.email, 200).toLowerCase();
  const phone = clean(body.phone, 40);
  const organisation = clean(body.organisation, 160);
  if (!name) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });

  const { answers, missing } = readAnswers(event.form_fields ?? [], body.answers);
  if (missing) return NextResponse.json({ error: `Please answer: ${missing}` }, { status: 400 });

  const db = createAnonClient();
  const { data, error } = await db.rpc("register_for_event", {
    p_event_id: event.id,
    p_name: name,
    p_email: email,
    p_phone: phone,
    p_organisation: organisation,
    p_answers: answers,
    p_wants_updates: body.wantsUpdates === true,
  });

  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("already_registered")) return NextResponse.json({ error: "This email is already registered for this event." }, { status: 409 });
    if (msg.includes("registration_closed")) return NextResponse.json({ error: "Registration for this event is closed." }, { status: 409 });
    if (msg.includes("event_not_found")) return NextResponse.json({ error: "This event could not be found." }, { status: 404 });
    console.error("Event registration failed:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }

  const row = (Array.isArray(data) ? data[0] : data) as { reg_status: string; reg_note: string | null } | undefined;
  const status = row?.reg_status ?? "confirmed";

  // The registration is saved; a failed email should not turn it into an error
  if (process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const { text, html } = confirmationEmail(event, name, status, row?.reg_note ?? null);
      await resend.emails.send({
        from: `Samuel Gyasi <${FROM}>`,
        to: [email],
        subject: status === "waitlist" ? `Waiting list: ${event.title}` : `You're registered: ${event.title}`,
        text,
        html,
        ...(status === "confirmed"
          ? { attachments: [{ filename: "event.ics", content: Buffer.from(buildIcs(event, SITE)).toString("base64") }] }
          : {}),
      });
    } catch (err) {
      console.error("Registration email failed:", err);
    }
  }

  return NextResponse.json({ status });
}
