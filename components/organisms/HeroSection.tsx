"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

// Professional-context photos only: no church settings or church logos. Landscape shots
// with the face in the top third, so the text along the bottom never covers it.
// `pos` / `posMobile` keep the face in frame for the wide desktop and tall phone crops.
const SLIDES = [
  {
    src: "/gallery/um6p-vision-2030.webp",
    alt: "Samuel presenting the programme at a UM6P Vision 2030 event",
    pos: "center 30%",
    posMobile: "72% center",
  },
  {
    src: "/gallery/ci-conference-talk.webp",
    alt: "Samuel presenting at the Collective Intelligence Conference in the US",
    pos: "center 22%",
    posMobile: "48% center",
  },
  {
    src: "/gallery/um6p-talk.webp",
    alt: "Samuel speaking at a climate awareness session at UM6P",
    pos: "center 24%",
    posMobile: "36% center",
  },
  {
    src: "/gallery/ghasam.webp",
    alt: "Samuel speaking at a GHASAM gathering",
    pos: "center 30%",
    posMobile: "48% center",
  },
];

const SLIDE_MS = 7000;

export function HeroSection() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [focused, setFocused] = useState(false);
  const [mounted, setMounted] = useState(false); // load the other photos only after the first one
  const touchX = useRef<number | null>(null);
  const count = SLIDES.length;

  useEffect(() => {
    setMounted(true);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);

  const go = useCallback((i: number) => setIndex(((i % count) + count) % count), [count]);
  const next = useCallback(() => go(index + 1), [go, index]);
  const prev = useCallback(() => go(index - 1), [go, index]);

  const running = playing && !focused;

  return (
    <section
      id="hero"
      className="hs"
      aria-roledescription="carousel"
      aria-label="Samuel at work"
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") next();
        if (e.key === "ArrowLeft") prev();
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) (dx < 0 ? next : prev)();
      }}
    >
      <div className="hs-slides">
        {SLIDES.map((s, i) =>
          i === 0 || mounted ? (
            <div
              key={s.src}
              className={`hs-slide${i === index ? " is-active" : ""}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={i !== index}
              style={{ "--pos": s.pos, "--pos-m": s.posMobile } as React.CSSProperties}
            >
              <Image src={s.src} alt={s.alt} fill priority={i === 0} sizes="100vw" className="hs-img" />
            </div>
          ) : null,
        )}
      </div>
      <div className="hs-shade" aria-hidden="true" />

      <div className="hs-content">
        <div className="hs-copy">
          <p className="hs-eyebrow">Leader &amp; Group Intelligence Facilitator</p>
          <h1 className="hs-name">
            Samuel <em>Kobina</em> Gyasi
          </h1>
          <p className="hs-desc">
            I&apos;m Samuel, a leader and collective intelligence facilitator helping people and teams
            think together and act. Turning abstract ideas into concrete results.
          </p>
          <div className="phx-btns hs-btns">
            <Link href="/my-story" className="phx-btn-primary">
              My Story
            </Link>
            <Link href="/contact" className="hs-btn-ghost">
              Let&apos;s Connect
            </Link>
          </div>
        </div>

        <div className="hs-bar">
          <p className="hs-count" aria-live={running ? "off" : "polite"}>
            <span className="sr-only">Photo </span>
            {String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </p>
          <div className="hs-controls">
            <div className="hs-progress" aria-hidden="true">
              {SLIDES.map((s, i) => (
                <span key={s.src} className={`hs-seg${i < index ? " is-done" : ""}`}>
                  {i === index && (
                    <span
                      key={index}
                      className="hs-seg-fill"
                      style={{
                        animationDuration: `${SLIDE_MS}ms`,
                        animationPlayState: running ? "running" : "paused",
                        width: playing ? undefined : "100%",
                        animationName: playing ? undefined : "none",
                      }}
                      onAnimationEnd={next}
                    />
                  )}
                </span>
              ))}
            </div>
            <button type="button" className="hs-btn" onClick={prev} aria-label="Previous photo">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button
              type="button"
              className="hs-btn"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Pause slideshow" : "Play slideshow"}
            >
              {playing ? (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M8 5v14M16 5v14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M8 5l11 7-11 7z" fill="currentColor" />
                </svg>
              )}
            </button>
            <button type="button" className="hs-btn" onClick={next} aria-label="Next photo">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M9 18l6-6-6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
