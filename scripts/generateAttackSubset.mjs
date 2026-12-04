/**
 * Run once: node scripts/generateAttackSubset.mjs
 * Writes src/data/attackSubset.json with at most 100 nodes (15 tactics + 85 techniques)
 * and the relevant relationships for the G6 graph.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

console.log('Loading enterprise-attack.json …');
const bundle = JSON.parse(readFileSync(resolve(root, 'enterprise-attack.json'), 'utf-8'));
const objects = bundle.objects;

// ── Tactics ─────────────────────────────────────────────────────────────────
const tactics = objects.filter(
  (o) => o.type === 'x-mitre-tactic' && !o.x_mitre_deprecated,
);
console.log(`Tactics found: ${tactics.length}`);

// Build shortname → id map
const shortnameToId = new Map(tactics.map((t) => [t.x_mitre_shortname, t.id]));
const tacticIds = new Set(tactics.map((t) => t.id));

// ── Techniques (non-revoked, non-deprecated, non-subtechnique) ───────────────
const techniques = objects
  .filter(
    (o) =>
      o.type === 'attack-pattern' &&
      !o.revoked &&
      !o.x_mitre_deprecated &&
      !o.x_mitre_is_subtechnique,
  )
  .slice(0, 15);
console.log(`Techniques selected: ${techniques.length}`);

const techniqueIds = new Set(techniques.map((t) => t.id));

// ── Build G6 nodes ────────────────────────────────────────────────────────────
const nodes = [
  ...tactics.map((t) => ({
    id: t.id,
    data: {
      label: t.name,
      nodeType: 'tactic',
      shortname: t.x_mitre_shortname,
      description: (t.description ?? '').slice(0, 200),
    },
  })),
  ...techniques.map((ap) => {
    const externalId = ap.external_references?.find(
      (r) => r.source_name === 'mitre-attack',
    )?.external_id;
    return {
      id: ap.id,
      data: {
        label: ap.name,
        nodeType: 'technique',
        externalId,
        platforms: ap.x_mitre_platforms ?? [],
        description: (ap.description ?? '').slice(0, 200),
      },
    };
  }),
];

// ── Build G6 edges via kill_chain_phases ─────────────────────────────────────
const edges = [];
let counter = 0;
for (const ap of techniques) {
  for (const phase of ap.kill_chain_phases ?? []) {
    if (phase.kill_chain_name !== 'mitre-attack') continue;
    const tacticId = shortnameToId.get(phase.phase_name);
    if (!tacticId) continue;
    edges.push({
      id: `edge-${counter++}`,
      source: ap.id,
      target: tacticId,
      data: { label: 'uses' },
    });
  }
}

console.log(`Nodes: ${nodes.length}, Edges: ${edges.length}`);

// ── Write output ──────────────────────────────────────────────────────────────
const outDir = resolve(root, 'src', 'data');
mkdirSync(outDir, { recursive: true });
const outPath = resolve(outDir, 'attackSubset.json');
writeFileSync(outPath, JSON.stringify({ nodes, edges }, null, 2), 'utf-8');
console.log(`Written to ${outPath}`);
