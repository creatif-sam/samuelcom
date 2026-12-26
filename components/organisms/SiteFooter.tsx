"use client";

import { useState, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { socialLinks } from "@/components/molecules/socialLinks";

const quickLinks = [
  { href: "/",                label: "Home"           },
  { href: "/my-story",        label: "My Story"       },
  { href: "/blog",            label: "Blog"           },
  { href: "/events",          label: "Events"         },
  { href: "/gallery",        label: "Gallery"        },
  { href: "/contact",         label: "Contact"        },
];

const legalLinks = [
  { href: "/privacy-policy",          label: "Privacy Policy"  },
  { href: "/privacy-policy#cookies",  label: "Cookie Policy"   },
];

export function SiteFooter() {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const startedAtRef = useRef(Date.now());

  async function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus("error");
      setMessage("Please enter a valid email address.");
      return;
    }
    setStatus("loading");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          company,
          startedAt: startedAtRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error);
      setStatus("success");
      setMessage(data.alreadySubscribed ? "You're already subscribed!" : "Successfully subscribed!");
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Something went wrong. Please try again.");
    }
  }

  return (
    <footer className="sf-footer">
      {/* ── NEWSLETTER SECTION ── */}
      <div className="sf-newsletter-container">
        <div className="sf-nl-wrapper">
          <div className="sf-nl-content">
            <div className="sf-nl-text">
              <h3 className="sf-nl-heading">Subscribe to my newsletter</h3>
              <p className="sf-nl-sub">Get my latest insights and thinking on leadership, intelligence, and transformation.</p>
            </div>
            <form className="sf-nl-form" onSubmit={handleSubscribe} noValidate>
              <input
                type="text"
                name="company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
              />
              <div className="sf-nl-input-wrapper">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setStatus("idle"); }}
                  placeholder="Enter your email"
                  className="sf-nl-input"
                  disabled={status === "loading" || status === "success"}
                  aria-label="Email address"
                />
                <button
                  type="submit"
                  className="sf-nl-btn"
                  disabled={status === "loading" || status === "success"}
                >
                  {status === "loading" ? "..." : status === "success" ? "Subscribed" : "Get started"}
                </button>
              </div>
              {message && (
                <p className={`sf-nl-msg ${status === "error" ? "sf-nl-msg--error" : ""}`}>
                  {message}
                </p>
              )}
            </form>
          </div>
        </div>
      </div>

      {/* ── FOOTER LINKS: brand | quick links | contact | follow ── */}
      <div className="sf-main">
        <div className="sf-brand">
          <Link href="/" className="sf-brand-logo" aria-label="Samuel Kobina Gyasi, home">
            <Image
              src="/logo-name-on-dark.png"
              alt=""
              width={1200}
              height={331}
              sizes="240px"
              className="sf-brand-logo-img sf-brand-logo-img--dark"
            />
            <Image
              src="/logo-name.png"
              alt=""
              width={1200}
              height={331}
              sizes="240px"
              className="sf-brand-logo-img sf-brand-logo-img--light"
            />
          </Link>
          <p className="sf-brand-tagline">Refined by Purpose. Working to Transform.</p>
        </div>

        <nav className="sf-links-col" aria-label="Footer">
          <h5 className="sf-links-label">Quick links</h5>
          <ul className="sf-links-list sf-links-list--split">
            {quickLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="sf-link">{link.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="sf-links-col sf-col-contact">
          <h5 className="sf-links-label">Contact</h5>
          <ul className="sf-links-list">
            <li>
              <a href="mailto:impact@samuelgyasi.com" className="sf-link">impact@samuelgyasi.com</a>
            </li>
            <li className="sf-address">Ghana · Morocco</li>
          </ul>
        </div>

        <div className="sf-links-col">
          <h5 className="sf-links-label">Follow</h5>
          <ul className="sf-social-icons">
            {socialLinks.filter((link) => link.label !== "WhatsApp").map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sf-social-icon"
                  aria-label={link.label}
                  title={link.label}
                >
                  {link.icon}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* ── FOOTER BOTTOM ── */}
      <div className="sf-bottom">
        <p className="sf-copyright" suppressHydrationWarning>
          © {new Date().getFullYear()} Samuel Kobina Gyasi. All rights reserved.
        </p>
        <ul className="sf-legal">
          {legalLinks.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="sf-link">{link.label}</Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}

