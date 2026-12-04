/**
 * Converts a subset of MITRE ATT&CK STIX bundle data into G6 graph format.
 * Limits output to at most 100 nodes:
 *   - All 15 tactics  (x-mitre-tactic)
 *   - Up to 85 non-revoked, non-deprecated attack-patterns (techniques)
 * Edges connect each technique node to its tactic node(s) via kill_chain_phases.
 */

export interface G6Node {
  id: string;
  data: {
    label: string;
    nodeType: 'tactic' | 'technique';
    description?: string;
    platforms?: string[];
    shortname?: string;
    externalId?: string;
  };
}

export interface G6Edge {
  id: string;
  source: string;
  target: string;
  data: {
    label: string;
  };
}

export interface G6GraphData {
  nodes: G6Node[];
  edges: G6Edge[];
}

interface StixObject {
  type: string;
  id: string;
  name?: string;
  description?: string;
  revoked?: boolean;
  x_mitre_deprecated?: boolean;
  x_mitre_shortname?: string;
  x_mitre_platforms?: string[];
  x_mitre_is_subtechnique?: boolean;
  kill_chain_phases?: { kill_chain_name: string; phase_name: string }[];
  external_references?: { source_name: string; external_id?: string }[];
}

interface StixBundle {
  type: 'bundle';
  objects: StixObject[];
}

export function convertAttackToG6(
  bundle: StixBundle,
  maxTechniques = 15,
): G6GraphData {
  const objects = bundle.objects;

  // ── 1. Collect tactics ──────────────────────────────────────────────────────
  const tactics: StixObject[] = objects.filter(
    (o) => o.type === 'x-mitre-tactic' && !o.x_mitre_deprecated,
  );

  // Build a shortname → tactic-id lookup for edge creation
  const shortnameToTacticId = new Map<string, string>();
  for (const t of tactics) {
    if (t.x_mitre_shortname) {
      shortnameToTacticId.set(t.x_mitre_shortname, t.id);
    }
  }

  // ── 2. Collect techniques (non-revoked, non-deprecated, non-subtechnique) ───
  const techniques: StixObject[] = objects
    .filter(
      (o) =>
        o.type === 'attack-pattern' &&
        !o.revoked &&
        !o.x_mitre_deprecated &&
        !o.x_mitre_is_subtechnique,
    )
    .slice(0, maxTechniques);

  // ── 3. Build G6 nodes ───────────────────────────────────────────────────────
  const tacticNodes: G6Node[] = tactics.map((t) => ({
    id: t.id,
    data: {
      label: t.name ?? t.id,
      nodeType: 'tactic',
      description: t.description,
      shortname: t.x_mitre_shortname,
    },
  }));

  const techniqueNodes: G6Node[] = techniques.map((ap) => {
    const externalRef = ap.external_references?.find(
      (r) => r.source_name === 'mitre-attack',
    );
    return {
      id: ap.id,
      data: {
        label: ap.name ?? ap.id,
        nodeType: 'technique',
        description: ap.description,
        platforms: ap.x_mitre_platforms,
        externalId: externalRef?.external_id,
      },
    };
  });

  // ── 4. Build G6 edges (technique → tactic via kill_chain_phases) ────────────
  const edges: G6Edge[] = [];
  let edgeCounter = 0;

  for (const ap of techniques) {
    if (!ap.kill_chain_phases) continue;
    for (const phase of ap.kill_chain_phases) {
      if (phase.kill_chain_name !== 'mitre-attack') continue;
      const tacticId = shortnameToTacticId.get(phase.phase_name);
      if (!tacticId) continue;
      edges.push({
        id: `edge-${edgeCounter++}`,
        source: ap.id,
        target: tacticId,
        data: { label: 'uses' },
      });
    }
  }

  return {
    nodes: [...tacticNodes, ...techniqueNodes],
    edges,
  };
}
