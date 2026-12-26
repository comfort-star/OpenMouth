import Link from "next/link";
import { createCard } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

type Scene = { id: string; label: string; domain: string; parent_id: string | null; sort_order: number };

export default async function Capture({ searchParams }: { searchParams: Promise<{ error?: string; scene?: string; return_to?: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: scenes } = await supabase
    .from("scene_nodes")
    .select("id,label,domain,parent_id,sort_order")
    .or(`owner_id.is.null,owner_id.eq.${user.id}`)
    .eq("is_active", true)
    .order("sort_order");

  const params = await searchParams;
  const sceneRows = (scenes || []) as Scene[];
  const sceneMap = new Map(sceneRows.map((scene) => [scene.id, scene]));
  const childIds = new Set(sceneRows.map((scene) => scene.parent_id).filter(Boolean));
  const leafScenes = sceneRows.filter((scene) => !childIds.has(scene.id) && scene.domain !== "其他");
  const getPath = (scene: Scene) => {
    const labels: string[] = [];
    let current: Scene | undefined = scene;
    const visited = new Set<string>();
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      labels.unshift(current.label);
      current = current.parent_id ? sceneMap.get(current.parent_id) : undefined;
    }
    return labels.join(" / ");
  };
  const selectedScene = sceneRows.find((scene) => scene.id === params.scene && !childIds.has(scene.id));

  return (
    <main className="shell">
      <header className="top"><div className="brand"><div className="logo">亲</div><div>记录一个卡点<span className="sub">CAPTURE A REAL MOMENT</span></div></div><Link href="/">返回总览</Link></header>
      <nav className="tabs"><Link href="/">总览</Link><Link className="active" href="/capture">记录卡点</Link><Link href="/scenes">场景库</Link><Link href="/review">场景回访</Link></nav>
      <section className="panel">
        <h2>把刚才想说却没说出的那句话留下来</h2>
        <p className="muted small">先记下真实场景和中文意思。英文可以稍后补充，确认后才成为主表达。</p>
        {params.error && <div className="error">{params.error}</div>}
        <form action={createCard}>\n          <input type="hidden" name="return_to" value={params.return_to || ""}/>
          <div className="field">
            <label>从完整场景库选择（推荐）</label>
            <select name="scene_node_id" defaultValue={selectedScene?.id || ""}>
              <option value="">暂不选择具体活动，手动填写下面的场景</option>
              {leafScenes.map((scene) => <option key={scene.id} value={scene.id}>{getPath(scene)}</option>)}
            </select>
            {selectedScene && <p className="success small">已从场景库带入：{getPath(selectedScene)}</p>}
          </div>
          <details className="capture-manual-scene">
            <summary>或者手动补充场景信息</summary>
            <div className="grid">
              <div className="field"><label>场景域</label><select name="domain"><option>家庭</option><option>户外</option><option>其他</option></select></div>
              <div className="field"><label>时间 / 动线</label><select name="time">{["早晨出门前","早餐时间","白天居家","午睡前后","晚间洗漱","睡前","户外玩耍","外出途中"].map((x)=><option key={x}>{x}</option>)}</select></div>
            </div>
            <div className="grid">
              <div className="field"><label>地理位置</label><input name="place" placeholder="玄关、浴室、公园滑梯旁"/></div>
              <div className="field"><label>具体活动</label><input name="activity" placeholder="穿鞋、洗手、排队滑滑梯"/></div>
            </div>
          </details>
          <div className="field"><label>中文意思 *</label><textarea name="meaning" required placeholder="例如：我们把另一只鞋也穿上。"/></div>
          <div className="field"><label>当时说出来的版本</label><input name="attempted_expression" placeholder="可选"/></div>
          <div className="field"><label>确认后的主表达</label><input name="main_expression" placeholder="例如：Let's put your other shoe on."/></div>
          <div className="field"><label>标签（逗号分隔）</label><input name="tags" placeholder="穿衣, 日常指令"/></div>
          <button>保存到我的云端卡片库</button>
        </form>
      </section>
      <section className="panel">
        <div className="split"><h3>场景库已连接</h3><Link href="/scenes">打开时间轴 / 完整树状场景库 →</Link></div>
        <p className="muted small">当前可选 {leafScenes.length} 个具体日常活动。场景路径会随卡片一起保存，之后可以按场景回访。</p>
      </section>
    </main>
  );
}
