import Image from "next/image";
import Link from "next/link";

// The themes of Samuel's work, connected to his portrait like nodes in a group network.
// `reach` = connector length: the outer nodes sit higher/lower, where the circle curves away.
const LEFT_NODES = [
  { label: "Event & Logistics Coordination", reach: "outer" },
  { label: "Leadership", reach: "middle" },
  { label: "Mentorship", reach: "outer" },
];
const RIGHT_NODES = [
  { label: "Collective Intelligence", reach: "outer" },
  { label: "Research", reach: "middle" },
  { label: "Teaching", reach: "outer" },
];

export function HeroSection() {
  return (
    <section id="hero" className="phx-hero hb">
      <div className="hb-inner">
        <h1 className="hb-name">
          Samuel <em>Kobina</em> Gyasi
        </h1>
        <p className="hb-desc">
          Leader &amp; Group Intelligence Facilitator. I coordinate programs and events in collective
          intelligence, leadership and technology, and I work with organisations and communities
          across Africa.
        </p>

        <div className="hb-stage">
          <ul className="hb-nodes hb-nodes--left" aria-label="Areas of work">
            {LEFT_NODES.map((n, i) => (
              <li key={n.label} className={`hb-node hb-node--${n.reach}`} style={{ "--i": i } as React.CSSProperties}>
                {n.label}
              </li>
            ))}
          </ul>

          <div className="hb-portrait">
            <Image
              src="/photo-hero.png"
              alt="Samuel Kobina Gyasi"
              fill
              priority
              sizes="(max-width: 900px) 220px, 300px"
              className="hb-portrait-img"
            />
          </div>

          <ul className="hb-nodes hb-nodes--right" aria-label="More areas of work">
            {RIGHT_NODES.map((n, i) => (
              <li key={n.label} className={`hb-node hb-node--${n.reach}`} style={{ "--i": i + 3 } as React.CSSProperties}>
                {n.label}
              </li>
            ))}
          </ul>
        </div>

        <div className="phx-btns hb-btns">
          <Link href="/my-story" className="phx-btn-primary">
            My Story
          </Link>
          <Link href="/contact" className="phx-btn-ghost">
            Let&apos;s Connect
          </Link>
        </div>
      </div>
    </section>
  );
}
