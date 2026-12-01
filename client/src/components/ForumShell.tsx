import { Link, useLocation } from "wouter";
import { Bell, Bookmark, ChevronDown, Compass, ExternalLink, Feather, Info, LogOut, Menu, Shield, UserRound, X } from "lucide-react";
import { useState } from "react";
import { trpc } from "@/lib/trpc";

const SOURCE_REPO_URL = "https://github.com/kerzdev/Quietforum";
const ABOUT_US_URL = "https://github.com/kerzdev";

export function ForumShell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();
  const boards = trpc.boards.list.useQuery();
  const inbox = trpc.me.inbox.useQuery(undefined, { enabled: Boolean(me.data), refetchInterval: 60_000 });
  const logout = trpc.auth.logout.useMutation({ onSuccess: async () => { await utils.auth.me.invalidate(); await utils.me.inbox.invalidate(); window.location.assign("/"); } });
  const closeMenu = () => setMenuOpen(false);
  const toggleMenu = () => setMenuOpen(open => !open);
  const sourceEntry = SOURCE_REPO_URL
    ? <a className="site-menu-item" href={SOURCE_REPO_URL} target="_blank" rel="noreferrer" onClick={closeMenu}><ExternalLink size={16}/> Source</a>
    : <span className="site-menu-item is-pending" aria-disabled="true" title="Waiting for the repository URL"><ExternalLink size={16}/> Source <small>repo URL needed</small></span>;

  return <div className="site-frame">
    <header className="topbar">
      <div className="topbar-start">
        <button className="site-menu-toggle" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="site-menu" onClick={toggleMenu}>{menuOpen ? <X size={19}/> : <Menu size={19}/>}</button>
        <Link href="/" className="brand" onClick={closeMenu}><span className="brand-mark"><i>“</i><i>”</i></span><span>quietforum</span><small>conversations worth keeping</small></Link>
      </div>
      <div className="topbar-actions">
        {me.data ? <>
          <Link href="/me/inbox" className={`header-icon ${location === "/me/inbox" ? "selected" : ""}`} aria-label="Inbox"><Bell size={18}/>{Boolean(inbox.data?.unread) && <span className="unread-dot">{inbox.data?.unread}</span>}</Link>
          <Link href="/submit" className="button button-primary button-compact"><Feather size={15}/> Write</Link>
          <div className="user-menu"><Link href="/me" className="user-chip"><span className="avatar">{me.data.username?.[0]?.toUpperCase() ?? "Q"}</span><span className="user-chip-name">{me.data.username}</span><ChevronDown size={14}/></Link><div className="user-popover"><Link href="/me"><UserRound size={15}/> Your page</Link><Link href="/me/inbox"><Bell size={15}/> Replies</Link><button onClick={() => logout.mutate()}><LogOut size={15}/> Sign out</button></div></div>
        </> : <><Link href="/login" className="quiet-link guest-login-link">Log in</Link><Link href="/register" className="button button-primary button-compact guest-join-link"><UserRound size={14}/> Join</Link></>}
      </div>
      {menuOpen && <nav id="site-menu" className="site-menu-popover" aria-label="Site menu"><a className="site-menu-item" href={ABOUT_US_URL} target="_blank" rel="noreferrer" onClick={closeMenu}><Info size={16}/> About us</a>{sourceEntry}</nav>}
    </header>
    {menuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={closeMenu}/>}
    <div className="app-layout">
      <aside className={`left-rail ${menuOpen ? "is-open" : ""}`}>
        <div className="rail-heading">YOUR CORNERS</div>
        <Link href="/" onClick={closeMenu} className={`rail-link ${location === "/" ? "active" : ""}`}><Compass size={17}/> All conversations</Link>
        <div className="rail-heading rail-heading-spaced">BOARDS <span>{boards.data?.length ?? "—"}</span></div>
        {boards.data?.map(board => <Link key={board.id} href={`/b/${board.slug}`} onClick={closeMenu} className={`rail-link ${location === `/b/${board.slug}` ? "active" : ""}`}><span className="board-dot">{board.name.charAt(0)}</span>{board.name}</Link>)}
        <div className="rail-divider"/>
        {me.data && <>
          <div className="rail-heading">YOUR SPACE</div>
          <Link href="/me" onClick={closeMenu} className="rail-link"><UserRound size={17}/> My page</Link>
          <Link href="/me" onClick={closeMenu} className="rail-link"><Bookmark size={17}/> Saved posts</Link>
          <Link href="/me/inbox" onClick={closeMenu} className="rail-link"><Bell size={17}/> Replies{Boolean(inbox.data?.unread) && <span className="rail-unread">{inbox.data?.unread}</span>}</Link>
          {me.data.role === "admin" && <Link href="/admin" onClick={closeMenu} className="rail-link"><Shield size={17}/> Moderator desk</Link>}
        </>}
        <div className="rail-menu-links"><div className="rail-divider"/><a href={ABOUT_US_URL} target="_blank" rel="noreferrer" onClick={closeMenu} className="rail-link"><Info size={17}/> About us</a><a href={SOURCE_REPO_URL} target="_blank" rel="noreferrer" className="rail-link" onClick={closeMenu}><ExternalLink size={17}/> Source</a></div>
        <div className="rail-note"><span className="note-star">✳</span><strong>A little room to think.</strong><p>Read freely. Create a pseudonymous account to join the conversation.</p></div>
        <div className="rail-foot">A QUIETER CORNER OF THE INTERNET<br/>© 2026 QUIETFORUM</div>
      </aside>
      <main className="main-stage">{children}</main>
    </div>
    <footer className="mobile-footer">{me.data ? <><Link href="/" aria-label="Home" aria-current={location === "/" ? "page" : undefined}><Compass size={19}/><span>Home</span></Link><Link href="/me/inbox" aria-label="Replies" aria-current={location === "/me/inbox" ? "page" : undefined}><Bell size={19}/><span>Replies</span>{Boolean(inbox.data?.unread) && <i/>}</Link><Link href="/submit" aria-label="Write a post" aria-current={location === "/submit" ? "page" : undefined}><Feather size={19}/><span>Write</span></Link><Link href="/me" aria-label="My page" aria-current={location === "/me" ? "page" : undefined}><UserRound size={19}/><span>My page</span></Link></> : <><Link href="/" aria-label="Home" aria-current={location === "/" ? "page" : undefined}><Compass size={19}/><span>Home</span></Link><Link href={boards.data?.[0] ? `/b/${boards.data[0].slug}` : "/"} aria-label="Browse boards"><Bookmark size={19}/><span>Boards</span></Link><Link href="/register" aria-label="Join QuietForum" aria-current={location === "/register" ? "page" : undefined}><UserRound size={19}/><span>Join</span></Link></>}</footer>
  </div>;
}
