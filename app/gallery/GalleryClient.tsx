"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { CATEGORY_LABELS, downloadName, type GalleryCategory, type Photo } from "@/lib/gallery-shared";
import { BrandColours } from "./BrandColours";
import styles from "./gallery.module.css";

type Filter = "all" | GalleryCategory;
const FILTER_ORDER: Filter[] = ["all", "headshot", "speaking", "event"];

function downloadHref(photo: Photo, index: number) {
  const q = new URLSearchParams({ src: photo.src, name: downloadName(photo, index) });
  return `/api/gallery/download?${q.toString()}`;
}

function DownloadLink({ photo, index, label = "Download", solid = false }: { photo: Photo; index: number; label?: string; solid?: boolean }) {
  const png = /\.png($|\?)/i.test(photo.src);
  return (
    <a
      className={`${styles.download}${solid ? ` ${styles.downloadSolid}` : ""}`}
      href={downloadHref(photo, index)}
      download
      aria-label={`Download ${photo.caption ?? photo.alt} as ${png ? "PNG" : "JPG"}`}
      onClick={(e) => e.stopPropagation()}
    >
      <Download size={15} aria-hidden="true" />
      {label}
    </a>
  );
}

export function GalleryClient({ photos }: { photos: Photo[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [active, setActive] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  // Keep each photo's position in the full list so download names stay stable across filters
  const indexed = useMemo(() => photos.map((p, i) => ({ p, i })), [photos]);
  const shown = filter === "all" ? indexed : indexed.filter(({ p }) => p.category === filter);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: photos.length, headshot: 0, speaking: 0, event: 0 };
    photos.forEach((p) => { c[p.category] += 1; });
    return c;
  }, [photos]);

  const total = shown.length;
  const open = (pos: number) => {
    lastFocused.current = document.activeElement as HTMLElement;
    setActive(pos);
  };
  const close = useCallback(() => setActive(null), []);
  const step = useCallback(
    (dir: 1 | -1) => setActive((i) => (i === null ? i : (i + dir + total) % total)),
    [total],
  );

  // Lightbox: keyboard controls, scroll lock, focus in and back out
  useEffect(() => {
    if (active === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [active, close, step]);
  useEffect(() => {
    if (active === null) lastFocused.current?.focus();
  }, [active]);

  const current = active === null ? null : shown[active];

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Photo Gallery</p>
        <h1 className={styles.title}>
          Photos for Your <em>Event</em>
        </h1>
        <p className={styles.sub}>
          Download photos of Samuel for event flyers, programmes, posters and articles. Each download is a
          full-quality image file.
        </p>
        <p className={styles.note}>
          Free to use when promoting an event Samuel is part of or writing about his work. Please don&apos;t
          alter his likeness or use the photos to advertise products. Need a particular shot?{" "}
          <Link href="/contact">Get in touch</Link>.
        </p>
      </header>

      <div className={styles.filters} role="tablist" aria-label="Filter photos">
        {FILTER_ORDER.filter((f) => f === "all" || counts[f] > 0).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            className={`${styles.chip}${filter === f ? ` ${styles.chipActive}` : ""}`}
            onClick={() => { setFilter(f); setActive(null); }}
          >
            {f === "all" ? "All photos" : CATEGORY_LABELS[f]}
            <span className={styles.chipCount}>{counts[f]}</span>
          </button>
        ))}
      </div>

      <div className={styles.grid}>
        {shown.map(({ p, i }, pos) => (
          <figure key={p.src} className={styles.tile}>
            <button
              type="button"
              className={styles.tileImg}
              onClick={() => open(pos)}
              aria-label={`View larger: ${p.alt}`}
            >
              <Image
                src={p.src}
                alt={p.alt}
                width={p.width}
                height={p.height}
                sizes="(max-width:640px) 100vw, (max-width:1100px) 50vw, 33vw"
              />
            </button>
            <figcaption className={styles.tileFoot}>
              <span className={styles.tileText}>
                <span className={styles.tileCaption}>{p.caption ?? CATEGORY_LABELS[p.category]}</span>
                <span className={styles.tileSize}>{p.width} × {p.height}</span>
              </span>
              <DownloadLink photo={p} index={i} />
            </figcaption>
          </figure>
        ))}
      </div>

      <BrandColours />

      {current && active !== null && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          onClick={close}
          onTouchStart={(e) => { touchStartX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchStartX.current;
            if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
            touchStartX.current = null;
          }}
        >
          <button ref={closeRef} type="button" className={`${styles.lbBtn} ${styles.lbClose}`} onClick={close} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
          {total > 1 && (
            <>
              <button type="button" className={`${styles.lbBtn} ${styles.lbPrev}`} onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous photo">
                <ChevronLeft size={26} aria-hidden="true" />
              </button>
              <button type="button" className={`${styles.lbBtn} ${styles.lbNext}`} onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next photo">
                <ChevronRight size={26} aria-hidden="true" />
              </button>
            </>
          )}
          <figure className={styles.lbFigure} onClick={(e) => e.stopPropagation()}>
            <Image
              key={current.p.src}
              src={current.p.src}
              alt={current.p.alt}
              width={current.p.width}
              height={current.p.height}
              sizes="100vw"
              className={styles.lbImg}
              priority
            />
            <figcaption className={styles.lbCaption}>
              <span>
                {current.p.caption ?? current.p.alt}
                <span className={styles.lbCount}> · {active + 1} / {total}</span>
              </span>
              <DownloadLink photo={current.p} index={current.i} solid />
            </figcaption>
          </figure>
        </div>
      )}
    </div>
  );
}
