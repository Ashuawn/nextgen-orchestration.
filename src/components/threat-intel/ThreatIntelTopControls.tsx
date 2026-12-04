import type { FC } from 'react';
import type { SidePanelMode, ViewMode } from './types';
import type { SearchKey } from './constants';

type Props = {
  viewMode: ViewMode;
  viewFilter: string;
  filterOptions: string[];
  searchKey: SearchKey;
  searchValue: string;
  includeNeighbors: boolean;
  selectedCount: number;
  focusedGroup: boolean;
  visibleCount: number;
  totalCount: number;
  searchable: readonly string[];
  onViewModeChange: (mode: ViewMode) => void;
  onViewFilterChange: (value: string) => void;
  onSearchKeyChange: (value: SearchKey) => void;
  onSearchValueChange: (value: string) => void;
  onRunSearch: () => void;
  onClearSearch: () => void;
  onIncludeNeighborsChange: (checked: boolean) => void;
  onCreateGroup: () => void;
  onBackFromGroup: () => void;
  onOpenPanel: (panel: SidePanelMode) => void;
};

const btnBase = {
  border: 'none', borderRadius: 6, cursor: 'pointer',
  fontSize: 12, fontWeight: 600, padding: '6px 12px',
} as const;

const inputStyle = {
  border: '1px solid #cbd5e1', borderRadius: 6,
  padding: '6px 10px', fontSize: 12,
  boxSizing: 'border-box' as const, color: '#334155',
};

const ThreatIntelTopControls: FC<Props> = ({
  viewMode,
  viewFilter,
  filterOptions,
  searchKey,
  searchValue,
  includeNeighbors,
  selectedCount,
  focusedGroup,
  visibleCount,
  totalCount,
  searchable,
  onViewModeChange,
  onViewFilterChange,
  onSearchKeyChange,
  onSearchValueChange,
  onRunSearch,
  onClearSearch,
  onIncludeNeighborsChange,
  onCreateGroup,
  onBackFromGroup,
  onOpenPanel,
}) => {
  return (
    <>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13, color: '#334155' }}>Organise By:</strong>
        {(['attack-type', 'tactic', 'integration', 'all'] as ViewMode[]).map((m) => (
          <button
            key={m}
            onClick={() => onViewModeChange(m)}
            style={{
              ...btnBase,
              background: viewMode === m ? '#0f172a' : '#f1f5f9',
              color: viewMode === m ? '#fff' : '#64748b',
              border: `1px solid ${viewMode === m ? '#0f172a' : '#cbd5e1'}`,
            }}
          >
            {m === 'all' ? 'All' : m.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          </button>
        ))}

        {viewMode !== 'all' && (
          <>
            <span style={{ fontSize: 12, color: '#64748b' }}>Filter:</span>
            <select
              value={viewFilter}
              onChange={(e) => onViewFilterChange(e.target.value)}
              style={{ ...inputStyle, width: 'auto', minWidth: 160 }}
            >
              <option value="all">- all -</option>
              {filterOptions.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 13, color: '#334155' }}>Search:</strong>
        <select
          value={searchKey}
          onChange={(e) => onSearchKeyChange(e.target.value as SearchKey)}
          style={{ ...inputStyle, width: 'auto', minWidth: 130 }}
        >
          {searchable.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>

        <input
          value={searchValue}
          onChange={(e) => onSearchValueChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onRunSearch()}
          placeholder={`Search by ${searchKey}...`}
          style={{ ...inputStyle, width: 220 }}
        />
        <button onClick={onRunSearch} style={{ ...btnBase, background: '#0f172a', color: '#fff' }}>Search</button>
        <button onClick={onClearSearch} style={{ ...btnBase, background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' }}>Clear</button>
        <label style={{ fontSize: 12, color: '#475569', display: 'flex', alignItems: 'center', gap: 5 }}>
          <input type="checkbox" checked={includeNeighbors} onChange={(e) => onIncludeNeighborsChange(e.target.checked)} />
          include neighbors
        </label>
        <span style={{ fontSize: 12, color: '#64748b' }}>showing {visibleCount} / {totalCount} nodes</span>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: '#475569' }}>
          {selectedCount > 0 ? `${selectedCount} selected` : 'Click nodes to select'}
        </span>

        <button
          onClick={onCreateGroup}
          disabled={selectedCount < 2}
          style={{ ...btnBase, background: selectedCount >= 2 ? '#10b981' : '#e2e8f0', color: selectedCount >= 2 ? '#fff' : '#94a3b8' }}
        >
          + Create Group
        </button>

        {focusedGroup && (
          <button
            onClick={onBackFromGroup}
            style={{ ...btnBase, background: '#dbeafe', color: '#1d4ed8', border: '1px solid #bfdbfe' }}
          >
            Back To All Nodes
          </button>
        )}

        <button onClick={() => onOpenPanel('add-alert')} style={{ ...btnBase, background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' }}>+ Add Alert</button>
        <button onClick={() => onOpenPanel('add-hypothesis')} style={{ ...btnBase, background: '#ede9fe', color: '#6d28d9', border: '1px solid #ddd6fe' }}>+ Add Hypothesis</button>
        <button onClick={() => onOpenPanel('add-relationship')} style={{ ...btnBase, background: '#e0f2fe', color: '#0369a1', border: '1px solid #bae6fd' }}>+ Add Relationship</button>
        <button onClick={() => onOpenPanel('add-node')} style={{ ...btnBase, background: '#dcfce7', color: '#166534', border: '1px solid #86efac' }}>+ Add Node</button>
      </div>
    </>
  );
};

export default ThreatIntelTopControls;
