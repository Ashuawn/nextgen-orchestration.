import { useEffect, useMemo, useRef, useState } from 'react';
import { Graph } from '@antv/g6';
import type { IElementEvent } from '@antv/g6';

type DomainKey = 'file' | 'process' | 'memory';

type LeafNode = {
  id: string;
  label: string;
};

type CapabilityNode = {
  id: string;
  label: string;
  children: LeafNode[];
};

type DomainNode = {
  id: DomainKey;
  label: string;
  color: string;
  capabilities: CapabilityNode[];
};

type DrillState =
  | { level: 'root' }
  | { level: 'domain'; domainId: DomainKey }
  | { level: 'capability'; domainId: DomainKey; capabilityId: string };

type RenderNode = {
  id: string;
  data: {
    label: string;
    nodeType: 'domain' | 'capability' | 'signal' | 'center';
    color?: string;
  };
  style?: {
    x?: number;
    y?: number;
  };
};

type RenderEdge = {
  id: string;
  source: string;
  target: string;
  data?: {
    label?: string;
  };
};

const DOMAIN_DATA: DomainNode[] = [
  {
    id: 'file',
    label: 'File',
    color: '#0ea5e9',
    capabilities: [
      {
        id: 'file-integrity',
        label: 'Integrity Monitoring',
        children: [
          { id: 'file-hash-drift', label: 'Hash Drift Alert' },
          { id: 'file-perm-change', label: 'Permission Delta' },
          { id: 'file-owner-change', label: 'Owner/Group Flip' },
          { id: 'file-tamper-sequence', label: 'Tamper Sequence' },
        ],
      },
      {
        id: 'file-access-patterns',
        label: 'Access Patterns',
        children: [
          { id: 'file-burst-read', label: 'Burst Read Activity' },
          { id: 'file-offhours-write', label: 'Off-hours Writes' },
          { id: 'file-rare-path-touch', label: 'Rare Path Touch' },
          { id: 'file-hidden-extension', label: 'Hidden Extension Rename' },
        ],
      },
      {
        id: 'file-sensitive-assets',
        label: 'Sensitive Assets',
        children: [
          { id: 'file-secrets-access', label: 'Secrets File Access' },
          { id: 'file-key-material-read', label: 'Key Material Read' },
          { id: 'file-config-overwrite', label: 'Config Overwrite' },
          { id: 'file-policy-bypass', label: 'Policy File Bypass' },
        ],
      },
    ],
  },
  {
    id: 'process',
    label: 'Process',
    color: '#f59e0b',
    capabilities: [
      {
        id: 'proc-execution-chain',
        label: 'Execution Chain',
        children: [
          { id: 'proc-parent-anomaly', label: 'Parent Anomaly' },
          { id: 'proc-orphan-spawn', label: 'Orphan Spawn' },
          { id: 'proc-lolbin-sequence', label: 'LOLBin Sequence' },
          { id: 'proc-multi-stage', label: 'Multi-stage Chain' },
        ],
      },
      {
        id: 'proc-privilege-signals',
        label: 'Privilege Signals',
        children: [
          { id: 'proc-token-escalation', label: 'Token Escalation' },
          { id: 'proc-sudo-burst', label: 'Sudo Burst' },
          { id: 'proc-debug-attach', label: 'Debug Attach' },
          { id: 'proc-credential-dump', label: 'Credential Dump Behavior' },
        ],
      },
      {
        id: 'proc-runtime-evasion',
        label: 'Runtime Evasion',
        children: [
          { id: 'proc-injection-pattern', label: 'Injection Pattern' },
          { id: 'proc-entropy-spike', label: 'Binary Entropy Spike' },
          { id: 'proc-sleep-obfuscation', label: 'Sleep Obfuscation' },
          { id: 'proc-api-unhooking', label: 'API Unhooking' },
        ],
      },
    ],
  },
  {
    id: 'memory',
    label: 'Memory',
    color: '#8b5cf6',
    capabilities: [
      {
        id: 'mem-allocation-signals',
        label: 'Allocation Signals',
        children: [
          { id: 'mem-rwx-region', label: 'RWX Region Creation' },
          { id: 'mem-protect-flip', label: 'Protection Flip' },
          { id: 'mem-heap-spray-shape', label: 'Heap Spray Shape' },
          { id: 'mem-large-page-abuse', label: 'Large Page Abuse' },
        ],
      },
      {
        id: 'mem-cross-process',
        label: 'Cross-process Access',
        children: [
          { id: 'mem-remote-write', label: 'Remote Memory Write' },
          { id: 'mem-thread-hijack', label: 'Thread Hijack' },
          { id: 'mem-handle-dup', label: 'Handle Duplication' },
          { id: 'mem-code-cave', label: 'Code Cave Reuse' },
        ],
      },
      {
        id: 'mem-resident-artifacts',
        label: 'Resident Artifacts',
        children: [
          { id: 'mem-unbacked-exec', label: 'Unbacked Executable Region' },
          { id: 'mem-string-decrypt-loop', label: 'String Decrypt Loop' },
          { id: 'mem-syscall-stub', label: 'Syscall Stub Pattern' },
          { id: 'mem-reflective-loader', label: 'Reflective Loader Trait' },
        ],
      },
    ],
  },
];

const byId = new Map(DOMAIN_DATA.map((d) => [d.id, d]));

const hexPoint = (index: number, centerX: number, centerY: number, radius: number) => {
  if (index === 0) return { x: centerX, y: centerY };

  const directions = [
    [1, 0],
    [0.5, 0.866],
    [-0.5, 0.866],
    [-1, 0],
    [-0.5, -0.866],
    [0.5, -0.866],
  ];

  let layer = 1;
  let maxAtLayer = 1;
  while (maxAtLayer + 6 * layer < index + 1) {
    maxAtLayer += 6 * layer;
    layer += 1;
  }

  let offset = index - maxAtLayer;
  let q = layer;
  let r = 0;

  for (let side = 0; side < 6; side += 1) {
    const step = Math.min(layer, offset);
    q += directions[side][0] * step;
    r += directions[side][1] * step;
    offset -= step;
    if (offset <= 0) break;
  }

  return {
    x: centerX + q * radius,
    y: centerY + r * radius,
  };
};

const G6DomainHoneycomb = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const [drill, setDrill] = useState<DrillState>({ level: 'root' });

  const view = useMemo(() => {
    const nodes: RenderNode[] = [];
    const edges: RenderEdge[] = [];

    if (drill.level === 'root') {
      DOMAIN_DATA.forEach((domain, idx) => {
        const p = hexPoint(idx + 1, 0, 0, 150);
        nodes.push({
          id: domain.id,
          data: {
            label: domain.label,
            nodeType: 'domain',
            color: domain.color,
          },
          style: { x: p.x, y: p.y },
        });
      });

      // Explicit cross-domain relationships at the top level.
      edges.push(
        {
          id: 'rel-file-process',
          source: 'file',
          target: 'process',
          data: { label: 'executed by' },
        },
        {
          id: 'rel-process-memory',
          source: 'process',
          target: 'memory',
          data: { label: 'allocates / reads' },
        },
        {
          id: 'rel-memory-file',
          source: 'memory',
          target: 'file',
          data: { label: 'maps / persists to' },
        },
      );

      return { nodes, edges, title: 'Root: File / Process / Memory' };
    }

    const domain = byId.get(drill.domainId);
    if (!domain) return { nodes, edges, title: 'Invalid selection' };

    if (drill.level === 'domain') {
      nodes.push({
        id: `center-${domain.id}`,
        data: { label: domain.label, nodeType: 'center', color: domain.color },
        style: { x: 0, y: 0 },
      });

      domain.capabilities.forEach((cap, idx) => {
        const p = hexPoint(idx + 1, 0, 0, 170);
        nodes.push({
          id: cap.id,
          data: { label: cap.label, nodeType: 'capability', color: domain.color },
          style: { x: p.x, y: p.y },
        });
        edges.push({ id: `edge-${domain.id}-${cap.id}`, source: `center-${domain.id}`, target: cap.id });
      });

      return { nodes, edges, title: `${domain.label}: capabilities` };
    }

    const cap = domain.capabilities.find((c) => c.id === drill.capabilityId);
    if (!cap) return { nodes, edges, title: 'Invalid capability' };

    nodes.push({
      id: `center-${cap.id}`,
      data: { label: cap.label, nodeType: 'center', color: domain.color },
      style: { x: 0, y: 0 },
    });

    cap.children.forEach((leaf, idx) => {
      const p = hexPoint(idx + 1, 0, 0, 145);
      nodes.push({
        id: leaf.id,
        data: { label: leaf.label, nodeType: 'signal', color: domain.color },
        style: { x: p.x, y: p.y },
      });
      edges.push({ id: `edge-${cap.id}-${leaf.id}`, source: `center-${cap.id}`, target: leaf.id });
    });

    return { nodes, edges, title: `${domain.label} / ${cap.label}: signals` };
  }, [drill]);

  useEffect(() => {
    if (!containerRef.current) return;

    const width = containerRef.current.clientWidth || 980;
    const height = 620;

    if (graphRef.current) {
      graphRef.current.destroy();
      graphRef.current = null;
    }

    const buildTriangularRows = (
      count: number,
      centerX: number,
      startY: number,
      xGap: number,
      yGap: number,
    ) => {
      const points: Array<{ x: number; y: number }> = [];
      let placed = 0;
      let row = 1;

      while (placed < count) {
        const inRow = Math.min(row, count - placed);
        const rowWidth = (inRow - 1) * xGap;
        const rowY = startY + (row - 1) * yGap;

        for (let col = 0; col < inRow; col += 1) {
          points.push({
            x: centerX - rowWidth / 2 + col * xGap,
            y: rowY,
          });
        }

        placed += inRow;
        row += 1;
      }

      return points;
    };

    const centeredNodes: RenderNode[] = drill.level === 'root'
      ? (() => {
      // Root triangular honeycomb: 1 node on top, 2 nodes on the next row.
      const order: DomainKey[] = ['process', 'file', 'memory'];
      const sorted = [...view.nodes].sort(
        (a, b) => order.indexOf(a.id as DomainKey) - order.indexOf(b.id as DomainKey),
      );

      const xGap = Math.max(130, Math.min(230, Math.floor(width / 3.2)));
      const yGap = Math.max(95, Math.min(145, Math.floor(height / 4.8)));
      const topY = Math.floor(height * 0.34);
      const points = buildTriangularRows(sorted.length, width / 2, topY, xGap, yGap);

      return sorted.map((node, idx) => ({
        ...node,
        style: {
          x: points[idx]?.x ?? width / 2,
          y: points[idx]?.y ?? height / 2,
        },
      }));
    })()
      : (() => {
      // Drill-down triangular honeycomb: keep center node and place children as triangular rows below.
      const centerNode = view.nodes.find((n) => n.data.nodeType === 'center');
      const children = view.nodes.filter((n) => n.data.nodeType !== 'center');

      const centerX = width / 2;
      const centerY = Math.floor(height * 0.3);
      const xGap = Math.max(120, Math.min(180, Math.floor(width / 5.4)));
      const yGap = Math.max(90, Math.min(120, Math.floor(height / 6.2)));
      const childStartY = centerY + yGap;

      const childPoints = buildTriangularRows(children.length, centerX, childStartY, xGap, yGap);

      const arranged = children.map((node, idx) => ({
        ...node,
        style: {
          x: childPoints[idx]?.x ?? centerX,
          y: childPoints[idx]?.y ?? childStartY,
        },
      }));

      if (centerNode) {
        arranged.unshift({
          ...centerNode,
          style: {
            x: centerX,
            y: centerY,
          },
        });
      }

      return arranged;
    })();

    const graph = new Graph({
      container: containerRef.current,
      width,
      height,
      data: { nodes: centeredNodes, edges: view.edges },
      node: {
        style: {
          labelText: (d) => d.data?.label as string,
          labelPlacement: 'bottom',
          labelFontSize: 11,
          fill: (d) => (d.data?.color as string) || '#64748b',
          stroke: (d) => (d.data?.color as string) || '#475569',
          lineWidth: 2,
          size: (d) => {
            const type = d.data?.nodeType as string;
            if (type === 'center') return 58;
            if (type === 'domain') return 52;
            if (type === 'capability') return 42;
            return 34;
          },
        },
        state: {
          hover: {
            shadowColor: '#0f172a',
            shadowBlur: 14,
            lineWidth: 3,
          },
        },
      },
      edge: {
        style: {
          stroke: '#94a3b8',
          lineWidth: 1.4,
          opacity: 0.7,
          endArrow: true,
          labelText: (d) => d.data?.label as string,
          labelFontSize: 10,
          labelBackground: true,
          labelBackgroundFill: '#ffffff',
          labelBackgroundOpacity: 0.9,
        },
      },
      layout: { type: 'preset' },
      behaviors: ['drag-canvas', 'zoom-canvas'],
    });

    graph.on('node:mouseenter', async (e: IElementEvent) => {
      if (!e.target.id) return;
      await graph.setElementState(e.target.id as string, 'hover', true);
    });

    graph.on('node:mouseleave', async (e: IElementEvent) => {
      if (!e.target.id) return;
      await graph.setElementState(e.target.id as string, 'hover', false);
    });

    graph.on('node:click', (e: IElementEvent) => {
      const id = e.target.id as string;
      if (!id) return;

      if (drill.level === 'root') {
        const domain = byId.get(id as DomainKey);
        if (domain) setDrill({ level: 'domain', domainId: domain.id });
        return;
      }

      if (drill.level === 'domain') {
        const domain = byId.get(drill.domainId);
        const cap = domain?.capabilities.find((c) => c.id === id);
        if (cap) {
          setDrill({ level: 'capability', domainId: drill.domainId, capabilityId: cap.id });
        }
      }
    });

    graph.render();
    graphRef.current = graph;

    return () => {
      if (graphRef.current) {
        graphRef.current.destroy();
        graphRef.current = null;
      }
    };
  }, [view, drill]);

  const goBack = () => {
    if (drill.level === 'capability') {
      setDrill({ level: 'domain', domainId: drill.domainId });
      return;
    }

    if (drill.level === 'domain') {
      setDrill({ level: 'root' });
    }
  };

  const breadcrumb =
    drill.level === 'root'
      ? 'Root'
      : drill.level === 'domain'
        ? `Root / ${byId.get(drill.domainId)?.label ?? drill.domainId}`
        : `Root / ${byId.get(drill.domainId)?.label ?? drill.domainId} / ${drill.capabilityId}`;

  return (
    <div style={{ fontFamily: 'sans-serif', maxWidth: 1120, margin: '0 auto', textAlign: 'center' }}>
      <div
        style={{
          marginBottom: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <button
          onClick={goBack}
          disabled={drill.level === 'root'}
          style={{
            padding: '6px 12px',
            background: drill.level === 'root' ? '#e2e8f0' : '#0f172a',
            color: drill.level === 'root' ? '#94a3b8' : '#fff',
            border: 'none',
            borderRadius: 6,
            cursor: drill.level === 'root' ? 'not-allowed' : 'pointer',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          Back
        </button>

        <span style={{ fontSize: 13, color: '#334155' }}>{breadcrumb}</span>
        <span style={{ fontSize: 12, color: '#64748b' }}>{view.title}</span>
      </div>

      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '620px',
          border: '1px solid #e2e8f0',
          borderRadius: 10,
          background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
        }}
      />

      <p style={{ marginTop: 8, fontSize: 12, color: '#64748b' }}>
        Triangular honeycomb drill-down: click a domain, then capability, to explore nested File/Process/Memory telemetry signals.
      </p>
    </div>
  );
};

export default G6DomainHoneycomb;
