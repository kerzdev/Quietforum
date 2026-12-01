import { Link } from "wouter";
import { ArrowRight, Feather, Heart, UserRound } from "lucide-react";

export default function AboutPage() {
  return <div className="page-content about-page">
    <div className="eyebrow">ABOUT QUIETFORUM</div>
    <section className="about-hero">
      <div><h1>A quieter corner<br/>of the <em>internet.</em></h1><p>QuietForum is a place for honest questions, shared experience, and thoughtful disagreement—without putting your offline identity on display.</p><div className="about-actions"><Link href="/register" className="button button-primary"><UserRound size={15}/> Join the conversation</Link><Link href="/" className="about-secondary">Browse discussions <ArrowRight size={14}/></Link></div></div>
      <div className="about-quote"><span>“</span><p>Good conversations aren’t loud. They’re honest, curious, and made better by people who listen.</p><small>THE QUIETFORUM IDEA</small></div>
    </section>
    <section className="about-principles" aria-label="What matters here">
      <article><span><UserRound size={18}/></span><div className="eyebrow">PSEUDONYMOUS BY DEFAULT</div><h2>No real names required.</h2><p>Join with a username and password. You don’t need to share an email address or your offline identity.</p></article>
      <article><span><Feather size={18}/></span><div className="eyebrow">ROOM TO THINK</div><h2>Curiosity over noise.</h2><p>Ask the question you’ve been carrying, share what you’ve learned, and leave room for someone to see it differently.</p></article>
      <article><span><Heart size={18}/></span><div className="eyebrow">A COMMUNITY, TOGETHER</div><h2>Make it thoughtful.</h2><p>Disagree with ideas, not people. Read generously, respond with care, and help keep the room welcoming.</p></article>
    </section>
  </div>;
}
