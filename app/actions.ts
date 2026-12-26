 "use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  redirect("/");
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const displayName = String(formData.get("display_name") || "").trim();
  const { error } = await supabase.auth.signUp({
    email, password, options: { data: { display_name: displayName } }
  });
  if (error) redirect(`/login?error=${encodeURIComponent(error.message)}`);
  redirect("/login?message=注册请求已提交，请检查邮箱验证邮件（若项目启用了邮箱验证）");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function createCard(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const meaning = String(formData.get("meaning") || "").trim();
  if (!meaning) redirect("/capture?error=请填写中文意思");

  const selectedSceneId = String(formData.get("scene_node_id") || "").trim();
  let sceneNodeId: string | null = null;
  let scenePath = "";

  if (selectedSceneId) {
    const { data: sceneRows, error: sceneError } = await supabase
      .from("scene_nodes")
      .select("id,label,parent_id")
      .or(`owner_id.is.null,owner_id.eq.${user.id}`)
      .eq("is_active", true);
    if (sceneError) redirect(`/capture?error=${encodeURIComponent(sceneError.message)}`);
    const sceneMap = new Map((sceneRows || []).map((node) => [node.id, node]));
    let current = sceneMap.get(selectedSceneId);
    if (!current) redirect("/capture?error=所选场景不存在或不可用，请重新选择");
    sceneNodeId = selectedSceneId;
    const labels: string[] = [];
    const visited = new Set<string>();
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      labels.unshift(current.label);
      current = current.parent_id ? sceneMap.get(current.parent_id) : undefined;
    }
    scenePath = labels.join(" / ");
  } else {
    scenePath = [
      formData.get("domain"), formData.get("time"),
      formData.get("place"), formData.get("activity")
    ].map(x => String(x || "").trim()).filter(Boolean).join(" / ");
  }

  const { data: card, error } = await supabase.from("cards").insert({
    owner_id: user.id,
    scene_node_id: sceneNodeId,
    scene_path_snapshot: scenePath,
    meaning,
    main_expression: String(formData.get("main_expression") || "").trim() || null,
    attempted_expression: String(formData.get("attempted_expression") || "").trim() || null,
    due_at: new Date(Date.now() + 86400000).toISOString(),
    interval_days: 1
  }).select("id").single();

  if (error) redirect(`/capture?error=${encodeURIComponent(error.message)}`);

  const tags = String(formData.get("tags") || "").split(/[,，]/).map(x => x.trim()).filter(Boolean);
  if (tags.length && card) {
    await supabase.from("card_tags").insert(tags.map(tag => ({ card_id: card.id, owner_id: user.id, tag })));
  }
  await supabase.from("capture_events").insert({
    owner_id: user.id, card_id: card.id, scene_path_snapshot: scenePath,
    meaning_snapshot: meaning,
    attempted_expression_snapshot: String(formData.get("attempted_expression") || "").trim() || null
  });
  const returnTo = String(formData.get("return_to") || "");\n  if (returnTo.startsWith("/scenes/")) redirect(returnTo);\n  redirect("/scenes?message=表达已保存");
}

export async function submitReview(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const cardId = String(formData.get("card_id") || "");
  const outcome = String(formData.get("outcome") || "");
  if (!["success", "struggled", "skipped"].includes(outcome)) redirect("/review");

  const { data: card, error } = await supabase.from("cards")
    .select("id,interval_days,repetition_count,lapse_count,main_expression,scene_path_snapshot")
    .eq("id", cardId).eq("owner_id", user.id).single();
  if (error || !card) redirect("/review?error=找不到这张卡片");

  const ladder = [1, 3, 7, 14, 30, 60];
  const before = card.interval_days;
  const after = outcome === "success"
    ? ladder[Math.min(card.repetition_count + 1, ladder.length - 1)]
    : outcome === "struggled" ? 1 : before;
  const dueAt = outcome === "skipped"
    ? new Date(Date.now() + 30 * 60 * 1000).toISOString()
    : new Date(Date.now() + after * 86400000).toISOString();

  const { error: logError } = await supabase.from("review_logs").insert({
    card_id: card.id, owner_id: user.id, outcome,
    prompt_snapshot: `在${card.scene_path_snapshot}时，试着自然说一句。`,
    expression_snapshot: card.main_expression,
    interval_before: before, interval_after: after
  });
  if (logError) redirect(`/review?error=${encodeURIComponent(logError.message)}`);

  await supabase.from("cards").update({
    interval_days: after,
    repetition_count: outcome === "success" ? card.repetition_count + 1 : outcome === "struggled" ? 0 : card.repetition_count,
    lapse_count: outcome === "struggled" ? card.lapse_count + 1 : card.lapse_count,
    due_at: dueAt,
    last_reviewed_at: new Date().toISOString()
  }).eq("id", card.id).eq("owner_id", user.id);

  redirect("/review?saved=1");
}