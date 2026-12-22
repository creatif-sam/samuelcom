"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDown, ArrowUp, Copy, Download, ExternalLink, ImagePlus, Pencil, Plus, Trash2, Users, X,
} from "lucide-react";
import {
  FIELD_LABELS, FLYER_BUCKET, KIND_LABELS, MODE_LABELS, formatShortDate, formatTime, isPast, slugify,
  type AgendaItem, type EventKind, type EventMode, type EventRow, type FieldType, type FormField, type Registration,
} from "@/lib/events";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

const MAX_MB = 10;
const PUBLIC_COLS = "id, slug, title, kind, mode, summary, description, flyer_url, starts_at, ends_at, venue, city, capacity, registration_open, registration_deadline, agenda, form_fields, published, created_at";

function setupSql(email: string) {
  const owner = `(select auth.jwt() ->> 'email') = '${email}'`;
  return `-- Events and registrations, managed from the dashboard
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  kind text not null default 'workshop'
    check (kind in ('workshop', 'talk', 'training', 'conference', 'other')),
  mode text not null default 'in_person'
    check (mode in ('in_person', 'online', 'hybrid')),
  summary text,
  description text,
  flyer_url text,
  flyer_path text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  venue text,
  city text,
  capacity integer check (capacity is null or capacity > 0),
  registration_open boolean not null default true,
  registration_deadline timestamptz,
  agenda jsonb not null default '[]'::jsonb,
  form_fields jsonb not null default '[]'::jsonb,
  confirmation_note text,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists events_published_start_idx
  on public.events (starts_at) where published;

create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null,
  email text not null,
  phone text,
  organisation text,
  answers jsonb not null default '{}'::jsonb,
  wants_updates boolean not null default false,
  status text not null default 'confirmed'
    check (status in ('confirmed', 'waitlist', 'cancelled')),
  created_at timestamptz not null default now()
);

-- One active registration per email per event (also serves event_id lookups)
create unique index if not exists event_registrations_one_per_email
  on public.event_registrations (event_id, lower(email)) where status <> 'cancelled';
create index if not exists event_registrations_event_idx
  on public.event_registrations (event_id, created_at);

alter table public.events enable row level security;
alter table public.event_registrations enable row level security;

-- Visitors read published events, but never the private confirmation note
revoke all on public.events from anon;
grant select (${PUBLIC_COLS})
  on public.events to anon;
revoke all on public.event_registrations from anon;

drop policy if exists "Public can view published events" on public.events;
create policy "Public can view published events"
  on public.events for select
  to anon, authenticated
  using (published = true);

drop policy if exists "Owner manages events" on public.events;
create policy "Owner manages events"
  on public.events for all
  to authenticated
  using (${owner})
  with check (${owner});

drop policy if exists "Owner manages registrations" on public.event_registrations;
create policy "Owner manages registrations"
  on public.event_registrations for all
  to authenticated
  using (${owner})
  with check (${owner});

-- Seats taken per published event (counts only, no names)
create or replace function public.event_seat_counts()
returns table (event_id uuid, taken bigint)
language sql stable security definer set search_path = ''
as $$
  select r.event_id, count(*)
  from public.event_registrations r
  join public.events e on e.id = r.event_id
  where e.published and r.status = 'confirmed'
  group by r.event_id
$$;

-- Registration from the website: checks the event is open, applies the
-- capacity (extra people go on the waiting list) and blocks duplicates
create or replace function public.register_for_event(
  p_event_id uuid, p_name text, p_email text, p_phone text,
  p_organisation text, p_answers jsonb, p_wants_updates boolean
)
returns table (reg_status text, reg_note text)
language plpgsql security definer set search_path = ''
as $$
declare
  ev public.events%rowtype;
  seats integer;
  new_status text;
begin
  select * into ev from public.events where id = p_event_id and published for update;
  if not found then
    raise exception 'event_not_found';
  end if;
  if not ev.registration_open
     or (ev.registration_deadline is not null and now() > ev.registration_deadline)
     or now() > coalesce(ev.ends_at, ev.starts_at) then
    raise exception 'registration_closed';
  end if;
  if coalesce(trim(p_name), '') = '' or p_email !~ '^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$' then
    raise exception 'invalid_details';
  end if;
  if exists (
    select 1 from public.event_registrations r
    where r.event_id = ev.id and lower(r.email) = lower(p_email) and r.status <> 'cancelled'
  ) then
    raise exception 'already_registered';
  end if;

  select count(*) into seats from public.event_registrations r
  where r.event_id = ev.id and r.status = 'confirmed';
  new_status := case when ev.capacity is not null and seats >= ev.capacity then 'waitlist' else 'confirmed' end;

  insert into public.event_registrations
    (event_id, name, email, phone, organisation, answers, wants_updates, status)
  values (
    ev.id, left(trim(p_name), 120), lower(left(trim(p_email), 200)),
    nullif(left(trim(coalesce(p_phone, '')), 40), ''),
    nullif(left(trim(coalesce(p_organisation, '')), 160), ''),
    coalesce(p_answers, '{}'::jsonb), coalesce(p_wants_updates, false), new_status
  );

  return query select new_status,
    case when new_status = 'confirmed' then ev.confirmation_note else null end;
end;
$$;

revoke all on function public.event_seat_counts() from public, anon, authenticated;
revoke all on function public.register_for_event(uuid, text, text, text, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.event_seat_counts() to anon, authenticated;
grant execute on function public.register_for_event(uuid, text, text, text, text, jsonb, boolean) to anon, authenticated;`;
}

// <input type="datetime-local"> works in this computer's clock
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
const fromLocalInput = (v: string): string | null => (v ? new Date(v).toISOString() : null);
const newId = () => `q_${Math.random().toString(36).slice(2, 8)}`;

async function refreshSite() {
  await fetch("/api/events/revalidate", { method: "POST" }).catch(() => {});
}

type Counts = Record<string, { confirmed: number; waitlist: number }>;
type Filter = "upcoming" | "past" | "drafts";

// ── EVENTS TAB ────────────────────────────────────────────────────────────
export function EventsTab({ db, userEmail, ask }: {
  db: Db;
  userEmail: string | null;
  ask: (msg: string, fn: () => Promise<void>) => void;
}) {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [counts, setCounts] = useState<Counts>({});
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [filter, setFilter] = useState<Filter>("upcoming");
  const [editing, setEditing] = useState<EventRow | null | "new">(null);
  const [viewing, setViewing] = useState<EventRow | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await db.from("events").select("*").order("starts_at", { ascending: false });
    if (error) {
      setNeedsSetup(error.code === "PGRST205" || error.code === "42P01" || /events/.test(error.message ?? ""));
      setEvents([]);
      setLoading(false);
      return;
    }
    setNeedsSetup(false);
    setEvents(data ?? []);
    const { data: regs } = await db.from("event_registrations").select("event_id,status");
    const c: Counts = {};
    for (const r of (regs ?? []) as { event_id: string; status: string }[]) {
      c[r.event_id] ??= { confirmed: 0, waitlist: 0 };
      if (r.status === "confirmed") c[r.event_id].confirmed += 1;
      if (r.status === "waitlist") c[r.event_id].waitlist += 1;
    }
    setCounts(c);
    setLoading(false);
  }, [db]);

  useEffect(() => { load(); }, [load]);

  const now = Date.now();
  const groups = useMemo(() => ({
    upcoming: events.filter((e) => e.published && !isPast(e, now)).reverse(),
    past: events.filter((e) => e.published && isPast(e, now)),
    drafts: events.filter((e) => !e.published),
  }), [events, now]);
  const shown = groups[filter];
  const totalRegs = Object.values(counts).reduce((s, c) => s + c.confirmed + c.waitlist, 0);
  const projectRef = process.env.NEXT_PUBLIC_SUPABASE_URL?.match(/https:\/\/([^.]+)\./)?.[1];

  async function togglePublish(e: EventRow) {
    const { error } = await db.from("events").update({ published: !e.published, updated_at: new Date().toISOString() }).eq("id", e.id);
    if (error) { toast.error("Update failed"); return; }
    toast.success(e.published ? "Moved to drafts" : "Published");
    await Promise.all([load(), refreshSite()]);
  }

  function remove(e: EventRow) {
    const n = (counts[e.id]?.confirmed ?? 0) + (counts[e.id]?.waitlist ?? 0);
    ask(`Delete "${e.title}"${n ? ` and its ${n} registration${n !== 1 ? "s" : ""}` : ""}? This cannot be undone.`, async () => {
      const { error } = await db.from("events").delete().eq("id", e.id);
      if (error) { toast.error("Delete failed"); return; }
      if (e.flyer_path) await db.storage.from(FLYER_BUCKET).remove([e.flyer_path]);
      toast.success("Event deleted");
      await Promise.all([load(), refreshSite()]);
    });
  }

  const FILTERS: { id: Filter; label: string }[] = [
    { id: "upcoming", label: "Upcoming" },
    { id: "past", label: "Past" },
    { id: "drafts", label: "Drafts" },
  ];

  return (
    <>
      <div className="adm-header">
        <div>
          <div className="adm-page-title">Events</div>
          <p className="adm-page-sub">
            {needsSetup ? "One-time setup needed" : `${groups.upcoming.length} upcoming · ${totalRegs} registration${totalRegs !== 1 ? "s" : ""} in total`}
          </p>
        </div>
        <div className="adm-action-row">
          <a href="/events" target="_blank" rel="noreferrer" className="adm-btn adm-btn--ghost"><ExternalLink size={14} /> View events page</a>
          {!needsSetup && (
            <button className="adm-btn adm-btn--gold" onClick={() => setEditing("new")} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Plus size={14} /> New event
            </button>
          )}
        </div>
      </div>

      {loading ? null : needsSetup ? (
        <div className="adm-gal-setup">
          <p className="adm-gal-setup-title">Create the event tables first</p>
          <p>
            Events need two tables in your Supabase database. Copy this, open the Supabase SQL editor, paste it and
            press Run. Only the account you&apos;re signed in with ({userEmail ?? "your email"}) will be able to manage
            events and see registrations. Then reload this page.
          </p>
          <pre className="adm-gal-sql">{setupSql(userEmail ?? "YOUR-LOGIN-EMAIL")}</pre>
          <div className="adm-action-row">
            <button className="adm-btn adm-btn--gold" onClick={async () => { await navigator.clipboard.writeText(setupSql(userEmail ?? "YOUR-LOGIN-EMAIL")); toast.success("SQL copied"); }}>
              <Copy size={14} /> Copy SQL
            </button>
            {projectRef && (
              <a className="adm-btn adm-btn--ghost" href={`https://supabase.com/dashboard/project/${projectRef}/sql/new`} target="_blank" rel="noreferrer">
                <ExternalLink size={14} /> Open SQL editor
              </a>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="adm-seg" role="tablist" aria-label="Filter events">
            {FILTERS.map((f) => (
              <button key={f.id} role="tab" aria-selected={filter === f.id} className={`adm-seg-btn${filter === f.id ? " active" : ""}`} onClick={() => setFilter(f.id)}>
                {f.label} <span className="adm-seg-count">{groups[f.id].length}</span>
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <div className="adm-empty" style={{ padding: "60px 0", textAlign: "center" }}>
              {events.length === 0 ? "No events yet. Create the first one." : filter === "drafts" ? "No drafts." : `No ${filter} events.`}
            </div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Event</th><th>Date</th><th>Registrations</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {shown.map((e) => {
                    const c = counts[e.id] ?? { confirmed: 0, waitlist: 0 };
                    const open = e.registration_open && !isPast(e, now);
                    return (
                      <tr key={e.id}>
                        <td style={{ maxWidth: 320 }}>
                          <div style={{ fontWeight: 600, color: "var(--adm-ink)" }}>{e.title}</div>
                          <div style={{ fontSize: 12.5, color: "var(--adm-muted)", marginTop: 3 }}>
                            {KIND_LABELS[e.kind]} · {MODE_LABELS[e.mode]}{e.city ? ` · ${e.city}` : ""}
                          </div>
                        </td>
                        <td style={{ fontSize: 13, whiteSpace: "nowrap" }}>{formatShortDate(e.starts_at)}<br /><span style={{ color: "var(--adm-muted)" }}>{formatTime(e.starts_at)}</span></td>
                        <td>
                          <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setViewing(e)} aria-label={`View registrations for ${e.title}`}>
                            <Users size={13} /> {c.confirmed}{e.capacity ? ` / ${e.capacity}` : ""}{c.waitlist ? ` · ${c.waitlist} waiting` : ""}
                          </button>
                        </td>
                        <td>
                          <span className={`adm-badge ${e.published ? "adm-badge--published" : "adm-badge--draft"}`}>{e.published ? "Published" : "Draft"}</span>
                          {e.published && !isPast(e, now) && (
                            <span className={`adm-badge ${open ? "adm-badge--new" : "adm-badge--pending"}`} style={{ marginLeft: 6 }}>{open ? "Open" : "Closed"}</span>
                          )}
                        </td>
                        <td>
                          <div className="adm-action-row">
                            <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => togglePublish(e)}>{e.published ? "Unpublish" : "Publish"}</button>
                            {e.published && (
                              <a className="adm-btn adm-btn--ghost adm-btn--sm" href={`/events/${e.slug}`} target="_blank" rel="noreferrer" aria-label={`Open ${e.title} on the site`}><ExternalLink size={13} /></a>
                            )}
                            <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setEditing(e)} aria-label={`Edit ${e.title}`}><Pencil size={13} /></button>
                            <button className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => remove(e)} aria-label={`Delete ${e.title}`}><Trash2 size={13} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {editing && (
        <EventEditor
          db={db}
          event={editing === "new" ? null : editing}
          slugsTaken={events.filter((e) => editing === "new" || e.id !== editing.id).map((e) => e.slug)}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await Promise.all([load(), refreshSite()]); }}
        />
      )}
      {viewing && (
        <RegistrationsPanel db={db} event={viewing} ask={ask} onClose={() => setViewing(null)} onChanged={load} />
      )}
    </>
  );
}

// ── EVENT EDITOR ──────────────────────────────────────────────────────────
function EventEditor({ db, event, slugsTaken, onClose, onSaved }: {
  db: Db;
  event: EventRow | null;
  slugsTaken: string[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(event?.title ?? "");
  const [slug, setSlug] = useState(event?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(event));
  const [kind, setKind] = useState<EventKind>(event?.kind ?? "workshop");
  const [mode, setMode] = useState<EventMode>(event?.mode ?? "in_person");
  const [startsAt, setStartsAt] = useState(toLocalInput(event?.starts_at ?? null));
  const [endsAtV, setEndsAt] = useState(toLocalInput(event?.ends_at ?? null));
  const [venue, setVenue] = useState(event?.venue ?? "");
  const [city, setCity] = useState(event?.city ?? "Rabat");
  const [summary, setSummary] = useState(event?.summary ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [flyerUrl, setFlyerUrl] = useState(event?.flyer_url ?? "");
  const [flyerPath, setFlyerPath] = useState(event?.flyer_path ?? "");
  const [uploading, setUploading] = useState(false);
  const [capacity, setCapacity] = useState(event?.capacity ? String(event.capacity) : "");
  const [deadline, setDeadline] = useState(toLocalInput(event?.registration_deadline ?? null));
  const [regOpen, setRegOpen] = useState(event?.registration_open ?? true);
  const [agenda, setAgenda] = useState<AgendaItem[]>(event?.agenda ?? []);
  const [fields, setFields] = useState<FormField[]>(event?.form_fields ?? []);
  const [note, setNote] = useState(event?.confirmation_note ?? "");
  const [published, setPublished] = useState(event?.published ?? false);
  const [saving, setSaving] = useState(false);

  function onTitle(v: string) {
    setTitle(v);
    if (!slugTouched) setSlug(slugify(v));
  }

  async function uploadFlyer(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast.error("Use a JPG, PNG or WebP image"); return; }
    if (file.size > MAX_MB * 1024 * 1024) { toast.error(`The image is larger than ${MAX_MB} MB`); return; }
    setUploading(true);
    const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase();
    const path = `events/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const up = await db.storage.from(FLYER_BUCKET).upload(path, file, { upsert: false, contentType: file.type });
    setUploading(false);
    if (up.error) { toast.error(`Upload failed: ${up.error.message}`); return; }
    // The old flyer is removed only when the event is saved
    setFlyerUrl(db.storage.from(FLYER_BUCKET).getPublicUrl(path).data.publicUrl as string);
    setFlyerPath(path);
  }

  const updateAgenda = (i: number, patch: Partial<AgendaItem>) => setAgenda((a) => a.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const updateField = (i: number, patch: Partial<FormField>) => setFields((f) => f.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const moveField = (i: number, d: -1 | 1) => setFields((f) => {
    const j = i + d;
    if (j < 0 || j >= f.length) return f;
    const next = [...f];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  async function save() {
    const cleanSlug = slugify(slug || title);
    if (!title.trim()) { toast.error("Give the event a title"); return; }
    if (!cleanSlug) { toast.error("Give the event a web address"); return; }
    if (slugsTaken.includes(cleanSlug)) { toast.error("Another event already uses this web address"); return; }
    if (!startsAt) { toast.error("Set when the event starts"); return; }
    if (endsAtV && new Date(endsAtV) <= new Date(startsAt)) { toast.error("The end must be after the start"); return; }
    const cap = capacity.trim() ? Number(capacity) : null;
    if (cap !== null && (!Number.isInteger(cap) || cap < 1)) { toast.error("Capacity must be a whole number, or empty for no limit"); return; }
    const cleanFields = fields
      .map((f) => ({ ...f, label: f.label.trim(), options: (f.options ?? []).map((o) => o.trim()).filter(Boolean) }))
      .filter((f) => f.label);
    const badField = cleanFields.find((f) => ["select", "radio", "checkbox"].includes(f.type) && (f.options?.length ?? 0) < 2);
    if (badField) { toast.error(`"${badField.label}" needs at least two options`); return; }

    setSaving(true);
    const payload = {
      title: title.trim(),
      slug: cleanSlug,
      kind, mode,
      starts_at: fromLocalInput(startsAt),
      ends_at: fromLocalInput(endsAtV),
      venue: venue.trim() || null,
      city: city.trim() || null,
      summary: summary.trim() || null,
      description: description.trim() || null,
      flyer_url: flyerUrl || null,
      flyer_path: flyerPath || null,
      capacity: cap,
      registration_deadline: fromLocalInput(deadline),
      registration_open: regOpen,
      agenda: agenda.map((a) => ({ time: a.time.trim(), title: a.title.trim(), note: a.note?.trim() || undefined })).filter((a) => a.title),
      form_fields: cleanFields.map((f) => ({
        id: f.id, label: f.label, type: f.type, required: f.required,
        ...(["select", "radio", "checkbox"].includes(f.type) ? { options: f.options } : {}),
      })),
      confirmation_note: note.trim() || null,
      published,
      updated_at: new Date().toISOString(),
    };
    const { error } = event
      ? await db.from("events").update(payload).eq("id", event.id)
      : await db.from("events").insert(payload);
    setSaving(false);
    if (error) { toast.error(`Save failed: ${error.message}`); return; }
    if (event?.flyer_path && event.flyer_path !== flyerPath) await db.storage.from(FLYER_BUCKET).remove([event.flyer_path]);
    toast.success(event ? "Event updated" : published ? "Event published" : "Draft saved");
    await onSaved();
  }

  const sectionTitle = (t: string) => (
    <div style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: 16, color: "var(--adm-ink)", margin: "10px 0 4px" }}>{t}</div>
  );

  return (
    <div className="adm-form-overlay" onClick={onClose}>
      <div className="adm-form-panel" style={{ width: "min(820px, 100%)" }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="ev-editor-title">
        <div className="adm-form-header">
          <div className="adm-form-title" id="ev-editor-title">{event ? "Edit event" : "New event"}</div>
          <button className="adm-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="adm-form-body">
          {sectionTitle("The event")}
          <div className="adm-field">
            <label className="adm-label" htmlFor="ev-title">Title *</label>
            <input id="ev-title" className="adm-input" value={title} onChange={(e) => onTitle(e.target.value)} placeholder="e.g. Group Intelligence Workshop" />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="ev-slug">Web address</label>
            <input id="ev-slug" className="adm-input" value={slug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }} onBlur={() => setSlug(slugify(slug))} />
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--adm-muted)" }}>samuelgyasi.com/events/{slugify(slug || title) || "…"}</p>
          </div>
          <div className="adm-form-row">
            <div className="adm-field">
              <label className="adm-label" htmlFor="ev-kind">Type</label>
              <select id="ev-kind" className="adm-select" value={kind} onChange={(e) => setKind(e.target.value as EventKind)}>
                {(Object.keys(KIND_LABELS) as EventKind[]).map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
              </select>
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="ev-mode">Format</label>
              <select id="ev-mode" className="adm-select" value={mode} onChange={(e) => setMode(e.target.value as EventMode)}>
                {(Object.keys(MODE_LABELS) as EventMode[]).map((m) => <option key={m} value={m}>{MODE_LABELS[m]}</option>)}
              </select>
            </div>
          </div>
          <div className="adm-form-row">
            <div className="adm-field">
              <label className="adm-label" htmlFor="ev-start">Starts *</label>
              <input id="ev-start" type="datetime-local" className="adm-input" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="ev-end">Ends</label>
              <input id="ev-end" type="datetime-local" className="adm-input" value={endsAtV} onChange={(e) => setEndsAt(e.target.value)} />
            </div>
          </div>
          <div className="adm-form-row">
            <div className="adm-field">
              <label className="adm-label" htmlFor="ev-venue">{mode === "online" ? "Platform (e.g. Zoom)" : "Venue"}</label>
              <input id="ev-venue" className="adm-input" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder={mode === "online" ? "Zoom" : "e.g. UM6P Rabat campus"} />
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="ev-city">City</label>
              <input id="ev-city" className="adm-input" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="ev-summary">Short summary (one or two sentences, used in link previews)</label>
            <textarea id="ev-summary" className="adm-textarea" style={{ minHeight: 64 }} maxLength={300} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </div>
          <div className="adm-field">
            <label className="adm-label" htmlFor="ev-desc">About this event (leave a blank line between paragraphs)</label>
            <textarea id="ev-desc" className="adm-textarea" style={{ minHeight: 130 }} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div className="adm-field">
            <span className="adm-label">Flyer or photo</span>
            <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
              {flyerUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={flyerUrl} alt="Current flyer" style={{ width: 120, height: 90, objectFit: "cover", borderRadius: 10, border: "1px solid var(--adm-line, rgba(15,23,42,.1))" }} />
              )}
              <label className="adm-btn adm-btn--ghost" style={{ cursor: "pointer" }}>
                <ImagePlus size={14} /> {uploading ? "Uploading…" : flyerUrl ? "Replace image" : "Upload image"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => uploadFlyer(e.target.files?.[0])} disabled={uploading} />
              </label>
              {flyerUrl && <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => { setFlyerUrl(""); setFlyerPath(""); }}>Remove</button>}
            </div>
          </div>

          {sectionTitle("Programme")}
          {agenda.map((a, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "100px 1fr 1fr auto", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <input className="adm-input" aria-label={`Time for item ${i + 1}`} placeholder="09:00" value={a.time} onChange={(e) => updateAgenda(i, { time: e.target.value })} />
              <input className="adm-input" aria-label={`Title for item ${i + 1}`} placeholder="Session title" value={a.title} onChange={(e) => updateAgenda(i, { title: e.target.value })} />
              <input className="adm-input" aria-label={`Note for item ${i + 1}`} placeholder="Short note (optional)" value={a.note ?? ""} onChange={(e) => updateAgenda(i, { note: e.target.value })} />
              <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => setAgenda((x) => x.filter((_, j) => j !== i))} aria-label={`Remove item ${i + 1}`}><Trash2 size={13} /></button>
            </div>
          ))}
          <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setAgenda((a) => [...a, { time: "", title: "" }])}><Plus size={13} /> Add programme item</button>

          {sectionTitle("Registration")}
          <div className="adm-form-row">
            <div className="adm-field">
              <label className="adm-label" htmlFor="ev-cap">Capacity (empty = no limit)</label>
              <input id="ev-cap" type="number" min={1} className="adm-input" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
            </div>
            <div className="adm-field">
              <label className="adm-label" htmlFor="ev-deadline">Registration closes</label>
              <input id="ev-deadline" type="datetime-local" className="adm-input" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
          </div>
          <p style={{ margin: "-4px 0 12px", fontSize: 12, color: "var(--adm-muted)" }}>
            When the event is full, new people join a waiting list. Times use this computer&apos;s clock.
          </p>
          <div className="adm-field" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input type="checkbox" id="ev-open" checked={regOpen} onChange={(e) => setRegOpen(e.target.checked)} style={{ width: 16, height: 16, accentColor: "#f2b705" }} />
            <label htmlFor="ev-open" className="adm-label" style={{ margin: 0 }}>Registration is open</label>
          </div>

          <div style={{ fontSize: 13, color: "var(--adm-muted)", margin: "6px 0 10px", lineHeight: 1.5 }}>
            Every form asks for <strong>name</strong> and <strong>email</strong> (required), <strong>phone</strong> and <strong>organisation</strong> (optional). Add this event&apos;s own questions below.
          </div>
          {fields.map((f, i) => (
            <div key={f.id} style={{ border: "1px solid rgba(15,23,42,.12)", borderRadius: 14, padding: 14, marginBottom: 10, background: "rgba(255,255,255,.6)" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 200px", gap: 8 }}>
                <input className="adm-input" aria-label={`Question ${i + 1}`} placeholder="Question" value={f.label} onChange={(e) => updateField(i, { label: e.target.value })} />
                <select className="adm-select" aria-label={`Answer type for question ${i + 1}`} value={f.type} onChange={(e) => updateField(i, { type: e.target.value as FieldType, options: f.options?.length ? f.options : ["", ""] })}>
                  {(Object.keys(FIELD_LABELS) as FieldType[]).map((t) => <option key={t} value={t}>{FIELD_LABELS[t]}</option>)}
                </select>
              </div>
              {["select", "radio", "checkbox"].includes(f.type) && (
                <textarea
                  className="adm-textarea" style={{ minHeight: 70, marginTop: 8 }}
                  aria-label={`Options for question ${i + 1}, one per line`} placeholder="One option per line"
                  value={(f.options ?? []).join("\n")}
                  onChange={(e) => updateField(i, { options: e.target.value.split("\n") })}
                />
              )}
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--adm-ink)", marginRight: "auto" }}>
                  <input type="checkbox" checked={f.required} onChange={(e) => updateField(i, { required: e.target.checked })} style={{ accentColor: "#f2b705" }} /> Required
                </label>
                <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => moveField(i, -1)} disabled={i === 0} aria-label={`Move question ${i + 1} up`}><ArrowUp size={13} /></button>
                <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => moveField(i, 1)} disabled={i === fields.length - 1} aria-label={`Move question ${i + 1} down`}><ArrowDown size={13} /></button>
                <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => setFields((x) => x.filter((_, j) => j !== i))} aria-label={`Remove question ${i + 1}`}><Trash2 size={13} /></button>
              </div>
            </div>
          ))}
          <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setFields((f) => [...f, { id: newId(), label: "", type: "text", required: false }])}><Plus size={13} /> Add a question</button>

          {sectionTitle("Confirmation email")}
          <div className="adm-field">
            <label className="adm-label" htmlFor="ev-note">Private note for registered people (join link, directions, what to bring). Sent only in the confirmation email.</label>
            <textarea id="ev-note" className="adm-textarea" style={{ minHeight: 80 }} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          <div className="adm-field" style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
            <input type="checkbox" id="ev-pub" checked={published} onChange={(e) => setPublished(e.target.checked)} style={{ width: 16, height: 16, accentColor: "#f2b705" }} />
            <label htmlFor="ev-pub" className="adm-label" style={{ margin: 0 }}>Published (visible on samuelgyasi.com/events)</label>
          </div>
        </div>
        <div className="adm-form-actions">
          <button className="adm-btn adm-btn--ghost" onClick={onClose}>Cancel</button>
          <button className="adm-btn adm-btn--gold" onClick={save} disabled={saving || uploading}>
            {saving ? "Saving…" : event ? "Save changes" : published ? "Publish event" : "Save draft"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── REGISTRATIONS ─────────────────────────────────────────────────────────
function csvCell(v: string): string {
  const s = /^[=+\-@]/.test(v) ? `'${v}` : v; // keep spreadsheet formulas from running
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function RegistrationsPanel({ db, event, ask, onClose, onChanged }: {
  db: Db;
  event: EventRow;
  ask: (msg: string, fn: () => Promise<void>) => void;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [rows, setRows] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const fields = event.form_fields ?? [];

  const load = useCallback(async () => {
    const { data, error } = await db.from("event_registrations").select("*").eq("event_id", event.id).order("created_at", { ascending: true });
    if (error) toast.error("Could not load registrations");
    setRows(data ?? []);
    setLoading(false);
  }, [db, event.id]);
  useEffect(() => { load(); }, [load]);

  async function setStatus(r: Registration, status: Registration["status"]) {
    const { error } = await db.from("event_registrations").update({ status }).eq("id", r.id);
    if (error) { toast.error(error.code === "23505" ? "This email already has an active registration" : "Update failed"); return; }
    await Promise.all([load(), onChanged(), refreshSite()]);
  }

  function remove(r: Registration) {
    ask(`Remove ${r.name}'s registration?`, async () => {
      const { error } = await db.from("event_registrations").delete().eq("id", r.id);
      if (error) { toast.error("Remove failed"); return; }
      toast.success("Registration removed");
      await Promise.all([load(), onChanged(), refreshSite()]);
    });
  }

  const answerText = (r: Registration, f: FormField) => {
    const v = r.answers?.[f.id];
    return Array.isArray(v) ? v.join("; ") : v ?? "";
  };

  function exportCsv() {
    const head = ["Registered", "Name", "Email", "Phone", "Organisation", "Status", "Wants updates", ...fields.map((f) => f.label)];
    const lines = rows.map((r) => [
      new Date(r.created_at).toLocaleString("en-GB"), r.name, r.email, r.phone ?? "", r.organisation ?? "",
      r.status, r.wants_updates ? "Yes" : "No", ...fields.map((f) => answerText(r, f)),
    ]);
    const csv = "\ufeff" + [head, ...lines].map((l) => l.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.slug}-registrations.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyEmails() {
    const list = rows.filter((r) => r.status === "confirmed").map((r) => r.email).join(", ");
    if (!list) { toast.error("No confirmed registrations yet"); return; }
    await navigator.clipboard.writeText(list);
    toast.success("Confirmed emails copied");
  }

  const confirmed = rows.filter((r) => r.status === "confirmed").length;
  const waiting = rows.filter((r) => r.status === "waitlist").length;

  return (
    <div className="adm-form-overlay" onClick={onClose}>
      <div className="adm-form-panel" style={{ width: "min(1100px, 100%)" }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="ev-regs-title">
        <div className="adm-form-header">
          <div>
            <div className="adm-form-title" id="ev-regs-title">Registrations · {event.title}</div>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--adm-muted)" }}>
              {confirmed} confirmed{event.capacity ? ` of ${event.capacity}` : ""}{waiting ? ` · ${waiting} on the waiting list` : ""}
            </p>
          </div>
          <button className="adm-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="adm-form-body">
          <div className="adm-action-row" style={{ marginBottom: 14 }}>
            <button className="adm-btn adm-btn--gold adm-btn--sm" onClick={exportCsv} disabled={!rows.length}><Download size={13} /> Export CSV</button>
            <button className="adm-btn adm-btn--ghost adm-btn--sm" onClick={copyEmails}><Copy size={13} /> Copy confirmed emails</button>
          </div>
          {loading ? null : rows.length === 0 ? (
            <div className="adm-empty" style={{ padding: "40px 0", textAlign: "center" }}>No registrations yet.</div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Name</th><th>Contact</th>
                    {fields.map((f) => <th key={f.id}>{f.label}</th>)}
                    <th>Status</th><th>Registered</th><th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} style={r.status === "cancelled" ? { opacity: 0.55 } : undefined}>
                      <td style={{ fontWeight: 600, color: "var(--adm-ink)" }}>{r.name}{r.organisation && <div style={{ fontWeight: 400, fontSize: 12.5, color: "var(--adm-muted)" }}>{r.organisation}</div>}</td>
                      <td style={{ fontSize: 13 }}><a href={`mailto:${r.email}`}>{r.email}</a>{r.phone && <div style={{ color: "var(--adm-muted)" }}>{r.phone}</div>}</td>
                      {fields.map((f) => <td key={f.id} style={{ fontSize: 13, maxWidth: 220 }}>{answerText(r, f) || "—"}</td>)}
                      <td>
                        <select className="adm-select" style={{ minWidth: 130, padding: "6px 10px" }} aria-label={`Status for ${r.name}`} value={r.status} onChange={(e) => setStatus(r, e.target.value as Registration["status"])}>
                          <option value="confirmed">Confirmed</option>
                          <option value="waitlist">Waiting list</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td style={{ fontSize: 12.5, whiteSpace: "nowrap", color: "var(--adm-muted)" }}>{formatShortDate(r.created_at)}</td>
                      <td><button className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => remove(r)} aria-label={`Remove ${r.name}`}><Trash2 size={13} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
