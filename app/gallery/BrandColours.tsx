"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Check, Copy } from "lucide-react";
import styles from "./gallery.module.css";

const COLOURS = [
  {
    name: "Royal Blue",
    hex: "#3547D1",
    kente: "In kente, blue stands for peace, harmony and love.",
    meaning:
      "It is the colour of people working together: leading as a servant, building trust, and helping a group think better than any one person could alone.",
  },
  {
    name: "Gold",
    hex: "#F2B705",
    kente: "In kente, gold stands for royalty, glory and lasting worth.",
    meaning:
      "It stands for excellence, a standard rather than a ceiling, in thought, craft, character and service. On this site, gold marks what matters most.",
  },
  {
    name: "Midnight Navy",
    hex: "#0B1230",
    kente: "It echoes the black of kente, which speaks of maturity and spiritual strength.",
    meaning:
      "It is the deep ground the other colours rest on: faith, sound thinking grounded in reality and science, and character that holds when no one is watching.",
  },
] as const;

export function BrandColours() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const copy = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopied(hex);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), 1800);
    } catch {
      /* clipboard blocked: the code stays visible to copy by hand */
    }
  };

  return (
    <section className={styles.brand} aria-labelledby="brand-title">
      <div className={styles.brandPhoto}>
        <Image
          src="/gallery/brand-kente.webp"
          alt="Samuel speaking into a microphone, wearing a kente shirt in royal blue and gold"
          fill
          sizes="(max-width: 900px) 100vw, 40vw"
          style={{ objectFit: "cover", objectPosition: "center 22%" }}
        />
      </div>

      <div className={styles.brandBody}>
        <p className={styles.eyebrow}>Brand Colours</p>
        <h2 id="brand-title" className={styles.brandTitle}>
          Woven in Blue and <em>Gold</em>
        </h2>
        <p className={styles.brandIntro}>
          The blue and gold that run through this site echo kente, the handwoven cloth of Ghana, where every
          colour carries a meaning. Together they describe the work: leadership that serves, technology that
          helps people decide better, and transformation that starts with the person.
        </p>

        <ul className={styles.swatches}>
          {COLOURS.map((c) => (
            <li key={c.hex} className={styles.swatch}>
              <span className={styles.swatchChip} style={{ background: c.hex }} aria-hidden="true" />
              <div className={styles.swatchText}>
                <div className={styles.swatchHead}>
                  <h3 className={styles.swatchName}>{c.name}</h3>
                  <button
                    type="button"
                    className={styles.swatchHex}
                    onClick={() => copy(c.hex)}
                    aria-label={`Copy ${c.name} colour code ${c.hex}`}
                  >
                    {c.hex}
                    {copied === c.hex ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                  </button>
                </div>
                <p className={styles.swatchMeaning}>
                  <span className={styles.swatchKente}>{c.kente}</span> {c.meaning}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <p className={styles.brandNote}>
          Designing a flyer or programme for an event with Samuel? If you need colours, you are welcome to use
          these. Click a code to copy it. If not, your own brand or host colours are perfectly fine.
        </p>
        <p className={styles.brandTagline}>Refined by Purpose. Working to Transform.</p>
        <p className={styles.srOnly} aria-live="polite">{copied ? `${copied} copied` : ""}</p>
      </div>
    </section>
  );
}
