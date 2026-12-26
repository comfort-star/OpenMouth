"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { createScene, renameScene, archiveScene } from "./actions";

type SceneRow = {
  id: string; label: string; display_label?: string; domain: string;
  parent_id: string | null; sort_order: number; owner_id?: string | null;
};
type SceneNode = SceneRow & { children: SceneNode[] };

function buildTree(rows: SceneRow[]) {
  const nodes = new Map<string, SceneNode>();
  rows.forEach((row) => nodes.set(row.id, { ...row, children: [] }));
  const roots: SceneNode[] = [];
  nodes.forEach((node) => {
    const parent = node.parent_id ? nodes.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node); else roots.push(node);
  });
  const sort = (items: SceneNode[]) => {
    items.sort((a, b) => a.sort_order - b.sort_order || (a.display_label || a.label).localeCompare(b.display_label || b.label, "zh-CN"));
    items.forEach((item) => sort(item.children));
  };
  sort(roots);
  return roots;
}

function SceneBranch({ node, expanded, toggle, selected, onSelect }: {
  node: SceneNode; expanded: Set<string>; toggle: (id: string) => void;
  selected: Set<string>; onSelect: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const isOpen = expanded.has(node.id);
  const isLeaf = node.children.length === 0;
  const label = node.display_label || node.label;
  return (
    <li className="scene-branch" id={`scene-${node.id}`}>
      <div className="scene-branch-row">
        <div className="row scene-node-title">
          {!isLeaf && <button type="button" className="tree-toggle" onClick={() => toggle(node.id)} aria-expanded={isOpen}>{isOpen ? "−" : "+"}</button>}
          {isLeaf && <span className="tree-spacer" />}
          <span className={isLeaf ? "scene-leaf" : "scene-branch-label"}>{label}</span>
          {node.domain === "户外" && isLeaf && <label className="today-pick"><input type="checkbox" checked={selected.has(node.id)} onChange={() => onSelect(node.id)}/> 加入今天</label>}
          {isLeaf && <Link className="scene-use-link" href={`/capture?scene=${node.id}`}>用这个场景记录 →</Link>}
        </div>
        <div className="row scene-actions">
          <button type="button" className="text-button" onClick={() => setAdding(!adding)}>＋ 子场景</button>
          <button type="button" className="text-button" onClick={() => setEditing(!editing)}>改名</button>
          {node.owner_id && isLeaf && <form action={archiveScene}><input type="hidden" name="id" value={node.id}/><button className="text-button danger-text" type="submit">归档</button></form>}
        </div>
      </div>
      {adding && <form action={createScene} className="inline-scene-form">
        <input type="hidden" name="parent_id" value={node.id}/>
        <input name="label" required maxLength={60} placeholder="输入子场景名称"/>
        <button type="submit">保存</button><button type="button" className="secondary" onClick={() => setAdding(false)}>取消</button>
      </form>}
      {editing && <form action={renameScene} className="inline-scene-form">
        <input type="hidden" name="id" value={node.id}/>
        <input name="label" required maxLength={60} defaultValue={label}/>
        <button type="submit">保存名称</button><button type="button" className="secondary" onClick={() => setEditing(false)}>取消</button>
      </form>}
      {!isLeaf && isOpen && <ul className="scene-children">
        {node.children.map((child) => <SceneBranch key={child.id} node={child} expanded={expanded} toggle={toggle} selected={selected} onSelect={onSelect}/>)}
      </ul>}
    </li>
  );
}

export default function SceneBrowser({ rows }: { rows: SceneRow[] }) {
  const roots = useMemo(() => buildTree(rows).filter((root) => root.label !== "其他"), [rows]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const timeline = useMemo(() => roots.flatMap((root) => root.children), [roots]);
  const allNodeIds = useMemo(() => {
    const ids: string[] = [];
    const visit = (nodes: SceneNode[]) => nodes.forEach((n) => { ids.push(n.id); visit(n.children); });
    visit(roots); return ids;
  }, [roots]);
  const allExpanded = allNodeIds.length > 0 && allNodeIds.every((id) => expanded.has(id));
  const toggle = (id: string) => setExpanded((old) => {
    const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next;
  });
  const setAll = (open: boolean) => {
    if (!open) { setExpanded(new Set()); return; }
    setExpanded(new Set(allNodeIds));
  };
  const onSelect = (id: string) => setSelected((old) => {
    const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next;
  });
  const selectedNodes = rows.filter((row) => selected.has(row.id));
  const jumpTo = (id: string) => {
    setExpanded((old) => {
      const next = new Set(old);
      const addAncestors = (nodeId: string) => {
        const node = rows.find((row) => row.id === nodeId);
        if (node?.parent_id) { next.add(node.parent_id); addAncestors(node.parent_id); }
      };
      addAncestors(id); return next;
    });
    window.setTimeout(() => document.getElementById(`scene-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  };

  return (
    <>
      <section className="panel scene-library-panel">
        <div className="split scene-heading">
          <div><h2>一天的生活场景</h2><p className="muted small">横向时间轴定位时段，下方目录按层级展开。默认全部收起，完整目录始终可见。</p></div>
          <button type="button" className="secondary" onClick={() => setAll(!allExpanded)}>{allExpanded ? "全部收起" : "全部展开"}</button>
        </div>
        <div className="timeline-axis" aria-label="一天的时间轴">
          {timeline.map((section, index) => (
            <button type="button" className="timeline-axis-item" key={section.id} onClick={() => jumpTo(section.id)}>
              <span className="timeline-axis-dot">{index + 1}</span><span>{section.display_label || section.label}</span>
            </button>
          ))}
        </div>
        <div className="tree-view">
          {roots.map((root) => (
            <section className="tree-root" key={root.id} id={`scene-${root.id}`}>
              <div className="split">
                <button type="button" className="section-toggle" onClick={() => toggle(root.id)} aria-expanded={expanded.has(root.id)}>
                  <span>{expanded.has(root.id) ? "⌄" : "›"}</span><strong>{root.display_label || root.label}</strong>
                  <span className="muted small">{root.domain === "户外" ? "户外生活" : "家庭生活"}</span>
                </button>
                <div className="row">
                  <button type="button" className="text-button" onClick={() => toggle(`add:${root.id}`)}>＋ 新增目录</button>
                  <form action={renameScene} className="rename-root-form">
                    <input type="hidden" name="id" value={root.id}/>
                    <input name="label" aria-label="修改一级目录名称" placeholder="输入新名称" required maxLength={60}/>
                    <button className="text-button" type="submit">改名</button>
                  </form>
                </div>
              </div>
              {expanded.has(`add:${root.id}`) && <form action={createScene} className="inline-scene-form">
                <input type="hidden" name="parent_id" value={root.id}/>
                <input name="label" required maxLength={60} placeholder="例如：公园、超市、早晨出门前"/>
                <button type="submit">保存目录</button>
              </form>}
              {expanded.has(root.id) && <ul className="scene-tree-list">
                {root.children.map((child) => <SceneBranch key={child.id} node={child} expanded={expanded} toggle={toggle} selected={selected} onSelect={onSelect}/>)}
              </ul>}
            </section>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="split"><div><h3>今天的户外安排</h3><p className="muted small">在户外场景前勾选“加入今天”，按当天实际安排组合；场景库中的常用模板不会被删除。</p></div><span className="small muted">{selectedNodes.length} 项已选择</span></div>
        {selectedNodes.length ? <div className="today-selection">{selectedNodes.map((node) => <span className="today-chip" key={node.id}>{node.display_label || node.label}<button type="button" onClick={() => onSelect(node.id)} aria-label={`移除${node.label}`}>×</button></span>)}</div> : <p className="muted small">尚未选择。展开“户外生活”目录，勾选今天要去的地方或活动。</p>}
        <p className="muted small">此处选择目前保存在当前页面状态中；刷新页面后会重置，下一步可接入按日期保存。</p>
      </section>
      <section className="panel">
        <h3>新增一级场景目录</h3>
        <form action={createScene} className="inline-scene-form">
          <select name="domain" defaultValue="家庭"><option value="家庭">家庭生活</option><option value="户外">户外生活</option></select>
          <input name="label" required maxLength={60} placeholder="例如：早餐时间、外出活动"/>
          <button type="submit">新增目录</button>
        </form>
      </section>
      <p className="muted small scene-footnote">目录名称修改仅对当前用户生效，不会改动所有用户共用的预设目录。归档不会删除历史记录。</p>
    </>
  );
}
