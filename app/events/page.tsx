import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { Navbar } from "@/components/organisms/Navbar";
import { SiteFooter } from "@/components/organisms/SiteFooter";
import {
  KIND_LABELS, MODE_LABELS, EVENT_TZ_LABEL, formatDate, formatDay, formatMonth, formatShortDate, formatTimeRange,
  getPublishedEvents, getSeatCounts, isPast, placeLine, seatsLeft, closedReason,
} from "@/lib/events";
import { Countdown, UpcomingList, NotifyCard } from "./EventsClient";
import styles from "./events.module.css";

// The dashboard refreshes this page straight away after a change (see /api/events/revalidate)
export const revalidate = 300;

const description =
  "Workshops, talks and trainings with Samuel Kobina Gyasi on group intelligence, leadership and digital technologies. See what is coming up and register.";

export const metadata: Metadata = {
  title: "Events",
  description,
  alternates: { canonical: "/events" },
  openGraph: { title: "Events | Samuel Kobina Gyasi", description, url: "/events" },
};

export default async function EventsPage() {
  const [events, counts] = await Promise.all([getPublishedEvents(), getSeatCounts()]);
  const now = Date.now();
  const upcoming = events.filter((e) => !isPast(e, now));
  const past = events.filter((e) => isPast(e, now)).reverse().slice(0, 6);
  const next = upcoming[0];
  const rest = upcoming.slice(1).map((e) => ({
    slug: e.slug, title: e.title, kind: e.kind,
    kindLabel: KIND_LABELS[e.kind], day: formatDay(e.starts_at), month: formatMonth(e.starts_at),
    place: `${placeLine(e)} · ${formatTimeRange(e)}`, open: !closedReason(e, now),
  }));
  const nextLeft = next ? seatsLeft(next, counts) : null;
  const nextClosed = next ? closedReason(next, now) : null;

  return (
    <>
      <Navbar />
      <main id="main" className={styles.page}>
        <section className={styles.hero}>
          <div className={styles.wrap}>
            <p className={styles.eyebrow}>Events</p>
            <h1 className={styles.heroTitle}>Gather, think together, <em>and act.</em></h1>
            <p className={styles.heroLead}>
              Workshops, talks and trainings on group intelligence, leadership and digital technologies.
              Register in a minute; a confirmation comes to your inbox.
            </p>
          </div>
        </section>

        {next && (
          <section className={`${styles.wrap} ${styles.featuredSection}`} aria-labelledby="next-title">
            <div className={styles.featured}>
              <div className={styles.featuredMedia}>
                {next.flyer_url ? (
                  <Image src={next.flyer_url} alt={`Flyer for ${next.title}`} fill sizes="(max-width: 900px) 100vw, 590px" priority />
                ) : (
                  <div className={styles.flyerPlaceholder}>{next.title}</div>
                )}
              </div>
              <div className={styles.featuredBody}>
                <div className={styles.tagRow}>
                  <span className={styles.tagGold}>Next event</span>
                  <span>{KIND_LABELS[next.kind]} · {MODE_LABELS[next.mode]}</span>
                </div>
                <h2 id="next-title" className={styles.featuredTitle}>
                  <Link href={`/events/${next.slug}`}>{next.title}</Link>
                </h2>
                <div className={styles.featuredMeta}>
                  <span className={styles.metaLine}><CalendarDays size={18} aria-hidden="true" />{formatDate(next.starts_at)} · {formatTimeRange(next)} ({EVENT_TZ_LABEL})</span>
                  <span className={styles.metaLine}><MapPin size={18} aria-hidden="true" />{placeLine(next)}</span>
                </div>
                <Countdown startsAt={next.starts_at} seatsLeft={nextLeft} />
                <div className={styles.btnRow}>
                  <Link href={`/events/${next.slug}#register`} className={styles.btnGold}>
                    {nextClosed ? "View event" : nextLeft === 0 ? "Join the waiting list" : "Register now"}
                  </Link>
                  <a href={`/events/${next.slug}/calendar`} className={styles.btnOutline}>Add to calendar</a>
                </div>
              </div>
            </div>
          </section>
        )}

        <section className={`${styles.wrap} ${styles.listSection}`}>
          <div className={styles.listGrid}>
            <div className={styles.listMain}>
              {rest.length > 0 ? (
                <UpcomingList items={rest} />
              ) : (
                <>
                  <h2 className={styles.h2} style={{ marginBottom: 18 }}>{next ? "More dates" : "Upcoming"}</h2>
                  <p className={styles.emptyNote}>
                    {next
                      ? "More dates are on the way. Leave your email and you will hear when the next one opens."
                      : "There are no upcoming events right now. Leave your email and you will hear as soon as the next one is announced."}
                  </p>
                </>
              )}

              {past.length > 0 && (
                <div className={styles.pastSection}>
                  <h2 className={styles.h2} style={{ fontSize: 26 }}>Past events</h2>
                  <div className={styles.pastGrid}>
                    {past.map((e) => (
                      <Link key={e.id} href={`/events/${e.slug}`} className={styles.pastCard}>
                        <div className={styles.pastMedia}>
                          {e.flyer_url ? (
                            <Image src={e.flyer_url} alt="" fill sizes="(max-width: 640px) 100vw, 250px" />
                          ) : (
                            <div className={styles.flyerPlaceholder}>{KIND_LABELS[e.kind]}</div>
                          )}
                        </div>
                        <span className={styles.pastTitle}>{e.title}</span>
                        <span className={styles.pastDate}>{formatShortDate(e.starts_at)} · {placeLine(e)}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <NotifyCard />
          </div>
        </section>
        <div className={styles.bottomSpace} />
      </main>
      <SiteFooter />
    </>
  );
}
