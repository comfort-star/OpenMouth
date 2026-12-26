import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import SceneBrowser from "./scene-browser";

export default async function Scenes({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: rows, error } = await supabase
    .from("scene_nodes")
    .select("id,label,domain,parent_id,sort_order,owner_id")
    .or(`owner_id.is.null,owner_id.eq.${user.id}`)
    .eq("is_active", true)
    .order("sort_order");

  const { data: aliases } = await supabase.from("scene_node_labels").select("scene_node_id,label").eq("user_id", user.id);\n  const aliasMap = new Map((aliases || []).map((item) => [item.scene_node_id, item.label]));\n\n  const params = await searchParams;
  const scenes = (rows || []).map(({ id, label, domain, parent_id, sort_order, owner_id }) => ({
    id, label, display_label: aliasMap.get(id) || label, domain, parent_id, sort_order, owner_id
  }));

  return (
    <main className="shell">
      <header className="top">
        <div className="brand"><div className="logo">亲</div><div>完整场景库<span className="sub">SCENE LIBRARY</span></div></div>
        <Link href="/capture">记录卡点 →</Link>
      </header>
      <nav className="tabs">
        <Link href="/capture">记录卡点</Link>
        <Link className="active" href="/scenes">场景库</Link><Link href="/review">场景回访</Link>
      </nav>
      {params.message && <section className="panel"><div className="success">{params.message}</div></section>}
      {error ? <section className="panel"><div className="error">场景库读取失败：{error.message}</div></section> :
        scenes.length ? <SceneBrowser rows={scenes} /> :
        <section className="panel"><div className="empty">场景目录还没有初始化。请检查场景树种子数据。</div></section>}
    </main>
  );
}
