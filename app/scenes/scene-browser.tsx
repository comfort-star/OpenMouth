"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { createProfile, createScene, renameScene, archiveScene, reorderScene, moveScene } from "./actions";

type SceneRow = {
  id: string; label: string; display_label?: string; domain: string;
  parent_id: string | null; sort_order: number; owner_id?: string | null; profile_id: string;
};
type SceneNode = SceneRow & { children: SceneNode[] };
type Profile = { id: string; name: string; sort_order: number; owner_id: string | null };

function buildTree(rows: SceneRow[]) {
  const nodes = new Map<string, SceneNode>();
  rows.forEach(row => nodes.set(row.id, { ...row, children: [] }));
  const roots: SceneNode[] = [];
  nodes.forEach(node => {
    const parent = node.parent_id ? nodes.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node); else roots.push(node);
  });
  const sort = (items: SceneNode[]) => {
    items.sort((a,b) => a.sort_order-b.sort_order || (a.display_label || a.label).localeCompare(b.display_label || b.label, "zh-CN"));
    items.forEach(item => sort(item.children));
  };
  sort(roots);
  return roots;
}

function OrderControls({ id, profileId }: { id: string; profileId: string }) {
  return <span className="row">
    <form action={reorderScene}><input type="hidden" name="id" value={id}/><input type="hidden" name="profile_id" value={profileId}/><input type="hidden" name="direction" value="up"/><button className="text-button" title="上移" aria-label="上移">↑</button></form>
    <form action={reorderScene}><input type="hidden" name="id" value={id}/><input type="hidden" name="profile_id" value={profileId}/><input type="hidden" name="direction" value="down"/><button className="text-button" title="下移" aria-label="下移">↓</button></form>
  </span>;
}

function SceneBranch({ node, expanded, toggle, selected, onSelect, rows, profileId }: {
  node: SceneNode; expanded: Set<string>; toggle: (id: string) => void;
  selected: Set<string>; onSelect: (id: string) => void; rows: SceneRow[]; profileId: string;
}) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const isOpen = expanded.has(node.id);
  const isLeaf = node.children.length === 0;
  const label = node.display_label || node.label;
  return (
    <li className="scene-branch" id={`scene-${node.id}`}>
      <div className="scene-branch-row">
        <div className="row scene-node-title">
          {!isLeaf ? <button type="button" className="tree-toggle" onClick={() => toggle(node.id)} aria-expanded={isOpen}>{isOpen ? "−" : "+"}</button> : <span className="tree-spacer"/>}
          <span className={isLeaf ? "scene-leaf" : "scene-branch-label"}>{label}</span>
          {node.domain === "户外" && isLeaf && <label className="today-pick"><input type="checkbox" checked={selected.has(node.id)} onChange={() => onSelect(node.id)}/> 加入今天</label>}
          {isLeaf && <Link className="scene-use-link" href={`/capture?scene=${node.id}`}>用这个场景记录 →</Link>}
        </div>
        <div className="row scene-actions">
          <OrderControls id={node.id} profileId={profileId}/>
          <button type="button" className="text-button" onClick={() => setAdding(!adding)}>＋ 子场景</button>
          <button type="button" className="text-button" onClick={() => setEditing(!editing)}>改名</button>
          <button type="button" className="text-button" onClick={() => setMoving(!moving)}>移动</button>
          <form action={archiveScene}><input type="hidden" name="id" value={node.id}/><input type="hidden" name="profile_id" value={profileId}/><button className="text-button danger-text" type="submit">移除</button></form>
        </div>
      </div>
      {adding && <form action={createScene} className="inline-scene-form">
        <input type="hidden" name="parent_id" value={node.id}/><input type="hidden" name="profile_id" value={profileId}/>
        <input name="label" required maxLength={60} placeholder="输入子场景名称"/>
        <button type="submit">保存</button><button type="button" className="secondary" onClick={() => setAdding(false)}>取消</button>
      </form>}
      {editing && <form action={renameScene} className="inline-scene-form">
        <input type="hidden" name="id" value={node.id}/><input type="hidden" name="profile_id" value={profileId}/>
        <input name="label" required maxLength={60} defaultValue={label}/>
        <button type="submit">保存名称</button><button type="button" className="secondary" onClick={() => setEditing(false)}>取消</button>
      </form>}
      {moving && <form action={moveScene} className="inline-scene-form">
        <input type="hidden" name="id" value={node.id}/><input type="hidden" name="profile_id" value={profileId}/>
        <select name="target_parent_id" defaultValue={node.parent_id || ""}>
          <option value="">移动到顶层目录</option>
          {rows.filter(row => row.id !== node.id && row.domain === node.domain).map(row => <option key={row.id} value={row.id}>{row.display_label || row.label}</option>)}
        </select>
        <button type="submit">确认移动</button><button type="button" className="secondary" onClick={() => setMoving(false)}>取消</button>
      </form>}
      {!isLeaf && isOpen && <ul className="scene-children">
        {node.children.map(child => <SceneBranch key={child.id} node={child} expanded={expanded} toggle={toggle} selected={selected} onSelect={onSelect} rows={rows} profileId={profileId}/>)}
      </ul>}
    </li>
  );
}

export default function SceneBrowser({ rows, profiles, profileId, profileName }: {
  rows: SceneRow[]; profiles: Profile[]; profileId: string; profileName: string;
}) {
  const roots = useMemo(() => buildTree(rows), [rows]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [addingProfile, setAddingProfile] = useState(false);
  const timeline = useMemo(() => roots.flatMap(root => root.children), [roots]);
  const allNodeIds = useMemo(() => {
    const ids: string[] = [];
    const visit = (nodes: SceneNode[]) => nodes.forEach(n => { ids.push(n.id); visit(n.children); });
    visit(roots); return ids;
  }, [roots]);
  const allExpanded = allNodeIds.length > 0 && allNodeIds.every(id => expanded.has(id));
  const toggle = (id: string) => setExpanded(old => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const setAll = (open: boolean) => setExpanded(open ? new Set(allNodeIds) : new Set());
  const onSelect = (id: string) => setSelected(old => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const selectedNodes = rows.filter(row => selected.has(row.id));
  const jumpTo = (id: string) => {
    setExpanded(old => {
      const next = new Set(old);
      const addAncestors = (nodeId: string) => {
        const node = rows.find(row => row.id === nodeId);
        if (node?.parent_id) { next.add(node.parent_id); addAncestors(node.parent_id); }
      };
      addAncestors(id); return next;
    });
    window.setTimeout(() => document.getElementById(`scene-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
  };

  return <>
    <section className="panel scene-library-panel">
      <div className="split scene-heading">
        <div><h2>场景类型：{profileName}</h2><p className="muted small">每种场景都有独立时间轴和目录。点击时间轴节点，定位到下方对应目录。</p></div>
        <button type="button" className="secondary" onClick={() => setAll(!allExpanded)}>{allExpanded ? "全部收起" : "全部展开"}</button>
      </div>
      <div className="row" style={{flexWrap:"wrap",gap:8,marginBottom:16}}>
        {profiles.map(profile => <Link key={profile.id} className={profile.id === profileId ? "button" : "secondary"} href={`/scenes?profile=${profile.id}`}>{profile.name}</Link>)}
        <button type="button" className="text-button" onClick={() => setAddingProfile(!addingProfile)}>＋ 新增场景类型</button>
      </div>
      {addingProfile && <form action={createProfile} className="inline-scene-form">
        <input name="name" required maxLength={60} placeholder="例如：日常上班、周末、旅游、出差"/>
        <button type="submit">创建场景</button><button type="button" className="secondary" onClick={() => setAddingProfile(false)}>取消</button>
      </form>}
      <div className="timeline-axis" aria-label={`${profileName}时间轴`}>
        {timeline.map((section,index) => <button type="button" className="timeline-axis-item" key={section.id} onClick={() => jumpTo(section.id)}>
          <span className="timeline-axis-dot">{index+1}</span><span>{section.display_label || section.label}</span>
        </button>)}
      </div>
      <div className="tree-view">
        {roots.map((root,index) => <section className="tree-root" key={root.id} id={`scene-${root.id}`}>
          <div className="split">
            <button type="button" className="section-toggle" onClick={() => toggle(root.id)} aria-expanded={expanded.has(root.id)}>
              <span>{expanded.has(root.id) ? "⌄" : "›"}</span><strong>{root.display_label || root.label}</strong><span className="muted small">{root.domain === "户外" ? "户外生活" : "家庭生活"}</span>
            </button>
            <div className="row">
              <OrderControls id={root.id} profileId={profileId}/>
              <button type="button" className="text-button" onClick={() => toggle(`add:${root.id}`)}>＋ 新增目录</button>
              <form action={archiveScene}><input type="hidden" name="id" value={root.id}/><input type="hidden" name="profile_id" value={profileId}/><button className="text-button danger-text" type="submit">移除目录</button></form>
              <form action={renameScene} className="rename-root-form">
                <input type="hidden" name="id" value={root.id}/><input type="hidden" name="profile_id" value={profileId}/>
                <input name="label" aria-label="修改一级目录名称" placeholder="输入新名称" required maxLength={60}/>
                <button className="text-button" type="submit">改名</button>
              </form>
            </div>
          </div>
          {expanded.has(`add:${root.id}`) && <form action={createScene} className="inline-scene-form">
            <input type="hidden" name="parent_id" value={root.id}/><input type="hidden" name="profile_id" value={profileId}/>
            <input name="label" required maxLength={60} placeholder="输入目录名称"/><button type="submit">保存目录</button>
          </form>}
          {expanded.has(root.id) && <ul className="scene-tree-list">
            {root.children.map(child => <SceneBranch key={child.id} node={child} expanded={expanded} toggle={toggle} selected={selected} onSelect={onSelect} rows={rows} profileId={profileId}/>)}
          </ul>}
        </section>)}
      </div>
      {!rows.length && <p className="muted small">这个场景类型还没有目录。可以先新增一级目录，再添加时间轴关键节点和具体活动。</p>}
      <form action={createScene} className="inline-scene-form">
        <input type="hidden" name="profile_id" value={profileId}/>
        <select name="parent_id" defaultValue={roots[0]?.id || ""} required>
          {roots.map(root => <option key={root.id} value={root.id}>添加到：{root.display_label || root.label}</option>)}
        </select>
        <input name="label" required maxLength={60} placeholder="新增时间轴关键节点，例如：通勤、午餐、返程"/>
        <button type="submit">新增时间轴节点</button>
      </form>
    </section>
    {profileName === "日常生活" && <section className="panel">
      <div className="split"><div><h3>今天的户外安排</h3><p className="muted small">勾选今天实际会去的地方或活动；这里不改变场景库模板。</p></div><span className="small muted">{selectedNodes.length} 项已选择</span></div>
      {selectedNodes.length ? <div className="today-selection">{selectedNodes.map(node => <span className="today-chip" key={node.id}>{node.display_label || node.label}<button type="button" onClick={() => onSelect(node.id)} aria-label={`移除${node.label}`}>×</button></span>)}</div> : <p className="muted small">尚未选择。展开户外目录并勾选活动。</p>}
    </section>}
    <p className="muted small scene-footnote">时间轴顺序与树状目录顺序共用同一套节点。上移、下移可调整顺序；“移动”可更换上级目录。预设节点的改名和位置调整只对当前用户生效。</p>
  </>;
}
