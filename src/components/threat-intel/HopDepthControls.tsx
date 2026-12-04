import type { FC } from 'react';

type Props = {
  hopDepth: number;
  hasAnchor: boolean;
  onHopDepthChange: (depth: number) => void;
};

const HopDepthControls: FC<Props> = ({ hopDepth, hasAnchor, onHopDepthChange }) => {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <strong style={{ fontSize: 13, color: '#334155' }}>Hop Depth:</strong>
      <select
        value={hopDepth}
        onChange={(e) => onHopDepthChange(Number(e.target.value))}
        style={{ border: '1px solid #cbd5e1', borderRadius: 6, padding: '6px 8px', fontSize: 12 }}
      >
        {[0, 1, 2, 3, 4].map((depth) => (
          <option key={depth} value={depth}>{depth}</option>
        ))}
      </select>
      <span style={{ fontSize: 12, color: '#64748b' }}>
        {hasAnchor ? 'Anchor = active node' : 'Select a node to apply hop filtering'}
      </span>
    </div>
  );
};

export default HopDepthControls;
