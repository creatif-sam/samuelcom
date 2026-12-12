"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Copy, Eye, EyeOff, ExternalLink, ImagePlus, Trash2 } from "lucide-react";
import { CATEGORY_LABELS, type GalleryCategory } from "@/lib/gallery-shared";

const BUCKET = "main_blog_images";
const CATEGORIES = Object.keys(CATEGORY_LABELS) as GalleryCategory[];
const MAX_MB = 20;

interface Row {
  id: string; url: string; storage_path: string | null;
  width: number; height: number; alt: string; caption: string | null;
  category: GalleryCategory; published: boolean; sort_order: number; created_at: string;
}

function setupSql(email: string) {
  return `-- Photo gallery: photos uploaded from the dashboard
create table if not exists public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  storage_path text,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  alt text not null,
  caption text,
  category text not null default 'event'
    check (category in ('headshot', 'speaking', 'event')),
  published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists gallery_photos_listing_idx
  on public.gallery_photos (sort_order, created_at desc) where published;

alter table public.gallery_photos enable row level security;

-- Anyone can see published photos
create policy "Public can view published gallery photos"
  on public.gallery_photos for select
  to anon, authenticated
  using (published = true);

-- Only the site owner's account can add, edit or remove photos
create policy "Owner manages gallery photos"
  on public.gallery_photos for all
  to authenticated
  using ((select auth.jwt() ->> 'email') = '${email}')
  with check ((select auth.jwt() ->> 'email') = '${email}');`;
}

async function imageSize(file: File): Promise<{ width: number; height: number }> {
  const bmp = await createImageBitmap(file);
  const size = { width: bmp.width, height: bmp.height };
  bmp.close();
  return size;
}

// Tell the site to rebuild /gallery and My Story now instead of within 5 minutes
async function refreshSite() {
  await fetch("/api/gallery/revalidate", { method: "POST" }).catch(() => {});
}

export function GalleryTab({ db, userEmail, ask }: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any;
  userEmail: string | null;
  ask: (msg: string, fn: () => Promise<void>) => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [category, setCategory] = useState<GalleryCategory>("event");
  const [caption, setCaption] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await db.from("gallery_photos").select("*")
      .order("sort_order", { ascending: true }).order("created_at", { ascending: false });
    if (error) {
      // Table not created yet
      setNeedsSetup(error.code === "PGRST205" || error.code === "42P01" || /gallery_photos/.test(error.message ?? ""));
      setRows([]);
    } else {
      setNeedsSetup(false);
      setRows(data ?? []);
    }
    setLoading(false);
  }, [db]);

  useEffect(() => { load(); }, [load]);

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    setProgress({ done: 0, total: list.length });
    let ok = 0;
    for (const [i, file] of list.entries()) {
      try {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use JPG, PNG or WebP");
        if (file.size > MAX_MB * 1024 * 1024) throw new Error(`Larger than ${MAX_MB} MB`);
        const { width, height } = await imageSize(file);
        const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase();
        const path = `gallery/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const up = await db.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: file.type });
        if (up.error) throw new Error(up.error.message);
        const url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl as string;
        const text = caption.trim();
        const { error } = await db.from("gallery_photos").insert({
          url, storage_path: path, width, height, category,
          caption: text || null,
          alt: text ? `Samuel Kobina Gyasi: ${text}` : `Samuel Kobina Gyasi, ${CATEGORY_LABELS[category].toLowerCase()} photo`,
        });
        if (error) {
          await db.storage.from(BUCKET).remove([path]);
          throw new Error(error.message);
        }
        ok += 1;
      } catch (err) {
        toast.error(`${file.name}: ${err instanceof Error ? err.message : "upload failed"}`);
      }
      setProgress({ done: i + 1, total: list.length });
    }
    setProgress(null);
    if (fileRef.current) fileRef.current.value = "";
    if (ok > 0) {
      toast.success(`${ok} photo${ok !== 1 ? "s" : ""} added`);
      setCaption("");
      await Promise.all([load(), refreshSite()]);
    }
  }

  async function update(id: string, patch: Partial<Row>, message?: string) {
    const { error } = await db.from("gallery_photos").update(patch).eq("id", id);
    if (error) { toast.error("Update failed"); return; }
    if (message) toast.success(message);
    await Promise.all([load(), refreshSite()]);
  }

  function remove(row: Row) {
    ask(`Delete this photo${row.caption ? ` ("${row.caption}")` : ""}? It will disappear from the gallery.`, async () => {
      const { error } = await db.from("gallery_photos").delete().eq("id", row.id);
      if (error) { toast.error("Delete failed"); return; }
      if (row.storage_path) await db.storage.from(BUCKET).remove([row.storage_path]);
      toast.success("Photo deleted");
      await Promise.all([load(), refreshSite()]);
    });
  }

  const visible = rows.filter((r) => r.published).length;
  const projectRef = process.env.NEXT_PUBLIC_SUPABASE_URL?.match(/https:\/\/([^.]+)\./)?.[1];

  return (
    <>
      <div className="adm-header">
        <div>
          <div className="adm-page-title">Gallery</div>
          <p className="adm-page-sub">
            {needsSetup ? "One-time setup needed" : `${visible} uploaded photo${visible !== 1 ? "s" : ""} live · plus the built-in photos`}
          </p>
        </div>
        <a href="/gallery" target="_blank" rel="noreferrer" className="adm-btn adm-btn--ghost">
          <ExternalLink size={14} /> View gallery
        </a>
      </div>

      {loading ? null : needsSetup ? (
        <div className="adm-gal-setup">
          <p className="adm-gal-setup-title">Create the photo table first</p>
          <p>
            Uploads need one table in your Supabase database. Copy this, open the Supabase SQL editor, paste it
            and press Run. Only the account you&apos;re signed in with ({userEmail ?? "your email"}) will be able to
            change photos. Then reload this page.
          </p>
          <pre className="adm-gal-sql">{setupSql(userEmail ?? "YOUR-LOGIN-EMAIL")}</pre>
          <div className="adm-action-row">
            <button
              className="adm-btn adm-btn--gold"
              onClick={async () => { await navigator.clipboard.writeText(setupSql(userEmail ?? "YOUR-LOGIN-EMAIL")); toast.success("SQL copied"); }}
            >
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
          <div className="adm-gal-upload">
            <div className="adm-gal-upload-fields">
              <label className="adm-field">
                <span className="adm-label">Type</span>
                <select className="adm-select" value={category} onChange={(e) => setCategory(e.target.value as GalleryCategory)}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                </select>
              </label>
              <label className="adm-field" style={{ flex: 1 }}>
                <span className="adm-label">Caption (optional)</span>
                <input
                  className="adm-input"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="e.g. Keynote at UM6P · March 2026"
                  maxLength={90}
                />
              </label>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              onChange={(e) => upload(e.target.files)}
            />
            <button className="adm-btn adm-btn--gold" onClick={() => fileRef.current?.click()} disabled={progress !== null}>
              <ImagePlus size={16} />
              {progress ? `Uploading ${progress.done + 1 > progress.total ? progress.total : progress.done + 1} of ${progress.total}…` : "Choose photos to upload"}
            </button>
            <p className="adm-gal-hint">
              JPG, PNG or WebP up to {MAX_MB} MB each. Upload the highest quality you have; visitors download it
              as a JPG. The type and caption apply to every photo in this upload and can be changed below.
            </p>
          </div>

          {rows.length === 0 ? (
            <p className="adm-empty">No uploaded photos yet. The built-in photos are already on the gallery.</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead><tr><th>Photo</th><th>Caption</th><th>Type</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} style={r.published ? undefined : { opacity: 0.55 }}>
                      <td>
                        <a href={r.url} target="_blank" rel="noreferrer" className="adm-gal-thumb" aria-label="Open full-size photo">
                          <Image src={r.url} alt={r.alt} width={r.width} height={r.height} sizes="96px" />
                        </a>
                        <div className="adm-gal-size">{r.width} × {r.height}</div>
                      </td>
                      <td style={{ minWidth: 200 }}>
                        <input
                          className="adm-input"
                          defaultValue={r.caption ?? ""}
                          placeholder="Add a caption"
                          maxLength={90}
                          aria-label="Caption"
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v !== (r.caption ?? "")) {
                              update(r.id, {
                                caption: v || null,
                                alt: v ? `Samuel Kobina Gyasi: ${v}` : `Samuel Kobina Gyasi, ${CATEGORY_LABELS[r.category].toLowerCase()} photo`,
                              }, "Caption saved");
                            }
                          }}
                        />
                      </td>
                      <td>
                        <select
                          className="adm-select"
                          value={r.category}
                          aria-label="Type"
                          onChange={(e) => update(r.id, { category: e.target.value as GalleryCategory }, "Type updated")}
                        >
                          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                        </select>
                      </td>
                      <td>
                        <span className={`adm-badge ${r.published ? "adm-badge--published" : "adm-badge--draft"}`}>
                          {r.published ? "Live" : "Hidden"}
                        </span>
                      </td>
                      <td>
                        <div className="adm-action-row">
                          <button
                            className="adm-btn adm-btn--ghost adm-btn--sm"
                            onClick={() => update(r.id, { published: !r.published }, r.published ? "Hidden from the gallery" : "Shown on the gallery")}
                          >
                            {r.published ? <><EyeOff size={13} /> Hide</> : <><Eye size={13} /> Show</>}
                          </button>
                          <button className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => remove(r)} aria-label="Delete photo">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
