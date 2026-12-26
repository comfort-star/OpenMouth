import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SentenceList from "./sentence-list";

export default async function SceneDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: scene } = await supabase.from("scene_nodes")
    .select("id,label,domain,parent_id,profile_id,owner_id")
    .eq("id", id).eq("is_active", true).maybeSingle();
  if (!scene || (scene.owner_id !== null && scene.owner_id !== user.id)) notFound();

  const [{ data: alias }, { data: cards, error }] = await Promise.all([
    supabase.from("scene_node_labels").select("label").eq("user_id", user.id).eq("scene_node_id", id).maybeSingle(),
    supabase.from("cards").select("id,meaning,main_expression,attempted_expression,interval_days,repetition_count,created_at")
      .eq("owner_id", user.id).eq("scene_node_id", id).eq("status", "active").order("created_at", { ascending: true })
  ]);
  const { data: allScenes } = await supabase.from("scene_nodes").select("id,label,parent_id")
    .or(`owner_id.is.null,owner_id.eq.${user.id}`).eq("is_active", true);
  const sceneMap = new Map((allScenes || []).map(n => [n.id, n]));
  const { data: aliases } = await supabase.from("scene_node_labels").select("scene_node_id,label").eq("user_id", user.id);
  const aliasMap = new Map((aliases || []).map(a => [a.scene_node_id, a.label]));
  const labels: string[] = [];
  let current: {id:string;label:string;parent_id:string|null}|undefined = scene;
  const visited = new Set<string>();
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    labels.unshift(aliasMap.get(current.id) || current.label);
    current = current.parent_id ? sceneMap.get(current.parent_id) : undefined;
  }
  const title = alias?.label || scene.label;
  return <main className="shell">
    <header className="top"><div className="brand"><div className="logo">亲</div><div>场景表达<span className="sub">SCENE PHRASES</span></div></div><Link href={`/scenes?profile=${scene.profile_id || ""}`}>返回场景库</Link></header>
    <nav className="tabs"><Link href="/capture">记录卡点</Link><Link className="active" href="/scenes">场景库</Link><Link href="/review">场景回访</Link></nav>
    <section className="scene-detail-hero">
      <div className="path">{labels.join(" / ")}</div>
      <h1>{title}</h1>
      <p>这个场景下可以积累多条自然英语表达。每条表达都配有中文意思和英文朗读。</p>
      <div className="row">
        <Link className="button-link" href={`/capture?scene=${id}&return_to=${encodeURIComponent(`/scenes/${id}`)}`}>＋ 添加一句表达</Link>
        <span className="scene-count">{cards?.length || 0} 条表达</span>
      </div>
    </section>
    {error && <section className="panel error">读取表达失败：{error.message}</section>}
    <section className="panel">
      <div className="split"><div><h2>这个场景可以这样说</h2><p className="muted small">英文在上，中文翻译在下。点击朗读按钮听标准英语发音。</p></div><span className="pill">{cards?.length || 0} PHRASES</span></div>
      <SentenceList sentences={cards || []}/>
    </section>
    <p className="muted small">提示：一张表达卡对应一句英语。同一个场景可以不断添加新句子，不需要重复创建场景。</p>
  </main>;
}
