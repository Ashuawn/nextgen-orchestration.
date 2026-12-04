import { useEffect } from 'react';
import { Graph } from '@antv/g6';
import type { IElementEvent } from '@antv/g6';
import { ALERT_SHAPE, ATTACK_COLOR, INTEGRATION_COLOR, SEVERITY_STROKE, TACTIC_COLOR } from './constants';
import { positionByGrouping } from './graphUtils';
import type { ArtifactType, AlertType, GroupInfo, IntelEdge, IntelNode, Severity, SidePanelMode, ViewMode } from './types';

type Params = {
  containerRef: { readonly current: HTMLDivElement | null };
  graphRef: { current: Graph | null };
  selectedRef: { readonly current: Set<string> };
  allNodes: IntelNode[];
  scopedEdges: IntelEdge[];
  visibleNodeIds: Set<string>;
  groups: GroupInfo[];
  focusedGroup: GroupInfo | undefined;
  viewMode: ViewMode;
  hopDepth: number;
  setSelectedCount: (count: number) => void;
  setActiveNodeId: (id: string | null) => void;
  setHopAnchorId: (id: string | null) => void;
  setSidePanel: (mode: SidePanelMode) => void;
  setFocusedGroupId: (id: string | null) => void;
};

export function useThreatIntelGraphRender({
  containerRef,
  graphRef,
  selectedRef,
  allNodes,
  scopedEdges,
  visibleNodeIds,
  groups,
  focusedGroup,
  viewMode,
  hopDepth,
  setSelectedCount,
  setActiveNodeId,
  setHopAnchorId,
  setSidePanel,
  setFocusedGroupId,
}: Params): void {
  useEffect(() => {
    if (!containerRef.current) return;

    if (graphRef.current) {
      graphRef.current.destroy();
      graphRef.current = null;
    }

    selectedRef.current.clear();
    setSelectedCount(0);

    const width = containerRef.current.clientWidth || 900;
    const height = 620;

    const visibleNodes = allNodes.filter((n) => visibleNodeIds.has(n.id));
    const visibleEdges = scopedEdges.filter(
      (e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target),
    );

    const posMap =
      viewMode === 'tactic'
        ? positionByGrouping(visibleNodes, (n) => n.tactic, width, height)
        : viewMode === 'integration'
          ? positionByGrouping(visibleNodes, (n) => n.integration, width, height)
          : positionByGrouping(visibleNodes, (n) => n.attackType, width, height);

    const groupNodes = focusedGroup
      ? []
      : groups.map((g, gIdx) => ({
          id: g.id,
          data: { label: `${g.label} (${g.members.length})`, nodeType: 'group', selected: false },
          style: {
            x: width / 2 - ((groups.length - 1) * 180) / 2 + gIdx * 180,
            y: 52,
          },
        }));

    const memberToGroups = new Map<string, string[]>();
    groups.forEach((g) => {
      g.members.forEach((m) => {
        const arr = memberToGroups.get(m) ?? [];
        arr.push(g.id);
        memberToGroups.set(m, arr);
      });
    });

    const groupRelMap = new Map<string, { source: string; target: string; count: number }>();
    scopedEdges.forEach((e) => {
      (memberToGroups.get(e.source) ?? []).forEach((sg) => {
        (memberToGroups.get(e.target) ?? []).forEach((tg) => {
          if (sg === tg) return;
          const key = `${sg}__${tg}`;
          const curr = groupRelMap.get(key);
          if (curr) curr.count += 1;
          else groupRelMap.set(key, { source: sg, target: tg, count: 1 });
        });
      });
    });

    const groupRelEdges = focusedGroup
      ? []
      : Array.from(groupRelMap.values()).map((r, i) => ({
          id: `gr-${i}`,
          source: r.source,
          target: r.target,
          data: { relation: `group-rel (${r.count})`, edgeType: 'group-rel', count: r.count },
        }));

    const graphNodes = [
      ...visibleNodes.map((n) => ({
        id: n.id,
        type: ALERT_SHAPE[n.alertType],
        data: {
          label: n.label,
          nodeType: 'node',
          attackType: n.attackType,
          tactic: n.tactic,
          integration: n.integration,
          severity: n.severity,
          artifactType: n.artifactType,
          alertType: n.alertType,
          selected: false,
        },
        style: { x: posMap.get(n.id)?.x ?? width / 2, y: posMap.get(n.id)?.y ?? height / 2 },
      })),
      ...groupNodes,
    ];

    const graphEdges = [
      ...visibleEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        data: { relation: e.relation, edgeType: e.edgeType, scope: e.scope, tenant: e.tenant },
      })),
      ...groupRelEdges,
    ];

    const graph = new Graph({
      container: containerRef.current,
      width,
      height,
      data: { nodes: graphNodes, edges: graphEdges },
      node: {
        style: {
          labelText: (d) => d.data?.label as string,
          labelPlacement: 'bottom',
          labelFontSize: 10,
          size: (d: { data?: { nodeType?: string; alertType?: AlertType; artifactType?: ArtifactType } }) => {
            const nd = d.data as { nodeType?: string; alertType?: AlertType; artifactType?: ArtifactType };
            if (nd?.nodeType === 'group') return [170, 58];
            if (nd?.alertType === 'exfiltration') return [46, 42];
            if (nd?.alertType === 'persistence') return [48, 30];
            if (nd?.artifactType === 'memory') return 44;
            return 40;
          },
          radius: (d: { data?: { nodeType?: string; alertType?: AlertType } }) => {
            const nd = d.data as { nodeType?: string; alertType?: AlertType };
            if (nd?.nodeType === 'group') return [9, 9, 9, 9];
            if (nd?.alertType === 'persistence') return [6, 6, 6, 6];
            return 20;
          },
          fill: (d: { data?: { nodeType?: string; attackType?: string; tactic?: string; integration?: string; selected?: boolean } }) => {
            const nd = d.data as {
              nodeType?: string;
              attackType?: keyof typeof ATTACK_COLOR;
              tactic?: keyof typeof TACTIC_COLOR;
              integration?: keyof typeof INTEGRATION_COLOR;
              selected?: boolean;
            };
            if (nd?.nodeType === 'group') return '#10b981';
            if (nd?.selected) return '#facc15';
            if (viewMode === 'tactic' && nd?.tactic) return TACTIC_COLOR[nd.tactic] ?? '#64748b';
            if (viewMode === 'integration' && nd?.integration) return INTEGRATION_COLOR[nd.integration] ?? '#64748b';
            if (nd?.attackType) return ATTACK_COLOR[nd.attackType] ?? '#64748b';
            return '#64748b';
          },
          stroke: (d: { data?: { nodeType?: string; severity?: Severity; selected?: boolean } }) => {
            const nd = d.data as { nodeType?: string; severity?: Severity; selected?: boolean };
            if (nd?.nodeType === 'group') return '#047857';
            if (nd?.selected) return '#ca8a04';
            return nd?.severity ? SEVERITY_STROKE[nd.severity] : '#475569';
          },
          lineWidth: (d: { data?: { selected?: boolean } }) =>
            (d.data as { selected?: boolean })?.selected ? 3 : 2,
        },
        state: {
          matched: { shadowColor: '#22c55e', shadowBlur: 16, lineWidth: 3 },
        },
      },
      edge: {
        style: {
          stroke: (d: { data?: { edgeType?: string; scope?: 'generic' | 'tenant' } }) => {
            const edgeData = d.data as { edgeType?: string; scope?: 'generic' | 'tenant' };
            const t = edgeData?.edgeType;
            if (t === 'user') return '#7c3aed';
            if (t === 'group-rel') return '#059669';
            if (edgeData?.scope === 'tenant') return '#0ea5e9';
            return '#94a3b8';
          },
          lineWidth: (d: { data?: { edgeType?: string; count?: number } }) => {
            const ed = d.data as { edgeType?: string; count?: number };
            if (ed?.edgeType === 'group-rel') return Math.min(4, 2 + ((ed.count ?? 1) - 1) * 0.4);
            if (ed?.edgeType === 'user') return 2;
            return 1.4;
          },
          lineDash: (d: { data?: { edgeType?: string; scope?: 'generic' | 'tenant' } }) => {
            const edgeData = d.data as { edgeType?: string; scope?: 'generic' | 'tenant' };
            const t = edgeData?.edgeType;
            if (t === 'user') return [4, 4];
            if (t === 'group-rel') return [7, 3];
            if (edgeData?.scope === 'tenant') return [2, 2];
            return undefined;
          },
          opacity: (d: { data?: { edgeType?: string } }) => {
            const t = (d.data as { edgeType?: string })?.edgeType;
            return t === 'group-rel' ? 0.9 : 0.75;
          },
          endArrow: true,
          labelText: (d: { data?: { edgeType?: string; relation?: string } }) => {
            const ed = d.data as { edgeType?: string; relation?: string };
            return ed?.edgeType !== 'base' ? (ed?.relation ?? '') : '';
          },
          labelFontSize: 10,
          labelBackground: true,
          labelBackgroundFill: '#fff',
          labelBackgroundOpacity: 0.85,
        },
      },
      layout: { type: 'preset' },
      behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element'],
    });

    graph.on('node:click', async (e: IElementEvent) => {
      const nodeId = e.target.id as string;
      if (!nodeId) return;

      setActiveNodeId(nodeId);
      setSidePanel('details');

      if (nodeId.startsWith('group-')) {
        setFocusedGroupId(nodeId);
        return;
      }

      // Update hop anchor when hop filtering is active so the graph
      // re-centres on the clicked node without clearing selection here.
      if (hopDepth > 0) {
        setHopAnchorId(nodeId);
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

    return () => {
      if (graphRef.current) {
        graphRef.current.destroy();
        graphRef.current = null;
      }
    };
  }, [
    containerRef,
    graphRef,
    selectedRef,
    allNodes,
    scopedEdges,
    visibleNodeIds,
    groups,
    focusedGroup,
    viewMode,
    hopDepth,
    setSelectedCount,
    setActiveNodeId,
    setHopAnchorId,
    setSidePanel,
    setFocusedGroupId,
  ]);
}
