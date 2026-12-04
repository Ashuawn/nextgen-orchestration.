import type { FC } from 'react';
import type { AttackType, Integration, Tactic, ViewMode } from './types';

type Props = {
  viewMode: ViewMode;
  attackColor: Record<AttackType, string>;
  tacticColor: Record<Tactic, string>;
  integrationColor: Record<Integration, string>;
};

const ThreatIntelLegend: FC<Props> = ({ viewMode, attackColor, tacticColor, integrationColor }) => {
  return (
    <div style={{ fontSize: 11, color: '#64748b', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      <strong>Legend:</strong>
      {viewMode === 'attack-type' && Object.entries(attackColor).map(([k, v]) => (
        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: v, display: 'inline-block' }} />
          {k}
        </span>
      ))}
      {viewMode === 'tactic' && Object.entries(tacticColor).map(([k, v]) => (
        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: v, display: 'inline-block' }} />
          {k}
        </span>
      ))}
      {viewMode === 'integration' && Object.entries(integrationColor).map(([k, v]) => (
        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: v, display: 'inline-block' }} />
          {k}
        </span>
      ))}
      <span>|</span>
      <span>Border = severity</span>
      <span>| Blue dashed = tenant relationship | Purple dashed = user relationship | Green dashed = group relationship</span>
      <span>| Shapes: circle=execution, diamond=credential, hexagon=exfiltration, rectangle=persistence</span>
    </div>
  );
};

export default ThreatIntelLegend;
