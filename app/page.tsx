import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return <main className="shell">
      <header className="top"><div className="brand"><div className="logo">亲</div><div>亲子口语<span className="sub">RUNTIME AGENT</span></div></div><Link href="/login">登录 / 注册</Link></header>
      <section className="hero"><small>YOUR EVERYDAY ENGLISH COMPANION</small><h1>先让自己自然开口，<br/>再让英语自然发生。</h1><p>捕捉真实亲子场景里的表达卡点，用一个主表达建立稳定提取，再通过场景回访逐渐变得顺口。</p></section>
      <section className="panel"><h2>从真实生活开始</h2><p className="muted">注册后，你的卡片、场景和复习记录会保存在独立的云端账户中。</p><Link href="/login"><button>开始使用</button></Link></section>
    </main>;
  }

  const [{ count: total }, { count: due }, { data: cards }] = await Promise.all([
    supabase.from("cards").select("*", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("cards").select("*", { count: "exact", head: true }).eq("status", "active").lte("due_at", new Date().toISOString()),
    supabase.from("cards").select("id,meaning,main_expression,scene_path_snapshot,due_at,interval_days").eq("status", "active").order("created_at", { ascending: false }).limit(8),
  ]);

  return <main className="shell">
    <header className="top"><div className="brand"><div className="logo">亲</div><div>亲子口语<span className="sub">RUNTIME AGENT</span></div></div><form action={signOut}><button className="secondary">退出登录</button></form></header>
    <section className="hero"><small>YOUR EVERYDAY ENGLISH COMPANION</small><h1>今天，在真实场景里<br/>轻轻试着说一句。</h1><p>你的表达积累正在云端保存。先服务于家长自然开口，不把孩子变成学习任务。</p></section>
    <div className="grid"><section className="panel"><div className="muted">累计卡片</div><h1>{total ?? 0}</h1></section><section className="panel"><div className="muted">到期回访</div><h1>{due ?? 0}</h1><Link href="/review">去回访 →</Link></section></div>
    <nav className="tabs"><Link className="active" href="/">总览</Link><Link href="/capture">记录卡点</Link><Link href="/scenes">场景库</Link><Link href="/review">场景回访</Link></nav>
    <section className="panel"><div className="split"><h2>最近记录</h2><Link href="/capture">＋ 新增</Link></div>
      {cards?.length ? cards.map(c=><article className="card" key={c.id}><div className="path">{c.scene_path_snapshot}</div><div>{c.meaning}</div><div className="en">{c.main_expression || "主表达待补充"}</div><span className="pill">{new Date(c.due_at).toLocaleDateString("zh-CN")} 到期</span></article>) : <div className="empty">还没有卡片。去记录第一个真实卡点吧。</div>}
    </section>
  </main>;
}