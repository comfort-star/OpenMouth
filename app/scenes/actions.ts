"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function back(message?: string): never {
  redirect(message ? `/scenes?message=${encodeURIComponent(message)}` : "/scenes");
}

async function getUserAndClient() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export async function createProfile(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const name = String(formData.get("name") || "").trim();
  const copyFrom = String(formData.get("copy_from_profile_id") || "").trim();
  if (!name || name.length > 60) back("路线名称需为1至60个字。");
  const { data: last } = await supabase.from("scene_profiles").select("sort_order")
    .eq("owner_id", user.id).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { data: profile, error } = await supabase.from("scene_profiles")
    .insert({ owner_id: user.id, name, sort_order: (last?.sort_order ?? 10) + 10 })
    .select("id").single();
  if (error || !profile) back(`创建路线失败：${error?.message || "未知错误"}`);

  if (copyFrom) {
    const { data: sourceItems, error: readError } = await supabase.from("scene_profile_items")
      .select("scene_node_id,time_label,sort_order").eq("profile_id", copyFrom).order("sort_order");
    if (readError) back(`路线已创建，但读取待复制内容失败：${readError.message}`);
    if (sourceItems?.length) {
      const { error: copyError } = await supabase.from("scene_profile_items").insert(
        sourceItems.map(item => ({ profile_id: profile.id, scene_node_id: item.scene_node_id,
          owner_id: user.id, time_label: item.time_label, sort_order: item.sort_order }))
      );
      if (copyError) back(`路线已创建，但复制场景失败：${copyError.message}`);
    }
  }
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${profile.id}&message=${encodeURIComponent(copyFrom ? "路线已复制，可以继续调整。" : "空白路线已创建，可以添加场景。")}`);
}

export async function createScene(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const label = String(formData.get("label") || "").trim();
  const parentId = String(formData.get("parent_id") || "").trim() || null;
  const domainInput = String(formData.get("domain") || "家庭").trim();
  if (!label || label.length > 60) back("请填写有效的场景名称。");
  let domain = domainInput;
  if (parentId) {
    const { data: parent } = await supabase.from("scene_nodes")
      .select("id,domain,owner_id,is_active").eq("id", parentId).eq("is_active", true).maybeSingle();
    if (!parent || (parent.owner_id !== null && parent.owner_id !== user.id)) back("上级场景不存在或无权编辑。");
    domain = parent.domain;
  }
  let siblingsQuery = supabase.from("scene_nodes").select("sort_order")
    .eq("domain", domain).eq("is_active", true).or(`owner_id.is.null,owner_id.eq.${user.id}`);
  siblingsQuery = parentId ? siblingsQuery.eq("parent_id", parentId) : siblingsQuery.is("parent_id", null);
  const { data: siblings } = await siblingsQuery.order("sort_order", { ascending: false }).limit(1);
  const { error } = await supabase.from("scene_nodes").insert({
    owner_id: user.id, profile_id: null, parent_id: parentId, domain, label,
    sort_order: (siblings?.[0]?.sort_order ?? 0) + 10, is_active: true
  });
  if (error) back(`新增场景失败：${error.message}`);
  revalidatePath("/scenes"); revalidatePath("/capture");
  redirect("/scenes?message=" + encodeURIComponent("场景库已新增场景。"));
}

export async function renameScene(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const label = String(formData.get("label") || "").trim();
  if (!id || !label || label.length > 60) back("请填写有效的场景名称。");
  const { error } = await supabase.from("scene_node_labels").upsert(
    { user_id: user.id, scene_node_id: id, label, updated_at: new Date().toISOString() },
    { onConflict: "user_id,scene_node_id" }
  );
  if (error) back(`修改失败：${error.message}`);
  revalidatePath("/scenes"); revalidatePath("/capture");
  redirect("/scenes?message=" + encodeURIComponent("场景名称已更新。"));
}

export async function reorderScene(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const direction = String(formData.get("direction") || "");
  const { data: node } = await supabase.from("scene_nodes")
    .select("id,parent_id,domain,sort_order,owner_id").eq("id", id).eq("is_active", true).maybeSingle();
  if (!node || (node.owner_id !== null && node.owner_id !== user.id)) back("场景不存在或无权调整。");
  const [{ data: allNodes }, { data: layouts }] = await Promise.all([
    supabase.from("scene_nodes").select("id,parent_id,domain,sort_order,owner_id")
      .eq("is_active", true).or(`owner_id.is.null,owner_id.eq.${user.id}`),
    supabase.from("scene_node_layout").select("scene_node_id,parent_id,sort_order,is_hidden").eq("user_id", user.id)
  ]);
  const layoutMap = new Map((layouts || []).map(x => [x.scene_node_id, x]));
  const currentLayout = layoutMap.get(id);
  const parentId = currentLayout ? currentLayout.parent_id : node.parent_id;
  const siblings = (allNodes || []).filter(x => {
    const l = layoutMap.get(x.id);
    return !l?.is_hidden && (l ? l.parent_id : x.parent_id) === parentId && x.domain === node.domain;
  }).map(x => ({ ...x, order: layoutMap.get(x.id)?.sort_order ?? x.sort_order }))
    .sort((a,b) => a.order-b.order);
  const index = siblings.findIndex(x => x.id === id);
  const other = siblings[index + (direction === "up" ? -1 : 1)];
  if (other) {
    const now = new Date().toISOString();
    const { error } = await supabase.from("scene_node_layout").upsert([
      { user_id: user.id, scene_node_id: id, parent_id: parentId, sort_order: other.order, updated_at: now },
      { user_id: user.id, scene_node_id: other.id, parent_id: parentId, sort_order: siblings[index].order, updated_at: now }
    ], { onConflict: "user_id,scene_node_id" });
    if (error) back(`调整顺序失败：${error.message}`);
  }
  revalidatePath("/scenes");
  redirect("/scenes");
}

export async function moveScene(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const targetParentId = String(formData.get("target_parent_id") || "") || null;
  const [{ data: nodes }, { data: layouts }] = await Promise.all([
    supabase.from("scene_nodes").select("id,parent_id,domain,sort_order,owner_id")
      .eq("is_active", true).or(`owner_id.is.null,owner_id.eq.${user.id}`),
    supabase.from("scene_node_layout").select("scene_node_id,parent_id,sort_order,is_hidden").eq("user_id", user.id)
  ]);
  const current = nodes?.find(n => n.id === id);
  const target = targetParentId ? nodes?.find(n => n.id === targetParentId) : null;
  if (!current || (current.owner_id !== null && current.owner_id !== user.id) ||
      (targetParentId && (!target || (target.owner_id !== null && target.owner_id !== user.id)))) back("移动目标无效。");
  const layoutMap = new Map((layouts || []).map(x => [x.scene_node_id, x]));
  let cursor = targetParentId;
  while (cursor) {
    if (cursor === id) back("不能把场景移动到自己的下级场景中。");
    const l = layoutMap.get(cursor);
    cursor = (l ? l.parent_id : nodes?.find(n => n.id === cursor)?.parent_id) || null;
  }
  if (target && target.domain !== current.domain) back("目前只支持在同一生活范围内移动场景。");
  const siblings = (nodes || []).filter(n => {
    const l = layoutMap.get(n.id);
    return !l?.is_hidden && (l ? l.parent_id : n.parent_id) === targetParentId && n.id !== id;
  });
  const maxOrder = Math.max(0, ...siblings.map(n => layoutMap.get(n.id)?.sort_order ?? n.sort_order));
  const { error } = await supabase.from("scene_node_layout").upsert({
    user_id: user.id, scene_node_id: id, parent_id: targetParentId, sort_order: maxOrder + 10,
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id,scene_node_id" });
  if (error) back(`移动失败：${error.message}`);
  revalidatePath("/scenes");
  redirect("/scenes?message=" + encodeURIComponent("场景位置已调整。"));
}

export async function archiveScene(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const { data: node } = await supabase.from("scene_nodes").select("id,parent_id,sort_order,owner_id")
    .eq("id", id).eq("is_active", true).maybeSingle();
  if (!node || (node.owner_id !== null && node.owner_id !== user.id)) back("场景不存在。");
  const { data: existing } = await supabase.from("scene_node_layout").select("parent_id,sort_order")
    .eq("user_id", user.id).eq("scene_node_id", id).maybeSingle();
  const { error } = await supabase.from("scene_node_layout").upsert({
    user_id: user.id, scene_node_id: id, parent_id: existing?.parent_id ?? node.parent_id,
    sort_order: existing?.sort_order ?? node.sort_order, is_hidden: true, updated_at: new Date().toISOString()
  }, { onConflict: "user_id,scene_node_id" });
  if (error) back(`移除场景失败：${error.message}`);
  revalidatePath("/scenes"); revalidatePath("/capture");
  redirect("/scenes?message=" + encodeURIComponent("场景已从你的场景库视图隐藏，英语卡片和其他用户的数据不受影响。"));
}

export async function addRouteItem(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const profileId = String(formData.get("profile_id") || "");
  const sceneNodeId = String(formData.get("scene_node_id") || "");
  const timeLabel = String(formData.get("time_label") || "").trim();
  const { data: profile } = await supabase.from("scene_profiles").select("id,owner_id").eq("id", profileId).maybeSingle();
  if (!profile || profile.owner_id !== user.id) back("请先复制共享路线，再编辑自己的路线。");
  const { data: scene } = await supabase.from("scene_nodes").select("id,owner_id,is_active").eq("id", sceneNodeId).eq("is_active", true).maybeSingle();
  if (!scene || (scene.owner_id !== null && scene.owner_id !== user.id)) back("所选场景不存在。");
  const { data: last } = await supabase.from("scene_profile_items").select("sort_order")
    .eq("profile_id", profileId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("scene_profile_items").insert({
    profile_id: profileId, scene_node_id: sceneNodeId, owner_id: user.id,
    time_label: timeLabel || null, sort_order: (last?.sort_order ?? 0) + 10
  });
  if (error) back(`添加场景失败：${error.message}`);
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${profileId}&message=${encodeURIComponent("场景已加入路线。")}`);
}

export async function removeRouteItem(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const profileId = String(formData.get("profile_id") || "");
  const { error } = await supabase.from("scene_profile_items").delete().eq("id", id).eq("owner_id", user.id);
  if (error) back(`移除路线场景失败：${error.message}`);
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${profileId}`);
}

export async function reorderRouteItem(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const direction = String(formData.get("direction") || "");
  const profileId = String(formData.get("profile_id") || "");
  const { data: items, error: readError } = await supabase.from("scene_profile_items")
    .select("id,sort_order").eq("profile_id", profileId).eq("owner_id", user.id).order("sort_order");
  if (readError) back(`读取路线顺序失败：${readError.message}`);
  const list = items || [];
  const index = list.findIndex(x => x.id === id);
  if (index < 0) back("路线节点不存在或无权调整。");
  const other = list[index + (direction === "up" ? -1 : 1)];
  if (other) {
    const first = await supabase.from("scene_profile_items").update({ sort_order: other.sort_order })
      .eq("id", id).eq("owner_id", user.id);
    if (first.error) back(`调整路线顺序失败：${first.error.message}`);
    const second = await supabase.from("scene_profile_items").update({ sort_order: list[index].sort_order })
      .eq("id", other.id).eq("owner_id", user.id);
    if (second.error) back(`调整路线顺序失败：${second.error.message}`);
  }
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${profileId}`);
}

export async function updateRouteTime(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const profileId = String(formData.get("profile_id") || "");
  const timeLabel = String(formData.get("time_label") || "").trim();
  const { error } = await supabase.from("scene_profile_items").update({ time_label: timeLabel || null })
    .eq("id", id).eq("owner_id", user.id);
  if (error) back(`更新时间失败：${error.message}`);
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${profileId}`);
}


export async function createDailyRoute(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const profileId = String(formData.get("profile_id") || "");
  const activityDate = String(formData.get("activity_date") || "");
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(activityDate)) back("请选择有效日期。");
  const { data: existing } = await supabase.from("daily_scene_routes").select("id")
    .eq("owner_id", user.id).eq("activity_date", activityDate).maybeSingle();
  if (existing) redirect(`/scenes?profile=${profileId}&day=${activityDate}&message=${encodeURIComponent("这一天已经有独立路线，可以继续编辑。")}`);
  const { data: profile } = await supabase.from("scene_profiles").select("id,name")
    .eq("id", profileId).maybeSingle();
  if (!profile) back("找不到要使用的路线模板。");
  const { data: sourceItems, error: sourceError } = await supabase.from("scene_profile_items")
    .select("scene_node_id,time_label,sort_order").eq("profile_id", profileId).order("sort_order");
  if (sourceError) back(`读取路线模板失败：${sourceError.message}`);
  const { data: route, error } = await supabase.from("daily_scene_routes").insert({
    owner_id: user.id, activity_date: activityDate, source_profile_id: profileId, name: profile.name
  }).select("id").single();
  if (error || !route) back(`创建当天路线失败：${error?.message || "未知错误"}`);
  const ids = (sourceItems || []).map(x => x.scene_node_id);
  if (ids.length) {
    const { data: scenes } = await supabase.from("scene_nodes").select("id,label").in("id", ids);
    const labels = new Map((scenes || []).map(x => [x.id, x.label]));
    const items = (sourceItems || []).filter(x => labels.has(x.scene_node_id)).map(x => ({
      daily_route_id: route.id, scene_node_id: x.scene_node_id,
      scene_label_snapshot: labels.get(x.scene_node_id) || "生活场景",
      time_label: x.time_label, sort_order: x.sort_order
    }));
    if (items.length) {
      const { error: itemError } = await supabase.from("daily_scene_route_items").insert(items);
      if (itemError) back(`当天路线已创建，但复制场景失败：${itemError.message}`);
    }
  }
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${profileId}&day=${activityDate}&message=${encodeURIComponent("当天路线已从模板复制，可以独立调整。")}`);
}

export async function addDailyRouteItem(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const dailyRouteId = String(formData.get("daily_route_id") || "");
  const sceneNodeId = String(formData.get("scene_node_id") || "");
  const timeLabel = String(formData.get("time_label") || "").trim();
  const [{ data: route }, { data: scene }] = await Promise.all([
    supabase.from("daily_scene_routes").select("id,activity_date,source_profile_id").eq("id", dailyRouteId).eq("owner_id", user.id).maybeSingle(),
    supabase.from("scene_nodes").select("id,label,owner_id,is_active").eq("id", sceneNodeId).eq("is_active", true).maybeSingle()
  ]);
  if (!route || !scene || (scene.owner_id !== null && scene.owner_id !== user.id)) back("当天路线或所选场景不存在。");
  const { data: last } = await supabase.from("daily_scene_route_items").select("sort_order")
    .eq("daily_route_id", dailyRouteId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("daily_scene_route_items").insert({
    daily_route_id: dailyRouteId, scene_node_id: scene.id, scene_label_snapshot: scene.label,
    time_label: timeLabel || null, sort_order: (last?.sort_order ?? 0) + 10
  });
  if (error) back(`添加当天场景失败：${error.message}`);
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${route.source_profile_id || ""}&day=${route.activity_date}`);
}

export async function updateDailyRouteTime(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const dailyRouteId = String(formData.get("daily_route_id") || "");
  const { data: route } = await supabase.from("daily_scene_routes").select("activity_date,source_profile_id")
    .eq("id", dailyRouteId).eq("owner_id", user.id).maybeSingle();
  if (!route) back("当天路线不存在。");
  const timeLabel = String(formData.get("time_label") || "").trim();
  const { error } = await supabase.from("daily_scene_route_items").update({ time_label: timeLabel || null })
    .eq("id", id).eq("daily_route_id", dailyRouteId);
  if (error) back(`更新时间失败：${error.message}`);
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${route.source_profile_id || ""}&day=${route.activity_date}`);
}

export async function reorderDailyRouteItem(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const dailyRouteId = String(formData.get("daily_route_id") || "");
  const direction = String(formData.get("direction") || "");
  const { data: route } = await supabase.from("daily_scene_routes").select("activity_date,source_profile_id")
    .eq("id", dailyRouteId).eq("owner_id", user.id).maybeSingle();
  if (!route) back("当天路线不存在。");
  const { data: items } = await supabase.from("daily_scene_route_items").select("id,sort_order")
    .eq("daily_route_id", dailyRouteId).order("sort_order");
  const list = items || [];
  const index = list.findIndex(x => x.id === id);
  if (index < 0) back("当天路线节点不存在。");
  const other = list[index + (direction === "up" ? -1 : 1)];
  if (other) {
    const first = await supabase.from("daily_scene_route_items").update({ sort_order: other.sort_order })
      .eq("id", id).eq("daily_route_id", dailyRouteId);
    if (first.error) back(`调整顺序失败：${first.error.message}`);
    const second = await supabase.from("daily_scene_route_items").update({ sort_order: list[index].sort_order })
      .eq("id", other.id).eq("daily_route_id", dailyRouteId);
    if (second.error) back(`调整顺序失败：${second.error.message}`);
  }
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${route.source_profile_id || ""}&day=${route.activity_date}`);
}

export async function removeDailyRouteItem(formData: FormData) {
  const { supabase, user } = await getUserAndClient();
  const id = String(formData.get("id") || "");
  const dailyRouteId = String(formData.get("daily_route_id") || "");
  const { data: route } = await supabase.from("daily_scene_routes").select("activity_date,source_profile_id")
    .eq("id", dailyRouteId).eq("owner_id", user.id).maybeSingle();
  if (!route) back("当天路线不存在。");
  const { error } = await supabase.from("daily_scene_route_items").delete()
    .eq("id", id).eq("daily_route_id", dailyRouteId);
  if (error) back(`移除当天场景失败：${error.message}`);
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${route.source_profile_id || ""}&day=${route.activity_date}`);
}
