import { Link } from "wouter";
import { ArrowDown, ArrowUp, Bookmark, MessageCircle, ExternalLink } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { trpc } from "@/lib/trpc";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";

type Post = inferRouterOutputs<AppRouter>["posts"]["feed"][number];
export function PostCard({ post }: { post: Post }) {
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();
  const vote = trpc.posts.vote.useMutation({ onSuccess: async () => { await utils.posts.feed.invalidate(); await utils.posts.detail.invalidate({ id: post.id }); } });
  const save = trpc.posts.save.useMutation({ onSuccess: async () => { await utils.posts.feed.invalidate(); await utils.me.saved.invalidate(); } });
  const when = post.createdAt ? formatDistanceToNow(new Date(post.createdAt), { addSuffix: true }) : "just now";
  const score = Number(post.score ?? 0);
  return <article className="post-card">
    <div className="post-vote-rail">
      <button aria-label="Upvote" title={me.data ? "Upvote" : "Log in to vote"} className={`vote-button ${Number(post.viewerVote) === 1 ? "voted-up" : ""}`} onClick={() => me.data ? vote.mutate({ id: post.id, value: Number(post.viewerVote) === 1 ? 0 : 1 }) : window.location.assign("/login")}><ArrowUp size={19}/></button>
      <span className={`vote-score ${score > 0 ? "score-positive" : ""}`}>{score}</span>
      <button aria-label="Downvote" title={me.data ? "Downvote" : "Log in to vote"} className={`vote-button ${Number(post.viewerVote) === -1 ? "voted-down" : ""}`} onClick={() => me.data ? vote.mutate({ id: post.id, value: Number(post.viewerVote) === -1 ? 0 : -1 }) : window.location.assign("/login")}><ArrowDown size={19}/></button>
    </div>
    <div className="post-card-content">
      <div className="post-meta"><Link href={`/b/${post.boardSlug}`} className="board-pill">{post.boardName}</Link><span className="meta-separator">·</span><span>by <b>{post.author ?? "quiet member"}</b></span><span className="meta-separator">·</span><time>{when}</time></div>
      <Link href={`/b/${post.boardSlug}/post/${post.id}`} className="post-title-link"><h2>{post.title}</h2></Link>
      {post.body && <p className="post-excerpt">{post.body}</p>}
      {post.url && <a className="post-outbound" href={post.url} target="_blank" rel="noreferrer"><ExternalLink size={13}/>{new URL(post.url).hostname}</a>}
      <div className="post-actions"><Link href={`/b/${post.boardSlug}/post/${post.id}#replies`} className="post-action"><MessageCircle size={15}/>{Number(post.commentCount)} {Number(post.commentCount) === 1 ? "reply" : "replies"}</Link><button className={`post-action ${Boolean(post.isSaved) ? "is-saved" : ""}`} title={me.data ? "Save this discussion" : "Log in to save"} onClick={() => me.data ? save.mutate({ id: post.id }) : window.location.assign("/login")}><Bookmark size={15} fill={Boolean(post.isSaved) ? "currentColor" : "none"}/>{Boolean(post.isSaved) ? "Saved" : "Save"}</button></div>
    </div>
  </article>;
}
