import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { submitReview } from "@/app/actions";
import { redirect } from "next/navigation";
export default async function Review({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const {data:cards,error}=await supabase.from("cards").select("id,meaning,main_expression,scene_path_snapshot,interval_days").eq("status","active").lte("due_at",new Date().toISOString()).order("due_at");
 const p=await searchParams;
 return <main className="shell"><header className="top"><div className="brand"><div className="logo">亲</div><div>场景回访<span className="sub">RECALL IN CONTEXT</span></div></div><Link href="/">返回总览</Link></header><nav className="tabs"><Link href="/">总览</Link><Link href="/capture">记录卡点</Link><Link href="/scenes">场景库</Link><Link className="active" href="/review">场景回访</Link></nav>
 {p.saved&&<div className="success">回访结果已保存。</div>}{p.error&&<div className="error">{p.error}</div>}{error&&<div className="error">{error.message}</div>}
 {(cards||[]).length?(cards||[]).map(c=><section className="panel" key={c.id}><div className="path">{c.scene_path_snapshot}</div><span className="pill due">今天试一次</span><h2 style={{marginTop:10}}>在这个场景里，试着自然说一句。</h2><p className="muted">{c.meaning}</p><details><summary>我想看参考表达</summary><p><b>{c.main_expression||"尚未设置主表达"}</b></p></details><div className="row" style={{marginTop:14}}>{["success","struggled","skipped"].map((v,i)=><form action={submitReview} key={v}><input type="hidden" name="card_id" value={c.id}/><input type="hidden" name="outcome" value={v}/><button className={i===0?"":"secondary"}>{["说出来了 ✓","还是卡住","稍后再看"][i]}</button></form>)}</div></section>):<section className="panel empty">目前没有到期卡片。保持轻松，等下次真实场景再试。</section>}
 </main>;
}