"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function back(message?: string): never {
  redirect(message ? `/scenes?message=${encodeURIComponent(message)}` : "/scenes");
}

export async function createProfile(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const name = String(formData.get("name") || "").trim();
  if (!name || name.length > 60) back("场景类型名称需为1至60个字。");
  const { data: last } = await supabase.from("scene_profiles").select("sort_order")
    .eq("owner_id", user.id).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("scene_profiles")
    .insert({ owner_id: user.id, name, sort_order: (last?.sort_order ?? 10) + 10 })
    .select("id").single();
  if (error || !data) back(`创建场景类型失败：${error?.message || "未知错误"}`);
  const { error: rootError } = await supabase.from("scene_nodes").insert({
    owner_id: user.id, profile_id: data.id, parent_id: null, domain: "家庭", label: "场景",
    sort_order: 10, is_active: true
  });
  if (rootError) back(`场景类型已创建，但初始化目录失败：${rootError.message}`);
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${data.id}&message=${encodeURIComponent("场景类型已创建，可以添加时间轴关键节点。")}`);
}

export async function createScene(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const label = String(formData.get("label") || "").trim();
  const parentId = String(formData.get("parent_id") || "").trim() || null;
  const profileId = String(formData.get("profile_id") || "").trim();
  const domainInput = String(formData.get("domain") || "家庭").trim();
  if (!label || label.length > 60 || !profileId) back("请填写有效的目录名称。");
  const { data: profile } = await supabase.from("scene_profiles").select("id,owner_id")
    .eq("id", profileId).eq("is_active", true).maybeSingle();
  if (!profile || (profile.owner_id !== null && profile.owner_id !== user.id)) back("场景类型不存在或无权编辑。");

  let domain = domainInput;
  if (parentId) {
    const { data: parent } = await supabase.from("scene_nodes")
      .select("id,domain,owner_id,is_active,profile_id").eq("id", parentId).eq("is_active", true).maybeSingle();
    if (!parent || parent.profile_id !== profileId || (parent.owner_id !== null && parent.owner_id !== user.id)) back("上级目录不存在或不属于当前场景类型。");
    domain = parent.domain;
  }
  let siblingsQuery = supabase.from("scene_nodes").select("sort_order")
    .eq("profile_id", profileId).eq("domain", domain).eq("is_active", true)
    .or(`owner_id.is.null,owner_id.eq.${user.id}`);
  siblingsQuery = parentId ? siblingsQuery.eq("parent_id", parentId) : siblingsQuery.is("parent_id", null);
  const { data: siblings } = await siblingsQuery.order("sort_order", { ascending: false }).limit(1);
  const sortOrder = (siblings?.[0]?.sort_order ?? 0) + 10;
  const { error } = await supabase.from("scene_nodes").insert({
    owner_id: user.id, profile_id: profileId, parent_id: parentId, domain, label, sort_order: sortOrder, is_active: true
  });
  if (error) back(`新增失败：${error.message}`);
  revalidatePath("/scenes"); revalidatePath("/capture");
  redirect(`/scenes?profile=${profileId}&message=${encodeURIComponent("场景目录已新增。")}`);
}

export async function renameScene(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const label = String(formData.get("label") || "").trim();
  const profileId = String(formData.get("profile_id") || "");
  if (!id || !label || label.length > 60) back("请填写有效的场景名称。");
  const { error } = await supabase.from("scene_node_labels").upsert(
    { user_id: user.id, scene_node_id: id, label, updated_at: new Date().toISOString() },
    { onConflict: "user_id,scene_node_id" }
  );
  if (error) back(`修改失败：${error.message}`);
  revalidatePath("/scenes"); revalidatePath("/capture");
  redirect(`/scenes?profile=${profileId}&message=${encodeURIComponent("场景名称已更新。")}`);
}

export async function reorderScene(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const direction = String(formData.get("direction") || "");
  const profileId = String(formData.get("profile_id") || "");
  const { data: node } = await supabase.from("scene_nodes").select("id,parent_id,domain,sort_order,profile_id,owner_id")
    .eq("id", id).eq("profile_id", profileId).eq("is_active", true).maybeSingle();
  if (!node || (node.owner_id !== null && node.owner_id !== user.id)) back("目录不存在或无权调整。");
  const { data: allNodes } = await supabase.from("scene_nodes").select("id,parent_id,domain,sort_order")
    .eq("profile_id", profileId).eq("is_active", true)
    .or(`owner_id.is.null,owner_id.eq.${user.id}`);
  const { data: layouts } = await supabase.from("scene_node_layout").select("scene_node_id,parent_id,sort_order,is_hidden")
    .eq("user_id", user.id);
  const ownLayout = layouts?.find(l => l.scene_node_id === id);
  const effectiveParent = ownLayout ? ownLayout.parent_id : node.parent_id;
  const effective = (allNodes || []).filter(x => {
    const layout = layouts?.find(l => l.scene_node_id === x.id);
    return !(layout?.is_hidden) && (layout ? layout.parent_id : x.parent_id) === effectiveParent && x.domain === node.domain;
  }).map(x => {
    const layout = layouts?.find(l => l.scene_node_id === x.id);
    return {...x, order: layout?.sort_order ?? x.sort_order};
  }).sort((x,y) => x.order-y.order);
  const index = effective.findIndex(x => x.id === id);
  const other = effective[index + (direction === "up" ? -1 : 1)];
  if (other) {
    const currentOrder = effective[index].order;
    const otherOrder = other.order;
    const writes = await supabase.from("scene_node_layout").upsert([
      { user_id: user.id, scene_node_id: id, parent_id: node.parent_id, sort_order: otherOrder, updated_at: new Date().toISOString() },
      { user_id: user.id, scene_node_id: other.id, parent_id: node.parent_id, sort_order: currentOrder, updated_at: new Date().toISOString() }
    ], { onConflict: "user_id,scene_node_id" });
    if (writes.error) back(`调整顺序失败：${writes.error.message}`);
  }
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${profileId}`);
}

export async function moveScene(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const targetParentId = String(formData.get("target_parent_id") || "") || null;
  const profileId = String(formData.get("profile_id") || "");
  const { data: nodes } = await supabase.from("scene_nodes").select("id,parent_id,domain,sort_order,profile_id,owner_id")
    .eq("profile_id", profileId).eq("is_active", true).or(`owner_id.is.null,owner_id.eq.${user.id}`);
  const current = nodes?.find(n => n.id === id);
  const target = targetParentId ? nodes?.find(n => n.id === targetParentId) : null;
  if (!current || (current.owner_id !== null && current.owner_id !== user.id) ||
      (targetParentId && (!target || (target.owner_id !== null && target.owner_id !== user.id)))) back("移动目标无效。");
  const { data: layouts } = await supabase.from("scene_node_layout").select("scene_node_id,parent_id,sort_order")
    .eq("user_id", user.id);
  let cursor = targetParentId;
  while (cursor) {
    if (cursor === id) back("不能把目录移动到自己的下级目录中。");
    const layout = layouts?.find(l => l.scene_node_id === cursor);
    cursor = (layout ? layout.parent_id : nodes?.find(n => n.id === cursor)?.parent_id) || null;
  }
  if (target && target.domain !== current.domain) back("目前只支持在同一生活范围内移动目录。");
  const siblings = (nodes || []).filter(n => {
    const layout = layouts?.find(l => l.scene_node_id === n.id);
    return !(layout?.is_hidden) && (layout ? layout.parent_id : n.parent_id) === targetParentId && n.id !== id;
  });
  const maxOrder = Math.max(0, ...siblings.map(n => layouts?.find(l => l.scene_node_id === n.id)?.sort_order ?? n.sort_order));
  const { error } = await supabase.from("scene_node_layout").upsert({
    user_id: user.id, scene_node_id: id, parent_id: targetParentId, sort_order: maxOrder + 10, updated_at: new Date().toISOString()
  }, { onConflict: "user_id,scene_node_id" });
  if (error) back(`移动失败：${error.message}`);
  revalidatePath("/scenes");
  redirect(`/scenes?profile=${profileId}&message=${encodeURIComponent("目录位置已调整。")}`);
}

export async function archiveScene(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const profileId = String(formData.get("profile_id") || "");
  const { data: node } = await supabase.from("scene_nodes").select("id,parent_id,sort_order,profile_id")
    .eq("id", id).eq("profile_id", profileId).eq("is_active", true).maybeSingle();
  if (!node) back("目录不存在。");
  const { data: existing } = await supabase.from("scene_node_layout").select("sort_order")
    .eq("user_id", user.id).eq("scene_node_id", id).maybeSingle();
  const { error } = await supabase.from("scene_node_layout").upsert({
    user_id: user.id, scene_node_id: id, parent_id: node.parent_id,
    sort_order: existing?.sort_order ?? node.sort_order, is_hidden: true,
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id,scene_node_id" });
  if (error) back(`移除目录失败：${error.message}`);
  revalidatePath("/scenes"); revalidatePath("/capture");
  redirect(`/scenes?profile=${profileId}&message=${encodeURIComponent("目录已从当前场景中移除，其他场景和历史记录不受影响。")}`);
}
