import type {
  AlertType,
  ArtifactType,
  AttackType,
  Integration,
  IntelEdge,
  IntelNode,
  Severity,
  Tactic,
  Tenant,
} from './types';

export const INTEL_NODES: IntelNode[] = [
  {
    id: 'n1', label: 'Spear Phishing Email', attackType: 'phishing',
    tactic: 'initial-access', integration: 'SIEM', severity: 'high',
    actor: 'APT29', platform: 'windows',
    description: 'Targeted email with malicious attachment aimed at finance dept.',
    artifactType: 'file', alertType: 'execution', tenants: ['tenant-a'],
  },
  {
    id: 'n2', label: 'Macro Payload Exec', attackType: 'malware',
    tactic: 'execution', integration: 'EDR', severity: 'high',
    actor: 'APT29', platform: 'windows',
    description: 'Office macro spawns PowerShell to download and run payload.',
    artifactType: 'process', alertType: 'execution', tenants: ['tenant-a', 'tenant-c'],
  },
  {
    id: 'n3', label: 'Registry Run-Key Persist', attackType: 'malware',
    tactic: 'persistence', integration: 'SIEM', severity: 'medium',
    actor: 'APT29', platform: 'windows',
    description: 'Malware installs itself under HKCU Run for persistence.',
    artifactType: 'memory', alertType: 'persistence', tenants: ['tenant-a'],
  },
  {
    id: 'n4', label: 'Token Privilege Escalation', attackType: 'credential-theft',
    tactic: 'privilege-escalation', integration: 'EDR', severity: 'critical',
    actor: 'Wizard Spider', platform: 'windows',
    description: 'Abuses Windows token impersonation to gain SYSTEM privileges.',
    artifactType: 'process', alertType: 'credential', tenants: ['tenant-b', 'tenant-c'],
  },
  {
    id: 'n5', label: 'Cloud Storage Exfil', attackType: 'exfiltration',
    tactic: 'exfiltration', integration: 'Cloud', severity: 'critical',
    actor: 'APT41', platform: 'cloud',
    description: 'Sensitive files uploaded to attacker-controlled cloud bucket.',
    artifactType: 'file', alertType: 'exfiltration', tenants: ['tenant-b', 'tenant-c'],
  },
  {
    id: 'n6', label: 'IAM Credential Abuse', attackType: 'credential-theft',
    tactic: 'credential-access', integration: 'Identity', severity: 'critical',
    actor: 'APT41', platform: 'cloud',
    description: 'Stolen IAM keys used to enumerate and access cloud resources.',
    artifactType: 'memory', alertType: 'credential', tenants: ['tenant-b'],
  },
  {
    id: 'n7', label: 'LSASS Memory Dump', attackType: 'credential-theft',
    tactic: 'credential-access', integration: 'EDR', severity: 'critical',
    actor: 'Sandworm', platform: 'windows',
    description: 'MiniDump of LSASS process extracts plaintext credentials.',
    artifactType: 'memory', alertType: 'credential', tenants: ['tenant-a', 'tenant-c'],
  },
  {
    id: 'n8', label: 'Pass-the-Hash Lateral Move', attackType: 'lateral-movement',
    tactic: 'lateral-movement', integration: 'SIEM', severity: 'high',
    actor: 'Sandworm', platform: 'windows',
    description: 'Stolen NTLM hash used to authenticate laterally across hosts.',
    artifactType: 'process', alertType: 'credential', tenants: ['tenant-c'],
  },
  {
    id: 'n9', label: 'C2 Beacon over HTTPS', attackType: 'malware',
    tactic: 'defense-evasion', integration: 'Firewall', severity: 'high',
    actor: 'Lazarus', platform: 'windows',
    description: 'C2 traffic blended with normal HTTPS to bypass firewall.',
    artifactType: 'process', alertType: 'execution', tenants: ['tenant-c'],
  },
  {
    id: 'n10', label: 'Data Staging for Exfil', attackType: 'exfiltration',
    tactic: 'collection', integration: 'Firewall', severity: 'medium',
    actor: 'Lazarus', platform: 'linux',
    description: 'Files compressed and staged in temp dir before exfiltration.',
    artifactType: 'file', alertType: 'exfiltration', tenants: ['tenant-b', 'tenant-c'],
  },
  {
    id: 'n11', label: 'Kerberoasting Attack', attackType: 'credential-theft',
    tactic: 'credential-access', integration: 'Identity', severity: 'high',
    actor: 'APT28', platform: 'windows',
    description: 'Requests service tickets for offline Kerberos password cracking.',
    artifactType: 'memory', alertType: 'credential', tenants: ['tenant-b'],
  },
  {
    id: 'n12', label: 'Ransomware Payload Deploy', attackType: 'ransomware',
    tactic: 'impact', integration: 'EDR', severity: 'critical',
    actor: 'Wizard Spider', platform: 'windows',
    description: 'Deploys Ryuk ransomware after full foothold is established.',
    artifactType: 'file', alertType: 'persistence', tenants: ['tenant-b'],
  },
];

export const BASE_EDGES: IntelEdge[] = [
  { id: 'ie1', source: 'n1', target: 'n2', relation: 'delivers', edgeType: 'base', scope: 'tenant', tenant: 'tenant-a' },
  { id: 'ie2', source: 'n2', target: 'n3', relation: 'establishes', edgeType: 'base', scope: 'tenant', tenant: 'tenant-a' },
  { id: 'ie3', source: 'n2', target: 'n7', relation: 'dumps', edgeType: 'base', scope: 'generic' },
  { id: 'ie4', source: 'n7', target: 'n4', relation: 'enables', edgeType: 'base', scope: 'generic' },
  { id: 'ie5', source: 'n7', target: 'n8', relation: 'facilitates', edgeType: 'base', scope: 'tenant', tenant: 'tenant-c' },
  { id: 'ie6', source: 'n8', target: 'n9', relation: 'establishes-c2', edgeType: 'base', scope: 'tenant', tenant: 'tenant-c' },
  { id: 'ie7', source: 'n9', target: 'n10', relation: 'stages', edgeType: 'base', scope: 'generic' },
  { id: 'ie8', source: 'n6', target: 'n5', relation: 'exfiltrates-via', edgeType: 'base', scope: 'tenant', tenant: 'tenant-b' },
  { id: 'ie9', source: 'n11', target: 'n6', relation: 'compromises', edgeType: 'base', scope: 'generic' },
  { id: 'ie10', source: 'n4', target: 'n12', relation: 'deploys', edgeType: 'base', scope: 'tenant', tenant: 'tenant-b' },
  { id: 'ie11', source: 'n10', target: 'n5', relation: 'exfiltrates', edgeType: 'base', scope: 'generic' },
];

export const ATTACK_COLOR: Record<AttackType, string> = {
  phishing: '#0ea5e9',
  malware: '#f59e0b',
  ransomware: '#ef4444',
  'lateral-movement': '#8b5cf6',
  exfiltration: '#ec4899',
  'credential-theft': '#14b8a6',
};

export const TACTIC_COLOR: Record<Tactic, string> = {
  'initial-access': '#0ea5e9',
  execution: '#f59e0b',
  persistence: '#10b981',
  'privilege-escalation': '#8b5cf6',
  'defense-evasion': '#6366f1',
  'credential-access': '#ef4444',
  'lateral-movement': '#f97316',
  collection: '#14b8a6',
  exfiltration: '#ec4899',
  impact: '#dc2626',
};

export const INTEGRATION_COLOR: Record<Integration, string> = {
  SIEM: '#3b82f6',
  EDR: '#f59e0b',
  Identity: '#8b5cf6',
  Cloud: '#14b8a6',
  Firewall: '#ef4444',
};

export const SEVERITY_STROKE: Record<Severity, string> = {
  low: '#1d4ed8',
  medium: '#92400e',
  high: '#b91c1c',
  critical: '#7f1d1d',
};

export const SEVERITY_BADGE: Record<Severity, string> = {
  low: '#dbeafe',
  medium: '#fef3c7',
  high: '#fee2e2',
  critical: '#fecaca',
};

export const ATTACK_TYPES: AttackType[] = ['phishing', 'malware', 'ransomware', 'lateral-movement', 'exfiltration', 'credential-theft'];
export const TACTICS: Tactic[] = ['initial-access', 'execution', 'persistence', 'privilege-escalation', 'defense-evasion', 'credential-access', 'lateral-movement', 'collection', 'exfiltration', 'impact'];
export const INTEGRATIONS: Integration[] = ['SIEM', 'EDR', 'Identity', 'Cloud', 'Firewall'];
export const ARTIFACT_TYPES: ArtifactType[] = ['file', 'process', 'memory'];
export const ALERT_TYPES: AlertType[] = ['execution', 'credential', 'exfiltration', 'persistence'];
export const TENANTS: Tenant[] = ['tenant-a', 'tenant-b', 'tenant-c'];

export const SEARCHABLE = ['any', 'label', 'attackType', 'tactic', 'integration', 'severity', 'actor', 'platform', 'artifactType', 'alertType'] as const;
export type SearchKey = (typeof SEARCHABLE)[number];

export const ALERT_SHAPE: Record<AlertType, 'rect' | 'circle' | 'diamond' | 'hexagon'> = {
  execution: 'circle',
  credential: 'diamond',
  exfiltration: 'hexagon',
  persistence: 'rect',
};
