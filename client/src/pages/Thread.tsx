import { useMemo, useState } from "react";
import { Link, useRoute } from "wouter";
import { ArrowDown, ArrowLeft, ArrowUp, Flag, Lock, MessageCircle, Send } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { trpc } from "@/lib/trpc";

type CommentRow = { id: number; postId: number; parentCommentId: number | null; userId: number | null; author: string | null; body: string; isRemoved: boolean; createdAt: Date; score: number; viewerVote: number };
function CommentNode({ item, allComments, locked, depth = 0 }: { item: CommentRow; allComments: CommentRow[]; locked: boolean; depth?: number }) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [body, setBody] = useState("");
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();
  const vote = trpc.comments.vote.useMutation({ onSuccess: () => utils.comments.list.invalidate({ postId: item.postId }) });
  const add = trpc.comments.add.useMutation({ onSuccess: async () => { setBody(""); setReplyOpen(false); await utils.comments.list.invalidate({ postId: item.postId }); await utils.posts.detail.invalidate({ id: item.postId }); await utils.me.inbox.invalidate(); } });
  const report = trpc.me.report.useMutation();
  return <div className={`comment-node ${depth ? "comment-nested" : ""}`}>
    <div className="comment-marker" aria-hidden="true"><span/></div>
    <div className="comment-content">
      <div className="comment-meta"><b>{item.isRemoved ? "moderator" : item.author ?? "quiet member"}</b><span>·</span><time>{formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}</time>{depth > 0 && <span className="reply-label">in reply</span>}</div>
      <p className={item.isRemoved ? "removed-copy" : "comment-body"}>{item.isRemoved ? "This reply was removed by a moderator." : item.body}</p>
      <div className="comment-actions">
        <span className="comment-votes"><button aria-label="Upvote reply" className={Number(item.viewerVote) === 1 ? "voted-up" : ""} onClick={() => me.data && !item.isRemoved ? vote.mutate({ id: item.id, value: Number(item.viewerVote) === 1 ? 0 : 1 }) : !me.data && window.location.assign("/login")}><ArrowUp size={14}/></button><b>{Number(item.score)}</b><button aria-label="Downvote reply" className={Number(item.viewerVote) === -1 ? "voted-down" : ""} onClick={() => me.data && !item.isRemoved ? vote.mutate({ id: item.id, value: Number(item.viewerVote) === -1 ? 0 : -1 }) : !me.data && window.location.assign("/login")}><ArrowDown size={14}/></button></span>
        {!locked && !item.isRemoved && <button className="comment-action" onClick={() => me.data ? setReplyOpen(!replyOpen) : window.location.assign("/login")}>Reply</button>}
        {!item.isRemoved && me.data && <button className="comment-action" onClick={() => { const reason = window.prompt("Why are you reporting this reply? (At least 8 characters)"); if (reason) report.mutate({ targetType: "comment", targetId: item.id, reason }); }}>Report</button>}
      </div>
      {replyOpen && <form className="reply-form" onSubmit={e => { e.preventDefault(); if (body.trim()) add.mutate({ postId: item.postId, parentCommentId: item.id, body }); }}><textarea value={body} onChange={e => setBody(e.target.value)} placeholder={`Reply to ${item.author ?? "this member"}…`} maxLength={4000} autoFocus/><div className="reply-submit"><span>{body.length}/4000</span><button className="button button-primary button-compact" disabled={!body.trim() || add.isPending}><Send size={14}/> Send reply</button></div>{add.error && <p className="form-error">{add.error.message}</p>}</form>}
      {allComments.some(child => child.parentCommentId === item.id) && <div className="comment-children">{allComments.filter(child => child.parentCommentId === item.id).map(child => <CommentNode key={child.id} item={child} allComments={allComments} locked={locked} depth={depth + 1}/>)}</div>}
    </div>
  </div>;
}

export default function ThreadPage() {
  const [, params] = useRoute("/b/:slug/post/:id");
  const id = Number(params?.id);
  const utils = trpc.useUtils();
  const post = trpc.posts.detail.useQuery({ id }, { enabled: Number.isInteger(id) && id > 0, retry: false });
  const comments = trpc.comments.list.useQuery({ postId: id }, { enabled: Number.isInteger(id) && id > 0 });
  const [rootBody, setRootBody] = useState("");
  const me = trpc.auth.me.useQuery();
  const add = trpc.comments.add.useMutation({ onSuccess: async () => { setRootBody(""); await utils.comments.list.invalidate({ postId: id }); await utils.posts.detail.invalidate({ id }); await utils.me.inbox.invalidate(); } });
  const report = trpc.me.report.useMutation();
  const vote = trpc.posts.vote.useMutation({ onSuccess: async () => { await utils.posts.detail.invalidate({ id }); await utils.posts.feed.invalidate(); } });
  const save = trpc.posts.save.useMutation({ onSuccess: async () => { await utils.posts.detail.invalidate({ id }); await utils.me.saved.invalidate(); } });
  const tree = useMemo(() => comments.data ?? [], [comments.data]);
  if (post.isLoading) return <div className="page-content"><div className="loading-stack"><div/><div/></div></div>;
  if (post.error || !post.data) return <div className="page-content"><div className="empty-card"><span className="eyebrow">404 / LOST THREAD</span><h3>This conversation isn’t here.</h3><Link href="/">Back to the front page</Link></div></div>;
  const p = post.data;
  const roots = tree.filter(c => c.parentCommentId === null);
  return <div className="page-content thread-page">
    <Link href={`/b/${p.boardSlug}`} className="back-link"><ArrowLeft size={15}/> {p.boardName}</Link>
    <article className="thread-post">
      <div className="thread-post-top"><Link href={`/b/${p.boardSlug}`} className="board-pill">{p.boardName}</Link><span className="meta-separator">·</span><span>by <b>{p.author ?? "quiet member"}</b></span><span className="meta-separator">·</span><time>{formatDistanceToNow(new Date(p.createdAt), { addSuffix: true })}</time></div>
      <h1>{p.title}</h1>
      <p className="thread-body">{p.body}</p>
      {p.url && <a className="post-outbound thread-outbound" href={p.url} target="_blank" rel="noreferrer">{p.url}</a>}
      <div className="thread-controls"><div className="thread-vote"><button className={Number(p.viewerVote) === 1 ? "voted-up" : ""} aria-label="Upvote" title={me.data ? "Upvote" : "Log in to vote"} onClick={() => me.data ? vote.mutate({ id, value: Number(p.viewerVote) === 1 ? 0 : 1 }) : window.location.assign("/login")}><ArrowUp size={17}/></button><b>{Number(p.score)}</b><button className={Number(p.viewerVote) === -1 ? "voted-down" : ""} aria-label="Downvote" title={me.data ? "Downvote" : "Log in to vote"} onClick={() => me.data ? vote.mutate({ id, value: Number(p.viewerVote) === -1 ? 0 : -1 }) : window.location.assign("/login")}><ArrowDown size={17}/></button></div><button className={`thread-action ${Boolean(p.isSaved) ? "is-saved" : ""}`} title={me.data ? "Save this discussion" : "Log in to save"} onClick={() => me.data ? save.mutate({ id }) : window.location.assign("/login")}>Save discussion</button>{me.data && <button className="thread-action" onClick={() => { const reason = window.prompt("Why are you reporting this discussion? (At least 8 characters)"); if (reason) report.mutate({ targetType: "post", targetId: id, reason }); }}><Flag size={14}/> Report</button>}{p.isLocked && <span className="thread-locked"><Lock size={14}/> Locked</span>}<span className="thread-actions-fill"/><span className="thread-comment-count"><MessageCircle size={15}/>{Number(p.commentCount)} replies</span></div>
    </article>
    <section className="replies-section" id="replies"><div className="section-head"><div><div className="eyebrow">THE CONVERSATION CONTINUES</div><h2>Replies <span>{tree.length}</span></h2></div></div>
      {!p.isLocked && (me.data ? <form className="root-reply-form" onSubmit={e => { e.preventDefault(); if (rootBody.trim()) add.mutate({ postId: id, parentCommentId: null, body: rootBody }); }}><div className="reply-avatar">{me.data.username?.[0]?.toUpperCase() ?? "Q"}</div><div className="reply-form-field"><textarea value={rootBody} onChange={e => setRootBody(e.target.value)} placeholder="Add something thoughtful…" maxLength={4000}/><div className="reply-submit"><span>{rootBody.length}/4000</span><button className="button button-primary button-compact" disabled={!rootBody.trim() || add.isPending}><Send size={14}/> {add.isPending ? "Sending…" : "Reply"}</button></div>{add.error && <p className="form-error">{add.error.message}</p>}</div></form> : <div className="guest-reply-prompt"><MessageCircle size={17}/><span>Create an account or log in to reply. No email or real name required.</span><Link href="/register" className="text-link">Join QuietForum</Link></div>)}
      {p.isLocked && <div className="locked-notice"><Lock size={15}/> This discussion is locked. New replies are closed.</div>}
      {comments.isLoading ? <div className="loading-stack"><div/><div/></div> : roots.length ? <div className="comment-list">{roots.map(item => <CommentNode key={item.id} item={item} allComments={tree} locked={p.isLocked}/>)}</div> : <div className="first-reply"><span>↳</span><p>Be the first to add a thoughtful reply.</p></div>}
    </section>
  </div>;
}
