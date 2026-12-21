// Suparmall Workforce OS — shared API types (mirror the Express route serialisers).

export interface User {
  id: string;
  empNo: string;
  name: string;
  preferredName: string;
  email: string;
  phone: string | null;
  title: string;
  role: string;
  roleLabel: string;
  departmentId: string | null;
  departmentName: string | null;
  managerId: string | null;
  employmentType: string;
  startDate: string;
  workLocation: string | null;
  timezone: string;
  workDays: number[];
  workStart: string;
  workEnd: string;
  fieldwork: boolean;
  skills: string[];
  marketplaceTags: string[];
  accountStatus: string;
  onboardingStatus: string;
  mfaEnabled: boolean;
  calendarProvider: string;
  avatarUrl: string | null;
  suspendedReason: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  permissions: string[];
  nav: string[];
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: User;
}

export interface LoginResponse {
  mfaRequired?: boolean;
  challengeId?: string;
  destination?: string;
  devCode?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string;
  user?: User;
}

export interface DirectoryEmployee {
  id: string;
  name: string;
  title: string;
  departmentId: string | null;
  departmentName: string | null;
  role: string;
  roleLabel: string;
  avatarUrl: string | null;
  workLocation: string | null;
}

export interface Employee extends Partial<DirectoryEmployee> {
  id: string;
  name: string;
  empNo?: string;
  preferredName?: string;
  email?: string;
  phone?: string | null;
  title: string;
  role: string;
  roleLabel?: string;
  departmentId?: string | null;
  departmentName?: string | null;
  managerId?: string | null;
  employmentType?: string;
  startDate?: string;
  workLocation?: string | null;
  timezone?: string;
  workDays?: number[];
  workStart?: string;
  workEnd?: string;
  fieldwork?: boolean;
  skills?: string[];
  marketplaceTags?: string[];
  accountStatus?: string;
  onboardingStatus?: string;
  mfaEnabled?: boolean;
  calendarProvider?: string;
  avatarUrl?: string | null;
  suspendedReason?: string | null;
  lastLoginAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Invitation {
  id: string;
  employee_id?: string;
  employeeId?: string;
  employee_name?: string;
  email: string;
  status: string;
  expires_at?: string;
  expiresAt?: string;
  created_at?: string;
  accepted_at?: string | null;
  token?: string;
  url?: string;
}

export interface Department {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  head: { id: string; name: string; title: string; email?: string } | null;
  memberCount?: number;
  members?: number;
  openTasks?: number;
  overdue?: number;
  submitted?: number;
  activeProjects?: number;
  pendingLeave?: number;
  isMine?: boolean;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  description: string | null;
  departmentId: string;
  departmentName: string | null;
  ownerId: string | null;
  ownerName: string | null;
  division: string | null;
  status: string;
  startDate: string;
  endDate: string | null;
  budgetKes: number | null;
  stats: { total: number; done: number; open: number; overdue: number; submitted: number };
  progress: number;
  tasks?: Array<{ id: string; ref: string; title: string; status: string; priority: string; progress: number; due_at: string | null; owner_id: string | null; owner_name: string | null }>;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  ref: string;
  title: string;
  description: string | null;
  projectId: string | null;
  projectName: string | null;
  projectCode: string | null;
  departmentId: string;
  departmentName: string | null;
  ownerId: string | null;
  ownerName: string | null;
  ownerAvatar: string | null;
  supervisorId: string | null;
  supervisorName: string | null;
  reviewerId: string | null;
  createdBy: string | null;
  division: string | null;
  priority: string;
  status: string;
  progress: number;
  dueAt: string | null;
  estimatedHours: number | null;
  blockedReason: string | null;
  overdue: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface TaskDetailResponse {
  task: Task;
  reviews: Array<{ id: string; reviewer_name: string; decision: string; comment: string | null; created_at: string }>;
  activity: Array<{ id: string; action: string; summary: string; actor_name: string; created_at: string }>;
}

export interface AvailabilityCheck {
  available: boolean;
  employeeId: string;
  employeeName: string;
  window: { start: string; end: string };
  checks: Array<{ key: string; label: string; ok: boolean }>;
  conflicts: Array<{ code: string; message: string }>;
  warnings: Array<{ code: string; message: string }>;
  alternative: { start: string; end: string } | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  type: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  location: string | null;
  ownerId: string | null;
  ownerName: string | null;
  taskId: string | null;
  projectId: string | null;
  status: string;
  notes: string | null;
  travelMinutes: number;
  createdBy: string | null;
  attendees: Array<{ employeeId: string; name: string; email: string; response: string }>;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string | null;
  departmentId: string | null;
  workDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: string;
  notes: string | null;
}

export interface TimesheetEntry {
  id: string;
  workDate: string;
  taskId: string | null;
  taskRef: string | null;
  taskTitle: string | null;
  hours: number;
  description: string | null;
}

export interface Timesheet {
  id: string;
  employeeId: string;
  employeeName: string | null;
  departmentId: string | null;
  weekStart: string;
  weekEnd: string;
  totalHours: number;
  scheduledHours: number;
  status: string;
  submittedAt: string | null;
  approvedBy: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  decisionNote: string | null;
  exceptionFlag: boolean;
  deviationPct: number;
  withinTolerance: boolean;
  createdAt: string;
  updatedAt: string;
  entries: TimesheetEntry[];
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string | null;
  departmentId?: string | null;
  type: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string | null;
  coverEmployeeId: string | null;
  coverName: string | null;
  status: string;
  decidedBy?: string | null;
  decidedByName?: string | null;
  decidedAt?: string | null;
  decisionNote?: string | null;
  requiresCeo?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface DailyReport {
  id: string;
  employeeId: string;
  employeeName: string | null;
  departmentId: string | null;
  reportDate: string;
  completed: string;
  blockers: string | null;
  urgent: string | null;
  hours: number | null;
  createdAt: string;
}

export interface FieldVisit {
  id: string;
  ref: string;
  taskId: string | null;
  taskRef: string | null;
  taskTitle: string | null;
  employeeId: string;
  employeeName: string | null;
  departmentId: string | null;
  title: string;
  location: string | null;
  visitType: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  notes: string | null;
  evidenceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EvidenceFile {
  id: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  sha256: string;
  category: string;
  uploadedByName: string | null;
  createdAt: string;
}

export interface Notification {
  id: string;
  kind: string;
  title: string;
  body: string;
  channel: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface MessageThread {
  id: string;
  subject: string;
  channel: string;
  departmentId: string | null;
  departmentName: string | null;
  status: string;
  createdBy: string | null;
  createdByName: string | null;
  messageCount: number;
  lastMessage: { preview: string; direction: string; createdAt: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ThreadMessage {
  id: string;
  direction: string;
  fromAddress: string | null;
  toAddress: string | null;
  body: string;
  provider: string | null;
  providerMessageId: string | null;
  sentByName: string | null;
  createdAt: string;
}

export interface EmailDraft {
  id: string;
  subject: string;
  toAddresses: Array<{ name?: string; email?: string; address?: string }>;
  fromAddress: string | null;
  provider: string;
  status: string;
  deciderName: string | null;
  decidedAt: string | null;
  providerMessageId: string | null;
  body: string;
  editedBody: string | null;
  createdAt: string;
}

export interface ApprovalsResponse {
  taskReviews: Task[];
  leave: LeaveRequest[];
  timesheets: Array<{
    id: string; employeeId: string; employeeName: string; weekStart: string; weekEnd: string;
    totalHours: number; scheduledHours: number; status: string; submittedAt: string | null;
    exceptionFlag: boolean; deviationPct: number;
  }>;
  finance: Array<{ id: string; ref: string; type: string; amountKes: number; description: string | null; status: string; createdAt: string }>;
  nudges: Array<{ level: string; text: string }>;
  counts: { taskReviews: number; leave: number; timesheets: number; finance: number; total: number };
  capabilities: { canReviewTasks: boolean; canApproveLeave: boolean; canApproveTimesheets: boolean; canApproveFinance: boolean };
}

export interface ReportsSummary {
  scope: string;
  generatedAt: string;
  year: number;
  tasks: {
    total: number; open: number; overdue: number; submitted: number; completed: number;
    completionRate: number; avgProgress: number;
    byStatus: Array<{ status: string; count: number }>;
    byDepartment: Array<{ id: string; name: string; total: number; open: number; overdue: number; completed: number }>;
  };
  workload: Array<{ id: string; name: string; departmentName: string | null; openTasks: number; overdue: number }>;
  people: { total: number; active: number; suspended: number; invited: number; notReady: number };
  today: { date: string; present: number; reportsFiled: number; pendingLeave: number };
  leaveByType: Array<{ type: string; status: string; requests: number; days: number }>;
  fieldVisits: { planned: number; inProgress: number; completed: number };
}

export interface AgentActionDraft {
  id: string;
  status: string;
  provider: string;
  subject: string;
  body: string;
  editedBody: string | null;
  to: Array<{ name?: string; email?: string; address?: string }>;
  from: string | null;
  providerMessageId: string | null;
  decidedBy: string | null;
  decidedByName: string | null;
  threadId: string | null;
}

export interface AgentAction {
  id: string;
  seq: number;
  kind: string;
  title: string;
  description: string | null;
  why: string | null;
  impact: string[];
  sensitivity: string;
  status: string;
  payload: Record<string, any>;
  result: string | null;
  createdAt: string;
  executedAt: string | null;
  draft: AgentActionDraft | null;
}

export interface AgentRunBase {
  id: string;
  startedBy: string | null;
  startedByName: string | null;
  mode: string;
  gateEnabled: boolean;
  status: string;
  summary: string | null;
  startedAt: string;
  finishedAt: string | null;
  counts: { total: number; executed: number; pending: number; held: number };
}

export interface AgentRun extends AgentRunBase {
  actions: AgentAction[];
}

export interface AgentConfig {
  emailGate: boolean;
  defaultProvider: string;
  providers: Array<{ id: string; label: string; from: string; account: string }>;
  limits: { financeKes: number; timesheetTolerancePct: number; annualEntitlementDays: number };
  approver: string;
  engine: string;
}

export interface Integration {
  id: string;
  provider: string;
  label: string;
  category: string;
  status: string;
  accountLabel: string | null;
  scopes: string[];
  connectedAt: string | null;
  updatedAt: string | null;
  simulated: boolean;
}

export interface AdminOverview {
  integrations: Integration[];
  connectedCount: number;
  totalCount: number;
  rules: Array<{ trigger: string; rule: string; channels: string }>;
  policies: Array<{ id: string; name: string; version: string; summary: string }>;
  settings: {
    timezone: string; currency: string; emailProvider: string; agentEmailGate: boolean;
    agentFinanceLimitKes: number; timesheetTolerancePct: number;
  };
  counts: { marketplaceEvents: number; pendingEvents: number; failedEvents: number; invitations: number };
}

export interface MarketplaceEvent {
  id: string;
  source: string;
  externalId: string;
  eventType: string;
  payload: Record<string, any>;
  status: string;
  processedAt: string | null;
  createdAt: string;
}

export interface FinanceRequest {
  id: string;
  ref: string;
  type: string;
  amountKes: number;
  description: string | null;
  status: string;
  requestedBy?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  actorId: string | null;
  actorName: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  summary: string;
  meta: Record<string, any>;
  createdAt: string;
}
