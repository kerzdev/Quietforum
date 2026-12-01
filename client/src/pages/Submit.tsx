import { FormEvent, useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, Feather, ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";

export default function SubmitPage() {
  const [, navigate] = useLocation();
  const me = trpc.auth.me.useQuery();
  const boards = trpc.boards.list.useQuery();
  const challenge = trpc.posts.challenge.useQuery(undefined, { refetchOnWindowFocus: false });
  const utils = trpc.useUtils();
  const [boardId, setBoardId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [answer, setAnswer] = useState("");
  const create = trpc.posts.create.useMutation({ onSuccess: async ({ id }) => { await utils.posts.feed.invalidate(); await challenge.refetch(); navigate(`/b/${boards.data?.find(b => String(b.id) === boardId)?.slug ?? ""}/post/${id}`); } });
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!boardId || !challenge.data || !answer) return;
    create.mutate({ boardId: Number(boardId), title, body, url, challengeId: challenge.data.challengeId, challengeAnswer: Number(answer) });
  };
  if (!me.isLoading && !me.data) return <div className="page-content"><div className="auth-required"><div className="eyebrow">A NEW THREAD / A FRESH START</div><h1>What’s on your mind?</h1><p>Create a pseudonymous account to start a conversation or reply. No email or real name is required.</p><Link className="button button-primary" href="/register">Join QuietForum</Link><p className="submit-login-note">Already have an account? <Link href="/login">Log in</Link></p></div></div>;
  return <div className="page-content submit-page"><Link href="/" className="back-link"><ArrowLeft size={15}/> Back to conversations</Link><div className="eyebrow">A NEW THREAD / A FRESH START</div><h1>What’s on your mind?</h1><p className="page-deck">Good conversations start with one honest question.</p>
    <form className="compose-form" onSubmit={onSubmit}>
      <label>Board<select value={boardId} onChange={e => setBoardId(e.target.value)} required><option value="">Choose a corner…</option>{boards.data?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <label>Title <span className="field-hint">{title.length}/200</span><input value={title} onChange={e => setTitle(e.target.value)} placeholder="Give the conversation a thoughtful title" minLength={6} maxLength={200} required/></label>
      <label>Your post <span className="field-hint">{body.length}/10,000</span><textarea className="compose-body" value={body} onChange={e => setBody(e.target.value)} placeholder="Share a thought, ask a question, tell a story…" maxLength={10_000} required/></label>
      <label>Link <span className="field-hint">optional</span><input type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…" maxLength={2048}/></label>
      <div className="captcha-box"><div className="captcha-icon"><ShieldCheck size={18}/></div><div><strong>A quick check</strong><p>Just making sure a human is here. {challenge.data?.prompt ?? "Loading the little puzzle…"}</p></div><input aria-label="Answer to the quick check" inputMode="numeric" pattern="[0-9]*" value={answer} onChange={e => setAnswer(e.target.value)} placeholder="Answer" required/></div>
      {create.error && <div className="form-error form-error-box">{create.error.message}</div>}
      <div className="compose-footer"><span>Posted as <b>{me.data?.username ?? "…"}</b> · Your account stays pseudonymous.</span><button className="button button-primary" disabled={create.isPending || !challenge.data}><Feather size={16}/>{create.isPending ? "Publishing…" : "Publish post"}</button></div>
    </form></div>;
}
