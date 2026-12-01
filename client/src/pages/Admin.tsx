import { useState } from "react";
import { Link } from "wouter";
import { Activity, ArrowUpRight, Ban, Check, Eye, FileText, MessageCircle, Shield, Trash2, Users } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { trpc } from "@/lib/trpc";

export default function AdminPage() {
  const [status, setStatus] = useState<"open" | "reviewed" | "dismissed">("open");
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();
  const stats = trpc.admin.stats.useQuery(undefined, { enabled: me.data?.role === "admin" });
  const reports = trpc.admin.reports.useQuery({ status }, { enabled: me.data?.role === "admin" });
  const moderate = trpc.admin.moderate.useMutation({ onSuccess: async () => { await utils.admin.reports.invalidate(); await utils.admin.stats.invalidate(); } });
  if (me.isLoading) return <div className="page-content"><div className="loading-stack" aria-label="Loading administrator desk"><div/></div></div>;
  if (!me.data || me.data.role !== "admin") return <div className="page-content"><div className="auth-required"><div className="eyebrow">PRIVATE OWNER DESK</div><h1>Reserved for the owner.</h1><p>QuietForum’s administrator handles reports, account safety, and site activity from this private desk.</p><Link href="/login" className="button button-primary"><Shield size={15}/> Owner sign in</Link></div></div>;
  const cards = [
    { label: "Total accounts", value: stats.data?.accounts, icon: Users, caption: "Owner account" },
    { label: "Active · 7 days", value: stats.data?.active7d, icon: Activity, caption: "Authenticated activity" },
    { label: "Recent · 5 minutes", value: stats.data?.active5m, icon: Activity, caption: "Recently authenticated" },
    { label: "Discussions", value: stats.data?.posts, icon: FileText, caption: `${stats.data?.comments ?? "—"} replies` },
  ];
  const perform = (reportId: number, action: "dismiss" | "lock" | "remove" | "ban") => {
    if ((action === "remove" || action === "ban") && !window.confirm(action === "remove" ? "Remove this content? This cannot be undone from the report queue." : "Ban the reported account and revoke its sessions?")) return;
    const reasons = { dismiss: "Reviewed; no action needed.", lock: "Locked after moderator review.", remove: "Removed after moderator review of report.", ban: "Account banned after moderator review of report." };
    moderate.mutate({ reportId, action, reason: reasons[action] });
  };
  return <div className="page-content admin-page">
    <div className="eyebrow">THE OWNER’S DESK / MODERATION</div>
    <div className="admin-heading"><div><h1>Moderator desk.</h1><p className="page-deck">One owner. A quieter, safer room.</p></div><span className="admin-badge"><Shield size={14}/> Owner access</span></div>
    <section className="stats-section" aria-labelledby="stats-heading"><div className="section-head"><div><div className="eyebrow">A SMALL PULSE CHECK</div><h2 id="stats-heading">How the room is doing</h2></div></div><div className="stat-grid">{cards.map(({ label, value, icon: Icon, caption }) => <article key={label} className="stat-card"><div className="stat-icon"><Icon size={18}/></div><span className="stat-label">{label}</span><strong>{value ?? "—"}</strong><span className="stat-caption">{caption}</span></article>)}</div><p className="privacy-note">“Active” counts reflect signed-in server requests, not guaranteed live presence. QuietForum does not use third-party behavioral tracking.</p></section>
    <section className="reports-section" aria-labelledby="reports-heading"><div className="section-head"><div><div className="eyebrow">COMMUNITY FLAGS</div><h2 id="reports-heading">Reports <span className="report-count">{stats.data?.openReports ?? "—"}</span></h2></div></div>
      <div className="report-tabs" role="group" aria-label="Filter reports">{(["open", "reviewed", "dismissed"] as const).map(value => <button key={value} type="button" aria-pressed={status === value} className={status === value ? "active" : ""} onClick={() => setStatus(value)}>{value === "open" ? "Needs a look" : value}</button>)}</div>
      {moderate.error && <div className="form-error form-error-box" role="alert">{moderate.error.message}</div>}
      {reports.isLoading ? <div className="loading-stack" aria-label="Loading reports"><div/></div> : reports.data?.length ? <div className="report-list">{reports.data.map(report => <article key={report.id} className="report-card"><div className="report-card-head"><span className={`report-type ${report.targetType}`}>{report.targetType === "post" ? <FileText size={13}/> : <MessageCircle size={13}/>} {report.targetType}</span><span>reported by <b>{report.reporter}</b></span><time>{formatDistanceToNow(new Date(report.createdAt), { addSuffix: true })}</time></div><p className="report-reason">“{report.reason}”</p><div className="reported-content"><b>{report.target?.title ?? "Content unavailable"}</b><p>{report.target?.body ?? "This content may have already been removed."}</p>{report.target?.boardSlug && <Link href={`/b/${report.target.boardSlug}/post/${report.targetId}`} className="reported-link">Open conversation <ArrowUpRight size={13}/></Link>}</div>{status === "open" && <div className="report-actions"><button className="button button-outline button-compact" disabled={moderate.isPending} onClick={() => perform(report.id, "dismiss")}><Eye size={14}/> Dismiss</button>{report.targetType === "post" && <button className="button button-outline button-compact" disabled={moderate.isPending} onClick={() => perform(report.id, "lock")}><Shield size={14}/> Lock thread</button>}<button className="button button-danger button-compact" disabled={moderate.isPending} onClick={() => perform(report.id, "remove")}><Trash2 size={14}/> Remove</button><button className="button button-danger button-compact" disabled={moderate.isPending} onClick={() => perform(report.id, "ban")}><Ban size={14}/> Ban author</button></div>}</article>)}</div> : <div className="empty-card report-empty"><span className="empty-mark"><Check size={21}/></span><h3>{status === "open" ? "All clear for now." : `No ${status} reports.`}</h3><p>{status === "open" ? "No open reports are waiting for the owner." : "Reports in this state will appear here."}</p></div>}
    </section>
  </div>;
}
