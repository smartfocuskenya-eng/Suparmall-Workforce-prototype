// Demo/mock layer for the standalone Suparmall Workforce OS prototype (no backend required).
// Data mirrors the real pilot seed (backend/src/seed.js): 12 departments, 19 employees,
// 5 projects, 17 tasks plus the supporting records. Response shapes mirror the real API.
//
// Login rules (demo): every seeded employee email signs in as that employee with their real
// role, permissions and navigation. Any unknown email signs in as the CEO. Any password works.
import type { User } from './types';

/* ------------------------------------------------------------------ time helpers */
const now = new Date();
const iso = (d: Date) => d.toISOString();
const day = (offset: number, h = 9, m = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  d.setHours(h, m, 0, 0);
  return iso(d);
};
const dateOnly = (offset: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};
const hoursFrom = (h: number) => new Date(now.getTime() + h * 3600000).toISOString();
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Monday of the current week (mirrors seed.js week maths).
const DOW = now.getDay();
const MON = DOW === 0 ? -6 : 1 - DOW;
const weekStartStr = dateOnly(MON);
const weekEndStr = dateOnly(MON + 6);
const lastWeekStartStr = dateOnly(MON - 7);
const lastWeekEndStr = dateOnly(MON - 1);
const inWeek = (i: number) => dateOnly(MON + i);
const lastWeekDay = (i: number) => dateOnly(MON - 7 + i);

/* ------------------------------------------------------------------ roles (mirror backend permissions.js) */
const ALL_PERMS = [
  'employees:read', 'employees:write', 'org:read', 'org:write', 'projects:read', 'projects:write',
  'tasks:read', 'tasks:write', 'tasks:assign', 'tasks:review', 'calendar:read', 'calendar:write',
  'attendance:read', 'timesheets:read', 'timesheets:approve', 'leave:read', 'leave:request', 'leave:approve',
  'reports:read', 'reports:write', 'daily_reports:read', 'daily_reports:write', 'fieldops:read', 'fieldops:write',
  'approvals:read', 'approvals:decide', 'comms:read', 'comms:write', 'notifications:read',
  'agent:run', 'agent:approve', 'admin:read', 'admin:write', 'marketplace:events', 'audit:read', 'finance:approve',
];

const EMPLOYEE_PERMS = [
  'org:read', 'projects:read', 'tasks:read', 'tasks:write',
  'calendar:read', 'calendar:write', 'attendance:read',
  'timesheets:read', 'leave:read', 'leave:request',
  'reports:read', 'daily_reports:read', 'daily_reports:write',
  'fieldops:read', 'fieldops:write', 'approvals:read',
  'comms:read', 'comms:write', 'notifications:read',
];

interface RoleDef { label: string; perms: string[]; nav: string[] }

const ROLE_DEFS: Record<string, RoleDef> = {
  ceo: {
    label: 'Owner / CEO',
    perms: ['*'],
    nav: ['dashboard', 'employees', 'departments', 'projects', 'tasks', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'field-ops', 'approvals', 'comms', 'notifications', 'reports', 'agent', 'admin', 'audit', 'account'],
  },
  ops_head: {
    label: 'Head of Operations',
    perms: [
      'employees:read', 'org:read', 'org:write', 'projects:read', 'projects:write',
      'tasks:read', 'tasks:write', 'tasks:assign', 'tasks:review',
      'calendar:read', 'calendar:write', 'attendance:read',
      'timesheets:read', 'timesheets:approve', 'leave:read', 'leave:approve',
      'reports:read', 'reports:write', 'daily_reports:read', 'daily_reports:write',
      'fieldops:read', 'fieldops:write', 'approvals:read', 'approvals:decide',
      'comms:read', 'comms:write', 'notifications:read',
      'agent:run', 'admin:read', 'marketplace:events', 'audit:read',
    ],
    nav: ['dashboard', 'departments', 'projects', 'tasks', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'field-ops', 'approvals', 'comms', 'notifications', 'reports', 'agent', 'audit', 'account'],
  },
  dept_head: {
    label: 'Department Head',
    perms: [
      'employees:read', 'org:read', 'projects:read', 'projects:write',
      'tasks:read', 'tasks:write', 'tasks:assign', 'tasks:review',
      'calendar:read', 'calendar:write', 'attendance:read',
      'timesheets:read', 'timesheets:approve', 'leave:read', 'leave:approve',
      'reports:read', 'daily_reports:read', 'daily_reports:write',
      'fieldops:read', 'fieldops:write', 'approvals:read', 'approvals:decide',
      'comms:read', 'comms:write', 'notifications:read', 'agent:run',
    ],
    nav: ['dashboard', 'employees', 'departments', 'projects', 'tasks', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'field-ops', 'approvals', 'comms', 'notifications', 'reports', 'agent', 'account'],
  },
  hr: {
    label: 'HR Administrator',
    perms: [
      'employees:read', 'employees:write', 'org:read', 'org:write',
      'projects:read', 'tasks:read', 'calendar:read', 'attendance:read',
      'timesheets:read', 'leave:read', 'leave:approve', 'reports:read',
      'daily_reports:read', 'daily_reports:write', 'approvals:read', 'approvals:decide',
      'comms:read', 'comms:write', 'notifications:read',
      'agent:run', 'admin:read', 'audit:read',
    ],
    nav: ['dashboard', 'employees', 'departments', 'tasks', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'approvals', 'comms', 'notifications', 'reports', 'agent', 'admin', 'audit', 'account'],
  },
  supervisor: {
    label: 'Supervisor',
    perms: [
      'employees:read', 'org:read', 'projects:read',
      'tasks:read', 'tasks:write', 'tasks:assign', 'tasks:review',
      'calendar:read', 'calendar:write', 'attendance:read',
      'timesheets:read', 'timesheets:approve', 'leave:read', 'leave:approve',
      'reports:read', 'daily_reports:read', 'daily_reports:write',
      'fieldops:read', 'fieldops:write', 'approvals:read', 'approvals:decide',
      'comms:read', 'comms:write', 'notifications:read', 'agent:run',
    ],
    nav: ['dashboard', 'employees', 'departments', 'tasks', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'field-ops', 'approvals', 'comms', 'notifications', 'reports', 'account'],
  },
  tech: {
    label: 'Technology Administrator',
    perms: ['employees:read', 'org:read', 'org:write', 'projects:read', 'tasks:read', 'calendar:read', 'attendance:read', 'reports:read', 'daily_reports:read', 'fieldops:read', 'comms:read', 'notifications:read', 'admin:read', 'admin:write', 'audit:read', 'marketplace:events'],
    nav: ['dashboard', 'employees', 'departments', 'tasks', 'calendar', 'reports', 'admin', 'audit', 'account'],
  },
  finance: {
    label: 'Finance Officer',
    perms: [
      'employees:read', 'org:read', 'projects:read', 'tasks:read',
      'calendar:read', 'calendar:write', 'attendance:read', 'timesheets:read',
      'leave:read', 'reports:read', 'daily_reports:read', 'daily_reports:write',
      'approvals:read', 'approvals:decide', 'finance:approve',
      'comms:read', 'comms:write', 'notifications:read', 'audit:read',
    ],
    nav: ['dashboard', 'employees', 'tasks', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'approvals', 'comms', 'notifications', 'reports', 'audit', 'account'],
  },
  marketing: {
    label: 'Marketing Officer',
    perms: ['org:read', 'projects:read', 'tasks:read', 'tasks:write', 'calendar:read', 'calendar:write', 'attendance:read', 'timesheets:read', 'leave:read', 'leave:request', 'reports:read', 'daily_reports:read', 'daily_reports:write', 'comms:read', 'comms:write', 'notifications:read', 'approvals:read'],
    nav: ['dashboard', 'tasks', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'comms', 'notifications', 'account'],
  },
  support: {
    label: 'Customer Support',
    perms: [...EMPLOYEE_PERMS],
    nav: ['dashboard', 'tasks', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'comms', 'notifications', 'account'],
  },
  employee: {
    label: 'Employee / Operations Officer',
    perms: [...EMPLOYEE_PERMS],
    nav: ['dashboard', 'tasks', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'field-ops', 'comms', 'notifications', 'account'],
  },
  field: {
    label: 'Field Officer',
    perms: [...EMPLOYEE_PERMS],
    nav: ['dashboard', 'tasks', 'field-ops', 'calendar', 'attendance', 'leave', 'timesheets', 'daily-reports', 'comms', 'notifications', 'account'],
  },
  reviewer: {
    label: 'Reviewer',
    perms: ['org:read', 'tasks:read', 'tasks:review', 'calendar:read', 'attendance:read', 'timesheets:read', 'leave:read', 'reports:read', 'daily_reports:read', 'approvals:read', 'approvals:decide', 'comms:read', 'notifications:read'],
    nav: ['dashboard', 'tasks', 'approvals', 'calendar', 'daily-reports', 'notifications', 'account'],
  },
};

const MANAGER_ROLES = ['ceo', 'ops_head', 'dept_head', 'supervisor', 'hr'];

function rolePerms(role: string): string[] {
  const def = ROLE_DEFS[role];
  if (!def) return [];
  return def.perms.includes('*') ? [...ALL_PERMS] : def.perms;
}
function roleNav(role: string): string[] {
  return ROLE_DEFS[role]?.nav || ['dashboard', 'account'];
}
function roleLabel(role: string): string {
  return ROLE_DEFS[role]?.label || role;
}

/* ------------------------------------------------------------------ departments */
// [id, name, description, headCode]
const DEPT_ROWS: Array<[string, string, string, string | null]> = [
  ['executive-office', 'Executive Office', 'Company direction, oversight and executive decisions.', 'e1'],
  ['people-administration', 'People & Administration', 'HR, recruitment, employee records, onboarding and administration.', 'e2'],
  ['property-asset-operations', 'Property & Asset Operations', 'Real Estate and property-related operations, inspections and asset records.', 'e9'],
  ['commerce-trade-operations', 'Commerce & Trade Operations', 'Shop, products, vendors and wholesale operations.', 'e10'],
  ['bookings-travel-experiences', 'Bookings, Travel & Experiences', 'Stays, travel, tours, events and experiences.', 'e11'],
  ['services-professional-network', 'Services & Professional Network', 'Services, professionals and specialist providers.', 'e12'],
  ['customer-experience-support', 'Customer Experience & Support', 'Customer enquiries, complaints and support.', 'e13'],
  ['vendor-partner-growth', 'Vendor & Partner Growth', 'Vendor onboarding, growth and partner relationships.', null],
  ['trust-safety-quality', 'Trust, Safety & Quality', 'Verification, quality, compliance and trust.', null],
  ['finance-reconciliation', 'Finance & Reconciliation', 'Financial operations, payouts and reconciliation.', 'e7'],
  ['marketing-business-growth', 'Marketing & Business Growth', 'Campaigns, acquisition, content and partnerships.', 'e8'],
  ['technology-data', 'Technology & Data', 'Engineering, infrastructure, integrations and data.', 'e14'],
];

const deptName = (id: string | null | undefined) =>
  DEPT_ROWS.find((d) => d[0] === id)?.[1] || null;

/* ------------------------------------------------------------------ employees */
// [code, empNo, name, pref, email, phone, title, role, deptId, mgr, type, startOffset, location, days, ws, we, fieldwork, skills, tags, acct, onboarding, mfa, cal, suspended?]
type EmpRow = [string, string, string, string, string, string, string, string, string, string | null, string, number, string, number[], string, string, number, string[], string[], string, string, number, string, string?];

const EMP_ROWS: EmpRow[] = [
  ['e1', 'SMA-EMP-0131', 'Stephen Kihara', 'Stephen', 'stephen.kihara@suparmall.co.ke', '+254 711 204 880', 'Founder & Chief Executive Officer', 'ceo', 'executive-office', null, 'Permanent', -1800, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:00', '18:00', 0, ['Company strategy', 'Investment decisions', 'Key partnerships'], ['re', 'ac', 'tr', 'sh', 'cl', 'sv', 'bk', 'vh'], 'ACTIVE', 'READY_FOR_WORK', 1, 'google'],
  ['e2', 'SMA-EMP-0132', 'Wanjiru Kamau', 'Wanjiru', 'wanjiru.kamau@suparmall.co.ke', '+254 722 615 340', 'HR Administrator', 'hr', 'people-administration', 'e1', 'Permanent', -1700, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 0, ['Recruitment', 'Onboarding', 'Employee relations', 'Policy administration'], ['hr', 'ops'], 'ACTIVE', 'READY_FOR_WORK', 1, 'google'],
  ['e3', 'SMA-EMP-0137', 'Brian Otieno', 'Brian', 'brian.otieno@suparmall.co.ke', '+254 733 447 109', 'Supervisor — Property Operations', 'supervisor', 'property-asset-operations', 'e9', 'Permanent', -1500, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 1, ['Team scheduling', 'Property audits', 'Contractor management'], ['re', 'ac', 'vh'], 'ACTIVE', 'READY_FOR_WORK', 0, 'outlook'],
  ['e4', 'SMA-EMP-0141', 'Amina Hassan', 'Amina', 'amina.hassan@suparmall.co.ke', '+254 712 480 221', 'Operations Officer', 'employee', 'property-asset-operations', 'e3', 'Permanent', -1100, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '16:30', 1, ['Property inspection', 'Customer meetings', 'Itinerary planning', 'Listing QA'], ['re', 'ac', 'tr'], 'ACTIVE', 'READY_FOR_WORK', 0, 'google'],
  ['e5', 'SMA-EMP-0139', 'Joseph Mwangi', 'Joseph', 'joseph.mwangi@suparmall.co.ke', '+254 701 336 772', 'Field Officer', 'field', 'property-asset-operations', 'e3', 'Permanent', -1400, 'Nairobi — field based', [1, 2, 3, 4, 5], '08:00', '17:00', 1, ['Site inspection', 'Evidence capture', 'Access coordination'], ['re', 'ac'], 'SUSPENDED', 'PENDING_TRAINING', 0, 'none', 'Suspended — pending disciplinary review. Sessions revoked; history retained.'],
  ['e6', 'SMA-EMP-0140', 'Faith Njeri', 'Faith', 'faith.njeri@suparmall.co.ke', '+254 720 884 156', 'Customer Support Officer', 'support', 'customer-experience-support', 'e13', 'Permanent', -380, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5, 6], '09:00', '18:00', 0, ['Case handling', 'Escalations', 'Booking support'], ['sh', 'cl', 'bk', 'sv'], 'ACTIVE', 'PENDING_TRAINING', 0, 'google'],
  ['e7', 'SMA-EMP-0134', 'Daniel Kiptoo', 'Daniel', 'daniel.kiptoo@suparmall.co.ke', '+254 718 905 663', 'Finance Officer', 'finance', 'finance-reconciliation', 'e1', 'Permanent', -1300, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 0, ['Reconciliation', 'Payout approvals', 'Vendor invoicing'], ['sh', 'bk', 'fin'], 'ACTIVE', 'READY_FOR_WORK', 1, 'outlook'],
  ['e8', 'SMA-EMP-0136', 'Grace Achieng', 'Grace', 'grace.achieng@suparmall.co.ke', '+254 726 510 448', 'Marketing Officer', 'marketing', 'marketing-business-growth', 'e1', 'Permanent', -1200, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '09:00', '18:00', 0, ['Campaigns', 'Content', 'Social media', 'Partnerships'], ['sh', 'cl', 'mkt'], 'ACTIVE', 'READY_FOR_WORK', 0, 'google'],
  ['e9', 'SMA-EMP-0121', 'Mercy Wambui', 'Mercy', 'mercy.wambui@suparmall.co.ke', '+254 721 550 214', 'Head of Property & Asset Operations', 'dept_head', 'property-asset-operations', 'e1', 'Permanent', -1600, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 1, ['Property portfolio', 'Team leadership', 'Asset strategy'], ['re', 'ac', 'vh', 'ops'], 'ACTIVE', 'READY_FOR_WORK', 0, 'google'],
  ['e10', 'SMA-EMP-0122', 'Victor Omondi', 'Victor', 'victor.omondi@suparmall.co.ke', '+254 723 118 907', 'Head of Commerce & Trade Operations', 'dept_head', 'commerce-trade-operations', 'e1', 'Permanent', -1500, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 0, ['Vendor management', 'Merchandising', 'Trade operations'], ['sh', 'ops'], 'ACTIVE', 'READY_FOR_WORK', 0, 'outlook'],
  ['e11', 'SMA-EMP-0123', 'Naomi Chebet', 'Naomi', 'naomi.chebet@suparmall.co.ke', '+254 724 660 312', 'Head of Bookings, Travel & Experiences', 'dept_head', 'bookings-travel-experiences', 'e1', 'Permanent', -1400, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 1, ['Travel operations', 'Events', 'Partner coordination'], ['bk', 'tr', 'ev', 'ops'], 'ACTIVE', 'READY_FOR_WORK', 0, 'google'],
  ['e12', 'SMA-EMP-0124', 'Samuel Njoroge', 'Samuel', 'samuel.njoroge@suparmall.co.ke', '+254 725 330 118', 'Head of Services & Professional Network', 'dept_head', 'services-professional-network', 'e1', 'Permanent', -1300, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 0, ['Service quality', 'Provider vetting', 'Operations'], ['sv', 'ops'], 'ACTIVE', 'READY_FOR_WORK', 0, 'google'],
  ['e13', 'SMA-EMP-0125', 'Cynthia Auma', 'Cynthia', 'cynthia.auma@suparmall.co.ke', '+254 727 902 441', 'Head of Customer Experience & Support', 'dept_head', 'customer-experience-support', 'e1', 'Permanent', -1100, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 0, ['Customer journey', 'Escalation management', 'Quality assurance'], ['cl', 'sv', 'ops'], 'ACTIVE', 'READY_FOR_WORK', 0, 'google'],
  ['e14', 'SMA-EMP-0138', 'Kevin Mutua', 'Kevin', 'kevin.mutua@suparmall.co.ke', '+254 728 441 207', 'Technology Administrator', 'tech', 'technology-data', 'e1', 'Permanent', -1000, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 0, ['Integrations', 'Security administration', 'Automation'], ['sys', 'ops'], 'ACTIVE', 'READY_FOR_WORK', 1, 'google'],
  ['e15', 'SMA-EMP-0142', 'Peter Kimani', 'Peter', 'peter.kimani@suparmall.co.ke', '+254 729 774 653', 'Travel Operations Officer', 'employee', 'bookings-travel-experiences', 'e11', 'Permanent', -500, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '17:30', 0, ['Venue coordination', 'Travel logistics', 'Guest transfers'], ['bk', 'tr', 'ev'], 'ACTIVE', 'READY_FOR_WORK', 0, 'google'],
  ['e16', 'SMA-EMP-0143', 'Esther Wanjala', 'Esther', 'esther.wanjala@suparmall.co.ke', '+254 720 118 542', 'Vendor Onboarding Officer', 'employee', 'commerce-trade-operations', 'e10', 'Contract', -300, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:30', '16:30', 0, ['Vendor onboarding', 'Product listings', 'Quality checks'], ['sh'], 'ACTIVE', 'READY_FOR_WORK', 0, 'outlook'],
  ['e17', 'SMA-EMP-0144', 'David Ochieng', 'David', 'david.ochieng@suparmall.co.ke', '+254 733 208 776', 'Field Officer', 'field', 'property-asset-operations', 'e3', 'Contract', -220, 'Nairobi — field based', [1, 2, 3, 4, 5], '08:00', '17:00', 1, ['Site inspection', 'Evidence capture'], ['re'], 'ACTIVE', 'PENDING_TRAINING', 0, 'none'],
  ['e18', 'SMA-EMP-0145', 'Lydia Muthoni', 'Lydia', 'lydia.muthoni@suparmall.co.ke', '+254 721 990 302', 'Customer Support Officer', 'support', 'customer-experience-support', 'e13', 'Permanent', -2, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5, 6], '09:00', '18:00', 0, ['Case handling', 'Booking support'], ['sh', 'bk'], 'INVITED', 'ONBOARDING_INCOMPLETE', 0, 'none'],
  ['e19', 'SMA-EMP-0120', 'Michael Oduor', 'Michael', 'michael.oduor@suparmall.co.ke', '+254 722 307 991', 'Head of Operations', 'ops_head', 'executive-office', 'e1', 'Permanent', -1550, 'Nairobi HQ — Upper Hill', [1, 2, 3, 4, 5], '08:00', '18:00', 1, ['Operations leadership', 'Marketplace operations', 'Escalations'], ['re', 'ac', 'tr', 'sh', 'cl', 'sv', 'bk', 'vh', 'ops'], 'ACTIVE', 'READY_FOR_WORK', 0, 'google'],
];

const AVATARS = [
  'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&q=80',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&q=80',
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=80',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=80',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&q=80',
  'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&q=80',
  'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=200&q=80',
  'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=200&q=80',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80',
  'https://images.unsplash.com/photo-1531427186611-ecfd6d936c79?w=200&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200&q=80',
  'https://images.unsplash.com/photo-1463453091185-61582044d556?w=200&q=80',
  'https://images.unsplash.com/photo-1521119989659-a83eee488004?w=200&q=80',
  'https://images.unsplash.com/photo-1554151228-14d9def656e4?w=200&q=80',
  'https://images.unsplash.com/photo-1552058544-f2b08422138a?w=200&q=80',
];

interface DemoEmployee {
  id: string; empNo: string; name: string; preferredName: string; email: string; phone: string;
  title: string; role: string; roleLabel: string; departmentId: string; departmentName: string;
  managerId: string | null; employmentType: string; startDate: string; workLocation: string;
  timezone: string; workDays: number[]; workStart: string; workEnd: string; fieldwork: boolean;
  skills: string[]; marketplaceTags: string[]; accountStatus: string; onboardingStatus: string;
  mfaEnabled: boolean; calendarProvider: string; avatarUrl: string; suspendedReason: string | null;
  lastLoginAt: string; createdAt: string; updatedAt: string;
}

const employees: DemoEmployee[] = EMP_ROWS.map((r, i) => {
  const [code, empNo, name, pref, email, phone, title, role, deptId, mgr, type, startOff, loc, days, ws, we, field, skills, tags, acct, ob, mfa, cal, suspended] = r;
  const start = dateOnly(startOff);
  return {
    id: code, empNo, name, preferredName: pref, email, phone, title, role, roleLabel: roleLabel(role),
    departmentId: deptId, departmentName: deptName(deptId) || '', managerId: mgr, employmentType: type,
    startDate: start, workLocation: loc, timezone: 'Africa/Nairobi', workDays: days, workStart: ws, workEnd: we,
    fieldwork: !!field, skills, marketplaceTags: tags, accountStatus: acct, onboardingStatus: ob,
    mfaEnabled: !!mfa, calendarProvider: cal, avatarUrl: AVATARS[i % AVATARS.length],
    suspendedReason: suspended || null, lastLoginAt: iso(now),
    createdAt: day(startOff, 8, 0), updatedAt: iso(now),
  };
});

const empByCode = (code: string | null | undefined) => employees.find((e) => e.id === code) || null;
const empName = (code: string | null | undefined) => empByCode(code)?.name || null;
const empAvatar = (code: string | null | undefined) => empByCode(code)?.avatarUrl || null;

function userFor(emp: DemoEmployee): User {
  return {
    id: emp.id, empNo: emp.empNo, name: emp.name, preferredName: emp.preferredName, email: emp.email,
    phone: emp.phone, title: emp.title, role: emp.role, roleLabel: emp.roleLabel,
    departmentId: emp.departmentId, departmentName: emp.departmentName, managerId: emp.managerId,
    employmentType: emp.employmentType, startDate: emp.startDate, workLocation: emp.workLocation,
    timezone: emp.timezone, workDays: emp.workDays, workStart: emp.workStart, workEnd: emp.workEnd,
    fieldwork: emp.fieldwork, skills: emp.skills, marketplaceTags: emp.marketplaceTags,
    accountStatus: emp.accountStatus, onboardingStatus: emp.onboardingStatus, mfaEnabled: emp.mfaEnabled,
    calendarProvider: emp.calendarProvider, avatarUrl: emp.avatarUrl, suspendedReason: emp.suspendedReason,
    lastLoginAt: emp.lastLoginAt, createdAt: emp.createdAt, updatedAt: emp.updatedAt,
    permissions: rolePerms(emp.role), nav: roleNav(emp.role),
  };
}

/* ------------------------------------------------------------------ projects */
interface DemoProject {
  id: string; code: string; name: string; description: string; departmentId: string;
  departmentName: string; ownerId: string | null; ownerName: string | null; division: string | null;
  status: string; startDate: string; endDate: string | null; budgetKes: number | null;
  stats: { total: number; done: number; open: number; overdue: number; submitted: number };
  progress: number; createdAt: string; updatedAt: string;
}

const projects: DemoProject[] = [
  { id: 'p1', code: 'PRJ-101', name: 'Property Inspection Drive — Q1', description: 'Complete inspections and evidence for priority managed properties ahead of the January viewing calendar.', departmentId: 'property-asset-operations', ownerId: 'e9', division: 'Real Estate', status: 'ACTIVE', startDate: dateOnly(-21), endDate: dateOnly(30), budgetKes: 450000, createdAt: day(-30, 9), updatedAt: day(-1) },
  { id: 'p2', code: 'PRJ-102', name: 'Marketplace Vendor Onboarding', description: 'Onboard ten electronics and home vendors with verified listings before the January trade push.', departmentId: 'commerce-trade-operations', ownerId: 'e10', division: 'Shop', status: 'ACTIVE', startDate: dateOnly(-14), endDate: dateOnly(42), budgetKes: 280000, createdAt: day(-30, 9), updatedAt: day(-1) },
  { id: 'p3', code: 'PRJ-103', name: 'Nairobi Live Music Festival — Event Operations', description: 'Venue permits, guest transfers, run-of-show and attendee readiness for the festival.', departmentId: 'bookings-travel-experiences', ownerId: 'e11', division: 'Events', status: 'ACTIVE', startDate: dateOnly(-10), endDate: dateOnly(18), budgetKes: 1250000, createdAt: day(-30, 9), updatedAt: day(-1) },
  { id: 'p4', code: 'PRJ-104', name: 'Customer Response Time Sprint', description: 'Bring first-response time under four hours across Stays, Shop, Services and Travel enquiries.', departmentId: 'customer-experience-support', ownerId: 'e13', division: 'Service', status: 'ACTIVE', startDate: dateOnly(-30), endDate: dateOnly(25), budgetKes: 120000, createdAt: day(-30, 9), updatedAt: day(-2) },
  { id: 'p5', code: 'PRJ-105', name: 'December Payout Reconciliation', description: 'Reconcile the December vendor payout batch and clear finance-held exceptions.', departmentId: 'finance-reconciliation', ownerId: 'e7', division: 'Finance', status: 'ACTIVE', startDate: dateOnly(-7), endDate: dateOnly(10), budgetKes: 60000, createdAt: day(-7, 9), updatedAt: day(-1) },
].map((p) => ({
  ...p,
  departmentName: deptName(p.departmentId) || '',
  ownerName: empName(p.ownerId),
  stats: { total: 0, done: 0, open: 0, overdue: 0, submitted: 0 },
  progress: 0,
}));

const projById = (id: string | null | undefined) => projects.find((p) => p.id === id) || null;

/* ------------------------------------------------------------------ tasks */
// [key, title, desc, projectKey, deptId, ownerCode, supCode, reviewerCode, div, priority, status, progress, dueInHours, estHours, blocked]
type TaskSeed = [string, string, string, string | null, string, string | null, string, string, string, string, string, number, number, number, string | null];

const TASK_SEED: TaskSeed[] = [
  ['t1', 'Inspect Karema House — VT-3301 Kilimani viewing', 'Pre-viewing inspection for VT-3301. Capture the standard 12-photo set, water and electricity meter readings, and confirm access arrangements.', 'p1', 'property-asset-operations', 'e4', 'e3', 'e3', 'Real Estate', 'HIGH', 'IN_PROGRESS', 60, 20, 3, null],
  ['t2', 'Verify title deed and county permits for Karema House', 'Confirm the title deed copy and county single-business permit NCC-8841 are current before the listing goes live.', 'p1', 'property-asset-operations', 'e4', 'e3', 'e3', 'Real Estate', 'HIGH', 'SUBMITTED', 100, -26, 2, null],
  ['t3', 'Re-inspect Westlands apartment leak', "Tenant-reported leak in the master bedroom. Re-inspection needed after the contractor's first visit.", 'p1', 'property-asset-operations', 'e4', 'e3', 'e3', 'Real Estate', 'URGENT', 'BLOCKED', 35, -49, 2, 'Access denied by tenant; caretaker unavailable until Thursday.'],
  ['t4', 'Onboard 10 new electronics vendors', 'Collect KYC, signed vendor terms, bank details and 5 sample listings per vendor for the January trade push.', 'p2', 'commerce-trade-operations', 'e16', 'e10', 'e10', 'Shop', 'MEDIUM', 'IN_PROGRESS', 40, 96, 12, null],
  ['t5', 'Approve Logitech product photos for listings', 'Review the enhanced product photo set for the Logitech catalogue and approve images for live listings.', 'p2', 'commerce-trade-operations', 'e16', 'e10', 'e10', 'Shop', 'MEDIUM', 'SUBMITTED', 100, -70, 2, null],
  ['t6', 'Confirm venue permit for Nairobi Live Music Festival', 'Follow up with the county office on permit NCC-8841 and upload the approved permit to the event file.', 'p3', 'bookings-travel-experiences', 'e15', 'e11', 'e11', 'Events', 'URGENT', 'IN_PROGRESS', 70, -22, 4, null],
  ['t7', 'Book airport transfers for 12 festival guests', 'Arrange JKIA transfers for the twelve confirmed festival guests arriving on three flights. Confirm driver and vehicle details.', 'p3', 'bookings-travel-experiences', null, 'e11', 'e11', 'Travel', 'HIGH', 'OPEN', 0, 52, 3, null],
  ['t8', 'Reply to customer enquiry — Leopard Rock Lodge booking', 'Answer the family cottage availability enquiry for 24–27 December from the booking thread and confirm next steps.', 'p4', 'customer-experience-support', 'e6', 'e13', 'e13', 'Stays', 'HIGH', 'ASSIGNED', 0, -31, 1, null],
  ['t9', 'Update FAQ for vehicle hire deposits', 'Add the new refundable deposit terms and M-Pesa payment steps to the vehicle hire FAQ page.', 'p4', 'customer-experience-support', 'e6', 'e13', 'e13', 'Vehicle Hire', 'LOW', 'SUBMITTED', 100, 12, 2, null],
  ['t10', 'Reconcile November payout batch', 'Match the November payout batch (KES 1.24M) against completed bookings and flag exceptions for Finance approval.', 'p5', 'finance-reconciliation', 'e7', 'e1', 'e1', 'Finance', 'HIGH', 'IN_PROGRESS', 50, 44, 6, null],
  ['t11', 'Prepare Q1 marketing campaign brief', 'Draft the Q1 campaign brief covering Shop, Stays and Events with budget split and channel plan.', null, 'marketing-business-growth', 'e8', 'e1', 'e1', 'Marketing', 'MEDIUM', 'IN_PROGRESS', 45, 110, 8, null],
  ['t12', 'Set up staff MFA rollout', 'Enable MFA for privileged roles first (CEO, HR, Finance, Technology, Ops), then schedule the remaining staff rollout.', null, 'technology-data', 'e14', 'e1', 'e1', 'Technology', 'HIGH', 'ASSIGNED', 10, 72, 6, null],
  ['t13', 'Fix broken image gallery on Shop listings', 'Product image gallery fails to lazy-load on listing pages for vendors with more than 8 photos.', null, 'technology-data', null, 'e14', 'e14', 'Shop', 'HIGH', 'OPEN', 0, 26, 4, null],
  ['t14', 'Verify Karema House water meter readings', 'Photograph the water meter, record the reading and attach it to VT-3301 Kilimani viewing evidence.', 'p1', 'property-asset-operations', 'e4', 'e3', 'e3', 'Real Estate', 'LOW', 'COMPLETED', 100, -120, 1, null],
  ['t15', 'Draft festival run-of-show', 'Prepare the minute-by-minute run-of-show for the festival main stage and share with the events team.', 'p3', 'bookings-travel-experiences', 'e15', 'e11', 'e11', 'Events', 'MEDIUM', 'IN_PROGRESS', 30, 75, 5, null],
  ['t16', 'Confirm spa appointment listing details', 'Verify the service durations, prices and therapist availability for the spa appointment listing before publishing.', 'p4', 'customer-experience-support', 'e6', 'e13', 'e13', 'Services', 'HIGH', 'IN_PROGRESS', 20, -92, 2, null],
  ['t17', 'Prepare December vendor payout schedule', 'Compile the December payout schedule for Finance sign-off. Settlement release always requires a named human decision.', 'p5', 'finance-reconciliation', 'e7', 'e1', 'e1', 'Finance', 'HIGH', 'OPEN', 0, 30, 4, null],
];

const OPEN_STATUSES = ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'BLOCKED'];

const tasks = TASK_SEED.map((r, i) => {
  const [key, title, description, projKey, deptId, ownerCode, supCode, revCode, division, priority, status, progress, dueH, est, blocked] = r;
  const proj = projById(projKey);
  const dueAt = hoursFrom(dueH);
  const overdue = OPEN_STATUSES.includes(status) && new Date(dueAt).getTime() < now.getTime();
  const createdOff = -12 + Math.min(i, 8);
  return {
    id: key, ref: `TASK-${1001 + i}`, title, description,
    projectId: projKey, projectName: proj?.name || null, projectCode: proj?.code || null,
    departmentId: deptId, departmentName: deptName(deptId) || '',
    ownerId: ownerCode, ownerName: empName(ownerCode), ownerAvatar: empAvatar(ownerCode),
    supervisorId: supCode, supervisorName: empName(supCode), reviewerId: revCode, createdBy: supCode,
    division, priority, status, progress, dueAt, estimatedHours: est, blockedReason: blocked,
    overdue, createdAt: day(createdOff, 9, 15), updatedAt: day(-1, 11, 30),
    completedAt: status === 'COMPLETED' ? hoursFrom(-96) : null,
  };
});

const taskById = (id: string | null | undefined) => tasks.find((t) => t.id === id) || null;

// Task review history + activity (mirrors seed task_reviews / audit).
const taskReviews: Array<{ id: string; taskId: string; reviewerId: string; reviewerName: string; decision: string; comment: string; createdAt: string }> = [
  { id: 'tr1', taskId: 't14', reviewerId: 'e3', reviewerName: 'Brian Otieno', decision: 'APPROVED', comment: 'Meter photo and reading verified against the visit evidence.', createdAt: hoursFrom(-95) },
  { id: 'tr2', taskId: 't16', reviewerId: 'e13', reviewerName: 'Cynthia Auma', decision: 'REWORK', comment: 'Therapist availability for weekends is missing. Confirm and resubmit.', createdAt: hoursFrom(-60) },
];

/* ------------------------------------------------------------------ calendar events */
const att = (code: string) => {
  const e = empByCode(code)!;
  return { employeeId: e.id, name: e.name, email: e.email, response: 'ACCEPTED' };
};

const events = [
  { id: 'ev1', title: 'Property team stand-up', type: 'MEETING', startsAt: day(0, 9, 0), endsAt: day(0, 9, 30), allDay: false, location: 'HQ Boardroom / Google Meet', ownerId: 'e3', taskId: null, projectId: null, status: 'CONFIRMED', notes: 'Daily priorities and blockers.', travelMinutes: 0, createdBy: 'e3', attendees: [att('e4'), att('e9')] },
  { id: 'ev2', title: 'VT-3301 Kilimani viewing — Karema House', type: 'APPOINTMENT', startsAt: day(1, 10, 0), endsAt: day(1, 11, 0), allDay: false, location: 'Karema House, Kilimani', ownerId: 'e4', taskId: 't1', projectId: 'p1', status: 'CONFIRMED', notes: 'Customer viewing with the agent. Arrive 15 minutes early for access and meter photos.', travelMinutes: 30, createdBy: 'e4', attendees: [att('e3')] },
  { id: 'ev3', title: 'Festival venue walkthrough', type: 'FIELD_VISIT', startsAt: day(1, 14, 0), endsAt: day(1, 16, 0), allDay: false, location: 'Ngong Racecourse grounds', ownerId: 'e15', taskId: 't6', projectId: 'p3', status: 'CONFIRMED', notes: null, travelMinutes: 45, createdBy: 'e15', attendees: [att('e11')] },
  { id: 'ev4', title: 'Weekly operations review', type: 'MEETING', startsAt: day(2, 16, 0), endsAt: day(2, 17, 0), allDay: false, location: 'HQ Boardroom', ownerId: 'e1', taskId: null, projectId: null, status: 'CONFIRMED', notes: 'Department updates, escalations, marketplace incidents.', travelMinutes: 0, createdBy: 'e1', attendees: [att('e19'), att('e9'), att('e10'), att('e11'), att('e13')] },
  { id: 'ev5', title: 'Vendor onboarding clinic — Shop', type: 'MEETING', startsAt: day(3, 11, 0), endsAt: day(3, 12, 0), allDay: false, location: 'Google Meet', ownerId: 'e10', taskId: null, projectId: null, status: 'CONFIRMED', notes: 'Walk new electronics vendors through KYC and listing quality.', travelMinutes: 0, createdBy: 'e10', attendees: [att('e16')] },
  { id: 'ev6', title: 'Deadline: TASK-1001 Karema House inspection', type: 'TASK_DEADLINE', startsAt: hoursFrom(20), endsAt: new Date(now.getTime() + 20 * 3600000 + 15 * 60000).toISOString(), allDay: false, location: null, ownerId: 'e4', taskId: 't1', projectId: null, status: 'CONFIRMED', notes: null, travelMinutes: 0, createdBy: 'e4', attendees: [] },
  { id: 'ev7', title: 'Leopard Rock Lodge — family cottage (provisional)', type: 'APPOINTMENT', startsAt: day(4, 15, 0), endsAt: day(4, 15, 30), allDay: false, location: 'Phone call', ownerId: 'e6', taskId: 't8', projectId: null, status: 'CONFIRMED', notes: 'Provisional hold pending customer confirmation.', travelMinutes: 0, createdBy: 'e6', attendees: [] },
  { id: 'ev8', title: 'Annual leave — Amina Hassan', type: 'LEAVE', startsAt: day(-14, 0, 0), endsAt: day(-12, 23, 59), allDay: true, location: null, ownerId: 'e4', taskId: null, projectId: null, status: 'CONFIRMED', notes: 'leave:l1 · Family event upcountry.', travelMinutes: 0, createdBy: 'e2', attendees: [] },
];

const eventWithNames = (e: typeof events[number]) => ({ ...e, ownerName: empName(e.ownerId) });

/* ------------------------------------------------------------------ attendance */
type AttRow = { id: string; employeeId: string; workDate: string; checkInAt: string | null; checkOutAt: string | null; status: string; notes: string | null };
const attendance: AttRow[] = [];
let attSeq = 0;
const addAtt = (code: string, offset: number, inH: number | null, inM = 0, outH: number | null = null, outM = 0, status = 'PRESENT') => {
  attSeq += 1;
  attendance.push({
    id: `a${attSeq}`, employeeId: code, workDate: dateOnly(offset),
    checkInAt: inH === null ? null : day(offset, inH, inM),
    checkOutAt: outH === null ? null : day(offset, outH, outM),
    status, notes: status === 'ABSENT' ? 'No check-in recorded' : null,
  });
};
// Today: some staff already checked in
addAtt('e4', 0, 8, 32);
addAtt('e8', 0, 9, 2);
addAtt('e15', 0, 8, 25);
addAtt('e16', 0, 8, 47);
addAtt('e3', 0, 8, 30);
addAtt('e1', 0, 7, 55);
addAtt('e9', 0, 8, 15);
addAtt('e7', 0, 8, 40);
// Previous weekdays
for (let d = -1; d >= -5; d--) {
  const wd = new Date(now);
  wd.setDate(wd.getDate() + d);
  const dow = wd.getDay();
  if (dow === 0 || dow === 6) continue;
  addAtt('e4', d, 8, 28 + (Math.abs(d) % 5), 17, 33);
  addAtt('e16', d, 8, 41, 17, 38);
  addAtt('e15', d, 8, 19, 17, 31);
  addAtt('e3', d, 8, 26, 17, 35);
  if (d <= -2) addAtt('e6', d, 9, 5, 18, 12);
}

/* ------------------------------------------------------------------ timesheets */
type TsEntry = { id: string; workDate: string; taskId: string | null; taskRef: string | null; taskTitle: string | null; hours: number; description: string };
let tsSeq = 0;
const tsEntry = (date: string, taskKey: string | null, hours: number, description: string): TsEntry => {
  const t = taskById(taskKey);
  tsSeq += 1;
  return { id: `te${tsSeq}`, workDate: date, taskId: taskKey, taskRef: t?.ref || null, taskTitle: t?.title || null, hours, description };
};

const deviation = (total: number, sched: number) => (sched ? Math.round(((total - sched) / sched) * 100) : 0);

interface DemoTimesheet {
  id: string; employeeId: string; departmentId: string; weekStart: string; weekEnd: string;
  totalHours: number; scheduledHours: number; status: string; submittedAt: string | null;
  approvedBy: string | null; approvedAt: string | null; decisionNote: string | null;
  exceptionFlag: boolean; deviationPct: number; withinTolerance: boolean;
  createdAt: string; updatedAt: string; entries: TsEntry[];
}

function mkTimesheet(o: {
  id: string; code: string; weekStart: string; weekEnd: string; status: string;
  submittedAt?: string | null; approvedBy?: string | null; approvedAt?: string | null; note?: string | null;
  scheduled: number; entries: TsEntry[];
}): DemoTimesheet {
  const total = Math.round(o.entries.reduce((s, e) => s + e.hours, 0) * 10) / 10;
  const dev = deviation(total, o.scheduled);
  return {
    id: o.id, employeeId: o.code, departmentId: empByCode(o.code)?.departmentId || '',
    weekStart: o.weekStart, weekEnd: o.weekEnd, totalHours: total, scheduledHours: o.scheduled,
    status: o.status, submittedAt: o.submittedAt || null, approvedBy: o.approvedBy || null,
    approvedAt: o.approvedAt || null, decisionNote: o.note || null,
    exceptionFlag: Math.abs(dev) > 15, deviationPct: dev, withinTolerance: Math.abs(dev) <= 15,
    createdAt: day(-2, 17), updatedAt: o.submittedAt || day(-2, 17), entries: o.entries,
  };
}

const timesheets: DemoTimesheet[] = [
  mkTimesheet({ id: 'ts1', code: 'e4', weekStart: weekStartStr, weekEnd: weekEndStr, status: 'SUBMITTED', submittedAt: hoursFrom(-4), scheduled: 40, entries: [
    tsEntry(inWeek(0), 't1', 7.5, 'Karema House inspection preparation and photo set'),
    tsEntry(inWeek(0), 't2', 1, 'Permit verification follow-up'),
    tsEntry(inWeek(1), 't1', 8, 'Meter readings and listing QA'),
    tsEntry(inWeek(2), 't1', 8, 'Viewing coordination with agent'),
    tsEntry(inWeek(3), 't3', 6.5, 'Westlands leak re-inspection (access blocked)'),
    tsEntry(inWeek(4), 't2', 7, 'Title deed and county permit verification'),
  ] }),
  mkTimesheet({ id: 'ts2', code: 'e16', weekStart: weekStartStr, weekEnd: weekEndStr, status: 'SUBMITTED', submittedAt: hoursFrom(-6), scheduled: 40, entries: [
    tsEntry(inWeek(0), 't4', 10, 'Vendor onboarding calls (early start)'),
    tsEntry(inWeek(1), 't4', 10, 'Vendor KYC collection and follow-ups'),
    tsEntry(inWeek(2), 't5', 9.5, 'Logitech photo review and vendor clinic prep'),
    tsEntry(inWeek(3), 't4', 10, 'Vendor onboarding clinic'),
    tsEntry(inWeek(4), 't4', 8.5, 'Listing QA and onboarding tracker update'),
  ] }),
  mkTimesheet({ id: 'ts3', code: 'e6', weekStart: weekStartStr, weekEnd: weekEndStr, status: 'SUBMITTED', submittedAt: hoursFrom(-8), scheduled: 54, entries: [
    tsEntry(inWeek(0), 't8', 8, 'Customer enquiry triage'),
    tsEntry(inWeek(1), 't8', 8, 'Leopard Rock Lodge booking enquiry follow-up'),
    tsEntry(inWeek(2), 't9', 8, 'Vehicle hire FAQ drafting'),
    tsEntry(inWeek(3), 't16', 6, 'Spa appointment listing checks'),
    tsEntry(inWeek(4), 't16', 6, 'Therapist availability confirmation'),
  ] }),
  mkTimesheet({ id: 'ts4', code: 'e8', weekStart: weekStartStr, weekEnd: weekEndStr, status: 'SUBMITTED', submittedAt: hoursFrom(-3), scheduled: 45, entries: [
    tsEntry(inWeek(0), 't11', 9, 'Campaign brief research and audience notes'),
    tsEntry(inWeek(1), 't11', 9, 'Q1 campaign brief drafting'),
    tsEntry(inWeek(2), 't11', 9, 'Channel plan and budget split'),
    tsEntry(inWeek(3), 't11', 9, 'Creative direction review'),
    tsEntry(inWeek(4), 't11', 4, 'Partner follow-ups'),
  ] }),
  mkTimesheet({ id: 'ts5', code: 'e15', weekStart: weekStartStr, weekEnd: weekEndStr, status: 'DRAFT', scheduled: 40, entries: [
    tsEntry(inWeek(0), 't6', 8, 'Venue permit follow-up'),
    tsEntry(inWeek(1), 't15', 8, 'Run-of-show drafting'),
    tsEntry(inWeek(2), 't6', 8, 'County office visit and permit upload'),
    tsEntry(inWeek(3), 't15', 8, 'Stage schedule coordination'),
  ] }),
  mkTimesheet({ id: 'ts6', code: 'e3', weekStart: lastWeekStartStr, weekEnd: lastWeekEndStr, status: 'APPROVED', submittedAt: day(-6, 17), approvedBy: 'e9', approvedAt: day(-5, 9), note: 'Approved — within tolerance.', scheduled: 40, entries: [
    tsEntry(lastWeekDay(0), 't1', 8, 'Property team planning'),
    tsEntry(lastWeekDay(1), 't1', 8, 'Karema House preparation review'),
    tsEntry(lastWeekDay(2), 't3', 8, 'Westlands contractor coordination'),
    tsEntry(lastWeekDay(3), 't2', 8, 'Title deed review'),
    tsEntry(lastWeekDay(4), 't2', 8, 'Supervisor reviews and handover'),
  ] }),
];

/* ------------------------------------------------------------------ leave */
const leave = [
  { id: 'l1', employeeId: 'e4', departmentId: 'property-asset-operations', type: 'ANNUAL', startDate: dateOnly(-14), endDate: dateOnly(-12), days: 3, reason: 'Family event upcountry.', coverEmployeeId: 'e3', coverName: 'Brian Otieno', status: 'APPROVED', decidedBy: 'e9', decidedByName: 'Mercy Wambui', decidedAt: day(-19, 10), decisionNote: 'Cover confirmed with Brian.', requiresCeo: false, createdAt: day(-20, 8, 45), updatedAt: day(-19, 10) },
  { id: 'l2', employeeId: 'e16', departmentId: 'commerce-trade-operations', type: 'ANNUAL', startDate: dateOnly(21), endDate: dateOnly(23), days: 3, reason: 'Wedding leave.', coverEmployeeId: 'e10', coverName: 'Victor Omondi', status: 'PENDING', decidedBy: null, decidedByName: null, decidedAt: null, decisionNote: null, requiresCeo: false, createdAt: day(-1, 8, 45), updatedAt: day(-1, 8, 45) },
  { id: 'l3', employeeId: 'e8', departmentId: 'marketing-business-growth', type: 'ANNUAL', startDate: dateOnly(8), endDate: dateOnly(10), days: 3, reason: 'Short break after campaign launch.', coverEmployeeId: null, coverName: null, status: 'PENDING', decidedBy: null, decidedByName: null, decidedAt: null, decisionNote: null, requiresCeo: false, createdAt: day(-1, 8, 45), updatedAt: day(-1, 8, 45) },
  { id: 'l4', employeeId: 'e15', departmentId: 'bookings-travel-experiences', type: 'SICK', startDate: dateOnly(0), endDate: dateOnly(1), days: 2, reason: 'Malaria — clinic appointment and rest advised. Clinic note to follow.', coverEmployeeId: 'e11', coverName: 'Naomi Chebet', status: 'PENDING', decidedBy: null, decidedByName: null, decidedAt: null, decisionNote: null, requiresCeo: true, createdAt: day(0, 8, 45), updatedAt: day(0, 8, 45) },
  { id: 'l5', employeeId: 'e1', departmentId: 'executive-office', type: 'ANNUAL', startDate: dateOnly(30), endDate: dateOnly(32), days: 3, reason: 'Family holiday (board informed).', coverEmployeeId: 'e19', coverName: 'Michael Oduor', status: 'PENDING', decidedBy: null, decidedByName: null, decidedAt: null, decisionNote: null, requiresCeo: false, createdAt: day(-2, 8, 45), updatedAt: day(-2, 8, 45) },
  { id: 'l6', employeeId: 'e4', departmentId: 'property-asset-operations', type: 'SICK', startDate: dateOnly(-30), endDate: dateOnly(-30), days: 1, reason: 'Migraine — clinic visit.', coverEmployeeId: null, coverName: null, status: 'APPROVED', decidedBy: 'e1', decidedByName: 'Stephen Kihara', decidedAt: day(-30, 10), decisionNote: 'Approved by CEO after call-back.', requiresCeo: true, createdAt: day(-31, 8, 45), updatedAt: day(-30, 10) },
];

/* ------------------------------------------------------------------ daily reports */
const dailyReports = [
  { id: 'dr1', employeeId: 'e4', departmentId: 'property-asset-operations', reportDate: dateOnly(0), completed: 'Completed Karema House photo set and meter readings; submitted permit verification for review.', blockers: 'Westlands re-inspection blocked — tenant access denied until Thursday.', urgent: 'URGENT: Westlands access still blocked; viewing is tomorrow 10:00.', hours: 8, createdAt: day(0, 17, 10) },
  { id: 'dr2', employeeId: 'e15', departmentId: 'bookings-travel-experiences', reportDate: dateOnly(0), completed: 'County permit follow-up done; run-of-show first draft shared with events team.', blockers: null, urgent: null, hours: 8, createdAt: day(0, 17, 10) },
  { id: 'dr3', employeeId: 'e16', departmentId: 'commerce-trade-operations', reportDate: dateOnly(0), completed: 'Onboarded 4 of 10 electronics vendors; Logitech photo set resubmitted for approval.', blockers: 'Two vendors have not returned bank details.', urgent: null, hours: 8, createdAt: day(0, 17, 10) },
  { id: 'dr4', employeeId: 'e8', departmentId: 'marketing-business-growth', reportDate: dateOnly(0), completed: 'Q1 campaign brief sections 1–3 drafted; channel mix agreed with CEO office.', blockers: null, urgent: null, hours: 7, createdAt: day(0, 17, 10) },
  { id: 'dr5', employeeId: 'e4', departmentId: 'property-asset-operations', reportDate: dateOnly(-1), completed: 'Inspection checklist updated; Karema House visit scheduled.', blockers: null, urgent: null, hours: 8, createdAt: day(-1, 17, 10) },
  { id: 'dr6', employeeId: 'e15', departmentId: 'bookings-travel-experiences', reportDate: dateOnly(-1), completed: 'Guest transfer list consolidated.', blockers: null, urgent: null, hours: 8, createdAt: day(-1, 17, 10) },
  { id: 'dr7', employeeId: 'e16', departmentId: 'commerce-trade-operations', reportDate: dateOnly(-1), completed: 'Vendor KYC tracker updated.', blockers: null, urgent: null, hours: 8, createdAt: day(-1, 17, 10) },
  { id: 'dr8', employeeId: 'e3', departmentId: 'property-asset-operations', reportDate: dateOnly(-1), completed: 'Team stand-up and task allocation.', blockers: null, urgent: null, hours: 8, createdAt: day(-1, 17, 10) },
  { id: 'dr9', employeeId: 'e6', departmentId: 'customer-experience-support', reportDate: dateOnly(-1), completed: 'Customer queries triaged; Leopard Rock enquiry assigned.', blockers: null, urgent: null, hours: 8, createdAt: day(-1, 17, 10) },
];

/* ------------------------------------------------------------------ field visits & evidence */
const fieldVisits = [
  { id: 'fv1', ref: 'FV-3001', taskId: 't1', employeeId: 'e4', departmentId: 'property-asset-operations', title: 'Karema House pre-viewing inspection', location: 'Karema House, Kilimani', visitType: 'INSPECTION', scheduledStart: day(1, 9, 15), scheduledEnd: day(1, 11, 0), status: 'PLANNED', checkInAt: null, checkOutAt: null, notes: 'Capture the 12-photo set and meter readings.', createdAt: day(-1, 10), updatedAt: day(-1, 10) },
  { id: 'fv2', ref: 'FV-3002', taskId: 't14', employeeId: 'e4', departmentId: 'property-asset-operations', title: 'Karema House water meter verification', location: 'Karema House, Kilimani', visitType: 'INSPECTION', scheduledStart: day(-4, 10, 0), scheduledEnd: day(-4, 11, 0), status: 'COMPLETED', checkInAt: day(-4, 10, 2), checkOutAt: day(-4, 10, 54), notes: 'Meter reading photographed and recorded. Evidence set complete.', createdAt: day(-5, 9), updatedAt: day(-4, 11) },
  { id: 'fv3', ref: 'FV-3003', taskId: 't3', employeeId: 'e4', departmentId: 'property-asset-operations', title: 'Westlands apartment leak re-inspection', location: 'Westlands, Nairobi', visitType: 'INSPECTION', scheduledStart: day(1, 14, 0), scheduledEnd: day(1, 15, 0), status: 'PLANNED', checkInAt: null, checkOutAt: null, notes: 'Access blocked by tenant — reschedule with caretaker.', createdAt: day(-1, 10), updatedAt: day(-1, 10) },
  { id: 'fv4', ref: 'FV-3004', taskId: 't6', employeeId: 'e15', departmentId: 'bookings-travel-experiences', title: 'Festival venue walkthrough', location: 'Ngong Racecourse grounds', visitType: 'AUDIT', scheduledStart: day(1, 14, 0), scheduledEnd: day(1, 16, 0), status: 'PLANNED', checkInAt: null, checkOutAt: null, notes: 'Confirm stage access, power and guest routes.', createdAt: day(-2, 9), updatedAt: day(-2, 9) },
];

const evidenceFiles = [
  { id: 'evd1', visitId: 'fv2', taskId: 't14', uploadedBy: 'e4', filename: 'water-meter-reading.jpg', mime: 'image/jpeg', sizeBytes: 1843200, sha256: '6f1c08a2d5e1a9b7c4f3e2d1a0b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a2b1', category: 'meter', createdAt: day(-4, 11, 12) },
  { id: 'evd2', visitId: 'fv2', taskId: 't14', uploadedBy: 'e4', filename: 'meter-reading-sheet.pdf', mime: 'application/pdf', sizeBytes: 240100, sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90', category: 'document', createdAt: day(-4, 11, 12) },
  { id: 'evd3', visitId: 'fv2', taskId: 't14', uploadedBy: 'e4', filename: 'karema-house-12-photo-set.zip', mime: 'application/zip', sizeBytes: 18400300, sha256: 'ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100', category: 'photo_set', createdAt: day(-4, 11, 13) },
];

const visitWithNames = (v: typeof fieldVisits[number]) => ({
  ...v,
  taskRef: taskById(v.taskId)?.ref || null,
  taskTitle: taskById(v.taskId)?.title || null,
  employeeName: empName(v.employeeId),
  evidenceCount: evidenceFiles.filter((f) => f.visitId === v.id).length,
});

/* ------------------------------------------------------------------ finance requests */
const financeRequests: any[] = [
  { id: 'f1', ref: 'FR-2001', type: 'REFUND', amountKes: 12500, description: 'Duplicate payment — booking BK-2041 (Leopard Rock Lodge)', status: 'PENDING', requestedBy: 'e13', decidedBy: null, decidedAt: null, createdAt: day(0, 12, 20) },
  { id: 'f2', ref: 'FR-2002', type: 'PAYOUT', amountKes: 84000, description: 'December payout batch — Tours & Travel vendor V-118', status: 'PENDING', requestedBy: 'e7', decidedBy: null, decidedAt: null, createdAt: day(-1, 12, 20) },
  { id: 'f3', ref: 'FR-2003', type: 'REFUND', amountKes: 4500, description: 'Double charge — airport transfer booking TR-5510', status: 'PENDING', requestedBy: 'e7', decidedBy: null, decidedAt: null, createdAt: day(-1, 12, 20) },
];

/* ------------------------------------------------------------------ comms threads, messages, drafts */
interface DemoMessage { id: string; threadId: string; direction: string; fromAddress: string; toAddress: string; body: string; provider: string | null; providerMessageId: string | null; sentByName: string | null; createdAt: string }
interface DemoThread { id: string; subject: string; channel: string; departmentId: string; status: string; createdBy: string; createdAt: string; updatedAt: string; messages: DemoMessage[] }

let msgSeq = 0;
const mkMsg = (threadId: string, o: { dir: string; from: string; to: string; body: string; at: string; provider?: string; pid?: string; by?: string }): DemoMessage => {
  msgSeq += 1;
  return { id: `m${msgSeq}`, threadId, direction: o.dir, fromAddress: o.from, toAddress: o.to, body: o.body, provider: o.provider || null, providerMessageId: o.pid || null, sentByName: o.by ? empName(o.by) : null, createdAt: o.at };
};

const threads: DemoThread[] = [
  { id: 'th1', subject: 'Booking enquiry — Leopard Rock Lodge (BK-2041)', channel: 'EMAIL', departmentId: 'bookings-travel-experiences', status: 'OPEN', createdBy: 'e11', createdAt: hoursFrom(-7), updatedAt: hoursFrom(-7), messages: [
    mkMsg('th1', { dir: 'INBOUND', from: 'guest@example.com', to: 'bookings@suparmall.co.ke', body: 'Hi, is the family cottage available for 24–27 December? We are two adults and three children. Please confirm the rate and whether breakfast is included.', at: hoursFrom(-7) }),
  ] },
  { id: 'th2', subject: 'Invoice query — order SH-8821', channel: 'EMAIL', departmentId: 'finance-reconciliation', status: 'OPEN', createdBy: 'e7', createdAt: hoursFrom(-5), updatedAt: hoursFrom(-5), messages: [
    mkMsg('th2', { dir: 'INBOUND', from: 'customer@example.com', to: 'finance@suparmall.co.ke', body: 'I was charged twice for order SH-8821. Please refund the duplicate payment of KES 4,500 to my M-Pesa number ending 441.', at: hoursFrom(-5) }),
  ] },
  { id: 'th3', subject: 'Vendor onboarding documents — electronics batch', channel: 'EMAIL', departmentId: 'commerce-trade-operations', status: 'PENDING', createdBy: 'e16', createdAt: hoursFrom(-30), updatedAt: hoursFrom(-22), messages: [
    mkMsg('th3', { dir: 'OUTBOUND', from: 'vendors@suparmall.co.ke', to: 'vendor@example.com', body: 'Please share your KRA PIN, bank details and five sample product listings for review.', provider: 'gmail', pid: 'mock-gmail-seed-001', by: 'e16', at: hoursFrom(-30) }),
    mkMsg('th3', { dir: 'INBOUND', from: 'vendor@example.com', to: 'vendors@suparmall.co.ke', body: 'KRA PIN attached. Bank details to follow tomorrow.', at: hoursFrom(-22) }),
  ] },
  { id: 'th4', subject: 'Weekly operations handover', channel: 'INTERNAL', departmentId: 'executive-office', status: 'CLOSED', createdBy: 'e19', createdAt: hoursFrom(-20), updatedAt: hoursFrom(-20), messages: [
    mkMsg('th4', { dir: 'OUTBOUND', from: 'michael.oduor@suparmall.co.ke', to: 'stephen.kihara@suparmall.co.ke', body: 'Handover: permit NCC-8841 pending county confirmation; payout reconciliation 50% complete; Leopard Rock enquiry needs a response today.', by: 'e19', at: hoursFrom(-20) }),
  ] },
];

const threadToList = (t: DemoThread) => {
  const last = t.messages[t.messages.length - 1];
  return {
    id: t.id, subject: t.subject, channel: t.channel, departmentId: t.departmentId,
    departmentName: deptName(t.departmentId), status: t.status, createdBy: t.createdBy,
    createdByName: empName(t.createdBy), messageCount: t.messages.length,
    lastMessage: last ? { preview: last.body.slice(0, 140), direction: last.direction, createdAt: last.createdAt } : null,
    createdAt: t.createdAt, updatedAt: t.updatedAt,
  };
};

const emailDrafts = [
  { id: 'd1', subject: 'Partnership proposal — Suparmall × Tours', toAddresses: [{ name: 'Partnerships', email: 'partners@example.com' }], fromAddress: 'operations@suparmall.co.ke', provider: 'gmail', status: 'HELD', deciderName: null, decidedAt: null, providerMessageId: null, body: 'Hello,\n\nThank you for the partnership proposal. We would be glad to explore a joint tours package for the Q1 season. Our bookings team will share available dates and terms this week.\n\nRegards,\nAI Operations Assistant · on behalf of Stephen Kihara, CEO · Suparmall HQ, Upper Hill, Nairobi', editedBody: null, createdAt: hoursFrom(-26) },
  { id: 'd2', subject: 'Weekly operations summary — week to date', toAddresses: [{ name: 'Michael Oduor', email: 'michael.oduor@suparmall.co.ke' }], fromAddress: 'operations@suparmall.co.ke', provider: 'gmail', status: 'SENT', deciderName: 'Stephen Kihara', decidedAt: hoursFrom(-24), providerMessageId: 'mock-gmail-sent-001', body: 'Michael,\n\nSummary: 4 tasks submitted for review, 3 leave requests pending, 2 timesheets awaiting approval. Permit NCC-8841 still pending county confirmation.\n\nRegards,\nAI Operations Assistant', editedBody: null, createdAt: hoursFrom(-26) },
];

/* ------------------------------------------------------------------ marketplace events */
const marketplaceEvents = [
  { id: 'me1', source: 'stays', externalId: 'BK-2041', eventType: 'booking.created', payload: { title: 'Leopard Rock Lodge — family cottage 24–27 Dec', reference: 'BK-2041', division: 'Stays' }, status: 'PROCESSED', processedAt: day(-1, 10, 5), createdAt: day(-1, 10, 0) },
  { id: 'me2', source: 'shop', externalId: 'SH-8821', eventType: 'order.paid', payload: { title: 'Order SH-8821 — Logitech MX Keys', reference: 'SH-8821', division: 'Shop' }, status: 'PROCESSED', processedAt: day(-1, 10, 5), createdAt: day(-1, 10, 0) },
  { id: 'me3', source: 'travel', externalId: 'TR-5510', eventType: 'booking.created', payload: { title: 'Airport transfer — JKIA to Westlands', reference: 'TR-5510', division: 'Travel', urgent: true }, status: 'PROCESSED', processedAt: day(-2, 10, 5), createdAt: day(-2, 10, 0) },
  { id: 'me4', source: 'shop', externalId: 'SH-8890', eventType: 'order.paid', payload: { title: 'Order SH-8890 — Anker charging bundle', reference: 'SH-8890', division: 'Shop' }, status: 'PROCESSED', processedAt: day(0, 9, 30), createdAt: day(0, 9, 25) },
];

/* ------------------------------------------------------------------ notifications */
const notifications = [
  { id: 'n1', kind: 'approval', title: '3 refunds/payouts await named approval', body: 'Refund FR-2001 (KES 12,500), payout FR-2002 (KES 84,000) and refund FR-2003 (KES 4,500) are pending.', channel: 'in_app', entityType: 'finance_request', entityId: 'f1', readAt: null, createdAt: hoursFrom(-2) },
  { id: 'n2', kind: 'escalation', title: 'Sickness leave needs CEO call-back', body: 'Peter Kimani filed 2 day(s) sickness leave from today. Sickness is never auto-approved.', channel: 'sms', entityType: 'leave', entityId: 'l4', readAt: null, createdAt: hoursFrom(-1) },
  { id: 'n3', kind: 'approval', title: 'Review requested: TASK-1002', body: 'Amina Hassan submitted “Verify title deed and county permits for Karema House”.', channel: 'in_app', entityType: 'task', entityId: 't2', readAt: null, createdAt: hoursFrom(-3) },
  { id: 'n4', kind: 'task', title: 'New assignment: TASK-1001', body: 'Karema House inspection — due in under a day. Evidence standard: 12-photo set and meter readings.', channel: 'in_app', entityType: 'task', entityId: 't1', readAt: null, createdAt: hoursFrom(-20) },
  { id: 'n5', kind: 'task', title: 'Overdue: TASK-1003', body: 'Westlands apartment leak re-inspection is overdue and blocked on tenant access.', channel: 'in_app', entityType: 'task', entityId: 't3', readAt: null, createdAt: hoursFrom(-6) },
  { id: 'n6', kind: 'approval', title: 'Review requested: TASK-1006', body: 'Peter Kimani updated the venue permit task.', channel: 'in_app', entityType: 'task', entityId: 't6', readAt: null, createdAt: hoursFrom(-5) },
  { id: 'n7', kind: 'approval', title: 'Review requested: TASK-1009', body: 'Faith Njeri submitted the vehicle hire FAQ update.', channel: 'in_app', entityType: 'task', entityId: 't9', readAt: null, createdAt: hoursFrom(-4) },
  { id: 'n8', kind: 'approval', title: 'Agent action held', body: 'Refund FR-2003 needs Finance or CEO approval before any release.', channel: 'in_app', entityType: 'finance_request', entityId: 'f3', readAt: hoursFrom(-9), createdAt: hoursFrom(-10) },
  { id: 'n9', kind: 'security', title: 'MFA rollout reminder', body: 'Privileged roles must enable MFA before production cut-over.', channel: 'in_app', entityType: 'task', entityId: 't12', readAt: hoursFrom(-11), createdAt: hoursFrom(-12) },
  { id: 'n10', kind: 'security', title: 'Invitation pending: Lydia Muthoni', body: 'The invitation for Lydia Muthoni was issued and has not yet been accepted.', channel: 'in_app', entityType: 'invitation', entityId: 'inv1', readAt: hoursFrom(-25), createdAt: hoursFrom(-26) },
];

/* ------------------------------------------------------------------ invitations */
const invitations = [
  { id: 'inv1', employeeId: 'e18', email: 'lydia.muthoni@suparmall.co.ke', status: 'PENDING', expiresAt: day(7), createdAt: day(-2, 9), acceptedAt: null },
  { id: 'inv2', employeeId: 'e5', email: 'joseph.mwangi@suparmall.co.ke', status: 'REVOKED', expiresAt: day(-9), createdAt: day(-16, 9), acceptedAt: null },
];

/* ------------------------------------------------------------------ audit trail */
const auditEntries = [
  { id: 'au1', actorId: 'e1', actorName: 'Stephen Kihara', action: 'EMPLOYEE_CREATED', entityType: 'employee', entityId: 'e19', summary: 'Created employee record SMA-EMP-0120 for Michael Oduor (Head of Operations)', meta: {}, createdAt: hoursFrom(-1200) },
  { id: 'au2', actorId: 'e2', actorName: 'Wanjiru Kamau', action: 'INVITATION_CREATED', entityType: 'invitation', entityId: 'inv1', summary: 'Invitation issued to lydia.muthoni@suparmall.co.ke', meta: {}, createdAt: hoursFrom(-26) },
  { id: 'au3', actorId: 'e9', actorName: 'Mercy Wambui', action: 'TASK_ASSIGNED', entityType: 'task', entityId: 't1', summary: 'Assigned TASK-1001 to Amina Hassan', meta: {}, createdAt: hoursFrom(-140) },
  { id: 'au4', actorId: 'e9', actorName: 'Mercy Wambui', action: 'TASK_ASSIGNED', entityType: 'task', entityId: 't2', summary: 'Assigned TASK-1002 to Amina Hassan', meta: {}, createdAt: hoursFrom(-140) },
  { id: 'au5', actorId: 'e11', actorName: 'Naomi Chebet', action: 'TASK_ASSIGNED', entityType: 'task', entityId: 't6', summary: 'Assigned TASK-1006 to Peter Kimani', meta: {}, createdAt: hoursFrom(-90) },
  { id: 'au6', actorId: 'e4', actorName: 'Amina Hassan', action: 'TASK_SUBMITTED', entityType: 'task', entityId: 't2', summary: 'TASK-1002 submitted for review by Amina Hassan', meta: {}, createdAt: hoursFrom(-30) },
  { id: 'au7', actorId: 'e16', actorName: 'Esther Wanjala', action: 'TASK_SUBMITTED', entityType: 'task', entityId: 't5', summary: 'TASK-1005 submitted for review by Esther Wanjala', meta: {}, createdAt: hoursFrom(-70) },
  { id: 'au8', actorId: 'e13', actorName: 'Cynthia Auma', action: 'TASK_RETURNED_FOR_REWORK', entityType: 'task', entityId: 't16', summary: 'TASK-1016 returned for rework by Cynthia Auma', meta: { comment: 'Therapist availability for weekends is missing.' }, createdAt: hoursFrom(-60) },
  { id: 'au9', actorId: 'e3', actorName: 'Brian Otieno', action: 'TASK_APPROVED', entityType: 'task', entityId: 't14', summary: 'TASK-1014 approved and completed by Brian Otieno', meta: {}, createdAt: hoursFrom(-95) },
  { id: 'au10', actorId: 'e9', actorName: 'Mercy Wambui', action: 'LEAVE_APPROVED', entityType: 'leave_request', entityId: 'e4', summary: 'ANNUAL leave for Amina Hassan approved by Mercy Wambui', meta: {}, createdAt: hoursFrom(-320) },
  { id: 'au11', actorId: 'e1', actorName: 'Stephen Kihara', action: 'LEAVE_APPROVED', entityType: 'leave_request', entityId: 'e4', summary: 'SICK leave for Amina Hassan approved by Stephen Kihara', meta: {}, createdAt: hoursFrom(-720) },
  { id: 'au12', actorId: 'e1', actorName: 'Stephen Kihara', action: 'FINANCE_REQUEST_REJECTED', entityType: 'finance_request', entityId: 'FR-1990', summary: 'REFUND FR-1990 rejected by Stephen Kihara — duplicate claim', meta: {}, createdAt: hoursFrom(-48) },
  { id: 'au13', actorId: 'e14', actorName: 'Kevin Mutua', action: 'INTEGRATION_CONNECTED', entityType: 'integration', entityId: 'google-workspace', summary: 'Connected Google Workspace / Gmail (operations@suparmall.co.ke)', meta: {}, createdAt: hoursFrom(-480) },
  { id: 'au14', actorId: 'e14', actorName: 'Kevin Mutua', action: 'INTEGRATION_CONNECTED', entityType: 'integration', entityId: 'google-calendar', summary: 'Connected Google Calendar (operations@suparmall.co.ke)', meta: {}, createdAt: hoursFrom(-480) },
  { id: 'au15', actorId: null, actorName: 'System', action: 'MARKETPLACE_EVENT_PROCESSED', entityType: 'marketplace_event', entityId: 'me1', summary: 'Marketplace booking.created routed to Bookings, Travel & Experiences', meta: { reference: 'BK-2041' }, createdAt: hoursFrom(-24) },
  { id: 'au16', actorId: 'e1', actorName: 'Stephen Kihara', action: 'AGENT_RUN_COMPLETED', entityType: 'agent_run', entityId: 'ar1', summary: 'Previous agent run completed: 3 executed, 1 held, 4 inspected', meta: {}, createdAt: hoursFrom(-25) },
  { id: 'au17', actorId: 'e5', actorName: 'Joseph Mwangi', action: 'EMPLOYEE_SUSPENDED', entityType: 'employee', entityId: 'e5', summary: 'Suspended Joseph Mwangi: pending disciplinary review; sessions revoked', meta: {}, createdAt: hoursFrom(-216) },
  { id: 'au18', actorId: 'e16', actorName: 'Esther Wanjala', action: 'DAILY_REPORT_FILED', entityType: 'daily_report', entityId: 'dr3', summary: 'Daily report filed for today (8h) by Esther Wanjala', meta: {}, createdAt: day(0, 17, 10) },
];

/* ------------------------------------------------------------------ agent runs */
const agentRuns: any[] = [
  {
    id: 'ar1', startedBy: 'e1', startedByName: 'Stephen Kihara', mode: 'manual', gateEnabled: true,
    status: 'PENDING_REVIEW', summary: '3 actions queued. 1 email draft requires CEO approval.',
    startedAt: day(0, 7, 30), finishedAt: day(0, 7, 31),
    counts: { total: 3, executed: 1, pending: 2, held: 0 },
    actions: [
      { id: 'aa1', seq: 1, kind: 'reminder', title: 'Send overdue task reminder', description: 'Remind owner about TASK-1003', why: 'Task is overdue and blocked', impact: ['Task owner notified'], sensitivity: 'low', status: 'EXECUTED', payload: { taskId: 't3' }, result: 'Notification queued', createdAt: day(0, 7, 30), executedAt: day(0, 7, 31), draft: null },
      { id: 'aa2', seq: 2, kind: 'email', title: 'Draft vendor compliance email', description: 'Email vendor about missing compliance document', why: 'Compliance document missing on an active listing', impact: ['External email'], sensitivity: 'medium', status: 'PENDING_REVIEW', payload: { to: 'vendor@example.com' }, result: null, createdAt: day(0, 7, 30), executedAt: null, draft: { id: 'ad1', status: 'PENDING_APPROVAL', provider: 'gmail', subject: 'Action required: fire safety certificate renewal', body: 'Dear vendor team,\n\nPlease share the renewed fire-safety certificate for your listing so we can keep it live.\n\nRegards,\nSuparmall Operations', editedBody: null, to: [{ name: 'Vendor', email: 'vendor@example.com' }], from: 'operations@suparmall.co.ke', providerMessageId: null, decidedBy: null, decidedByName: null, threadId: null } },
      { id: 'aa3', seq: 3, kind: 'escalation', title: 'Escalate finance reconciliation', description: 'Escalate the payout reconciliation task to the CEO', why: 'High value and approaching its due date', impact: ['CEO visibility'], sensitivity: 'high', status: 'PENDING_REVIEW', payload: { taskId: 't10' }, result: null, createdAt: day(0, 7, 30), executedAt: null, draft: null },
    ],
  },
  {
    id: 'ar2', startedBy: 'e1', startedByName: 'Stephen Kihara', mode: 'scheduled', gateEnabled: true,
    status: 'COMPLETED', summary: 'Overnight sweep: 4 tasks chased, 2 timesheets auto-approved inside tolerance, 1 held for review.',
    startedAt: day(-1, 6, 0), finishedAt: day(-1, 6, 4),
    counts: { total: 7, executed: 6, pending: 0, held: 1 },
    actions: [
      { id: 'aa4', seq: 1, kind: 'reminder', title: 'Chase overdue tasks', description: 'Sent reminders for every overdue open task', why: 'Overdue work needs owner attention', impact: ['In-app reminders'], sensitivity: 'low', status: 'EXECUTED', payload: {}, result: '4 reminders sent', createdAt: day(-1, 6, 0), executedAt: day(-1, 6, 1), draft: null },
      { id: 'aa5', seq: 2, kind: 'timesheet', title: 'Auto-approve timesheets inside ±15%', description: 'Rule R-2 auto-approval for compliant timesheets', why: 'Within tolerance, no exception flag', impact: ['Timesheet approvals'], sensitivity: 'medium', status: 'EXECUTED', payload: {}, result: '2 timesheets approved', createdAt: day(-1, 6, 1), executedAt: day(-1, 6, 2), draft: null },
      { id: 'aa6', seq: 3, kind: 'finance', title: 'Hold payout release', description: 'Payout FR-2002 held for named human approval', why: 'Settlement release always requires a named human decision', impact: ['Finance hold'], sensitivity: 'high', status: 'HELD', payload: { financeId: 'f2' }, result: 'Held pending Finance/CEO decision', createdAt: day(-1, 6, 2), executedAt: null, draft: null },
    ],
  },
];

const agentConfig = {
  emailGate: true,
  defaultProvider: 'gmail',
  providers: [
    { id: 'gmail', label: 'Gmail', from: 'operations@suparmall.co.ke', account: 'operations@suparmall.co.ke' },
    { id: 'outlook', label: 'Microsoft 365', from: 'operations@suparmall.co.ke', account: 'operations@suparmall.co.ke' },
  ],
  limits: { financeKes: 50000, timesheetTolerancePct: 15, annualEntitlementDays: 21 },
  approver: 'Stephen Kihara (Owner / CEO)',
  engine: 'Deterministic rules engine — R-1 leave balance + cover, R-2 ±15% timesheet tolerance, R-3 reviewer ≠ submitter. No LLM calls.',
};

/* ------------------------------------------------------------------ admin overview */
const integrations = [
  { id: 'ig1', provider: 'google-workspace', label: 'Google Workspace / Gmail', category: 'email', status: 'CONNECTED', accountLabel: 'operations@suparmall.co.ke', scopes: ['gmail.send', 'gmail.readonly'], connectedAt: day(-20, 10), updatedAt: day(-1), simulated: true },
  { id: 'ig2', provider: 'microsoft-365', label: 'Microsoft 365 / Outlook', category: 'email', status: 'DISCONNECTED', accountLabel: null, scopes: ['mail.send', 'mail.read'], connectedAt: null, updatedAt: day(-20), simulated: true },
  { id: 'ig3', provider: 'google-calendar', label: 'Google Calendar', category: 'calendar', status: 'CONNECTED', accountLabel: 'operations@suparmall.co.ke', scopes: ['calendar.events', 'freebusy.read'], connectedAt: day(-20, 10), updatedAt: day(-1), simulated: true },
  { id: 'ig4', provider: 'outlook-calendar', label: 'Microsoft Outlook Calendar', category: 'calendar', status: 'DISCONNECTED', accountLabel: null, scopes: ['Calendars.ReadWrite'], connectedAt: null, updatedAt: day(-20), simulated: true },
  { id: 'ig5', provider: 'google-meet', label: 'Google Meet', category: 'meeting', status: 'DISCONNECTED', accountLabel: null, scopes: ['meetings.space.created'], connectedAt: null, updatedAt: day(-20), simulated: true },
  { id: 'ig6', provider: 'sms-gateway', label: "SMS Gateway (Africa's Talking)", category: 'sms', status: 'DISCONNECTED', accountLabel: null, scopes: ['sms.send'], connectedAt: null, updatedAt: day(-20), simulated: true },
  { id: 'ig7', provider: 'whatsapp-business', label: 'WhatsApp Business Platform', category: 'messaging', status: 'DISCONNECTED', accountLabel: null, scopes: ['whatsapp.business.messages'], connectedAt: null, updatedAt: day(-20), simulated: true },
  { id: 'ig8', provider: 'social-channels', label: 'Social Channels (Facebook, Instagram, X)', category: 'social', status: 'DISCONNECTED', accountLabel: null, scopes: ['pages.read', 'comments.manage'], connectedAt: null, updatedAt: day(-20), simulated: true },
];

const adminRules = [
  { trigger: 'Task overdue', rule: 'Notify owner and supervisor', channels: 'In-app + email draft' },
  { trigger: 'Leave request', rule: 'Route to approver (R-1)', channels: 'In-app' },
  { trigger: 'Timesheet submitted', rule: 'Route to approver (R-2)', channels: 'In-app' },
  { trigger: 'Finance request', rule: 'Named human decision required', channels: 'In-app + approval queue' },
];
const adminPolicies = [
  { id: 'pol1', name: 'Leave approval', version: '1.0', summary: 'R-1: balance/overlap/cover checks enforced.' },
  { id: 'pol2', name: 'Timesheet approval', version: '1.0', summary: 'R-2: ±15% tolerance enforced.' },
  { id: 'pol3', name: 'Task review', version: '1.0', summary: 'R-3: reviewer cannot be submitter.' },
  { id: 'pol4', name: 'Agent action gate', version: '1.0', summary: 'Outbound email and finance release require named approval.' },
];
const adminSettings = {
  timezone: 'Africa/Nairobi', currency: 'KES', emailProvider: 'simulated',
  agentEmailGate: true, agentFinanceLimitKes: 50000, timesheetTolerancePct: 15,
};

/* ------------------------------------------------------------------ derived: project stats */
function refreshProjectStats() {
  for (const p of projects) {
    const pt = tasks.filter((t) => t.projectId === p.id);
    const done = pt.filter((t) => t.status === 'COMPLETED').length;
    const open = pt.filter((t) => OPEN_STATUSES.includes(t.status)).length;
    const overdue = pt.filter((t) => t.overdue).length;
    const submitted = pt.filter((t) => t.status === 'SUBMITTED').length;
    p.stats = { total: pt.length, done, open, overdue, submitted };
    p.progress = pt.length ? Math.round(((done + submitted) / pt.length) * 100) : 0;
  }
}
refreshProjectStats();

/* ------------------------------------------------------------------ derived: department stats */
function deptStats(id: string) {
  const members = employees.filter((e) => e.departmentId === id);
  const dt = tasks.filter((t) => t.departmentId === id);
  return {
    memberCount: members.length,
    openTasks: dt.filter((t) => OPEN_STATUSES.includes(t.status)).length,
    overdue: dt.filter((t) => t.overdue).length,
    submitted: dt.filter((t) => t.status === 'SUBMITTED').length,
    activeProjects: projects.filter((p) => p.departmentId === id && p.status === 'ACTIVE').length,
    pendingLeave: leave.filter((l) => l.departmentId === id && l.status === 'PENDING').length,
  };
}

function departmentList(user: User | null) {
  return DEPT_ROWS.map(([id, name, description, headCode]) => {
    const headEmp = empByCode(headCode);
    return {
      id, name, slug: id, description,
      head: headEmp ? { id: headEmp.id, name: headEmp.name, title: headEmp.title, email: headEmp.email } : null,
      ...deptStats(id),
      isMine: !!user && (user.departmentId === id || user.id === headCode),
    };
  });
}

/* ------------------------------------------------------------------ derived: reports summary */
function reportsSummary(user: User | null) {
  const total = tasks.length;
  const open = tasks.filter((t) => OPEN_STATUSES.includes(t.status)).length;
  const overdue = tasks.filter((t) => t.overdue).length;
  const submitted = tasks.filter((t) => t.status === 'SUBMITTED').length;
  const completed = tasks.filter((t) => t.status === 'COMPLETED').length;

  const byStatusMap = new Map<string, number>();
  for (const t of tasks) byStatusMap.set(t.status, (byStatusMap.get(t.status) || 0) + 1);
  const byStatus = [...byStatusMap.entries()].map(([status, count]) => ({ status, count }));

  const byDepartment = DEPT_ROWS.map(([id, name]) => {
    const dt = tasks.filter((t) => t.departmentId === id);
    return {
      id, name, total: dt.length,
      open: dt.filter((t) => OPEN_STATUSES.includes(t.status)).length,
      overdue: dt.filter((t) => t.overdue).length,
      completed: dt.filter((t) => t.status === 'COMPLETED').length,
    };
  }).filter((d) => d.total > 0);

  const loadMap = new Map<string, { open: number; overdue: number }>();
  for (const t of tasks) {
    if (!t.ownerId || !OPEN_STATUSES.includes(t.status)) continue;
    const cur = loadMap.get(t.ownerId) || { open: 0, overdue: 0 };
    cur.open += 1;
    if (t.overdue) cur.overdue += 1;
    loadMap.set(t.ownerId, cur);
  }
  const workload = [...loadMap.entries()]
    .map(([id, v]) => {
      const e = empByCode(id);
      return { id, name: e?.name || 'Unassigned', departmentName: e?.departmentName || null, openTasks: v.open, overdue: v.overdue };
    })
    .sort((a, b) => b.openTasks - a.openTasks)
    .slice(0, 8);

  const active = employees.filter((e) => e.accountStatus === 'ACTIVE').length;
  const suspended = employees.filter((e) => e.accountStatus === 'SUSPENDED').length;
  const invited = employees.filter((e) => e.accountStatus === 'INVITED').length;
  const notReady = employees.filter((e) => e.onboardingStatus !== 'READY_FOR_WORK').length;

  const present = attendance.filter((a) => a.workDate === dateOnly(0) && a.checkInAt).length;
  const reportsFiled = dailyReports.filter((r) => r.reportDate === dateOnly(0)).length;
  const pendingLeave = leave.filter((l) => l.status === 'PENDING').length;

  const lbMap = new Map<string, { type: string; status: string; requests: number; days: number }>();
  for (const l of leave) {
    const key = `${l.type}|${l.status}`;
    const cur = lbMap.get(key) || { type: l.type, status: l.status, requests: 0, days: 0 };
    cur.requests += 1;
    cur.days += l.days;
    lbMap.set(key, cur);
  }

  const role = user?.role || 'ceo';
  const scope = role === 'dept_head' ? 'department'
    : ['ceo', 'ops_head', 'hr', 'tech'].includes(role) ? 'company'
    : 'personal';

  return {
    scope, generatedAt: iso(now), year: now.getFullYear(),
    tasks: {
      total, open, overdue, submitted, completed,
      completionRate: total ? Math.round((completed / total) * 100) : 0,
      avgProgress: total ? Math.round(tasks.reduce((s, t) => s + t.progress, 0) / total) : 0,
      byStatus, byDepartment,
    },
    workload,
    people: { total: employees.length, active, suspended, invited, notReady },
    today: { date: dateOnly(0), present, reportsFiled, pendingLeave },
    leaveByType: [...lbMap.values()],
    fieldVisits: {
      planned: fieldVisits.filter((v) => v.status === 'PLANNED').length,
      inProgress: fieldVisits.filter((v) => v.status === 'IN_PROGRESS').length,
      completed: fieldVisits.filter((v) => v.status === 'COMPLETED').length,
    },
  };
}

/* ------------------------------------------------------------------ derived: approvals */
function approvalsFor(user: User | null) {
  const can = (p: string) => !!user && user.permissions.includes(p);
  const canReviewTasks = can('tasks:review');
  const canApproveLeave = can('leave:approve');
  const canApproveTimesheets = can('timesheets:approve');
  const canApproveFinance = can('finance:approve');

  const taskReviews = canReviewTasks ? tasks.filter((t) => t.status === 'SUBMITTED') : [];
  const leaveList = canApproveLeave ? leave.filter((l) => l.status === 'PENDING') : [];
  const timesheetsList = canApproveTimesheets
    ? timesheets.filter((t) => t.status === 'SUBMITTED').map((t) => ({
        id: t.id, employeeId: t.employeeId, employeeName: empName(t.employeeId) || '—',
        weekStart: t.weekStart, weekEnd: t.weekEnd, totalHours: t.totalHours,
        scheduledHours: t.scheduledHours, status: t.status, submittedAt: t.submittedAt,
        exceptionFlag: t.exceptionFlag, deviationPct: t.deviationPct,
      }))
    : [];
  const financeList = canApproveFinance ? financeRequests.filter((f) => f.status === 'PENDING') : [];

  const nudges: Array<{ level: string; text: string }> = [];
  const od = tasks.filter((t) => t.overdue).length;
  if (od) nudges.push({ level: 'warn', text: `${od} task${od === 1 ? ' is' : 's are'} overdue.` });
  if (leaveList.length) nudges.push({ level: 'info', text: `${leaveList.length} leave request${leaveList.length === 1 ? '' : 's'} awaiting decision.` });
  if (timesheetsList.length) nudges.push({ level: 'info', text: `${timesheetsList.length} timesheet${timesheetsList.length === 1 ? '' : 's'} submitted for approval.` });
  if (financeList.length) nudges.push({ level: 'warn', text: `${financeList.length} finance request${financeList.length === 1 ? '' : 's'} need a named decision.` });
  if (!nudges.length) nudges.push({ level: 'ok', text: 'Nothing is waiting on you right now.' });

  return {
    taskReviews, leave: leaveList, timesheets: timesheetsList, finance: financeList, nudges,
    counts: {
      taskReviews: taskReviews.length, leave: leaveList.length,
      timesheets: timesheetsList.length, finance: financeList.length,
      total: taskReviews.length + leaveList.length + timesheetsList.length + financeList.length,
    },
    capabilities: { canReviewTasks, canApproveLeave, canApproveTimesheets, canApproveFinance },
  };
}

/* ------------------------------------------------------------------ auth helpers */
const DEMO_EMAIL_KEY = 'swos.demo.email';

function persistEmail(email: string) {
  try { localStorage.setItem(DEMO_EMAIL_KEY, email); } catch { /* storage unavailable */ }
}
function storedEmail(): string | null {
  try { return localStorage.getItem(DEMO_EMAIL_KEY); } catch { return null; }
}
function clearStoredEmail() {
  try { localStorage.removeItem(DEMO_EMAIL_KEY); } catch { /* ignore */ }
}

function pickUser(email: string): User {
  const e = (email || '').trim().toLowerCase();
  const emp = e
    ? employees.find((x) => x.email.toLowerCase() === e) ||
      employees.find((x) => e.length >= 4 && x.email.toLowerCase().includes(e))
    : null;
  if (emp) return userFor(emp);
  const ceo = employees.find((x) => x.role === 'ceo')!;
  return { ...userFor(ceo), email: email || ceo.email };
}

function currentUser(): User {
  return pickUser(storedEmail() || 'stephen.kihara@suparmall.co.ke');
}

function scopeFor(user: User | null): string {
  return user && MANAGER_ROLES.includes(user.role) ? 'full' : 'directory';
}

function leaveBalanceFor(user: User | null) {
  const entitlement = 21;
  const used = user
    ? leave
        .filter((l) => l.employeeId === user.id && l.status === 'APPROVED' && l.type === 'ANNUAL')
        .reduce((s, l) => s + l.days, 0)
    : 0;
  return { entitlement, used, remaining: Math.max(0, entitlement - used) };
}

/* ------------------------------------------------------------------ detail builders */
function employeeDetail(id: string, user: User | null) {
  const emp = empByCode(id);
  if (!emp) return null;
  const manager = emp.managerId ? empByCode(emp.managerId) : null;
  const open = tasks.filter((t) => t.ownerId === emp.id && OPEN_STATUSES.includes(t.status));
  return {
    employee: emp,
    stats: {
      openTasks: open.length,
      overdueTasks: open.filter((t) => t.overdue).length,
      pendingLeave: leave.filter((l) => l.employeeId === emp.id && l.status === 'PENDING').length,
      approvedLeaveDays: leave.filter((l) => l.employeeId === emp.id && l.status === 'APPROVED' && l.type === 'ANNUAL').reduce((s, l) => s + l.days, 0),
      unreadNotifications: notifications.filter((n) => !n.readAt).length,
    },
    manager: manager ? { id: manager.id, name: manager.name, title: manager.title } : null,
    invitations: invitations.filter((i) => i.employeeId === emp.id),
    scope: scopeFor(user),
  };
}

function departmentDetail(id: string, user: User | null) {
  const row = DEPT_ROWS.find((d) => d[0] === id);
  if (!row) return null;
  const [deptId, name, description, headCode] = row;
  const headEmp = empByCode(headCode);
  return {
    department: {
      id: deptId, name, slug: deptId, description,
      head: headEmp ? { id: headEmp.id, name: headEmp.name, title: headEmp.title, email: headEmp.email } : null,
      ...deptStats(deptId),
      isMine: !!user && (user.departmentId === deptId || user.id === headCode),
    },
    members: employees.filter((e) => e.departmentId === deptId).map((e) => ({
      id: e.id, name: e.name, title: e.title, email: e.email, role: e.role,
      account_status: e.accountStatus, onboarding_status: e.onboardingStatus, work_location: e.workLocation,
    })),
    openTasks: tasks.filter((t) => t.departmentId === deptId && OPEN_STATUSES.includes(t.status)).map((t) => ({
      id: t.id, ref: t.ref, title: t.title, status: t.status, priority: t.priority,
      due_at: t.dueAt, progress: t.progress, owner_name: t.ownerName, owner_id: t.ownerId,
    })),
    projects: projects.filter((p) => p.departmentId === deptId).map((p) => ({
      id: p.id, code: p.code, name: p.name, status: p.status, end_date: p.endDate,
    })),
  };
}

function projectDetail(id: string) {
  const p = projById(id);
  if (!p) return null;
  return {
    project: {
      ...p,
      tasks: tasks.filter((t) => t.projectId === p.id).map((t) => ({
        id: t.id, ref: t.ref, title: t.title, status: t.status, priority: t.priority,
        progress: t.progress, due_at: t.dueAt, owner_id: t.ownerId, owner_name: t.ownerName,
      })),
    },
  };
}

function taskDetail(id: string) {
  const t = taskById(id);
  if (!t) return null;
  const reviews = taskReviews
    .filter((r) => r.taskId === t.id)
    .map((r) => ({ id: r.id, reviewer_name: r.reviewerName, decision: r.decision, comment: r.comment, created_at: r.createdAt }));
  const activity: Array<{ id: string; action: string; summary: string; actor_name: string; created_at: string }> = [
    { id: `${t.id}-a1`, action: 'CREATED', summary: `Task ${t.ref} created and assigned`, actor_name: t.supervisorName || 'System', created_at: t.createdAt },
  ];
  if (t.ownerId) activity.push({ id: `${t.id}-a2`, action: 'ASSIGNED', summary: `Assigned to ${t.ownerName}`, actor_name: t.supervisorName || 'System', created_at: t.createdAt });
  if (t.status === 'SUBMITTED') activity.push({ id: `${t.id}-a3`, action: 'SUBMITTED', summary: `${t.ownerName || 'Owner'} submitted the work for review`, actor_name: t.ownerName || 'Owner', created_at: t.updatedAt });
  if (t.completedAt) activity.push({ id: `${t.id}-a4`, action: 'COMPLETED', summary: 'Approved and completed', actor_name: t.supervisorName || 'Reviewer', created_at: t.completedAt });
  if (t.status === 'BLOCKED' && t.blockedReason) activity.push({ id: `${t.id}-a5`, action: 'BLOCKED', summary: t.blockedReason, actor_name: t.ownerName || 'Owner', created_at: t.updatedAt });
  activity.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return { task: t, reviews, activity };
}

/* ------------------------------------------------------------------ mock request layer */
function parsePath(path: string): { p: string; q: URLSearchParams } {
  const i = path.indexOf('?');
  return {
    p: i >= 0 ? path.slice(0, i) : path,
    q: new URLSearchParams(i >= 0 ? path.slice(i + 1) : ''),
  };
}

export async function mockRequest<T = any>(path: string, opts: { method?: string; body?: any } = {}): Promise<T> {
  const method = (opts.method || 'GET').toUpperCase();
  const body: any = opts.body || {};
  const { p, q } = parsePath(path);
  await sleep(60 + Math.random() * 140);

  const R = (v: any): T => v as T;
  const user = currentUser();
  let m: RegExpMatchArray | null;

  /* ---------------------------------------------------------- auth */
  if (p === '/auth/login' && method === 'POST') {
    const typed = String(body.email || '').trim();
    const u = pickUser(typed);
    persistEmail(u.email);
    return R({
      accessToken: 'demo-access-token', refreshToken: 'demo-refresh-token',
      expiresAt: new Date(now.getTime() + 86400000).toISOString(), user: u,
    });
  }
  if (p === '/auth/me') return R({ user: currentUser() });
  if (p === '/auth/logout') { clearStoredEmail(); return R({ ok: true }); }
  if (p === '/auth/mfa/verify' && method === 'POST') {
    return R({
      accessToken: 'demo-access-token', refreshToken: 'demo-refresh-token',
      expiresAt: new Date(now.getTime() + 86400000).toISOString(), user: currentUser(),
    });
  }
  if (p === '/auth/change-password' && method === 'POST') {
    return R({ ok: true, message: 'Password changed for this demo session. Please sign in again.' });
  }
  if ((m = p.match(/^\/auth\/invitations\/([^/]+)$/))) {
    const inv = invitations.find((i) => i.id === m![1]) || invitations[0];
    const emp = empByCode(inv.employeeId);
    return R({
      status: inv.status, valid: inv.status === 'PENDING' && new Date(inv.expiresAt).getTime() > now.getTime(),
      email: inv.email, name: emp?.name || null, title: emp?.title || null,
      department: emp?.departmentName || null, expiresAt: inv.expiresAt,
    });
  }
  if ((m = p.match(/^\/auth\/invitations\/([^/]+)\/accept$/)) && method === 'POST') {
    return R({ ok: true });
  }

  /* ---------------------------------------------------------- notifications */
  if (p === '/notifications' && method === 'GET') {
    return R({ notifications, unreadCount: notifications.filter((n) => !n.readAt).length });
  }
  if ((m = p.match(/^\/notifications\/([^/]+)\/read$/)) && method === 'POST') {
    const n = notifications.find((x) => x.id === m![1]);
    if (n && !n.readAt) n.readAt = iso(now);
    return R({ ok: true });
  }
  if (p === '/notifications/read-all' && method === 'POST') {
    for (const n of notifications) if (!n.readAt) n.readAt = iso(now);
    return R({ ok: true });
  }

  /* ---------------------------------------------------------- approvals & reports */
  if (p === '/approvals' && method === 'GET') return R(approvalsFor(user));
  if (p === '/reports/summary' && method === 'GET') return R(reportsSummary(user));

  /* ---------------------------------------------------------- tasks */
  if (p === '/tasks' && method === 'GET') {
    const needle = (q.get('q') || '').trim().toLowerCase();
    let list = [...tasks];
    if (q.get('mine') === 'true') list = list.filter((t) => t.ownerId === user.id);
    if (q.get('overdue') === 'true') list = list.filter((t) => t.overdue);
    if (q.get('priority')) list = list.filter((t) => t.priority === q.get('priority'));
    if (q.get('status')) list = list.filter((t) => t.status === q.get('status'));
    if (q.get('departmentId')) list = list.filter((t) => t.departmentId === q.get('departmentId'));
    if (q.get('projectId')) list = list.filter((t) => t.projectId === q.get('projectId'));
    if (needle) list = list.filter((t) => `${t.ref} ${t.title} ${t.description || ''}`.toLowerCase().includes(needle));
    return R({ tasks: list });
  }
  if (p === '/tasks' && method === 'POST') {
    const idx = tasks.length + 1;
    const proj = projById(body.projectId);
    const owner = empByCode(body.ownerId);
    const t = {
      id: `tnew${idx}`, ref: `TASK-${1000 + idx}`, title: String(body.title || 'New task'),
      description: body.description || null, projectId: body.projectId || null,
      projectName: proj?.name || null, projectCode: proj?.code || null,
      departmentId: body.departmentId, departmentName: deptName(body.departmentId) || '',
      ownerId: owner?.id || null, ownerName: owner?.name || null, ownerAvatar: owner?.avatarUrl || null,
      supervisorId: user.id, supervisorName: user.name, reviewerId: body.reviewerId || null,
      createdBy: user.id, division: body.division || null, priority: body.priority || 'MEDIUM',
      status: owner ? 'ASSIGNED' : 'OPEN', progress: 0, dueAt: body.dueAt || day(7, 17),
      estimatedHours: body.estimatedHours ?? null, blockedReason: null, overdue: false,
      createdAt: iso(now), updatedAt: iso(now), completedAt: null,
    };
    tasks.unshift(t);
    refreshProjectStats();
    auditEntries.unshift({ id: `au-${Date.now()}`, actorId: user.id, actorName: user.name, action: 'TASK_CREATED', entityType: 'task', entityId: t.id, summary: `Created task ${t.ref}`, meta: {}, createdAt: iso(now) });
    return R({ task: t });
  }
  if ((m = p.match(/^\/tasks\/([^/]+)\/availability$/)) && method === 'GET') {
    const t = taskById(m[1]);
    const owner = empByCode(q.get('ownerId') || t?.ownerId);
    const start = q.get('start') || day(1, 9);
    const end = q.get('end') || day(1, 17);
    const blocked = !owner || owner.accountStatus !== 'ACTIVE';
    return R({
      available: !blocked,
      employeeId: owner?.id || '', employeeName: owner?.name || 'Unknown',
      window: { start, end },
      checks: [
        { key: 'exists', label: 'Employee record exists and is active', ok: !blocked },
        { key: 'overlap', label: 'No calendar overlap in the window', ok: true },
        { key: 'leave', label: 'No approved leave in the window', ok: true },
        { key: 'attendance', label: 'Window falls on working days', ok: true },
        { key: 'load', label: 'Open task load within limit', ok: true },
        { key: 'fieldwork', label: 'Fieldwork requirement satisfied', ok: true },
        { key: 'department', label: 'Department policy allows the hand-over', ok: true },
        { key: 'hours', label: 'Estimated hours fit availability', ok: true },
      ],
      conflicts: blocked ? [{ code: 'ACCOUNT_NOT_ACTIVE', message: `${owner?.name || 'The selected employee'} is not active (account ${owner?.accountStatus || 'unknown'}).` }] : [],
      warnings: [],
      alternative: null,
    });
  }
  if ((m = p.match(/^\/tasks\/([^/]+)$/))) {
    const id = m[1];
    if (method === 'GET') {
      const d = taskDetail(id);
      if (!d) throw new Error('Task not found');
      return R(d);
    }
    if (method === 'PATCH') {
      const t = taskById(id);
      if (t) {
        if (body.status !== undefined) {
          t.status = body.status;
          if (body.status === 'COMPLETED') { t.progress = 100; t.completedAt = iso(now); }
          if (body.status === 'SUBMITTED') t.progress = 100;
        }
        if (body.progress !== undefined) t.progress = Number(body.progress);
        if (body.blockedReason !== undefined) t.blockedReason = body.blockedReason || null;
        t.updatedAt = iso(now);
        t.overdue = OPEN_STATUSES.includes(t.status) && new Date(t.dueAt).getTime() < now.getTime();
        refreshProjectStats();
      }
      return R({ task: t });
    }
  }
  if ((m = p.match(/^\/tasks\/([^/]+)\/review$/)) && method === 'POST') {
    const t = taskById(m[1]);
    if (t) {
      const decision = body.decision === 'REWORK' ? 'REWORK' : 'APPROVED';
      taskReviews.unshift({
        id: `tr-${Date.now()}`, taskId: t.id, reviewerId: user.id, reviewerName: user.name,
        decision, comment: body.comment || null, createdAt: iso(now),
      });
      t.status = decision === 'APPROVED' ? 'COMPLETED' : 'IN_PROGRESS';
      if (decision === 'APPROVED') { t.progress = 100; t.completedAt = iso(now); }
      t.updatedAt = iso(now);
      t.overdue = OPEN_STATUSES.includes(t.status) && new Date(t.dueAt).getTime() < now.getTime();
      refreshProjectStats();
    }
    return R({ task: t });
  }
  if ((m = p.match(/^\/tasks\/([^/]+)\/assign$/)) && method === 'POST') {
    const t = taskById(m[1]);
    const owner = empByCode(body.ownerId);
    if (t && owner) {
      t.ownerId = owner.id; t.ownerName = owner.name; t.ownerAvatar = owner.avatarUrl;
      if (body.dueAt) t.dueAt = body.dueAt;
      if (body.estimatedHours !== undefined && body.estimatedHours !== null) t.estimatedHours = Number(body.estimatedHours);
      if (t.status === 'OPEN') t.status = 'ASSIGNED';
      t.updatedAt = iso(now);
      t.overdue = OPEN_STATUSES.includes(t.status) && new Date(t.dueAt).getTime() < now.getTime();
      refreshProjectStats();
    }
    return R({ task: t });
  }

  /* ---------------------------------------------------------- attendance */
  if (p === '/attendance/today' && method === 'GET') {
    const rec = attendance.find((a) => a.employeeId === user.id && a.workDate === dateOnly(0)) || null;
    return R({ date: dateOnly(0), record: rec ? { ...rec, employeeName: user.name, departmentId: user.departmentId } : null });
  }
  if (p === '/attendance' && method === 'GET') {
    const from = q.get('from') || dateOnly(-7);
    const to = q.get('to') || dateOnly(0);
    const empId = q.get('employeeId');
    const list = attendance
      .filter((a) => a.workDate >= from && a.workDate <= to)
      .filter((a) => !empId || a.employeeId === empId)
      .map((a) => ({ ...a, employeeName: empName(a.employeeId), departmentId: empByCode(a.employeeId)?.departmentId || null }));
    return R({ attendance: list });
  }
  if ((m = p.match(/^\/attendance\/([^/]+)$/)) && method === 'POST') {
    const action = m[1];
    const today = dateOnly(0);
    let rec = attendance.find((a) => a.employeeId === user.id && a.workDate === today);
    if (!rec) {
      rec = { id: `a-${Date.now()}`, employeeId: user.id, workDate: today, checkInAt: null, checkOutAt: null, status: 'PRESENT', notes: null };
      attendance.push(rec);
    }
    if (action === 'check-in') {
      if (rec.checkInAt) return R({ record: { ...rec, employeeName: user.name, departmentId: user.departmentId }, error: 'Already checked in today.' });
      rec.checkInAt = iso(now); rec.status = 'PRESENT';
    } else if (action === 'check-out') {
      if (!rec.checkInAt) return R({ record: { ...rec, employeeName: user.name, departmentId: user.departmentId }, error: 'No check-in recorded today.' });
      rec.checkOutAt = iso(now);
    }
    return R({ record: { ...rec, employeeName: user.name, departmentId: user.departmentId } });
  }

  /* ---------------------------------------------------------- daily reports */
  if (p === '/daily-reports/today' && method === 'GET') {
    const rep = dailyReports.find((r) => r.employeeId === user.id && r.reportDate === dateOnly(0)) || null;
    return R({ date: dateOnly(0), report: rep ? { ...rep, employeeName: user.name, departmentId: user.departmentId } : null });
  }
  if ((m = p.match(/^\/daily-reports\/missing$/)) && method === 'GET') {
    const date = q.get('date') || dateOnly(0);
    const filed = new Set(dailyReports.filter((r) => r.reportDate === date).map((r) => r.employeeId));
    const missing = employees
      .filter((e) => e.accountStatus === 'ACTIVE' && !filed.has(e.id))
      .map((e) => ({ id: e.id, name: e.name, title: e.title, departmentName: e.departmentName, avatarUrl: e.avatarUrl }));
    return R({ date, missing });
  }
  if (p === '/daily-reports' && method === 'GET') {
    return R({ reports: dailyReports.map((r) => ({ ...r, employeeName: empName(r.employeeId), departmentId: empByCode(r.employeeId)?.departmentId || r.departmentId })) });
  }
  if (p === '/daily-reports' && method === 'POST') {
    const date = body.reportDate || dateOnly(0);
    let rep = dailyReports.find((r) => r.employeeId === user.id && r.reportDate === date);
    if (rep) {
      rep.completed = body.completed; rep.blockers = body.blockers || null; rep.urgent = body.urgent || null;
      rep.hours = body.hours ?? rep.hours; rep.createdAt = iso(now);
    } else {
      rep = { id: `dr-${Date.now()}`, employeeId: user.id, departmentId: user.departmentId || '', reportDate: date, completed: body.completed, blockers: body.blockers || null, urgent: body.urgent || null, hours: body.hours ?? null, createdAt: iso(now) };
      dailyReports.unshift(rep);
    }
    return R({ report: { ...rep, employeeName: user.name, departmentId: user.departmentId } });
  }

  /* ---------------------------------------------------------- calendar */
  if (p === '/calendar' && method === 'GET') {
    const from = q.get('from');
    const to = q.get('to');
    const type = q.get('type');
    let list = events.map(eventWithNames);
    if (from) list = list.filter((e) => e.endsAt >= from);
    if (to) list = list.filter((e) => e.startsAt <= to);
    if (type) list = list.filter((e) => e.type === type);
    return R({ events: list });
  }
  if (p === '/calendar/events' && method === 'POST') {
    const ev = {
      id: `ev-${Date.now()}`, title: String(body.title || 'New event'), type: body.type || 'MEETING',
      startsAt: body.startsAt || iso(now), endsAt: body.endsAt || iso(now), allDay: !!body.allDay,
      location: body.location || null, ownerId: user.id, taskId: body.taskId || null,
      projectId: body.projectId || null, status: 'CONFIRMED', notes: body.notes || null,
      travelMinutes: Number(body.travelMinutes || 0), createdBy: user.id, attendees: [],
    };
    events.push(ev);
    return R({ event: eventWithNames(ev) });
  }
  if ((m = p.match(/^\/calendar\/events\/([^/]+)$/)) && method === 'DELETE') {
    const i = events.findIndex((e) => e.id === m![1]);
    if (i >= 0) events.splice(i, 1);
    return R({ ok: true });
  }

  /* ---------------------------------------------------------- agent */
  if (p === '/agent/config' && method === 'GET') return R(agentConfig);
  if (p === '/agent/runs' && method === 'GET') return R({ runs: agentRuns });
  if (p === '/agent/runs' && method === 'POST') {
    const run = {
      id: `ar-${Date.now()}`, startedBy: user.id, startedByName: user.name, mode: body.mode || 'manual',
      gateEnabled: true, status: 'PENDING_REVIEW',
      summary: 'Sweep queued: 2 reminders drafted, 1 timesheet inside tolerance, 1 finance item held for review.',
      startedAt: iso(now), finishedAt: iso(now),
      counts: { total: 4, executed: 1, pending: 2, held: 1 },
      actions: [
        { id: `aa-${Date.now()}-1`, seq: 1, kind: 'reminder', title: 'Chase overdue tasks', description: 'Remind owners of overdue open tasks', why: 'Overdue work needs attention', impact: ['In-app reminders'], sensitivity: 'low', status: 'EXECUTED', payload: {}, result: 'Reminders queued', createdAt: iso(now), executedAt: iso(now), draft: null },
        { id: `aa-${Date.now()}-2`, seq: 2, kind: 'email', title: 'Draft customer follow-up email', description: 'Follow up on the Leopard Rock Lodge enquiry', why: 'Enquiry awaiting a response', impact: ['External email'], sensitivity: 'medium', status: 'PENDING_REVIEW', payload: {}, result: null, createdAt: iso(now), executedAt: null, draft: { id: `ad-${Date.now()}`, status: 'PENDING_APPROVAL', provider: 'gmail', subject: 'Your Leopard Rock Lodge enquiry', body: 'Hello,\n\nThe family cottage is available for 24–27 December. The rate includes breakfast for two adults and three children. Shall we hold it for you?\n\nRegards,\nSuparmall Bookings', editedBody: null, to: [{ name: 'Guest', email: 'guest@example.com' }], from: 'operations@suparmall.co.ke', providerMessageId: null, decidedBy: null, decidedByName: null, threadId: null } },
        { id: `aa-${Date.now()}-3`, seq: 3, kind: 'timesheet', title: 'Auto-approve compliant timesheet', description: 'Rule R-2 auto-approval inside ±15%', why: 'Within tolerance, no exception flag', impact: ['Timesheet approval'], sensitivity: 'medium', status: 'PENDING_REVIEW', payload: {}, result: null, createdAt: iso(now), executedAt: null, draft: null },
        { id: `aa-${Date.now()}-4`, seq: 4, kind: 'finance', title: 'Hold payout release', description: 'Settlement release requires a named human decision', why: 'Finance sensitivity', impact: ['Finance hold'], sensitivity: 'high', status: 'HELD', payload: {}, result: 'Held for Finance/CEO decision', createdAt: iso(now), executedAt: null, draft: null },
      ],
    };
    agentRuns.unshift(run);
    return R({ run });
  }
  if ((m = p.match(/^\/agent\/runs\/([^/]+)$/)) && method === 'GET') {
    const run = agentRuns.find((r) => r.id === m![1]);
    if (!run) throw new Error('Agent run not found');
    return R({ run });
  }
  if ((m = p.match(/^\/agent\/actions\/([^/]+)\/decide$/)) && method === 'POST') {
    for (const run of agentRuns) {
      const action = run.actions.find((a: any) => a.id === m![1]);
      if (action) {
        const approve = String(body.decision || '').toLowerCase().includes('approve');
        action.status = approve ? 'EXECUTED' : 'REJECTED';
        action.executedAt = approve ? iso(now) : null;
        if (approve) action.result = 'Approved by ' + user.name;
        if (approve && action.draft) action.draft.status = 'APPROVED';
        run.counts = {
          total: run.actions.length,
          executed: run.actions.filter((a: any) => a.status === 'EXECUTED').length,
          pending: run.actions.filter((a: any) => a.status === 'PENDING_REVIEW').length,
          held: run.actions.filter((a: any) => a.status === 'HELD').length,
        };
        if (!run.counts.pending && !run.counts.held) run.status = 'COMPLETED';
        return R({ action, run });
      }
    }
    throw new Error('Action not found');
  }

  /* ---------------------------------------------------------- admin */
  if (p === '/admin/overview' && method === 'GET') {
    return R({
      integrations,
      connectedCount: integrations.filter((i) => i.status === 'CONNECTED').length,
      totalCount: integrations.length,
      rules: adminRules, policies: adminPolicies, settings: adminSettings,
      counts: {
        marketplaceEvents: marketplaceEvents.length,
        pendingEvents: marketplaceEvents.filter((e) => e.status !== 'PROCESSED').length,
        failedEvents: marketplaceEvents.filter((e) => e.status === 'FAILED').length,
        invitations: invitations.filter((i) => i.status === 'PENDING').length,
      },
    });
  }
  if (p === '/admin/marketplace-events' && method === 'GET') return R({ events: marketplaceEvents });
  if (p === '/admin/finance-requests' && method === 'GET') return R({ financeRequests });
  if ((m = p.match(/^\/admin\/finance-requests\/([^/]+)\/decide$/)) && method === 'POST') {
    const f = financeRequests.find((x) => x.id === m![1]);
    if (f) {
      f.status = String(body.decision || '').toUpperCase() === 'REJECT' ? 'REJECTED' : 'APPROVED';
      f.decidedBy = user.id; f.decidedAt = iso(now);
    }
    return R({ financeRequest: f });
  }
  if ((m = p.match(/^\/admin\/integrations\/([^/]+)\/(connect|disconnect)$/)) && method === 'POST') {
    const ig = integrations.find((i) => i.provider === m![1]);
    if (ig) {
      ig.status = m![2] === 'connect' ? 'CONNECTED' : 'DISCONNECTED';
      ig.accountLabel = m![2] === 'connect' ? 'operations@suparmall.co.ke' : null;
      ig.connectedAt = m![2] === 'connect' ? iso(now) : null;
      ig.updatedAt = iso(now);
    }
    return R({ integration: ig, simulated: true });
  }

  /* ---------------------------------------------------------- employees & invitations */
  if (p === '/employees' && method === 'GET') {
    const needle = (q.get('q') || '').trim().toLowerCase();
    const status = q.get('status');
    const deptId = q.get('departmentId');
    let list = [...employees];
    if (needle) list = list.filter((e) => `${e.name} ${e.email} ${e.title} ${e.empNo}`.toLowerCase().includes(needle));
    if (status) list = list.filter((e) => e.accountStatus === status);
    if (deptId) list = list.filter((e) => e.departmentId === deptId);
    return R({ employees: list, scope: scopeFor(user) });
  }
  if (p === '/employees' && method === 'POST') {
    const idx = employees.length + 1;
    const emp: DemoEmployee = {
      id: `enew${idx}`, empNo: `SMA-EMP-01${50 + idx}`, name: String(body.name || 'New employee'),
      preferredName: body.preferredName || String(body.name || '').split(' ')[0],
      email: String(body.email || `new${idx}@suparmall.co.ke`), phone: body.phone || '',
      title: body.title || 'Employee', role: body.role || 'employee',
      roleLabel: roleLabel(body.role || 'employee'),
      departmentId: body.departmentId, departmentName: deptName(body.departmentId) || '',
      managerId: body.managerId || null, employmentType: body.employmentType || 'Permanent',
      startDate: body.startDate || dateOnly(0), workLocation: body.workLocation || 'Nairobi HQ — Upper Hill',
      timezone: 'Africa/Nairobi', workDays: body.workDays || [1, 2, 3, 4, 5],
      workStart: body.workStart || '08:30', workEnd: body.workEnd || '17:30',
      fieldwork: !!body.fieldwork, skills: body.skills || [], marketplaceTags: body.marketplaceTags || [],
      accountStatus: 'INVITED', onboardingStatus: 'NOT_STARTED', mfaEnabled: !!body.mfaEnabled,
      calendarProvider: 'none', avatarUrl: AVATARS[idx % AVATARS.length], suspendedReason: null,
      lastLoginAt: iso(now), createdAt: iso(now), updatedAt: iso(now),
    };
    employees.push(emp);
    const inv = { id: `inv-${Date.now()}`, employeeId: emp.id, email: emp.email, status: 'PENDING', expiresAt: day(7), createdAt: iso(now), acceptedAt: null };
    invitations.unshift(inv);
    return R({ employee: emp, invitation: { id: inv.id, expiresAt: inv.expiresAt, token: 'demo-invite-token', url: `${location.origin}/activate/demo-invite-token` } });
  }
  if ((m = p.match(/^\/employees\/([^/]+)$/))) {
    const id = m[1];
    if (method === 'GET') {
      const d = employeeDetail(id, user);
      if (!d) throw new Error('Employee not found');
      return R(d);
    }
    if (method === 'PATCH') {
      const emp = empByCode(id);
      if (emp) {
        if (body.name !== undefined) emp.name = body.name;
        if (body.preferredName !== undefined) emp.preferredName = body.preferredName;
        if (body.phone !== undefined) emp.phone = body.phone;
        if (body.title !== undefined) emp.title = body.title;
        if (body.role !== undefined) { emp.role = body.role; emp.roleLabel = roleLabel(body.role); }
        if (body.departmentId !== undefined) { emp.departmentId = body.departmentId; emp.departmentName = deptName(body.departmentId) || ''; }
        if (body.managerId !== undefined) emp.managerId = body.managerId || null;
        if (body.employmentType !== undefined) emp.employmentType = body.employmentType;
        if (body.workLocation !== undefined) emp.workLocation = body.workLocation;
        if (body.workStart !== undefined) emp.workStart = body.workStart;
        if (body.workEnd !== undefined) emp.workEnd = body.workEnd;
        if (body.workDays !== undefined) emp.workDays = body.workDays;
        if (body.fieldwork !== undefined) emp.fieldwork = !!body.fieldwork;
        if (body.mfaEnabled !== undefined) emp.mfaEnabled = !!body.mfaEnabled;
        if (body.onboardingStatus !== undefined) emp.onboardingStatus = body.onboardingStatus;
        if (body.skills !== undefined) emp.skills = body.skills;
        if (body.marketplaceTags !== undefined) emp.marketplaceTags = body.marketplaceTags;
        emp.updatedAt = iso(now);
      }
      return R({ employee: emp });
    }
  }
  if ((m = p.match(/^\/employees\/([^/]+)\/(suspend|reactivate)$/)) && method === 'POST') {
    const emp = empByCode(m[1]);
    if (emp) {
      if (m[2] === 'suspend') { emp.accountStatus = 'SUSPENDED'; emp.suspendedReason = body.reason || 'Suspended from the console.'; }
      else { emp.accountStatus = 'ACTIVE'; emp.suspendedReason = null; }
      emp.updatedAt = iso(now);
    }
    return R({ employee: emp });
  }
  if (p === '/invitations' && method === 'GET') {
    return R({ invitations: invitations.map((i) => ({ ...i, employee_name: empName(i.employeeId) })) });
  }
  if ((m = p.match(/^\/invitations\/([^/]+)\/(resend|revoke)$/)) && method === 'POST') {
    const im = m;
    const inv = invitations.find((i) => i.id === im[1]);
    if (inv && im[2] === 'resend') {
      inv.status = 'PENDING'; inv.expiresAt = day(7); inv.createdAt = iso(now);
      return R({ invitation: { id: inv.id, expiresAt: inv.expiresAt, token: 'demo-invite-token', url: `${location.origin}/activate/demo-invite-token` } });
    }
    if (inv && im[2] === 'revoke') inv.status = 'REVOKED';
    return R({ ok: true });
  }

  /* ---------------------------------------------------------- departments */
  if (p === '/departments' && method === 'GET') return R({ departments: departmentList(user) });
  if (p === '/departments' && method === 'POST') {
    const id = String(body.name || 'department').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    DEPT_ROWS.push([id, String(body.name || 'New department'), body.description || '', null]);
    return R({ department: { id, name: body.name, slug: id, description: body.description || '', head: null, ...deptStats(id), isMine: false } });
  }
  if ((m = p.match(/^\/departments\/([^/]+)$/))) {
    const id = m[1];
    if (method === 'GET') {
      const d = departmentDetail(id, user);
      if (!d) throw new Error('Department not found');
      return R(d);
    }
    if (method === 'PATCH') {
      const row = DEPT_ROWS.find((r) => r[0] === id);
      if (row) {
        if (body.name) row[1] = body.name;
        if (body.description !== undefined) row[2] = body.description;
        if (body.headEmployeeId !== undefined) row[3] = body.headEmployeeId || null;
      }
      return R({ ok: true });
    }
  }

  /* ---------------------------------------------------------- projects */
  if (p === '/projects' && method === 'GET') return R({ projects });
  if (p === '/projects' && method === 'POST') {
    const idx = projects.length + 1;
    const pnew = {
      id: `pnew${idx}`, code: body.code || `PRJ-1${idx}`, name: String(body.name || 'New project'),
      description: body.description || '', departmentId: body.departmentId,
      departmentName: deptName(body.departmentId) || '', ownerId: body.ownerId || null,
      ownerName: empName(body.ownerId), division: body.division || null,
      status: body.status || 'PLANNED', startDate: body.startDate || dateOnly(0),
      endDate: body.endDate || null, budgetKes: body.budgetKes ? Number(body.budgetKes) : null,
      stats: { total: 0, done: 0, open: 0, overdue: 0, submitted: 0 }, progress: 0,
      createdAt: iso(now), updatedAt: iso(now),
    };
    projects.push(pnew);
    return R({ project: pnew });
  }
  if ((m = p.match(/^\/projects\/([^/]+)$/))) {
    const id = m[1];
    if (method === 'GET') {
      const d = projectDetail(id);
      if (!d) throw new Error('Project not found');
      return R(d);
    }
    if (method === 'PATCH') {
      const pr = projById(id);
      if (pr) {
        if (body.name !== undefined) pr.name = body.name;
        if (body.description !== undefined) pr.description = body.description;
        if (body.departmentId !== undefined) { pr.departmentId = body.departmentId; pr.departmentName = deptName(body.departmentId) || ''; }
        if (body.ownerId !== undefined) { pr.ownerId = body.ownerId; pr.ownerName = empName(body.ownerId); }
        if (body.division !== undefined) pr.division = body.division;
        if (body.status !== undefined) pr.status = body.status;
        if (body.startDate !== undefined) pr.startDate = body.startDate;
        if (body.endDate !== undefined) pr.endDate = body.endDate;
        if (body.budgetKes !== undefined) pr.budgetKes = body.budgetKes ? Number(body.budgetKes) : null;
        pr.updatedAt = iso(now);
      }
      return R({ project: pr });
    }
  }

  /* ---------------------------------------------------------- leave */
  if (p === '/leave' && method === 'GET') {
    return R({ leave, balance: leaveBalanceFor(user), entitlementDays: 21 });
  }
  if (p === '/leave' && method === 'POST') {
    const l = {
      id: `l-${Date.now()}`, employeeId: user.id, departmentId: user.departmentId || '',
      type: body.type || 'ANNUAL', startDate: body.startDate, endDate: body.endDate,
      days: Number(body.days || 1), reason: body.reason || null,
      coverEmployeeId: body.coverEmployeeId || null, coverName: empName(body.coverEmployeeId),
      status: 'PENDING', decidedBy: null, decidedByName: null, decidedAt: null, decisionNote: null,
      requiresCeo: body.type === 'SICK', createdAt: iso(now), updatedAt: iso(now),
    };
    leave.unshift(l);
    return R({ leave: l, balance: leaveBalanceFor(user) });
  }
  if ((m = p.match(/^\/leave\/([^/]+)\/(review|cancel)$/)) && method === 'POST') {
    const lm = m;
    const l = leave.find((x) => x.id === lm[1]);
    if (l) {
      if (lm[2] === 'cancel') l.status = 'CANCELLED';
      else {
        l.status = String(body.decision || '').toUpperCase() === 'REJECT' ? 'REJECTED' : 'APPROVED';
        l.decidedBy = user.id; l.decidedByName = user.name; l.decidedAt = iso(now);
        l.decisionNote = body.note || null;
      }
      l.updatedAt = iso(now);
    }
    return R({ leave: l, balance: leaveBalanceFor(user) });
  }

  /* ---------------------------------------------------------- timesheets */
  if (p === '/timesheets' && method === 'GET') {
    const week = q.get('week');
    const status = q.get('status');
    let list = [...timesheets];
    if (week) list = list.filter((t) => t.weekStart === week);
    if (status) list = list.filter((t) => t.status === status);
    return R({ timesheets: list.map((t) => ({ ...t, employeeName: empName(t.employeeId), departmentId: empByCode(t.employeeId)?.departmentId || t.departmentId })) });
  }
  if (p === '/timesheets' && method === 'POST') {
    const entries: TsEntry[] = (body.entries || []).map((e: any) => tsEntry(e.workDate || dateOnly(0), e.taskId || null, Number(e.hours || 0), e.description || ''));
    const t = mkTimesheet({
      id: `ts-${Date.now()}`, code: user.id, weekStart: body.weekStart || weekStartStr,
      weekEnd: dateOnly(MON + 6), status: 'DRAFT', scheduled: 40, entries,
    });
    timesheets.unshift(t);
    return R({ timesheet: { ...t, employeeName: user.name, departmentId: user.departmentId } });
  }
  if ((m = p.match(/^\/timesheets\/([^/]+)\/(submit|review)$/)) && method === 'POST') {
    const tm = m;
    const t = timesheets.find((x) => x.id === tm[1]);
    if (t) {
      if (tm[2] === 'submit') { t.status = 'SUBMITTED'; t.submittedAt = iso(now); }
      else {
        t.status = String(body.decision || '').toUpperCase() === 'REJECT' ? 'REJECTED' : 'APPROVED';
        t.approvedBy = user.id; t.approvedAt = iso(now); t.decisionNote = body.note || null;
      }
      t.updatedAt = iso(now);
    }
    return R({ timesheet: t ? { ...t, employeeName: empName(t.employeeId) } : t });
  }

  /* ---------------------------------------------------------- field visits */
  if (p === '/field-visits' && method === 'GET') {
    const status = q.get('status');
    let list = fieldVisits.map(visitWithNames);
    if (status) list = list.filter((v) => v.status === status);
    return R({ visits: list });
  }
  if (p === '/field-visits' && method === 'POST') {
    const v = {
      id: `fv-${Date.now()}`, ref: `FV-30${10 + fieldVisits.length}`, taskId: body.taskId || null,
      employeeId: body.employeeId || user.id, departmentId: user.departmentId || '',
      title: String(body.title || 'Field visit'), location: body.location || null,
      visitType: body.visitType || 'INSPECTION', scheduledStart: body.scheduledStart || iso(now),
      scheduledEnd: body.scheduledEnd || iso(now), status: 'PLANNED', checkInAt: null, checkOutAt: null,
      notes: body.notes || null, createdAt: iso(now), updatedAt: iso(now),
    };
    fieldVisits.push(v);
    return R({ visit: visitWithNames(v) });
  }
  if ((m = p.match(/^\/field-visits\/([^/]+)\/evidence$/)) && method === 'POST') {
    const f = {
      id: `evd-${Date.now()}`, visitId: m[1], taskId: body.taskId || null, uploadedBy: user.id,
      filename: String(body.filename || 'evidence-file.jpg'), mime: String(body.mime || 'image/jpeg'),
      sizeBytes: Number(body.sizeBytes || 1024), sha256: 'demo-sha256', category: body.category || 'photo',
      createdAt: iso(now),
    };
    evidenceFiles.push(f);
    const vm = m;
    const v = fieldVisits.find((x) => x.id === vm[1]);
    return R({ evidence: f, visit: v ? visitWithNames(v) : null });
  }
  if ((m = p.match(/^\/field-visits\/([^/]+)\/(check-in|check-out)$/)) && method === 'POST') {
    const cm = m;
    const v = fieldVisits.find((x) => x.id === cm[1]);
    if (v) {
      if (cm[2] === 'check-in') { v.checkInAt = iso(now); v.status = 'IN_PROGRESS'; }
      else { v.checkOutAt = iso(now); v.status = 'COMPLETED'; }
      v.updatedAt = iso(now);
    }
    return R({ visit: v ? visitWithNames(v) : v });
  }
  if ((m = p.match(/^\/field-visits\/([^/]+)$/))) {
    const id = m[1];
    if (method === 'GET') {
      const v = fieldVisits.find((x) => x.id === id);
      if (!v) throw new Error('Field visit not found');
      return R({
        visit: visitWithNames(v),
        evidence: evidenceFiles.filter((f) => f.visitId === id).map((f) => ({ ...f, uploadedByName: empName(f.uploadedBy) })),
      });
    }
    if (method === 'PATCH') {
      const v = fieldVisits.find((x) => x.id === id);
      if (v && body.status) { v.status = body.status; v.updatedAt = iso(now); }
      return R({ visit: v ? visitWithNames(v) : v });
    }
  }

  /* ---------------------------------------------------------- comms */
  if (p === '/comms/threads' && method === 'GET') {
    const channel = q.get('channel');
    let list = threads.map(threadToList);
    if (channel) list = list.filter((t) => t.channel === channel);
    return R({ threads: list });
  }
  if (p === '/comms/threads' && method === 'POST') {
    const t: DemoThread = {
      id: `th-${Date.now()}`, subject: String(body.subject || 'New thread'),
      channel: body.channel || 'INTERNAL', departmentId: body.departmentId || user.departmentId || 'executive-office',
      status: 'OPEN', createdBy: user.id, createdAt: iso(now), updatedAt: iso(now), messages: [],
    };
    threads.unshift(t);
    return R({ thread: threadToList(t) });
  }
  if ((m = p.match(/^\/comms\/threads\/([^/]+)\/messages$/)) && method === 'POST') {
    const thm = m;
    const t = threads.find((x) => x.id === thm[1]);
    if (!t) throw new Error('Thread not found');
    const msg = mkMsg(t.id, { dir: 'OUTBOUND', from: user.email, to: body.toAddress || 'recipient@example.com', body: String(body.body || ''), at: iso(now), provider: 'gmail', pid: `mock-${Date.now()}`, by: user.id });
    t.messages.push(msg);
    t.updatedAt = iso(now);
    return R({ message: msg });
  }
  if ((m = p.match(/^\/comms\/threads\/([^/]+)$/)) && method === 'GET') {
    const tdm = m;
    const t = threads.find((x) => x.id === tdm[1]);
    if (!t) throw new Error('Thread not found');
    return R({ thread: threadToList(t), messages: t.messages });
  }
  if (p === '/comms/drafts' && method === 'GET') {
    return R({
      held: emailDrafts.filter((d) => d.status === 'HELD' || d.status === 'PENDING_APPROVAL'),
      sent: emailDrafts.filter((d) => d.status === 'SENT' || d.status === 'APPROVED'),
    });
  }

  /* ---------------------------------------------------------- audit */
  if (p === '/audit' && method === 'GET') {
    const needle = (q.get('q') || '').trim().toLowerCase();
    const entityType = q.get('entityType');
    const limit = Number(q.get('limit') || 200);
    let list = [...auditEntries];
    if (needle) list = list.filter((a) => `${a.summary} ${a.actorName} ${a.action}`.toLowerCase().includes(needle));
    if (entityType) list = list.filter((a) => a.entityType === entityType);
    return R({ entries: list.slice(0, limit) });
  }

  /* ---------------------------------------------------------- account */
  if (p === '/account' && method === 'PATCH') {
    const emp = employees.find((e) => e.email.toLowerCase() === user.email.toLowerCase());
    if (emp) {
      if (body.phone !== undefined) emp.phone = body.phone;
      if (body.workLocation !== undefined) emp.workLocation = body.workLocation;
      if (body.calendarProvider !== undefined) emp.calendarProvider = body.calendarProvider;
      emp.updatedAt = iso(now);
    }
    return R({ user: userFor(emp || employees[0]) });
  }

  /* ---------------------------------------------------------- fallback */
  return R({ ok: true });
}

