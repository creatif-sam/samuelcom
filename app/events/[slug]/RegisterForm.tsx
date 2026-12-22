"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import type { FormField } from "@/lib/events";
import styles from "../events.module.css";

type Answers = Record<string, string | string[]>;

export function RegisterForm({ slug, title, fields, capacity, seatsLeft, closed, ended }: {
  slug: string;
  title: string;
  fields: FormField[];
  capacity: number | null;
  seatsLeft: number | null;
  closed: string | null;
  ended: boolean;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [answers, setAnswers] = useState<Answers>({});
  const [wantsUpdates, setWantsUpdates] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "confirmed" | "waitlist">("idle");
  const [error, setError] = useState("");
  const startedAt = useRef(0);
  useEffect(() => { startedAt.current = Date.now(); }, []);

  const full = seatsLeft === 0;
  const taken = capacity && seatsLeft !== null ? capacity - seatsLeft : 0;

  function setAnswer(id: string, v: string) { setAnswers((a) => ({ ...a, [id]: v })); }
  function toggle(id: string, option: string) {
    setAnswers((a) => {
      const cur = Array.isArray(a[id]) ? (a[id] as string[]) : [];
      return { ...a, [id]: cur.includes(option) ? cur.filter((o) => o !== option) : [...cur, option] };
    });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const missing = fields.find((f) => f.required && f.type === "checkbox" && !(answers[f.id] as string[] | undefined)?.length);
    if (missing) { setError(`Please answer: ${missing.label}`); return; }
    const website = (e.currentTarget.elements.namedItem("website") as HTMLInputElement | null)?.value ?? "";
    setState("sending");
    try {
      const res = await fetch("/api/events/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, name, email, phone, organisation, answers, wantsUpdates, website, startedAt: startedAt.current }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
      setState(json.status === "waitlist" ? "waitlist" : "confirmed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setState("idle");
    }
  }

  if (state === "confirmed" || state === "waitlist") {
    return (
      <div className={styles.form} role="status">
        <div className={styles.done}>
          <span className={styles.doneIcon}><Check size={28} aria-hidden="true" /></span>
          <h2 className={styles.formTitle}>{state === "waitlist" ? "You're on the waiting list" : "You're registered"}</h2>
          <p className={styles.doneText}>
            {state === "waitlist"
              ? `${title} is full right now. We have your details and will email ${email} if a seat opens.`
              : `A confirmation for ${title} is on its way to ${email}, with a calendar invite attached.`}
          </p>
          <Link href="/events" className={styles.btnOutline} style={{ color: "#f2b705", borderColor: "#f2b705" }}>See other events</Link>
        </div>
      </div>
    );
  }

  if (closed) {
    return (
      <div className={styles.form}>
        <p className={styles.eyebrow}>{ended ? "Past event" : "Registration"}</p>
        <h2 className={styles.formTitle}>{ended ? "This event has ended" : "Registration closed"}</h2>
        <p className={styles.closed}>{ended ? "Thank you to everyone who took part." : closed} Take a look at what is coming up next.</p>
        <Link href="/events" className={styles.btnGold}>See upcoming events</Link>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={submit} aria-labelledby="reg-title" noValidate={false}>
      <p className={styles.eyebrow}>Register</p>
      <h2 id="reg-title" className={styles.formTitle}>{full ? "Join the waiting list" : "Save your seat"}</h2>
      {capacity ? (
        <>
          <div className={styles.seatsRow}><span>{full ? "Full · waiting list open" : `${seatsLeft} of ${capacity} seats left`}</span><span>Free</span></div>
          <div className={styles.seatsBar} aria-hidden="true"><div className={styles.seatsFill} style={{ width: `${Math.min(100, (taken / capacity) * 100)}%` }} /></div>
        </>
      ) : (
        <div className={styles.seatsRow}><span>Open to all</span><span>Free</span></div>
      )}

      <label className={styles.field}>
        <span>Full name <span className={styles.req} aria-hidden="true">*</span></span>
        <input className={styles.input} required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
      </label>
      <label className={styles.field}>
        <span>Email <span className={styles.req} aria-hidden="true">*</span></span>
        <input className={styles.input} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} />
      </label>
      <label className={styles.field}>
        <span>Phone (optional)</span>
        <input className={styles.input} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} />
      </label>
      <label className={styles.field}>
        <span>Organisation (optional)</span>
        <input className={styles.input} autoComplete="organization" value={organisation} onChange={(e) => setOrganisation(e.target.value)} maxLength={160} />
      </label>

      {fields.map((f) => {
        const label = <>{f.label}{f.required && <> <span className={styles.req} aria-hidden="true">*</span></>}</>;
        if (f.type === "radio" || f.type === "checkbox") {
          return (
            <fieldset key={f.id} className={styles.field}>
              <legend>{label}</legend>
              {(f.options ?? []).map((o) => (
                <label key={o} className={styles.choice}>
                  {f.type === "radio" ? (
                    <input type="radio" name={f.id} required={f.required} checked={answers[f.id] === o} onChange={() => setAnswer(f.id, o)} />
                  ) : (
                    <input type="checkbox" checked={Array.isArray(answers[f.id]) && (answers[f.id] as string[]).includes(o)} onChange={() => toggle(f.id, o)} />
                  )}
                  {o}
                </label>
              ))}
            </fieldset>
          );
        }
        return (
          <label key={f.id} className={styles.field}>
            <span>{label}</span>
            {f.type === "select" ? (
              <select className={styles.input} required={f.required} value={(answers[f.id] as string) ?? ""} onChange={(e) => setAnswer(f.id, e.target.value)}>
                <option value="">Choose one</option>
                {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : f.type === "textarea" ? (
              <textarea className={styles.input} required={f.required} rows={3} maxLength={2000} value={(answers[f.id] as string) ?? ""} onChange={(e) => setAnswer(f.id, e.target.value)} />
            ) : (
              <input className={styles.input} required={f.required} maxLength={300} value={(answers[f.id] as string) ?? ""} onChange={(e) => setAnswer(f.id, e.target.value)} />
            )}
          </label>
        );
      })}

      <label className={styles.check}>
        <input type="checkbox" checked={wantsUpdates} onChange={(e) => setWantsUpdates(e.target.checked)} />
        Email me about future events
      </label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className={styles.hp} aria-hidden="true" />
      {error && <p className={styles.formError} role="alert">{error}</p>}
      <button type="submit" className={styles.btnGold} disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : full ? "Join the waiting list" : "Confirm registration"}
      </button>
      <p className={styles.formNote}>
        Your details are used only for this event. See the <Link href="/privacy-policy" style={{ color: "#c3ccff" }}>privacy policy</Link>.
      </p>
    </form>
  );
}
