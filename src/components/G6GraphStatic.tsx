import { useCallback, useEffect, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import type { IElementEvent } from '@antv/g6';

let groupCounter = 0;

// ── Static 10-node dataset ───────────────────────────────────────────────────
// 4 tactic nodes (red, inner ring) + 6 technique nodes (indigo, outer ring)
const STATIC_NODES = [
  { id: 'tactic-1', data: { label: 'Initial Access',   nodeType: 'tactic' } },
  { id: 'tactic-2', data: { label: 'Execution',        nodeType: 'tactic' } },
  { id: 'tactic-3', data: { label: 'Persistence',      nodeType: 'tactic' } },
  { id: 'tactic-4', data: { label: 'Privilege Esc.',   nodeType: 'tactic' } },
  { id: 'tech-1',   data: { label: 'Phishing',         nodeType: 'technique' } },
  { id: 'tech-2',   data: { label: 'Drive-by Compromise', nodeType: 'technique' } },
  { id: 'tech-3',   data: { label: 'PowerShell',       nodeType: 'technique' } },
  { id: 'tech-4',   data: { label: 'Scheduled Task',   nodeType: 'technique' } },
  { id: 'tech-5',   data: { label: 'Boot Autostart',   nodeType: 'technique' } },
  { id: 'tech-6',   data: { label: 'Token Impersonation', nodeType: 'technique' } },
];

const STATIC_EDGES = [
  { id: 'e1', source: 'tech-1', target: 'tactic-1', data: { label: 'uses' } },
  { id: 'e2', source: 'tech-2', target: 'tactic-1', data: { label: 'uses' } },
  { id: 'e3', source: 'tech-3', target: 'tactic-2', data: { label: 'uses' } },
  { id: 'e4', source: 'tech-4', target: 'tactic-2', data: { label: 'uses' } },
  { id: 'e5', source: 'tech-4', target: 'tactic-3', data: { label: 'uses' } },
  { id: 'e6', source: 'tech-5', target: 'tactic-3', data: { label: 'uses' } },
  { id: 'e7', source: 'tech-6', target: 'tactic-4', data: { label: 'uses' } },
];

const G6GraphStatic = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const selectedRef = useRef<Set<string>>(new Set());
  const [selectedCount, setSelectedCount] = useState(0);
  const [groups, setGroups] = useState<{ id: string; label: string }[]>([]);

  useEffect(() => {
    if (!containerRef.current || graphRef.current) return;

    const W = containerRef.current.clientWidth || 800;
    const H = 540;
    const cx = W / 2;
    const cy = H / 2;
    const innerR = 140;
    const outerR = 290;

    const tacticNodes = STATIC_NODES.filter((n) => n.data.nodeType === 'tactic');
    const techniqueNodes = STATIC_NODES.filter((n) => n.data.nodeType === 'technique');

    const positioned = [
      ...tacticNodes.map((n, i) => {
        const angle = (2 * Math.PI * i) / tacticNodes.length - Math.PI / 2;
        return { ...n, style: { x: cx + innerR * Math.cos(angle), y: cy + innerR * Math.sin(angle) } };
      }),
      ...techniqueNodes.map((n, i) => {
        const angle = (2 * Math.PI * i) / techniqueNodes.length - Math.PI / 2;
        return { ...n, style: { x: cx + outerR * Math.cos(angle), y: cy + outerR * Math.sin(angle) } };
      }),
    ];

    const graph = new Graph({
      container: containerRef.current,
      width: W,
      height: H,
      data: { nodes: positioned, edges: STATIC_EDGES },
      node: {
        style: {
          labelText: (d) => d.data?.label as string,
          labelPlacement: 'bottom',
          labelFontSize: 11,
          fill: (d) =>
            (d.data as { nodeType?: string })?.nodeType === 'tactic' ? '#ef4444' : '#6366f1',
          stroke: (d) =>
            (d.data as { nodeType?: string })?.nodeType === 'tactic' ? '#b91c1c' : '#4f46e5',
          size: (d) =>
            (d.data as { nodeType?: string })?.nodeType === 'tactic' ? 52 : 36,
          lineWidth: 2,
        },
        state: {
          selected: {
            fill: '#f59e0b',
            stroke: '#d97706',
            lineWidth: 3,
            shadowColor: '#fbbf24',
            shadowBlur: 12,
          },
        },
      },
      edge: {
        style: {
          stroke: '#94a3b8',
          lineWidth: 1.5,
          endArrow: true,
          opacity: 0.7,
          labelText: (d) => d.data?.label as string,
          labelFontSize: 10,
          labelBackground: true,
          labelBackgroundFill: '#fff',
          labelBackgroundOpacity: 0.8,
        },
      },
      combo: {
        style: {
          labelText: (d) => d.data?.label as string,
          labelPlacement: 'top',
          fill: '#dbeafe',
          stroke: '#3b82f6',
          lineWidth: 2,
          fillOpacity: 0.25,
        },
      },
      layout: { type: 'preset' },
      behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element'],
    });

    graph.on('node:click', async (e: IElementEvent) => {
      const nodeId = e.target.id as string;
      if (!nodeId) return;
      const isSelected = selectedRef.current.has(nodeId);
      if (isSelected) {
        selectedRef.current.delete(nodeId);
        await graph.setElementState(nodeId, 'selected', false);
      } else {
        selectedRef.current.add(nodeId);
        await graph.setElementState(nodeId, 'selected', true);
      }
      setSelectedCount(selectedRef.current.size);
    });

    graph.on('canvas:click', async () => {
      const ids = Array.from(selectedRef.current);
      if (ids.length === 0) return;
      await Promise.all(ids.map((id) => graph.setElementState(id, 'selected', false)));
      selectedRef.current.clear();
      setSelectedCount(0);
    });

    graph.render();
    graphRef.current = graph;

    const selectionSet = selectedRef.current;
    return () => {
      graph.destroy();
      graphRef.current = null;
      selectionSet.clear();
    };
  }, []);

  const createGroup = useCallback(async () => {
    const graph = graphRef.current;
    if (!graph || selectedRef.current.size < 2) return;

    groupCounter += 1;
    const comboId = `combo-${groupCounter}`;
    const label = `Group ${groupCounter}`;
    const nodeIds = Array.from(selectedRef.current);

    graph.addComboData([{ id: comboId, data: { label } }]);
    graph.updateNodeData(nodeIds.map((id) => ({ id, combo: comboId })));
    await Promise.all(nodeIds.map((id) => graph.setElementState(id, 'selected', false)));
    selectedRef.current.clear();
    setSelectedCount(0);
    await graph.render();
    setGroups((prev) => [...prev, { id: comboId, label }]);
  }, []);

  const clearSelection = useCallback(async () => {
    const graph = graphRef.current;
    if (!graph || selectedRef.current.size === 0) return;
    const ids = Array.from(selectedRef.current);
    await Promise.all(ids.map((id) => graph.setElementState(id, 'selected', false)));
    selectedRef.current.clear();
    setSelectedCount(0);
  }, []);

  return (
    <div style={{ fontFamily: 'sans-serif' }}>
      {/* Legend */}
      <div style={{ marginBottom: 8, display: 'flex', gap: 16, fontSize: 12, color: '#475569' }}>
        <span>
          <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: '50%', background: '#ef4444', marginRight: 4, verticalAlign: 'middle' }} />
          Tactics (4)
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: '50%', background: '#6366f1', marginRight: 4, verticalAlign: 'middle' }} />
          Techniques (6)
        </span>
        <span>Total: 10 nodes, {STATIC_EDGES.length} edges</span>
      </div>

      {/* Toolbar */}
      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ color: '#475569', fontSize: 14, minWidth: 160 }}>
          {selectedCount > 0 ? `${selectedCount} node(s) selected` : 'Click nodes to select'}
        </span>

        <button
          onClick={createGroup}
          disabled={selectedCount < 2}
          style={{
            padding: '6px 16px',
            background: selectedCount >= 2 ? '#6366f1' : '#e2e8f0',
            color: selectedCount >= 2 ? '#fff' : '#94a3b8',
            border: 'none',
            borderRadius: 6,
            cursor: selectedCount >= 2 ? 'pointer' : 'not-allowed',
            fontWeight: 600,
            fontSize: 13,
          }}
        >
          + Create Group
        </button>

        <button
          onClick={clearSelection}
          disabled={selectedCount === 0}
          style={{
            padding: '6px 14px',
            background: '#f1f5f9',
            border: '1px solid #e2e8f0',
            borderRadius: 6,
            cursor: selectedCount > 0 ? 'pointer' : 'not-allowed',
            color: selectedCount > 0 ? '#334155' : '#94a3b8',
            fontSize: 13,
          }}
        >
          Clear Selection
        </button>

        {groups.map((g) => (
          <span
            key={g.id}
            style={{
              padding: '3px 12px',
              background: '#dbeafe',
              color: '#1d4ed8',
              borderRadius: 12,
              fontSize: 12,
              border: '1px solid #bfdbfe',
            }}
          >
            {g.label}
          </span>
        ))}
      </div>

      {/* Graph canvas */}
      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '640px',
          border: '1px solid #e2e8f0',
          borderRadius: '4px',
          background: '#f8fafc',
        }}
      />

      <p style={{ marginTop: 8, fontSize: 12, color: '#94a3b8' }}>
        Click a node to select • Select ≥ 2 then click <strong>+ Create Group</strong> • Click canvas to deselect
      </p>
    </div>
  );
};

export default G6GraphStatic;
