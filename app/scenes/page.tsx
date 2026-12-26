import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import SceneBrowser from "./scene-browser";

export default async function Scenes({ searchParams }: { searchParams: Promise<{ message?: string; profile?: string; day?: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const params = await searchParams;

  const { data: profiles, error: profileError } = await supabase.from("scene_profiles")
    .select("id,name,sort_order,owner_id").eq("is_active", true)
    .or(`owner_id.is.null,owner_id.eq.${user.id}`).order("sort_order");
  const selectedProfile = profiles?.find(p => p.id === params.profile) || profiles?.find(p => p.name === "日常生活") || profiles?.[0];
  if (!selectedProfile) {
    return <main className="shell"><header className="top"><div className="brand">场景路线</div></header>
      <section className="panel"><div className="error">{profileError?.message || "还没有路线，请刷新页面。"}</div></section></main>;
  }

  const [{ data: rows, error }, { data: layouts }, { data: aliases }, { data: routeItems }] = await Promise.all([
    supabase.from("scene_nodes").select("id,label,domain,parent_id,sort_order,owner_id")
      .or(`owner_id.is.null,owner_id.eq.${user.id}`).eq("is_active", true).order("sort_order"),
    supabase.from("scene_node_layout").select("scene_node_id,parent_id,sort_order,is_hidden").eq("user_id", user.id),
    supabase.from("scene_node_labels").select("scene_node_id,label").eq("user_id", user.id),
    supabase.from("scene_profile_items").select("id,scene_node_id,time_label,sort_order,owner_id")
      .eq("profile_id", selectedProfile.id).order("sort_order")
  ]);
  const layoutMap = new Map((layouts || []).map(x => [x.scene_node_id, x]));
  const hiddenIds = new Set((layouts || []).filter(x => x.is_hidden).map(x => x.scene_node_id));
  let changed = true;
  while (changed) {
    changed = false;
    for (const row of rows || []) {
      const layout = layoutMap.get(row.id);
      const parentId = layout ? layout.parent_id : row.parent_id;
      if (parentId && hiddenIds.has(parentId) && !hiddenIds.has(row.id)) { hiddenIds.add(row.id); changed = true; }
    }
  }
  const aliasMap = new Map((aliases || []).map(x => [x.scene_node_id, x.label]));
  const scenes = (rows || []).filter(row => !hiddenIds.has(row.id)).map(row => {
    const layout = layoutMap.get(row.id);
    return { ...row, display_label: aliasMap.get(row.id) || row.label,
      parent_id: layout ? layout.parent_id : row.parent_id,
      sort_order: layout ? layout.sort_order : row.sort_order };
  });
  let dailyRoute: { id: string; activity_date: string; name: string; source_profile_id: string | null; items: { id: string; scene_node_id: string | null; scene_label_snapshot: string; time_label: string | null; sort_order: number }[] } | null = null;
  if (params.day && /^\\d{4}-\\d{2}-\\d{2}$/.test(params.day)) {
    const { data: dayRoute } = await supabase.from("daily_scene_routes")
      .select("id,activity_date,name,source_profile_id").eq("owner_id", user.id)
      .eq("activity_date", params.day).maybeSingle();
    if (dayRoute) {
      const { data: dayItems } = await supabase.from("daily_scene_route_items")
        .select("id,scene_node_id,scene_label_snapshot,time_label,sort_order")
        .eq("daily_route_id", dayRoute.id).order("sort_order");
      dailyRoute = { ...dayRoute, items: dayItems || [] };
    }
  }
  const visibleIds = new Set(scenes.map(x => x.id));
  const route = (routeItems || []).filter(item => visibleIds.has(item.scene_node_id)).map(item => ({
    id: item.id, scene_node_id: item.scene_node_id, time_label: item.time_label,
    sort_order: item.sort_order, owner_id: item.owner_id
  }));

  return (
    <main className="shell">
      <header className="top">
        <div className="brand"><div className="logo">亲</div><div>场景路线<span className="sub">SCENE ROUTINES</span></div></div>
        <Link href="/capture">记录卡点 →</Link>
      </header>
      <nav className="tabs"><Link href="/capture">记录卡点</Link><Link className="active" href="/scenes">场景库与路线</Link><Link href="/review">场景回访</Link></nav>
      {params.message && <section className="panel"><div className="success">{params.message}</div></section>}
      {error ? <section className="panel"><div className="error">场景库读取失败：{error.message}</div></section> :
        <SceneBrowser rows={scenes} profiles={profiles || []} profileId={selectedProfile.id}
          profileName={selectedProfile.name} profileOwnerId={selectedProfile.owner_id} routeItems={route} dailyRoute={dailyRoute} day={params.day || ""}/>}
    </main>
  );
}
