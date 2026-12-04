"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell, ChevronRight, ExternalLink, LogOut, Mail, Menu, MessageSquare, Plus, RefreshCw, Star,
} from "lucide-react";
import type { Tab } from "./types";

type OpenMenu = "notifications" | "account" | null;

interface Props {
  tabLabel: string;
  TabIcon: React.ComponentType<{ size?: number }>;
  onOpenNav: () => void;
  unreadMsgs: number;
  unreadInbox: number;
  pendingTestimonials: number;
  onGo: (t: Tab, mailInbox?: boolean) => void;
  onNewPost: () => void;
  onRefresh: () => Promise<void>;
  lastSync: Date | null;
  userEmail: string | null;
  onLogout: () => void;
}

function ago(d: Date | null, now: number) {
  if (!d) return "Not synced yet";
  const mins = Math.floor((now - d.getTime()) / 60000);
  if (mins < 1) return "Updated just now";
  if (mins < 60) return `Updated ${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return `Updated ${hrs} h ago`;
}

export function AdminTopbar({
  tabLabel, TabIcon, onOpenNav, unreadMsgs, unreadInbox, pendingTestimonials, onGo, onNewPost,
  onRefresh, lastSync, userEmail, onLogout,
}: Props) {
  const [menu, setMenu] = useState<OpenMenu>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const barRef = useRef<HTMLDivElement>(null);

  // Keep the "updated x min ago" label fresh
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  // Close menus on outside click or Escape
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const unread = unreadMsgs + unreadInbox + pendingTestimonials;
  const initials = (userEmail ?? "S").slice(0, 1).toUpperCase();
  const toggle = (m: Exclude<OpenMenu, null>) => setMenu((cur) => (cur === m ? null : m));

  async function refresh() {
    setRefreshing(true);
    try { await onRefresh(); } finally { setRefreshing(false); setNow(Date.now()); }
  }

  return (
    <div className="adm-topbar" ref={barRef}>
      <div className="adm-topbar-left">
        <button className="adm-topbar-menu" onClick={onOpenNav} aria-label="Open menu">
          <Menu size={18} />
        </button>
        <span className="adm-topbar-icon" aria-hidden="true"><TabIcon size={15} /></span>
        <nav className="adm-crumbs" aria-label="Breadcrumb">
          <button className="adm-crumb" onClick={() => onGo("overview")}>Dashboard</button>
          {tabLabel !== "Overview" && (
            <>
              <ChevronRight size={13} aria-hidden="true" />
              <span className="adm-crumb adm-crumb--current" aria-current="page">{tabLabel}</span>
            </>
          )}
        </nav>
      </div>

      <div className="adm-topbar-right">
        <button className="adm-btn adm-btn--gold adm-topbar-new" onClick={onNewPost}>
          <Plus size={14} /> <span>New post</span>
        </button>

        <span className="adm-topbar-sync">{refreshing ? "Refreshing…" : ago(lastSync, now)}</span>
        <button
          className={`adm-topbar-btn${refreshing ? " is-spinning" : ""}`}
          onClick={refresh}
          disabled={refreshing}
          aria-label="Refresh data"
          title={ago(lastSync, now)}
        >
          <RefreshCw size={16} />
        </button>

        <div className="adm-topbar-pop">
          <button
            className="adm-topbar-btn"
            onClick={() => toggle("notifications")}
            aria-label={unread ? `${unread} unread notifications` : "Notifications"}
            aria-expanded={menu === "notifications"}
            aria-haspopup="true"
          >
            <Bell size={16} />
            {unread > 0 && <span className="adm-topbar-dot">{unread > 9 ? "9+" : unread}</span>}
          </button>
          {menu === "notifications" && (
            <div className="adm-dropdown" role="menu">
              <p className="adm-dropdown-title">Notifications</p>
              {unread === 0 ? (
                <p className="adm-dropdown-empty">You&apos;re all caught up.</p>
              ) : (
                <>
                  {unreadMsgs > 0 && (
                    <button role="menuitem" className="adm-dropdown-item" onClick={() => { setMenu(null); onGo("messages"); }}>
                      <MessageSquare size={15} />
                      <span>{unreadMsgs} unread message{unreadMsgs !== 1 ? "s" : ""}</span>
                    </button>
                  )}
                  {pendingTestimonials > 0 && (
                    <button role="menuitem" className="adm-dropdown-item" onClick={() => { setMenu(null); onGo("testimonials"); }}>
                      <Star size={15} />
                      <span>{pendingTestimonials} testimon{pendingTestimonials !== 1 ? "ies" : "y"} to review</span>
                    </button>
                  )}
                  {unreadInbox > 0 && (
                    <button role="menuitem" className="adm-dropdown-item" onClick={() => { setMenu(null); onGo("mail", true); }}>
                      <Mail size={15} />
                      <span>{unreadInbox} unread email{unreadInbox !== 1 ? "s" : ""}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <a href="/" target="_blank" rel="noreferrer" className="adm-topbar-btn" aria-label="View site in a new tab" title="View site">
          <ExternalLink size={16} />
        </a>

        <div className="adm-topbar-pop">
          <button
            className="adm-topbar-avatar"
            onClick={() => toggle("account")}
            aria-label="Account menu"
            aria-expanded={menu === "account"}
            aria-haspopup="true"
          >
            {initials}
          </button>
          {menu === "account" && (
            <div className="adm-dropdown" role="menu">
              <p className="adm-dropdown-title">Signed in as</p>
              <p className="adm-dropdown-email">{userEmail ?? "—"}</p>
              <div className="adm-dropdown-sep" />
              <a role="menuitem" href="/" target="_blank" rel="noreferrer" className="adm-dropdown-item">
                <ExternalLink size={15} /><span>View site</span>
              </a>
              <button role="menuitem" className="adm-dropdown-item adm-dropdown-item--danger" onClick={onLogout}>
                <LogOut size={15} /><span>Log out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
