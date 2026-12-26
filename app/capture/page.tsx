import Link from "next/link";
import { createCard } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function Capture({searchParams}:{searchParams:Promise<{error?:string}>}) {
  const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user)redirect("/login");
  const {data:scenes}=await supabase.from("scene_nodes").select("id,label,domain,parent_id").or(`owner_id.is.null,owner_id.eq.${user.id}`).eq("is_active",true).order("sort_order");
  const p=await searchParams;
  return <main className="shell"><header className="top"><div className="brand"><div className="logo">亲</div><div>记录一个卡点<span className="sub">CAPTURE A REAL MOMENT</span></div></div><Link href="/">返回总览</Link></header>
    <nav className="tabs"><Link href="/">总览</Link><Link className="active" href="/capture">记录卡点</Link><Link href="/scenes">场景库</Link><Link href="/review">场景回访</Link></nav>
    <section className="panel"><h2>把刚才想说却没说出的那句话留下来</h2><p className="muted small">先记下场景和中文意思。英文可以稍后补充，确认后才成为主表达。</p>
      {p.error&&<div className="error">{p.error}</div>}
      <form action={createCard}>
        <div className="grid"><div className="field"><label>场景域</label><select name="domain"><option>家庭</option><option>户外</option><option>其他</option></select></div><div className="field"><label>时间 / 动线</label><select name="time">{["早晨出门前","早餐时间","白天居家","午睡前后","晚间洗漱","睡前","户外玩耍","外出途中"].map(x=><option key={x}>{x}</option>)}</select></div></div>
        <div className="grid"><div className="field"><label>地理位置</label><input name="place" placeholder="玄关、浴室、公园滑梯旁"/></div><div className="field"><label>具体活动</label><input name="activity" placeholder="穿鞋、洗手、排队滑滑梯"/></div></div>
        <div className="field"><label>中文意思 *</label><textarea name="meaning" required placeholder="例如：我们把另一只鞋也穿上。"/></div>
        <div className="field"><label>当时说出来的版本</label><input name="attempted_expression" placeholder="可选"/></div>
        <div className="field"><label>确认后的主表达</label><input name="main_expression" placeholder="例如：Let's put your other shoe on."/></div>
        <div className="field"><label>标签（逗号分隔）</label><input name="tags" placeholder="穿衣, 日常指令"/></div>
        <button>保存到我的云端卡片库</button>
      </form>
    </section>
    <section className="panel"><h3>场景目录数据已连接</h3><p className="muted small">当前数据库返回 {scenes?.length ?? 0} 个可见场景节点。完整树形选择器将在下一步完善。</p></section>
  </main>;
}