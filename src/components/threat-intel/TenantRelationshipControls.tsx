import type { FC } from 'react';

type RelationshipMode = 'all' | 'generic-only' | 'tenant-only';

type Props = {
  relationshipMode: RelationshipMode;
  activeTenant: string;
  tenants: string[];
  onRelationshipModeChange: (mode: RelationshipMode) => void;
  onTenantChange: (tenant: string) => void;
};

const btnBase = {
  border: '1px solid',
  borderRadius: 6,
  padding: '6px 12px',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
} as const;

const TenantRelationshipControls: FC<Props> = ({
  relationshipMode,
  activeTenant,
  tenants,
  onRelationshipModeChange,
  onTenantChange,
}) => {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <strong style={{ fontSize: 13, color: '#334155' }}>Relationships:</strong>
      {([
        ['all', 'All'],
        ['generic-only', 'Generic'],
        ['tenant-only', 'Tenant'],
      ] as Array<[RelationshipMode, string]>).map(([mode, label]) => (
        <button
          key={mode}
          onClick={() => onRelationshipModeChange(mode)}
          style={{
            ...btnBase,
            borderColor: relationshipMode === mode ? '#0f172a' : '#cbd5e1',
            background: relationshipMode === mode ? '#0f172a' : '#f8fafc',
            color: relationshipMode === mode ? '#fff' : '#475569',
          }}
        >
          {label}
        </button>
      ))}

      <span style={{ fontSize: 12, color: '#64748b' }}>Tenant:</span>
      <select
        value={activeTenant}
        onChange={(e) => onTenantChange(e.target.value)}
        style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 8px', fontSize: 12 }}
      >
        {tenants.map((tenant) => (
          <option key={tenant} value={tenant}>{tenant}</option>
        ))}
      </select>
    </div>
  );
};

export default TenantRelationshipControls;
