import type { FC } from 'react';
import type {
  Confidence,
  SidePanelMode,
  Tenant,
  ThreatIntelSidePanelController,
} from './types';

type Props = {
  controller: ThreatIntelSidePanelController;
};

const btnBase = {
  border: 'none', borderRadius: 6, cursor: 'pointer',
  fontSize: 12, fontWeight: 600, padding: '6px 12px',
} as const;

const inputStyle = {
  border: '1px solid #cbd5e1', borderRadius: 6,
  padding: '6px 10px', fontSize: 12, width: '100%',
  boxSizing: 'border-box' as const, color: '#334155',
};

const fieldLabel = { fontSize: 11, color: '#475569', fontWeight: 600, marginBottom: 3, display: 'block' as const };

const ThreatIntelSidePanel: FC<Props> = (props) => {
  const { controller } = props;
  const {
    view,
    alertForm,
    hypothesisForm,
    relationshipForm,
    nodeForm,
    options,
  } = controller;
  const {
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
    severityBadge,
  } = view;

  const activeNodeTenants = activeNode
    ? Array.from(
        new Set(
          [
            ...(activeNode.tenants ?? []),
            ...allEdges
            .filter((e) => e.tenant && (e.source === activeNode.id || e.target === activeNode.id))
            .map((e) => e.tenant as Tenant),
          ],
        ),
      )
    : [];

  const activeGroupTenants = activeGroup
    ? Array.from(
        new Set(
          [
            ...allNodes
              .filter((n) => activeGroup.members.includes(n.id))
              .flatMap((n) => n.tenants ?? []),
            ...allEdges
            .filter(
              (e) =>
                e.tenant &&
                (activeGroup.members.includes(e.source) || activeGroup.members.includes(e.target)),
            )
            .map((e) => e.tenant as Tenant),
          ],
        ),
      )
    : [];

  const relationshipEntities = [
    ...allNodes.map((node) => ({ id: node.id, label: node.label, kind: 'node' as const })),
    ...groups.map((group) => ({ id: group.id, label: group.label, kind: 'group' as const })),
  ];

  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', padding: 14, minHeight: 300, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 6, borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}>
        {(['details', 'add-alert', 'add-hypothesis', 'add-relationship', 'add-node'] as SidePanelMode[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setSidePanel(tab)}
            style={{
              ...btnBase,
              padding: '4px 8px',
              fontWeight: 400,
              fontSize: 11,
              background: sidePanel === tab ? '#0f172a' : '#f1f5f9',
              color: sidePanel === tab ? '#fff' : '#64748b',
              border: 'none',
            }}
          >
            {tab === 'details' ? 'Details' : tab === 'add-alert' ? 'Alert' : tab === 'add-hypothesis' ? 'Hypothesis' : tab === 'add-relationship' ? 'Relationship' : 'Node'}
          </button>
        ))}
      </div>

      {sidePanel === 'details' && (
        <div style={{ fontSize: 12, color: '#334155', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {!activeNode && !activeGroup && (
            <p style={{ color: '#64748b', margin: 0 }}>Click a node to see full details.</p>
          )}

          {activeNode && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                <strong style={{ fontSize: 13 }}>{activeNode.label}</strong>
                <span style={{ padding: '2px 8px', borderRadius: 12, background: severityBadge[activeNode.severity], fontSize: 11, fontWeight: 600 }}>
                  {activeNode.severity}
                </span>
              </div>

              <div style={{ background: '#f8fafc', borderRadius: 6, padding: 8, display: 'grid', gap: 5 }}>
                {[
                  ['ID', activeNode.id],
                  ['Attack Type', activeNode.attackType],
                  ['Alert Type', activeNode.alertType],
                  ['Artifact', activeNode.artifactType],
                  ['Tactic', activeNode.tactic],
                  ['Integration', activeNode.integration],
                  ['Actor', activeNode.actor],
                  ['Platform', activeNode.platform],
                  ['Parent', activeNode.parentId ?? 'None'],
                  ['Groups', groups.filter((g) => g.members.includes(activeNode.id)).map((g) => g.label).join(', ') || 'None'],
                ].map(([k, v]) => (
                  <div key={k}><strong>{k}:</strong> {v}</div>
                ))}
                {activeNodeTenants.length > 0 && (
                  <div><strong>Tenants:</strong> {activeNodeTenants.join(', ')}</div>
                )}
              </div>

              <p style={{ margin: 0, color: '#475569', fontStyle: 'italic' }}>{activeNode.description}</p>

              {nodeAlerts.length > 0 && (
                <div>
                  <strong>Alerts ({nodeAlerts.length}):</strong>
                  {nodeAlerts.map((a) => (
                    <div key={a.id} style={{ marginTop: 4, padding: '4px 8px', background: '#fef3c7', borderRadius: 5, fontSize: 11 }}>
                      <strong>{a.name}</strong>: {a.condition}
                    </div>
                  ))}
                </div>
              )}

              {nodeHypotheses.length > 0 && (
                <div>
                  <strong>Hypotheses ({nodeHypotheses.length}):</strong>
                  {nodeHypotheses.map((h) => (
                    <div key={h.id} style={{ marginTop: 4, padding: '4px 8px', background: '#ede9fe', borderRadius: 5, fontSize: 11 }}>
                      <strong>{h.title}</strong> ({h.confidence}) - {h.theory.slice(0, 80)}...
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeGroup && !activeNode && (
            <div style={{ display: 'grid', gap: 6 }}>
              <strong style={{ fontSize: 13 }}>{activeGroup.label}</strong>
              <div><strong>ID:</strong> {activeGroup.id}</div>
              <div><strong>Members:</strong> {activeGroup.members.length}</div>
              <div><strong>Member IDs:</strong> {activeGroup.members.join(', ')}</div>
              <div><strong>Member Labels:</strong> {activeGroup.members.map((m) => allNodes.find((n) => n.id === m)?.label ?? m).join(', ')}</div>
              {activeGroupTenants.length > 0 && (
                <div><strong>Tenants:</strong> {activeGroupTenants.join(', ')}</div>
              )}
            </div>
          )}

          <div style={{ marginTop: 4, padding: 8, background: '#f8fafc', borderRadius: 6, fontSize: 11, color: '#475569' }}>
            <strong>Workspace inventory:</strong> {alerts.length} alert{alerts.length !== 1 ? 's' : ''} - {hypotheses.length} hypothesis{hypotheses.length !== 1 ? 'es' : ''} - {userEdges.length} user relationship{userEdges.length !== 1 ? 's' : ''}
          </div>
        </div>
      )}

      {sidePanel === 'add-alert' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
          <strong style={{ fontSize: 13 }}>Define New Alert</strong>
          <label><span style={fieldLabel}>Alert Name</span><input value={alertForm.name} onChange={(e) => alertForm.setName(e.target.value)} style={inputStyle} /></label>
          <label><span style={fieldLabel}>Target Node</span><select value={alertForm.nodeId} onChange={(e) => alertForm.setNodeId(e.target.value)} style={inputStyle}><option value="">- select node -</option>{allNodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select></label>
          <label><span style={fieldLabel}>Condition</span><input value={alertForm.condition} onChange={(e) => alertForm.setCondition(e.target.value)} style={inputStyle} /></label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={alertForm.submit} style={{ ...btnBase, background: '#f59e0b', color: '#fff', flex: 1 }}>Save Alert</button>
            <button onClick={() => setSidePanel('details')} style={{ ...btnBase, background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' }}>Cancel</button>
          </div>
          {alerts.length > 0 && alerts.map((a) => <button key={a.id} onClick={() => alertForm.remove(a.id)} style={{ ...btnBase, background: '#fef3c7', color: '#92400e', textAlign: 'left' as const }}>{a.name}</button>)}
        </div>
      )}

      {sidePanel === 'add-hypothesis' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
          <strong style={{ fontSize: 13 }}>Define New Hypothesis</strong>
          <label><span style={fieldLabel}>Title</span><input value={hypothesisForm.title} onChange={(e) => hypothesisForm.setTitle(e.target.value)} style={inputStyle} /></label>
          <label><span style={fieldLabel}>Source Node</span><select value={hypothesisForm.source} onChange={(e) => hypothesisForm.setSource(e.target.value)} style={inputStyle}><option value="">- source -</option>{allNodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select></label>
          <label><span style={fieldLabel}>Target Node</span><select value={hypothesisForm.target} onChange={(e) => hypothesisForm.setTarget(e.target.value)} style={inputStyle}><option value="">- target -</option>{allNodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select></label>
          <label><span style={fieldLabel}>Theory</span><textarea value={hypothesisForm.theory} onChange={(e) => hypothesisForm.setTheory(e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' as const }} /></label>
          <label><span style={fieldLabel}>Confidence</span><select value={hypothesisForm.confidence} onChange={(e) => hypothesisForm.setConfidence(e.target.value as Confidence)} style={inputStyle}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={hypothesisForm.submit} style={{ ...btnBase, background: '#8b5cf6', color: '#fff', flex: 1 }}>Save Hypothesis</button>
            <button onClick={() => setSidePanel('details')} style={{ ...btnBase, background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' }}>Cancel</button>
          </div>
          {hypotheses.length > 0 && hypotheses.map((h) => <button key={h.id} onClick={() => hypothesisForm.remove(h.id)} style={{ ...btnBase, background: '#ede9fe', color: '#6d28d9', textAlign: 'left' as const }}>{h.title}</button>)}
        </div>
      )}

      {sidePanel === 'add-relationship' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
          <strong style={{ fontSize: 13 }}>Define Custom Relationship</strong>
          <label><span style={fieldLabel}>Source Entity</span><select value={relationshipForm.source} onChange={(e) => relationshipForm.setSource(e.target.value)} style={inputStyle}><option value="">- source -</option>{relationshipEntities.map((entity) => <option key={entity.id} value={entity.id}>{entity.label} [{entity.kind}]</option>)}</select></label>
          <label><span style={fieldLabel}>Target Entity</span><select value={relationshipForm.target} onChange={(e) => relationshipForm.setTarget(e.target.value)} style={inputStyle}><option value="">- target -</option>{relationshipEntities.map((entity) => <option key={entity.id} value={entity.id}>{entity.label} [{entity.kind}]</option>)}</select></label>
          <label><span style={fieldLabel}>Relationship Label</span><input value={relationshipForm.label} onChange={(e) => relationshipForm.setLabel(e.target.value)} style={inputStyle} /></label>
          <label><span style={fieldLabel}>Relationship Scope</span><select value={relationshipForm.scope} onChange={(e) => relationshipForm.setScope(e.target.value as 'generic' | 'tenant')} style={inputStyle}><option value="generic">generic</option><option value="tenant">tenant</option></select></label>
          {relationshipForm.scope === 'tenant' && <label><span style={fieldLabel}>Tenant</span><select value={relationshipForm.tenant} onChange={(e) => relationshipForm.setTenant(e.target.value as Tenant)} style={inputStyle}>{options.tenants.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={relationshipForm.submit} style={{ ...btnBase, background: '#0369a1', color: '#fff', flex: 1 }}>Add Relationship</button>
            <button onClick={() => setSidePanel('details')} style={{ ...btnBase, background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' }}>Cancel</button>
          </div>
          {userEdges.length > 0 && userEdges.map((r) => <button key={r.id} onClick={() => relationshipForm.remove(r.id)} style={{ ...btnBase, background: '#e0f2fe', color: '#0369a1', textAlign: 'left' as const }}>{r.relation}</button>)}
        </div>
      )}

      {sidePanel === 'add-node' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
          <strong style={{ fontSize: 13 }}>Add New Node</strong>
          <label><span style={fieldLabel}>Node Label</span><input value={nodeForm.label} onChange={(e) => nodeForm.setLabel(e.target.value)} style={inputStyle} /></label>
          <label><span style={fieldLabel}>Artifact Type</span><select value={nodeForm.artifactType} onChange={(e) => nodeForm.setArtifactType(e.target.value as any)} style={inputStyle}>{options.artifactTypes.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
          <label><span style={fieldLabel}>Alert Type</span><select value={nodeForm.alertType} onChange={(e) => nodeForm.setAlertType(e.target.value as any)} style={inputStyle}>{options.alertTypes.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
          <label><span style={fieldLabel}>Attack Type</span><select value={nodeForm.attackType} onChange={(e) => nodeForm.setAttackType(e.target.value as any)} style={inputStyle}>{options.attackTypes.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
          <label><span style={fieldLabel}>Tactic</span><select value={nodeForm.tactic} onChange={(e) => nodeForm.setTactic(e.target.value as any)} style={inputStyle}>{options.tactics.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
          <label><span style={fieldLabel}>Integration</span><select value={nodeForm.integration} onChange={(e) => nodeForm.setIntegration(e.target.value as any)} style={inputStyle}>{options.integrations.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
          <label><span style={fieldLabel}>Severity</span><select value={nodeForm.severity} onChange={(e) => nodeForm.setSeverity(e.target.value as any)} style={inputStyle}>{(['low', 'medium', 'high', 'critical'] as Confidence[]).map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <label><span style={fieldLabel}>Actor</span><input value={nodeForm.actor} onChange={(e) => nodeForm.setActor(e.target.value)} style={inputStyle} /></label>
          <label><span style={fieldLabel}>Platform</span><input value={nodeForm.platform} onChange={(e) => nodeForm.setPlatform(e.target.value)} style={inputStyle} /></label>
          <label><span style={fieldLabel}>Description</span><textarea value={nodeForm.description} onChange={(e) => nodeForm.setDescription(e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' as const }} /></label>
          <label><span style={fieldLabel}>Parent Node</span><select value={nodeForm.parentId} onChange={(e) => nodeForm.setParentId(e.target.value)} style={inputStyle}><option value="">- none -</option>{allNodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select></label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={nodeForm.submit} style={{ ...btnBase, background: '#16a34a', color: '#fff', flex: 1 }}>Add Node</button>
            <button onClick={() => setSidePanel('details')} style={{ ...btnBase, background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ThreatIntelSidePanel;
