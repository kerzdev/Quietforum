import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Bell, Bookmark, CheckCheck, MessageCircle, UserRound } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { trpc } from "@/lib/trpc";
import { PostCard } from "@/components/PostCard";

export function MePage() {
  const [tab, setTab] = useState<"posts" | "saved">("posts");
  const me = trpc.auth.me.useQuery();
  const mine = trpc.me.posts.useQuery(undefined, { enabled: tab === "posts" && Boolean(me.data) });
  const saved = trpc.me.saved.useQuery(undefined, { enabled: tab === "saved" && Boolean(me.data) });
  if (me.isLoading) return <div className="page-content"><div className="loading-stack"><div/></div></div>;
  if (!me.data) return <div className="page-content"><div className="auth-required"><div className="eyebrow">YOUR QUIET CORNER</div><h1>Your page is waiting.</h1><p>Log in or create a pseudonymous account to keep track of your posts, saved conversations, and replies.</p><Link className="button button-primary" href="/register">Log in or create an account</Link></div></div>;
  const activeData = tab === "posts" ? mine.data : saved.data;
  return <div className="page-content profile-page"><div className="profile-heading"><div className="profile-avatar">{me.data.username?.[0]?.toUpperCase() ?? "Q"}</div><div><div className="eyebrow">YOUR QUIET CORNER</div><h1>{me.data.username}</h1><p>Here’s what you’ve put into the world.</p></div><Link href="/me/inbox" className="button button-outline profile-inbox"><Bell size={15}/> Your replies</Link></div><div className="profile-tabs"><button className={tab === "posts" ? "active" : ""} onClick={() => setTab("posts")}><MessageCircle size={15}/> My posts</button><button className={tab === "saved" ? "active" : ""} onClick={() => setTab("saved")}><Bookmark size={15}/> Saved</button></div>{(tab === "posts" ? mine.isLoading : saved.isLoading) ? <div className="loading-stack"><div/><div/></div> : activeData?.length ? <div className="post-list">{activeData.map(p => <PostCard key={p.id} post={p}/>)}</div> : <div className="empty-card"><span className="empty-mark">{tab === "posts" ? "✳" : "↗"}</span><h3>{tab === "posts" ? "Your first post is still unwritten." : "Save a conversation for later."}</h3><p>{tab === "posts" ? "When you start a discussion, it’ll be here." : "Tap Save on any post you want to come back to."}</p><Link href={tab === "posts" ? "/submit" : "/"} className="text-link">{tab === "posts" ? "Start a conversation" : "Explore the feed"}</Link></div>}</div>;
}

export function InboxPage() {
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();
  const inbox = trpc.me.inbox.useQuery(undefined, { enabled: Boolean(me.data) });
  const mark = trpc.me.markRead.useMutation({ onSuccess: () => utils.me.inbox.invalidate() });
  if (me.isLoading) return <div className="page-content"><div className="loading-stack"><div/></div></div>;
  if (!me.data) return <div className="page-content"><div className="auth-required"><div className="eyebrow">YOUR CONVERSATIONS</div><h1>Replies, when you’re ready.</h1><p>Log in or create a pseudonymous account to see replies to your conversations.</p><Link className="button button-primary" href="/register">Log in or create an account</Link></div></div>;
  return <div className="page-content inbox-page"><div className="eyebrow">YOUR CONVERSATIONS</div><div className="inbox-title-row"><div><h1>Replies.</h1><p className="page-deck">People have something to add.</p></div>{Boolean(inbox.data?.unread) && <button className="button button-outline" onClick={() => mark.mutate({ all: true })}><CheckCheck size={15}/> Mark all read</button>}</div>{inbox.isLoading ? <div className="loading-stack"><div/></div> : inbox.data?.items.length ? <div className="inbox-list">{inbox.data.items.map(item => <article key={item.id} className={`inbox-item ${item.isRead ? "" : "unread"}`}><div className="inbox-item-marker">{item.isRead ? <MessageCircle size={17}/> : <span/>}</div><div className="inbox-item-content"><div className="inbox-item-meta"><b>{item.author ?? "quiet member"}</b><span>replied to a conversation</span><time>{formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}</time></div><p>{item.commentRemoved ? "A moderator removed this reply." : item.commentBody}</p><Link href={`/b/${item.boardSlug}/post/${item.postId}`} className="inbox-thread-link">{item.postTitle} →</Link></div>{!item.isRead && <button className="mark-one" onClick={() => mark.mutate({ id: item.id })} title="Mark as read" aria-label="Mark as read"><CheckCheck size={17}/></button>}</article>)}</div> : <div className="empty-card"><span className="empty-mark"><Bell size={23}/></span><h3>Nothing in your inbox. Yet.</h3><p>When someone replies to your post or comment, you’ll find it here.</p><Link href="/" className="text-link">Find a conversation <UserRound size={14}/></Link></div>}</div>;
}
