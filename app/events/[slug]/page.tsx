import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, MapPin } from "lucide-react";
import { Navbar } from "@/components/organisms/Navbar";
import { SiteFooter } from "@/components/organisms/SiteFooter";
import {
  KIND_LABELS, MODE_LABELS, EVENT_TZ_LABEL, closedReason, formatDate, formatTimeRange, formatShortDate,
  getEventBySlug, getPublishedEvents, getSeatCounts, isPast, placeLine, seatsLeft,
} from "@/lib/events";
import { RegisterForm } from "./RegisterForm";
import styles from "../events.module.css";

export const revalidate = 300;

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://samuelgyasi.com";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const e = await getEventBySlug(slug);
  if (!e) return { title: "Event not found" };
  const description = e.summary || `${KIND_LABELS[e.kind]} with Samuel Kobina Gyasi on ${formatShortDate(e.starts_at)}. ${placeLine(e)}.`;
  return {
    title: e.title,
    description,
    alternates: { canonical: `/events/${e.slug}` },
    openGraph: {
      title: `${e.title} | Samuel Kobina Gyasi`,
      description,
      url: `/events/${e.slug}`,
      ...(e.flyer_url ? { images: [{ url: e.flyer_url }] } : {}),
    },
  };
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [event, all, counts] = await Promise.all([getEventBySlug(slug), getPublishedEvents(), getSeatCounts()]);
  if (!event) notFound();

  const now = Date.now();
  const others = all.filter((e) => !isPast(e, now) && e.id !== event.id).slice(0, 4);
  const left = seatsLeft(event, counts);
  const closed = closedReason(event, now);
  const paragraphs = (event.description ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    startDate: event.starts_at,
    ...(event.ends_at ? { endDate: event.ends_at } : {}),
    eventAttendanceMode: event.mode === "online"
      ? "https://schema.org/OnlineEventAttendanceMode"
      : event.mode === "hybrid" ? "https://schema.org/MixedEventAttendanceMode" : "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: event.mode === "online"
      ? { "@type": "VirtualLocation", url: `${SITE}/events/${event.slug}` }
      : { "@type": "Place", name: event.venue ?? event.city ?? "Venue to be announced", address: event.city ?? undefined },
    ...(event.flyer_url ? { image: [event.flyer_url] } : {}),
    description: event.summary ?? undefined,
    organizer: { "@type": "Person", name: "Samuel Kobina Gyasi", url: SITE },
    url: `${SITE}/events/${event.slug}`,
  };

  return (
    <>
      <Navbar />
      <main id="main" className={styles.page}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
        <nav aria-label="Other events" className={styles.strip}>
          <div className={`${styles.wrap} ${styles.stripInner}`}>
            <span className={styles.stripLabel}>{others.length ? "Coming up" : "Events"}</span>
            <span className={`${styles.chip} ${styles.chipActive}`} aria-current="page">{formatShortDate(event.starts_at)} · {event.title}</span>
            {others.map((o) => (
              <Link key={o.id} href={`/events/${o.slug}`} className={styles.chip}>{formatShortDate(o.starts_at)} · {o.title}</Link>
            ))}
            <Link href="/events" className={styles.chip}>All events</Link>
          </div>
        </nav>

        <header className={`${styles.wrap} ${styles.detailHead}`}>
          <p className={styles.eyebrow}>{KIND_LABELS[event.kind]} · {MODE_LABELS[event.mode]}</p>
          <h1 className={styles.detailTitle}>{event.title}</h1>
          <div className={styles.detailMeta}>
            <span className={styles.metaLine}><CalendarDays size={18} aria-hidden="true" />{formatDate(event.starts_at)}</span>
            <span className={styles.metaLine}><Clock size={18} aria-hidden="true" />{formatTimeRange(event)} ({EVENT_TZ_LABEL})</span>
            <span className={styles.metaLine}><MapPin size={18} aria-hidden="true" />{placeLine(event)}</span>
          </div>
        </header>

        <div className={`${styles.wrap} ${styles.detailGrid}`}>
          <div className={styles.detailMain}>
            <div className={styles.detailMedia}>
              {event.flyer_url ? (
                <Image src={event.flyer_url} alt={`Flyer for ${event.title}`} fill sizes="(max-width: 900px) 100vw, 720px" priority />
              ) : (
                <div className={styles.flyerPlaceholder}>{event.title}</div>
              )}
            </div>

            {(paragraphs.length > 0 || event.summary) && (
              <section aria-labelledby="about-title">
                <h2 id="about-title" className={styles.h2Small}>About this event</h2>
                <div className={styles.prose}>
                  {(paragraphs.length ? paragraphs : [event.summary as string]).map((p, i) => <p key={i}>{p}</p>)}
                </div>
              </section>
            )}

            {event.agenda?.length > 0 && (
              <section aria-labelledby="programme-title">
                <h2 id="programme-title" className={styles.h2Small}>Programme</h2>
                <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {event.agenda.map((a, i) => (
                    <li key={i} className={styles.agendaItem}>
                      <div className={styles.agendaRail} aria-hidden="true"><span className={styles.agendaDot} /><span className={styles.agendaLine} /></div>
                      <div className={styles.agendaTime}>{a.time}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className={styles.agendaTitle}>{a.title}</div>
                        {a.note && <div className={styles.agendaNote}>{a.note}</div>}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <div className={styles.host}>
              <div className={styles.hostPhoto}><Image src="/favicon.png" alt="" fill sizes="72px" style={{ objectFit: "cover" }} /></div>
              <div>
                <div className={styles.hostLabel}>Facilitator</div>
                <div className={styles.hostName}>Samuel Kobina Gyasi</div>
                <div className={styles.hostRole}>Leader and group intelligence facilitator</div>
              </div>
            </div>
          </div>

          <aside className={styles.aside} id="register">
            <RegisterForm
              slug={event.slug}
              title={event.title}
              fields={event.form_fields ?? []}
              capacity={event.capacity}
              seatsLeft={left}
              closed={closed}
              ended={isPast(event, now)}
            />
            {!isPast(event, now) && <a href={`/events/${event.slug}/calendar`} className={styles.calLink}>Add to calendar</a>}
          </aside>
        </div>
        <div className={styles.bottomSpace} />
      </main>
      <SiteFooter />
    </>
  );
}
