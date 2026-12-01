import { useState } from "react";
import { Link } from "wouter";
import { ArrowRight, Flame, Plus, Sparkles, TrendingUp, UserRound } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { PostCard } from "@/components/PostCard";

export function FeedContent({ boardSlug, boardName, description }: { boardSlug?: string; boardName?: string; description?: string | null }) {
  const [sort, setSort] = useState<"hot" | "new" | "top">("hot");
  const [page, setPage] = useState(0);
  const me = trpc.auth.me.useQuery();
  const feed = trpc.posts.feed.useQuery({ board: boardSlug, sort, page });
  const posts = feed.data ?? [];
  return <>
    <div className="page-headline-row"><div><div className="eyebrow">{boardName ? `BOARD / ${boardSlug}` : "A PLACE FOR GOOD QUESTIONS"}</div><h1>{boardName ?? <>Conversations<br/><em>worth keeping.</em></>}</h1><p className="page-deck">{boardName ? description || `Thoughtful conversations in ${boardName}.` : "A quieter corner of the internet for honest conversations."}</p></div>{me.data ? <Link href="/submit" className="button button-primary owner-signin"><Plus size={16}/> {boardName ? "Start a discussion" : "Write a post"}</Link> : <Link href="/register" className="button button-primary owner-signin"><UserRound size={15}/> Join the conversation</Link>}</div>
    <div className="feed-area">
      <section className="feed-column">
        <div className="feed-toolbar"><div className="feed-tabs" role="group" aria-label="Sort conversations"><button aria-pressed={sort === "hot"} className={sort === "hot" ? "active" : ""} onClick={() => { setSort("hot"); setPage(0); }}><Flame size={15}/> Hot</button><button aria-pressed={sort === "new"} className={sort === "new" ? "active" : ""} onClick={() => { setSort("new"); setPage(0); }}><Sparkles size={15}/> New</button><button aria-pressed={sort === "top"} className={sort === "top" ? "active" : ""} onClick={() => { setSort("top"); setPage(0); }}><TrendingUp size={15}/> Top</button></div><span className="feed-count" aria-live="polite">{feed.isLoading ? "Finding the thread…" : `${posts.length} ${posts.length === 1 ? "conversation" : "conversations"}`}</span></div>
        {feed.isLoading ? <div className="loading-stack" aria-label="Loading conversations"><div/><div/><div/></div> : feed.error ? <div className="empty-card"><span className="empty-mark">!</span><h3>We couldn’t load the feed.</h3><p>Check your connection and try once more.</p><button className="text-button" onClick={() => feed.refetch()}>Try again</button></div> : posts.length ? <div className="post-list">{posts.map(post => <PostCard key={post.id} post={post}/>)}</div> : <div className="empty-card"><span className="empty-mark">✳</span><div className="eyebrow">A FRESH PAGE</div><h3>{boardName ? `A quiet start in ${boardName}.` : "A quiet page, full of possibility."}</h3><p>QuietForum is open to everyone. Create an account to write or reply to a conversation.</p><Link href={me.data ? "/submit" : "/register"} className="text-link">{me.data ? "Write the first post" : "Join and start the first discussion"} <ArrowRight size={15}/></Link></div>}
        {!feed.isLoading && posts.length >= 20 && <div className="pagination-row"><button className="button button-outline" disabled={page === 0 || feed.isFetching} onClick={() => setPage(Math.max(0, page - 1))}>Newer</button><span aria-live="polite">Page {page + 1}{feed.isFetching ? " · Loading" : ""}</span><button className="button button-outline" disabled={posts.length < 20 || feed.isFetching} onClick={() => setPage(page + 1)}>Older discussions</button></div>}
      </section>
      <aside className="feed-notes"><div className="note-card note-intro"><div className="note-card-top"><span className="note-stamp">QF / 01</span><span className="note-flower">✳</span></div><div className="eyebrow">A NOTE FROM THE DESK</div><h3>Say what you came to say.</h3><p>Good conversations aren’t loud. They’re honest, curious, and made better by people who listen.</p><Link href="/about" className="note-card-link">A little more about us <ArrowRight size={14}/></Link></div><div className="note-card note-guidelines"><div className="eyebrow">THE SMALL PRINT</div><h3>Keep it kind.<br/>Keep it curious.</h3><p>Disagree with ideas, not people. Leave room for someone to change their mind — including you.</p><div className="guideline-rule"/><span className="guideline-sign">The QuietForum promise</span></div><div className="small-quote">“<span>Listen twice.<br/>Write once.</span>”</div></aside>
    </div>
  </>;
}

export default function Home() {
  const boards = trpc.boards.list.useQuery();
  return <div className="page-content"><FeedContent/>{boards.data?.length ? <div className="mobile-board-strip"><span>WANDER INTO</span>{boards.data.map(b => <Link key={b.id} href={`/b/${b.slug}`}>{b.name}</Link>)}</div> : null}</div>;
}
