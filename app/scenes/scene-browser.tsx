"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { createScene, renameScene, archiveScene } from "./actions";

type SceneRow = {
  id: string;
  label: string;
  domain: string;
  parent_id: string | null;
  sort_order: number;
  owner_id?: string | null;
};
type SceneNode = SceneRow & { children: SceneNode[] };

const timelineOrder = ["早晨醒来", "早晨出门前", "早餐时间", "外出途中", "户外玩耍", "午餐时间", "午睡前后", "下午居家", "晚间洗漱", "睡前"];

function buildTree(rows: SceneRow[]) {
  const nodes = new Map<string, SceneNode>();
  rows.forEach((row) => nodes.set(row.id, { ...row, children: [] }));
  const roots: SceneNode[] = [];
  nodes.forEach((node) => {
    const parent = node.parent_id ? nodes.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  const sort = (items: SceneNode[]) => {
    items.sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label, "zh-CN"));
    items.forEach((item) => sort(item.children));
  };
  sort(roots);
  return roots;
}

function SceneBranch({ node, expanded, toggle, depth = 0 }: {
  node: SceneNode; expanded: Set<string>; toggle: (id: string) => void; depth?: number;
}) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const isOpen = expanded.has(node.id);
  const isLeaf = node.children.length === 0;
  const canEdit = Boolean(node.owner_id);
  return (
    <li className="scene-branch">
      <div className="scene-branch-row">
        <div className="row scene-node-title">
          {!isLeaf && <button type="button" className="tree-toggle" onClick={() => toggle(node.id)} aria-expanded={isOpen}>{isOpen ? "−" : "+"}</button>}
          {isLeaf && <span className="tree-spacer" />}
          <span className={isLeaf ? "scene-leaf" : "scene-branch-label"}>{node.label}</span>
          {isLeaf && <Link className="scene-use-link" href={`/capture?scene=${node.id}`}>用这个场景记录 →</Link>}
        </div>
        <div className="row scene-actions">
          <button type="button" className="text-button" onClick={() => setAdding(!adding)}>＋ 子场景</button>
          {canEdit && <button type="button" className="text-button" onClick={() => setEditing(!editing)}>编辑</button>}
          {canEdit && isLeaf && <form action={archiveScene}><input type="hidden" name="id" value={node.id}/><button className="text-button danger-text" type="submit">归档</button></form>}
        </div>
      </div>
      {adding && <form action={createScene} className="inline-scene-form">
        <input type="hidden" name="parent_id" value={node.id}/>
        <input name="label" required maxLength={60} placeholder="输入子场景名称"/>
        <button type="submit">保存</button><button type="button" className="secondary" onClick={() => setAdding(false)}>取消</button>
      </form>}
      {editing && <form action={renameScene} className="inline-scene-form">
        <input type="hidden" name="id" value={node.id}/>
        <input name="label" required maxLength={60} defaultValue={node.label}/>
        <button type="submit">保存修改</button><button type="button" className="secondary" onClick={() => setEditing(false)}>取消</button>
      </form>}
      {!isLeaf && isOpen && <ul className="scene-children">
        {node.children.map((child) => <SceneBranch key={child.id} node={child} expanded={expanded} toggle={toggle} depth={depth + 1}/>)}
      </ul>}
    </li>
  );
}

export default function SceneBrowser({ rows }: { rows: SceneRow[] }) {
  const [view, setView] = useState<"timeline" | "tree">("timeline");
  const roots = useMemo(() => buildTree(rows).filter((root) => root.label !== "其他"), [rows]);
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    const visit = (nodes: SceneNode[]) => nodes.forEach((n) => { ids.add(n.id); visit(n.children); });
    visit(roots);
    return ids;
  });
  const timeline = useMemo(() => roots.flatMap((root) => root.children).sort((a, b) => {
    const ai = timelineOrder.indexOf(a.label);
    const bi = timelineOrder.indexOf(b.label);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || a.sort_order - b.sort_order;
  }), [roots]);
  const allNodeIds = useMemo(() => {\n    const ids: string[] = [];\n    const visit = (nodes: SceneNode[]) => nodes.forEach((n) => { ids.push(n.id); visit(n.children); });\n    visit(roots);\n    return ids;\n  }, [roots]);\n  const allExpanded = allNodeIds.length > 0 && allNodeIds.every((id) => expanded.has(id));
  const toggle = (id: string) => setExpanded((old) => {
    const next = new Set(old);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const setAll = (open: boolean) => {
    if (!open) { setExpanded(new Set()); return; }
    const ids = new Set<string>();
    const visit = (nodes: SceneNode[]) => nodes.forEach((n) => { ids.add(n.id); visit(n.children); });
    visit(roots);
    setExpanded(ids);
  };

  return (
    <>
      <section className="panel">
        <div className="split scene-heading">
          <div><h2>按一天的节奏浏览</h2><p className="muted small">顺着真实生活节奏提前预想场景，也可以随时切换完整目录。</p></div>
          <div className="scene-switch" role="group" aria-label="场景浏览方式">
            <button type="button" className={view === "timeline" ? "" : "secondary"} onClick={() => setView("timeline")}>时间轴</button>
            <button type="button" className={view === "tree" ? "" : "secondary"} onClick={() => setView("tree")}>完整树状</button>
          </div>
        </div>
        <div className="scene-toolbar">
          <button type="button" className="secondary" onClick={() => setAll(!allExpanded)}>{allExpanded ? "全部收起" : "全部展开"}</button>
          <span className="muted small">每个时段、每层目录也可以单独展开或收起。</span>
        </div>
        {view === "timeline" ? (
          <div className="timeline-list">
            {timeline.map((section, index) => {
              const open = expanded.has(section.id);
              return <section className="timeline-section" key={section.id}>
                <div className="timeline-marker"><span>{index + 1}</span></div>
                <div className="timeline-content">
                  <div className="split">
                    <button type="button" className="section-toggle" onClick={() => toggle(section.id)} aria-expanded={open}>
                      <span>{open ? "⌄" : "›"}</span><strong>{section.label}</strong>
                    </button>
                    <span className="muted small">{section.domain === "户外" ? "外出与户外活动" : "家庭日常"}</span>
                  </div>
                  {open && <>
                    {section.children.length ? <ul className="scene-tree-list">
                      {section.children.map((child) => <SceneBranch key={child.id} node={child} expanded={expanded} toggle={toggle}/>)}
                    </ul> : <p className="muted small">这个时段还没有细分场景，可以新增子场景。</p>}
                    <button type="button" className="text-button add-under" onClick={() => toggle(`add:${section.id}`)}>＋ 新增具体场景</button>
                    {expanded.has(`add:${section.id}`) && <form action={createScene} className="inline-scene-form">
                      <input type="hidden" name="parent_id" value={section.id}/>
                      <input name="label" required maxLength={60} placeholder="例如：穿鞋、洗手、整理玩具"/>
                      <button type="submit">保存场景</button>
                    </form>}
                  </>}
                </div>
              </section>;
            })}
          </div>
        ) : (
          <div className="tree-view">
            <p className="muted small">按「生活范围 → 日常时段 → 地点 → 具体活动」组织。你可以在任意节点下继续添加子场景。</p>
            {roots.map((root) => <div className="tree-root" key={root.id}>
              <div className="split">
                <button type="button" className="section-toggle" onClick={() => toggle(root.id)} aria-expanded={expanded.has(root.id)}>
                  <span>{expanded.has(root.id) ? "⌄" : "›"}</span><strong>{root.label}</strong>
                </button>
                {root.owner_id && <button type="button" className="text-button" onClick={() => toggle(`add:${root.id}`)}>＋ 新增二级目录</button>}
              </div>
              {expanded.has(root.id) && <>
                {expanded.has(`add:${root.id}`) && <form action={createScene} className="inline-scene-form">
                  <input type="hidden" name="parent_id" value={root.id}/>
                  <input name="label" required maxLength={60} placeholder="例如：午餐时间、整理玩具"/>
                  <button type="submit">保存</button>
                </form>}
                <ul className="scene-tree-list">{root.children.map((child) => <SceneBranch key={child.id} node={child} expanded={expanded} toggle={toggle}/>)}</ul>
              </>}
            </div>)}
          </div>
        )}
      </section>
      <section className="panel">
        <h3>新增日常时段 / 一级目录</h3>
        <p className="muted small">选择归属范围，新增的目录会同时出现在时间轴和完整树状视图中。</p>
        <form action={createScene} className="inline-scene-form">
          <select name="domain" defaultValue="家庭"><option value="家庭">家庭日常</option><option value="户外">户外日常</option></select>
          <input name="label" required maxLength={60} placeholder="例如：整理房间、晚餐时间"/>
          <button type="submit">新增目录</button>
        </form>
      </section>
      <p className="muted small scene-footnote">两种视图共用同一套场景数据。归档只会从目录中隐藏场景，不会删除已经关联的历史卡片。</p>
    </>
  );
}
