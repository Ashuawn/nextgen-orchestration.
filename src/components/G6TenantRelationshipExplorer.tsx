import { useEffect, useMemo, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import type { IElementEvent } from '@antv/g6';

type AttackType =
  | 'phishing'
  | 'malware'
  | 'ransomware'
  | 'lateral-movement'
  | 'exfiltration'
  | 'credential-theft';

type Tactic =
  | 'initial-access'
  | 'execution'
  | 'persistence'
  | 'privilege-escalation'
  | 'defense-evasion'
  | 'credential-access'
  | 'lateral-movement'
  | 'collection'
  | 'exfiltration'
  | 'impact';

type Integration = 'SIEM' | 'EDR' | 'Identity' | 'Cloud' | 'Firewall';
type Severity = 'low' | 'medium' | 'high' | 'critical';
type Tenant = 'tenant-a' | 'tenant-b' | 'tenant-c' | 'shared';
type RelationshipMode = 'all' | 'generic-only' | 'tenant-only';
type GroupStrategy = 'attribute' | 'substring';

type GroupByKey =
  | 'attackType'
  | 'tactic'
  | 'integration'
  | 'severity'
  | 'actor'
  | 'platform'
  | 'tenant'
  | 'label';

type SearchKey = GroupByKey;

interface IntelNode {
  id: string;
  label: string;
  attackType: AttackType;
  tactic: Tactic;
  integration: Integration;
  severity: Severity;
  actor: string;
  platform: string;
  tenant: Tenant;
}

interface IntelEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  scope: 'generic' | 'tenant';
  tenant?: Exclude<Tenant, 'shared'>;
}

interface GroupBucket {
  id: string;
  label: string;
  members: string[];
}

const NODES: IntelNode[] = [
  {
    id: 'n1',
    label: 'Spear Phishing Email',
    attackType: 'phishing',
    tactic: 'initial-access',
    integration: 'SIEM',
    severity: 'high',
    actor: 'APT29',
    platform: 'windows',
    tenant: 'tenant-a',
  },
  {
    id: 'n2',
    label: 'Macro Payload Exec',
    attackType: 'malware',
    tactic: 'execution',
    integration: 'EDR',
    severity: 'high',
    actor: 'APT29',
    platform: 'windows',
    tenant: 'tenant-a',
  },
  {
    id: 'n3',
    label: 'Registry Run-Key Persist',
    attackType: 'malware',
    tactic: 'persistence',
    integration: 'SIEM',
    severity: 'medium',
    actor: 'APT29',
    platform: 'windows',
    tenant: 'tenant-a',
  },
  {
    id: 'n4',
    label: 'Token Privilege Escalation',
    attackType: 'credential-theft',
    tactic: 'privilege-escalation',
    integration: 'EDR',
    severity: 'critical',
    actor: 'Wizard Spider',
    platform: 'windows',
    tenant: 'tenant-b',
  },
  {
    id: 'n5',
    label: 'Cloud Storage Exfil',
    attackType: 'exfiltration',
    tactic: 'exfiltration',
    integration: 'Cloud',
    severity: 'critical',
    actor: 'APT41',
    platform: 'cloud',
    tenant: 'tenant-b',
  },
  {
    id: 'n6',
    label: 'IAM Credential Abuse',
    attackType: 'credential-theft',
    tactic: 'credential-access',
    integration: 'Identity',
    severity: 'critical',
    actor: 'APT41',
    platform: 'cloud',
    tenant: 'tenant-b',
  },
  {
    id: 'n7',
    label: 'LSASS Memory Dump',
    attackType: 'credential-theft',
    tactic: 'credential-access',
    integration: 'EDR',
    severity: 'critical',
    actor: 'Sandworm',
    platform: 'windows',
    tenant: 'tenant-c',
  },
  {
    id: 'n8',
    label: 'Pass-the-Hash Lateral Move',
    attackType: 'lateral-movement',
    tactic: 'lateral-movement',
    integration: 'SIEM',
    severity: 'high',
    actor: 'Sandworm',
    platform: 'windows',
    tenant: 'tenant-c',
  },
  {
    id: 'n9',
    label: 'C2 Beacon over HTTPS',
    attackType: 'malware',
    tactic: 'defense-evasion',
    integration: 'Firewall',
    severity: 'high',
    actor: 'Lazarus',
    platform: 'windows',
    tenant: 'tenant-c',
  },
  {
    id: 'n10',
    label: 'Data Staging for Exfil',
    attackType: 'exfiltration',
    tactic: 'collection',
    integration: 'Firewall',
    severity: 'medium',
    actor: 'Lazarus',
    platform: 'linux',
    tenant: 'shared',
  },
  {
    id: 'n11',
    label: 'Kerberoasting Attack',
    attackType: 'credential-theft',
    tactic: 'credential-access',
    integration: 'Identity',
    severity: 'high',
    actor: 'APT28',
    platform: 'windows',
    tenant: 'shared',
  },
  {
    id: 'n12',
    label: 'Ransomware Payload Deploy',
    attackType: 'ransomware',
    tactic: 'impact',
    integration: 'EDR',
    severity: 'critical',
    actor: 'Wizard Spider',
    platform: 'windows',
    tenant: 'shared',
  },
];

const EDGES: IntelEdge[] = [
  { id: 'e1', source: 'n1', target: 'n2', relation: 'delivers', scope: 'tenant', tenant: 'tenant-a' },
  { id: 'e2', source: 'n2', target: 'n3', relation: 'establishes', scope: 'tenant', tenant: 'tenant-a' },
  { id: 'e3', source: 'n2', target: 'n7', relation: 'dumps', scope: 'generic' },
  { id: 'e4', source: 'n7', target: 'n4', relation: 'enables', scope: 'generic' },
  { id: 'e5', source: 'n7', target: 'n8', relation: 'facilitates', scope: 'tenant', tenant: 'tenant-c' },
  { id: 'e6', source: 'n8', target: 'n9', relation: 'establishes-c2', scope: 'tenant', tenant: 'tenant-c' },
  { id: 'e7', source: 'n9', target: 'n10', relation: 'stages', scope: 'generic' },
  { id: 'e8', source: 'n6', target: 'n5', relation: 'exfiltrates-via', scope: 'tenant', tenant: 'tenant-b' },
  { id: 'e9', source: 'n11', target: 'n6', relation: 'compromises', scope: 'generic' },
  { id: 'e10', source: 'n4', target: 'n12', relation: 'deploys', scope: 'tenant', tenant: 'tenant-b' },
  { id: 'e11', source: 'n10', target: 'n5', relation: 'exfiltrates', scope: 'generic' },
  { id: 'e12', source: 'n3', target: 'n12', relation: 'feeds-into', scope: 'generic' },
];

const NODE_FILL: Record<Severity, string> = {
  low: '#dbeafe',
  medium: '#fde68a',
  high: '#fdba74',
  critical: '#fca5a5',
};

const NODE_STROKE: Record<Severity, string> = {
  low: '#1d4ed8',
  medium: '#92400e',
  high: '#c2410c',
  critical: '#b91c1c',
};

const GROUP_KEYS: GroupByKey[] = [
  'attackType',
  'tactic',
  'integration',
  'severity',
  'actor',
  'platform',
  'tenant',
  'label',
];

const TENANTS: Exclude<Tenant, 'shared'>[] = ['tenant-a', 'tenant-b', 'tenant-c'];

function groupIdFromLabel(label: string, idx: number): string {
  return `group-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx}`;
}

function positionByColumn(
  nodes: IntelNode[],
  getKey: (node: IntelNode) => string,
  width: number,
  height: number,
): Map<string, { x: number; y: number }> {
  const buckets = new Map<string, IntelNode[]>();
  nodes.forEach((node) => {
    const key = getKey(node);
    const list = buckets.get(key) ?? [];
    list.push(node);
    buckets.set(key, list);
  });

  const keys = Array.from(buckets.keys());
  const colCount = Math.max(1, keys.length);
  const horizontalPadding = 28;
  const topPadding = 118;
  const bottomPadding = 34;
  const colWidth = (width - horizontalPadding * 2) / colCount;
  const result = new Map<string, { x: number; y: number }>();

  keys.forEach((key, idx) => {
    const group = (buckets.get(key) ?? []).slice().sort((a, b) => a.label.localeCompare(b.label));
    const laneCenterX = horizontalPadding + idx * colWidth + colWidth / 2;
    const usableHeight = Math.max(180, height - topPadding - bottomPadding);

    group.forEach((node, rowIdx) => {
      const t = (rowIdx + 1) / (group.length + 1);
      const y = topPadding + t * usableHeight;
      const laneJitter = (rowIdx % 2 === 0 ? -1 : 1) * Math.min(20, colWidth * 0.14);
      result.set(node.id, { x: laneCenterX + laneJitter, y });
    });
  });

  return result;
}

function compactLabel(label: string, maxLen: number): string {
  if (label.length <= maxLen) return label;
  return `${label.slice(0, Math.max(1, maxLen - 1))}…`;
}

function resolveNodeCollisions(
  positionMap: Map<string, { x: number; y: number }>,
  nodeIds: string[],
  width: number,
  height: number,
  minDistance: number,
): Map<string, { x: number; y: number }> {
  const resolved = new Map<string, { x: number; y: number }>();
  nodeIds.forEach((id) => {
    const point = positionMap.get(id);
    if (!point) return;
    resolved.set(id, { x: point.x, y: point.y });
  });

  const clampXMin = 30;
  const clampXMax = width - 30;
  const clampYMin = 118;
  const clampYMax = height - 30;

  for (let step = 0; step < 80; step += 1) {
    let moved = false;
    for (let i = 0; i < nodeIds.length; i += 1) {
      for (let j = i + 1; j < nodeIds.length; j += 1) {
        const idA = nodeIds[i];
        const idB = nodeIds[j];
        const a = resolved.get(idA);
        const b = resolved.get(idB);
        if (!a || !b) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= minDistance) continue;

        const safeDist = dist < 1 ? 1 : dist;
        const ux = dx / safeDist;
        const uy = dy / safeDist;
        const overlap = (minDistance - dist) / 2;

        a.x -= ux * overlap;
        a.y -= uy * overlap;
        b.x += ux * overlap;
        b.y += uy * overlap;

        a.x = Math.max(clampXMin, Math.min(clampXMax, a.x));
        a.y = Math.max(clampYMin, Math.min(clampYMax, a.y));
        b.x = Math.max(clampXMin, Math.min(clampXMax, b.x));
        b.y = Math.max(clampYMin, Math.min(clampYMax, b.y));

        moved = true;
      }
    }
    if (!moved) break;
  }

  return resolved;
}

function bfsHops(seedIds: string[], edges: IntelEdge[], maxDepth: number): Map<string, number> {
  const depthById = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  edges.forEach((edge) => {
    const from = adjacency.get(edge.source) ?? [];
    from.push(edge.target);
    adjacency.set(edge.source, from);

    const to = adjacency.get(edge.target) ?? [];
    to.push(edge.source);
    adjacency.set(edge.target, to);
  });

  const queue: Array<{ id: string; depth: number }> = [];
  seedIds.forEach((id) => {
    depthById.set(id, 0);
    queue.push({ id, depth: 0 });
  });

  while (queue.length) {
    const item = queue.shift();
    if (!item) break;
    if (item.depth >= maxDepth) continue;

    const neighbors = adjacency.get(item.id) ?? [];
    neighbors.forEach((nextId) => {
      if (depthById.has(nextId)) return;
      const nextDepth = item.depth + 1;
      depthById.set(nextId, nextDepth);
      queue.push({ id: nextId, depth: nextDepth });
    });
  }

  return depthById;
}

const G6TenantRelationshipExplorer = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);

  const [relationshipMode, setRelationshipMode] = useState<RelationshipMode>('all');
  const [activeTenant, setActiveTenant] = useState<Exclude<Tenant, 'shared'>>('tenant-a');

  const [groupStrategy, setGroupStrategy] = useState<GroupStrategy>('attribute');
  const [groupByKey, setGroupByKey] = useState<GroupByKey>('attackType');
  const [groupSubstring, setGroupSubstring] = useState('');

  const [searchKey, setSearchKey] = useState<SearchKey>('label');
  const [searchValue, setSearchValue] = useState('');
  const [includeNeighbors, setIncludeNeighbors] = useState(true);

  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [maxHopDepth, setMaxHopDepth] = useState(3);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);

  const visibleEdges = useMemo(() => {
    return EDGES.filter((edge) => {
      if (relationshipMode === 'all') return true;
      if (relationshipMode === 'generic-only') return edge.scope === 'generic';
      return edge.scope === 'tenant' && edge.tenant === activeTenant;
    });
  }, [relationshipMode, activeTenant]);

  const searchedNodeIds = useMemo(() => {
    const ids = new Set(NODES.map((n) => n.id));
    const query = searchValue.trim().toLowerCase();
    if (!query) return ids;

    const matches = new Set(
      NODES.filter((n) => String(n[searchKey]).toLowerCase().includes(query)).map((n) => n.id),
    );

    if (includeNeighbors) {
      visibleEdges.forEach((edge) => {
        if (matches.has(edge.source)) matches.add(edge.target);
        if (matches.has(edge.target)) matches.add(edge.source);
      });
    }

    return matches;
  }, [searchKey, searchValue, includeNeighbors, visibleEdges]);

  const derivedGroups = useMemo(() => {
    const candidateNodes = NODES.filter((n) => searchedNodeIds.has(n.id));

    if (groupStrategy === 'attribute') {
      const buckets = new Map<string, string[]>();
      candidateNodes.forEach((node) => {
        const key = String(node[groupByKey]);
        const list = buckets.get(key) ?? [];
        list.push(node.id);
        buckets.set(key, list);
      });

      return Array.from(buckets.entries()).map(([label, members], idx) => ({
        id: groupIdFromLabel(label, idx),
        label,
        members,
      }));
    }

    const q = groupSubstring.trim().toLowerCase();
    if (!q) {
      return [
        {
          id: 'group-all-visible',
          label: 'All Visible Nodes',
          members: candidateNodes.map((n) => n.id),
        },
      ];
    }

    const matched = candidateNodes.filter((n) => String(n[groupByKey]).toLowerCase().includes(q));
    const unmatched = candidateNodes.filter((n) => !String(n[groupByKey]).toLowerCase().includes(q));

    const groups: GroupBucket[] = [];
    if (matched.length) {
      groups.push({ id: 'group-substring-match', label: `Matches "${q}"`, members: matched.map((n) => n.id) });
    }
    if (unmatched.length) {
      groups.push({ id: 'group-substring-other', label: 'No Match', members: unmatched.map((n) => n.id) });
    }
    return groups;
  }, [groupStrategy, groupByKey, groupSubstring, searchedNodeIds]);

  const expandedHopMap = useMemo(() => {
    if (!expandedGroupId) return new Map<string, number>();
    const group = derivedGroups.find((g) => g.id === expandedGroupId);
    if (!group) return new Map<string, number>();
    return bfsHops(group.members, visibleEdges, maxHopDepth);
  }, [expandedGroupId, derivedGroups, visibleEdges, maxHopDepth]);

  const visibleNodeIds = useMemo(() => {
    if (!expandedGroupId) return searchedNodeIds;
    if (expandedHopMap.size === 0) return searchedNodeIds;
    return new Set(Array.from(expandedHopMap.keys()));
  }, [expandedGroupId, expandedHopMap, searchedNodeIds]);

  const groupsForDisplay = useMemo(() => {
    const withVisibleMembers = derivedGroups.filter((group) =>
      group.members.some((id) => visibleNodeIds.has(id)),
    );

    if (!expandedGroupId) return withVisibleMembers;

    return withVisibleMembers.filter(
      (group) => group.id === expandedGroupId || group.members.some((id) => visibleNodeIds.has(id)),
    );
  }, [derivedGroups, visibleNodeIds, expandedGroupId]);

  const hopDiagnostics = useMemo(() => {
    if (!expandedGroupId || expandedHopMap.size === 0) return null;
    const counts = new Map<number, number>();
    expandedHopMap.forEach((depth) => {
      counts.set(depth, (counts.get(depth) ?? 0) + 1);
    });

    const maxObservedDepth = Math.max(...Array.from(counts.keys()));
    const breakdown = Array.from(counts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([depth, count]) => ({ depth, count }));

    return {
      total: expandedHopMap.size,
      maxObservedDepth,
      reachedConfiguredDepth: maxObservedDepth >= maxHopDepth,
      breakdown,
    };
  }, [expandedGroupId, expandedHopMap, maxHopDepth]);

  const activeNode = useMemo(() => NODES.find((n) => n.id === activeNodeId) ?? null, [activeNodeId]);

  useEffect(() => {
    if (!containerRef.current) return;

    if (graphRef.current) {
      graphRef.current.destroy();
      graphRef.current = null;
    }

    const width = containerRef.current.clientWidth || 1000;
    const height = 660;

    const visibleNodes = NODES.filter((node) => visibleNodeIds.has(node.id));
    const visibleEdgeData = visibleEdges.filter(
      (edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target),
    );

    const groupOfNode = new Map<string, string>();
    groupsForDisplay.forEach((group) => {
      group.members.forEach((id) => {
        if (visibleNodeIds.has(id)) groupOfNode.set(id, group.label);
      });
    });

    const positionMap = positionByColumn(
      visibleNodes,
      (node) => groupOfNode.get(node.id) ?? 'ungrouped',
      width,
      height,
    );
    const nonOverlappingPositionMap = resolveNodeCollisions(
      positionMap,
      visibleNodes.map((n) => n.id),
      width,
      height,
      74,
    );

    const groupNodes = groupsForDisplay.map((group, index) => ({
      id: group.id,
      data: {
        label: `${group.label} (${group.members.filter((id) => visibleNodeIds.has(id)).length})`,
        nodeType: 'group',
        expanded: expandedGroupId === group.id,
      },
      style: {
        x: width / 2 - ((groupsForDisplay.length - 1) * 180) / 2 + index * 180,
        y: 52,
      },
    }));

    const membershipEdges = groupsForDisplay.flatMap((group) => {
      return group.members
        .filter((memberId) => visibleNodeIds.has(memberId))
        .map((memberId) => ({
          id: `membership-${group.id}-${memberId}`,
          source: group.id,
          target: memberId,
          data: { relation: 'member-of', edgeType: 'membership' },
        }));
    });

    const graph = new Graph({
      container: containerRef.current,
      width,
      height,
      data: {
        nodes: [
          ...visibleNodes.map((node) => ({
            id: node.id,
            data: {
              ...node,
              nodeType: 'node',
              hopDepth: expandedHopMap.get(node.id),
              inExpandedGroup: expandedGroupId
                ? groupsForDisplay.find((g) => g.id === expandedGroupId)?.members.includes(node.id)
                : false,
            },
            style: {
              x: nonOverlappingPositionMap.get(node.id)?.x ?? width / 2,
              y: nonOverlappingPositionMap.get(node.id)?.y ?? height / 2,
            },
          })),
          ...groupNodes,
        ],
        edges: [
          ...visibleEdgeData.map((edge) => ({
            id: edge.id,
            source: edge.source,
            target: edge.target,
            data: { relation: edge.relation, edgeType: edge.scope, tenant: edge.tenant },
          })),
          ...membershipEdges,
        ],
      },
      node: {
        style: {
          labelText: (d) => {
            const data = d.data as { nodeType?: string; label?: string };
            if (data?.nodeType === 'group') return data?.label as string;
            return compactLabel((data?.label as string) ?? '', 16);
          },
          labelPlacement: 'bottom',
          labelFontSize: 9,
          size: (d: { data?: { nodeType?: string } }) =>
            (d.data as { nodeType?: string })?.nodeType === 'group' ? [190, 56] : 40,
          radius: (d: { data?: { nodeType?: string } }) =>
            (d.data as { nodeType?: string })?.nodeType === 'group' ? 8 : 20,
          fill: (d: { data?: { nodeType?: string; severity?: Severity; hopDepth?: number; inExpandedGroup?: boolean; expanded?: boolean } }) => {
            const data = d.data as {
              nodeType?: string;
              severity?: Severity;
              hopDepth?: number;
              inExpandedGroup?: boolean;
              expanded?: boolean;
            };
            if (data?.nodeType === 'group') return data.expanded ? '#0f766e' : '#0d9488';
            if (data?.inExpandedGroup) return '#facc15';
            if (typeof data?.hopDepth === 'number' && data.hopDepth > 0) return '#bfdbfe';
            if (data?.severity) return NODE_FILL[data.severity];
            return '#e2e8f0';
          },
          stroke: (d: { data?: { nodeType?: string; severity?: Severity; hopDepth?: number; expanded?: boolean } }) => {
            const data = d.data as { nodeType?: string; severity?: Severity; hopDepth?: number; expanded?: boolean };
            if (data?.nodeType === 'group') return data.expanded ? '#134e4a' : '#115e59';
            if (typeof data?.hopDepth === 'number' && data.hopDepth > 0) return '#1d4ed8';
            if (data?.severity) return NODE_STROKE[data.severity];
            return '#475569';
          },
          lineWidth: (d: { data?: { nodeType?: string; hopDepth?: number } }) => {
            const data = d.data as { nodeType?: string; hopDepth?: number };
            if (data?.nodeType === 'group') return 2;
            if (data?.hopDepth === 0) return 3;
            if (typeof data?.hopDepth === 'number') return 2;
            return 1.5;
          },
        },
      },
      edge: {
        style: {
          stroke: (d: { data?: { edgeType?: string; tenant?: string } }) => {
            const data = d.data as { edgeType?: string; tenant?: string };
            if (data?.edgeType === 'membership') return '#0f766e';
            if (data?.edgeType === 'tenant') return data.tenant === activeTenant ? '#7c3aed' : '#a78bfa';
            return '#64748b';
          },
          lineDash: (d: { data?: { edgeType?: string } }) => {
            const edgeType = (d.data as { edgeType?: string })?.edgeType;
            if (edgeType === 'membership') return [3, 4];
            if (edgeType === 'tenant') return [7, 3];
            return undefined;
          },
          lineWidth: (d: { data?: { edgeType?: string } }) => {
            const edgeType = (d.data as { edgeType?: string })?.edgeType;
            return edgeType === 'membership' ? 1.2 : 2;
          },
          opacity: (d: { data?: { edgeType?: string; tenant?: string } }) => {
            const data = d.data as { edgeType?: string; tenant?: string };
            if (data?.edgeType === 'tenant' && relationshipMode === 'tenant-only' && data.tenant !== activeTenant) {
              return 0.25;
            }
            return data?.edgeType === 'membership' ? 0.55 : 0.85;
          },
          endArrow: true,
          labelText: (d: { data?: { relation?: string; edgeType?: string } }) => {
            const data = d.data as { relation?: string; edgeType?: string };
            return data?.edgeType === 'membership' ? '' : data?.relation ?? '';
          },
          labelFontSize: 10,
          labelBackground: true,
          labelBackgroundFill: '#ffffff',
          labelBackgroundOpacity: 0.85,
        },
      },
      layout: { type: 'preset' },
      behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element'],
    });

    graph.on('node:click', (event: IElementEvent) => {
      const nodeId = event.target.id as string;
      if (!nodeId) return;
      if (nodeId.startsWith('group-')) {
        setActiveNodeId(null);
        return;
      }
      setActiveNodeId(nodeId);
    });

    graph.on('node:dblclick', (event: IElementEvent) => {
      const nodeId = event.target.id as string;
      if (!nodeId || !nodeId.startsWith('group-')) return;
      setExpandedGroupId((curr) => (curr === nodeId ? null : nodeId));
    });

    graph.render();
    graphRef.current = graph;

    return () => {
      if (graphRef.current) {
        graphRef.current.destroy();
        graphRef.current = null;
      }
    };
  }, [
    activeTenant,
    groupsForDisplay,
    expandedGroupId,
    expandedHopMap,
    relationshipMode,
    visibleEdges,
    visibleNodeIds,
  ]);

  return (
    <div style={{ fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13, color: '#334155' }}>Relationship Handling:</strong>
        {([
          ['all', 'All'],
          ['generic-only', 'Generic only'],
          ['tenant-only', 'Tenant specific'],
        ] as Array<[RelationshipMode, string]>).map(([mode, label]) => (
          <button
            key={mode}
            onClick={() => setRelationshipMode(mode)}
            style={{
              border: '1px solid',
              borderColor: relationshipMode === mode ? '#0f172a' : '#cbd5e1',
              borderRadius: 6,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              background: relationshipMode === mode ? '#0f172a' : '#f8fafc',
              color: relationshipMode === mode ? '#fff' : '#475569',
            }}
          >
            {label}
          </button>
        ))}

        <span style={{ fontSize: 12, color: '#64748b' }}>Tenant:</span>
        <select
          value={activeTenant}
          onChange={(e) => setActiveTenant(e.target.value as Exclude<Tenant, 'shared'>)}
          style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 8px', fontSize: 12 }}
        >
          {TENANTS.map((tenant) => (
            <option key={tenant} value={tenant}>{tenant}</option>
          ))}
        </select>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13, color: '#334155' }}>Grouping:</strong>
        <select
          value={groupStrategy}
          onChange={(e) => setGroupStrategy(e.target.value as GroupStrategy)}
          style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 8px', fontSize: 12 }}
        >
          <option value="attribute">By attribute value</option>
          <option value="substring">By substring match</option>
        </select>

        <select
          value={groupByKey}
          onChange={(e) => setGroupByKey(e.target.value as GroupByKey)}
          style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 8px', fontSize: 12 }}
        >
          {GROUP_KEYS.map((key) => (
            <option key={key} value={key}>{key}</option>
          ))}
        </select>

        {groupStrategy === 'substring' && (
          <input
            value={groupSubstring}
            onChange={(e) => setGroupSubstring(e.target.value)}
            placeholder="substring for grouping"
            style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 10px', fontSize: 12, width: 220 }}
          />
        )}

        <span style={{ fontSize: 12, color: '#64748b' }}>Hop depth:</span>
        <select
          value={maxHopDepth}
          onChange={(e) => {
            const depth = Number(e.target.value);
            setMaxHopDepth(depth);
            if (!expandedGroupId && groupsForDisplay.length > 0) {
              setExpandedGroupId(groupsForDisplay[0].id);
            }
          }}
          style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 8px', fontSize: 12 }}
        >
          {[1, 2, 3, 4].map((depth) => (
            <option key={depth} value={depth}>{depth}</option>
          ))}
        </select>

        {expandedGroupId && (
          <button
            onClick={() => setExpandedGroupId(null)}
            style={{ border: '1px solid #bfdbfe', borderRadius: 6, padding: '6px 12px', fontSize: 12, background: '#eff6ff', color: '#1d4ed8', cursor: 'pointer' }}
          >
            Collapse Expanded Group
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13, color: '#334155' }}>Search:</strong>
        <select
          value={searchKey}
          onChange={(e) => setSearchKey(e.target.value as SearchKey)}
          style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 8px', fontSize: 12 }}
        >
          {GROUP_KEYS.map((key) => (
            <option key={key} value={key}>{key}</option>
          ))}
        </select>

        <input
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          placeholder={`Search ${searchKey}`}
          style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 10px', fontSize: 12, width: 220 }}
        />

        <label style={{ fontSize: 12, color: '#475569', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            checked={includeNeighbors}
            onChange={(e) => setIncludeNeighbors(e.target.checked)}
          />
          include neighbors
        </label>

        <span style={{ fontSize: 12, color: '#64748b' }}>
          nodes: {visibleNodeIds.size}/{NODES.length} · edges: {visibleEdges.filter((e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)).length}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2.25fr) minmax(280px, 1fr)', gap: 12, alignItems: 'start' }}>
        <div
          ref={containerRef}
          style={{
            width: '100%',
            height: 660,
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            background: 'linear-gradient(180deg, #f8fafc 0%, #eff6ff 100%)',
          }}
        />

        <aside style={{ border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', padding: 12, display: 'grid', gap: 10, fontSize: 12, color: '#334155' }}>
          <div>
            <strong style={{ fontSize: 13 }}>Exploration Notes</strong>
            <ul style={{ margin: '6px 0 0 16px', padding: 0, color: '#475569' }}>
              <li>Double-click a group node to expand into multi-hop neighborhood.</li>
              <li>Changing hop depth auto-applies to the first visible group when none is expanded.</li>
              <li>Hop depth 3-4 highlights broader blast-radius feasibility.</li>
              <li>Tenant-only mode isolates per-tenant relationship chains.</li>
              <li>Substring grouping helps create ad-hoc investigative cohorts.</li>
            </ul>
          </div>

          <div style={{ background: '#f8fafc', borderRadius: 6, padding: 8, display: 'grid', gap: 4 }}>
            <strong>Current State</strong>
            <div>Relationship mode: {relationshipMode}</div>
            <div>Active tenant: {activeTenant}</div>
            <div>Group strategy: {groupStrategy}</div>
            <div>Group key: {groupByKey}</div>
            <div>Expanded group: {expandedGroupId ?? 'none'}</div>
            <div>Hop depth: {maxHopDepth}</div>
          </div>

          {hopDiagnostics && (
            <div style={{ background: '#f8fafc', borderRadius: 6, padding: 8, display: 'grid', gap: 4 }}>
              <strong>Hop Validation</strong>
              <div>Total visible via hops: {hopDiagnostics.total}</div>
              <div>Configured depth: {maxHopDepth}</div>
              <div>Observed max depth: {hopDiagnostics.maxObservedDepth}</div>
              <div>
                Depth breakdown: {hopDiagnostics.breakdown.map((x) => `${x.depth}:${x.count}`).join(' | ')}
              </div>
            </div>
          )}

          <div style={{ background: '#f8fafc', borderRadius: 6, padding: 8, display: 'grid', gap: 4 }}>
            <strong>Selection</strong>
            {!activeNode && <div style={{ color: '#64748b' }}>Click a threat node for details.</div>}
            {activeNode && (
              <>
                <div><strong>{activeNode.label}</strong></div>
                <div>ID: {activeNode.id}</div>
                <div>Tenant: {activeNode.tenant}</div>
                <div>Attack Type: {activeNode.attackType}</div>
                <div>Tactic: {activeNode.tactic}</div>
                <div>Severity: {activeNode.severity}</div>
              </>
            )}
          </div>

          <div style={{ fontSize: 11, color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
            <strong>Legend:</strong> dashed purple = tenant edge, gray = generic edge, teal dotted = group membership edge, yellow node = expanded-group seed, blue node = hop-expanded neighbor.
          </div>
        </aside>
      </div>
    </div>
  );
};

export default G6TenantRelationshipExplorer;
