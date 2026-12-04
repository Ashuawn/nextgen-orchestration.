/**
 * G6ThreatIntelLayoutGraph
 *
 * Staff-engineer design notes
 * ─────────────────────────────────────────────────────────────────────────
 * • All features from G6ThreatIntelGraph are preserved.
 * • Layout is selectable at runtime via a toolbar dropdown.
 * • When a parent node is clicked the graph switches to a "child layout"
 *   selected independently by the user – this lets analysts compare a
 *   radial / force overview with a tree-style child-expansion view in one
 *   click, without navigating away.
 * • Layout config is factored into a typed map so adding a new layout
 *   later requires one line change.
 * • "mindmap", "compact-box", "indented", "dendrogram" are tree layouts
 *   that require a root – we derive the root automatically from the node
 *   with the highest out-degree, or from the clicked parent node.
 * • useMemo on the controller object keeps the side-panel prop stable.
 * ─────────────────────────────────────────────────────────────────────────
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import type { IElementEvent } from '@antv/g6';
import HopDepthControls from './threat-intel/HopDepthControls';
import TenantRelationshipControls from './threat-intel/TenantRelationshipControls';
import ThreatIntelSidePanel from './threat-intel/ThreatIntelSidePanel';
import ThreatIntelLegend from './threat-intel/ThreatIntelLegend';
import {
  ALERT_SHAPE,
  ALERT_TYPES,
  ARTIFACT_TYPES,
  ATTACK_COLOR,
  ATTACK_TYPES,
  BASE_EDGES,
  INTEGRATIONS,
  INTEGRATION_COLOR,
  INTEL_NODES,
  SEARCHABLE,
  SEVERITY_BADGE,
  SEVERITY_STROKE,
  TACTIC_COLOR,
  TACTICS,
  TENANTS,
  type SearchKey,
} from './threat-intel/constants';
import { getHopNeighborhood } from './threat-intel/graphUtils';
import type {
  AlertType,
  ArtifactType,
  AttackType,
  Confidence,
  GroupInfo,
  Integration,
  IntelEdge,
  IntelNode,
  RelationshipMode,
  Severity,
  SidePanelMode,
  Tactic,
  Tenant,
  ThreatIntelSidePanelController,
  UserAlert,
  UserHypothesis,
  ViewMode,
} from './threat-intel/types';

// ─── Layout catalogue ────────────────────────────────────────────────────────

export type LayoutKey =
  | 'preset'
  | 'mindmap'
  | 'compact-box'
  | 'indented'
  | 'dendrogram'
  | 'antv-dagre'
  | 'd3-force'
  | 'force'
  | 'radial'
  | 'circular'
  | 'grid'
  | 'concentric';

const TREE_LAYOUTS = new Set<LayoutKey>([
  'mindmap',
  'compact-box',
  'indented',
  'dendrogram',
]);

type LayoutEntry = {
  label: string;
  config: (rootId?: string) => Record<string, unknown>;
};

// Node visual size + label clearance constants used across all layout configs.
// Actual node shapes: 40–48px wide; labels ~30px below (10px fontSize × 3 lines max).
// NODE_SIZE: max physical node dimension (for collision)
// NODE_H_WITH_LABEL: actual rendered height (node + label clearance) ≈ 80px
const NODE_SIZE = 48; // largest physical shape dimension (for collision radius)
const NODE_H_WITH_LABEL = 80; // node ~48px + label ~30px + margin
const NODE_W_ACTUAL = 46; // max node width

const LAYOUT_CATALOGUE: Record<LayoutKey, LayoutEntry> = {
  preset: {
    label: 'Manual (preset)',
    config: () => ({ type: 'preset' }),
  },
  mindmap: {
    label: 'Mindmap',
    config: (rootId) => ({
      type: 'mindmap',
      direction: 'H',
      getId: (d: { id: string }) => d.id,
      getHeight: () => NODE_H_WITH_LABEL,
      getWidth: () => NODE_W_ACTUAL,
      getHGap: () => 180,  // very large horizontal gap
      getVGap: () => 140,  // very large vertical gap
      ...(rootId ? { root: rootId } : {}),
    }),
  },
  'compact-box': {
    label: 'Compact Box',
    config: (rootId) => ({
      type: 'compact-box',
      direction: 'TB',
      getId: (d: { id: string }) => d.id,
      getHeight: () => NODE_H_WITH_LABEL,
      getWidth: () => NODE_W_ACTUAL,
      getHGap: () => 160,  // very large horizontal gap
      getVGap: () => 160,  // very large vertical gap
      ...(rootId ? { root: rootId } : {}),
    }),
  },
  indented: {
    label: 'Indented Tree',
    config: (rootId) => ({
      type: 'indented',
      direction: 'LR',
      indent: 180,  // large horizontal indent per level
      getHeight: () => NODE_H_WITH_LABEL,
      getWidth: () => NODE_W_ACTUAL,
      ...(rootId ? { root: rootId } : {}),
    }),
  },
  dendrogram: {
    label: 'Dendrogram',
    config: (rootId) => ({
      type: 'dendrogram',
      direction: 'LR',
      nodeSep: 160,  // large spacing between nodes vertically
      rankSep: 200,  // large spacing between ranks horizontally
      ...(rootId ? { root: rootId } : {}),
    }),
  },
  'antv-dagre': {
    label: 'Dagre (hierarchical)',
    config: () => ({
      type: 'antv-dagre',
      rankdir: 'TB',
      align: 'UL',
      nodesep: 160,  // large spacing between nodes in same rank
      ranksep: 160,  // large spacing between ranks
    }),
  },
  'd3-force': {
    label: 'D3 Force',
    config: () => ({
      type: 'd3-force',
      linkDistance: 200,   // much larger link distance
      nodeStrength: -800,  // very strong repulsion
      collideStrength: 1,
      nodeSize: NODE_SIZE + 100,  // very large collision radius
      alphaDecay: 0.028,
      onTick: () => {},
    }),
  },
  force: {
    label: 'Force',
    config: () => ({
      type: 'force',
      linkDistance: 200,   // much larger link distance
      nodeStrength: -800,  // very strong repulsion
      preventOverlap: true,
      nodeSize: NODE_SIZE + 100,  // very large collision radius
      nodeSpacing: 60,     // much larger spacing
    }),
  },
  radial: {
    label: 'Radial',
    config: (rootId) => ({
      type: 'radial',
      linkDistance: 200,   // much larger for more spacing
      maxIteration: 1000,
      focusNode: rootId ?? undefined,
      unitRadius: 250,     // very large for radial expansion
      preventOverlap: true,
      nodeSize: NODE_SIZE + 100,  // very large collision radius
      nodeSpacing: 60,     // much larger spacing
    }),
  },
  circular: {
    label: 'Circular',
    // radius is computed at call-time in buildLayout based on node count
    config: () => ({
      type: 'circular',
      startAngle: 0,
      endAngle: 2 * Math.PI,
      divisions: 1,
      ordering: 'degree',
    }),
  },
  grid: {
    label: 'Grid',
    config: () => ({
      type: 'grid',
      preventOverlap: true,
      nodeSize: NODE_SIZE,
      // rows/cols are omitted so G6 auto-calculates a square-ish grid
      // from the actual node count, giving proper spacing automatically
    }),
  },
  concentric: {
    label: 'Concentric',
    config: () => ({
      type: 'concentric',
      minNodeSpacing: 160,  // large spacing between nodes
      preventOverlap: true,
      nodeSize: NODE_SIZE + 100,  // very large collision radius
      equidistant: true,
    }),
  },
};

const LAYOUT_OPTIONS = Object.entries(LAYOUT_CATALOGUE) as Array<
  [LayoutKey, LayoutEntry]
>;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function deriveRoot(
  nodes: { id: string }[],
  edges: { source: string; target: string }[],
): string | undefined {
  if (!nodes.length) return undefined;
  const outDegree = new Map<string, number>();
  nodes.forEach((n) => outDegree.set(n.id, 0));
  edges.forEach((e) => outDegree.set(e.source, (outDegree.get(e.source) ?? 0) + 1));
  let best = nodes[0].id;
  let bestDeg = -1;
  outDegree.forEach((d, id) => {
    if (d > bestDeg) {
      bestDeg = d;
      best = id;
    }
  });
  return best;
}

// ─── Component ───────────────────────────────────────────────────────────────

const G6ThreatIntelLayoutGraph = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const selectedRef = useRef<Set<string>>(new Set());

  // ── View state ───────────────────────────────────────────────────────────
  const [viewMode, setViewMode] = useState<ViewMode>('attack-type');
  const [viewFilter, setViewFilter] = useState<string>('all');
  const [searchKey, setSearchKey] = useState<SearchKey>('tactic');
  const [searchValue, setSearchValue] = useState('');
  const [includeNeighbors, setIncludeNeighbors] = useState(false);
  const [relationshipMode, setRelationshipMode] = useState<RelationshipMode>('all');
  const [activeTenant, setActiveTenant] = useState<Tenant>('tenant-a');
  const [hopDepth, setHopDepth] = useState(0);

  // ── Layout state ─────────────────────────────────────────────────────────
  const [globalLayout, setGlobalLayout] = useState<LayoutKey>('mindmap');
  const [childLayout, setChildLayout] = useState<LayoutKey>('compact-box');
  const [activeParentId, setActiveParentId] = useState<string | null>(null);

  // ── Graph / group state ─────────────────────────────────────────────────
  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [focusedGroupId, setFocusedGroupId] = useState<string | null>(null);
  const [groupCounter, setGroupCounter] = useState(0);
  const [selectedCount, setSelectedCount] = useState(0);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [hopAnchorId, setHopAnchorId] = useState<string | null>(null);
  const [sidePanel, setSidePanel] = useState<SidePanelMode>('details');

  // ── Domain data state ────────────────────────────────────────────────────
  const [customNodes, setCustomNodes] = useState<IntelNode[]>([]);
  const [alerts, setAlerts] = useState<UserAlert[]>([]);
  const [hypotheses, setHypotheses] = useState<UserHypothesis[]>([]);
  const [userEdges, setUserEdges] = useState<IntelEdge[]>([]);

  // ── Form state: alert ────────────────────────────────────────────────────
  const [alertName, setAlertName] = useState('');
  const [alertNodeId, setAlertNodeId] = useState('');
  const [alertCondition, setAlertCondition] = useState('');

  // ── Form state: hypothesis ───────────────────────────────────────────────
  const [hypTitle, setHypTitle] = useState('');
  const [hypSource, setHypSource] = useState('');
  const [hypTarget, setHypTarget] = useState('');
  const [hypTheory, setHypTheory] = useState('');
  const [hypConfidence, setHypConfidence] = useState<Confidence>('medium');

  // ── Form state: relationship ─────────────────────────────────────────────
  const [relSource, setRelSource] = useState('');
  const [relTarget, setRelTarget] = useState('');
  const [relLabel, setRelLabel] = useState('');
  const [relScope, setRelScope] = useState<'generic' | 'tenant'>('generic');
  const [relTenant, setRelTenant] = useState<Tenant>('tenant-a');

  // ── Form state: new node ─────────────────────────────────────────────────
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeAttackType, setNewNodeAttackType] = useState<AttackType>('malware');
  const [newNodeTactic, setNewNodeTactic] = useState<Tactic>('execution');
  const [newNodeIntegration, setNewNodeIntegration] = useState<Integration>('EDR');
  const [newNodeSeverity, setNewNodeSeverity] = useState<Severity>('medium');
  const [newNodeArtifactType, setNewNodeArtifactType] = useState<ArtifactType>('process');
  const [newNodeAlertType, setNewNodeAlertType] = useState<AlertType>('execution');
  const [newNodeActor, setNewNodeActor] = useState('');
  const [newNodePlatform, setNewNodePlatform] = useState('');
  const [newNodeDescription, setNewNodeDescription] = useState('');
  const [newNodeParentId, setNewNodeParentId] = useState('');

  // ── Derived data ──────────────────────────────────────────────────────────
  const allNodes = useMemo(() => [...INTEL_NODES, ...customNodes], [customNodes]);
  const allEdges = useMemo(() => [...BASE_EDGES, ...userEdges], [userEdges]);

  const scopedEdges = useMemo(() => {
    return allEdges.filter((edge) => {
      if (relationshipMode === 'all') return true;
      if (relationshipMode === 'generic-only') return edge.scope === 'generic';
      return edge.scope === 'tenant' && edge.tenant === activeTenant;
    });
  }, [allEdges, relationshipMode, activeTenant]);

  const activeNode = useMemo(
    () => allNodes.find((n) => n.id === activeNodeId),
    [activeNodeId, allNodes],
  );
  const activeGroup = useMemo(
    () => groups.find((g) => g.id === focusedGroupId),
    [focusedGroupId, groups],
  );
  const focusedGroup = useMemo(
    () => groups.find((g) => g.id === focusedGroupId),
    [focusedGroupId, groups],
  );
  const nodeAlerts = useMemo(
    () => (activeNode ? alerts.filter((a) => a.nodeId === activeNode.id) : []),
    [activeNode, alerts],
  );
  const nodeHypotheses = useMemo(
    () =>
      activeNode
        ? hypotheses.filter(
            (h) =>
              h.sourceNodeId === activeNode.id || h.targetNodeId === activeNode.id,
          )
        : [],
    [activeNode, hypotheses],
  );

  const tenantNodeIds = useMemo(() => {
    if (relationshipMode !== 'tenant-only') return new Set<string>();
    const ids = new Set(
      allNodes.filter((n) => n.tenants?.includes(activeTenant)).map((n) => n.id),
    );
    allEdges.forEach((e) => {
      if (e.scope === 'tenant' && e.tenant === activeTenant) {
        ids.add(e.source);
        ids.add(e.target);
      }
    });
    return ids;
  }, [allNodes, allEdges, relationshipMode, activeTenant]);

  const visibleNodeIds = useMemo(() => {
    let ids = new Set(allNodes.map((n) => n.id));

    if (relationshipMode === 'tenant-only') {
      ids = new Set(Array.from(ids).filter((id) => tenantNodeIds.has(id)));
    }

    if (viewFilter !== 'all') {
      allNodes.forEach((n) => {
        const val =
          viewMode === 'attack-type'
            ? n.attackType
            : viewMode === 'tactic'
              ? n.tactic
              : n.integration;
        if (val !== viewFilter) ids.delete(n.id);
      });
    }

    if (searchValue.trim()) {
      const q = searchValue.trim().toLowerCase();
      const matches = new Set(
        allNodes
          .filter((n) => {
            if (searchKey === 'any') {
              const hay = [
                n.label, n.attackType, n.tactic, n.integration,
                n.severity, n.actor, n.platform, n.artifactType,
                n.alertType, (n.tenants ?? []).join(' '),
              ].join(' ').toLowerCase();
              return hay.includes(q);
            }
            return String(n[searchKey]).toLowerCase().includes(q);
          })
          .map((n) => n.id),
      );
      if (includeNeighbors) {
        scopedEdges.forEach((e) => {
          if (matches.has(e.source)) matches.add(e.target);
          if (matches.has(e.target)) matches.add(e.source);
        });
      }
      ids = new Set(Array.from(ids).filter((id) => matches.has(id)));
    }

    if (focusedGroup) {
      ids = new Set(Array.from(ids).filter((id) => focusedGroup.members.includes(id)));
    }

    if (hopDepth > 0 && hopAnchorId && ids.has(hopAnchorId)) {
      const hopIds = getHopNeighborhood(hopAnchorId, scopedEdges, hopDepth);
      ids = new Set(Array.from(ids).filter((id) => hopIds.has(id)));
    }

    return ids;
  }, [
    allNodes, relationshipMode, tenantNodeIds, viewMode, viewFilter,
    searchValue, searchKey, includeNeighbors, focusedGroup,
    hopDepth, hopAnchorId, scopedEdges,
  ]);

  // ── Layout resolution ────────────────────────────────────────────────────
  /**
   * When a parent is focused and childLayout is a different layout key,
   * we switch to the child layout centred on that parent.
   * Otherwise we use the global layout.
   */
  const effectiveLayoutKey: LayoutKey =
    activeParentId !== null ? childLayout : globalLayout;

  const buildLayout = useCallback(
    (nodes: { id: string }[], edges: { source: string; target: string }[]) => {
      const key = effectiveLayoutKey;
      // Tree layouts need a root; radial uses it as focusNode
      const needsRoot = TREE_LAYOUTS.has(key) || key === 'radial';
      const rootId = needsRoot
        ? (activeParentId ?? deriveRoot(nodes, edges))
        : undefined;
      const cfg = LAYOUT_CATALOGUE[key].config(rootId);
      // Circular: scale radius so circumference gives ≥ 160px spacing per node
      if (key === 'circular') {
        const minRadius = (nodes.length * 160) / (2 * Math.PI);
        (cfg as Record<string, unknown>).radius = Math.max(350, minRadius);
      }
      return cfg;
    },
    [effectiveLayoutKey, activeParentId],
  );

  // ── Graph render effect ──────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return;

    if (graphRef.current) {
      graphRef.current.destroy();
      graphRef.current = null;
    }

    selectedRef.current.clear();
    setSelectedCount(0);

    const width = containerRef.current.clientWidth || 960;
    const height = 720;
    const groupIds = new Set(groups.map((group) => group.id));

    const visibleNodes = allNodes.filter((n) => visibleNodeIds.has(n.id));
    const visibleEntityEdges = scopedEdges.filter(
      (e) =>
        (visibleNodeIds.has(e.source) || groupIds.has(e.source)) &&
        (visibleNodeIds.has(e.target) || groupIds.has(e.target)),
    );

    const visibleGroups = groups.filter((group) => {
      if (focusedGroupId === group.id) return true;
      return group.members.some((memberId) => visibleNodeIds.has(memberId));
    });

    const membershipEdges = visibleGroups.flatMap((group) =>
      group.members
        .filter((memberId) => visibleNodeIds.has(memberId))
        .map((memberId) => ({
          id: `membership-${group.id}-${memberId}`,
          source: group.id,
          target: memberId,
          relation: 'contains',
          edgeType: 'group-membership',
          scope: 'generic',
          tenant: undefined,
        })),
    );

    // When a parent is focused, restrict the view to that parent + its children
    const displayIntelNodes = activeParentId
      ? visibleNodes.filter(
          (n) =>
            n.id === activeParentId ||
            n.parentId === activeParentId ||
            visibleEntityEdges.some(
              (e) =>
                (e.source === activeParentId && e.target === n.id) ||
                (e.target === activeParentId && e.source === n.id),
            ),
        )
      : visibleNodes;

    const displayIntelNodeIds = new Set(displayIntelNodes.map((n) => n.id));

    const displayGroups = visibleGroups.filter((group) => {
      if (activeParentId === null) return true;
      if (group.id === activeParentId) return true;
      if (group.members.includes(activeParentId)) return true;
      return group.members.some((memberId) => displayIntelNodeIds.has(memberId));
    });

    const displayGroupIds = new Set(displayGroups.map((group) => group.id));
    const displayNodes = [
      ...displayIntelNodes,
      ...displayGroups.map((group) => ({
        id: group.id,
        label: group.label,
        attackType: 'malware' as AttackType,
        tactic: 'collection' as Tactic,
        integration: 'SIEM' as Integration,
        severity: 'medium' as Severity,
        actor: 'Analyst group',
        platform: 'workspace',
        description: `Logical group of ${group.members.length} nodes`,
        artifactType: 'file' as ArtifactType,
        alertType: 'execution' as AlertType,
        tenants: [],
      })),
    ];

    const displayNodeIds = new Set(displayNodes.map((n) => n.id));
    const displayEdges = [...visibleEntityEdges, ...membershipEdges].filter(
      (e) =>
        displayNodeIds.has(e.source) &&
        displayNodeIds.has(e.target) &&
        (!activeParentId ||
          e.source === activeParentId ||
          e.target === activeParentId ||
          displayIntelNodeIds.has(e.source) ||
          displayIntelNodeIds.has(e.target) ||
          displayGroupIds.has(e.source) ||
          displayGroupIds.has(e.target)),
    );

    const layout = buildLayout(displayNodes, displayEdges);

    // Provide manual positions for preset layout
    let xCursor = 80;
    let rowY = 100;
    let col = 0;
    const colsPerRow = Math.max(1, Math.ceil(Math.sqrt(displayNodes.length)));

    const graphNodes = displayNodes.map((n) => {
      const x = xCursor + (col % colsPerRow) * 220;
      const y = rowY + Math.floor(col / colsPerRow) * 160;
      col++;
      const isGroupNode = groupIds.has(n.id);
      const inFocusedGroup = isGroupNode
        ? focusedGroupId === n.id
        : focusedGroup
          ? focusedGroup.members.includes(n.id)
          : false;
      return {
        id: n.id,
        type: isGroupNode ? 'rect' : ALERT_SHAPE[n.alertType] ?? 'circle',
        data: {
          label: n.label,
          nodeType: isGroupNode ? 'group' : 'node',
          attackType: n.attackType,
          tactic: n.tactic,
          integration: n.integration,
          severity: n.severity,
          artifactType: n.artifactType,
          alertType: n.alertType,
          groupSize: isGroupNode ? groups.find((group) => group.id === n.id)?.members.length ?? 0 : 0,
          isParent: displayEdges.some((e) => e.source === n.id),
          inFocusedGroup,
          selected: false,
        },
        style: { x, y },
      };
    });

    const graphEdges = displayEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      data: { relation: e.relation, edgeType: e.edgeType, scope: e.scope, tenant: e.tenant },
    }));

    const graph = new Graph({
      container: containerRef.current,
      width,
      height,
      data: { nodes: graphNodes, edges: graphEdges },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      layout: layout as any,
      node: {
        style: {
          labelText: (d) => d.data?.label as string,
          labelPlacement: 'bottom',
          labelFontSize: 10,
          size: (d: { data?: Record<string, unknown> }) => {
            const nd = d.data as {
              nodeType?: string;
              alertType?: AlertType;
              artifactType?: ArtifactType;
              groupSize?: number;
            };
            if (nd?.nodeType === 'group') return [80, 36 + ((nd.groupSize ?? 0) > 9 ? 8 : 0)];
            if (nd?.alertType === 'exfiltration') return [46, 42];
            if (nd?.alertType === 'persistence') return [48, 30];
            if (nd?.artifactType === 'memory') return 44;
            return 40;
          },
          radius: (d: { data?: Record<string, unknown> }) => {
            const nd = d.data as { nodeType?: string; alertType?: AlertType };
            if (nd?.nodeType === 'group') return 10;
            if (nd?.alertType === 'persistence') return [6, 6, 6, 6];
            return 20;
          },
          fill: (d: { data?: Record<string, unknown> }) => {
            const nd = d.data as {
              nodeType?: string;
              attackType?: AttackType; tactic?: Tactic; integration?: Integration;
              selected?: boolean; isParent?: boolean; inFocusedGroup?: boolean;
            };
            if (nd?.selected) return '#facc15';
            if (nd?.nodeType === 'group') return nd?.inFocusedGroup ? '#bbf7d0' : '#dcfce7';
            if (nd?.inFocusedGroup) return '#86efac';
            if (nd?.isParent && activeParentId) return '#a78bfa';
            if (viewMode === 'tactic' && nd?.tactic) return TACTIC_COLOR[nd.tactic] ?? '#64748b';
            if (viewMode === 'integration' && nd?.integration)
              return INTEGRATION_COLOR[nd.integration] ?? '#64748b';
            if (nd?.attackType) return ATTACK_COLOR[nd.attackType] ?? '#64748b';
            return '#64748b';
          },
          stroke: (d: { data?: Record<string, unknown> }) => {
            const nd = d.data as {
              nodeType?: string;
              severity?: Severity;
              selected?: boolean;
              isParent?: boolean;
              inFocusedGroup?: boolean;
            };
            if (nd?.selected) return '#ca8a04';
            if (nd?.nodeType === 'group') return nd?.inFocusedGroup ? '#15803d' : '#16a34a';
            if (nd?.inFocusedGroup) return '#15803d';
            if (nd?.isParent && activeParentId) return '#7c3aed';
            return nd?.severity ? SEVERITY_STROKE[nd.severity] : '#475569';
          },
          lineWidth: (d: { data?: Record<string, unknown> }) =>
            (d.data as { selected?: boolean; inFocusedGroup?: boolean })?.selected
              ? 3
              : (d.data as { selected?: boolean; inFocusedGroup?: boolean })?.inFocusedGroup
                ? 3
                : 2,
        },
      },
      edge: {
        style: {
          stroke: (d: { data?: Record<string, unknown> }) => {
            const ed = d.data as { edgeType?: string; scope?: string };
            if (ed?.edgeType === 'group-membership') return '#22c55e';
            if (ed?.edgeType === 'user') return '#7c3aed';
            if (ed?.scope === 'tenant') return '#0ea5e9';
            return '#94a3b8';
          },
          lineWidth: (d: { data?: Record<string, unknown> }) => {
            const ed = d.data as { edgeType?: string };
            return ed?.edgeType === 'group-membership' ? 1 : 1.5;
          },
          lineDash: (d: { data?: Record<string, unknown> }) => {
            const ed = d.data as { edgeType?: string; scope?: string };
            if (ed?.edgeType === 'group-membership') return [6, 4];
            if (ed?.edgeType === 'user') return [4, 4];
            if (ed?.scope === 'tenant') return [2, 2];
            return undefined;
          },
          endArrow: true,
          labelText: (d: { data?: Record<string, unknown> }) => {
            const ed = d.data as { edgeType?: string; relation?: string };
            return ed?.edgeType !== 'base' ? (ed?.relation ?? '') : '';
          },
          labelFontSize: 9,
          labelBackground: true,
          labelBackgroundFill: '#fff',
          labelBackgroundOpacity: 0.85,
          opacity: 0.75,
        },
      },
      behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element'],
      // Automatically transform the viewport so all nodes are visible after layout
      transforms: ['process-parallel-edges'],
    });

    // ── Node click ────────────────────────────────────────────────────────
    graph.on('node:click', async (e: IElementEvent) => {
      const nodeId = e.target.id as string;
      if (!nodeId) return;

      setSidePanel('details');

      if (groupIds.has(nodeId)) {
        setFocusedGroupId(nodeId);
        setActiveNodeId(null);
        setActiveParentId(null);
        return;
      }

      setFocusedGroupId(null);
      setActiveNodeId(nodeId);

      if (hopDepth > 0) {
        setHopAnchorId(nodeId);
        return;
      }

      // Toggle selection for group building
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

    // ── Parent node double-click → focus + child layout ───────────────────
    graph.on('node:dblclick', (e: IElementEvent) => {
      const nodeId = e.target.id as string;
      if (!nodeId) return;
      if (groupIds.has(nodeId)) return;
      const hasChildren =
        displayIntelNodes.some((n) => n.parentId === nodeId) ||
        displayEdges.some((ed) => ed.source === nodeId || ed.target === nodeId);
      if (!hasChildren) return;

      setActiveParentId((prev) => (prev === nodeId ? null : nodeId));
    });

    // ── Canvas click → deselect all ───────────────────────────────────────
    graph.on('canvas:click', async () => {
      setFocusedGroupId(null);
      const ids = Array.from(selectedRef.current);
      if (!ids.length) return;
      graph.updateNodeData(ids.map((id) => ({ id, data: { selected: false } })));
      selectedRef.current.clear();
      setSelectedCount(0);
      await graph.draw();
    });

    graph.render().then(() => {
      // Always refit viewport after any layout so nothing escapes the canvas.
      graph.fitView({ when: 'always', direction: 'both' }).catch(() => undefined);
    }).catch(() => undefined);
    graphRef.current = graph;

    return () => {
      if (graphRef.current) {
        graphRef.current.destroy();
        graphRef.current = null;
      }
    };
  }, [
    allNodes, scopedEdges, visibleNodeIds, viewMode, groups,
    focusedGroup, hopDepth, activeParentId, buildLayout,
  ]);

  // ── Actions ───────────────────────────────────────────────────────────────
  const createGroup = () => {
    const selected = Array.from(selectedRef.current);
    const membersSet = new Set(selected);
    selected.forEach((id) => {
      scopedEdges.forEach((e) => { if (e.source === id) membersSet.add(e.target); });
      allNodes.forEach((n) => { if (n.parentId === id) membersSet.add(n.id); });
    });
    const members = Array.from(membersSet);
    if (members.length < 2) return;
    const next = groupCounter + 1;
    setGroupCounter(next);
    const newGroupId = `group-${next}`;
    setGroups((p) => [...p, { id: newGroupId, label: `Group ${next}`, members }]);
    setFocusedGroupId(newGroupId);
    const g = graphRef.current;
    if (g) {
      g.updateNodeData(members.map((id) => ({ id, data: { selected: false } })));
      g.draw().catch(() => undefined);
    }
    selectedRef.current.clear();
    setSelectedCount(0);
  };

  const submitAlert = () => {
    if (!alertName.trim() || !alertNodeId || !alertCondition.trim()) return;
    setAlerts((p) => [...p, {
      id: `alert-${Date.now()}`, name: alertName.trim(),
      nodeId: alertNodeId, condition: alertCondition.trim(),
      createdAt: new Date().toISOString().split('T')[0],
    }]);
    setAlertName(''); setAlertNodeId(''); setAlertCondition('');
    setSidePanel('details');
  };

  const submitHypothesis = () => {
    if (!hypTitle.trim() || !hypSource || !hypTarget || !hypTheory.trim()) return;
    setHypotheses((p) => [...p, {
      id: `hyp-${Date.now()}`, title: hypTitle.trim(),
      sourceNodeId: hypSource, targetNodeId: hypTarget,
      theory: hypTheory.trim(), confidence: hypConfidence,
      createdAt: new Date().toISOString().split('T')[0],
    }]);
    setHypTitle(''); setHypSource(''); setHypTarget('');
    setHypTheory(''); setHypConfidence('medium');
    setSidePanel('details');
  };

  const submitRelationship = () => {
    if (!relSource || !relTarget || !relLabel.trim() || relSource === relTarget) return;
    setUserEdges((p) => [...p, {
      id: `user-rel-${Date.now()}`, source: relSource, target: relTarget,
      relation: relLabel.trim(), edgeType: 'user', scope: relScope,
      tenant: relScope === 'tenant' ? relTenant : undefined,
    }]);
    setRelSource(''); setRelTarget(''); setRelLabel('');
    setRelScope('generic'); setRelTenant(activeTenant);
    setSidePanel('details');
  };

  const submitNode = () => {
    if (!newNodeLabel.trim()) return;
    const nodeId = `u-node-${Date.now()}`;
    const node: IntelNode = {
      id: nodeId, label: newNodeLabel.trim(),
      attackType: newNodeAttackType, tactic: newNodeTactic,
      integration: newNodeIntegration, severity: newNodeSeverity,
      actor: newNodeActor.trim() || 'Analyst-defined',
      platform: newNodePlatform.trim() || 'unknown',
      description: newNodeDescription.trim() || 'User-defined node',
      artifactType: newNodeArtifactType, alertType: newNodeAlertType,
      tenants: [activeTenant], parentId: newNodeParentId || undefined,
    };
    setCustomNodes((p) => [...p, node]);
    if (newNodeParentId) {
      setUserEdges((p) => [...p, {
        id: `user-rel-parent-${Date.now()}`, source: newNodeParentId, target: nodeId,
        relation: 'contains-child', edgeType: 'user', scope: 'tenant', tenant: activeTenant,
      }]);
    }
    setNewNodeLabel(''); setNewNodeAttackType('malware');
    setNewNodeTactic('execution'); setNewNodeIntegration('EDR');
    setNewNodeSeverity('medium'); setNewNodeArtifactType('process');
    setNewNodeAlertType('execution'); setNewNodeActor('');
    setNewNodePlatform(''); setNewNodeDescription('');
    setNewNodeParentId(''); setSidePanel('details');
  };

  const filterOptions = useMemo(() => {
    if (viewMode === 'attack-type') return ATTACK_TYPES;
    if (viewMode === 'tactic') return TACTICS;
    if (viewMode === 'integration') return INTEGRATIONS;
    return [] as string[];
  }, [viewMode]);

  // ── Side-panel controller ─────────────────────────────────────────────────
  const sidePanelController = useMemo<ThreatIntelSidePanelController>(() => ({
    view: {
      sidePanel, setSidePanel,
      activeNode, activeGroup, groups, allNodes,
      nodeAlerts, nodeHypotheses, alerts, hypotheses,
      userEdges, allEdges, severityBadge: SEVERITY_BADGE,
    },
    alertForm: {
      name: alertName, nodeId: alertNodeId, condition: alertCondition,
      setName: setAlertName, setNodeId: setAlertNodeId, setCondition: setAlertCondition,
      submit: submitAlert, remove: (id) => setAlerts((p) => p.filter((x) => x.id !== id)),
    },
    hypothesisForm: {
      title: hypTitle, source: hypSource, target: hypTarget,
      theory: hypTheory, confidence: hypConfidence,
      setTitle: setHypTitle, setSource: setHypSource, setTarget: setHypTarget,
      setTheory: setHypTheory, setConfidence: setHypConfidence,
      submit: submitHypothesis,
      remove: (id) => setHypotheses((p) => p.filter((x) => x.id !== id)),
    },
    relationshipForm: {
      source: relSource, target: relTarget, label: relLabel,
      scope: relScope, tenant: relTenant,
      setSource: setRelSource, setTarget: setRelTarget, setLabel: setRelLabel,
      setScope: setRelScope, setTenant: setRelTenant,
      submit: submitRelationship,
      remove: (id) => setUserEdges((p) => p.filter((x) => x.id !== id)),
    },
    nodeForm: {
      label: newNodeLabel, attackType: newNodeAttackType, tactic: newNodeTactic,
      integration: newNodeIntegration, severity: newNodeSeverity,
      artifactType: newNodeArtifactType, alertType: newNodeAlertType,
      actor: newNodeActor, platform: newNodePlatform,
      description: newNodeDescription, parentId: newNodeParentId,
      setLabel: setNewNodeLabel, setAttackType: setNewNodeAttackType,
      setTactic: setNewNodeTactic, setIntegration: setNewNodeIntegration,
      setSeverity: setNewNodeSeverity, setArtifactType: setNewNodeArtifactType,
      setAlertType: setNewNodeAlertType, setActor: setNewNodeActor,
      setPlatform: setNewNodePlatform, setDescription: setNewNodeDescription,
      setParentId: setNewNodeParentId, submit: submitNode,
    },
    options: {
      tenants: TENANTS, attackTypes: ATTACK_TYPES, tactics: TACTICS,
      integrations: INTEGRATIONS, artifactTypes: ARTIFACT_TYPES,
      alertTypes: ALERT_TYPES,
    },
  }), [
    sidePanel, activeNode, activeGroup, groups, allNodes,
    nodeAlerts, nodeHypotheses, alerts, hypotheses, userEdges, allEdges,
    alertName, alertNodeId, alertCondition,
    hypTitle, hypSource, hypTarget, hypTheory, hypConfidence,
    relSource, relTarget, relLabel, relScope, relTenant,
    newNodeLabel, newNodeAttackType, newNodeTactic, newNodeIntegration,
    newNodeSeverity, newNodeArtifactType, newNodeAlertType,
    newNodeActor, newNodePlatform, newNodeDescription, newNodeParentId,
    focusedGroupId,
  ]);

  // ── Render ────────────────────────────────────────────────────────────────
  const btnBase: React.CSSProperties = {
    border: '1px solid #cbd5e1', borderRadius: 6, padding: '5px 10px',
    fontSize: 12, fontWeight: 600, cursor: 'pointer', background: '#f8fafc',
  };
  const selectStyle: React.CSSProperties = {
    border: '1px solid #cbd5e1', borderRadius: 6, padding: '5px 8px', fontSize: 12,
  };

  return (
    <div style={{ fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', gap: 10 }}>

      {/* ── Layout controls bar ────────────────────────────────────────── */}
      <div style={{
        display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap',
        padding: '8px 12px', background: '#f8fafc',
        border: '1px solid #e2e8f0', borderRadius: 8,
      }}>
        <strong style={{ fontSize: 13, color: '#334155' }}>Layout:</strong>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>Global:</span>
          <select
            value={globalLayout}
            onChange={(e) => { setGlobalLayout(e.target.value as LayoutKey); setActiveParentId(null); }}
            style={selectStyle}
          >
            {LAYOUT_OPTIONS.map(([key, entry]) => (
              <option key={key} value={key}>{entry.label}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>On parent dbl-click:</span>
          <select
            value={childLayout}
            onChange={(e) => setChildLayout(e.target.value as LayoutKey)}
            style={selectStyle}
          >
            {LAYOUT_OPTIONS.map(([key, entry]) => (
              <option key={key} value={key}>{entry.label}</option>
            ))}
          </select>
          <span style={{ fontSize: 11, color: '#94a3b8' }}>(double-click any node with children)</span>
        </div>

        {activeParentId && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              fontSize: 12, background: '#ede9fe', color: '#6d28d9',
              padding: '3px 10px', borderRadius: 20, fontWeight: 600,
            }}>
              Child view: {allNodes.find((n) => n.id === activeParentId)?.label ?? activeParentId}
              {' '}— {LAYOUT_CATALOGUE[childLayout].label}
            </span>
            <button
              onClick={() => setActiveParentId(null)}
              style={{ ...btnBase, background: '#fef2f2', color: '#dc2626', border: '1px solid #fca5a5' }}
            >
              ✕ Exit child view
            </button>
          </div>
        )}
      </div>

      {/* ── Search / view controls ─────────────────────────────────────── */}
      <div style={{
        display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap',
        padding: '8px 12px', background: '#f8fafc',
        border: '1px solid #e2e8f0', borderRadius: 8,
      }}>
        <strong style={{ fontSize: 13, color: '#334155' }}>Organise By:</strong>
        {(['attack-type', 'tactic', 'integration', 'all'] as ViewMode[]).map((m) => (
          <button
            key={m}
            onClick={() => { setViewMode(m); setViewFilter('all'); }}
            style={{ ...btnBase, background: viewMode === m ? '#0f172a' : '#f8fafc', color: viewMode === m ? '#fff' : '#475569', borderColor: viewMode === m ? '#0f172a' : '#cbd5e1' }}
          >
            {m === 'attack-type' ? 'Attack Type' : m === 'tactic' ? 'Tactic' : m === 'integration' ? 'Integration' : 'All'}
          </button>
        ))}

        {viewMode !== 'all' && filterOptions.length > 0 && (
          <>
            <span style={{ fontSize: 12, color: '#64748b' }}>Filter:</span>
            <select value={viewFilter} onChange={(e) => setViewFilter(e.target.value)} style={selectStyle}>
              <option value="all">- all -</option>
              {filterOptions.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </>
        )}

        <span style={{ fontSize: 12, color: '#64748b', marginLeft: 8 }}>Search:</span>
        <select value={searchKey} onChange={(e) => setSearchKey(e.target.value as SearchKey)} style={selectStyle}>
          {SEARCHABLE.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && setSearchValue(searchValue)}
          placeholder={`Search by ${searchKey}...`}
          style={{ ...selectStyle, width: 180 }}
        />
        <button onClick={() => setSearchValue('')} style={btnBase}>Clear</button>
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#475569' }}>
          <input type="checkbox" checked={includeNeighbors} onChange={(e) => setIncludeNeighbors(e.target.checked)} />
          include neighbors
        </label>
        <span style={{ fontSize: 12, color: '#94a3b8', marginLeft: 8 }}>
          showing {visibleNodeIds.size} / {allNodes.length} nodes
        </span>

        {selectedCount >= 2 && (
          <button onClick={createGroup} style={{ ...btnBase, background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }}>
            + Create Group ({selectedCount})
          </button>
        )}
        {(['add-alert', 'add-hypothesis', 'add-relationship', 'add-node'] as SidePanelMode[]).map((p) => (
          <button key={p} onClick={() => setSidePanel(p)} style={{ ...btnBase, background: '#fff' }}>
            + {p === 'add-alert' ? 'Add Alert' : p === 'add-hypothesis' ? 'Add Hypothesis' : p === 'add-relationship' ? 'Add Relationship' : 'Add Node'}
          </button>
        ))}
      </div>

      {/* ── Tenant / hop controls ──────────────────────────────────────── */}
      <TenantRelationshipControls
        relationshipMode={relationshipMode}
        activeTenant={activeTenant}
        tenants={TENANTS}
        onRelationshipModeChange={setRelationshipMode}
        onTenantChange={(t) => setActiveTenant(t as Tenant)}
      />

      <HopDepthControls
        hopDepth={hopDepth}
        hasAnchor={Boolean(activeNodeId && !activeNodeId.startsWith('group-'))}
        onHopDepthChange={(depth) => {
          setHopDepth(depth);
          if (depth > 0) {
            const anchor =
              activeNodeId && !activeNodeId.startsWith('group-')
                ? activeNodeId
                : allNodes.find((n) => visibleNodeIds.has(n.id))?.id ?? null;
            setHopAnchorId(anchor);
          } else {
            setHopAnchorId(null);
          }
        }}
      />

      {/* ── Group chips ────────────────────────────────────────────────── */}
      {groups.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {groups.map((g) => (
            <div key={g.id} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '4px 10px',
              background: focusedGroupId === g.id ? '#bbf7d0' : '#ecfdf5',
              color: '#065f46',
              border: focusedGroupId === g.id ? '1px solid #22c55e' : '1px solid #a7f3d0',
              borderRadius: 8,
              fontSize: 12,
            }}>
              <button
                onClick={() => setFocusedGroupId((prev) => (prev === g.id ? null : g.id))}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'inherit',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 700,
                  padding: 0,
                }}
              >
                {g.label} ({g.members.length})
              </button>
              <button
                onClick={() => {
                  setGroups((p) => p.filter((x) => x.id !== g.id));
                  setFocusedGroupId((prev) => (prev === g.id ? null : prev));
                }}
                style={{ border: 'none', background: '#dc2626', color: '#fff', cursor: 'pointer', borderRadius: 4, padding: '1px 6px' }}
              >x</button>
            </div>
          ))}
        </div>
      )}

      {/* ── Main canvas + side panel ───────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 340px', gap: 12, alignItems: 'start' }}>
        <div
          ref={containerRef}
          style={{
            width: '100%', height: 640,
            border: '1px solid #e2e8f0', borderRadius: 8,
            background: activeParentId
              ? 'linear-gradient(180deg, #f5f3ff 0%, #ede9fe 100%)'
              : 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
          }}
        />
        <ThreatIntelSidePanel controller={sidePanelController} />
      </div>

      {/* ── Legend ────────────────────────────────────────────────────── */}
      <ThreatIntelLegend
        viewMode={viewMode}
        attackColor={ATTACK_COLOR}
        tacticColor={TACTIC_COLOR}
        integrationColor={INTEGRATION_COLOR}
      />

      {/* ── Layout key ────────────────────────────────────────────────── */}
      <div style={{ padding: '8px 12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 11, color: '#64748b' }}>
        <strong>Layout notes:</strong>
        &nbsp;Tree layouts (Mindmap, Compact Box, Indented, Dendrogram) automatically root at the highest-degree node.
        &nbsp;Double-click any parent node to focus it with the &ldquo;on parent dbl-click&rdquo; layout.
        &nbsp;Click canvas to deselect. Click nodes to select for group creation.
      </div>
    </div>
  );
};

export default G6ThreatIntelLayoutGraph;
