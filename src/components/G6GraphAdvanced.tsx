import { useCallback, useEffect, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import type { IElementEvent } from '@antv/g6';

// ── Static dataset ──────────────────────────────────────────────────────────
const STATIC_NODES = [
  { id: 'tactic-1', data: { label: 'Initial Access', nodeType: 'tactic' } },
  { id: 'tactic-2', data: { label: 'Execution', nodeType: 'tactic' } },
  { id: 'tactic-3', data: { label: 'Persistence', nodeType: 'tactic' } },
  { id: 'tactic-4', data: { label: 'Privilege Esc.', nodeType: 'tactic' } },
  { id: 'tech-1', data: { label: 'Phishing', nodeType: 'technique' } },
  { id: 'tech-2', data: { label: 'Drive-by Compromise', nodeType: 'technique' } },
  { id: 'tech-3', data: { label: 'PowerShell', nodeType: 'technique' } },
  { id: 'tech-4', data: { label: 'Scheduled Task', nodeType: 'technique' } },
  { id: 'tech-5', data: { label: 'Boot Autostart', nodeType: 'technique' } },
  { id: 'tech-6', data: { label: 'Token Impersonation', nodeType: 'technique' } },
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

type LayoutType = 'concentric' | 'honeycomb' | 'grid' | 'force';

interface GroupNode {
  id: string;
  label: string;
  members: string[];
  collapsed: boolean;
}

const G6GraphAdvanced = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const selectedRef = useRef<Set<string>>(new Set());
  const groupNodeIdsRef = useRef<Set<string>>(new Set()); // Use ref instead of state to avoid loop
  const [selectedCount, setSelectedCount] = useState(0);
  const [groups, setGroups] = useState<GroupNode[]>([]);
  const [layout, setLayout] = useState<LayoutType>('concentric');
  const [drillDownPath, setDrillDownPath] = useState<string>('root');

  // ── Compute positions based on layout ────────────────────────────────────
  const computePositions = useCallback(
    (nodes: any[], _edges: any[], W: number, H: number, layoutType: LayoutType): any[] => {
      const cx = W / 2;
      const cy = H / 2;

      if (layoutType === 'concentric') {
        // Inner: tactics, Outer: techniques
        const tactics = nodes.filter((n) => n.data?.nodeType === 'tactic');
        const techniques = nodes.filter((n) => n.data?.nodeType === 'technique' && !groupNodeIdsRef.current.has(n.id));
        const groupsArr = nodes.filter((n) => groupNodeIdsRef.current.has(n.id));

        const innerR = 100;
        const outerR = 250;
        const groupR = 180;

        return [
          ...tactics.map((n, i) => ({
            ...n,
            style: {
              x: cx + innerR * Math.cos((2 * Math.PI * i) / Math.max(tactics.length, 1) - Math.PI / 2),
              y: cy + innerR * Math.sin((2 * Math.PI * i) / Math.max(tactics.length, 1) - Math.PI / 2),
            },
          })),
          ...techniques.map((n, i) => ({
            ...n,
            style: {
              x: cx + outerR * Math.cos((2 * Math.PI * i) / Math.max(techniques.length, 1) - Math.PI / 2),
              y: cy + outerR * Math.sin((2 * Math.PI * i) / Math.max(techniques.length, 1) - Math.PI / 2),
            },
          })),
          ...groupsArr.map((n, i) => ({
            ...n,
            style: {
              x: cx + groupR * Math.cos((2 * Math.PI * i) / Math.max(groupsArr.length, 1) - Math.PI / 2),
              y: cy + groupR * Math.sin((2 * Math.PI * i) / Math.max(groupsArr.length, 1) - Math.PI / 2),
            },
          })),
        ];
      } else if (layoutType === 'honeycomb') {
        // Honeycomb grid layout
        const cols = Math.ceil(Math.sqrt(nodes.length * 0.8));
        const cellW = (W - 100) / cols;
        const cellH = 120;
        return nodes.map((n, i) => {
          const row = Math.floor(i / cols);
          const col = i % cols;
          const offsetY = row % 2 === 1 ? cellH / 2 : 0;
          return {
            ...n,
            style: {
              x: 50 + col * cellW + cellW / 2 + (row % 2 === 1 ? cellW / 4 : 0),
              y: 50 + row * cellH + offsetY,
            },
          };
        });
      } else if (layoutType === 'grid') {
        // Grid layout
        const cols = Math.ceil(Math.sqrt(nodes.length));
        const cellW = (W - 100) / cols;
        const cellH = (H - 100) / Math.ceil(nodes.length / cols);
        return nodes.map((n, i) => {
          const row = Math.floor(i / cols);
          const col = i % cols;
          return {
            ...n,
            style: {
              x: 50 + col * cellW + cellW / 2,
              y: 50 + row * cellH + cellH / 2,
            },
          };
        });
      } else {
        // force layout would use g6's force, but preset for now
        return nodes;
      }
    },
    [], // Empty dependency array since we use refs
  );

  useEffect(() => {
    if (!containerRef.current) return;
    
    // Cleanup old graph
    if (graphRef.current) {
      try {
        graphRef.current.destroy();
      } catch (e) {
        console.warn('Error destroying graph:', e);
      }
      graphRef.current = null;
    }

    const W = containerRef.current.clientWidth || 800;
    const H = 560;

    // Determine which nodes to display based on drill-down
    let visibleNodes = STATIC_NODES;
    let visibleEdges = STATIC_EDGES;

    // If drilled down into a group, show only that group's members
    if (drillDownPath !== 'root') {
      const group = groups.find((g) => g.id === drillDownPath);
      if (group) {
        visibleNodes = STATIC_NODES.filter((n) => group.members.includes(n.id));
        visibleEdges = STATIC_EDGES.filter(
          (e) => group.members.includes(e.source) && group.members.includes(e.target),
        );
      }
    }

    // Add group nodes as rectangular nodes
    const allNodesToRender = [...visibleNodes];
    const currentGroupNodeIds = new Set<string>();

    if (drillDownPath === 'root') {
      groups.forEach((g) => {
        allNodesToRender.push({
          id: g.id,
          data: { label: `${g.label} (${g.members.length})`, nodeType: 'group' },
        });
        currentGroupNodeIds.add(g.id);
      });
    }

    // Update ref (no state update, no re-render loop)
    groupNodeIdsRef.current = currentGroupNodeIds;

    // Build derived relationship edges between groups from underlying member edges.
    // Example: if a blue-node group points to a red-node group, we render GroupA -> GroupB.
    if (drillDownPath === 'root' && groups.length > 1) {
      const memberToGroups = new Map<string, string[]>();
      groups.forEach((g) => {
        g.members.forEach((memberId) => {
          const current = memberToGroups.get(memberId) ?? [];
          current.push(g.id);
          memberToGroups.set(memberId, current);
        });
      });

      const relationCounts = new Map<string, { source: string; target: string; count: number }>();

      STATIC_EDGES.forEach((edge) => {
        const sourceGroups = memberToGroups.get(edge.source) ?? [];
        const targetGroups = memberToGroups.get(edge.target) ?? [];

        sourceGroups.forEach((sourceGroupId) => {
          targetGroups.forEach((targetGroupId) => {
            if (sourceGroupId === targetGroupId) return;
            const key = `${sourceGroupId}__${targetGroupId}`;
            const existing = relationCounts.get(key);
            if (existing) {
              existing.count += 1;
            } else {
              relationCounts.set(key, {
                source: sourceGroupId,
                target: targetGroupId,
                count: 1,
              });
            }
          });
        });
      });

      const groupRelationEdges = Array.from(relationCounts.values()).map((rel, idx) => ({
        id: `group-rel-${idx}`,
        source: rel.source,
        target: rel.target,
        data: {
          label: `group relation (${rel.count})`,
          edgeType: 'group-relation',
          weight: rel.count,
        },
      }));

      visibleEdges = [...visibleEdges, ...groupRelationEdges];
    }

    // Compute positions
    const positioned = computePositions(allNodesToRender, visibleEdges, W, H, layout);

    const graph = new Graph({
      container: containerRef.current,
      width: W,
      height: H,
      data: { nodes: positioned, edges: visibleEdges },
      node: {
        style: {
          labelText: (d) => d.data?.label as string,
          labelPlacement: 'bottom',
          labelFontSize: 11,
          fill: (d) => {
            const nodeType = (d.data as { nodeType?: string })?.nodeType;
            if (nodeType === 'tactic') return '#ef4444';
            if (nodeType === 'technique') return '#6366f1';
            if (nodeType === 'group') return '#10b981'; // green for groups
            return '#94a3b8';
          },
          stroke: (d) => {
            const nodeType = (d.data as { nodeType?: string })?.nodeType;
            if (nodeType === 'tactic') return '#b91c1c';
            if (nodeType === 'technique') return '#4f46e5';
            if (nodeType === 'group') return '#059669';
            return '#64748b';
          },
          size: (d) => {
            const nodeType = (d.data as { nodeType?: string })?.nodeType;
            if (nodeType === 'group') return [140, 60]; // rectangle
            if (nodeType === 'tactic') return 48;
            return 36;
          },
          lineWidth: 2,
          radius: (d: any) => {
            const nodeType = (d.data as { nodeType?: string })?.nodeType;
            if (nodeType === 'group') return [8, 8, 8, 8]; // rounded rect
            return 24; // circle
          },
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
          stroke: (d) => ((d.data as { edgeType?: string })?.edgeType === 'group-relation' ? '#059669' : '#94a3b8'),
          lineWidth: (d) => ((d.data as { edgeType?: string; weight?: number })?.edgeType === 'group-relation'
            ? Math.min(4, 1.8 + (((d.data as { weight?: number }).weight ?? 1) - 1) * 0.4)
            : 1.5),
          endArrow: true,
          opacity: (d) => ((d.data as { edgeType?: string })?.edgeType === 'group-relation' ? 0.95 : 0.7),
          lineDash: (d) => ((d.data as { edgeType?: string })?.edgeType === 'group-relation' ? [6, 3] : undefined),
          labelText: (d) => {
            const data = d.data as { edgeType?: string; label?: string } | undefined;
            return data?.edgeType === 'group-relation' ? (data.label ?? '') : '';
          },
          labelFontSize: 10,
          labelBackground: true,
          labelBackgroundFill: '#ecfdf5',
          labelBackgroundOpacity: 0.9,
        },
      },
      layout: { type: 'preset' },
      behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element'],
    });

    // Handle node click
    graph.on('node:click', async (e: IElementEvent) => {
      const nodeId = e.target.id as string;
      if (!nodeId) return;

      // Group node: drill down (just update state, let useEffect handle recreation)
      if (groupNodeIdsRef.current.has(nodeId)) {
        setDrillDownPath(nodeId);
        return;
      }

      // Regular node: select/deselect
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

    // Cleanup function
    return () => {
      try {
        if (graphRef.current) {
          graphRef.current.destroy();
          graphRef.current = null;
        }
      } catch (e) {
        console.warn('Error in cleanup:', e);
      }
    };
  }, [layout, groups, drillDownPath, computePositions]);

  const createGroup = useCallback(async () => {
    if (selectedRef.current.size < 2) return;
    const memberIds = Array.from(selectedRef.current);
    const newGroup: GroupNode = {
      id: `group-${Date.now()}`,
      label: `Group (${memberIds.length})`,
      members: memberIds,
      collapsed: false,
    };
    setGroups((prev) => [...prev, newGroup]);
    selectedRef.current.clear();
    setSelectedCount(0);
  }, []);

  const clearSelection = useCallback(async () => {
    const graph = graphRef.current;
    if (!graph || selectedRef.current.size === 0) return;
    const ids = Array.from(selectedRef.current);
    await Promise.all(ids.map((id) => graph.setElementState(id, 'selected', false)));
    selectedRef.current.clear();
    setSelectedCount(0);
  }, []);

  const goBack = useCallback(() => {
    setDrillDownPath('root');
  }, []);

  const deleteGroup = useCallback((groupId: string) => {
    setGroups((prev) => prev.filter((g) => g.id !== groupId));
  }, []);

  return (
    <div style={{ fontFamily: 'sans-serif' }}>
      {/* Layout selector */}
      <div style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ fontSize: 13, color: '#475569', fontWeight: 500 }}>Layout:</label>
        {(['concentric', 'honeycomb', 'grid', 'force'] as LayoutType[]).map((l) => (
          <button
            key={l}
            onClick={() => setLayout(l)}
            style={{
              padding: '5px 12px',
              background: layout === l ? '#6366f1' : '#f1f5f9',
              color: layout === l ? '#fff' : '#64748b',
              border: '1px solid ' + (layout === l ? '#4f46e5' : '#cbd5e1'),
              borderRadius: 5,
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: layout === l ? 600 : 400,
            }}
          >
            {l.charAt(0).toUpperCase() + l.slice(1)}
          </button>
        ))}
      </div>

      {/* Breadcrumb / drill-down nav */}
      {drillDownPath !== 'root' && (
        <div style={{ marginBottom: 12, fontSize: 13, color: '#475569' }}>
          <button
            onClick={goBack}
            style={{
              padding: '4px 10px',
              background: '#dbeafe',
              color: '#1d4ed8',
              border: '1px solid #bfdbfe',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 12,
            }}
          >
            ← Back to Root
          </button>
          <span style={{ marginLeft: 8 }}>
            Viewing: <strong>{groups.find((g) => g.id === drillDownPath)?.label}</strong>
          </span>
        </div>
      )}

      {/* Toolbar */}
      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ color: '#475569', fontSize: 14, minWidth: 140 }}>
          {selectedCount > 0 ? `${selectedCount} node(s) selected` : 'Click nodes'}
        </span>

        <button
          onClick={createGroup}
          disabled={selectedCount < 2}
          style={{
            padding: '6px 16px',
            background: selectedCount >= 2 ? '#10b981' : '#e2e8f0',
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
      </div>

      {/* Group list */}
      {groups.length > 0 && (
        <div style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {groups.map((g) => (
            <div
              key={g.id}
              style={{
                padding: '6px 12px',
                background: '#ecfdf5',
                color: '#065f46',
                borderRadius: 8,
                fontSize: 12,
                border: '1px solid #a7f3d0',
                display: 'flex',
                gap: 8,
                alignItems: 'center',
              }}
            >
              <span>{g.label}</span>
              <button
                onClick={() => deleteGroup(g.id)}
                style={{
                  background: '#dc2626',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 3,
                  padding: '2px 6px',
                  cursor: 'pointer',
                  fontSize: 11,
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Graph canvas */}
      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '560px',
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          background: '#f8fafc',
        }}
      />

      <p style={{ marginTop: 8, fontSize: 12, color: '#94a3b8' }}>
        <strong>Red nodes</strong> = Tactics • <strong>Indigo nodes</strong> = Techniques •{' '}
        <strong style={{ color: '#10b981' }}>Green rectangles</strong> = Groups (click to drill down) •{' '}
        <strong style={{ color: '#059669' }}>Green dashed arrows</strong> = Group-to-group relationships •
        Select ≥ 2 then Create Group
      </p>
    </div>
  );
};

export default G6GraphAdvanced;
