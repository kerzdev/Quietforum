import { useRoute, Link } from "wouter";
import { FeedContent } from "@/pages/Home";
import { trpc } from "@/lib/trpc";

export default function BoardPage() {
  const [, params] = useRoute("/b/:slug");
  const slug = params?.slug ?? "";
  const board = trpc.boards.get.useQuery({ slug }, { enabled: Boolean(slug), retry: false });
  if (board.isLoading) return <div className="page-content"><div className="loading-stack"><div/><div/></div></div>;
  if (board.error || !board.data) return <div className="page-content"><div className="empty-card"><span className="eyebrow">404 / LOST THREAD</span><h3>That board isn’t here.</h3><Link className="text-link" href="/">Back to all conversations</Link></div></div>;
  return <div className="page-content"><FeedContent boardSlug={board.data.slug} boardName={board.data.name} description={board.data.description}/></div>;
}
