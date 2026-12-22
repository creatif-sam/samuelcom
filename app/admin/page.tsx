"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import {
  LayoutDashboard, BarChart3, FileText, Users, MessageSquare,
  Mail, Star, Images, CalendarDays,
} from "lucide-react";

// Import types
import type {
  BlogPost, Subscriber, Message, EmailLog, EmailTemplate, InboundEmail,
  PageViewRow, AnalyticsData, Testimonial, Tab, MailSubTab
} from "./components/types";

// Import components
import { OverviewTab, AnalyticsTab } from "./components/OverviewAnalytics";
import { PostsTab, PostModal } from "./components/PostsComponents";
import { SubscribersTab } from "./components/SubscribersTab";
import { MsgsTab } from "./components/MessagesComponents";
import { MailTab } from "./components/MailComponents";
import { TplModal } from "./components/MailModals";
import { TestimonialsTab, TestimonialModal } from "./components/TestimonialsComponents";
import { AdminTopbar } from "./components/AdminTopbar";
import { GalleryTab } from "./components/GalleryTab";
import { EventsTab } from "./components/EventsTab";

const NAV: { id: Tab; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { id: "overview",     label: "Overview",      Icon: LayoutDashboard },
  { id: "analytics",    label: "Analytics",     Icon: BarChart3       },
  { id: "posts",        label: "Blog Posts",    Icon: FileText        },
  { id: "events",       label: "Events",        Icon: CalendarDays    },
  { id: "subscribers",  label: "Subscribers",   Icon: Users           },
  { id: "messages",     label: "Messages",      Icon: MessageSquare   },
  { id: "mail",         label: "Mail",          Icon: Mail            },
  { id: "testimonials", label: "Testimonials",  Icon: Star            },
  { id: "gallery",      label: "Gallery",       Icon: Images          },
];

export default function AdminPage() {
  const [tab, setTab]             = useState<Tab>("overview");
  const [mailSub, setMailSub]     = useState<MailSubTab>("compose");
  const [posts, setPosts]         = useState<BlogPost[]>([]);
  const [subs, setSubs]           = useState<Subscriber[]>([]);
  const [msgs, setMsgs]           = useState<Message[]>([]);
  const [logs, setLogs]           = useState<EmailLog[]>([]);
  const [inbox, setInbox]         = useState<InboundEmail[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading]     = useState(true);
  const [showPost, setShowPost]   = useState(false);
  const [editPost, setEditPost]   = useState<BlogPost | null>(null);
  const [showTpl, setShowTpl]     = useState(false);
  const [editTpl, setEditTpl]     = useState<EmailTemplate | null>(null);
  const [showTestimonial, setShowTestimonial] = useState(false);
  const [editTestimonial, setEditTestimonial] = useState<Testimonial | null>(null);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [confirm, setConfirm]     = useState<{ msg: string; fn: () => Promise<void> } | null>(null);
  const [navOpen, setNavOpen]     = useState(false);
  const [lastSync, setLastSync]   = useState<Date | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const router = useRouter();

  const db = createClient();

  const handleLogout = async () => {
    await db.auth.signOut();
    router.push("/auth/login");
  };

  const loadPosts = useCallback(async () => {
    const { data } = await db.from("main_blog_posts").select("*").order("created_at", { ascending: false });
    setPosts(data ?? []);
  }, [db]);

  const loadSubs = useCallback(async () => {
    const { data } = await db.from("newsletter_subscribers").select("*").order("created_at", { ascending: false });
    setSubs(data ?? []);
  }, [db]);

  const loadMsgs = useCallback(async () => {
    const { data } = await db.from("contact_messages").select("*").order("created_at", { ascending: false });
    setMsgs(data ?? []);
  }, [db]);

  const loadMail = useCallback(async () => {
    const [lR, iR, tR] = await Promise.all([
      db.from("email_logs").select("*").order("sent_at", { ascending: false }),
      db.from("inbound_emails").select("*").order("received_at", { ascending: false }),
      db.from("email_templates").select("*").order("created_at", { ascending: false }),
    ]);
    setLogs(lR.data ?? []);
    setInbox(iR.data ?? []);
    setTemplates(tR.data ?? []);
  }, [db]);

  const loadAnalytics = useCallback(async () => {
    // Supabase returns at most 1,000 rows per request, so fetch in pages
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const PAGE = 1000;
    const views: PageViewRow[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db.from("page_views").select("page_path,visitor_id,created_at")
        .gte("created_at", since)
        .order("created_at", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error || !data) break;
      views.push(...data);
      if (data.length < PAGE) break;
    }
    const totalViews     = views.length;
    const uniqueVisitors = new Set(views.map((v) => v.visitor_id)).size;
    const pc = views.reduce((a, v) => { a[v.page_path] = (a[v.page_path] ?? 0) + 1; return a; }, {} as Record<string, number>);
    const topPages = Object.entries(pc).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([path, count]) => ({ path, count }));
    const dailyViews: { date: string; count: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d   = new Date(Date.now() - i * 86400000);
      const str = d.toISOString().slice(0, 10);
      dailyViews.push({ date: str, count: views.filter((v) => v.created_at.slice(0, 10) === str).length });
    }
    setAnalytics({ totalViews, uniqueVisitors, topPages, dailyViews });
  }, [db]);

  const loadTestimonials = useCallback(async () => {
    const { data } = await db.from("testimonials").select("*").order("sort_order", { ascending: true }).order("created_at", { ascending: false });
    setTestimonials(data ?? []);
  }, [db]);

  // Fetch everything without blanking the screen (used by the topbar refresh button)
  const refresh = useCallback(async () => {
    await Promise.all([loadPosts(), loadSubs(), loadMsgs(), loadMail(), loadAnalytics(), loadTestimonials()]);
    setLastSync(new Date());
  }, [loadPosts, loadSubs, loadMsgs, loadMail, loadAnalytics, loadTestimonials]);

  const load = useCallback(async () => {
    setLoading(true);
    await refresh();
    setLoading(false);
  }, [refresh]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    db.auth.getUser().then(({ data }) => setUserEmail(data.user?.email ?? null));
  }, [db]);

  const unreadMsgs   = msgs.filter((m) => !m.read).length;
  const unreadInbox  = inbox.filter((e) => !e.read).length;
  const pendingTestimonials = testimonials.filter((t) => !t.published).length;

  function ask(msg: string, fn: () => Promise<void>) { setConfirm({ msg, fn }); }
  function go(t: Tab, mailInbox?: boolean) {
    setTab(t);
    if (mailInbox) setMailSub("inbox");
    setNavOpen(false);
  }
  const current = NAV.find((n) => n.id === tab) ?? NAV[0];

  return (
    <div className="adm-layout">
      {/* Sidebar */}
      <aside className={`adm-sidebar${navOpen ? " adm-sidebar--open" : ""}`}>
        <div className="adm-logo">
          <Image src="/logo-mark.png" alt="Samuel Kobina Gyasi logo" width={256} height={241} priority />
          <div className="adm-logo-text">
            <span className="adm-logo-name">Samuel K. Gyasi</span>
            <span className="adm-logo-sub">Admin Dashboard</span>
          </div>
        </div>
        <nav className="adm-nav">
          {NAV.map(({ id, label, Icon }) => {
            const badge = id === "messages" && unreadMsgs > 0 ? unreadMsgs
                        : id === "mail"     && unreadInbox > 0 ? unreadInbox
                        : id === "testimonials" && pendingTestimonials > 0 ? pendingTestimonials
                        : null;
            return (
              <button key={id} className={`adm-nav-item${tab === id ? " active" : ""}`} onClick={() => go(id)}>
                <Icon size={15} />
                <span style={{ flex: 1 }}>{label}</span>
                {badge !== null && <span className="adm-nav-badge">{badge}</span>}
              </button>
            );
          })}
        </nav>
      </aside>

      {navOpen && <div className="adm-overlay-backdrop" onClick={() => setNavOpen(false)} />}

      {/* Main */}
      <main className="adm-main">
        <AdminTopbar
          tabLabel={current.label}
          TabIcon={current.Icon}
          onOpenNav={() => setNavOpen(true)}
          unreadMsgs={unreadMsgs}
          unreadInbox={unreadInbox}
          pendingTestimonials={pendingTestimonials}
          onGo={go}
          onNewPost={() => { setEditPost(null); setShowPost(true); }}
          onRefresh={refresh}
          lastSync={lastSync}
          userEmail={userEmail}
          onLogout={handleLogout}
        />
        {loading ? (
          <div className="adm-loading"><div className="adm-loading-dot"/><div className="adm-loading-dot"/><div className="adm-loading-dot"/></div>
        ) : (
          <>
            {tab === "overview"     && <OverviewTab posts={posts} subs={subs} msgs={msgs} logs={logs} analytics={analytics} pendingTestimonials={pendingTestimonials} onNav={go} />}
            {tab === "analytics"    && <AnalyticsTab analytics={analytics} />}
            {tab === "posts"        && (
              <PostsTab
                posts={posts}
                onNew={() => { setEditPost(null); setShowPost(true); }}
                onEdit={(p) => { setEditPost(p); setShowPost(true); }}
                onDelete={(id, title) => ask(`Delete "${title}"?`, async () => {
                  const { error } = await db.from("main_blog_posts").delete().eq("id", id);
                  if (error) { toast.error("Delete failed"); return; }
                  toast.success("Post deleted"); await loadPosts();
                })}
                onToggle={async (id, val) => {
                  const { error } = await db.from("main_blog_posts").update({ published: val }).eq("id", id);
                  if (error) { toast.error("Update failed"); return; }
                  toast.success(val ? "Published" : "Unpublished"); await loadPosts();
                }}
              />
            )}
            {tab === "subscribers"  && (
              <SubscribersTab
                subs={subs}
                onDelete={(id: string, email: string) => ask(`Remove ${email}?`, async () => {
                  const { error } = await db.from("newsletter_subscribers").delete().eq("id", id);
                  if (error) { toast.error("Remove failed"); return; }
                  toast.success("Removed"); await loadSubs();
                })}
              />
            )}
            {tab === "messages"     && (
              <MsgsTab
                msgs={msgs}
                templates={templates}
                onRead={async (id) => { await db.from("contact_messages").update({ read: true }).eq("id", id); await loadMsgs(); }}
              />
            )}
            {tab === "mail"         && (
              <MailTab
                sub={mailSub} setSub={setMailSub}
                logs={logs} inbox={inbox} templates={templates}
                onReload={loadMail} db={db}
                onEditTpl={(t) => { setEditTpl(t); setShowTpl(true); }}
                onNewTpl={() => { setEditTpl(null); setShowTpl(true); }}
                onDeleteTpl={(id, name) => ask(`Delete template "${name}"?`, async () => {
                  const r = await fetch(`/api/mail/templates?id=${id}`, { method: "DELETE" });
                  if (!r.ok) { toast.error("Delete failed"); return; }
                  toast.success("Template deleted"); await loadMail();
                })}
              />
            )}
            {tab === "gallery"      && <GalleryTab db={db} userEmail={userEmail} ask={ask} />}
            {tab === "events"       && <EventsTab db={db} userEmail={userEmail} ask={ask} />}
            {tab === "testimonials" && (
              <TestimonialsTab
                testimonials={testimonials}
                onNew={() => { setEditTestimonial(null); setShowTestimonial(true); }}
                onEdit={(t) => { setEditTestimonial(t); setShowTestimonial(true); }}
                onDelete={(id, name) => ask(`Delete testimonial from "${name}"?`, async () => {
                  const { error } = await db.from("testimonials").delete().eq("id", id);
                  if (error) { toast.error("Delete failed"); return; }
                  toast.success("Deleted"); await loadTestimonials();
                })}
                onToggle={async (id, val) => {
                  const { error } = await db.from("testimonials").update({ published: val }).eq("id", id);
                  if (error) { toast.error("Update failed"); return; }
                  toast.success(val ? "Published" : "Unpublished"); await loadTestimonials();
                }}
              />
            )}
          </>
        )}
      </main>

      {showTestimonial && (
        <TestimonialModal
          testimonial={editTestimonial}
          onClose={() => setShowTestimonial(false)}
          onSave={async () => { setShowTestimonial(false); await loadTestimonials(); }}
          db={db}
        />
      )}
      {showPost && (
        <PostModal post={editPost} posts={posts} onClose={() => setShowPost(false)} onSave={async () => { setShowPost(false); await loadPosts(); }} db={db} />
      )}
      {showTpl && (
        <TplModal tpl={editTpl} onClose={() => setShowTpl(false)} onSave={async () => { setShowTpl(false); await loadMail(); }} />
      )}
      {confirm && (
        <div className="adm-form-overlay" onClick={() => setConfirm(null)}>
          <div className="adm-confirm-box" onClick={(e) => e.stopPropagation()}>
            <p className="adm-confirm-msg">{confirm.msg}</p>
            <div className="adm-form-actions" style={{ marginTop: 0, paddingTop: 0, border: "none" }}>
              <button className="adm-btn adm-btn--ghost" onClick={() => setConfirm(null)}>Cancel</button>
              <button className="adm-btn adm-btn--danger" onClick={async () => { await confirm.fn(); setConfirm(null); }}>Confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

