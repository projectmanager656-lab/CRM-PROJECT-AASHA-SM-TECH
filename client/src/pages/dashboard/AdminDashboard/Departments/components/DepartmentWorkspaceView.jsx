import { useCallback, useEffect, useMemo, useState } from 'react';
import apiClient from '../../../../../services/apiClient';
import {
  CountUpNumber,
  downloadCsv,
  formatDate,
  formatDateTime,
  getDisplayName,
  getInitials,
} from '../utils/deptHelpers';

const DEPT_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'people', label: 'People' },
  { id: 'teams', label: 'Teams' },
  { id: 'manager', label: 'Manager' },
  { id: 'workload', label: 'Workload' },
  { id: 'projects', label: 'Projects' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'goals', label: 'Goals & Performance' },
  { id: 'reports', label: 'Reports' },
  { id: 'history', label: 'Activity History' },
  { id: 'settings', label: 'Settings' },
];

export default function DepartmentWorkspaceView({
  deptId,
  allDepartments = [],
  onBack,
  onOpenTeam,
  onRefreshParent,
}) {
  const [ws, setWs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Tab search & filters
  const [peopleSearch, setPeopleSearch] = useState('');
  const [peopleTeamFilter, setPeopleTeamFilter] = useState('All');
  const [taskStatusFilter, setTaskStatusFilter] = useState('All');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('All');
  const [projectStatusFilter, setProjectStatusFilter] = useState('All');
  const [historyFilter, setHistoryFilter] = useState('All');

  // Modals
  const [showCreateTeamModal, setShowCreateTeamModal] = useState(false);
  const [teamForm, setTeamForm] = useState({
    name: '',
    code: '',
    focusArea: '',
    description: '',
    teamLead: '',
    capacity: 10,
    members: [],
  });

  const [showManagerModal, setShowManagerModal] = useState(false);
  const [selectedManagerId, setSelectedManagerId] = useState('');

  const [transferEmp, setTransferEmp] = useState(null);
  const [transferDeptName, setTransferDeptName] = useState('');

  const [assignToTeamEmp, setAssignToTeamEmp] = useState(null);
  const [assignTeamForm, setAssignTeamForm] = useState({ teamId: '', role: 'Member', allocationPct: 100 });

  const [showCreateProjectModal, setShowCreateProjectModal] = useState(false);
  const [projectForm, setProjectForm] = useState({ name: '', description: '', priority: 'Medium', dueDate: '', teamId: '' });

  const [showCreateTaskModal, setShowCreateTaskModal] = useState(false);
  const [taskForm, setTaskForm] = useState({ title: '', description: '', priority: 'Medium', dueDate: '', projectId: '', teamId: '', assignedTo: [] });

  const [showCreateTargetModal, setShowCreateTargetModal] = useState(false);
  const [targetForm, setTargetForm] = useState({
    title: '',
    category: 'Productivity',
    targetValue: 100,
    actualValue: 0,
    unit: 'Percentage',
    periodType: 'Quarterly',
    endDate: '',
    teamName: '',
  });

  const [settingsForm, setSettingsForm] = useState({
    name: '',
    code: '',
    description: '',
    location: '',
    budget: 0,
    status: 'Active',
  });
  const [impactInfo, setImpactInfo] = useState(null);

  const flashSuccess = (msg) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 4000);
  };

  const fetchWorkspace = useCallback(async () => {
    if (!deptId) return;
    try {
      setLoading(true);
      setError('');
      const res = await apiClient.get(`/admin/departments/${deptId}/workspace`);
      const payload = res.data?.data || null;
      setWs(payload);
      if (payload?.department) {
        setSelectedManagerId(payload.department.manager?._id || '');
        setSettingsForm({
          name: payload.department.name || '',
          code: payload.department.code || '',
          description: payload.department.description || '',
          location: payload.department.location || '',
          budget: payload.department.budget || 0,
          status: payload.department.status || 'Active',
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load department workspace');
    } finally {
      setLoading(false);
    }
  }, [deptId]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  const dept = ws?.department;
  const summary = ws?.summary || {};
  const employees = ws?.employees || [];
  const allActiveEmployees = ws?.allActiveEmployees || [];
  const employeesWithoutTeam = ws?.employeesWithoutTeam || [];
  const teams = ws?.teams || [];
  const projects = ws?.projects || [];
  const tasks = ws?.tasks || [];
  const targets = ws?.targets || [];
  const reviews = ws?.performanceReviews || [];
  const workload = ws?.workload || [];
  const leaves = ws?.leaves || [];
  const attendance = ws?.attendance || {};
  const upcomingDeadlines = ws?.upcomingDeadlines || [];
  const activityFeed = ws?.activityFeed || [];

  const filteredPeople = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    return employees.filter((emp) => {
      const name = getDisplayName(emp).toLowerCase();
      const email = (emp.email || '').toLowerCase();
      const desig = (emp.designation || emp.jobDetails?.designation || '').toLowerCase();
      if (q && !name.includes(q) && !email.includes(q) && !desig.includes(q)) return false;
      if (peopleTeamFilter === 'Unassigned') {
        return !emp.jobDetails?.team;
      }
      if (peopleTeamFilter !== 'All') {
        const teamObj = teams.find((t) => String(t._id) === peopleTeamFilter);
        return teamObj ? (teamObj.members || []).some((m) => String(m.user?._id || m.user) === String(emp._id)) : true;
      }
      return true;
    });
  }, [employees, peopleSearch, peopleTeamFilter, teams]);

  const filteredProjects = useMemo(() => {
    if (projectStatusFilter === 'All') return projects;
    if (projectStatusFilter === 'Delayed') {
      return projects.filter(
        (p) => p.health === 'Delayed' || (!['Completed', 'Cancelled'].includes(p.status) && p.dueDate && new Date(p.dueDate) < new Date())
      );
    }
    return projects.filter((p) => p.status === projectStatusFilter);
  }, [projects, projectStatusFilter]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (taskStatusFilter === 'Overdue') {
        return !['Completed', 'Cancelled'].includes(t.status) && t.dueDate && new Date(t.dueDate) < new Date();
      }
      if (taskStatusFilter !== 'All' && t.status !== taskStatusFilter) return false;
      if (taskPriorityFilter !== 'All' && t.priority !== taskPriorityFilter) return false;
      return true;
    });
  }, [tasks, taskStatusFilter, taskPriorityFilter]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'All') return activityFeed;
    return activityFeed.filter((item) => item.source.toLowerCase().includes(historyFilter.toLowerCase()));
  }, [activityFeed, historyFilter]);

  // Handlers
  const handleCreateTeam = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.post('/admin/teams', {
        ...teamForm,
        departmentId: dept._id,
        departmentName: dept.name,
      });
      setShowCreateTeamModal(false);
      setTeamForm({ name: '', code: '', focusArea: '', description: '', teamLead: '', capacity: 10, members: [] });
      flashSuccess(`Team "${teamForm.name}" created inside ${dept.name}`);
      fetchWorkspace();
      onRefreshParent?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create team');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignManager = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/departments/${dept._id}/assign-head`, {
        managerId: selectedManagerId || null,
      });
      setShowManagerModal(false);
      flashSuccess('Department Manager updated');
      fetchWorkspace();
      onRefreshParent?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign manager');
    } finally {
      setBusy(false);
    }
  };

  const handleTransferEmployee = async (e) => {
    e.preventDefault();
    if (!transferEmp || !transferDeptName) return;
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/departments/${dept._id}/transfer-employee`, {
        employeeId: transferEmp._id,
        newDepartmentName: transferDeptName,
      });
      setTransferEmp(null);
      flashSuccess(`${getDisplayName(transferEmp)} transferred to ${transferDeptName}`);
      fetchWorkspace();
      onRefreshParent?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to transfer employee');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignEmployeeToTeam = async (e) => {
    e.preventDefault();
    if (!assignToTeamEmp || !assignTeamForm.teamId) return;
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/teams/${assignTeamForm.teamId}/members`, {
        userId: assignToTeamEmp._id,
        role: assignTeamForm.role,
        allocationPct: assignTeamForm.allocationPct,
      });
      setAssignToTeamEmp(null);
      flashSuccess(`${getDisplayName(assignToTeamEmp)} added to team`);
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add employee to team');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/departments/${dept._id}/projects`, projectForm);
      setShowCreateProjectModal(false);
      setProjectForm({ name: '', description: '', priority: 'Medium', dueDate: '', teamId: '' });
      flashSuccess('Project created in department');
      fetchWorkspace();
      onRefreshParent?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create project');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/departments/${dept._id}/tasks`, taskForm);
      setShowCreateTaskModal(false);
      setTaskForm({ title: '', description: '', priority: 'Medium', dueDate: '', projectId: '', teamId: '', assignedTo: [] });
      flashSuccess('Task created and assigned');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create task');
    } finally {
      setBusy(false);
    }
  };

  const handleTaskStatusChange = async (taskId, nextStatus) => {
    try {
      await apiClient.patch(`/tasks/${taskId}/status`, { status: nextStatus });
      flashSuccess(`Task status updated to ${nextStatus}`);
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update task');
    }
  };

  const handleLeaveDecision = async (leaveId, status) => {
    try {
      setBusy(true);
      await apiClient.post(`/admin/departments/leave-action/${leaveId}`, { status });
      flashSuccess(`Leave request ${status}`);
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to process leave request');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTarget = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      await apiClient.post(`/admin/departments/${dept._id}/targets`, targetForm);
      setShowCreateTargetModal(false);
      setTargetForm({
        title: '',
        category: 'Productivity',
        targetValue: 100,
        actualValue: 0,
        unit: 'Percentage',
        periodType: 'Quarterly',
        endDate: '',
        teamName: '',
      });
      flashSuccess('Department goal created');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create target');
    } finally {
      setBusy(false);
    }
  };

  const handleRecalculateTarget = async (targetId) => {
    try {
      await apiClient.post(`/targets/${targetId}/recalculate`);
      flashSuccess('Target recalculated from live CRM data');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to recalculate target');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      await apiClient.put(`/admin/departments/${dept._id}`, settingsForm);
      flashSuccess('Department settings updated');
      fetchWorkspace();
      onRefreshParent?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update department');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckImpactAndToggle = async () => {
    try {
      setBusy(true);
      const impactRes = await apiClient.get(`/admin/departments/${dept._id}/impact`);
      setImpactInfo(impactRes.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to calculate impact');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    try {
      setBusy(true);
      await apiClient.patch(`/admin/departments/${dept._id}/toggle-status`, {});
      setImpactInfo(null);
      flashSuccess(`Department status toggled`);
      fetchWorkspace();
      onRefreshParent?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to toggle status');
    } finally {
      setBusy(false);
    }
  };

  const handleExportDepartmentCsv = () => {
    downloadCsv(
      `${(dept?.code || dept?.name || 'department').toLowerCase()}-operations-report.csv`,
      ['Employee', 'Email', 'Designation', 'Teams', 'Allocation %', 'Tasks Total', 'Completed', 'Pending', 'Overdue', 'Logged Hours', 'Workload'],
      workload.map((w) => [
        w.name,
        w.email,
        w.designation,
        (w.teams || []).map((t) => t.teamName).join('; ') || 'No Team',
        w.allocationPct,
        w.totalTasks,
        w.completedTasks,
        w.pendingTasks,
        w.overdueTasks,
        w.loggedHours,
        w.workloadScore,
      ])
    );
  };

  if (loading && !ws) {
    return <div className="dto-card dto-empty">Loading Department Workspace...</div>;
  }

  if (!dept) {
    return (
      <div className="dto-card dto-empty">
        <p>{error || 'Department not found.'}</p>
        <button type="button" className="dto-btn dto-btn-secondary" onClick={onBack}>← Back to Departments</button>
      </div>
    );
  }

  const maxTrend = Math.max(1, ...(attendance.trend14Days || []).map((d) => d.total));

  return (
    <div className="dto-pane">
      {error && (
        <div className="dto-alert dto-alert-error">
          <span>{error}</span>
          <button type="button" className="dto-alert-close" onClick={() => setError('')}>×</button>
        </div>
      )}
      {success && (
        <div className="dto-alert dto-alert-success">
          <span>{success}</span>
          <button type="button" className="dto-alert-close" onClick={() => setSuccess('')}>×</button>
        </div>
      )}

      {/* Workspace Sticky Header */}
      <div className="dto-ws-header">
        <div className="dto-ws-top-row">
          <div>
            <div className="dto-actions-row" style={{ marginBottom: '0.4rem' }}>
              <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={onBack}>
                ← All Departments
              </button>
              <span className="dto-code-chip">{dept.code}</span>
              <span className={`dto-badge ${dept.status === 'Active' ? 'dto-badge-green' : 'dto-badge-amber'}`}>
                {dept.status}
              </span>
              <span className={`dto-badge ${summary.healthStatus === 'Healthy' ? 'dto-badge-green' : summary.healthStatus === 'Attention' ? 'dto-badge-amber' : 'dto-badge-red'}`}>
                Health: {summary.healthScore || 0}% ({summary.healthStatus || 'Healthy'})
              </span>
            </div>
            <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>{dept.name}</h2>
            <p style={{ margin: '0.18rem 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              {dept.description || 'Department operational workspace'}
              {' • '}
              Manager: <strong>{dept.manager ? getDisplayName(dept.manager) : 'Vacant'}</strong>
            </p>
          </div>

          <div className="dto-actions-row">
            <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => setShowManagerModal(true)}>
              {dept.manager ? 'Change Manager' : 'Assign Manager'}
            </button>
            <button type="button" className="dto-btn dto-btn-indigo dto-btn-sm" onClick={() => setShowCreateTeamModal(true)}>
              + Create Team
            </button>
            <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setShowCreateTaskModal(true)}>
              + Assign Task
            </button>
          </div>
        </div>

        {/* 12 Department Workspace Tabs */}
        <div className="dto-ws-tabs" role="tablist">
          {DEPT_TABS.map((tab) => {
            const count =
              tab.id === 'people'
                ? employees.length
                : tab.id === 'teams'
                  ? teams.length
                  : tab.id === 'projects'
                    ? projects.length
                    : tab.id === 'tasks'
                      ? tasks.length
                      : null;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`dto-ws-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span>{tab.label}</span>
                {count !== null && <span className="dto-ws-tab-count">{count}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="dto-pane">
          <div className="dto-kpi-grid">
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Workforce</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.totalEmployees} /></div>
              <span className="dto-kpi-sub">{summary.activeEmployees} active • {summary.employeesWithoutTeamCount} without team</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Teams</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.teamsCount} /></div>
              <span className="dto-kpi-sub">{summary.activeTeamsCount} active teams</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Projects</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.activeProjectsCount} /></div>
              <span className="dto-kpi-sub">{summary.completedProjectsCount} completed • {summary.delayedProjectsCount} delayed</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Tasks Pending</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.pendingTasksCount} /></div>
              <span className="dto-kpi-sub">{summary.overdueTasksCount} overdue • {summary.taskCompletionRate}% done</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Attendance Today</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.attendanceToday?.attendanceRate} suffix="%" /></div>
              <span className="dto-kpi-sub">{summary.attendanceToday?.present || 0} present • {summary.pendingLeavesCount} pending leaves</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Dept Health</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.healthScore} suffix="%" /></div>
              <span className="dto-kpi-sub">{summary.targetsCount} goals • Rating {summary.avgRating ? `${summary.avgRating}/5` : 'N/A'}</span>
            </div>
          </div>

          <div className="dto-two-col">
            {/* Operational Alerts & Health Breakdown */}
            <div className="dto-card">
              <div className="dto-card-header">
                <div>
                  <h3 className="dto-card-title">Department Health & Alerts</h3>
                  <p className="dto-card-sub">Live diagnostic indicators computed from department records</p>
                </div>
              </div>

              {!dept.manager && (
                <div className="dto-alert dto-alert-warn">
                  <span>Manager position is vacant. Assign a Department Manager for clear accountability.</span>
                  <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setShowManagerModal(true)}>Assign</button>
                </div>
              )}
              {summary.employeesWithoutTeamCount > 0 && (
                <div className="dto-alert dto-alert-warn">
                  <span>{summary.employeesWithoutTeamCount} department employee(s) are not yet assigned to a Team.</span>
                  <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => setActiveTab('people')}>Assign</button>
                </div>
              )}

              {[
                { label: 'Manager Coverage', pct: summary.healthBreakdown?.hasManager ? 100 : 0, color: '#2563eb' },
                { label: 'Team Allocation Coverage', pct: summary.healthBreakdown?.teamCoveragePct || 0, color: '#7c3aed' },
                { label: 'On-Time Task SLA', pct: summary.healthBreakdown?.onTimeTaskPct || 100, color: '#16a34a' },
                { label: 'Project Schedule Health', pct: summary.healthBreakdown?.projectHealthPct || 100, color: '#ea580c' },
              ].map((row) => (
                <div key={row.label} className="dto-bar-row">
                  <div className="dto-bar-meta">
                    <span>{row.label}</span>
                    <strong>{row.pct}%</strong>
                  </div>
                  <div className="dto-bar-track">
                    <div className="dto-bar-fill" style={{ width: `${row.pct}%`, background: row.color }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Upcoming Deadlines & Recent Activity */}
            <div className="dto-card">
              <div className="dto-card-header">
                <div>
                  <h3 className="dto-card-title">Upcoming Deadlines & Milestones</h3>
                  <p className="dto-card-sub">Active projects, tasks, and goals due within 30 days</p>
                </div>
              </div>
              {upcomingDeadlines.length === 0 ? (
                <div className="dto-empty">No upcoming or overdue deadlines in this department.</div>
              ) : (
                upcomingDeadlines.slice(0, 6).map((item) => (
                  <div key={`${item.type}-${item.id}`} className="dto-timeline-item">
                    <span className="dto-timeline-dot" style={{ background: item.isOverdue ? '#dc2626' : '#2563eb' }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <strong style={{ fontSize: '0.82rem' }}>{item.title}</strong>
                        <span className={`dto-badge ${item.isOverdue ? 'dto-badge-red' : 'dto-badge-slate'}`}>
                          {item.type} • {formatDate(item.dueDate)}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                        Owner: {item.ownerName} • Status: {item.status}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. PEOPLE */}
      {activeTab === 'people' && (
        <div className="dto-card dto-pane">
          <div className="dto-toolbar">
            <div className="dto-search-input-wrap">
              <input
                type="text"
                placeholder="Search department employees by name, email, designation..."
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
              />
            </div>
            <div className="dto-filters-group">
              <select className="dto-select" value={peopleTeamFilter} onChange={(e) => setPeopleTeamFilter(e.target.value)}>
                <option value="All">All Teams</option>
                <option value="Unassigned">No Team Assigned ({employeesWithoutTeam.length})</option>
                {teams.map((t) => (
                  <option key={t._id} value={t._id}>{t.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="dto-table-scroll">
            <table className="dto-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Designation</th>
                  <th>Assigned Team</th>
                  <th>Reporting Manager</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPeople.length === 0 ? (
                  <tr><td colSpan="6" className="dto-empty">No employees found matching criteria.</td></tr>
                ) : (
                  filteredPeople.map((emp) => {
                    const name = getDisplayName(emp);
                    const memberTeams = teams.filter((t) => (t.members || []).some((m) => String(m.user?._id || m.user) === String(emp._id)));
                    return (
                      <tr key={emp._id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <span className="dto-avatar">{getInitials(name)}</span>
                            <div>
                              <strong style={{ display: 'block', color: '#0f172a' }}>{name}</strong>
                              <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{emp.email}</span>
                            </div>
                          </div>
                        </td>
                        <td>{emp.designation || emp.jobDetails?.designation || 'Employee'}</td>
                        <td>
                          {memberTeams.length > 0 ? (
                            memberTeams.map((t) => (
                              <button
                                key={t._id}
                                type="button"
                                className="dto-badge dto-badge-blue"
                                style={{ border: 'none', cursor: 'pointer', marginRight: 4 }}
                                onClick={() => onOpenTeam(t._id)}
                              >
                                {t.name}
                              </button>
                            ))
                          ) : (
                            <span className="dto-badge dto-badge-amber">Unassigned</span>
                          )}
                        </td>
                        <td>{emp.jobDetails?.reportingManager || (dept.manager ? getDisplayName(dept.manager) : '—')}</td>
                        <td>
                          <span className={`dto-badge ${emp.isActive !== false ? 'dto-badge-green' : 'dto-badge-slate'}`}>
                            {emp.employmentStatus || (emp.isActive ? 'Active' : 'Inactive')}
                          </span>
                        </td>
                        <td>
                          <div className="dto-actions-row">
                            <button
                              type="button"
                              className="dto-btn dto-btn-indigo dto-btn-sm"
                              onClick={() => {
                                setAssignToTeamEmp(emp);
                                setAssignTeamForm({ teamId: teams[0]?._id || '', role: 'Member', allocationPct: 100 });
                              }}
                            >
                              Add to Team
                            </button>
                            <button
                              type="button"
                              className="dto-btn dto-btn-secondary dto-btn-sm"
                              onClick={() => {
                                setTransferEmp(emp);
                                setTransferDeptName('');
                              }}
                            >
                              Transfer Dept
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. TEAMS */}
      {activeTab === 'teams' && (
        <div className="dto-pane">
          <div className="dto-card-header" style={{ marginBottom: '1rem' }}>
            <div>
              <h3 className="dto-card-title">Teams inside {dept.name} ({teams.length})</h3>
              <p className="dto-card-sub">Create teams, assign Team Leaders, manage allocations, and open dedicated Team Workspaces</p>
            </div>
            <button type="button" className="dto-btn dto-btn-primary btn-sm" onClick={() => setShowCreateTeamModal(true)}>
              + Create Team
            </button>
          </div>

          {teams.length === 0 ? (
            <div className="dto-card dto-empty">
              <p>No teams created inside {dept.name} yet.</p>
              <button type="button" className="dto-btn dto-btn-primary" onClick={() => setShowCreateTeamModal(true)}>
                Create First Team in {dept.name}
              </button>
            </div>
          ) : (
            <div className="dto-cards-grid">
              {teams.map((t) => (
                <div key={t._id} className="dto-entity-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div>
                      <span className="dto-code-chip">{t.code}</span>
                      <h4 style={{ margin: '0.35rem 0 0', fontSize: '1.05rem', fontWeight: 700 }}>{t.name}</h4>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        {t.focusArea || t.description || `${dept.name} operational team`}
                      </span>
                    </div>
                    <span className={`dto-badge ${t.status === 'Active' ? 'dto-badge-green' : 'dto-badge-amber'}`}>
                      {t.status}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                    <strong>Team Leader:</strong>{' '}
                    {t.teamLead ? getDisplayName(t.teamLead) : <span style={{ color: '#b45309' }}>Vacant</span>}
                  </div>

                  <div className="dto-stat-mini-grid">
                    <div className="dto-stat-mini">
                      <strong>{t.memberCount}/{t.capacity || 10}</strong>
                      <span>Members</span>
                    </div>
                    <div className="dto-stat-mini">
                      <strong>{t.activeProjectsCount}</strong>
                      <span>Projects</span>
                    </div>
                    <div className="dto-stat-mini">
                      <strong>{t.productivityRate}%</strong>
                      <span>Productivity</span>
                    </div>
                  </div>

                  <div className="dto-actions-row" style={{ marginTop: 'auto' }}>
                    <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" style={{ flex: 1 }} onClick={() => onOpenTeam(t._id)}>
                      Open Team Workspace →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. MANAGER */}
      {activeTab === 'manager' && (
        <div className="dto-two-col dto-pane">
          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Department Manager</h3>
                <p className="dto-card-sub">Single point of operational leadership for {dept.name}</p>
              </div>
              <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setShowManagerModal(true)}>
                {dept.manager ? 'Change Manager' : 'Assign Manager'}
              </button>
            </div>
            {dept.manager ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1rem' }}>
                  <div className="dto-avatar" style={{ width: 52, height: 52, fontSize: '1.05rem' }}>
                    {getInitials(getDisplayName(dept.manager))}
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1.08rem' }}>{getDisplayName(dept.manager)}</h4>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      {dept.manager.designation || 'Department Manager'} • {dept.manager.email}
                    </div>
                    {dept.manager.phone && <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{dept.manager.phone}</div>}
                  </div>
                </div>
                <div className="dto-stat-mini-grid">
                  <div className="dto-stat-mini"><strong>{employees.length}</strong><span>Staff Supervised</span></div>
                  <div className="dto-stat-mini"><strong>{teams.length}</strong><span>Teams Led</span></div>
                  <div className="dto-stat-mini"><strong>{projects.length}</strong><span>Dept Projects</span></div>
                </div>
              </div>
            ) : (
              <div className="dto-empty">
                <p>This department currently has a manager vacancy.</p>
                <button type="button" className="dto-btn dto-btn-primary" onClick={() => setShowManagerModal(true)}>
                  Assign Department Manager
                </button>
              </div>
            )}
          </div>

          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Team Leaders Under Department ({teams.filter((t) => t.teamLead).length})</h3>
                <p className="dto-card-sub">Escalation and reporting hierarchy across teams</p>
              </div>
            </div>
            {teams.length === 0 ? (
              <div className="dto-empty">No teams created yet.</div>
            ) : (
              teams.map((t) => (
                <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0', borderBottom: '1px solid #f1f5f9' }}>
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.85rem' }}>{t.name}</strong>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Lead: {t.teamLead ? getDisplayName(t.teamLead) : 'Vacant'} • {t.memberCount} members
                    </span>
                  </div>
                  <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => onOpenTeam(t._id)}>
                    Team Workspace
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 5. WORKLOAD */}
      {activeTab === 'workload' && (
        <div className="dto-card dto-pane">
          <div className="dto-card-header">
            <div>
              <h3 className="dto-card-title">Workforce Utilization & Task Workload</h3>
              <p className="dto-card-sub">Real-time distribution across active employees in {dept.name}</p>
            </div>
          </div>
          <div className="dto-table-scroll">
            <table className="dto-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Teams</th>
                  <th>Allocation</th>
                  <th>Open Tasks</th>
                  <th>Completed</th>
                  <th>Overdue</th>
                  <th>Logged Hours</th>
                  <th>Workload Status</th>
                </tr>
              </thead>
              <tbody>
                {workload.length === 0 ? (
                  <tr><td colSpan="8" className="dto-empty">No employees in this department yet.</td></tr>
                ) : (
                  workload.map((w) => (
                    <tr key={w._id}>
                      <td>
                        <strong style={{ display: 'block', color: '#0f172a' }}>{w.name}</strong>
                        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{w.designation}</span>
                      </td>
                      <td>{(w.teams || []).map((t) => t.teamName).join(', ') || 'Unassigned'}</td>
                      <td><strong>{w.allocationPct}%</strong></td>
                      <td>{w.pendingTasks}</td>
                      <td>{w.completedTasks}</td>
                      <td style={{ color: w.overdueTasks > 0 ? '#b91c1c' : '#334155', fontWeight: w.overdueTasks > 0 ? 700 : 400 }}>{w.overdueTasks}</td>
                      <td>{w.loggedHours}h</td>
                      <td>
                        <span className={`dto-badge ${w.workloadScore === 'High' ? 'dto-badge-red' : w.workloadScore === 'Medium' ? 'dto-badge-amber' : 'dto-badge-green'}`}>
                          {w.workloadScore} Load
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. PROJECTS */}
      {activeTab === 'projects' && (
        <div className="dto-card dto-pane">
          <div className="dto-toolbar">
            <div className="dto-filters-group">
              <select className="dto-select" value={projectStatusFilter} onChange={(e) => setProjectStatusFilter(e.target.value)}>
                <option value="All">All Projects ({projects.length})</option>
                <option value="Active">Active</option>
                <option value="Planning">Planning</option>
                <option value="Completed">Completed</option>
                <option value="Delayed">Delayed</option>
              </select>
            </div>
            <button type="button" className="dto-btn dto-btn-primary btn-sm" onClick={() => setShowCreateProjectModal(true)}>
              + Create Department Project
            </button>
          </div>
          <div className="dto-table-scroll">
            <table className="dto-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Assigned Team</th>
                  <th>Status</th>
                  <th>Health</th>
                  <th>Progress</th>
                  <th>Due Date</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.length === 0 ? (
                  <tr><td colSpan="6" className="dto-empty">No matching projects in {dept.name}.</td></tr>
                ) : (
                  filteredProjects.map((p) => (
                    <tr key={p._id}>
                      <td>
                        <strong style={{ display: 'block', color: '#0f172a' }}>{p.name}</strong>
                        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{p.projectId || 'Project'} • Priority: {p.priority}</span>
                      </td>
                      <td>
                        {p.teamId?._id ? (
                          <button type="button" className="dto-badge dto-badge-blue" style={{ border: 'none', cursor: 'pointer' }} onClick={() => onOpenTeam(p.teamId._id)}>
                            {p.teamId.name || p.teamName}
                          </button>
                        ) : (
                          p.teamName || <span className="dto-badge dto-badge-slate">Department-Wide</span>
                        )}
                      </td>
                      <td><span className="dto-badge dto-badge-blue">{p.status}</span></td>
                      <td>
                        <span className={`dto-badge ${p.health === 'Delayed' ? 'dto-badge-red' : p.health === 'At Risk' ? 'dto-badge-amber' : 'dto-badge-green'}`}>
                          {p.health || 'On Track'}
                        </span>
                      </td>
                      <td style={{ minWidth: 130 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <div className="dto-bar-track" style={{ flex: 1 }}>
                            <div className="dto-bar-fill" style={{ width: `${p.progress || 0}%`, background: '#ea580c' }} />
                          </div>
                          <span>{p.progress || 0}%</span>
                        </div>
                      </td>
                      <td>{formatDate(p.dueDate)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. TASKS */}
      {activeTab === 'tasks' && (
        <div className="dto-card dto-pane">
          <div className="dto-toolbar">
            <div className="dto-filters-group">
              <select className="dto-select" value={taskStatusFilter} onChange={(e) => setTaskStatusFilter(e.target.value)}>
                <option value="All">All Statuses ({tasks.length})</option>
                <option value="To Do">To Do</option>
                <option value="In Progress">In Progress</option>
                <option value="In Review">In Review</option>
                <option value="Completed">Completed</option>
                <option value="Blocked">Blocked</option>
                <option value="Overdue">Overdue Only</option>
              </select>
              <select className="dto-select" value={taskPriorityFilter} onChange={(e) => setTaskPriorityFilter(e.target.value)}>
                <option value="All">All Priorities</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
            <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setShowCreateTaskModal(true)}>
              + Create & Assign Task
            </button>
          </div>
          <div className="dto-table-scroll">
            <table className="dto-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Team / Project</th>
                  <th>Assigned To</th>
                  <th>Priority</th>
                  <th>Due Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr><td colSpan="6" className="dto-empty">No matching tasks found.</td></tr>
                ) : (
                  filteredTasks.map((t) => {
                    const isOverdue = !['Completed', 'Cancelled'].includes(t.status) && t.dueDate && new Date(t.dueDate) < new Date();
                    return (
                      <tr key={t._id}>
                        <td>
                          <strong style={{ display: 'block', color: '#0f172a' }}>{t.title}</strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{t.taskId || 'Task'}</span>
                        </td>
                        <td>{t.teamName || t.projectId?.name || 'Department'}</td>
                        <td>{t.assignedToName || (Array.isArray(t.assignedTo) ? t.assignedTo.map(getDisplayName).join(', ') : 'Unassigned') || 'Unassigned'}</td>
                        <td><span className={`dto-badge ${['Critical', 'Urgent', 'High'].includes(t.priority) ? 'dto-badge-red' : 'dto-badge-slate'}`}>{t.priority}</span></td>
                        <td style={{ color: isOverdue ? '#b91c1c' : '#334155', fontWeight: isOverdue ? 700 : 400 }}>
                          {formatDate(t.dueDate)} {isOverdue ? '(Overdue)' : ''}
                        </td>
                        <td>
                          <select
                            className="dto-select"
                            style={{ padding: '0.28rem 0.45rem', fontSize: '0.74rem' }}
                            value={t.status}
                            onChange={(e) => handleTaskStatusChange(t._id, e.target.value)}
                          >
                            <option value="To Do">To Do</option>
                            <option value="In Progress">In Progress</option>
                            <option value="In Review">In Review</option>
                            <option value="Completed">Completed</option>
                            <option value="Blocked">Blocked</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 8. ATTENDANCE */}
      {activeTab === 'attendance' && (
        <div className="dto-pane">
          <div className="dto-kpi-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            <div className="dto-kpi-card"><span className="dto-kpi-label">Present Today</span><div className="dto-kpi-value">{attendance.stats?.present || 0}</div></div>
            <div className="dto-kpi-card"><span className="dto-kpi-label">Late</span><div className="dto-kpi-value">{attendance.stats?.late || 0}</div></div>
            <div className="dto-kpi-card"><span className="dto-kpi-label">Half Day</span><div className="dto-kpi-value">{attendance.stats?.halfDay || 0}</div></div>
            <div className="dto-kpi-card"><span className="dto-kpi-label">Not Checked In</span><div className="dto-kpi-value">{attendance.stats?.absent || 0}</div></div>
          </div>

          <div className="dto-two-col">
            <div className="dto-card">
              <div className="dto-card-header">
                <div>
                  <h3 className="dto-card-title">14-Day Attendance Activity</h3>
                  <p className="dto-card-sub">Daily check-in count across {dept.name} employees</p>
                </div>
              </div>
              <div className="dto-trend-bars">
                {(attendance.trend14Days || []).map((day) => {
                  const pct = Math.round((day.total / maxTrend) * 100);
                  return (
                    <div key={day.date} className="dto-trend-col" title={`${day.date}: ${day.total} check-ins`}>
                      <span style={{ fontSize: '0.65rem', color: '#64748b' }}>{day.total || ''}</span>
                      <div className="dto-trend-bar" style={{ height: `${Math.max(4, pct)}%` }} />
                      <span style={{ fontSize: '0.62rem', color: '#94a3b8' }}>{day.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="dto-card">
              <div className="dto-card-header">
                <div>
                  <h3 className="dto-card-title">Leave Requests ({leaves.length})</h3>
                  <p className="dto-card-sub">Review & approve pending department leave requests</p>
                </div>
              </div>
              {leaves.length === 0 ? (
                <div className="dto-empty">No leave requests for this department.</div>
              ) : (
                leaves.slice(0, 8).map((l) => (
                  <div key={l._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0', borderBottom: '1px solid #f1f5f9', gap: '0.5rem' }}>
                    <div>
                      <strong style={{ fontSize: '0.82rem' }}>{l.user ? getDisplayName(l.user) : 'Employee'}</strong>
                      <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                        {l.leaveType || l.type || 'Leave'} • {formatDate(l.startDate)} – {formatDate(l.endDate)}
                      </div>
                    </div>
                    {l.status === 'Pending' ? (
                      <div className="dto-actions-row">
                        <button type="button" className="dto-btn dto-btn-success dto-btn-sm" disabled={busy} onClick={() => handleLeaveDecision(l._id, 'Approved')}>Approve</button>
                        <button type="button" className="dto-btn dto-btn-danger dto-btn-sm" disabled={busy} onClick={() => handleLeaveDecision(l._id, 'Rejected')}>Reject</button>
                      </div>
                    ) : (
                      <span className={`dto-badge ${l.status === 'Approved' ? 'dto-badge-green' : 'dto-badge-red'}`}>{l.status}</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 9. GOALS & PERFORMANCE */}
      {activeTab === 'goals' && (
        <div className="dto-two-col dto-pane">
          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Department Goals & Targets ({targets.length})</h3>
                <p className="dto-card-sub">Connected directly to CRM Targets engine</p>
              </div>
              <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setShowCreateTargetModal(true)}>
                + Create Target
              </button>
            </div>
            {targets.length === 0 ? (
              <div className="dto-empty">No department targets created yet.</div>
            ) : (
              targets.map((tg) => (
                <div key={tg._id} style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: 10, marginBottom: '0.65rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', gap: '0.5rem' }}>
                    <strong>{tg.title}</strong>
                    <div className="dto-actions-row">
                      <span className={`dto-badge ${tg.healthCondition === 'Behind' ? 'dto-badge-red' : tg.healthCondition === 'At Risk' ? 'dto-badge-amber' : 'dto-badge-green'}`}>
                        {tg.healthCondition || tg.status}
                      </span>
                      <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => handleRecalculateTarget(tg._id)}>
                        Recalculate
                      </button>
                    </div>
                  </div>
                  <div className="dto-bar-track">
                    <div className="dto-bar-fill" style={{ width: `${Math.min(100, tg.achievementRate || 0)}%`, background: '#ea580c' }} />
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.35rem' }}>
                    {tg.actualValue}/{tg.targetValue} {tg.unit} ({tg.achievementRate || 0}%) • {tg.periodType} {tg.teamName ? `• Team: ${tg.teamName}` : ''}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Employee Performance Reviews ({reviews.length})</h3>
                <p className="dto-card-sub">Average Rating: <strong>{summary.avgRating ? `${summary.avgRating}/5` : 'N/A'}</strong></p>
              </div>
            </div>
            {reviews.length === 0 ? (
              <div className="dto-empty">No performance reviews recorded for {dept.name} employees yet.</div>
            ) : (
              reviews.map((r) => (
                <div key={r._id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.6rem 0', borderBottom: '1px solid #f1f5f9' }}>
                  <div>
                    <strong style={{ fontSize: '0.84rem' }}>{r.user ? getDisplayName(r.user) : 'Employee'}</strong>
                    <div style={{ fontSize: '0.73rem', color: '#64748b' }}>{r.reviewCycle || r.reviewPeriod}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong style={{ color: '#ea580c' }}>{r.overallRating}/5</strong>
                    <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{r.status}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 10. REPORTS */}
      {activeTab === 'reports' && (
        <div className="dto-card dto-pane">
          <div className="dto-card-header">
            <div>
              <h3 className="dto-card-title">{dept.name} Operations & Team Productivity Report</h3>
              <p className="dto-card-sub">Export comprehensive department workforce, team, and SLA report</p>
            </div>
            <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={handleExportDepartmentCsv}>
              Export CSV Report
            </button>
          </div>
          <h4 style={{ fontSize: '0.88rem', margin: '0 0 0.65rem' }}>Team Productivity Breakdown</h4>
          <div className="dto-table-scroll">
            <table className="dto-table">
              <thead>
                <tr>
                  <th>Team</th>
                  <th>Leader</th>
                  <th>Members</th>
                  <th>Projects</th>
                  <th>Completed / Total Tasks</th>
                  <th>Overdue</th>
                  <th>Productivity</th>
                </tr>
              </thead>
              <tbody>
                {teams.length === 0 ? (
                  <tr><td colSpan="7" className="dto-empty">No teams to summarize yet.</td></tr>
                ) : (
                  teams.map((t) => (
                    <tr key={t._id}>
                      <td><strong>{t.name}</strong> <span className="dto-code-chip">{t.code}</span></td>
                      <td>{t.teamLead ? getDisplayName(t.teamLead) : 'Vacant'}</td>
                      <td>{t.memberCount}</td>
                      <td>{t.projectsCount}</td>
                      <td>{t.completedTasksCount} / {t.tasksCount}</td>
                      <td>{t.overdueTasksCount}</td>
                      <td><strong>{t.productivityRate}%</strong></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 11. ACTIVITY HISTORY */}
      {activeTab === 'history' && (
        <div className="dto-card dto-pane">
          <div className="dto-card-header">
            <div>
              <h3 className="dto-card-title">Department Activity & Audit Trail ({filteredHistory.length})</h3>
              <p className="dto-card-sub">Unified feed of department governance, HR transfers, manager changes, and team events</p>
            </div>
            <select className="dto-select" value={historyFilter} onChange={(e) => setHistoryFilter(e.target.value)}>
              <option value="All">All Events</option>
              <option value="Audit">Governance Audit</option>
              <option value="Transfer">HR Transfers</option>
              <option value="Team">Team Events</option>
            </select>
          </div>
          {filteredHistory.length === 0 ? (
            <div className="dto-empty">No activity logs found for this filter.</div>
          ) : (
            filteredHistory.map((item) => (
              <div key={item.id} className="dto-timeline-item">
                <span className="dto-timeline-dot" />
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <strong style={{ fontSize: '0.83rem' }}>{item.action} — {item.title}</strong>
                    <span className="dto-badge dto-badge-slate">{item.source}</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: 2 }}>{item.details}</div>
                  <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: 2 }}>
                    By {item.actor || 'System'} • {formatDateTime(item.timestamp)}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 12. SETTINGS */}
      {activeTab === 'settings' && (
        <div className="dto-two-col dto-pane">
          <form className="dto-card" onSubmit={handleSaveSettings}>
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Department Settings</h3>
                <p className="dto-card-sub">Update department name, code, location, budget, and description</p>
              </div>
            </div>
            <div className="dto-form-row">
              <div className="dto-field">
                <label>Department Name</label>
                <input className="dto-input" required value={settingsForm.name} onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })} />
              </div>
              <div className="dto-field">
                <label>Department Code</label>
                <input className="dto-input" value={settingsForm.code} onChange={(e) => setSettingsForm({ ...settingsForm, code: e.target.value.toUpperCase() })} />
              </div>
            </div>
            <div className="dto-form-row" style={{ marginTop: '0.7rem' }}>
              <div className="dto-field">
                <label>Work Location / Office</label>
                <input className="dto-input" value={settingsForm.location} onChange={(e) => setSettingsForm({ ...settingsForm, location: e.target.value })} />
              </div>
              <div className="dto-field">
                <label>Annual Budget</label>
                <input className="dto-input" type="number" min="0" value={settingsForm.budget} onChange={(e) => setSettingsForm({ ...settingsForm, budget: Number(e.target.value) })} />
              </div>
            </div>
            <div className="dto-field" style={{ marginTop: '0.7rem' }}>
              <label>Description</label>
              <textarea className="dto-textarea" rows="3" value={settingsForm.description} onChange={(e) => setSettingsForm({ ...settingsForm, description: e.target.value })} />
            </div>
            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>
                {busy ? 'Saving...' : 'Save Department Settings'}
              </button>
            </div>
          </form>

          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Operational Status & Impact Control</h3>
                <p className="dto-card-sub">Run pre-change impact assessment before activating or deactivating {dept.name}</p>
              </div>
            </div>
            <p style={{ fontSize: '0.84rem', color: '#475569' }}>
              Current Status: <strong style={{ color: dept.status === 'Active' ? '#166534' : '#92400e' }}>{dept.status}</strong>
            </p>
            <button type="button" className={`dto-btn ${dept.status === 'Active' ? 'dto-btn-danger' : 'dto-btn-success'}`} disabled={busy} onClick={handleCheckImpactAndToggle}>
              {dept.status === 'Active' ? 'Deactivate Department...' : 'Activate Department'}
            </button>

            {impactInfo && (
              <div className="dto-alert dto-alert-warn" style={{ flexDirection: 'column', alignItems: 'flex-start', marginTop: '1rem' }}>
                <strong>Impact Level: {impactInfo.impactLevel}</strong>
                <span>{impactInfo.warningMessage}</span>
                <div className="dto-actions-row" style={{ marginTop: '0.5rem' }}>
                  <button type="button" className="dto-btn dto-btn-danger dto-btn-sm" disabled={busy} onClick={handleConfirmToggleStatus}>
                    Confirm Status Change
                  </button>
                  <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => setImpactInfo(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* WORKSPACE MODALS */}
      {showCreateTeamModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowCreateTeamModal(false)}>
          <form className="dto-modal dto-modal-lg" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateTeam}>
            <div className="dto-modal-header">
              <h3>Create Team inside {dept.name}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowCreateTeamModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Team Name</label>
                  <input className="dto-input" required placeholder="e.g. Core Backend Squad" value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} />
                </div>
                <div className="dto-field">
                  <label>Team Code (Optional — auto-generated if empty)</label>
                  <input className="dto-input" placeholder="e.g. CBS-01" value={teamForm.code} onChange={(e) => setTeamForm({ ...teamForm, code: e.target.value.toUpperCase() })} />
                </div>
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Team Leader (Department Employees)</label>
                  <select className="dto-select" value={teamForm.teamLead} onChange={(e) => setTeamForm({ ...teamForm, teamLead: e.target.value })}>
                    <option value="">-- Select Team Leader (Optional) --</option>
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>{getDisplayName(emp)} ({emp.designation || emp.email})</option>
                    ))}
                  </select>
                </div>
                <div className="dto-field">
                  <label>Team Capacity</label>
                  <input className="dto-input" type="number" min="1" max="500" value={teamForm.capacity} onChange={(e) => setTeamForm({ ...teamForm, capacity: Number(e.target.value) })} />
                </div>
              </div>
              <div className="dto-field">
                <label>Focus Area</label>
                <input className="dto-input" placeholder="e.g. API Delivery, Enterprise Sales, Payroll Audit" value={teamForm.focusArea} onChange={(e) => setTeamForm({ ...teamForm, focusArea: e.target.value })} />
              </div>
              <div className="dto-field">
                <label>Initial Team Members ({teamForm.members.length} selected)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', maxHeight: 140, overflowY: 'auto', padding: '0.4rem', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                  {employees.length === 0 ? (
                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>No employees in {dept.name} yet.</span>
                  ) : (
                    employees.map((emp) => {
                      const checked = teamForm.members.includes(emp._id);
                      return (
                        <label key={emp._id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.25rem 0.55rem', background: checked ? '#fff7ed' : '#f8fafc', border: `1px solid ${checked ? '#ea580c' : '#e2e8f0'}`, borderRadius: 7, fontSize: '0.76rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setTeamForm((prev) => ({
                                ...prev,
                                members: checked ? prev.members.filter((id) => id !== emp._id) : [...prev.members, emp._id],
                              }))
                            }
                          />
                          <span>{getDisplayName(emp)}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
              <div className="dto-field">
                <label>Description</label>
                <textarea className="dto-textarea" rows="2" value={teamForm.description} onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })} />
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowCreateTeamModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Create Team</button>
            </div>
          </form>
        </div>
      )}

      {showManagerModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowManagerModal(false)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAssignManager}>
            <div className="dto-modal-header">
              <h3>Assign Department Manager — {dept.name}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowManagerModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Select Manager (selecting an external employee automatically transfers them to {dept.name})</label>
                <select className="dto-select" value={selectedManagerId} onChange={(e) => setSelectedManagerId(e.target.value)}>
                  <option value="">-- Unassign / Vacant --</option>
                  {allActiveEmployees.map((emp) => (
                    <option key={emp._id} value={emp._id}>
                      {getDisplayName(emp)} — {emp.designation || 'Employee'} ({emp.department || 'Unassigned'})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowManagerModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Save Manager</button>
            </div>
          </form>
        </div>
      )}

      {transferEmp && (
        <div className="dto-modal-backdrop" onClick={() => setTransferEmp(null)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleTransferEmployee}>
            <div className="dto-modal-header">
              <h3>Transfer {getDisplayName(transferEmp)}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setTransferEmp(null)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Target Department</label>
                <select className="dto-select" required value={transferDeptName} onChange={(e) => setTransferDeptName(e.target.value)}>
                  <option value="">-- Select target department --</option>
                  {allDepartments
                    .filter((d) => d.name !== dept.name)
                    .map((d) => (
                      <option key={d._id} value={d.name}>{d.name}</option>
                    ))}
                </select>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setTransferEmp(null)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Transfer Employee</button>
            </div>
          </form>
        </div>
      )}

      {assignToTeamEmp && (
        <div className="dto-modal-backdrop" onClick={() => setAssignToTeamEmp(null)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAssignEmployeeToTeam}>
            <div className="dto-modal-header">
              <h3>Add {getDisplayName(assignToTeamEmp)} to Team</h3>
              <button type="button" className="dto-alert-close" onClick={() => setAssignToTeamEmp(null)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Team inside {dept.name}</label>
                <select className="dto-select" required value={assignTeamForm.teamId} onChange={(e) => setAssignTeamForm({ ...assignTeamForm, teamId: e.target.value })}>
                  <option value="">-- Select team --</option>
                  {teams.map((t) => (
                    <option key={t._id} value={t._id}>{t.name} ({t.code})</option>
                  ))}
                </select>
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Team Role</label>
                  <input className="dto-input" value={assignTeamForm.role} onChange={(e) => setAssignTeamForm({ ...assignTeamForm, role: e.target.value })} />
                </div>
                <div className="dto-field">
                  <label>Allocation %</label>
                  <input className="dto-input" type="number" min="10" max="100" value={assignTeamForm.allocationPct} onChange={(e) => setAssignTeamForm({ ...assignTeamForm, allocationPct: Number(e.target.value) })} />
                </div>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setAssignToTeamEmp(null)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy || !assignTeamForm.teamId}>Assign to Team</button>
            </div>
          </form>
        </div>
      )}

      {showCreateProjectModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowCreateProjectModal(false)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateProject}>
            <div className="dto-modal-header">
              <h3>Create Project in {dept.name}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowCreateProjectModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Project Name</label>
                <input className="dto-input" required value={projectForm.name} onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })} />
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Assign to Team (Optional)</label>
                  <select className="dto-select" value={projectForm.teamId} onChange={(e) => setProjectForm({ ...projectForm, teamId: e.target.value })}>
                    <option value="">Department-Wide</option>
                    {teams.map((t) => (
                      <option key={t._id} value={t._id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div className="dto-field">
                  <label>Priority</label>
                  <select className="dto-select" value={projectForm.priority} onChange={(e) => setProjectForm({ ...projectForm, priority: e.target.value })}>
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div className="dto-field">
                <label>Due Date</label>
                <input className="dto-input" type="date" value={projectForm.dueDate} onChange={(e) => setProjectForm({ ...projectForm, dueDate: e.target.value })} />
              </div>
              <div className="dto-field">
                <label>Description</label>
                <textarea className="dto-textarea" rows="3" value={projectForm.description} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} />
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowCreateProjectModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Create Project</button>
            </div>
          </form>
        </div>
      )}

      {showCreateTaskModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowCreateTaskModal(false)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateTask}>
            <div className="dto-modal-header">
              <h3>Create & Assign Task in {dept.name}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowCreateTaskModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Task Title</label>
                <input className="dto-input" required value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} />
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Assign to Team (Optional)</label>
                  <select className="dto-select" value={taskForm.teamId} onChange={(e) => setTaskForm({ ...taskForm, teamId: e.target.value })}>
                    <option value="">None (Department/Individual)</option>
                    {teams.map((t) => (
                      <option key={t._id} value={t._id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div className="dto-field">
                  <label>Link Project (Optional)</label>
                  <select className="dto-select" value={taskForm.projectId} onChange={(e) => setTaskForm({ ...taskForm, projectId: e.target.value })}>
                    <option value="">None</option>
                    {projects.map((p) => (
                      <option key={p._id} value={p._id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Priority</label>
                  <select className="dto-select" value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}>
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
                <div className="dto-field">
                  <label>Due Date</label>
                  <input className="dto-input" type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })} />
                </div>
              </div>
              <div className="dto-field">
                <label>Assign Employee(s)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', maxHeight: 110, overflowY: 'auto' }}>
                  {employees.map((emp) => {
                    const checked = taskForm.assignedTo.includes(emp._id);
                    return (
                      <label key={emp._id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.25rem 0.5rem', background: checked ? '#fff7ed' : '#f8fafc', border: `1px solid ${checked ? '#ea580c' : '#e2e8f0'}`, borderRadius: 7, fontSize: '0.75rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setTaskForm((prev) => ({
                              ...prev,
                              assignedTo: checked ? prev.assignedTo.filter((id) => id !== emp._id) : [...prev.assignedTo, emp._id],
                            }))
                          }
                        />
                        <span>{getDisplayName(emp)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowCreateTaskModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Create Task</button>
            </div>
          </form>
        </div>
      )}

      {showCreateTargetModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowCreateTargetModal(false)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateTarget}>
            <div className="dto-modal-header">
              <h3>Create Department Goal — {dept.name}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowCreateTargetModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Goal Title</label>
                <input className="dto-input" required value={targetForm.title} onChange={(e) => setTargetForm({ ...targetForm, title: e.target.value })} />
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Category</label>
                  <select className="dto-select" value={targetForm.category} onChange={(e) => setTargetForm({ ...targetForm, category: e.target.value })}>
                    <option value="Productivity">Productivity</option>
                    <option value="Task Completion">Task Completion</option>
                    <option value="Project Delivery">Project Delivery</option>
                    <option value="Sales Revenue">Sales Revenue</option>
                    <option value="Lead Conversion">Lead Conversion</option>
                    <option value="Quality KPI">Quality KPI</option>
                  </select>
                </div>
                <div className="dto-field">
                  <label>Scope (Department or Team)</label>
                  <select className="dto-select" value={targetForm.teamName} onChange={(e) => setTargetForm({ ...targetForm, teamName: e.target.value })}>
                    <option value="">Entire {dept.name} Department</option>
                    {teams.map((t) => (
                      <option key={t._id} value={t.name}>{t.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Target Value</label>
                  <input className="dto-input" type="number" min="1" required value={targetForm.targetValue} onChange={(e) => setTargetForm({ ...targetForm, targetValue: Number(e.target.value) })} />
                </div>
                <div className="dto-field">
                  <label>Current Actual</label>
                  <input className="dto-input" type="number" min="0" value={targetForm.actualValue} onChange={(e) => setTargetForm({ ...targetForm, actualValue: Number(e.target.value) })} />
                </div>
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Unit</label>
                  <select className="dto-select" value={targetForm.unit} onChange={(e) => setTargetForm({ ...targetForm, unit: e.target.value })}>
                    <option value="Percentage">Percentage</option>
                    <option value="Count">Count</option>
                    <option value="INR">INR</option>
                    <option value="Deals">Deals</option>
                    <option value="Leads">Leads</option>
                    <option value="Hours">Hours</option>
                  </select>
                </div>
                <div className="dto-field">
                  <label>Period & Due Date</label>
                  <input className="dto-input" type="date" value={targetForm.endDate} onChange={(e) => setTargetForm({ ...targetForm, endDate: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowCreateTargetModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Create Goal</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
