"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type SceneRow = {
  id: string;
  label: string;
  domain: string;
  parent_id: string | null;
  sort_order: number;
};

type SceneNode = SceneRow & { children: SceneNode[] };

const timelineOrder = [
  "早晨出门前",
  "早餐时间",
  "外出途中",
  "户外玩耍",
  "白天居家",
  "午睡前后",
  "晚间洗漱",
  "睡前",
];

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

function SceneBranch({ node, path }: { node: SceneNode; path: string[] }) {
  const nextPath = [...path, node.label];
  const isLeaf = node.children.length === 0;
  return (
    <li className="scene-branch">
      <div className="scene-branch-row">
        <span className={isLeaf ? "scene-leaf" : "scene-branch-label"}>{node.label}</span>
        {isLeaf && (
          <Link className="scene-use-link" href={`/capture?scene=${node.id}`}>
            用这个场景记录 →
          </Link>
        )}
      </div>
      {node.children.length > 0 && (
        <ul className="scene-children">
          {node.children.map((child) => (
            <SceneBranch key={child.id} node={child} path={nextPath} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function SceneBrowser({ rows }: { rows: SceneRow[] }) {
  const [view, setView] = useState<"timeline" | "tree">("timeline");
  const roots = useMemo(() => buildTree(rows).filter((root) => root.label !== "其他"), [rows]);
  const timeline = useMemo(() => {
    const sections = roots.flatMap((root) => root.children);
    return sections.sort((a, b) => {
      const ai = timelineOrder.indexOf(a.label);
      const bi = timelineOrder.indexOf(b.label);
      return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || a.sort_order - b.sort_order;
    });
  }, [roots]);

  return (
    <>
      <section className="panel">
        <div className="split scene-heading">
          <div>
            <h2>按一天的节奏浏览</h2>
            <p className="muted small">从早晨到睡前顺着看，提前想一想接下来可能会用到的表达。</p>
          </div>
          <div className="scene-switch" role="group" aria-label="场景浏览方式">
            <button type="button" className={view === "timeline" ? "" : "secondary"} onClick={() => setView("timeline")}>时间轴</button>
            <button type="button" className={view === "tree" ? "" : "secondary"} onClick={() => setView("tree")}>完整树状</button>
          </div>
        </div>
        {view === "timeline" ? (
          <div className="timeline-list">
            {timeline.map((section, index) => (
              <section className="timeline-section" key={section.id}>
                <div className="timeline-marker"><span>{index + 1}</span></div>
                <div className="timeline-content">
                  <h3>{section.label}</h3>
                  <p className="muted small">{section.domain === "户外" ? "外出与户外活动" : "家庭日常"}</p>
                  {section.children.length ? (
                    <ul className="scene-tree-list">
                      {section.children.map((child) => <SceneBranch key={child.id} node={child} path={[section.label]} />)}
                    </ul>
                  ) : <p className="muted small">这个时段还没有细分场景。</p>}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="tree-view">
            <p className="muted small">按「生活范围 → 日常时段 → 地点 → 具体活动」完整展开。选择具体活动即可带入记录。</p>
            {roots.map((root) => (
              <details className="tree-root" key={root.id} open>
                <summary>{root.label}</summary>
                <ul className="scene-tree-list">
                  {root.children.map((child) => <SceneBranch key={child.id} node={child} path={[root.label]} />)}
                </ul>
              </details>
            ))}
          </div>
        )}
      </section>
      <p className="muted small scene-footnote">两种视图共用同一套场景数据。当前先聚焦家庭与户外的日常生活，不把看医生、旅行、生日等特殊场景混进主时间轴。</p>
    </>
  );
}
