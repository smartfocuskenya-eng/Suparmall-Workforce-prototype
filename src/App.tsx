// Route table for the Suparmall Workforce OS console.
// Public: /login and /activate/:token. Everything else requires a session; modules are
// also guarded by the same permission codes the API enforces (hiding a page is UX, not security).
import type { ReactNode } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { Icon } from './icons';
import { Empty, Spinner } from './ui';
import Shell from './components/Shell';

import Login from './pages/Login';
import Activate from './pages/Activate';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import Departments from './pages/Departments';
import Projects from './pages/Projects';
import Tasks from './pages/Tasks';
import CalendarPage from './pages/Calendar';
import Attendance from './pages/Attendance';
import LeavePage from './pages/Leave';
import TimesheetsPage from './pages/Timesheets';
import DailyReportsPage from './pages/DailyReports';
import FieldOpsPage from './pages/FieldOps';
import ApprovalsPage from './pages/Approvals';
import CommsPage from './pages/Comms';
import NotificationsPage from './pages/Notifications';
import ReportsPage from './pages/Reports';
import Agent from './pages/Agent';
import Admin from './pages/Admin';
import Audit from './pages/Audit';
import Account from './pages/Account';

function BootScreen({ label }: { label: string }) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg)' }}>
      <div className="col" style={{ alignItems: 'center', gap: 14 }}>
        <span className="brand-mark" style={{ width: 46, height: 46, fontSize: 20, borderRadius: 14 }}>S</span>
        <div className="row" style={{ gap: 9 }}>
          <Spinner />
          <span className="muted" style={{ fontSize: 13 }}>{label}</span>
        </div>
      </div>
    </div>
  );
}

function RequireAuth() {
  const { user, booting } = useAuth();
  const location = useLocation();
  if (booting) return <BootScreen label="Restoring your session…" />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

function RequirePerm({ perm, children }: { perm: string; children: ReactNode }) {
  const { can } = useAuth();
  if (!can(perm)) {
    return (
      <div className="card" style={{ padding: '34px 20px' }}>
        <Empty
          icon="lock"
          title="No access"
          text={
            <>
              Your role does not include the <span className="mono">{perm}</span> permission, so this module is not available to you.
            </>
          }
          action={
            <Link to="/dashboard" className="btn btn-primary btn-sm" style={{ marginTop: 8, textDecoration: 'none' }}>
              <Icon name="dashboard" size={14} /> Back to dashboard
            </Link>
          }
        />
      </div>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={<Login />} />
      <Route path="/activate/:token" element={<Activate />} />

      {/* Authenticated shell */}
      <Route element={<RequireAuth />}>
        <Route element={<Shell />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="employees" element={<RequirePerm perm="employees:read"><Employees /></RequirePerm>} />
          <Route path="departments" element={<RequirePerm perm="org:read"><Departments /></RequirePerm>} />
          <Route path="projects" element={<RequirePerm perm="projects:read"><Projects /></RequirePerm>} />
          <Route path="tasks" element={<RequirePerm perm="tasks:read"><Tasks /></RequirePerm>} />
          <Route path="calendar" element={<RequirePerm perm="calendar:read"><CalendarPage /></RequirePerm>} />
          <Route path="attendance" element={<RequirePerm perm="attendance:read"><Attendance /></RequirePerm>} />
          <Route path="leave" element={<LeavePage />} />
          <Route path="timesheets" element={<RequirePerm perm="timesheets:read"><TimesheetsPage /></RequirePerm>} />
          <Route path="daily-reports" element={<DailyReportsPage />} />
          <Route path="field-ops" element={<RequirePerm perm="fieldops:read"><FieldOpsPage /></RequirePerm>} />
          <Route path="approvals" element={<RequirePerm perm="approvals:read"><ApprovalsPage /></RequirePerm>} />
          <Route path="comms" element={<RequirePerm perm="comms:read"><CommsPage /></RequirePerm>} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="reports" element={<RequirePerm perm="reports:read"><ReportsPage /></RequirePerm>} />
          <Route path="agent" element={<RequirePerm perm="agent:run"><Agent /></RequirePerm>} />
          <Route path="admin" element={<RequirePerm perm="admin:read"><Admin /></RequirePerm>} />
          <Route path="audit" element={<RequirePerm perm="audit:read"><Audit /></RequirePerm>} />
          <Route path="account" element={<Account />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
