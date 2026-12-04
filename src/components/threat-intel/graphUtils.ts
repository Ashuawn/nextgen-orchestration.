import type { IntelEdge, IntelNode } from './types';

export function positionByGrouping<K extends string>(
  nodes: IntelNode[],
  getKey: (n: IntelNode) => K,
  width: number,
  height: number,
): Map<string, { x: number; y: number }> {
  const buckets = new Map<K, IntelNode[]>();
  nodes.forEach((n) => {
    const k = getKey(n);
    const list = buckets.get(k) ?? [];
    list.push(n);
    buckets.set(k, list);
  });

  const keys = Array.from(buckets.keys());
  const colCount = Math.max(1, keys.length);
  const colW = (width - 80) / colCount;
  const result = new Map<string, { x: number; y: number }>();

  keys.forEach((key, colIdx) => {
    const group = buckets.get(key) ?? [];
    const x = 40 + colIdx * colW + colW / 2;
    const rowGap = Math.min(120, (height - 160) / Math.max(group.length, 1));

    group.forEach((n, rowIdx) => {
      result.set(n.id, { x, y: 100 + rowIdx * rowGap });
    });
  });

  return result;
}

export function getHopNeighborhood(seedId: string, edges: IntelEdge[], maxDepth: number): Set<string> {
  const result = new Set<string>([seedId]);
  if (maxDepth <= 0) return result;

  const adjacency = new Map<string, string[]>();
  edges.forEach((edge) => {
    const from = adjacency.get(edge.source) ?? [];
    from.push(edge.target);
    adjacency.set(edge.source, from);

    const to = adjacency.get(edge.target) ?? [];
    to.push(edge.source);
    adjacency.set(edge.target, to);
  });

  const visited = new Set<string>([seedId]);
  const queue: Array<{ id: string; depth: number }> = [{ id: seedId, depth: 0 }];

  while (queue.length) {
    const item = queue.shift();
    if (!item) break;
    if (item.depth >= maxDepth) continue;

    (adjacency.get(item.id) ?? []).forEach((nextId) => {
      if (visited.has(nextId)) return;
      visited.add(nextId);
      result.add(nextId);
      queue.push({ id: nextId, depth: item.depth + 1 });
    });
  }

  return result;
}
