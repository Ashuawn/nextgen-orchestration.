import { useMemo, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import HopDepthControls from './threat-intel/HopDepthControls';
import TenantRelationshipControls from './threat-intel/TenantRelationshipControls';
import ThreatIntelTopControls from './threat-intel/ThreatIntelTopControls';
import ThreatIntelSidePanel from './threat-intel/ThreatIntelSidePanel';
import ThreatIntelLegend from './threat-intel/ThreatIntelLegend';
import { useThreatIntelGraphRender } from './threat-intel/useThreatIntelGraphRender';
import {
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
  TACTICS,
  TACTIC_COLOR,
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

const G6ThreatIntelGraph = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const selectedRef = useRef<Set<string>>(new Set());

  const [viewMode, setViewMode] = useState<ViewMode>('attack-type');
  const [viewFilter, setViewFilter] = useState<string>('all');

  const [searchKey, setSearchKey] = useState<SearchKey>('tactic');
  const [searchValue, setSearchValue] = useState('');
  const [, setSearchMatches] = useState<Set<string>>(new Set());
  const [includeNeighbors, setIncludeNeighbors] = useState(false);
  const [relationshipMode, setRelationshipMode] = useState<RelationshipMode>('all');
  const [activeTenant, setActiveTenant] = useState<Tenant>('tenant-a');
  const [hopDepth, setHopDepth] = useState(0);

  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [groupCounter, setGroupCounter] = useState(0);
  const [focusedGroupId, setFocusedGroupId] = useState<string | null>(null);
  const [selectedCount, setSelectedCount] = useState(0);

  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [hopAnchorId, setHopAnchorId] = useState<string | null>(null);
  const [sidePanel, setSidePanel] = useState<SidePanelMode>('details');

  const [customNodes, setCustomNodes] = useState<IntelNode[]>([]);
  const [alerts, setAlerts] = useState<UserAlert[]>([]);
  const [hypotheses, setHypotheses] = useState<UserHypothesis[]>([]);
  const [userEdges, setUserEdges] = useState<IntelEdge[]>([]);

  const [alertName, setAlertName] = useState('');
  const [alertNodeId, setAlertNodeId] = useState('');
  const [alertCondition, setAlertCondition] = useState('');

  const [hypTitle, setHypTitle] = useState('');
  const [hypSource, setHypSource] = useState('');
  const [hypTarget, setHypTarget] = useState('');
  const [hypTheory, setHypTheory] = useState('');
  const [hypConfidence, setHypConfidence] = useState<Confidence>('medium');

  const [relSource, setRelSource] = useState('');
  const [relTarget, setRelTarget] = useState('');
  const [relLabel, setRelLabel] = useState('');
  const [relScope, setRelScope] = useState<'generic' | 'tenant'>('generic');
  const [relTenant, setRelTenant] = useState<Tenant>('tenant-a');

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
    () => groups.find((g) => g.id === activeNodeId),
    [activeNodeId, groups],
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
        ? hypotheses.filter((h) => h.sourceNodeId === activeNode.id || h.targetNodeId === activeNode.id)
        : [],
    [activeNode, hypotheses],
  );

  const tenantNodeIds = useMemo(() => {
    if (relationshipMode !== 'tenant-only') return new Set<string>();

    const ids = new Set(
      allNodes
        .filter((n) => n.tenants?.includes(activeTenant))
        .map((n) => n.id),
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
                n.label,
                n.attackType,
                n.tactic,
                n.integration,
                n.severity,
                n.actor,
                n.platform,
                n.artifactType,
                n.alertType,
                (n.tenants ?? []).join(' '),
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
    allNodes,
    relationshipMode,
    tenantNodeIds,
    viewMode,
    viewFilter,
    searchValue,
    searchKey,
    includeNeighbors,
    focusedGroup,
    hopDepth,
    hopAnchorId,
    scopedEdges,
  ]);

  useThreatIntelGraphRender({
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
  });

  const createGroup = () => {
    const selected = Array.from(selectedRef.current);
    const membersSet = new Set(selected);

    selected.forEach((id) => {
      scopedEdges.forEach((e) => {
        if (e.source === id) membersSet.add(e.target);
      });
      allNodes.forEach((n) => {
        if (n.parentId === id) membersSet.add(n.id);
      });
    });

    const members = Array.from(membersSet);
    if (members.length < 2) return;

    const next = groupCounter + 1;
    setGroupCounter(next);
    setGroups((p) => [...p, { id: `group-${next}`, label: `Group ${next}`, members }]);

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
    setAlerts((p) => [
      ...p,
      {
        id: `alert-${Date.now()}`,
        name: alertName.trim(),
        nodeId: alertNodeId,
        condition: alertCondition.trim(),
        createdAt: new Date().toISOString().split('T')[0],
      },
    ]);
    setAlertName('');
    setAlertNodeId('');
    setAlertCondition('');
    setSidePanel('details');
  };

  const submitHypothesis = () => {
    if (!hypTitle.trim() || !hypSource || !hypTarget || !hypTheory.trim()) return;
    setHypotheses((p) => [
      ...p,
      {
        id: `hyp-${Date.now()}`,
        title: hypTitle.trim(),
        sourceNodeId: hypSource,
        targetNodeId: hypTarget,
        theory: hypTheory.trim(),
        confidence: hypConfidence,
        createdAt: new Date().toISOString().split('T')[0],
      },
    ]);
    setHypTitle('');
    setHypSource('');
    setHypTarget('');
    setHypTheory('');
    setHypConfidence('medium');
    setSidePanel('details');
  };

  const submitRelationship = () => {
    if (!relSource || !relTarget || !relLabel.trim() || relSource === relTarget) return;
    setUserEdges((p) => [
      ...p,
      {
        id: `user-rel-${Date.now()}`,
        source: relSource,
        target: relTarget,
        relation: relLabel.trim(),
        edgeType: 'user',
        scope: relScope,
        tenant: relScope === 'tenant' ? relTenant : undefined,
      },
    ]);
    setRelSource('');
    setRelTarget('');
    setRelLabel('');
    setRelScope('generic');
    setRelTenant(activeTenant);
    setSidePanel('details');
  };

  const submitNode = () => {
    if (!newNodeLabel.trim()) return;
    const nodeId = `u-node-${Date.now()}`;
    const node: IntelNode = {
      id: nodeId,
      label: newNodeLabel.trim(),
      attackType: newNodeAttackType,
      tactic: newNodeTactic,
      integration: newNodeIntegration,
      severity: newNodeSeverity,
      actor: newNodeActor.trim() || 'Analyst-defined',
      platform: newNodePlatform.trim() || 'unknown',
      description: newNodeDescription.trim() || 'User-defined node',
      artifactType: newNodeArtifactType,
      alertType: newNodeAlertType,
      tenants: [activeTenant],
      parentId: newNodeParentId || undefined,
    };

    setCustomNodes((p) => [...p, node]);

    if (newNodeParentId) {
      setUserEdges((p) => [
        ...p,
        {
          id: `user-rel-parent-${Date.now()}`,
          source: newNodeParentId,
          target: nodeId,
          relation: 'contains-child',
          edgeType: 'user',
          scope: 'tenant',
          tenant: activeTenant,
        },
      ]);
    }

    setNewNodeLabel('');
    setNewNodeAttackType('malware');
    setNewNodeTactic('execution');
    setNewNodeIntegration('EDR');
    setNewNodeSeverity('medium');
    setNewNodeArtifactType('process');
    setNewNodeAlertType('execution');
    setNewNodeActor('');
    setNewNodePlatform('');
    setNewNodeDescription('');
    setNewNodeParentId('');
    setSidePanel('details');
  };

  const runSearch = () => {
    const q = searchValue.trim().toLowerCase();
    if (!q) {
      setSearchMatches(new Set());
      return;
    }

    const m = new Set(
      allNodes
        .filter((n) => {
          if (searchKey === 'any') {
            const hay = [
              n.label,
              n.attackType,
              n.tactic,
              n.integration,
              n.severity,
              n.actor,
              n.platform,
              n.artifactType,
              n.alertType,
            ].join(' ').toLowerCase();
            return hay.includes(q);
          }
          return String(n[searchKey]).toLowerCase().includes(q);
        })
        .map((n) => n.id),
    );

    if (includeNeighbors) {
      scopedEdges.forEach((e) => {
        if (m.has(e.source)) m.add(e.target);
        if (m.has(e.target)) m.add(e.source);
      });
    }

    setSearchMatches(m);
  };

  const clearSearch = () => {
    setSearchValue('');
    setSearchMatches(new Set());
    setIncludeNeighbors(false);
  };

  const filterOptions = useMemo(() => {
    if (viewMode === 'attack-type') return ATTACK_TYPES;
    if (viewMode === 'tactic') return TACTICS;
    if (viewMode === 'integration') return INTEGRATIONS;
    return [] as string[];
  }, [viewMode]);

  const sidePanelController = useMemo<ThreatIntelSidePanelController>(() => ({
    view: {
      sidePanel,
      setSidePanel,
      activeNode,
      activeGroup,
      groups,
      allNodes,
      nodeAlerts,
      nodeHypotheses,
      alerts,
      hypotheses,
      userEdges,
      allEdges,
      severityBadge: SEVERITY_BADGE,
    },
    alertForm: {
      name: alertName,
      nodeId: alertNodeId,
      condition: alertCondition,
      setName: setAlertName,
      setNodeId: setAlertNodeId,
      setCondition: setAlertCondition,
      submit: submitAlert,
      remove: (id) => setAlerts((p) => p.filter((x) => x.id !== id)),
    },
    hypothesisForm: {
      title: hypTitle,
      source: hypSource,
      target: hypTarget,
      theory: hypTheory,
      confidence: hypConfidence,
      setTitle: setHypTitle,
      setSource: setHypSource,
      setTarget: setHypTarget,
      setTheory: setHypTheory,
      setConfidence: setHypConfidence,
      submit: submitHypothesis,
      remove: (id) => setHypotheses((p) => p.filter((x) => x.id !== id)),
    },
    relationshipForm: {
      source: relSource,
      target: relTarget,
      label: relLabel,
      scope: relScope,
      tenant: relTenant,
      setSource: setRelSource,
      setTarget: setRelTarget,
      setLabel: setRelLabel,
      setScope: setRelScope,
      setTenant: setRelTenant,
      submit: submitRelationship,
      remove: (id) => setUserEdges((p) => p.filter((x) => x.id !== id)),
    },
    nodeForm: {
      label: newNodeLabel,
      attackType: newNodeAttackType,
      tactic: newNodeTactic,
      integration: newNodeIntegration,
      severity: newNodeSeverity,
      artifactType: newNodeArtifactType,
      alertType: newNodeAlertType,
      actor: newNodeActor,
      platform: newNodePlatform,
      description: newNodeDescription,
      parentId: newNodeParentId,
      setLabel: setNewNodeLabel,
      setAttackType: setNewNodeAttackType,
      setTactic: setNewNodeTactic,
      setIntegration: setNewNodeIntegration,
      setSeverity: setNewNodeSeverity,
      setArtifactType: setNewNodeArtifactType,
      setAlertType: setNewNodeAlertType,
      setActor: setNewNodeActor,
      setPlatform: setNewNodePlatform,
      setDescription: setNewNodeDescription,
      setParentId: setNewNodeParentId,
      submit: submitNode,
    },
    options: {
      tenants: TENANTS,
      attackTypes: ATTACK_TYPES,
      tactics: TACTICS,
      integrations: INTEGRATIONS,
      artifactTypes: ARTIFACT_TYPES,
      alertTypes: ALERT_TYPES,
    },
  }), [
    sidePanel,
    activeNode,
    activeGroup,
    groups,
    allNodes,
    nodeAlerts,
    nodeHypotheses,
    alerts,
    hypotheses,
    userEdges,
    allEdges,
    alertName,
    alertNodeId,
    alertCondition,
    hypTitle,
    hypSource,
    hypTarget,
    hypTheory,
    hypConfidence,
    relSource,
    relTarget,
    relLabel,
    relScope,
    relTenant,
    newNodeLabel,
    newNodeAttackType,
    newNodeTactic,
    newNodeIntegration,
    newNodeSeverity,
    newNodeArtifactType,
    newNodeAlertType,
    newNodeActor,
    newNodePlatform,
    newNodeDescription,
    newNodeParentId,
  ]);

  return (
    <div style={{ fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <ThreatIntelTopControls
        viewMode={viewMode}
        viewFilter={viewFilter}
        filterOptions={filterOptions}
        searchKey={searchKey}
        searchValue={searchValue}
        includeNeighbors={includeNeighbors}
        selectedCount={selectedCount}
        focusedGroup={Boolean(focusedGroup)}
        visibleCount={visibleNodeIds.size}
        totalCount={allNodes.length}
        searchable={SEARCHABLE}
        onViewModeChange={(mode) => { setViewMode(mode); setViewFilter('all'); }}
        onViewFilterChange={setViewFilter}
        onSearchKeyChange={setSearchKey}
        onSearchValueChange={setSearchValue}
        onRunSearch={runSearch}
        onClearSearch={clearSearch}
        onIncludeNeighborsChange={setIncludeNeighbors}
        onCreateGroup={createGroup}
        onBackFromGroup={() => setFocusedGroupId(null)}
        onOpenPanel={setSidePanel}
      />

      <TenantRelationshipControls
        relationshipMode={relationshipMode}
        activeTenant={activeTenant}
        tenants={TENANTS}
        onRelationshipModeChange={setRelationshipMode}
        onTenantChange={(tenant) => setActiveTenant(tenant as Tenant)}
      />

      <HopDepthControls
        hopDepth={hopDepth}
        hasAnchor={Boolean(activeNodeId && !activeNodeId.startsWith('group-'))}
        onHopDepthChange={(depth) => {
          setHopDepth(depth);
          if (depth > 0) {
            const anchor = (activeNodeId && !activeNodeId.startsWith('group-'))
              ? activeNodeId
              : allNodes.find((n) => visibleNodeIds.has(n.id))?.id ?? null;
            setHopAnchorId(anchor);
          } else {
            setHopAnchorId(null);
          }
        }}
      />

      {groups.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {groups.map((g) => (
            <div
              key={g.id}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '4px 10px', background: '#ecfdf5', color: '#065f46',
                border: '1px solid #a7f3d0', borderRadius: 8, fontSize: 12,
              }}
            >
              <span>{g.label} ({g.members.length})</span>
              <button
                onClick={() => setGroups((p) => p.filter((x) => x.id !== g.id))}
                style={{ border: 'none', background: '#dc2626', color: '#fff', cursor: 'pointer', borderRadius: 4, padding: '1px 6px' }}
              >
                x
              </button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 340px', gap: 12, alignItems: 'start' }}>
        <div
          ref={containerRef}
          style={{ width: '100%', height: 620, border: '1px solid #e2e8f0', borderRadius: 8, background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)' }}
        />

        <ThreatIntelSidePanel controller={sidePanelController} />
      </div>

      <ThreatIntelLegend
        viewMode={viewMode}
        attackColor={ATTACK_COLOR}
        tacticColor={TACTIC_COLOR}
        integrationColor={INTEGRATION_COLOR}
      />
    </div>
  );
};

export default G6ThreatIntelGraph;
