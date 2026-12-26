import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
export default async function Scenes(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:rows,error}=await supabase.from("scene_nodes").select("id,label,domain,parent_id,owner_id").or(`owner_id.is.null,owner_id.eq.${user.id}`).eq("is_active",true).order("sort_order");
 const roots=(rows||[]).filter(x=>!x.parent_id);
 return <main className="shell"><header className="top"><div className="brand"><div className="logo">亲</div><div>完整场景库<span className="sub">SCENE LIBRARY</span></div></div><Link href="/">返回总览</Link></header><nav className="tabs"><Link href="/">总览</Link><Link href="/capture">记录卡点</Link><Link className="active" href="/scenes">场景库</Link><Link href="/review">场景回访</Link></nav><section className="panel"><h2>场景路径目录</h2>{error?<div className="error">{error.message}</div>:roots.length?roots.map(root=><article className="card" key={root.id}><b>{root.label}</b><div className="muted small">{(rows||[]).filter(x=>x.parent_id===root.id).map(x=>x.label).join(" · ")||"可继续扩展子场景"}</div></article>):<div className="empty">场景目录还没有初始化。请先执行 SQL 迁移，并导入场景树种子数据。</div>}</section></main>;
}