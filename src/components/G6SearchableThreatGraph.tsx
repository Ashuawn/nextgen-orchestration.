import { useEffect, useMemo, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import type { IElementEvent } from '@antv/g6';

type DomainType = 'file' | 'process' | 'memory';
type SeverityType = 'low' | 'medium' | 'high';

interface ThreatNode {
  id: string;
  label: string;
  domain: DomainType;
  severity: SeverityType;
  owner: string;
  platform: string;
  tactic: string;
}

interface ThreatEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
}

interface GroupInfo {
  id: string;
  label: string;
  members: string[];
}

interface GraphNodeData {
  id: string;
  [key: string]: unknown;
  data: {
    label: string;
    nodeType: 'node' | 'group';
    domain?: DomainType;
    severity?: SeverityType;
    owner?: string;
    platform?: string;
    tactic?: string;
    selected?: boolean;
  };
}

interface GraphEdgeData {
  id: string;
  source: string;
  target: string;
  [key: string]: unknown;
  data: {
    relation: string;
    edgeType: 'base' | 'group';
    count?: number;
  };
}

const THREAT_NODES: ThreatNode[] = [
  { id: 'f-1', label: 'Suspicious LNK', domain: 'file', severity: 'high', owner: 'alice', platform: 'windows', tactic: 'initial-access' },
  { id: 'f-2', label: 'Macro Office Doc', domain: 'file', severity: 'high', owner: 'bob', platform: 'windows', tactic: 'execution' },
  { id: 'f-3', label: 'Startup Script Drop', domain: 'file', severity: 'medium', owner: 'svc-backup', platform: 'linux', tactic: 'persistence' },
  { id: 'f-4', label: 'Unsigned DLL', domain: 'file', severity: 'medium', owner: 'charlie', platform: 'windows', tactic: 'defense-evasion' },

  { id: 'p-1', label: 'Office -> PowerShell', domain: 'process', severity: 'high', owner: 'alice', platform: 'windows', tactic: 'execution' },
  { id: 'p-2', label: 'WMI Remote Spawn', domain: 'process', severity: 'high', owner: 'svc-admin', platform: 'windows', tactic: 'lateral-movement' },
  { id: 'p-3', label: 'Privilege Esc Chain', domain: 'process', severity: 'medium', owner: 'david', platform: 'linux', tactic: 'privilege-escalation' },
  { id: 'p-4', label: 'Credential Dumper', domain: 'process', severity: 'high', owner: 'eve', platform: 'windows', tactic: 'credential-access' },

  { id: 'm-1', label: 'RWX Memory Region', domain: 'memory', severity: 'high', owner: 'alice', platform: 'windows', tactic: 'defense-evasion' },
  { id: 'm-2', label: 'ReadProcessMemory Burst', domain: 'memory', severity: 'medium', owner: 'eve', platform: 'windows', tactic: 'credential-access' },
  { id: 'm-3', label: 'Reflective Loader', domain: 'memory', severity: 'high', owner: 'svc-admin', platform: 'linux', tactic: 'execution' },
  { id: 'm-4', label: 'Thread Hijack', domain: 'memory', severity: 'medium', owner: 'charlie', platform: 'windows', tactic: 'persistence' },
];

const THREAT_EDGES: ThreatEdge[] = [
  { id: 'e1', source: 'f-1', target: 'p-1', relation: 'executes' },
  { id: 'e2', source: 'f-2', target: 'p-1', relation: 'spawns' },
  { id: 'e3', source: 'f-4', target: 'p-4', relation: 'loads' },
  { id: 'e4', source: 'p-1', target: 'm-1', relation: 'allocates' },
  { id: 'e5', source: 'p-4', target: 'm-2', relation: 'reads-memory' },
  { id: 'e6', source: 'p-2', target: 'm-3', relation: 'injects' },
  { id: 'e7', source: 'm-3', target: 'f-3', relation: 'persists-to' },
  { id: 'e8', source: 'm-4', target: 'p-3', relation: 'hijacks' },
  { id: 'e9', source: 'f-3', target: 'p-3', relation: 'executes' },
  { id: 'e10', source: 'p-3', target: 'm-4', relation: 'writes-thread' },
];

const ATTRIBUTES = ['domain', 'severity', 'owner', 'platform', 'tactic'] as const;
type AttributeKey = (typeof ATTRIBUTES)[number];

const G6SearchableThreatGraph = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const selectedRef = useRef<Set<string>>(new Set());

  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [groupCounter, setGroupCounter] = useState(0);
  const [selectedCount, setSelectedCount] = useState(0);

  const [searchKey, setSearchKey] = useState<AttributeKey>('domain');
  const [searchValue, setSearchValue] = useState('');
  const [searchMatches, setSearchMatches] = useState<string[]>([]);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [focusedGroupId, setFocusedGroupId] = useState<string | null>(null);

  const [includeNeighbors, setIncludeNeighbors] = useState(false);

  const activeNode = useMemo(
    () => (activeNodeId ? THREAT_NODES.find((n) => n.id === activeNodeId) : undefined),
    [activeNodeId],
  );

  const activeGroup = useMemo(
    () => (activeNodeId ? groups.find((g) => g.id === activeNodeId) : undefined),
    [activeNodeId, groups],
  );

  const focusedGroup = useMemo(
    () => (focusedGroupId ? groups.find((g) => g.id === focusedGroupId) : undefined),
    [focusedGroupId, groups],
  );

  const filteredNodeIds = useMemo(() => {
    const hasActiveSearch = searchValue.trim().length > 0;

    if (!hasActiveSearch || searchMatches.length === 0) {
      return new Set(THREAT_NODES.map((n) => n.id));
    }

    const keep = new Set(searchMatches);

    if (!includeNeighbors) {
      return keep;
    }

    THREAT_EDGES.forEach((edge) => {
      if (keep.has(edge.source)) keep.add(edge.target);
      if (keep.has(edge.target)) keep.add(edge.source);
    });

    return keep;
  }, [includeNeighbors, searchMatches, searchValue]);

  useEffect(() => {
    if (!containerRef.current) return;

    if (graphRef.current) {
      graphRef.current.destroy();
      graphRef.current = null;
    }

    // Clear any stale selection from the previous graph instance
    selectedRef.current.clear();
    setSelectedCount(0);

    const width = containerRef.current.clientWidth || 1120;
    const height = 660;

    const scopedNodeIds = focusedGroup ? new Set(focusedGroup.members) : filteredNodeIds;

    const visibleNodes = THREAT_NODES.filter(
      (n) => filteredNodeIds.has(n.id) && scopedNodeIds.has(n.id),
    );
    const visibleEdges = THREAT_EDGES.filter(
      (e) =>
        filteredNodeIds.has(e.source) &&
        filteredNodeIds.has(e.target) &&
        scopedNodeIds.has(e.source) &&
        scopedNodeIds.has(e.target),
    );

    const graphNodes: GraphNodeData[] = visibleNodes.map((n) => ({
      id: n.id,
      data: {
        label: n.label,
        nodeType: 'node',
        domain: n.domain,
        severity: n.severity,
        owner: n.owner,
        platform: n.platform,
        tactic: n.tactic,
      },
    }));

    const graphEdges: GraphEdgeData[] = visibleEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      data: {
        relation: e.relation,
        edgeType: 'base',
      },
    }));

    const memberToGroups = new Map<string, string[]>();
    groups.forEach((g) => {
      g.members.forEach((memberId) => {
        const arr = memberToGroups.get(memberId) ?? [];
        arr.push(g.id);
        memberToGroups.set(memberId, arr);
      });
    });

    if (!focusedGroup) {
      groups.forEach((g) => {
        graphNodes.push({
          id: g.id,
          data: {
            label: `${g.label} (${g.members.length})`,
            nodeType: 'group',
          },
        });
      });
    }

    const groupRelMap = new Map<string, { source: string; target: string; count: number }>();

    THREAT_EDGES.forEach((edge) => {
      const srcGroups = memberToGroups.get(edge.source) ?? [];
      const tgtGroups = memberToGroups.get(edge.target) ?? [];

      srcGroups.forEach((src) => {
        tgtGroups.forEach((tgt) => {
          if (src === tgt) return;
          const key = `${src}__${tgt}`;
          const curr = groupRelMap.get(key);
          if (curr) {
            curr.count += 1;
          } else {
            groupRelMap.set(key, { source: src, target: tgt, count: 1 });
          }
        });
      });
    });

    if (!focusedGroup) {
      Array.from(groupRelMap.values()).forEach((rel, idx) => {
        graphEdges.push({
          id: `group-rel-${idx}`,
          source: rel.source,
          target: rel.target,
          data: {
            relation: `group-rel (${rel.count})`,
            edgeType: 'group',
            count: rel.count,
          },
        });
      });
    }

    const graph = new Graph({
      container: containerRef.current,
      width,
      height,
      data: {
        nodes: graphNodes.map((node) => {
          const domainNode = node.data.nodeType === 'node';

          if (domainNode) {
            const domain = node.data.domain as DomainType;
            const domainNodes = visibleNodes.filter((n) => n.domain === domain);
            const idx = domainNodes.findIndex((n) => n.id === node.id);

            const xByDomain: Record<DomainType, number> = {
              file: width * 0.2,
              process: width * 0.5,
              memory: width * 0.8,
            };

            const rowGap = Math.max(92, Math.min(125, Math.floor(height / 5.2)));
            const startY = Math.max(220, Math.floor(height * 0.32));

            return {
              ...node,
              style: {
                x: xByDomain[domain],
                y: startY + idx * rowGap,
              },
            };
          }

          const visibleGroups = groups.filter((g) => graphNodes.some((graphNode) => graphNode.id === g.id));
          const groupIdx = visibleGroups.findIndex((g) => g.id === node.id);
          const groupGap = 180;
          const startX = width / 2 - ((visibleGroups.length - 1) * groupGap) / 2;
          return {
            ...node,
            style: {
              x: startX + groupIdx * groupGap,
              y: 98,
            },
          };
        }),
        edges: graphEdges,
      },
      node: {
        style: {
          labelText: (d) => d.data?.label as string,
          labelPlacement: 'bottom',
          labelFontSize: 11,
          fill: (d: { data?: { nodeType?: string; domain?: DomainType; selected?: boolean } }) => {
            const nd = d.data as { nodeType?: string; domain?: DomainType; selected?: boolean };
            if (nd?.nodeType === 'group') return '#10b981';
            if (nd?.selected) return '#facc15';
            if (nd?.domain === 'file') return '#0ea5e9';
            if (nd?.domain === 'process') return '#f59e0b';
            return '#8b5cf6';
          },
          stroke: (d: { data?: { nodeType?: string; severity?: SeverityType; selected?: boolean } }) => {
            const nd = d.data as { nodeType?: string; severity?: SeverityType; selected?: boolean };
            if (nd?.nodeType === 'group') return '#047857';
            if (nd?.selected) return '#ca8a04';
            if (nd?.severity === 'high') return '#b91c1c';
            if (nd?.severity === 'medium') return '#92400e';
            return '#1d4ed8';
          },
          lineWidth: (d: { data?: { selected?: boolean } }) =>
            (d.data as { selected?: boolean })?.selected ? 3 : 2,
          size: (d: { data?: { nodeType?: string } }) => {
            const nodeType = (d.data as { nodeType?: string })?.nodeType;
            if (nodeType === 'group') return [170, 62];
            return 42;
          },
          radius: (d: { data?: { nodeType?: string } }) => {
            const nodeType = (d.data as { nodeType?: string })?.nodeType;
            if (nodeType === 'group') return [10, 10, 10, 10];
            return 21;
          },
        },
        state: {
          matched: {
            shadowColor: '#22c55e',
            shadowBlur: 16,
            lineWidth: 3,
          },
        },
      },
      edge: {
        style: {
          stroke: (d: { data?: { edgeType?: string } }) => {
            const edgeType = (d.data as { edgeType?: string })?.edgeType;
            return edgeType === 'group' ? '#059669' : '#94a3b8';
          },
          lineWidth: (d: { data?: { edgeType?: string; count?: number } }) => {
            const edgeData = d.data as { edgeType?: string; count?: number };
            if (edgeData.edgeType === 'group') {
              return Math.min(4, 2 + ((edgeData.count ?? 1) - 1) * 0.4);
            }
            return 1.4;
          },
          lineDash: (d: { data?: { edgeType?: string } }) => {
            const edgeType = (d.data as { edgeType?: string })?.edgeType;
            return edgeType === 'group' ? [7, 3] : undefined;
          },
          opacity: (d: { data?: { edgeType?: string } }) => {
            const edgeType = (d.data as { edgeType?: string })?.edgeType;
            return edgeType === 'group' ? 0.95 : 0.72;
          },
          endArrow: true,
          labelText: (d: { data?: { edgeType?: string; relation?: string } }) => {
            const edgeData = d.data as { edgeType?: string; relation?: string };
            if (edgeData.edgeType === 'group') return edgeData.relation ?? '';
            return '';
          },
          labelFontSize: 10,
          labelBackground: true,
          labelBackgroundFill: '#ecfdf5',
          labelBackgroundOpacity: 0.9,
        },
      },
      layout: {
        type: 'preset',
      },
      behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element'],
    });

    graph.on('node:click', async (e: IElementEvent) => {
      const nodeId = e.target.id as string;
      if (!nodeId) return;

      setActiveNodeId(nodeId);

      const isGroup = nodeId.startsWith('group-');
      if (isGroup) {
        setFocusedGroupId(nodeId);
        return;
      }

      const isSelected = selectedRef.current.has(nodeId);
      if (isSelected) {
        selectedRef.current.delete(nodeId);
        graph.updateNodeData([{ id: nodeId, data: { selected: false } }]);
      } else {
        selectedRef.current.add(nodeId);
        graph.updateNodeData([{ id: nodeId, data: { selected: true } }]);
      }
      await graph.draw();
      setSelectedCount(selectedRef.current.size);
    });

    graph.on('canvas:click', async () => {
      const ids = Array.from(selectedRef.current);
      if (ids.length === 0) return;
      graph.updateNodeData(ids.map((id) => ({ id, data: { selected: false } })));
      selectedRef.current.clear();
      setSelectedCount(0);
      await graph.draw();
    });

    graph.render();
    graphRef.current = graph;

    if (searchMatches.length > 0) {
      Promise.all(
        searchMatches
          .filter((id) => visibleNodes.some((n) => n.id === id))
          .map((id) => graph.setElementState(id, 'matched', true)),
      ).catch(() => {
        // no-op
      });
    }

    return () => {
      if (graphRef.current) {
        graphRef.current.destroy();
        graphRef.current = null;
      }
    };
  }, [groups, filteredNodeIds, searchMatches, focusedGroup]);

  const runSearch = () => {
    const value = searchValue.trim().toLowerCase();
    if (!value) {
      setSearchMatches([]);
      return;
    }

    const matches = THREAT_NODES.filter((node) => {
      const attrVal = String(node[searchKey]).toLowerCase();
      return attrVal.includes(value);
    }).map((node) => node.id);

    setSearchMatches(matches);
  };

  const clearSearch = () => {
    setSearchValue('');
    setSearchMatches([]);
    setIncludeNeighbors(false);
  };

  const createGroup = () => {
    const members = Array.from(selectedRef.current);
    if (members.length < 2) return;

    const next = groupCounter + 1;
    const group: GroupInfo = {
      id: `group-${next}`,
      label: `Group ${next}`,
      members,
    };

    setGroupCounter(next);
    setGroups((prev) => [...prev, group]);

    const graph = graphRef.current;
    if (graph) {
      const ids = Array.from(selectedRef.current);
      graph.updateNodeData(ids.map((id) => ({ id, data: { selected: false } })));
      graph.draw().catch(() => {/* no-op */});
    }

    selectedRef.current.clear();
    setSelectedCount(0);
  };

  const removeGroup = (groupId: string) => {
    setGroups((prev) => prev.filter((g) => g.id !== groupId));
    if (activeNodeId === groupId) {
      setActiveNodeId(null);
    }
    if (focusedGroupId === groupId) {
      setFocusedGroupId(null);
    }
  };

  return (
    <div style={{ fontFamily: 'sans-serif' }}>
      <div
        style={{
          marginBottom: 12,
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <strong style={{ color: '#334155', fontSize: 13 }}>Attribute Search</strong>

        <select
          value={searchKey}
          onChange={(e) => setSearchKey(e.target.value as AttributeKey)}
          style={{
            border: '1px solid #cbd5e1',
            borderRadius: 6,
            padding: '6px 8px',
            fontSize: 12,
            color: '#334155',
            background: '#fff',
          }}
        >
          {ATTRIBUTES.map((attr) => (
            <option key={attr} value={attr}>
              {attr}
            </option>
          ))}
        </select>

        <input
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          placeholder={`Search by ${searchKey}`}
          style={{
            border: '1px solid #cbd5e1',
            borderRadius: 6,
            padding: '6px 10px',
            fontSize: 12,
            minWidth: 220,
          }}
        />

        <button
          onClick={runSearch}
          style={{
            border: 'none',
            borderRadius: 6,
            padding: '6px 12px',
            background: '#0f172a',
            color: '#fff',
            fontSize: 12,
            cursor: 'pointer',
            fontWeight: 600,
          }}
        >
          Search
        </button>

        <button
          onClick={clearSearch}
          style={{
            border: '1px solid #cbd5e1',
            borderRadius: 6,
            padding: '6px 12px',
            background: '#f8fafc',
            color: '#334155',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          Clear
        </button>

        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#475569' }}>
          <input
            type="checkbox"
            checked={includeNeighbors}
            onChange={(e) => setIncludeNeighbors(e.target.checked)}
          />
          include neighbors
        </label>

        <span style={{ fontSize: 12, color: '#64748b' }}>matches: {searchMatches.length}</span>
      </div>

      <div style={{ marginBottom: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ color: '#475569', fontSize: 13 }}>
          {selectedCount > 0 ? `${selectedCount} selected` : 'Select nodes to create group'}
        </span>

        {focusedGroup && (
          <button
            onClick={() => setFocusedGroupId(null)}
            style={{
              padding: '6px 14px',
              background: '#dbeafe',
              color: '#1d4ed8',
              border: '1px solid #bfdbfe',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            Back To All Nodes
          </button>
        )}

        <button
          onClick={createGroup}
          disabled={selectedCount < 2}
          style={{
            padding: '6px 14px',
            background: selectedCount >= 2 ? '#10b981' : '#e2e8f0',
            color: selectedCount >= 2 ? '#fff' : '#94a3b8',
            border: 'none',
            borderRadius: 6,
            cursor: selectedCount >= 2 ? 'pointer' : 'not-allowed',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          + Create Group
        </button>
      </div>

      {groups.length > 0 && (
        <div style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {groups.map((g) => (
            <div
              key={g.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 10px',
                border: '1px solid #86efac',
                borderRadius: 8,
                background: '#ecfdf5',
                color: '#065f46',
                fontSize: 12,
              }}
            >
              <span>{g.label} ({g.members.length})</span>
              <button
                onClick={() => removeGroup(g.id)}
                style={{
                  border: 'none',
                  borderRadius: 4,
                  background: '#dc2626',
                  color: '#fff',
                  padding: '2px 6px',
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                x
              </button>
            </div>
          ))}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 320px',
          gap: 12,
          alignItems: 'start',
        }}
      >
        <div
          ref={containerRef}
          style={{
            width: '100%',
            height: 660,
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            background: '#f8fafc',
          }}
        />
        {activeNode || activeGroup ? (
        <div
          style={{
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            background: '#ffffff',
            padding: 12,
            minHeight: 260,
          }}
        >
          <h4 style={{ margin: '0 0 10px', fontSize: 14, color: '#334155' }}>Node Details</h4>

          {!activeNode && !activeGroup && (
            <p style={{ margin: 0, color: '#64748b', fontSize: 12 }}>
              Click a node in the graph to view full attributes.
            </p>
          )}

          {activeNode && (
            <div style={{ display: 'grid', gap: 8, fontSize: 12, color: '#334155' }}>
              <div><strong>ID:</strong> {activeNode.id}</div>
              <div><strong>Label:</strong> {activeNode.label}</div>
              <div><strong>Domain:</strong> {activeNode.domain}</div>
              <div><strong>Severity:</strong> {activeNode.severity}</div>
              <div><strong>Owner:</strong> {activeNode.owner}</div>
              <div><strong>Platform:</strong> {activeNode.platform}</div>
              <div><strong>Tactic:</strong> {activeNode.tactic}</div>
              <div>
                <strong>In Groups:</strong>{' '}
                {groups.filter((g) => g.members.includes(activeNode.id)).map((g) => g.label).join(', ') || 'None'}
              </div>
            </div>
          )}

          {activeGroup && (
            <div style={{ display: 'grid', gap: 8, fontSize: 12, color: '#334155' }}>
              <div><strong>Group ID:</strong> {activeGroup.id}</div>
              <div><strong>Group Label:</strong> {activeGroup.label}</div>
              <div><strong>Members:</strong> {activeGroup.members.length}</div>
              <div><strong>Member IDs:</strong> {activeGroup.members.join(', ')}</div>
            </div>
          )}
        </div>
        ) : (null)}
      </div>

      <p style={{ marginTop: 8, fontSize: 12, color: '#64748b' }}>
        Blue = File • Orange = Process • Purple = Memory • Green rectangles = Groups • Green dashed arrows = group relationships.
        Click a group node to focus only its member nodes, then use Back To All Nodes to restore the full graph.
      </p>
    </div>
  );
};

export default G6SearchableThreatGraph;
