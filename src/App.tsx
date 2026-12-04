import './App.css'
import G6ThreatIntelGraph from './components/G6ThreatIntelGraph'
import G6ThreatIntelLayoutGraph from './components/G6ThreatIntelLayoutGraph'
import G6CausalityDomainSchemaGraph from './components/G6CausalityDomainSchemaGraph'

function App() {
  return (
    <>
      <section id="center">
        <div>
          <h1>Next Gen POC</h1>
        </div>

        <h2 style={{ fontSize: 16, color: '#475569', margin: '32px 0 8px' }}>
          Causality Domain Schema Graph — JSON Schema to Node/Edge Relations
        </h2>
        <G6CausalityDomainSchemaGraph />

        <h2 style={{ fontSize: 16, color: '#475569', margin: '32px 0 8px' }}>
          Threat Intel Graph — Layout Explorer (Mindmap · Dagre · Force · Radial · Grid · Concentric…)
        </h2>
        <G6ThreatIntelLayoutGraph />

        <h2 style={{ fontSize: 16, color: '#475569', margin: '32px 0 8px' }}>
          Threat Intel Graph — Attack Types / Tactics / Integrations · Alerts · Hypotheses · Relationships
        </h2>
        <G6ThreatIntelGraph />

        {/* <h2 style={{ fontSize: 16, color: '#475569', margin: '32px 0 8px' }}>
          Searchable Threat Graph — Attribute Search + Group Relationships
        </h2>
        <G6SearchableThreatGraph />

        <h2 style={{ fontSize: 16, color: '#475569', margin: '32px 0 8px' }}>
          Tenant Relationship Explorer — Generic vs Tenant + Dynamic Grouping + Multi-Hop Expansion
        </h2>
        <G6TenantRelationshipExplorer /> */}
      </section>
    </>
  )
}

export default App
