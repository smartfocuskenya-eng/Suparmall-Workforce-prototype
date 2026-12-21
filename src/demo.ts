// Demo/mock data for the standalone Vercel prototype (no backend required).
// Shapes mirror the real Suparmall Workforce OS API.
import type { User } from './types';

const now = new Date();
const iso = (d: Date) => d.toISOString();
const day = (offset: number, h = 9, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + offset); d.setHours(h, m, 0, 0); return iso(d); };
const dateOnly = (offset: number) => { const d = new Date(now); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };

const perms = [
  'dashboard:view','employees:view','employees:manage','invitations:manage','departments:view','departments:manage',
  'projects:view','projects:manage','tasks:view','tasks:manage','tasks:review','calendar:view','calendar:manage',
  'attendance:view','attendance:manage','timesheets:view','timesheets:submit','timesheets:approve','leave:view','leave:request','leave:approve',
  'reports:view','reports:daily','fieldops:view','fieldops:manage','evidence:upload','evidence:view','comms:view','comms:send',
  'notifications:view','approvals:view','approvals:decide','agent:view','agent:run','agent:approve','admin:view','admin:manage','audit:view','finance:view'
];
const nav = ['dashboard','employees','departments','projects','tasks','calendar','attendance','timesheets','leave','daily-reports','field-ops','comms','notifications','approvals','reports','agent','admin','audit','account'];

function makeUser(id:string, empNo:string, name:string, preferredName:string, email:string, phone:string, title:string, role:string, roleLabel:string, departmentId:string, departmentName:string, avatarUrl:string): User {
  return { id, empNo, name, preferredName, email, phone, title, role, roleLabel, departmentId, departmentName, managerId: id==='e1'?null:'e1', employmentType:'Permanent', startDate:'2022-01-10', workLocation:'Nairobi HQ - Upper Hill', timezone:'Africa/Nairobi', workDays:[1,2,3,4,5], workStart:'08:30', workEnd:'17:30', fieldwork:false, skills:['Operations'], marketplaceTags:['re','ac'], accountStatus:'ACTIVE', onboardingStatus:'COMPLETED', mfaEnabled:false, calendarProvider:'google', avatarUrl, suspendedReason:null, lastLoginAt:iso(now), createdAt:'2022-01-10T08:00:00Z', updatedAt:iso(now), permissions:perms, nav };
}

const demoUser = makeUser('e1','SMA-EMP-0131','Stephen Kihara','Stephen','stephen.kihara@suparmall.co.ke','+254 711 204 880','Founder & Chief Executive Officer','ceo','CEO','d1','Executive Office','https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&q=80');
const hrUser = makeUser('e2','SMA-EMP-0132','Wanjiru Kamau','Wanjiru','wanjiru.kamau@suparmall.co.ke','+254 722 615 340','HR Administrator','hr','HR Admin','d2','Human Resources','https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&q=80');

const employees = [
  { id:'e1', empNo:'SMA-EMP-0131', name:'Stephen Kihara', preferredName:'Stephen', email:'stephen.kihara@suparmall.co.ke', phone:'+254 711 204 880', title:'Founder & Chief Executive Officer', role:'ceo', roleLabel:'CEO', departmentId:'d1', departmentName:'Executive Office', managerId:null, employmentType:'Permanent', startDate:'2021-03-02', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'COMPLETED', mfaEnabled:true, avatarUrl:'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:00', workEnd:'18:00', fieldwork:false, skills:['Strategy','Partnerships'] },
  { id:'e2', empNo:'SMA-EMP-0132', name:'Wanjiru Kamau', preferredName:'Wanjiru', email:'wanjiru.kamau@suparmall.co.ke', phone:'+254 722 615 340', title:'HR Administrator', role:'hr', roleLabel:'HR Admin', departmentId:'d2', departmentName:'Human Resources', managerId:'e1', employmentType:'Permanent', startDate:'2021-06-14', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'COMPLETED', mfaEnabled:true, avatarUrl:'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:30', workEnd:'17:30', fieldwork:false, skills:['Recruitment','Onboarding'] },
  { id:'e3', empNo:'SMA-EMP-0137', name:'Brian Otieno', preferredName:'Brian', email:'brian.otieno@suparmall.co.ke', phone:'+254 733 447 109', title:'Supervisor - Property Operations', role:'supervisor', roleLabel:'Supervisor', departmentId:'d3', departmentName:'Property & Facilities', managerId:'e1', employmentType:'Permanent', startDate:'2022-01-10', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'COMPLETED', mfaEnabled:false, avatarUrl:'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:30', workEnd:'17:30', fieldwork:true, skills:['Scheduling','Audits'] },
  { id:'e4', empNo:'SMA-EMP-0141', name:'Amina Hassan', preferredName:'Amina', email:'amina.hassan@suparmall.co.ke', phone:'+254 712 480 221', title:'Operations Officer', role:'employee', roleLabel:'Employee', departmentId:'d4', departmentName:'Marketplace Operations', managerId:'e3', employmentType:'Permanent', startDate:'2023-02-01', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'READY_FOR_WORK', mfaEnabled:false, avatarUrl:'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:30', workEnd:'17:30', fieldwork:true, skills:['Inspection','Customer meetings'] },
  { id:'e5', empNo:'SMA-EMP-0139', name:'Joseph Mwangi', preferredName:'Joseph', email:'joseph.mwangi@suparmall.co.ke', phone:'+254 701 336 772', title:'Field Officer', role:'field', roleLabel:'Field Officer', departmentId:'d3', departmentName:'Property & Facilities', managerId:'e3', employmentType:'Permanent', startDate:'2022-08-15', workLocation:'Nairobi - field based', accountStatus:'SUSPENDED', onboardingStatus:'PENDING_TRAINING', mfaEnabled:false, avatarUrl:'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:00', workEnd:'17:00', fieldwork:true, skills:['Site inspection'] },
  { id:'e6', empNo:'SMA-EMP-0140', name:'Faith Njeri', preferredName:'Faith', email:'faith.njeri@suparmall.co.ke', phone:'+254 720 884 156', title:'Customer Support Officer', role:'support', roleLabel:'Support', departmentId:'d5', departmentName:'Customer Experience & Support', managerId:'e13', employmentType:'Permanent', startDate:'2025-12-07', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'PENDING_TRAINING', mfaEnabled:false, avatarUrl:'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80', workDays:[1,2,3,4,5,6], workStart:'09:00', workEnd:'18:00', fieldwork:false, skills:['Case handling'] },
  { id:'e7', empNo:'SMA-EMP-0134', name:'Daniel Kiptoo', preferredName:'Daniel', email:'daniel.kiptoo@suparmall.co.ke', phone:'+254 718 905 663', title:'Finance Officer', role:'finance', roleLabel:'Finance', departmentId:'d6', departmentName:'Finance', managerId:'e1', employmentType:'Permanent', startDate:'2022-04-04', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'COMPLETED', mfaEnabled:true, avatarUrl:'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:30', workEnd:'17:30', fieldwork:false, skills:['Reconciliation'] },
  { id:'e8', empNo:'SMA-EMP-0136', name:'Grace Achieng', preferredName:'Grace', email:'grace.achieng@suparmall.co.ke', phone:'+254 726 510 448', title:'Marketing Officer', role:'marketing', roleLabel:'Marketing', departmentId:'d7', departmentName:'Marketing', managerId:'e1', employmentType:'Permanent', startDate:'2023-05-22', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'COMPLETED', mfaEnabled:false, avatarUrl:'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=80', workDays:[1,2,3,4,5], workStart:'09:00', workEnd:'18:00', fieldwork:false, skills:['Campaigns','Content'] },
  { id:'e9', empNo:'SMA-EMP-0133', name:'Samuel Njoroge', preferredName:'Samuel', email:'samuel.njoroge@suparmall.co.ke', phone:'+254 705 229 931', title:'Head of Travel Operations', role:'dept_head', roleLabel:'Department Head', departmentId:'d8', departmentName:'Travel Operations', managerId:'e1', employmentType:'Permanent', startDate:'2021-11-08', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'COMPLETED', mfaEnabled:false, avatarUrl:'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:00', workEnd:'17:00', fieldwork:false, skills:['Travel ops'] },
  { id:'e10', empNo:'SMA-EMP-0142', name:'Lucy Wambui', preferredName:'Lucy', email:'lucy.wambui@suparmall.co.ke', phone:'+254 797 118 264', title:'Technology Administrator', role:'tech', roleLabel:'Tech Admin', departmentId:'d9', departmentName:'Technology', managerId:'e1', employmentType:'Permanent', startDate:'2026-12-21', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'INVITED', onboardingStatus:'NOT_STARTED', mfaEnabled:true, avatarUrl:'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:30', workEnd:'17:30', fieldwork:false, skills:['System admin'] },
  { id:'e11', empNo:'SMA-EMP-0138', name:'Peter Kimani', preferredName:'Peter', email:'peter.kimani@suparmall.co.ke', phone:'+254 716 772 043', title:'Reviewer - Listings & Evidence', role:'reviewer', roleLabel:'Reviewer', departmentId:'d4', departmentName:'Marketplace Operations', managerId:'e3', employmentType:'Permanent', startDate:'2022-10-03', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'COMPLETED', mfaEnabled:false, avatarUrl:'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:30', workEnd:'17:30', fieldwork:false, skills:['Evidence review'] },
  { id:'e12', empNo:'SMA-EMP-0135', name:'Mary Wanjiku', preferredName:'Mary', email:'mary.wanjiku@suparmall.co.ke', phone:'+254 728 340 517', title:'Vendor Manager', role:'vendor', roleLabel:'Vendor Manager', departmentId:'d4', departmentName:'Marketplace Operations', managerId:'e1', employmentType:'Permanent', startDate:'2023-09-11', workLocation:'Nairobi HQ - Upper Hill', accountStatus:'ACTIVE', onboardingStatus:'COMPLETED', mfaEnabled:false, avatarUrl:'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=200&q=80', workDays:[1,2,3,4,5], workStart:'08:30', workEnd:'17:30', fieldwork:false, skills:['Vendor onboarding'] },
];

const departments = [
  { id:'d1', name:'Executive Office', slug:'executive-office', description:'Leadership and company direction', head:{id:'e1',name:'Stephen Kihara',title:'CEO'}, memberCount:1, openTasks:1, overdue:0, submitted:0, activeProjects:1, pendingLeave:0, isMine:true },
  { id:'d2', name:'Human Resources', slug:'human-resources', description:'People, onboarding and policy', head:{id:'e2',name:'Wanjiru Kamau',title:'HR Administrator'}, memberCount:2, openTasks:2, overdue:0, submitted:0, activeProjects:1, pendingLeave:1, isMine:true },
  { id:'d3', name:'Property & Facilities', slug:'property-facilities', description:'Field operations and property management', head:{id:'e3',name:'Brian Otieno',title:'Supervisor - Property Operations'}, memberCount:4, openTasks:6, overdue:1, submitted:1, activeProjects:2, pendingLeave:0, isMine:false },
  { id:'d4', name:'Marketplace Operations', slug:'marketplace-operations', description:'Listings, vendors and marketplace quality', head:{id:'e12',name:'Mary Wanjiku',title:'Vendor Manager'}, memberCount:5, openTasks:8, overdue:2, submitted:2, activeProjects:3, pendingLeave:1, isMine:false },
  { id:'d5', name:'Customer Experience & Support', slug:'customer-experience', description:'Customer support and escalations', head:null, memberCount:3, openTasks:4, overdue:0, submitted:1, activeProjects:1, pendingLeave:0, isMine:false },
  { id:'d6', name:'Finance', slug:'finance', description:'Reconciliation, payouts and controls', head:{id:'e7',name:'Daniel Kiptoo',title:'Finance Officer'}, memberCount:2, openTasks:2, overdue:1, submitted:0, activeProjects:1, pendingLeave:0, isMine:false },
  { id:'d7', name:'Marketing', slug:'marketing', description:'Campaigns and growth', head:{id:'e8',name:'Grace Achieng',title:'Marketing Officer'}, memberCount:2, openTasks:3, overdue:0, submitted:0, activeProjects:1, pendingLeave:0, isMine:false },
  { id:'d8', name:'Travel Operations', slug:'travel-operations', description:'Tours, travel and bookings', head:{id:'e9',name:'Samuel Njoroge',title:'Head of Travel Operations'}, memberCount:2, openTasks:2, overdue:0, submitted:1, activeProjects:1, pendingLeave:0, isMine:false },
];

const projects = [
  { id:'p1', code:'SMA-PRJ-001', name:'Kilimani Property Listings Q1', description:'Inspect and onboard new Kilimani properties.', departmentId:'d3', departmentName:'Property & Facilities', ownerId:'e3', ownerName:'Brian Otieno', division:'Real Estate', status:'ACTIVE', startDate:dateOnly(-20), endDate:dateOnly(20), budgetKes:850000, stats:{total:8,done:3,open:4,overdue:1,submitted:1}, progress:42, createdAt:day(-20), updatedAt:day(0) },
  { id:'p2', code:'SMA-PRJ-002', name:'Marketplace Vendor Compliance', description:'Bring vendor documentation up to standard.', departmentId:'d4', departmentName:'Marketplace Operations', ownerId:'e12', ownerName:'Mary Wanjiku', division:'Marketplace', status:'ACTIVE', startDate:dateOnly(-15), endDate:dateOnly(30), budgetKes:420000, stats:{total:6,done:2,open:3,overdue:1,submitted:0}, progress:35, createdAt:day(-15), updatedAt:day(0) },
  { id:'p3', code:'SMA-PRJ-003', name:'Mara Travel Packages Launch', description:'Prepare and launch Mara travel itineraries.', departmentId:'d8', departmentName:'Travel Operations', ownerId:'e9', ownerName:'Samuel Njoroge', division:'Travel', status:'ACTIVE', startDate:dateOnly(-10), endDate:dateOnly(14), budgetKes:1200000, stats:{total:5,done:2,open:2,overdue:0,submitted:1}, progress:58, createdAt:day(-10), updatedAt:day(0) },
];

const tasks = [
  { id:'t1', ref:'SMA-TSK-1001', title:'Inspect Karema House - Kilimani', description:'Full structural and safety inspection before listing. Capture 12-photo evidence set.', projectId:'p1', projectName:'Kilimani Property Listings Q1', projectCode:'SMA-PRJ-001', departmentId:'d3', departmentName:'Property & Facilities', ownerId:'e4', ownerName:'Amina Hassan', ownerAvatar:'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80', supervisorId:'e3', supervisorName:'Brian Otieno', reviewerId:'e11', createdBy:'e3', division:'Real Estate', priority:'HIGH', status:'OPEN', progress:0, dueAt:day(0,15,30), estimatedHours:4, blockedReason:null, overdue:false, createdAt:day(-2), updatedAt:day(0), completedAt:null },
  { id:'t2', ref:'SMA-TSK-1002', title:'Send viewing follow-up pack - Mwangi family', description:'Shortlist pack for Riverside Gardens and Karen options.', projectId:'p1', projectName:'Kilimani Property Listings Q1', projectCode:'SMA-PRJ-001', departmentId:'d4', departmentName:'Marketplace Operations', ownerId:'e4', ownerName:'Amina Hassan', ownerAvatar:'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80', supervisorId:'e3', supervisorName:'Brian Otieno', reviewerId:'e11', createdBy:'e3', division:'Real Estate', priority:'MEDIUM', status:'IN_PROGRESS', progress:40, dueAt:day(1,17,0), estimatedHours:3, blockedReason:null, overdue:false, createdAt:day(-3), updatedAt:day(0), completedAt:null },
  { id:'t3', ref:'SMA-TSK-1003', title:'Update vendor compliance pack - Sunset Lodges', description:'Missing fire-safety certificate renewal.', projectId:'p2', projectName:'Marketplace Vendor Compliance', projectCode:'SMA-PRJ-002', departmentId:'d4', departmentName:'Marketplace Operations', ownerId:'e4', ownerName:'Amina Hassan', ownerAvatar:'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80', supervisorId:'e3', supervisorName:'Brian Otieno', reviewerId:'e11', createdBy:'e3', division:'Marketplace', priority:'HIGH', status:'OVERDUE', progress:80, dueAt:day(-1,12,0), estimatedHours:2, blockedReason:null, overdue:true, createdAt:day(-5), updatedAt:day(-1), completedAt:null },
  { id:'t4', ref:'SMA-TSK-1004', title:'Prepare Mara travel itinerary - Booking BK-2291', description:'5-day Masai Mara itinerary incl. transfers.', projectId:'p3', projectName:'Mara Travel Packages Launch', projectCode:'SMA-PRJ-003', departmentId:'d8', departmentName:'Travel Operations', ownerId:'e4', ownerName:'Amina Hassan', ownerAvatar:'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80', supervisorId:'e9', supervisorName:'Samuel Njoroge', reviewerId:'e11', createdBy:'e9', division:'Travel', priority:'MEDIUM', status:'SUBMITTED', progress:100, dueAt:day(0,14,0), estimatedHours:5, blockedReason:null, overdue:false, createdAt:day(-4), updatedAt:day(0), completedAt:null },
  { id:'t5', ref:'SMA-TSK-1005', title:'November payout reconciliation - KES 2.4M batch', description:'Bank statement vs marketplace ledger.', projectId:'p2', projectName:'Marketplace Vendor Compliance', projectCode:'SMA-PRJ-002', departmentId:'d6', departmentName:'Finance', ownerId:'e7', ownerName:'Daniel Kiptoo', ownerAvatar:'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80', supervisorId:'e1', supervisorName:'Stephen Kihara', reviewerId:'e1', createdBy:'e1', division:'Finance', priority:'HIGH', status:'OVERDUE', progress:90, dueAt:day(-2,17,0), estimatedHours:6, blockedReason:null, overdue:true, createdAt:day(-6), updatedAt:day(-2), completedAt:null },
  { id:'t6', ref:'SMA-TSK-1006', title:'Review flagged listing CL-8841', description:'Duplicate imagery reported.', projectId:'p2', projectName:'Marketplace Vendor Compliance', projectCode:'SMA-PRJ-002', departmentId:'d5', departmentName:'Customer Experience & Support', ownerId:'e6', ownerName:'Faith Njeri', ownerAvatar:'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80', supervisorId:'e1', supervisorName:'Stephen Kihara', reviewerId:'e11', createdBy:'e1', division:'Marketplace', priority:'HIGH', status:'SUBMITTED', progress:100, dueAt:day(0,16,0), estimatedHours:2, blockedReason:null, overdue:false, createdAt:day(-1), updatedAt:day(0), completedAt:null },
  { id:'t7', ref:'SMA-TSK-1007', title:'Site access permit - Westlands audit', description:'Access permit required before the Westlands accommodation audit.', projectId:'p1', projectName:'Kilimani Property Listings Q1', projectCode:'SMA-PRJ-001', departmentId:'d3', departmentName:'Property & Facilities', ownerId:'e4', ownerName:'Amina Hassan', ownerAvatar:'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80', supervisorId:'e3', supervisorName:'Brian Otieno', reviewerId:'e11', createdBy:'e3', division:'Real Estate', priority:'HIGH', status:'BLOCKED', progress:10, dueAt:day(1,9,0), estimatedHours:1, blockedReason:'Waiting on county access permit (ref NCC-8841).', overdue:false, createdAt:day(-2), updatedAt:day(0), completedAt:null },
  { id:'t8', ref:'SMA-TSK-1008', title:'Weekly social content calendar', description:'Prepare next week content plan for marketplace campaigns.', projectId:'p2', projectName:'Marketplace Vendor Compliance', projectCode:'SMA-PRJ-002', departmentId:'d7', departmentName:'Marketing', ownerId:'e8', ownerName:'Grace Achieng', ownerAvatar:'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=80', supervisorId:'e1', supervisorName:'Stephen Kihara', reviewerId:'e2', createdBy:'e1', division:'Marketing', priority:'LOW', status:'IN_PROGRESS', progress:55, dueAt:day(2,12,0), estimatedHours:3, blockedReason:null, overdue:false, createdAt:day(-1), updatedAt:day(0), completedAt:null },
];


const events = [
  { id:'ev1', title:'Team standup - Marketplace Ops', type:'meeting', startsAt:day(0,9,30), endsAt:day(0,10,0), allDay:false, location:'Nairobi HQ - Room A', ownerId:'e4', ownerName:'Amina Hassan', taskId:null, projectId:null, status:'CONFIRMED', notes:'Weekly priorities and blockers.', travelMinutes:0, createdBy:'e3', attendees:[{employeeId:'e4',name:'Amina Hassan',email:'amina.hassan@suparmall.co.ke',response:'accepted'}] },
  { id:'ev2', title:'Property inspection - Karema House', type:'field_visit', startsAt:day(0,14,0), endsAt:day(0,15,30), allDay:false, location:'Karema House, Ngong Rd, Kilimani', ownerId:'e4', ownerName:'Amina Hassan', taskId:'t1', projectId:'p1', status:'CONFIRMED', notes:'Full inspection before listing. Evidence set required.', travelMinutes:45, createdBy:'e3', attendees:[{employeeId:'e4',name:'Amina Hassan',email:'amina.hassan@suparmall.co.ke',response:'accepted'}] },
  { id:'ev3', title:'1:1 with Brian Otieno', type:'meeting', startsAt:day(0,16,0), endsAt:day(0,16,45), allDay:false, location:'Nairobi HQ - Room B', ownerId:'e4', ownerName:'Amina Hassan', taskId:null, projectId:null, status:'CONFIRMED', notes:'Weekly progress review.', travelMinutes:0, createdBy:'e3', attendees:[{employeeId:'e4',name:'Amina Hassan',email:'amina.hassan@suparmall.co.ke',response:'accepted'},{employeeId:'e3',name:'Brian Otieno',email:'brian.otieno@suparmall.co.ke',response:'accepted'}] },
  { id:'ev4', title:'Field visit - Westlands site audit', type:'field_visit', startsAt:day(1,9,15), endsAt:day(1,11,0), allDay:false, location:'Rhapta Road, Westlands', ownerId:'e4', ownerName:'Amina Hassan', taskId:'t7', projectId:'p1', status:'CONFIRMED', notes:'Access permit required.', travelMinutes:30, createdBy:'e3', attendees:[{employeeId:'e4',name:'Amina Hassan',email:'amina.hassan@suparmall.co.ke',response:'accepted'}] },
  { id:'ev5', title:'Travel handover - Booking BK-2291', type:'meeting', startsAt:day(1,15,0), endsAt:day(1,15,45), allDay:false, location:'Nairobi HQ - Travel Desk', ownerId:'e9', ownerName:'Samuel Njoroge', taskId:'t4', projectId:'p3', status:'CONFIRMED', notes:'Hand over confirmed itinerary.', travelMinutes:0, createdBy:'e9', attendees:[{employeeId:'e9',name:'Samuel Njoroge',email:'samuel.njoroge@suparmall.co.ke',response:'accepted'}] },
];

const attendance = [
  { id:'a1', employeeId:'e4', employeeName:'Amina Hassan', departmentId:'d4', workDate:dateOnly(0), checkInAt:day(0,8,25), checkOutAt:null, status:'PRESENT', notes:null },
  { id:'a2', employeeId:'e3', employeeName:'Brian Otieno', departmentId:'d3', workDate:dateOnly(0), checkInAt:day(0,8,10), checkOutAt:null, status:'PRESENT', notes:null },
  { id:'a3', employeeId:'e6', employeeName:'Faith Njeri', departmentId:'d5', workDate:dateOnly(0), checkInAt:day(0,8,55), checkOutAt:null, status:'PRESENT', notes:null },
  { id:'a4', employeeId:'e7', employeeName:'Daniel Kiptoo', departmentId:'d6', workDate:dateOnly(0), checkInAt:day(0,8,40), checkOutAt:null, status:'PRESENT', notes:null },
  { id:'a5', employeeId:'e5', employeeName:'Joseph Mwangi', departmentId:'d3', workDate:dateOnly(0), checkInAt:null, checkOutAt:null, status:'ABSENT', notes:'Suspended' },
];

const leave = [
  { id:'l1', employeeId:'e8', employeeName:'Grace Achieng', departmentId:'d7', type:'ANNUAL', startDate:dateOnly(3), endDate:dateOnly(5), days:3, reason:'Family commitment', coverEmployeeId:'e12', coverName:'Mary Wanjiku', status:'PENDING', requiresCeo:false, createdAt:day(-1), updatedAt:day(-1) },
  { id:'l2', employeeId:'e6', employeeName:'Faith Njeri', departmentId:'d5', type:'SICK', startDate:dateOnly(-5), endDate:dateOnly(-4), days:2, reason:'Medical appointment', coverEmployeeId:'e13', coverName:'Diana Mutiso', status:'APPROVED', decidedByName:'Wanjiru Kamau', decidedAt:day(-5), decisionNote:'Approved', requiresCeo:false, createdAt:day(-6), updatedAt:day(-5) },
];

const timesheets = [
  { id:'ts1', employeeId:'e4', employeeName:'Amina Hassan', departmentId:'d4', weekStart:dateOnly(-7), weekEnd:dateOnly(-1), totalHours:42, scheduledHours:40, status:'SUBMITTED', submittedAt:day(-1), approvedBy:null, approvedByName:null, approvedAt:null, decisionNote:null, exceptionFlag:false, deviationPct:5, withinTolerance:true, createdAt:day(-7), updatedAt:day(-1), entries:[{id:'te1',workDate:dateOnly(-5),taskId:'t1',taskRef:'SMA-TSK-1001',taskTitle:'Inspect Karema House - Kilimani',hours:8,description:'Site inspection and photos'},{id:'te2',workDate:dateOnly(-4),taskId:'t2',taskRef:'SMA-TSK-1002',taskTitle:'Send viewing follow-up pack - Mwangi family',hours:6,description:'Client follow-up'}] },
  { id:'ts2', employeeId:'e7', employeeName:'Daniel Kiptoo', departmentId:'d6', weekStart:dateOnly(-7), weekEnd:dateOnly(-1), totalHours:46, scheduledHours:40, status:'SUBMITTED', submittedAt:day(-1), approvedBy:null, approvedByName:null, approvedAt:null, decisionNote:null, exceptionFlag:true, deviationPct:15, withinTolerance:true, createdAt:day(-7), updatedAt:day(-1), entries:[{id:'te3',workDate:dateOnly(-3),taskId:'t5',taskRef:'SMA-TSK-1005',taskTitle:'November payout reconciliation - KES 2.4M batch',hours:9,description:'Reconciliation'}] },
];

const dailyReports = [
  { id:'dr1', employeeId:'e4', employeeName:'Amina Hassan', departmentId:'d4', reportDate:dateOnly(0), completed:'Prepared inspection checklist and contacted Karema House caretaker.', blockers:'Waiting for access confirmation.', urgent:'Need permit before tomorrow.', hours:6, createdAt:day(0,16,30) },
  { id:'dr2', employeeId:'e6', employeeName:'Faith Njeri', departmentId:'d5', reportDate:dateOnly(0), completed:'Resolved 9 customer tickets and escalated refund case BK-1902.', blockers:null, urgent:'Refund case needs finance confirmation.', hours:7.5, createdAt:day(0,17,5) },
];

const fieldVisits = [
  { id:'fv1', ref:'SMA-VST-001', taskId:'t1', taskRef:'SMA-TSK-1001', taskTitle:'Inspect Karema House - Kilimani', employeeId:'e4', employeeName:'Amina Hassan', departmentId:'d3', title:'Karema House inspection', location:'Karema House, Ngong Rd, Kilimani', visitType:'INSPECTION', scheduledStart:day(0,14,0), scheduledEnd:day(0,15,30), status:'PLANNED', checkInAt:null, checkOutAt:null, notes:'Bring evidence checklist.', evidenceCount:0, createdAt:day(-1), updatedAt:day(-1) },
  { id:'fv2', ref:'SMA-VST-002', taskId:'t7', taskRef:'SMA-TSK-1007', taskTitle:'Site access permit - Westlands audit', employeeId:'e4', employeeName:'Amina Hassan', departmentId:'d3', title:'Westlands accommodation audit', location:'Rhapta Road, Westlands', visitType:'AUDIT', scheduledStart:day(1,9,15), scheduledEnd:day(1,11,0), status:'PLANNED', checkInAt:null, checkOutAt:null, notes:'Permit pending.', evidenceCount:0, createdAt:day(-1), updatedAt:day(-1) },
];

const notifications = [
  { id:'n1', kind:'task', title:'Task overdue', body:'SMA-TSK-1003 is overdue and needs attention.', channel:'in_app', entityType:'task', entityId:'t3', readAt:null, createdAt:day(0,8,0) },
  { id:'n2', kind:'approval', title:'Timesheet submitted', body:'Amina Hassan submitted a timesheet for review.', channel:'in_app', entityType:'timesheet', entityId:'ts1', readAt:null, createdAt:day(0,9,10) },
  { id:'n3', kind:'agent', title:'Agent run completed', body:'Agent run finished with 3 actions pending CEO review.', channel:'in_app', entityType:'agent_run', entityId:'ar1', readAt:iso(now), createdAt:day(0,7,45) },
];

const invitations = [
  { id:'inv1', employeeId:'e10', email:'lucy.wambui@suparmall.co.ke', status:'PENDING', expiresAt:day(5), createdAt:day(-2), acceptedAt:null },
  { id:'inv2', employeeId:'e14', email:'kevin.mutua@suparmall.co.ke', status:'EXPIRED', expiresAt:day(-1), createdAt:day(-12), acceptedAt:null },
];

const reportsSummary = {
  scope: 'company', generatedAt: iso(now), year: now.getFullYear(),
  tasks: { total: 8, open: 5, overdue: 2, submitted: 2, completed: 1, completionRate: 13, avgProgress: 52,
    byStatus:[{status:'OPEN',count:1},{status:'IN_PROGRESS',count:2},{status:'BLOCKED',count:1},{status:'SUBMITTED',count:2},{status:'OVERDUE',count:2}],
    byDepartment:[{id:'d4',name:'Marketplace Operations',total:3,open:2,overdue:1,completed:0},{id:'d3',name:'Property & Facilities',total:2,open:2,overdue:0,completed:0},{id:'d6',name:'Finance',total:1,open:0,overdue:1,completed:0}] },
  workload: [{id:'e4',name:'Amina Hassan',departmentName:'Marketplace Operations',openTasks:4,overdue:1},{id:'e7',name:'Daniel Kiptoo',departmentName:'Finance',openTasks:1,overdue:1},{id:'e6',name:'Faith Njeri',departmentName:'Customer Experience & Support',openTasks:1,overdue:0}],
  people: { total: 12, active: 9, suspended: 1, invited: 2, notReady: 2 },
  today: { date: dateOnly(0), present: 8, reportsFiled: 2, pendingLeave: 1 },
  leaveByType: [{type:'ANNUAL',status:'PENDING',requests:1,days:3},{type:'SICK',status:'APPROVED',requests:1,days:2}],
  fieldVisits: { planned: 2, inProgress: 0, completed: 3 }
};

const agentRuns = [
  { id:'ar1', startedBy:'e1', startedByName:'Stephen Kihara', mode:'manual', gateEnabled:true, status:'PENDING_REVIEW', summary:'3 actions queued. 1 email draft requires CEO approval.', startedAt:day(0,7,30), finishedAt:day(0,7,31),
    counts:{total:3,executed:1,pending:2,held:0},
    actions:[
      { id:'aa1', seq:1, kind:'reminder', title:'Send overdue task reminder', description:'Remind owner about SMA-TSK-1003', why:'Task is overdue by 1 day', impact:['Task owner notified'], sensitivity:'low', status:'EXECUTED', payload:{taskId:'t3'}, result:'Notification queued', createdAt:day(0,7,30), executedAt:day(0,7,31), draft:null },
      { id:'aa2', seq:2, kind:'email', title:'Draft vendor compliance email', description:'Email Sunset Lodges about missing certificate', why:'Compliance document missing', impact:['External email'], sensitivity:'medium', status:'PENDING_REVIEW', payload:{to:'vendor@sunsetlodges.co.ke'}, result:null, createdAt:day(0,7,30), executedAt:null, draft:{id:'d1',status:'PENDING_APPROVAL',provider:'gmail',subject:'Action required: Fire safety certificate renewal',body:'Dear Sunset Lodges team,\n\nPlease share the renewed fire-safety certificate for your listing.\n\nRegards,\nSuparmall Operations',editedBody:null,to:[{name:'Sunset Lodges',email:'vendor@sunsetlodges.co.ke'}],from:'operations@suparmall.co.ke',providerMessageId:null,decidedBy:null,decidedByName:null,threadId:null} },
      { id:'aa3', seq:3, kind:'report', title:'Escalate finance reconciliation', description:'Escalate overdue payout reconciliation to CEO', why:'Overdue by 2 days and high value', impact:['CEO visibility'], sensitivity:'high', status:'PENDING_REVIEW', payload:{taskId:'t5'}, result:null, createdAt:day(0,7,30), executedAt:null, draft:null }
    ] }
];

const adminOverview = {
  integrations: [
    { id:'ig1', provider:'gmail', label:'Gmail (simulated)', category:'email', status:'CONNECTED', accountLabel:'operations@suparmall.co.ke', scopes:['send','read'], connectedAt:day(-20), updatedAt:day(-1), simulated:true },
    { id:'ig2', provider:'google_calendar', label:'Google Calendar (simulated)', category:'calendar', status:'CONNECTED', accountLabel:'operations@suparmall.co.ke', scopes:['calendar'], connectedAt:day(-20), updatedAt:day(-1), simulated:true },
  ],
  connectedCount:2, totalCount:5,
  rules:[{trigger:'Task overdue',rule:'Notify owner and supervisor',channels:'In-app + email draft'},{trigger:'Leave request',rule:'Route to approver (R-1)',channels:'In-app'},{trigger:'Timesheet submitted',rule:'Route to approver (R-2)',channels:'In-app'}],
  policies:[{id:'pol1',name:'Leave approval',version:'1.0',summary:'R-1: balance/overlap/cover checks enforced.'},{id:'pol2',name:'Timesheet approval',version:'1.0',summary:'R-2: +/-15% tolerance enforced.'},{id:'pol3',name:'Task review',version:'1.0',summary:'R-3: reviewer cannot be submitter.'}],
  settings:{ timezone:'Africa/Nairobi', currency:'KES', emailProvider:'simulated', agentEmailGate:true, agentFinanceLimitKes:50000, timesheetTolerancePct:15 },
  counts:{ marketplaceEvents:4, pendingEvents:1, failedEvents:0, invitations:2 }
};

const audit = [
  { id:'au1', actorId:'e1', actorName:'Stephen Kihara', action:'agent.run', entityType:'agent_run', entityId:'ar1', summary:'Started agent run', meta:{}, createdAt:day(0,7,30) },
  { id:'au2', actorId:'e2', actorName:'Wanjiru Kamau', action:'employee.invite', entityType:'invitation', entityId:'inv1', summary:'Invited Lucy Wambui', meta:{}, createdAt:day(-2) },
  { id:'au3', actorId:'e3', actorName:'Brian Otieno', action:'task.create', entityType:'task', entityId:'t1', summary:'Created task SMA-TSK-1001', meta:{}, createdAt:day(-2) },
];

const approvals = {
  taskReviews: tasks.filter(t=>t.status==='SUBMITTED'),
  leave: leave.filter(l=>l.status==='PENDING'),
  timesheets: timesheets.filter(t=>t.status==='SUBMITTED').map(t=>({id:t.id,employeeId:t.employeeId,employeeName:t.employeeName,weekStart:t.weekStart,weekEnd:t.weekEnd,totalHours:t.totalHours,scheduledHours:t.scheduledHours,status:t.status,submittedAt:t.submittedAt,exceptionFlag:t.exceptionFlag,deviationPct:t.deviationPct})),
  finance: [{id:'f1',ref:'FIN-001',type:'PAYOUT',amountKes:2400000,description:'November payout batch',status:'PENDING',createdAt:day(-1)}],
  nudges: [{level:'warn',text:'2 tasks are overdue.'},{level:'info',text:'1 leave request awaiting decision.'}],
  counts: { taskReviews:2, leave:1, timesheets:2, finance:1, total:6 },
  capabilities: { canReviewTasks:true, canApproveLeave:true, canApproveTimesheets:true, canApproveFinance:true }
};

function pickUser(email:string): User {
  const e = (email||'').toLowerCase();
  if (e.includes('wanjiru')) return { ...hrUser };
  return { ...demoUser, email: email || demoUser.email };
}

export async function mockRequest<T=any>(path: string, opts: {method?:string; body?:any} = {}): Promise<T> {
  const method = (opts.method || 'GET').toUpperCase();
  const body = opts.body || {};
  // auth
  if (path === '/auth/login' && method === 'POST') {
    const user = pickUser(body.email);
    // demo: skip MFA for smooth demo, but keep shape compatible
    return { accessToken:'demo-access', refreshToken:'demo-refresh', expiresAt: new Date(Date.now()+3600000).toISOString(), user } as any;
  }
  if (path === '/auth/mfa/verify' && method === 'POST') {
    const user = { ...demoUser };
    return { accessToken:'demo-access', refreshToken:'demo-refresh', expiresAt: new Date(Date.now()+3600000).toISOString(), user } as any;
  }
  if (path === '/auth/me') return { user: { ...demoUser } } as any;
  if (path === '/auth/logout') return { ok:true } as any;
  if (path === '/auth/refresh') return { accessToken:'demo-access', refreshToken:'demo-refresh', expiresAt: new Date(Date.now()+3600000).toISOString() } as any;

  // core lists
  if (path.startsWith('/employees')) {
    if (path === '/employees' || path.startsWith('/employees?')) return { items: employees, total: employees.length } as any;
    const id = path.split('/')[2]?.split('?')[0];
    const emp = employees.find(e=>e.id===id) || employees[0];
    return { ...emp, permissions: perms } as any;
  }
  if (path.startsWith('/departments')) return { items: departments } as any;
  if (path.startsWith('/projects')) {
    if (/^\/projects\/[^\/]+$/.test(path)) { const id = path.split('/')[2]; return { ...(projects.find(p=>p.id===id)||projects[0]), tasks: tasks.filter(t=>t.projectId===id) } as any; }
    return { items: projects } as any;
  }
  if (path.startsWith('/tasks')) {
    if (/^\/tasks\/[^\/]+$/.test(path)) { const id = path.split('/')[2]; const t = tasks.find(x=>x.id===id)||tasks[0]; return { task: t, reviews: [], activity: audit.filter(a=>a.entityId===t.id) } as any; }
    return { items: tasks } as any;
  }
  if (path.startsWith('/calendar')) return { items: events } as any;
  if (path.startsWith('/attendance')) return { items: attendance } as any;
  if (path.startsWith('/timesheets')) return { items: timesheets } as any;
  if (path.startsWith('/leave')) return { items: leave, balance: { annual: 18, used: 2, remaining: 16 } } as any;
  if (path.startsWith('/day-reports')) return { items: dailyReports } as any;
  if (path.startsWith('/field-visits')) {
    if (path.includes('/evidence')) return { items: [] } as any;
    if (/^\/field-visits\/[^\/]+$/.test(path)) { const id=path.split('/')[2]; return { ...(fieldVisits.find(v=>v.id===id)||fieldVisits[0]), evidence:[] } as any; }
    return { items: fieldVisits } as any;
  }
  if (path.startsWith('/notifications')) return { items: notifications, unread: notifications.filter(n=>!n.readAt).length } as any;
  if (path.startsWith('/comms')) return { items: [{ id:'th1', subject:'Vendor onboarding follow-up', channel:'email', departmentId:'d4', departmentName:'Marketplace Operations', status:'OPEN', createdBy:'e2', createdByName:'Wanjiru Kamau', messageCount:2, lastMessage:{preview:'Please share the pending documents.',direction:'out',createdAt:day(0,10,0)}, createdAt:day(-1), updatedAt:day(0,10,0)}] } as any;
  if (path.startsWith('/approvals')) return approvals as any;
  if (path.startsWith('/reports/summary') || path==='/reports') return reportsSummary as any;
  if (path.startsWith('/reports')) return reportsSummary as any;
  if (path.startsWith('/agent/config')) return { emailGate:true, defaultProvider:'gmail', providers:[{id:'gmail',label:'Gmail (simulated)',from:'operations@suparmall.co.ke',account:'operations@suparmall.co.ke'}], limits:{financeKes:50000,timesheetTolerancePct:15,annualEntitlementDays:21}, approver:'CEO', engine:'rules' } as any;
  if (path.startsWith('/agent/runs')) {
    if (/^\/agent\/runs\/[^\/]+$/.test(path)) { const id=path.split('/')[3]; return { ...(agentRuns.find(r=>r.id===id)||agentRuns[0]) } as any; }
    if (method==='POST') return { ...agentRuns[0], id:'ar-demo-'+Date.now(), startedAt: iso(now) } as any;
    return { items: agentRuns } as any;
  }
  if (path.startsWith('/agent/actions')) return { ok:true, status:'APPROVED' } as any;
  if (path.startsWith('/admin/overview') || path.startsWith('/admin')) return adminOverview as any;
  if (path.startsWith('/audit')) return { items: audit } as any;
  if (path.startsWith('/invitations')) return { items: invitations } as any;
  if (path.startsWith('/marketplace')) return { items: [{id:'m1',source:'marketplace',externalId:'EV-1001',eventType:'listing.flagged',payload:{listing:'CL-8841'},status:'PENDING',processedAt:null,createdAt:day(-1)}] } as any;
  if (path.startsWith('/integrations')) return { items: adminOverview.integrations } as any;
  if (path.startsWith('/roles')) return { items: [{id:'ceo',label:'CEO'},{id:'hr',label:'HR Admin'},{id:'supervisor',label:'Supervisor'},{id:'employee',label:'Employee'}] } as any;
  if (path.startsWith('/me') || path.startsWith('/account')) return { user: { ...demoUser } } as any;

  // generic mutations
  if (method !== 'GET') return { ok:true, ...body } as any;
  return { items: [] } as any;
}
