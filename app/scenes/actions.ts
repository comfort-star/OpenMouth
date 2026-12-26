"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function back(message?: string): never {
  redirect(message ? `/scenes?message=${encodeURIComponent(message)}` : "/scenes");
}

export async function createScene(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const label = String(formData.get("label") || "").trim();
  const parentId = String(formData.get("parent_id") || "").trim() || null;
  const domainInput = String(formData.get("domain") || "家庭").trim();
  if (!label || label.length > 60) back("场景名称不能为空，且不超过60个字。");

  let domain = domainInput;
  if (parentId) {
    const { data: parent } = await supabase.from("scene_nodes")
      .select("id,domain,owner_id,is_active").eq("id", parentId).eq("is_active", true).maybeSingle();
    if (!parent || (parent.owner_id !== null && parent.owner_id !== user.id)) back("上级场景不存在或无权编辑。");
    domain = parent.domain;
  }

  const { data: siblings } = await supabase.from("scene_nodes").select("sort_order")
    .eq("domain", domain).is("parent_id", parentId).eq("is_active", true)
    .or(`owner_id.is.null,owner_id.eq.${user.id}`).order("sort_order", { ascending: false }).limit(1);
  const sortOrder = (siblings?.[0]?.sort_order ?? 0) + 10;
  const { error } = await supabase.from("scene_nodes").insert({
    owner_id: user.id, parent_id: parentId, domain, label, sort_order: sortOrder, is_active: true
  });
  if (error) back(`新增失败：${error.message}`);
  revalidatePath("/scenes");
  revalidatePath("/capture");
  back("场景已新增。");
}

export async function renameScene(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const label = String(formData.get("label") || "").trim();
  if (!id || !label || label.length > 60) back("请填写有效的场景名称。");
  const { error } = await supabase.from("scene_node_labels").upsert({ user_id: user.id, scene_node_id: id, label, updated_at: new Date().toISOString() }, { onConflict: "user_id,scene_node_id" });
  if (error) back(`修改失败：${error.message}`);
  revalidatePath("/scenes");
  revalidatePath("/capture");
  back("场景名称已更新。");
}

export async function archiveScene(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const id = String(formData.get("id") || "");
  const { count } = await supabase.from("scene_nodes").select("id", { count: "exact", head: true })
    .eq("parent_id", id).eq("is_active", true).or(`owner_id.is.null,owner_id.eq.${user.id}`);
  if ((count ?? 0) > 0) back("这个场景下面还有子场景，请先移动或归档子场景。");
  const { error } = await supabase.from("scene_nodes").update({ is_active: false }).eq("id", id).eq("owner_id", user.id);
  if (error) back(`归档失败：${error.message}`);
  revalidatePath("/scenes");
  revalidatePath("/capture");
  back("场景已从目录中归档。历史卡片不会被删除。");
}
