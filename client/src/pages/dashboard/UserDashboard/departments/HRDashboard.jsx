import { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../../../../context/AppContext';
import apiClient from '../../../../services/apiClient';
import UserLayout from '../users/components/UserLayout';
import './HRDashboard.css';

/* ─── helpers ──────────────────────────────────────────────────────────── */
const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const initialsFor = (firstName, lastName, email) => {
  if (firstName && lastName) return `${firstName[0]}${lastName[0]}`.toUpperCase();
  if (firstName) return firstName.slice(0, 2).toUpperCase();
  if (email) return email.slice(0, 2).toUpperCase();
  return 'EM';
};

const getTodayDateStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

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
    { color: '#F59E0B', pct: lPct }, // On Leave (Orange/Amber)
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
    <svg viewBox="0 0 100 100" className="hr-donut-svg">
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

export default function HRDashboard() {
  const { user } = useContext(AppContext);
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [todayAttendance, setTodayAttendance] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [payrollRecords, setPayrollRecords] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [recruitmentSummary, setRecruitmentSummary] = useState(null);
  const [overviewMetrics, setOverviewMetrics] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);

  const todayDateStr = useMemo(() => getTodayDateStr(), []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const requests = [
      apiClient.get('/reports/hr/overview').catch(() => ({ data: { data: null } })),
      apiClient.get('/users').catch(() => ({ data: { data: [] } })),
      apiClient.get('/admin/departments').catch(() => apiClient.get('/departments')).catch(() => ({ data: { data: [] } })),
      apiClient.get('/attendance', { params: { date: todayDateStr } }).catch(() => ({ data: { data: [] } })),
      apiClient.get('/leave-requests').catch(() => ({ data: { data: [] } })),
      apiClient.get('/payroll', { params: { month: new Date().toISOString().slice(0, 7) } }).catch(() => ({ data: { data: [] } })),
      apiClient.get('/notifications').catch(() => ({ data: { data: [] } })),
      apiClient.get('/recruitment/summary').catch(() => ({ data: { data: null } })),
      apiClient.get('/tasks').catch(() => ({ data: { data: [] } })),
      apiClient.get('/projects').catch(() => ({ data: { data: [] } })),
    ];

    Promise.allSettled(requests).then((results) => {
      if (!active) return;

      const getData = (res) => (res.status === 'fulfilled' && res.value?.data?.data ? res.value.data.data : []);

      setOverviewMetrics(results[0]?.status === 'fulfilled' ? results[0].value?.data?.data || null : null);
      setEmployees(getData(results[1]));
      setDepartments(getData(results[2]));
      setTodayAttendance(getData(results[3]));
      setLeaveRequests(getData(results[4]));
      setPayrollRecords(getData(results[5]));
      setNotifications(getData(results[6]));
      setRecruitmentSummary(results[7]?.status === 'fulfilled' ? results[7].value?.data?.data || null : null);
      setTasks(getData(results[8]));
      setProjects(getData(results[9]));
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [todayDateStr]);

  /* ─── Derived Dynamic Statistics ─── */
  const fullName = useMemo(() => {
    return [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'HR Manager';
  }, [user]);

  // 1. Total Active Employees from MongoDB users collection
  const activeEmployees = useMemo(() => {
    return employees.filter(
      (e) => e.role === 'employee' && e.isActive !== false && e.employmentStatus !== 'Exited' && e.employmentStatus !== 'Terminated'
    );
  }, [employees]);

  const totalEmployeesCount = overviewMetrics?.totalEmployees ?? activeEmployees.length;

  // 2. Present Today from real attendance records
  const presentCount = useMemo(() => {
    if (overviewMetrics?.todayAttendance?.present !== undefined) {
      return overviewMetrics.todayAttendance.present;
    }
    return todayAttendance.filter((a) => a.status === 'Present' || a.status === 'Late' || a.status === 'Half Day').length;
  }, [overviewMetrics, todayAttendance]);

  // 3. On Leave Today from approved leave requests
  const onLeaveCount = useMemo(() => {
    if (overviewMetrics?.leaveMetrics?.onLeaveToday !== undefined) {
      return overviewMetrics.leaveMetrics.onLeaveToday;
    }
    return leaveRequests.filter((l) => {
      if (l.status !== 'Approved') return false;
      const start = l.startDate ? String(l.startDate).slice(0, 10) : '';
      const end = l.endDate ? String(l.endDate).slice(0, 10) : '';
      return start <= todayDateStr && todayDateStr <= end;
    }).length;
  }, [overviewMetrics, leaveRequests, todayDateStr]);

  // 4. Absent Today
  const explicitAbsentCount = useMemo(() => {
    return todayAttendance.filter((a) => a.status === 'Absent').length;
  }, [todayAttendance]);

  const hasAttendanceRecordsToday = todayAttendance.length > 0 || onLeaveCount > 0;
  const absentCount = hasAttendanceRecordsToday ? explicitAbsentCount : 0;

  // 5. Percentages calculated dynamically
  const presentPct = totalEmployeesCount > 0 && hasAttendanceRecordsToday
    ? ((presentCount / totalEmployeesCount) * 100).toFixed(2)
    : '0.00';

  const onLeavePct = totalEmployeesCount > 0 && hasAttendanceRecordsToday
    ? ((onLeaveCount / totalEmployeesCount) * 100).toFixed(2)
    : '0.00';

  const absentPct = totalEmployeesCount > 0 && hasAttendanceRecordsToday
    ? ((absentCount / totalEmployeesCount) * 100).toFixed(2)
    : '0.00';

  // New Joinings this month
  const currentMonthStr = new Date().toISOString().slice(0, 7);
  const newJoiningsCount = activeEmployees.filter((e) => e.createdAt && String(e.createdAt).startsWith(currentMonthStr)).length;

  // Pending Leaves
  const pendingLeavesList = leaveRequests.filter((l) => l.status === 'Pending');
  const pendingLeavesCount = pendingLeavesList.length;

  // Payroll Summary calculation
  const totalPayrollCost = payrollRecords.reduce((sum, p) => sum + (Number(p.net || p.gross) || 0), 0);
  const processedPayrollCount = payrollRecords.filter((p) => p.status === 'Paid' || p.status === 'Processed').length;
  const pendingPayrollCount = Math.max(0, totalEmployeesCount - processedPayrollCount);

  // Department Headcount Data for Bar Chart
  const departmentHeadcounts = useMemo(() => {
    const deptMap = {};
    const standardDepts = ['HR', 'Finance', 'Business Development', 'Digital Marketing', 'Video Editor', 'Tech'];
    const allDeptNames = standardDepts;

    allDeptNames.forEach((name) => {
      deptMap[name] = 0;
    });

    activeEmployees.forEach((emp) => {
      const dept = emp.jobDetails?.department || emp.department;
      if (dept && deptMap[dept] !== undefined) {
        deptMap[dept] += 1;
      }
    });

    return Object.entries(deptMap).map(([dept, count]) => ({
      name: dept,
      count,
    }));
  }, [activeEmployees]);

  const maxDeptCount = Math.max(...departmentHeadcounts.map((d) => d.count), 1);

  // Operational Module Metrics from Real MongoDB Atlas Collections
  const openPositionsCount = overviewMetrics?.recruitmentMetrics?.openPositions ?? recruitmentSummary?.openPositions ?? 0;
  const totalCandidatesCount = overviewMetrics?.recruitmentMetrics?.totalCandidates ?? recruitmentSummary?.totalApplicants ?? 0;
  const totalTasksCount = overviewMetrics?.taskMetrics?.total ?? tasks.length;
  const completedTasksCount = overviewMetrics?.taskMetrics?.completed ?? tasks.filter((t) => t.status === 'Completed').length;
  const inProgressTasksCount = overviewMetrics?.taskMetrics?.inProgress ?? tasks.filter((t) => t.status === 'In Progress').length;
  const pendingTasksCount = overviewMetrics?.taskMetrics?.pending ?? tasks.filter((t) => t.status === 'Pending').length;
  const totalProjectsCount = overviewMetrics?.projectMetrics?.total ?? projects.length;
  const activeProjectsCount = overviewMetrics?.projectMetrics?.active ?? projects.filter((p) => p.status === 'Active').length;
  const completedProjectsCount = overviewMetrics?.projectMetrics?.completed ?? projects.filter((p) => p.status === 'Completed').length;

  return (
    <UserLayout pageTitle="HR Dashboard">
      <div className="hr-dash-container">
        {/* Standard Page Header */}
        <div className="hr-dash-header">
          <div className="hr-dash-title-area">
            <h2>HR Overview &amp; Analytics</h2>
            <p>Real-time workforce metrics, attendance status, leave requests, and payroll tracking.</p>
          </div>
        </div>

        {/* 5 Dynamic KPI Stat Cards */}
        <div className="hr-kpi-grid">
          {/* 1. Total Active Employees */}
          <div className="hr-kpi-card blue" onClick={() => navigate('/user/employees')}>
            <div className="hr-kpi-icon-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <div className="hr-kpi-body">
              <span className="hr-kpi-title">Total Employees</span>
              <strong className="hr-kpi-value">{totalEmployeesCount}</strong>
            </div>
          </div>

          {/* 2. Present Today */}
          <div className="hr-kpi-card green" onClick={() => navigate('/user/attendance')}>
            <div className="hr-kpi-icon-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
                <polyline points="16 11 18 13 22 9" />
              </svg>
            </div>
            <div className="hr-kpi-body">
              <span className="hr-kpi-title">Present Today</span>
              <strong className="hr-kpi-value">{presentCount}</strong>
            </div>
          </div>

          {/* 3. On Leave Today */}
          <div className="hr-kpi-card amber" onClick={() => navigate('/user/leave-requests')}>
            <div className="hr-kpi-icon-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <div className="hr-kpi-body">
              <span className="hr-kpi-title">On Leave Today</span>
              <strong className="hr-kpi-value">{onLeaveCount}</strong>
            </div>
          </div>

          {/* 4. New Joinings */}
          <div className="hr-kpi-card purple" onClick={() => navigate('/user/employees')}>
            <div className="hr-kpi-icon-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="8.5" cy="7" r="4" />
                <line x1="20" y1="8" x2="20" y2="14" />
                <line x1="23" y1="11" x2="17" y2="11" />
              </svg>
            </div>
            <div className="hr-kpi-body">
              <span className="hr-kpi-title">New Joinings</span>
              <strong className="hr-kpi-value">{newJoiningsCount}</strong>
            </div>
          </div>

          {/* 5. Pending Leaves */}
          <div className="hr-kpi-card red" onClick={() => navigate('/user/leave-requests')}>
            <div className="hr-kpi-icon-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="12" y1="18" x2="12" y2="12" />
                <line x1="12" y1="9" x2="12.01" y2="9" />
              </svg>
            </div>
            <div className="hr-kpi-body">
              <span className="hr-kpi-title">Pending Leaves</span>
              <strong className="hr-kpi-value">{pendingLeavesCount}</strong>
            </div>
          </div>
        </div>

        {/* ─── Core HR Functional Modules Quick Access ─── */}
        <div className="hr-modules-summary-grid">
          {/* Module 1: Recruitment */}
          <div className="hr-module-card" onClick={() => navigate('/user/recruitment')}>
            <div className="hr-module-card-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <circle cx="19" cy="11" r="2" />
                <path d="M19 8v1" />
                <path d="M19 13v1" />
                <path d="M22 11h-1" />
                <path d="M17 11h-1" />
              </svg>
            </div>
            <div className="hr-module-card-content">
              <span className="hr-module-badge">Recruitment</span>
              <h4>{openPositionsCount} Open {openPositionsCount === 1 ? 'Job' : 'Jobs'}</h4>
              <p>{totalCandidatesCount} Candidates in Pipeline</p>
            </div>
            <span className="hr-module-link">Manage &rarr;</span>
          </div>

          {/* Module 2: Task Management & Allocation */}
          <div className="hr-module-card" onClick={() => navigate('/user/task-allocation')}>
            <div className="hr-module-card-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="9 11 12 14 22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            </div>
            <div className="hr-module-card-content">
              <span className="hr-module-badge" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>Task Allocation</span>
              <h4>{totalTasksCount} Total Tasks</h4>
              <p>{completedTasksCount} Completed &bull; {inProgressTasksCount} In Progress &bull; {pendingTasksCount} Pending</p>
            </div>
            <span className="hr-module-link">Allocate &rarr;</span>
          </div>

          {/* Module 3: Project Management & Allocation */}
          <div className="hr-module-card" onClick={() => navigate('/user/project-allocation')}>
            <div className="hr-module-card-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="12 2 2 7 12 12 22 7 12 2" />
                <polyline points="2 17 12 22 22 17" />
                <polyline points="2 12 12 17 22 12" />
              </svg>
            </div>
            <div className="hr-module-card-content">
              <span className="hr-module-badge" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>Project Allocation</span>
              <h4>{totalProjectsCount} Total Projects</h4>
              <p>{activeProjectsCount} Active &bull; {completedProjectsCount} Completed &bull; Team Allocated</p>
            </div>
            <span className="hr-module-link">View Projects &rarr;</span>
          </div>

          {/* Module 4: Reports & Analytics */}
          <div className="hr-module-card" onClick={() => navigate('/user/reports')}>
            <div className="hr-module-card-icon" style={{ background: 'rgba(147, 51, 234, 0.1)', color: '#7c3aed' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>
            </div>
            <div className="hr-module-card-content">
              <span className="hr-module-badge" style={{ background: 'rgba(147, 51, 234, 0.1)', color: '#7c3aed' }}>Reports Center</span>
              <h4>Reports &amp; Analytics</h4>
              <p>Workforce, Dossiers &amp; Export</p>
            </div>
            <span className="hr-module-link">Analytics &rarr;</span>
          </div>
        </div>

        {/* ─── Row 2: Attendance Overview + Leave Requests ─── */}
        <div className="hr-grid-row-2">
          {/* Card 1: Attendance Overview */}
          <div className="hr-card">
            <div className="hr-card-header">
              <h3>Attendance Overview</h3>
              <button type="button" className="hr-card-action-link" onClick={() => navigate('/user/attendance')}>
                View Details
              </button>
            </div>

            <div className="hr-donut-wrapper">
              <div className="hr-donut-box">
                <AttendanceDonut
                  present={presentCount}
                  onLeave={onLeaveCount}
                  absent={absentCount}
                  total={totalEmployeesCount}
                  hasRecords={hasAttendanceRecordsToday}
                />
                <div className="hr-donut-center-info">
                  <strong>{totalEmployeesCount}</strong>
                  <span>Total</span>
                </div>
              </div>

              <ul className="hr-donut-legend-list">
                <li className="hr-donut-legend-item">
                  <div className="hr-donut-legend-left">
                    <span className="hr-legend-dot" style={{ background: '#10B981' }} />
                    <span>Present ({presentCount})</span>
                  </div>
                  <span className="hr-donut-legend-right">{presentPct}%</span>
                </li>

                <li className="hr-donut-legend-item">
                  <div className="hr-donut-legend-left">
                    <span className="hr-legend-dot" style={{ background: '#F59E0B' }} />
                    <span>On Leave ({onLeaveCount})</span>
                  </div>
                  <span className="hr-donut-legend-right">{onLeavePct}%</span>
                </li>

                <li className="hr-donut-legend-item">
                  <div className="hr-donut-legend-left">
                    <span className="hr-legend-dot" style={{ background: '#EF4444' }} />
                    <span>Absent ({absentCount})</span>
                  </div>
                  <span className="hr-donut-legend-right">{absentPct}%</span>
                </li>
              </ul>
            </div>

            {!hasAttendanceRecordsToday && (
              <div style={{ marginTop: '0.85rem', padding: '0.6rem 0.85rem', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '6px', fontSize: '0.8rem', color: '#64748B', textAlign: 'center' }}>
                No attendance records for today
              </div>
            )}
          </div>

          {/* Card 2: Leave Requests */}
          <div className="hr-card">
            <div className="hr-card-header">
              <h3>Leave Requests</h3>
              <button type="button" className="hr-card-action-link" onClick={() => navigate('/user/leave-requests')}>
                View All
              </button>
            </div>

            {leaveRequests.length === 0 ? (
              <div className="hr-emp-empty">No leave requests submitted yet.</div>
            ) : (
              <ul className="hr-leave-list">
                {leaveRequests.slice(0, 4).map((l) => {
                  const empName = l.user
                    ? `${l.user.firstName || ''} ${l.user.lastName || ''}`.trim() || l.user.email
                    : 'Employee';
                  const initials = l.user ? initialsFor(l.user.firstName, l.user.lastName, l.user.email) : 'EM';
                  const statusClass = (l.status || 'Pending').toLowerCase();

                  return (
                    <li key={l._id} className="hr-leave-item">
                      <div className="hr-leave-user-wrap">
                        <div className="hr-leave-avatar">{initials}</div>
                        <div>
                          <span className="hr-leave-name">{empName}</span>
                          <span className="hr-leave-type">{l.type} Leave</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        <span className="hr-leave-date">{formatDate(l.startDate)}</span>
                        <span className={`hr-leave-pill ${statusClass}`}>{l.status || 'Pending'}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* ─── Row 3: Payroll Summary + Department Wise Headcount + Recent Activities ─── */}
        <div className="hr-grid-row-3">
          {/* Card 1: Payroll Summary */}
          <div className="hr-card">
            <div className="hr-card-header">
              <h3>Payroll Summary</h3>
              <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '500' }}>This Month</span>
            </div>

            <div className="hr-payroll-summary-content">
              <div>
                <span className="hr-payroll-cost-label">Total Payroll Cost</span>
                <div className="hr-payroll-cost-value">{formatINR(totalPayrollCost)}</div>
              </div>

              <div className="hr-payroll-meta-grid">
                <div className="hr-payroll-meta-col">
                  <span>Processed Employees</span>
                  <strong>
                    {processedPayrollCount} / {totalEmployeesCount}
                  </strong>
                </div>
                <div className="hr-payroll-meta-col">
                  <span>Pending</span>
                  <strong>{pendingPayrollCount}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Department Wise Headcount */}
          <div className="hr-card">
            <div className="hr-card-header">
              <h3>Department Wise Headcount</h3>
              <button type="button" className="hr-card-action-link" onClick={() => navigate('/user/departments')}>
                View Report ▾
              </button>
            </div>

            <div className="hr-barchart-container">
              {departmentHeadcounts.slice(0, 6).map((item) => {
                const heightPct = Math.max(12, Math.round((item.count / maxDeptCount) * 100));
                return (
                  <div key={item.name} className="hr-bar-col">
                    <span className="hr-bar-val">{item.count}</span>
                    <div className="hr-bar-track">
                      <div className="hr-bar-fill" style={{ height: `${heightPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hr-bar-labels">
              {departmentHeadcounts.slice(0, 6).map((item) => (
                <span key={item.name} className="hr-bar-lbl" title={item.name}>
                  {item.name}
                </span>
              ))}
            </div>
          </div>

          {/* Card 3: Recent Activities */}
          <div className="hr-card">
            <div className="hr-card-header">
              <h3>Recent Activities</h3>
              <button type="button" className="hr-card-action-link" onClick={() => navigate('/user/notifications')}>
                View All
              </button>
            </div>

            {notifications.length === 0 ? (
              <div className="hr-emp-empty" style={{ padding: '1.5rem 0' }}>
                No recent HR activities.
              </div>
            ) : (
              <ul className="hr-activity-list">
                {notifications.slice(0, 4).map((n) => {
                  const iconClass = n.type === 'Success' ? 'green' : n.type === 'Warning' ? 'amber' : 'blue';
                  return (
                    <li key={n._id} className="hr-activity-item">
                      <div className={`hr-activity-icon ${iconClass}`}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                        </svg>
                      </div>
                      <div className="hr-activity-content">
                        <span className="hr-activity-title">{n.title || n.message}</span>
                        <span className="hr-activity-time">{formatDate(n.createdAt)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </UserLayout>
  );
}
