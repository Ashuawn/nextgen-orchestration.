import { useCallback, useEffect, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import type { IElementEvent } from '@antv/g6';
import g6Data from '../data/attackSubset.json';

let groupCounter = 0;

const G6Graph = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  // Use a ref for the live selection set (avoids stale closures in event handlers)
  const selectedRef = useRef<Set<string>>(new Set());
  const [selectedCount, setSelectedCount] = useState(0);
  const [groups, setGroups] = useState<{ id: string; label: string }[]>([]);

  useEffect(() => {
    if (!containerRef.current || graphRef.current) return;

    // ── Pre-compute concentric ring positions ────────────────────────────────
    // Tactics → inner ring, Techniques → outer ring
    const W = containerRef.current.clientWidth || 1100;
    const H = 680;
    const cx = W / 2;
    const cy = H / 2;
    const innerR = 200;  // tactic ring radius
    const outerR = 400;  // technique ring radius

    const tacticNodes = g6Data.nodes.filter((n) => n.data.nodeType === 'tactic');
    const techniqueNodes = g6Data.nodes.filter((n) => n.data.nodeType === 'technique');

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
      data: { nodes: positioned, edges: g6Data.edges },
      node: {
        style: {
          labelText: (d) => d.data?.label as string,
          labelPlacement: 'bottom',
          labelFontSize: 10,
          // Tactics are bigger and red; techniques are smaller and indigo
          fill: (d) =>
            (d.data as { nodeType?: string })?.nodeType === 'tactic'
              ? '#ef4444'
              : '#6366f1',
          stroke: (d) =>
            (d.data as { nodeType?: string })?.nodeType === 'tactic'
              ? '#b91c1c'
              : '#4f46e5',
          size: (d) =>
            (d.data as { nodeType?: string })?.nodeType === 'tactic' ? 52 : 28,
          lineWidth: 2,
        },
        // Visual style applied when a node is in the "selected" state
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
          lineWidth: 1,
          endArrow: true,
          opacity: 0.6,
        },
      },
      // Combo (group) appearance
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
      layout: {
        type: 'preset', // positions are pre-assigned above
      },
      behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element'],
    });

    // Toggle selection on node click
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

    // Click on empty canvas clears the whole selection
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

  // Create a new combo from currently selected nodes
  const createGroup = useCallback(async () => {
    const graph = graphRef.current;
    if (!graph || selectedRef.current.size < 2) return;

    groupCounter += 1;
    const comboId = `combo-${groupCounter}`;
    const label = `Group ${groupCounter}`;
    const nodeIds = Array.from(selectedRef.current);

    // 1. Add the combo
    graph.addComboData([{ id: comboId, data: { label } }]);

    // 2. Assign selected nodes to the combo (top-level `combo` field on NodeData)
    graph.updateNodeData(nodeIds.map((id) => ({ id, combo: comboId })));

    // 3. Clear selection states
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
      {/* Toolbar */}
      <div
        style={{
          marginBottom: 12,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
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

        {/* Chips for created groups */}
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
          height: '680px',
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          background: '#f8fafc',
        }}
      />

      <p style={{ marginTop: 8, fontSize: 12, color: '#94a3b8' }}>
        <strong style={{ color: '#ef4444' }}>Red nodes</strong> = ATT&amp;CK Tactics (15) &nbsp;|&nbsp;
        <strong style={{ color: '#6366f1' }}>Indigo nodes</strong> = Techniques (15) &nbsp;|&nbsp;
        Total: {g6Data.nodes.length} nodes, {g6Data.edges.length} edges &nbsp;|&nbsp;
        Click to select • Select ≥ 2 then <strong>+ Create Group</strong> • Click canvas to deselect
      </p>
    </div>
  );
};

export default G6Graph;
