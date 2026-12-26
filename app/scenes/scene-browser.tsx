"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  createProfile, createScene, renameScene, archiveScene, reorderScene, moveScene,
  addRouteItem, removeRouteItem, reorderRouteItem, updateRouteTime,
  createDailyRoute, addDailyRouteItem, updateDailyRouteTime, reorderDailyRouteItem, removeDailyRouteItem
} from "./actions";

type SceneRow = {
  id: string; label: string; display_label: string; domain: string;
  parent_id: string | null; sort_order: number; owner_id: string | null;
};
type SceneNode = SceneRow & { children: SceneNode[] };
type Profile = { id: string; name: string; sort_order: number; owner_id: string | null };
type RouteItem = { id: string; scene_node_id: string; time_label: string | null; sort_order: number; owner_id: string | null };
type DailyRoute = { id: string; activity_date: string; name: string; source_profile_id: string | null;
  items: { id: string; scene_node_id: string | null; scene_label_snapshot: string; time_label: string | null; sort_order: number }[] };

function buildTree(rows: SceneRow[]) {
  const nodes = new Map<string, SceneNode>();
  rows.forEach(row => nodes.set(row.id, { ...row, children: [] }));
  const roots: SceneNode[] = [];
  nodes.forEach(node => {
    const parent = node.parent_id ? nodes.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node); else roots.push(node);
  });
  const sort = (items: SceneNode[]) => {
    items.sort((a,b) => a.sort_order-b.sort_order || a.display_label.localeCompare(b.display_label, "zh-CN"));
    items.forEach(item => sort(item.children));
  };
  sort(roots);
  return roots;
}

function OrderControls({ id }: { id: string }) {
  return <span className="scene-mini-actions">
    <form action={reorderScene}><input type="hidden" name="id" value={id}/><input type="hidden" name="direction" value="up"/><button className="icon-action" title="上移" aria-label="上移">↑</button></form>
    <form action={reorderScene}><input type="hidden" name="id" value={id}/><input type="hidden" name="direction" value="down"/><button className="icon-action" title="下移" aria-label="下移">↓</button></form>
  </span>;
}

function SceneBranch({ node, expanded, toggle, rows }: {
  node: SceneNode; expanded: Set<string>; toggle: (id: string) => void; rows: SceneRow[];
}) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const isOpen = expanded.has(node.id);
  const isLeaf = node.children.length === 0;
  return <li className="catalog-branch" id={`scene-${node.id}`}>
    <div className="catalog-row">
      <div className="catalog-name">
        {!isLeaf ? <button type="button" className="catalog-chevron" onClick={() => toggle(node.id)}>{isOpen ? "−" : "+"}</button> : <span className="catalog-chevron-placeholder"/>}
        <span className={isLeaf ? "catalog-leaf" : "catalog-parent"}>{node.display_label}</span>
        {isLeaf && <Link className="phrase-link" href={`/scenes/${node.id}`}>英语表达 <span>→</span></Link>}
      </div>
      <div className="catalog-actions">
        <OrderControls id={node.id}/>
        <button type="button" className="quiet-action" onClick={() => setAdding(!adding)}>＋ 子场景</button>
        <button type="button" className="quiet-action" onClick={() => setEditing(!editing)}>改名</button>
        <button type="button" className="quiet-action" onClick={() => setMoving(!moving)}>移动</button>
        <form action={archiveScene}><input type="hidden" name="id" value={node.id}/><button className="quiet-action danger-action">隐藏</button></form>
      </div>
    </div>
    {adding && <form action={createScene} className="catalog-inline-form">
      <input type="hidden" name="parent_id" value={node.id}/><input name="label" required maxLength={60} placeholder="新子场景名称"/>
      <button>保存</button><button type="button" className="light-button" onClick={() => setAdding(false)}>取消</button>
    </form>}
    {editing && <form action={renameScene} className="catalog-inline-form">
      <input type="hidden" name="id" value={node.id}/><input name="label" required maxLength={60} defaultValue={node.display_label}/>
      <button>保存名称</button><button type="button" className="light-button" onClick={() => setEditing(false)}>取消</button>
    </form>}
    {moving && <form action={moveScene} className="catalog-inline-form">
      <input type="hidden" name="id" value={node.id}/>
      <select name="target_parent_id" defaultValue={node.parent_id || ""}>
        <option value="">移动到顶层</option>
        {rows.filter(row => row.id !== node.id && row.domain === node.domain && !isDescendant(row.id,node.id,rows)).map(row => <option key={row.id} value={row.id}>{row.display_label}</option>)}
      </select>
      <button>确认移动</button><button type="button" className="light-button" onClick={() => setMoving(false)}>取消</button>
    </form>}
    {!isLeaf && isOpen && <ul className="catalog-children">
      {node.children.map(child => <SceneBranch key={child.id} node={child} expanded={expanded} toggle={toggle} rows={rows}/>)}
    </ul>}
  </li>;
}

function isDescendant(candidateId: string, ancestorId: string, rows: SceneRow[]) {
  const byId = new Map(rows.map(row => [row.id,row]));
  let current = byId.get(candidateId);
  const seen = new Set<string>();
  while (current?.parent_id && !seen.has(current.id)) {
    if (current.parent_id === ancestorId) return true;
    seen.add(current.id);
    current = byId.get(current.parent_id);
  }
  return false;
}

export default function SceneBrowser({ rows, profiles, profileId, profileName, profileOwnerId, routeItems, dailyRoute, day }: {
  rows: SceneRow[]; profiles: Profile[]; profileId: string; profileName: string;
  profileOwnerId: string | null; routeItems: RouteItem[]; dailyRoute: DailyRoute | null; day: string;
}) {
  const roots = useMemo(() => buildTree(rows), [rows]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [addingRoute, setAddingRoute] = useState(false);
  const [addingScene, setAddingScene] = useState(false);
  const [addingRoot, setAddingRoot] = useState(false);
  const [dailyDate, setDailyDate] = useState(day);
  const [addingDailyScene, setAddingDailyScene] = useState(false);
  useEffect(() => { if (day) setDailyDate(day); }, [day]);
  useEffect(() => {
    if (!dailyDate) {
      const now = new Date();
      setDailyDate(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`);
    }
  }, [dailyDate]);
  const treeIds = useMemo(() => {
    const ids: string[] = [];
    const visit = (items: SceneNode[]) => items.forEach(item => { ids.push(item.id); visit(item.children); });
    visit(roots); return ids;
  }, [roots]);
  const allExpanded = treeIds.length > 0 && treeIds.every(id => expanded.has(id));
  const toggle = (id: string) => setExpanded(old => { const next = new Set(old); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const setAll = () => setExpanded(allExpanded ? new Set() : new Set(treeIds));
  const nodeMap = new Map(rows.map(row => [row.id,row]));
  const pathFor = (id: string) => {
    const parts: string[] = [];
    let current = nodeMap.get(id);
    const seen = new Set<string>();
    while (current && !seen.has(current.id)) {
      seen.add(current.id); parts.unshift(current.display_label);
      current = current.parent_id ? nodeMap.get(current.parent_id) : undefined;
    }
    return parts.join(" / ");
  };
  const routeRows = routeItems.map(item => ({ item, scene: nodeMap.get(item.scene_node_id) })).filter(x => x.scene);
  const leafRows = rows.filter(row => !rows.some(other => other.parent_id === row.id));
  const jumpTo = (id: string) => {
    setExpanded(old => {
      const next = new Set(old);
      let current = nodeMap.get(id);
      const seen = new Set<string>();
      while (current?.parent_id && !seen.has(current.id)) {
        seen.add(current.id); next.add(current.parent_id);
        current = nodeMap.get(current.parent_id);
      }
      return next;
    });
    window.setTimeout(() => document.getElementById(`scene-${id}`)?.scrollIntoView({behavior:"smooth",block:"center"}), 120);
  };

  return <>
    <section className="route-section">
      <div className="route-section-heading">
        <div><div className="eyebrow">YOUR ROUTINES</div><h1>我的场景路线</h1><p>不同的日子使用不同路线，同一个场景和英语表达可以反复复用。</p></div>
        <button type="button" className="primary-soft" onClick={() => setAddingRoute(!addingRoute)}>＋ 新建路线</button>
      </div>
      <div className="route-cards">
        {profiles.map(profile => <Link key={profile.id} href={`/scenes?profile=${profile.id}`} className={profile.id === profileId ? "route-card selected" : "route-card"}>
          <span className="route-card-icon">{profile.name.includes("周末") ? "☕" : profile.name.includes("旅游") ? "✈" : profile.name.includes("出差") ? "▣" : "◷"}</span>
          <span className="route-card-name">{profile.name}</span>
          <span className="route-card-meta">{profile.id === profileId ? "当前路线" : "切换路线"}</span>
        </Link>)}
      </div>
      {addingRoute && <form action={createProfile} className="route-create-form">
        <div className="field-group"><label>新路线名称</label><input name="name" required maxLength={60} placeholder="例如：周末、公园日、旅游、出差"/></div>
        <div className="field-group"><label>从哪条路线复制？</label><select name="copy_from_profile_id" defaultValue={profileId}>
          <option value="">创建空白路线</option>{profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
        </select></div>
        <div className="route-create-actions"><button>创建路线</button><button type="button" className="light-button" onClick={() => setAddingRoute(false)}>取消</button></div>
      </form>}
    </section>

    <section className="route-planner">
      <div className="planner-heading">
        <div><div className="eyebrow">DAILY FLOW</div><h2>{profileName}</h2><p>{routeItems.length} 个路线节点 · 场景内容来自统一场景库</p></div>
        {profileOwnerId === null && <span className="read-only-note">共享示例路线 · 复制后可编辑</span>}
      </div>
      {routeRows.length ? <div className="beautiful-timeline">
        {routeRows.map(({item,scene},index) => <button type="button" key={item.id} className="timeline-stop" onClick={() => jumpTo(scene!.id)}>
          <span className="timeline-stop-time">{item.time_label || "设置时间"}</span>
          <span className="timeline-stop-line"><i>{String(index+1).padStart(2,"0")}</i></span>
          <span className="timeline-stop-title">{scene!.display_label}</span>
          <span className="timeline-stop-path">{pathFor(scene!.id)}</span>
        </button>)}
      </div> : <div className="route-empty">这条路线还没有安排场景。可以从下面的场景库添加，或复制另一条路线。</div>}
      {profileOwnerId !== null && <div className="route-editor">
        <div className="route-editor-heading"><div><strong>路线场景安排</strong><span>可调整时间和顺序，不会改变场景库内容</span></div><button type="button" className="primary-soft" onClick={() => setAddingScene(!addingScene)}>＋ 添加场景</button></div>
        {addingScene && <form action={addRouteItem} className="route-add-form">
          <input type="hidden" name="profile_id" value={profileId}/>
          <select name="scene_node_id" required defaultValue=""><option value="" disabled>选择场景库中的具体场景</option>
            {leafRows.map(row => <option key={row.id} value={row.id}>{pathFor(row.id)}</option>)}
          </select>
          <input name="time_label" placeholder="时间，如 07:30"/>
          <button>加入路线</button>
        </form>}
        {routeRows.map(({item,scene},index) => <div className="route-edit-row" key={item.id}>
          <div className="route-edit-main"><span className="route-order">{index+1}</span><div><strong>{scene!.display_label}</strong><small>{pathFor(scene!.id)}</small></div></div>
          <form action={updateRouteTime} className="route-time-form"><input type="hidden" name="id" value={item.id}/><input type="hidden" name="profile_id" value={profileId}/><input name="time_label" aria-label="路线时间" defaultValue={item.time_label || ""} placeholder="时间"/><button className="save-time-button">保存</button></form>
          <div className="route-item-actions">
            <form action={reorderRouteItem}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="profile_id" value={profileId}/><input type="hidden" name="direction" value="up"/><button className="icon-action" aria-label="上移">↑</button></form>
            <form action={reorderRouteItem}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="profile_id" value={profileId}/><input type="hidden" name="direction" value="down"/><button className="icon-action" aria-label="下移">↓</button></form>
            <form action={removeRouteItem}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="profile_id" value={profileId}/><button className="icon-action remove" aria-label="从路线移除">×</button></form>
          </div>
        </div>)}
      </div>}
    </section>

    <section className="daily-plan-section">
      <div className="daily-plan-heading">
        <div><div className="eyebrow">YOUR DAY</div><h2>每日路线</h2><p>从一条路线模板生成某一天的独立安排；当天的调整不会影响模板。</p></div>
        <form action={createDailyRoute} className="daily-create-form">
          <input type="hidden" name="profile_id" value={profileId}/>
          <input type="date" name="activity_date" value={dailyDate} onChange={event => setDailyDate(event.target.value)} required/>
          <button>按「{profileName}」生成当天路线</button>
        </form>
      </div>
      {dailyRoute ? <>
        <div className="daily-route-banner">
          <div><strong>{dailyRoute.activity_date}</strong><span>{dailyRoute.name} · 当天独立副本</span></div>
          <span className="daily-snapshot-pill">不会改动模板</span>
        </div>
        {dailyRoute.items.length ? <div className="daily-route-timeline">
          {dailyRoute.items.map((item,index) => {
            const scene = item.scene_node_id ? nodeMap.get(item.scene_node_id) : undefined;
            return <button type="button" className="daily-route-stop" key={item.id} onClick={() => item.scene_node_id && jumpTo(item.scene_node_id)} disabled={!item.scene_node_id}>
              <div className="daily-route-stop-time">{item.time_label || "未设时间"}</div>
              <div className="daily-route-stop-marker">{String(index+1).padStart(2,"0")}</div>
              <div className="daily-route-stop-name">{scene?.display_label || item.scene_label_snapshot}</div>
            </button>;
          })}
        </div> : <div className="route-empty">当天还没有安排场景，可以从场景库添加。</div>}
        <div className="daily-route-editor">
          <div className="route-editor-heading"><div><strong>当天安排</strong><span>可单独增删、调整顺序和时间</span></div><button type="button" className="primary-soft" onClick={() => setAddingDailyScene(!addingDailyScene)}>＋ 添加当天场景</button></div>
          {addingDailyScene && <form action={addDailyRouteItem} className="route-add-form">
            <input type="hidden" name="daily_route_id" value={dailyRoute.id}/>
            <select name="scene_node_id" required defaultValue=""><option value="" disabled>选择场景库中的具体场景</option>
              {leafRows.map(row => <option key={row.id} value={row.id}>{pathFor(row.id)}</option>)}
            </select>
            <input name="time_label" placeholder="时间，如 15:30"/>
            <button>加入当天</button>
          </form>}
          {dailyRoute.items.map((item,index) => <div className="route-edit-row" key={item.id}>
            <div className="route-edit-main"><span className="route-order">{index+1}</span><div><strong>{item.scene_node_id ? nodeMap.get(item.scene_node_id)?.display_label || item.scene_label_snapshot : item.scene_label_snapshot}</strong><small>当天路线独立记录</small></div></div>
            <form action={updateDailyRouteTime} className="route-time-form"><input type="hidden" name="id" value={item.id}/><input type="hidden" name="daily_route_id" value={dailyRoute.id}/><input name="time_label" aria-label="当天场景时间" defaultValue={item.time_label || ""} placeholder="时间"/><button className="save-time-button">保存</button></form>
            <div className="route-item-actions">
              <form action={reorderDailyRouteItem}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="daily_route_id" value={dailyRoute.id}/><input type="hidden" name="direction" value="up"/><button className="icon-action" aria-label="上移">↑</button></form>
              <form action={reorderDailyRouteItem}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="daily_route_id" value={dailyRoute.id}/><input type="hidden" name="direction" value="down"/><button className="icon-action" aria-label="下移">↓</button></form>
              <form action={removeDailyRouteItem}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="daily_route_id" value={dailyRoute.id}/><button className="icon-action remove" aria-label="从当天移除">×</button></form>
            </div>
          </div>)}
        </div>
      </> : <div className="daily-empty">选择日期后，可以把当前「{profileName}」路线复制为当天安排。之后调整当天路线，不会影响工作日、周末等模板。</div>}
    </section>

    <section className="catalog-section" id="scene-catalog">
      <div className="catalog-heading">
        <div><div className="eyebrow">REUSABLE SCENE LIBRARY</div><h2>场景库</h2><p>这里维护可重复使用的生活场景；英语表达保存在具体场景下面。</p></div>
        <button type="button" className="light-button" onClick={setAll}>{allExpanded ? "全部收起" : "展开全部"}</button>
      </div>
      <div className="catalog-tools">
        <button type="button" className="primary-soft" onClick={() => setAddingRoot(!addingRoot)}>＋ 新增一级分类</button>
        <span>{rows.length} 个场景节点</span>
      </div>
      {addingRoot && <form action={createScene} className="catalog-inline-form root-create-form">
        <select name="domain"><option value="家庭">家庭生活</option><option value="户外">户外生活</option><option value="其他">其他</option></select>
        <input name="label" required maxLength={60} placeholder="例如：睡前、外出、用餐"/>
        <button>创建分类</button><button type="button" className="light-button" onClick={() => setAddingRoot(false)}>取消</button>
      </form>}
      <div className="catalog-tree">
        {roots.map(root => <section className="catalog-root" key={root.id} id={`scene-${root.id}`}>
          <div className="catalog-root-heading">
            <button type="button" className="catalog-root-toggle" onClick={() => toggle(root.id)}><span>{expanded.has(root.id) ? "⌄" : "›"}</span><strong>{root.display_label}</strong><small>{root.domain === "户外" ? "户外生活" : root.domain === "家庭" ? "家庭生活" : root.domain}</small></button>
            <div className="catalog-actions">
              <OrderControls id={root.id}/>
              <button className="quiet-action" onClick={() => jumpTo(root.id)} type="button">定位</button>
              <form action={renameScene} className="root-rename-form"><input type="hidden" name="id" value={root.id}/><input name="label" aria-label="修改分类名称" placeholder="新名称" required maxLength={60}/><button className="quiet-action">改名</button></form>
              <form action={archiveScene}><input type="hidden" name="id" value={root.id}/><button className="quiet-action danger-action">隐藏</button></form>
            </div>
          </div>
          {expanded.has(root.id) && <ul className="catalog-children root-children">
            {root.children.map(child => <SceneBranch key={child.id} node={child} expanded={expanded} toggle={toggle} rows={rows}/>)}
          </ul>}
        </section>)}
      </div>
      <p className="catalog-footnote">从路线中移除场景，不会删除场景库内容；隐藏场景也只影响当前用户的场景库视图，不会删除已保存的英语表达。</p>
    </section>
  </>;
}
