import { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../../../context/AppContext';
import apiClient from '../../../services/apiClient';
import AdminLayout from './components/AdminLayout';
import './Dashboard.css';

/* ─── helpers ──────────────────────────────────────────────────────────── */
const list = (r) => {
  const d = r?.data?.data !== undefined ? r?.data?.data : r?.data;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.projects)) return d.projects;
  if (Array.isArray(d?.tasks)) return d.tasks;
  if (Array.isArray(d?.leads)) return d.leads;
  if (Array.isArray(d?.invoices)) return d.invoices;
  if (Array.isArray(d?.attendance)) return d.attendance;
  if (Array.isArray(d?.leaves)) return d.leaves;
  if (Array.isArray(d?.departments)) return d.departments;
  if (Array.isArray(d?.users)) return d.users;
  return [];
};
const formatDate = (val) =>
  val
    ? new Date(val).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

/* ─── 3-Slice Attendance Donut Chart ─────────────────────────────────────── */
function AttendanceDonut({ present, onLeave, absent, total, hasRecords }) {
  const R = 40;
  const C = 2 * Math.PI * R;

  const validTotal = total > 0 ? total : 1;
  const pPct = hasRecords ? (present / validTotal) * 100 : 0;
  const lPct = hasRecords ? (onLeave / validTotal) * 100 : 0;
  const aPct = hasRecords ? (absent / validTotal) * 100 : 0;

  const slices = [
    { color: '#10B981', pct: pPct }, // Present (Green)
    { color: '#F59E0B', pct: lPct }, // On Leave (Amber)
    { color: '#EF4444', pct: aPct }, // Absent (Red)
  ];

  let offset = 0;
  const arcs = slices
    .filter((s) => s.pct > 0)
    .map((s) => {
      const dash = (s.pct / 100) * C;
      const arc = { ...s, dash, gap: C - dash, offset };
      offset += dash;
      return arc;
    });

  return (
    <svg viewBox="0 0 100 100" className="admin-donut-svg">
      <circle cx="50" cy="50" r={R} fill="none" stroke="#f1f5f9" strokeWidth="14" />
      {hasRecords &&
        arcs.map((arc, i) => (
          <circle
            key={i}
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke={arc.color}
            strokeWidth="14"
            strokeDasharray={`${arc.dash} ${arc.gap}`}
            strokeDashoffset={-arc.offset}
            strokeLinecap="round"
          />
        ))}
    </svg>
  );
}

export default function AdminDashboard() {
  const { user } = useContext(AppContext);
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [d, setD] = useState({
    leads: [],
    projects: [],
    tasks: [],
    invoices: [],
    attendance: [],
    leaves: [],
    departments: [],
    users: [],
  });

  useEffect(() => {
    let on = true;
    const todayStr = new Date().toISOString().slice(0, 10);
    Promise.all([
      apiClient.get('/leads').catch(() => ({ data: { data: [] } })),
      apiClient.get('/projects?limit=500').catch(() => ({ data: { data: [] } })),
      apiClient.get('/tasks?limit=500').catch(() => ({ data: { data: [] } })),
      apiClient.get('/invoices').catch(() => ({ data: { data: [] } })),
      apiClient.get(`/attendance?date=${todayStr}`).catch(() => ({ data: { data: [] } })),
      apiClient.get('/leave-requests').catch(() => ({ data: { data: [] } })),
      apiClient.get('/admin/departments').catch(() => apiClient.get('/departments')).catch(() => ({ data: { data: [] } })),
      apiClient.get('/users').catch(() => ({ data: { data: [] } })),
    ])
      .then((res) => {
        if (!on) return;
        setD({
          leads: list(res[0]),
          projects: list(res[1]),
          tasks: list(res[2]),
          invoices: list(res[3]),
          attendance: list(res[4]),
          leaves: list(res[5]),
          departments: list(res[6]),
          users: list(res[7]),
        });
      })
      .catch((e) => {
        if (on) setError(e.response?.data?.message || 'Unable to load dashboard data.');
      })
      .finally(() => {
        if (on) setLoading(false);
      });

    return () => {
      on = false;
    };
  }, []);

  /* ─── Real Dynamic Calculations ─── */
  const usersList = Array.isArray(d.users) ? d.users : [];
  const departmentsList = Array.isArray(d.departments) ? d.departments : [];
  const attendanceList = Array.isArray(d.attendance) ? d.attendance : [];
  const leavesList = Array.isArray(d.leaves) ? d.leaves : [];
  const projectsList = Array.isArray(d.projects) ? d.projects : [];
  const tasksList = Array.isArray(d.tasks) ? d.tasks : [];
  const leadsList = Array.isArray(d.leads) ? d.leads : [];
  const invoicesList = Array.isArray(d.invoices) ? d.invoices : [];

  // 1. Total Employees
  const totalEmployeesCount = useMemo(() => {
    const employees = usersList.filter(
      (u) => u.role === 'employee' && u.isActive !== false && u.employmentStatus !== 'Exited' && u.employmentStatus !== 'Terminated'
    );
    return employees.length || usersList.filter((u) => u.role === 'employee').length || usersList.length;
  }, [usersList]);

  // 2. Total Departments
  const totalDepartmentsCount = useMemo(() => {
    return departmentsList.length;
  }, [departmentsList]);

  // 3. Attendance Counts (filtered strictly to today's records)
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayAttendanceList = useMemo(() => {
    return attendanceList.filter((a) => {
      const recDate = String(a?.date || a?.checkIn || a?.createdAt || '').slice(0, 10);
      return !recDate || recDate === todayStr;
    });
  }, [attendanceList, todayStr]);

  const presentCount = useMemo(() => {
    return todayAttendanceList.filter(
      (a) => a.status === 'Present' || a.status === 'Late' || a.status === 'Half Day'
    ).length;
  }, [todayAttendanceList]);

  const onLeaveCount = useMemo(() => {
    return leavesList.filter((l) => {
      if (l.status !== 'Approved') return false;
      const start = String(l.startDate || l.fromDate || '').slice(0, 10);
      const end = String(l.endDate || l.toDate || start || '').slice(0, 10);
      if (!start) return true;
      return todayStr >= start && todayStr <= (end || start);
    }).length;
  }, [leavesList, todayStr]);

  const pendingLeavesCount = useMemo(() => {
    return leavesList.filter((l) => l.status === 'Pending').length;
  }, [leavesList]);

  const absentCount = useMemo(() => {
    return todayAttendanceList.filter((a) => a.status === 'Absent').length;
  }, [todayAttendanceList]);

  const hasAttendanceRecords = todayAttendanceList.length > 0 || onLeaveCount > 0;

  const validTotalEmployees = totalEmployeesCount > 0 ? totalEmployeesCount : 1;
  const presentPct = hasAttendanceRecords
    ? Number(((presentCount / validTotalEmployees) * 100).toFixed(2))
    : 0;
  const onLeavePct = hasAttendanceRecords
    ? Number(((onLeaveCount / validTotalEmployees) * 100).toFixed(2))
    : 0;
  const absentPct = hasAttendanceRecords
    ? Number(((absentCount / validTotalEmployees) * 100).toFixed(2))
    : 0;

  // 4. Projects Counts
  const activeProjectsCount = useMemo(() => {
    return projectsList.filter((p) => p.status === 'In Progress' || p.status === 'Active').length;
  }, [projectsList]);

  const projectStatusCounts = useMemo(() => {
    return {
      inProgress: projectsList.filter((p) => p.status === 'In Progress' || p.status === 'Active').length,
      completed: projectsList.filter((p) => p.status === 'Completed').length,
      onHold: projectsList.filter((p) => p.status === 'On Hold').length,
      cancelled: projectsList.filter((p) => p.status === 'Cancelled').length,
    };
  }, [projectsList]);

  // 5. Tasks Counts
  const pendingTasksCount = useMemo(() => {
    return tasksList.filter((t) => t.status !== 'Completed').length;
  }, [tasksList]);

  // 6. Leads Counts
  const activeLeadsCount = useMemo(() => {
    return leadsList.filter((l) => l.status !== 'Converted' && l.status !== 'Lost').length;
  }, [leadsList]);

  // 7. Invoices & Revenue
  const totalInvoiced = useMemo(() => {
    return invoicesList.reduce((sum, inv) => sum + (Number(inv.total ?? inv.amount) || 0), 0);
  }, [invoicesList]);

  const totalPaid = useMemo(() => {
    return invoicesList.reduce((sum, inv) => {
      if (Number(inv.paidAmount) > 0) return sum + Number(inv.paidAmount);
      if (inv.status === 'Paid') return sum + (Number(inv.total ?? inv.amount) || 0);
      return sum;
    }, 0);
  }, [invoicesList]);

  const totalPendingInvoiced = Math.max(0, totalInvoiced - totalPaid);



  return (
    <AdminLayout pageTitle="Admin Dashboard">
      <div className="admin-dash-container">
        {error && <div className="admin-resource-message error">{error}</div>}

        {/* ── Page Header matching HR Reference ── */}
        <div className="admin-dash-header">
          <div className="admin-dash-title-area">
            <h2>Admin Overview &amp; Analytics</h2>
            <p>Real-time organizational metrics, project delivery, sales pipeline, and resource tracking.</p>
          </div>
        </div>

        {loading ? (
          <div className="admin-dashboard-loading">Loading organizational metrics…</div>
        ) : (
          <>
            {/* ══════════════════════════════════════════════════════════
                5 KPI STAT CARDS ROW (Exact HR Dashboard proportions)
            ══════════════════════════════════════════════════════════ */}
            <div className="admin-kpi-grid">
              {/* 1. Total Employees (Blue) */}
              <div className="admin-kpi-card blue" onClick={() => navigate('/admin/employees')}>
                <div className="admin-kpi-icon-wrap">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
                <div className="admin-kpi-body">
                  <span className="admin-kpi-title">TOTAL EMPLOYEES</span>
                  <strong className="admin-kpi-value">{totalEmployeesCount}</strong>
                  <span className="admin-kpi-sub">Full Company Roster</span>
                </div>
              </div>

              {/* 2. Total Departments (Green) */}
              <div className="admin-kpi-card green" onClick={() => navigate('/admin/departments')}>
                <div className="admin-kpi-icon-wrap">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="14" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                  </svg>
                </div>
                <div className="admin-kpi-body">
                  <span className="admin-kpi-title">TOTAL DEPARTMENTS</span>
                  <strong className="admin-kpi-value">{totalDepartmentsCount}</strong>
                  <span className="admin-kpi-sub">{departmentsList.filter((dept) => dept.status === 'Active').length || totalDepartmentsCount} Active Divisions</span>
                </div>
              </div>

              {/* 3. Active Projects (Amber) */}
              <div className="admin-kpi-card amber" onClick={() => navigate('/admin/projects')}>
                <div className="admin-kpi-icon-wrap">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                  </svg>
                </div>
                <div className="admin-kpi-body">
                  <span className="admin-kpi-title">ACTIVE PROJECTS</span>
                  <strong className="admin-kpi-value">{activeProjectsCount}</strong>
                  <span className="admin-kpi-sub">{projectStatusCounts.inProgress} In Progress</span>
                </div>
              </div>

              {/* 4. Pending Tasks (Purple) */}
              <div className="admin-kpi-card purple" onClick={() => navigate('/admin/tasks')}>
                <div className="admin-kpi-icon-wrap">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 11 12 14 22 4" />
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                  </svg>
                </div>
                <div className="admin-kpi-body">
                  <span className="admin-kpi-title">PENDING TASKS</span>
                  <strong className="admin-kpi-value">{pendingTasksCount}</strong>
                  <span className="admin-kpi-sub">{tasksList.filter((t) => t.priority === 'High').length} High Priority</span>
                </div>
              </div>

              {/* 5. Active Leads (Red/Rose) */}
              <div className="admin-kpi-card red" onClick={() => navigate('/admin/leads')}>
                <div className="admin-kpi-icon-wrap">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 20V10" />
                    <path d="M18 20V4" />
                    <path d="M6 20v-4" />
                  </svg>
                </div>
                <div className="admin-kpi-body">
                  <span className="admin-kpi-title">ACTIVE LEADS</span>
                  <strong className="admin-kpi-value">{activeLeadsCount}</strong>
                  <span className="admin-kpi-sub">{leadsList.length} Total Sourced</span>
                </div>
              </div>
            </div>

            {/* ══════════════════════════════════════════════════════════
                4 DEPARTMENTS CENTRAL PULSE (HR, BD, Finance, IT)
            ══════════════════════════════════════════════════════════ */}
            <div className="admin-dept-pulse-grid">
              {/* 1. HR Department */}
              <div className="admin-dept-card hr" onClick={() => navigate('/admin/employees')}>
                <div className="admin-dept-card-header">
                  <div className="admin-dept-badge hr">HR DEPARTMENT</div>
                  <span className="admin-dept-action-text">Manage &rarr;</span>
                </div>
                <div className="admin-dept-metrics-row">
                  <div className="admin-dept-stat">
                    <span className="label">Total Staff</span>
                    <strong className="val">{totalEmployeesCount}</strong>
                  </div>
                  <div className="admin-dept-stat">
                    <span className="label">Present Today</span>
                    <strong className="val text-success">{presentCount}</strong>
                  </div>
                  <div className="admin-dept-stat">
                    <span className="label">Pending Leaves</span>
                    <strong className="val text-warning">{pendingLeavesCount}</strong>
                  </div>
                </div>
              </div>

              {/* 2. Business Development */}
              <div className="admin-dept-card bd" onClick={() => navigate('/admin/leads')}>
                <div className="admin-dept-card-header">
                  <div className="admin-dept-badge bd">BUSINESS DEVELOPMENT</div>
                  <span className="admin-dept-action-text">Manage &rarr;</span>
                </div>
                <div className="admin-dept-metrics-row">
                  <div className="admin-dept-stat">
                    <span className="label">Active Leads</span>
                    <strong className="val">{activeLeadsCount}</strong>
                  </div>
                  <div className="admin-dept-stat">
                    <span className="label">Total Leads</span>
                    <strong className="val">{leadsList.length}</strong>
                  </div>
                  <div className="admin-dept-stat">
                    <span className="label">Won Leads</span>
                    <strong className="val text-success">{leadsList.filter((l) => l.status === 'Converted' || l.status === 'Won').length}</strong>
                  </div>
                </div>
              </div>

              {/* 3. Finance & Accounts */}
              <div className="admin-dept-card fin" onClick={() => navigate('/admin/invoices')}>
                <div className="admin-dept-card-header">
                  <div className="admin-dept-badge fin">FINANCE & ACCOUNTS</div>
                  <span className="admin-dept-action-text">Manage &rarr;</span>
                </div>
                <div className="admin-dept-metrics-row">
                  <div className="admin-dept-stat">
                    <span className="label">Invoiced</span>
                    <strong className="val">{formatINR(totalInvoiced)}</strong>
                  </div>
                  <div className="admin-dept-stat">
                    <span className="label">Paid Revenue</span>
                    <strong className="val text-success">{formatINR(totalPaid)}</strong>
                  </div>
                  <div className="admin-dept-stat">
                    <span className="label">Pending Due</span>
                    <strong className="val text-danger">{formatINR(totalPendingInvoiced)}</strong>
                  </div>
                </div>
              </div>

              {/* 4. IT Department */}
              <div className="admin-dept-card it" onClick={() => navigate('/admin/projects')}>
                <div className="admin-dept-card-header">
                  <div className="admin-dept-badge it">IT &amp; TECH DELIVERY</div>
                  <span className="admin-dept-action-text">Manage &rarr;</span>
                </div>
                <div className="admin-dept-metrics-row">
                  <div className="admin-dept-stat">
                    <span className="label">Tech Projects</span>
                    <strong className="val">{projectsList.filter((p) => p.category === 'Tech' || p.category === 'IT' || p.department === 'IT').length}</strong>
                  </div>
                  <div className="admin-dept-stat">
                    <span className="label">Open Tasks</span>
                    <strong className="val text-warning">{tasksList.filter((t) => t.status !== 'Completed' && (t.department === 'IT' || t.department === 'Tech')).length}</strong>
                  </div>
                  <div className="admin-dept-stat">
                    <span className="label">Tech Staff</span>
                    <strong className="val">{usersList.filter((u) => ['IT', 'Tech', 'Information Technology'].includes(u.department)).length}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* ══════════════════════════════════════════════════════════
                ROW 1: Attendance Overview (Donut) + Task Management (List)
            ══════════════════════════════════════════════════════════ */}
            <div className="admin-grid-row-2">
              {/* Attendance Overview Card */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <h3>Attendance Overview</h3>
                  <button
                    type="button"
                    className="admin-card-action-link"
                    onClick={() => navigate('/admin/attendance')}
                  >
                    View Details
                  </button>
                </div>

                <div className="admin-donut-wrapper">
                  <div className="admin-donut-box">
                    <AttendanceDonut
                      present={presentCount}
                      onLeave={onLeaveCount}
                      absent={absentCount}
                      total={totalEmployeesCount}
                      hasRecords={hasAttendanceRecords}
                    />
                    <div className="admin-donut-center-info">
                      <strong>{totalEmployeesCount}</strong>
                      <span>Total</span>
                    </div>
                  </div>

                  <ul className="admin-donut-legend-list">
                    <li className="admin-donut-legend-item">
                      <div className="admin-donut-legend-left">
                        <span className="admin-legend-dot" style={{ background: '#10B981' }} />
                        <span>Present ({presentCount})</span>
                      </div>
                      <span className="admin-donut-legend-right">{presentPct}%</span>
                    </li>

                    <li className="admin-donut-legend-item">
                      <div className="admin-donut-legend-left">
                        <span className="admin-legend-dot" style={{ background: '#F59E0B' }} />
                        <span>On Leave ({onLeaveCount})</span>
                      </div>
                      <span className="admin-donut-legend-right">{onLeavePct}%</span>
                    </li>

                    <li className="admin-donut-legend-item">
                      <div className="admin-donut-legend-left">
                        <span className="admin-legend-dot" style={{ background: '#EF4444' }} />
                        <span>Absent ({absentCount})</span>
                      </div>
                      <span className="admin-donut-legend-right">{absentPct}%</span>
                    </li>
                  </ul>
                </div>

                {!hasAttendanceRecords && (
                  <div className="admin-empty-indicator">No attendance records for today</div>
                )}
              </div>

              {/* Task Management Card */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <h3>Task Management &amp; Allocation</h3>
                  <button
                    type="button"
                    className="admin-card-action-link"
                    onClick={() => navigate('/admin/tasks')}
                  >
                    View All
                  </button>
                </div>

                {tasksList.length === 0 ? (
                  <div className="admin-empty-card">No tasks allocated yet.</div>
                ) : (
                  <ul className="admin-task-list">
                    {tasksList.slice(0, 4).map((task) => {
                      const prioClass = String(task.priority || 'medium').toLowerCase();
                      return (
                        <li key={task._id} className="admin-task-item">
                          <div className="admin-task-left">
                            <div className="admin-task-avatar">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="9 11 12 14 22 4" />
                                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                              </svg>
                            </div>
                            <div>
                              <span className="admin-task-name">{task.title}</span>
                              <span className="admin-task-sub">
                                {task.project?.name || task.description || 'Task Assignment'}
                              </span>
                            </div>
                          </div>

                          <div className="admin-task-right">
                            <span className="admin-task-date">{formatDate(task.dueDate)}</span>
                            <span className={`admin-pill ${prioClass}`}>
                              {task.priority || 'Medium'}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            {/* ══════════════════════════════════════════════════════════
                ROW 2: Financial Summary + Projects Status
            ══════════════════════════════════════════════════════════ */}
            <div className="admin-grid-row-2">
              {/* Financial & Revenue Summary */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <h3>Financial Summary</h3>
                  <button
                    type="button"
                    className="admin-card-action-link"
                    onClick={() => navigate('/admin/invoices')}
                  >
                    View Invoices
                  </button>
                </div>

                <div className="admin-payroll-summary-content">
                  <span className="admin-payroll-cost-label">Total Invoiced Value</span>
                  <div className="admin-payroll-cost-value">{formatINR(totalInvoiced)}</div>

                  <div className="admin-payroll-meta-grid">
                    <div className="admin-payroll-meta-col">
                      <span>Paid Revenue</span>
                      <strong style={{ color: '#059669' }}>{formatINR(totalPaid)}</strong>
                    </div>
                    <div className="admin-payroll-meta-col">
                      <span>Pending Due</span>
                      <strong style={{ color: '#d97706' }}>{formatINR(totalPendingInvoiced)}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Projects Status & Distribution */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <h3>Projects Status</h3>
                  <button
                    type="button"
                    className="admin-card-action-link"
                    onClick={() => navigate('/admin/projects')}
                  >
                    View Report
                  </button>
                </div>

                <div className="admin-project-dist-container">
                  <div className="admin-dist-row">
                    <div className="admin-dist-label">
                      <span>In Progress</span>
                      <strong>{projectStatusCounts.inProgress}</strong>
                    </div>
                    <div className="admin-dist-bar-track">
                      <div
                        className="admin-dist-bar-fill blue"
                        style={{
                          width: `${projectsList.length ? (projectStatusCounts.inProgress / projectsList.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="admin-dist-row">
                    <div className="admin-dist-label">
                      <span>Completed</span>
                      <strong>{projectStatusCounts.completed}</strong>
                    </div>
                    <div className="admin-dist-bar-track">
                      <div
                        className="admin-dist-bar-fill green"
                        style={{
                          width: `${projectsList.length ? (projectStatusCounts.completed / projectsList.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="admin-dist-row">
                    <div className="admin-dist-label">
                      <span>On Hold</span>
                      <strong>{projectStatusCounts.onHold}</strong>
                    </div>
                    <div className="admin-dist-bar-track">
                      <div
                        className="admin-dist-bar-fill amber"
                        style={{
                          width: `${projectsList.length ? (projectStatusCounts.onHold / projectsList.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="admin-dist-row">
                    <div className="admin-dist-label">
                      <span>Cancelled</span>
                      <strong>{projectStatusCounts.cancelled}</strong>
                    </div>
                    <div className="admin-dist-bar-track">
                      <div
                        className="admin-dist-bar-fill red"
                        style={{
                          width: `${projectsList.length ? (projectStatusCounts.cancelled / projectsList.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
