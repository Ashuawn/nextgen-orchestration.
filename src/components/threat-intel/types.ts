export type AttackType =
  | 'phishing'
  | 'malware'
  | 'ransomware'
  | 'lateral-movement'
  | 'exfiltration'
  | 'credential-theft';

export type Tactic =
  | 'initial-access'
  | 'execution'
  | 'persistence'
  | 'privilege-escalation'
  | 'defense-evasion'
  | 'credential-access'
  | 'lateral-movement'
  | 'collection'
  | 'exfiltration'
  | 'impact';

export type Integration = 'SIEM' | 'EDR' | 'Identity' | 'Cloud' | 'Firewall';
export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type ViewMode = 'all' | 'attack-type' | 'tactic' | 'integration';
export type SidePanelMode = 'details' | 'add-alert' | 'add-hypothesis' | 'add-relationship' | 'add-node';
export type Confidence = 'low' | 'medium' | 'high';
export type ArtifactType = 'file' | 'process' | 'memory';
export type AlertType = 'execution' | 'credential' | 'exfiltration' | 'persistence';
export type Tenant = 'tenant-a' | 'tenant-b' | 'tenant-c' | 'shared';
export type RelationshipMode = 'all' | 'generic-only' | 'tenant-only';

export interface IntelNode {
  id: string;
  label: string;
  attackType: AttackType;
  tactic: Tactic;
  integration: Integration;
  severity: Severity;
  actor: string;
  platform: string;
  description: string;
  artifactType: ArtifactType;
  alertType: AlertType;
  tenants?: Tenant[];
  parentId?: string;
}

export interface IntelEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  edgeType: 'base' | 'user';
  scope: 'generic' | 'tenant';
  tenant?: Tenant;
}

export interface UserAlert {
  id: string;
  name: string;
  nodeId: string;
  condition: string;
  createdAt: string;
}

export interface UserHypothesis {
  id: string;
  title: string;
  sourceNodeId: string;
  targetNodeId: string;
  theory: string;
  confidence: Confidence;
  createdAt: string;
}

export interface GroupInfo {
  id: string;
  label: string;
  members: string[];
}

export interface ThreatIntelSidePanelViewModel {
  sidePanel: SidePanelMode;
  setSidePanel: (mode: SidePanelMode) => void;
  activeNode: IntelNode | undefined;
  activeGroup: GroupInfo | undefined;
  groups: GroupInfo[];
  allNodes: IntelNode[];
  nodeAlerts: UserAlert[];
  nodeHypotheses: UserHypothesis[];
  alerts: UserAlert[];
  hypotheses: UserHypothesis[];
  userEdges: IntelEdge[];
  allEdges: IntelEdge[];
  severityBadge: Record<Severity, string>;
}

export interface ThreatIntelAlertFormModel {
  name: string;
  nodeId: string;
  condition: string;
  setName: (value: string) => void;
  setNodeId: (value: string) => void;
  setCondition: (value: string) => void;
  submit: () => void;
  remove: (id: string) => void;
}

export interface ThreatIntelHypothesisFormModel {
  title: string;
  source: string;
  target: string;
  theory: string;
  confidence: Confidence;
  setTitle: (value: string) => void;
  setSource: (value: string) => void;
  setTarget: (value: string) => void;
  setTheory: (value: string) => void;
  setConfidence: (value: Confidence) => void;
  submit: () => void;
  remove: (id: string) => void;
}

export interface ThreatIntelRelationshipFormModel {
  source: string;
  target: string;
  label: string;
  scope: 'generic' | 'tenant';
  tenant: Tenant;
  setSource: (value: string) => void;
  setTarget: (value: string) => void;
  setLabel: (value: string) => void;
  setScope: (value: 'generic' | 'tenant') => void;
  setTenant: (value: Tenant) => void;
  submit: () => void;
  remove: (id: string) => void;
}

export interface ThreatIntelNodeFormModel {
  label: string;
  attackType: AttackType;
  tactic: Tactic;
  integration: Integration;
  severity: Severity;
  artifactType: ArtifactType;
  alertType: AlertType;
  actor: string;
  platform: string;
  description: string;
  parentId: string;
  setLabel: (value: string) => void;
  setAttackType: (value: AttackType) => void;
  setTactic: (value: Tactic) => void;
  setIntegration: (value: Integration) => void;
  setSeverity: (value: Severity) => void;
  setArtifactType: (value: ArtifactType) => void;
  setAlertType: (value: AlertType) => void;
  setActor: (value: string) => void;
  setPlatform: (value: string) => void;
  setDescription: (value: string) => void;
  setParentId: (value: string) => void;
  submit: () => void;
}

export interface ThreatIntelSidePanelOptions {
  tenants: Tenant[];
  attackTypes: AttackType[];
  tactics: Tactic[];
  integrations: Integration[];
  artifactTypes: ArtifactType[];
  alertTypes: AlertType[];
}

export interface ThreatIntelSidePanelController {
  view: ThreatIntelSidePanelViewModel;
  alertForm: ThreatIntelAlertFormModel;
  hypothesisForm: ThreatIntelHypothesisFormModel;
  relationshipForm: ThreatIntelRelationshipFormModel;
  nodeForm: ThreatIntelNodeFormModel;
  options: ThreatIntelSidePanelOptions;
}
