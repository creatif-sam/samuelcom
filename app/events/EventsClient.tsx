"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { EventKind } from "@/lib/events";
import styles from "./events.module.css";

// ── Countdown to the next event (stays still with Reduce Motion: it only updates once a minute) ──
export function Countdown({ startsAt, seatsLeft }: { startsAt: string; seatsLeft: number | null }) {
  const target = new Date(startsAt).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const diff = now === null ? null : Math.max(0, target - now);
  const days = diff === null ? "–" : String(Math.floor(diff / 86_400_000));
  const hours = diff === null ? "–" : String(Math.floor((diff % 86_400_000) / 3_600_000)).padStart(2, "0");
  const mins = diff === null ? "–" : String(Math.floor((diff % 3_600_000) / 60_000)).padStart(2, "0");
  const cells = [
    { n: days, l: "Days" },
    { n: hours, l: "Hours" },
    { n: mins, l: "Minutes" },
    seatsLeft === null ? { n: "Free", l: "Entry" } : { n: String(seatsLeft), l: "Seats left" },
  ];
  return (
    <div className={styles.countdown} role="timer" aria-label={diff === null ? "Countdown" : `Starts in ${days} days, ${hours} hours and ${mins} minutes`}>
      {cells.map((c) => (
        <div key={c.l} className={styles.countCell}>
          <div className={styles.countNum}>{c.n}</div>
          <div className={styles.countLbl}>{c.l}</div>
        </div>
      ))}
    </div>
  );
}

// ── Upcoming list with type filters ──
export interface ListItem {
  slug: string; title: string; kind: EventKind; kindLabel: string;
  day: string; month: string; place: string; open: boolean;
}

export function UpcomingList({ items }: { items: ListItem[] }) {
  const kinds = useMemo(() => {
    const seen = new Map<EventKind, string>();
    items.forEach((i) => seen.set(i.kind, i.kindLabel));
    return Array.from(seen.entries());
  }, [items]);
  const [kind, setKind] = useState<EventKind | "all">("all");
  const shown = kind === "all" ? items : items.filter((i) => i.kind === kind);

  return (
    <>
      <div className={styles.listHead}>
        <h2 className={styles.h2}>Upcoming</h2>
        {kinds.length > 1 && (
          <div className={styles.filters} role="group" aria-label="Filter by type">
            <button type="button" aria-pressed={kind === "all"} className={`${styles.filter} ${kind === "all" ? styles.filterActive : ""}`} onClick={() => setKind("all")}>All</button>
            {kinds.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={kind === k} className={`${styles.filter} ${kind === k ? styles.filterActive : ""}`} onClick={() => setKind(k)}>
                {label}s
              </button>
            ))}
          </div>
        )}
      </div>
      {shown.map((e) => (
        <div key={e.slug} className={styles.row}>
          <div className={styles.rowDate} aria-hidden="true">
            <div className={styles.rowDay}>{e.day}</div>
            <div className={styles.rowMonth}>{e.month}</div>
          </div>
          <div className={styles.rowBody}>
            <div className={styles.rowKind}>{e.kindLabel}</div>
            <Link href={`/events/${e.slug}`} className={styles.rowTitle}>
              <span className="sr-only">{e.day} {e.month}: </span>{e.title}
            </Link>
            <div className={styles.rowPlace}>{e.place}</div>
          </div>
          <Link href={`/events/${e.slug}#register`} className={styles.btnSmall} aria-label={`${e.open ? "Register for" : "View"} ${e.title}`}>
            {e.open ? "Register" : "View"}
          </Link>
        </div>
      ))}
    </>
  );
}

// ── "Hear about new events": the existing newsletter signup ──
export function NotifyCard() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const startedAt = useRef<number>(0);
  useEffect(() => { startedAt.current = Date.now(); }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const company = (e.currentTarget.elements.namedItem("company") as HTMLInputElement | null)?.value ?? "";
    setState("sending");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, company, startedAt: startedAt.current }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
      setState("done");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Something went wrong.");
      setState("error");
    }
  }

  return (
    <aside className={styles.side} aria-labelledby="notify-title">
      <p className={styles.eyebrow} style={{ margin: 0 }}>Stay informed</p>
      <h2 id="notify-title" className={styles.sideTitle}>Hear about new events first</h2>
      {state === "done" ? (
        <p className={styles.sideText}>Thank you. You will get an email when the next event opens for registration.</p>
      ) : (
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p className={styles.sideText}>One short email when registration opens. No spam; unsubscribe any time.</p>
          <label htmlFor="notify-email" className="sr-only">Email address</label>
          <input
            id="notify-email" type="email" required autoComplete="email" placeholder="you@example.com"
            value={email} onChange={(e) => setEmail(e.target.value)}
            className={styles.input}
            style={{ background: "transparent", color: "var(--ink)", borderColor: "var(--rule-strong)" }}
          />
          <input type="text" name="company" tabIndex={-1} autoComplete="off" className={styles.hp} aria-hidden="true" />
          <button type="submit" className={styles.btnGold} disabled={state === "sending"}>
            {state === "sending" ? "Signing up…" : "Notify me"}
          </button>
          {state === "error" && <p role="alert" style={{ margin: 0, fontSize: 14, color: "var(--danger)" }}>{message}</p>}
        </form>
      )}
    </aside>
  );
}
