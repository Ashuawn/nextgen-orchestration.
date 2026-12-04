import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import type { IElementEvent } from '@antv/g6';

interface SchemaDoc {
  title?: string;
  definitions?: Record<string, unknown>;
}

interface SchemaEntity {
  id: string;
  label: string;
  kind: 'object' | 'enum' | 'primitive';
  requiredCount: number;
  propCount: number;
  enumCount: number;
  description?: string;
}

interface SchemaRelation {
  id: string;
  source: string;
  target: string;
  relation: string;
  edgeType: 'ref' | 'contains' | 'user';
}

interface GroupInfo {
  id: string;
  label: string;
  members: string[];
}

type LayoutKey = 'preset' | 'mindmap' | 'antv-dagre' | 'force' | 'radial' | 'grid' | 'concentric';

const LAYOUTS: Record<LayoutKey, { label: string; config: Record<string, unknown> }> = {
  preset: { label: 'Manual (preset)', config: { type: 'preset' } },
  mindmap: {
    label: 'Mindmap',
    config: {
      type: 'mindmap',
      direction: 'H',
      getId: (d: { id: string }) => d.id,
      getHeight: () => 90,
      getWidth: () => 70,
      getHGap: () => 160,
      getVGap: () => 120,
    },
  },
  'antv-dagre': {
    label: 'Dagre',
    config: { type: 'antv-dagre', rankdir: 'LR', nodesep: 120, ranksep: 180 },
  },
  force: {
    label: 'Force',
    config: {
      type: 'force',
      preventOverlap: true,
      nodeSize: 120,
      nodeSpacing: 40,
      linkDistance: 220,
      nodeStrength: -900,
    },
  },
  radial: {
    label: 'Radial',
    config: {
      type: 'radial',
      preventOverlap: true,
      nodeSize: 120,
      nodeSpacing: 40,
      linkDistance: 220,
      unitRadius: 260,
    },
  },
  grid: {
    label: 'Grid',
    config: { type: 'grid', preventOverlap: true, nodeSize: 80 },
  },
  concentric: {
    label: 'Concentric',
    config: {
      type: 'concentric',
      preventOverlap: true,
      minNodeSpacing: 130,
      nodeSize: 120,
      equidistant: true,
    },
  },
};

const LAYOUT_OPTIONS = Object.entries(LAYOUTS) as Array<
  [LayoutKey, { label: string; config: Record<string, unknown> }]
>;

const btnBase: React.CSSProperties = {
  border: '1px solid #cbd5e1',
  borderRadius: 6,
  padding: '5px 10px',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  background: '#f8fafc',
};

const selectStyle: React.CSSProperties = {
  border: '1px solid #cbd5e1',
  borderRadius: 6,
  padding: '5px 8px',
  fontSize: 12,
};

function safeRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function toEntityKind(def: Record<string, unknown>): SchemaEntity['kind'] {
  if (Array.isArray(def.enum) && def.enum.length > 0) return 'enum';
  if (def.type === 'object' || safeRecord(def.properties) && Object.keys(safeRecord(def.properties)).length > 0) {
    return 'object';
  }
  return 'primitive';
}

function buildSchemaGraph(doc: SchemaDoc): { entities: SchemaEntity[]; relations: SchemaRelation[] } {
  const defs = safeRecord(doc.definitions);
  const entities: SchemaEntity[] = [];
  const relations: SchemaRelation[] = [];

  Object.entries(defs).forEach(([name, rawDef]) => {
    const def = safeRecord(rawDef);
    const properties = safeRecord(def.properties);
    const required = Array.isArray(def.required) ? def.required : [];
    const enumValues = Array.isArray(def.enum) ? def.enum : [];

    entities.push({
      id: name,
      label: name,
      kind: toEntityKind(def),
      requiredCount: required.length,
      propCount: Object.keys(properties).length,
      enumCount: enumValues.length,
      description: typeof def.description === 'string' ? def.description : undefined,
    });

    Object.entries(properties).forEach(([propName, rawProp]) => {
      const prop = safeRecord(rawProp);
      const ref = typeof prop.$ref === 'string' ? prop.$ref : undefined;
      const items = safeRecord(prop.items);
      const itemRef = typeof items.$ref === 'string' ? items.$ref : undefined;

      [ref, itemRef]
        .filter((v): v is string => Boolean(v))
        .forEach((targetRef, idx) => {
          const target = targetRef.replace('#/definitions/', '');
          if (!target || target === name || !defs[target]) return;
          relations.push({
            id: `ref-${name}-${propName}-${idx}-${target}`,
            source: name,
            target,
            relation: propName,
            edgeType: 'ref',
          });
        });
    });

    const allOf = Array.isArray(def.allOf) ? def.allOf : [];
    allOf.forEach((item, idx) => {
      const part = safeRecord(item);
      const ref = typeof part.$ref === 'string' ? part.$ref : undefined;
      if (!ref) return;
      const target = ref.replace('#/definitions/', '');
      if (!target || target === name || !defs[target]) return;
      relations.push({
        id: `allof-${name}-${idx}-${target}`,
        source: name,
        target,
        relation: 'allOf',
        edgeType: 'contains',
      });
    });
  });

  return { entities, relations };
}

const G6CausalityDomainSchemaGraph = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const selectedRef = useRef<Set<string>>(new Set());

  const [schemaDoc, setSchemaDoc] = useState<SchemaDoc | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [layoutKey, setLayoutKey] = useState<LayoutKey>('mindmap');
  const [childLayoutKey, setChildLayoutKey] = useState<LayoutKey>('antv-dagre');
  const [activeParentId, setActiveParentId] = useState<string | null>(null);

  const [groups, setGroups] = useState<GroupInfo[]>([]);
  const [groupCounter, setGroupCounter] = useState(0);
  const [selectedCount, setSelectedCount] = useState(0);
  const [focusedGroupId, setFocusedGroupId] = useState<string | null>(null);

  const [searchValue, setSearchValue] = useState('');
  const [includeNeighbors, setIncludeNeighbors] = useState(false);

  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [hopDepth, setHopDepth] = useState(0);
  const [hopAnchorId, setHopAnchorId] = useState<string | null>(null);

  const [relSource, setRelSource] = useState('');
  const [relTarget, setRelTarget] = useState('');
  const [relLabel, setRelLabel] = useState('references');

  const [userEdges, setUserEdges] = useState<SchemaRelation[]>([]);

  useEffect(() => {
    let ignore = false;
    fetch('/causality-domain-schema.json')
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load schema (${res.status})`);
        return res.json() as Promise<SchemaDoc>;
      })
      .then((json) => {
        if (!ignore) {
          setSchemaDoc(json);
          setLoadError(null);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setLoadError(err instanceof Error ? err.message : 'Unknown error loading schema');
        }
      });
    return () => {
      ignore = true;
    };
  }, []);

  const { entities, relations } = useMemo(() => {
    if (!schemaDoc) return { entities: [], relations: [] };
    return buildSchemaGraph(schemaDoc);
  }, [schemaDoc]);

  const allEdges = useMemo(() => [...relations, ...userEdges], [relations, userEdges]);

  const focusedGroup = useMemo(
    () => groups.find((group) => group.id === focusedGroupId),
    [groups, focusedGroupId],
  );

  const activeNode = useMemo(
    () => entities.find((entity) => entity.id === activeNodeId),
    [entities, activeNodeId],
  );

  const activeGroup = useMemo(
    () => groups.find((group) => group.id === focusedGroupId),
    [groups, focusedGroupId],
  );

  const visibleEntityIds = useMemo(() => {
    let ids = new Set(entities.map((entity) => entity.id));

    const q = searchValue.trim().toLowerCase();
    if (q) {
      const matches = new Set(
        entities
          .filter((entity) => {
            const hay = [
              entity.label,
              entity.kind,
              entity.description ?? '',
              String(entity.requiredCount),
              String(entity.propCount),
              String(entity.enumCount),
            ]
              .join(' ')
              .toLowerCase();
            return hay.includes(q);
          })
          .map((entity) => entity.id),
      );

      if (includeNeighbors) {
        allEdges.forEach((edge) => {
          if (matches.has(edge.source)) matches.add(edge.target);
          if (matches.has(edge.target)) matches.add(edge.source);
        });
      }
      ids = new Set(Array.from(ids).filter((id) => matches.has(id)));
    }

    if (focusedGroup) {
      ids = new Set(Array.from(ids).filter((id) => focusedGroup.members.includes(id)));
    }

    if (hopDepth > 0 && hopAnchorId && ids.has(hopAnchorId)) {
      const frontier = new Set([hopAnchorId]);
      const visited = new Set([hopAnchorId]);
      for (let depth = 0; depth < hopDepth; depth += 1) {
        const next = new Set<string>();
        allEdges.forEach((edge) => {
          if (frontier.has(edge.source) && !visited.has(edge.target)) next.add(edge.target);
          if (frontier.has(edge.target) && !visited.has(edge.source)) next.add(edge.source);
        });
        next.forEach((id) => visited.add(id));
        frontier.clear();
        next.forEach((id) => frontier.add(id));
      }
      ids = new Set(Array.from(ids).filter((id) => visited.has(id)));
    }

    return ids;
  }, [entities, searchValue, includeNeighbors, focusedGroup, hopDepth, hopAnchorId, allEdges]);

  const createGroup = () => {
    const selected = Array.from(selectedRef.current);
    if (selected.length < 2) return;
    const next = groupCounter + 1;
    const group: GroupInfo = {
      id: `group-${next}`,
      label: `Group ${next}`,
      members: selected,
    };
    setGroupCounter(next);
    setGroups((prev) => [...prev, group]);
    setFocusedGroupId(group.id);
    selectedRef.current.clear();
    setSelectedCount(0);
  };

  const removeGroup = (groupId: string) => {
    setGroups((prev) => prev.filter((g) => g.id !== groupId));
    if (focusedGroupId === groupId) setFocusedGroupId(null);
    setUserEdges((prev) => prev.filter((edge) => edge.source !== groupId && edge.target !== groupId));
  };

  const addRelationship = () => {
    if (!relSource || !relTarget || !relLabel.trim() || relSource === relTarget) return;
    const rel: SchemaRelation = {
      id: `user-rel-${Date.now()}`,
      source: relSource,
      target: relTarget,
      relation: relLabel.trim(),
      edgeType: 'user',
    };
    setUserEdges((prev) => [...prev, rel]);
    setRelSource('');
    setRelTarget('');
  };

  const entitiesForRelationship = useMemo(
    () => [
      ...entities.map((entity) => ({ id: entity.id, label: entity.label, kind: entity.kind })),
      ...groups.map((group) => ({ id: group.id, label: group.label, kind: 'group' as const })),
    ],
    [entities, groups],
  );

  const effectiveLayout = activeParentId ? childLayoutKey : layoutKey;

  const buildLayout = useCallback(
    () => {
      const base = { ...LAYOUTS[effectiveLayout].config };
      if ((effectiveLayout === 'mindmap' || effectiveLayout === 'radial') && activeParentId) {
        (base as Record<string, unknown>).root = activeParentId;
        (base as Record<string, unknown>).focusNode = activeParentId;
      }
      return base;
    },
    [effectiveLayout, activeParentId],
  );

  useEffect(() => {
    if (!containerRef.current) return;

    if (graphRef.current) {
      graphRef.current.destroy();
      graphRef.current = null;
    }

    const width = containerRef.current.clientWidth || 1100;
    const height = 920;

    const groupIds = new Set(groups.map((group) => group.id));
    const visibleEntities = entities.filter((entity) => visibleEntityIds.has(entity.id));

    const visibleGroups = groups.filter((group) => {
      if (focusedGroupId === group.id) return true;
      return group.members.some((member) => visibleEntityIds.has(member));
    });

    const membershipEdges = visibleGroups.flatMap((group) =>
      group.members
        .filter((memberId) => visibleEntityIds.has(memberId))
        .map((memberId) => ({
          id: `group-member-${group.id}-${memberId}`,
          source: group.id,
          target: memberId,
          relation: 'contains',
          edgeType: 'contains' as const,
        })),
    );

    const visibleEdges = allEdges.filter(
      (edge) =>
        (visibleEntityIds.has(edge.source) || groupIds.has(edge.source)) &&
        (visibleEntityIds.has(edge.target) || groupIds.has(edge.target)),
    );

    const displayEntities = activeParentId
      ? visibleEntities.filter(
          (entity) =>
            entity.id === activeParentId ||
            visibleEdges.some(
              (edge) =>
                (edge.source === activeParentId && edge.target === entity.id) ||
                (edge.target === activeParentId && edge.source === entity.id),
            ),
        )
      : visibleEntities;

    const displayEntityIds = new Set(displayEntities.map((entity) => entity.id));

    const displayGroups = visibleGroups.filter((group) => {
      if (!activeParentId) return true;
      if (group.id === activeParentId) return true;
      if (group.members.includes(activeParentId)) return true;
      return group.members.some((memberId) => displayEntityIds.has(memberId));
    });

    const displayGroupIds = new Set(displayGroups.map((group) => group.id));

    const displayNodes = [
      ...displayEntities.map((entity) => ({
        id: entity.id,
        data: {
          label: entity.label,
          nodeType: 'entity',
          kind: entity.kind,
          propCount: entity.propCount,
          enumCount: entity.enumCount,
          requiredCount: entity.requiredCount,
          selected: selectedRef.current.has(entity.id),
          inFocusedGroup: focusedGroup ? focusedGroup.members.includes(entity.id) : false,
        },
      })),
      ...displayGroups.map((group) => ({
        id: group.id,
        data: {
          label: `${group.label} (${group.members.length})`,
          nodeType: 'group',
          kind: 'group',
          selected: false,
          inFocusedGroup: focusedGroupId === group.id,
        },
      })),
    ];

    const displayNodeIds = new Set(displayNodes.map((node) => node.id));

    const displayEdges = [...visibleEdges, ...membershipEdges].filter(
      (edge) =>
        displayNodeIds.has(edge.source) &&
        displayNodeIds.has(edge.target) &&
        (!activeParentId ||
          edge.source === activeParentId ||
          edge.target === activeParentId ||
          displayEntityIds.has(edge.source) ||
          displayEntityIds.has(edge.target) ||
          displayGroupIds.has(edge.source) ||
          displayGroupIds.has(edge.target)),
    );

    const graphData = {
      nodes: displayNodes.map((node, index) => ({
        ...node,
        style: {
          x: 120 + (index % 6) * 180,
          y: 140 + Math.floor(index / 6) * 150,
        },
      })),
      edges: displayEdges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        data: {
          relation: edge.relation,
          edgeType: edge.edgeType,
        },
      })),
    };

    const graph = new Graph({
      container: containerRef.current,
      width,
      height,
      data: graphData,
      layout: buildLayout() as never,
      node: {
        style: {
          labelText: (d) => d.data?.label as string,
          labelPlacement: 'bottom',
          labelFontSize: 10,
          size: (d: { data?: Record<string, unknown> }) => {
            const nd = d.data as { nodeType?: string; kind?: string };
            if (nd?.nodeType === 'group') return [180, 54];
            if (nd?.kind === 'object') return [76, 36];
            if (nd?.kind === 'enum') return [64, 64];
            return 44;
          },
          radius: (d: { data?: Record<string, unknown> }) => {
            const nd = d.data as { nodeType?: string };
            if (nd?.nodeType === 'group') return 10;
            return 20;
          },
          fill: (d: { data?: Record<string, unknown> }) => {
            const nd = d.data as {
              nodeType?: string;
              kind?: string;
              selected?: boolean;
              inFocusedGroup?: boolean;
            };
            if (nd?.selected) return '#facc15';
            if (nd?.nodeType === 'group') return nd.inFocusedGroup ? '#bbf7d0' : '#dcfce7';
            if (nd?.inFocusedGroup) return '#86efac';
            if (nd?.kind === 'object') return '#c7d2fe';
            if (nd?.kind === 'enum') return '#fbcfe8';
            return '#bae6fd';
          },
          stroke: (d: { data?: Record<string, unknown> }) => {
            const nd = d.data as {
              nodeType?: string;
              kind?: string;
              selected?: boolean;
              inFocusedGroup?: boolean;
            };
            if (nd?.selected) return '#ca8a04';
            if (nd?.nodeType === 'group') return nd.inFocusedGroup ? '#15803d' : '#16a34a';
            if (nd?.inFocusedGroup) return '#15803d';
            if (nd?.kind === 'object') return '#4f46e5';
            if (nd?.kind === 'enum') return '#be185d';
            return '#0369a1';
          },
          lineWidth: (d: { data?: Record<string, unknown> }) => {
            const nd = d.data as { selected?: boolean; inFocusedGroup?: boolean };
            if (nd.selected || nd.inFocusedGroup) return 3;
            return 2;
          },
        },
      },
      edge: {
        style: {
          stroke: (d: { data?: Record<string, unknown> }) => {
            const ed = d.data as { edgeType?: string };
            if (ed?.edgeType === 'user') return '#7c3aed';
            if (ed?.edgeType === 'contains') return '#22c55e';
            return '#64748b';
          },
          lineWidth: (d: { data?: Record<string, unknown> }) => {
            const ed = d.data as { edgeType?: string };
            if (ed?.edgeType === 'contains') return 1.2;
            return 1.8;
          },
          lineDash: (d: { data?: Record<string, unknown> }) => {
            const ed = d.data as { edgeType?: string };
            if (ed?.edgeType === 'contains') return [6, 4];
            if (ed?.edgeType === 'user') return [4, 4];
            return undefined;
          },
          endArrow: true,
          labelText: (d: { data?: Record<string, unknown> }) => (d.data?.relation as string) ?? '',
          labelFontSize: 9,
          labelBackground: true,
          labelBackgroundFill: '#fff',
          labelBackgroundOpacity: 0.86,
          opacity: 0.85,
        },
      },
      behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element'],
      transforms: ['process-parallel-edges'],
    });

    graph.on('node:click', async (e: IElementEvent) => {
      const nodeId = e.target.id as string;
      if (!nodeId) return;

      if (groupIds.has(nodeId)) {
        setFocusedGroupId((prev) => (prev === nodeId ? null : nodeId));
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

    graph.on('node:dblclick', (e: IElementEvent) => {
      const nodeId = e.target.id as string;
      if (!nodeId || groupIds.has(nodeId)) return;
      const hasNeighbors = displayEdges.some((edge) => edge.source === nodeId || edge.target === nodeId);
      if (!hasNeighbors) return;
      setActiveParentId((prev) => (prev === nodeId ? null : nodeId));
    });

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
    entities,
    groups,
    relations,
    userEdges,
    visibleEntityIds,
    layoutKey,
    childLayoutKey,
    activeParentId,
    focusedGroup,
    focusedGroupId,
    hopDepth,
    buildLayout,
  ]);

  if (loadError) {
    return <div style={{ color: '#b91c1c', fontSize: 13 }}>Failed to load schema: {loadError}</div>;
  }

  const schemaTitle = schemaDoc?.title ?? 'Causality Domain Schema';

  return (
    <div style={{ fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
          padding: '8px 12px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
        }}
      >
        <strong style={{ fontSize: 13, color: '#334155' }}>Schema Graph:</strong>
        <span style={{ fontSize: 12, color: '#334155', fontWeight: 600 }}>{schemaTitle}</span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>Global:</span>
          <select value={layoutKey} onChange={(e) => setLayoutKey(e.target.value as LayoutKey)} style={selectStyle}>
            {LAYOUT_OPTIONS.map(([key, entry]) => (
              <option key={key} value={key}>{entry.label}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 12, color: '#64748b' }}>On parent dbl-click:</span>
          <select value={childLayoutKey} onChange={(e) => setChildLayoutKey(e.target.value as LayoutKey)} style={selectStyle}>
            {LAYOUT_OPTIONS.map(([key, entry]) => (
              <option key={key} value={key}>{entry.label}</option>
            ))}
          </select>
        </div>

        {activeParentId && (
          <button
            onClick={() => setActiveParentId(null)}
            style={{ ...btnBase, background: '#fef2f2', color: '#dc2626', borderColor: '#fca5a5' }}
          >
            Exit child view
          </button>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexWrap: 'wrap',
          padding: '8px 12px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
        }}
      >
        <strong style={{ fontSize: 13, color: '#334155' }}>Search:</strong>
        <input
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          placeholder="Search definitions..."
          style={{ ...selectStyle, width: 240 }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#475569' }}>
          <input
            type="checkbox"
            checked={includeNeighbors}
            onChange={(e) => setIncludeNeighbors(e.target.checked)}
          />
          include neighbors
        </label>

        <span style={{ fontSize: 12, color: '#94a3b8', marginLeft: 8 }}>
          showing {visibleEntityIds.size} / {entities.length} definitions
        </span>

        <button
          onClick={() => {
            setSearchValue('');
            setIncludeNeighbors(false);
          }}
          style={btnBase}
        >
          Clear
        </button>

        {selectedCount >= 2 && (
          <button onClick={createGroup} style={{ ...btnBase, background: '#ecfdf5', color: '#065f46', borderColor: '#a7f3d0' }}>
            + Create Group ({selectedCount})
          </button>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexWrap: 'wrap',
          padding: '8px 12px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
        }}
      >
        <strong style={{ fontSize: 13, color: '#334155' }}>Add Relationship:</strong>
        <select value={relSource} onChange={(e) => setRelSource(e.target.value)} style={selectStyle}>
          <option value="">- source -</option>
          {entitiesForRelationship.map((entry) => (
            <option key={entry.id} value={entry.id}>{entry.label} [{entry.kind}]</option>
          ))}
        </select>
        <select value={relTarget} onChange={(e) => setRelTarget(e.target.value)} style={selectStyle}>
          <option value="">- target -</option>
          {entitiesForRelationship.map((entry) => (
            <option key={entry.id} value={entry.id}>{entry.label} [{entry.kind}]</option>
          ))}
        </select>
        <input
          value={relLabel}
          onChange={(e) => setRelLabel(e.target.value)}
          placeholder="relation"
          style={{ ...selectStyle, width: 160 }}
        />
        <button onClick={addRelationship} style={{ ...btnBase, background: '#eef2ff', color: '#3730a3', borderColor: '#c7d2fe' }}>
          + Add Relationship
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexWrap: 'wrap',
          padding: '8px 12px',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
        }}
      >
        <strong style={{ fontSize: 13, color: '#334155' }}>Hop Depth:</strong>
        <select
          value={hopDepth}
          onChange={(e) => {
            const depth = Number(e.target.value);
            setHopDepth(depth);
            if (depth > 0) {
              setHopAnchorId(activeNodeId);
            } else {
              setHopAnchorId(null);
            }
          }}
          style={selectStyle}
        >
          <option value={0}>0</option>
          <option value={1}>1</option>
          <option value={2}>2</option>
          <option value={3}>3</option>
        </select>
        <span style={{ fontSize: 12, color: '#64748b' }}>
          {hopDepth > 0 ? `Anchor: ${hopAnchorId ?? 'select a node'}` : 'Select node then set hop depth'}
        </span>
      </div>

      {groups.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {groups.map((group) => (
            <div
              key={group.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                background: focusedGroupId === group.id ? '#bbf7d0' : '#ecfdf5',
                color: '#065f46',
                border: focusedGroupId === group.id ? '1px solid #22c55e' : '1px solid #a7f3d0',
                borderRadius: 8,
                fontSize: 12,
              }}
            >
              <button
                onClick={() => setFocusedGroupId((prev) => (prev === group.id ? null : group.id))}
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
                {group.label} ({group.members.length})
              </button>
              <button
                onClick={() => removeGroup(group.id)}
                style={{
                  border: 'none',
                  background: '#dc2626',
                  color: '#fff',
                  cursor: 'pointer',
                  borderRadius: 4,
                  padding: '1px 6px',
                }}
              >
                x
              </button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: 12, alignItems: 'start' }}>
        <div
          ref={containerRef}
          style={{
            width: '100%',
            height: 700,
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            background: activeParentId
              ? 'linear-gradient(180deg, #f5f3ff 0%, #ede9fe 100%)'
              : 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
          }}
        />

        <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', padding: 14, minHeight: 300 }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 14, color: '#334155' }}>Definition Details</h3>
          {!activeNode && !activeGroup && (
            <p style={{ color: '#64748b', fontSize: 12, margin: 0 }}>Click a node/group to inspect details.</p>
          )}

          {activeNode && (
            <div style={{ display: 'grid', gap: 6, fontSize: 12, color: '#334155' }}>
              <div><strong>Name:</strong> {activeNode.label}</div>
              <div><strong>Kind:</strong> {activeNode.kind}</div>
              <div><strong>Properties:</strong> {activeNode.propCount}</div>
              <div><strong>Required:</strong> {activeNode.requiredCount}</div>
              <div><strong>Enum Values:</strong> {activeNode.enumCount}</div>
              <div><strong>Description:</strong> {activeNode.description ?? 'n/a'}</div>
            </div>
          )}

          {activeGroup && (
            <div style={{ display: 'grid', gap: 6, fontSize: 12, color: '#334155' }}>
              <div><strong>Group:</strong> {activeGroup.label}</div>
              <div><strong>ID:</strong> {activeGroup.id}</div>
              <div><strong>Members:</strong> {activeGroup.members.length}</div>
              <div><strong>Member IDs:</strong> {activeGroup.members.join(', ')}</div>
            </div>
          )}

          <div style={{ marginTop: 10, fontSize: 11, color: '#64748b' }}>
            <strong>Legend:</strong>
            <div>Object: Indigo node</div>
            <div>Enum: Pink node</div>
            <div>Primitive/alias: Cyan node</div>
            <div>Group: Green rectangle</div>
            <div>Ref edge: Gray</div>
            <div>Group membership: Green dashed</div>
            <div>User relationship: Purple dashed</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default G6CausalityDomainSchemaGraph;
