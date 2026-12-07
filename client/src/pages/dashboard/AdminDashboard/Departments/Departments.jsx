import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../components/AdminLayout';
import apiClient from '../../../../services/apiClient';
import DepartmentWorkspaceView from './components/DepartmentWorkspaceView';
import TeamWorkspaceView from './components/TeamWorkspaceView';
import {
  CountUpNumber,
  downloadCsv,
  getDisplayName,
  getInitials,
} from './utils/deptHelpers';
import './Departments.css';

export default function Departments() {
  const [departments, setDepartments] = useState([]);
  const [teams, setTeams] = useState([]);
  const [stats, setStats] = useState(null);
  const [hierarchy, setHierarchy] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Navigation State: Overview | Department Workspace | Team Workspace
  const [selectedDeptId, setSelectedDeptId] = useState(null);
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [centerMode, setCenterMode] = useState('departments'); // departments | teams | hierarchy | reports
  const [deptViewStyle, setDeptViewStyle] = useState('table'); // table | cards

  // Department Directory Controls
  const [deptSearch, setDeptSearch] = useState('');
  const [deptStatusFilter, setDeptStatusFilter] = useState('All');
  const [deptHealthFilter, setDeptHealthFilter] = useState('All');
  const [deptSort, setDeptSort] = useState('name-asc');
  const [deptPage, setDeptPage] = useState(1);
  const pageSize = 8;

  // All Teams Directory Controls
  const [teamSearch, setTeamSearch] = useState('');
  const [teamDeptFilter, setTeamDeptFilter] = useState('All');
  const [teamStatusFilter, setTeamStatusFilter] = useState('All');
  const [teamSort, setTeamSort] = useState('newest');
  const [teamPage, setTeamPage] = useState(1);

  // Modals
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deptForm, setDeptForm] = useState({
    name: '',
    code: '',
    description: '',
    manager: '',
    location: '',
    budget: 0,
    status: 'Active',
  });

  const [showCreateTeamModal, setShowCreateTeamModal] = useState(false);
  const [teamForm, setTeamForm] = useState({
    departmentId: '',
    name: '',
    code: '',
    focusArea: '',
    description: '',
    teamLead: '',
    capacity: 10,
    members: [],
  });

  const [managerModalDept, setManagerModalDept] = useState(null);
  const [selectedManagerId, setSelectedManagerId] = useState('');

  const [impactModal, setImpactModal] = useState(null); // { dept, impact }

  const flashSuccess = (msg) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 4000);
  };

  const loadOperationsData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [deptRes, statsRes, teamsRes, hierarchyRes, usersRes] = await Promise.all([
        apiClient.get('/admin/departments'),
        apiClient.get('/admin/departments/overview-stats'),
        apiClient.get('/admin/teams'),
        apiClient.get('/admin/departments/hierarchy'),
        apiClient.get('/users').catch(() => ({ data: { data: [] } })),
      ]);

      setDepartments(deptRes.data?.data || []);
      setStats(statsRes.data?.data || null);
      setTeams(teamsRes.data?.data || []);
      setHierarchy(hierarchyRes.data?.data || []);
      const rawUsers = usersRes.data?.data?.users || usersRes.data?.data || [];
      setEmployees(Array.isArray(rawUsers) ? rawUsers.filter((u) => u.role === 'employee') : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Department & Team Operations Center');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOperationsData();
  }, [loadOperationsData]);

  useEffect(() => {
    setDeptPage(1);
  }, [deptSearch, deptStatusFilter, deptHealthFilter, deptSort]);

  useEffect(() => {
    setTeamPage(1);
  }, [teamSearch, teamDeptFilter, teamStatusFilter, teamSort]);

  // Filtered & Sorted Departments
  const filteredDepartments = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    return departments
      .filter((d) => {
        if (deptStatusFilter !== 'All' && d.status !== deptStatusFilter) return false;
        if (deptHealthFilter === 'NeedsManager' && d.manager) return false;
        if (['Healthy', 'Attention', 'Critical'].includes(deptHealthFilter) && d.healthStatus !== deptHealthFilter) return false;
        if (q) {
          const mgrName = d.manager ? getDisplayName(d.manager).toLowerCase() : '';
          const hit =
            (d.name || '').toLowerCase().includes(q) ||
            (d.code || '').toLowerCase().includes(q) ||
            (d.description || '').toLowerCase().includes(q) ||
            mgrName.includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (deptSort === 'name-asc') return (a.name || '').localeCompare(b.name || '');
        if (deptSort === 'name-desc') return (b.name || '').localeCompare(a.name || '');
        if (deptSort === 'headcount-desc') return (b.totalEmployees || 0) - (a.totalEmployees || 0);
        if (deptSort === 'teams-desc') return (b.teamsCount || 0) - (a.teamsCount || 0);
        if (deptSort === 'health-asc') return (a.healthScore || 0) - (b.healthScore || 0);
        return 0;
      });
  }, [departments, deptSearch, deptStatusFilter, deptHealthFilter, deptSort]);

  const deptTotalPages = Math.max(1, Math.ceil(filteredDepartments.length / pageSize));
  const paginatedDepartments = useMemo(() => {
    const start = (deptPage - 1) * pageSize;
    return filteredDepartments.slice(start, start + pageSize);
  }, [filteredDepartments, deptPage]);

  // Filtered & Sorted Teams
  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teams
      .filter((t) => {
        if (teamDeptFilter !== 'All' && String(t.department?._id || t.department) !== teamDeptFilter) return false;
        if (teamStatusFilter !== 'All' && t.status !== teamStatusFilter) return false;
        if (q) {
          const leadName = t.teamLead ? getDisplayName(t.teamLead).toLowerCase() : '';
          const hit =
            (t.name || '').toLowerCase().includes(q) ||
            (t.code || '').toLowerCase().includes(q) ||
            (t.departmentName || '').toLowerCase().includes(q) ||
            leadName.includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (teamSort === 'name-asc') return (a.name || '').localeCompare(b.name || '');
        if (teamSort === 'members-desc') return (b.memberCount || 0) - (a.memberCount || 0);
        if (teamSort === 'productivity-desc') return (b.productivityRate || 0) - (a.productivityRate || 0);
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [teams, teamSearch, teamDeptFilter, teamStatusFilter, teamSort]);

  const teamTotalPages = Math.max(1, Math.ceil(filteredTeams.length / pageSize));
  const paginatedTeams = useMemo(() => {
    const start = (teamPage - 1) * pageSize;
    return filteredTeams.slice(start, start + pageSize);
  }, [filteredTeams, teamPage]);

  // Eligible employees for Create Team modal based on selected department
  const selectedTeamDeptObj = departments.find((d) => String(d._id) === String(teamForm.departmentId));
  const eligibleTeamEmployees = useMemo(() => {
    if (!selectedTeamDeptObj) return [];
    const targetName = String(selectedTeamDeptObj.name || '').trim().toLowerCase();
    return employees.filter((e) => {
      const eDept = String(e.jobDetails?.department || e.department || '').trim().toLowerCase();
      return !eDept || eDept === targetName;
    });
  }, [employees, selectedTeamDeptObj]);

  // Chart calculations (100% real data)
  const maxWorkforce = Math.max(1, ...departments.map((d) => d.totalEmployees || 0));
  const healthCounts = useMemo(() => {
    const healthy = departments.filter((d) => d.healthStatus === 'Healthy').length;
    const attention = departments.filter((d) => d.healthStatus === 'Attention').length;
    const critical = departments.filter((d) => d.healthStatus === 'Critical').length;
    return { healthy, attention, critical };
  }, [departments]);

  // Handlers
  const openCreateDeptModal = () => {
    setEditingDept(null);
    setDeptForm({ name: '', code: '', description: '', manager: '', location: '', budget: 0, status: 'Active' });
    setShowDeptModal(true);
  };

  const openEditDeptModal = (dept) => {
    setEditingDept(dept);
    setDeptForm({
      name: dept.name || '',
      code: dept.code || '',
      description: dept.description || '',
      manager: dept.manager?._id || dept.manager || '',
      location: dept.location || '',
      budget: dept.budget || 0,
      status: dept.status || 'Active',
    });
    setShowDeptModal(true);
  };

  const handleSaveDepartment = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      if (editingDept) {
        await apiClient.put(`/admin/departments/${editingDept._id}`, deptForm);
        flashSuccess(`Department "${deptForm.name}" updated`);
      } else {
        await apiClient.post('/admin/departments', deptForm);
        flashSuccess(`Department "${deptForm.name}" created`);
      }
      setShowDeptModal(false);
      loadOperationsData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save department');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenCreateTeamModal = () => {
    setTeamForm({
      departmentId: departments[0]?._id || '',
      name: '',
      code: '',
      focusArea: '',
      description: '',
      teamLead: '',
      capacity: 10,
      members: [],
    });
    setShowCreateTeamModal(true);
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.post('/admin/teams', teamForm);
      setShowCreateTeamModal(false);
      flashSuccess(`Team "${teamForm.name}" created successfully`);
      loadOperationsData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create team');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignManager = async (e) => {
    e.preventDefault();
    if (!managerModalDept) return;
    try {
      setBusy(true);
      await apiClient.post(`/admin/departments/${managerModalDept._id}/assign-head`, {
        managerId: selectedManagerId || null,
      });
      setManagerModalDept(null);
      flashSuccess(`Manager updated for ${managerModalDept.name}`);
      loadOperationsData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign manager');
    } finally {
      setBusy(false);
    }
  };

  const handlePrepareStatusToggle = async (dept) => {
    try {
      setBusy(true);
      const res = await apiClient.get(`/admin/departments/${dept._id}/impact`);
      setImpactModal({ dept, impact: res.data?.data });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to compute status impact');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (!impactModal?.dept) return;
    try {
      setBusy(true);
      await apiClient.patch(`/admin/departments/${impactModal.dept._id}/toggle-status`, {});
      flashSuccess(`Department "${impactModal.dept.name}" status updated`);
      setImpactModal(null);
      loadOperationsData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to toggle department status');
    } finally {
      setBusy(false);
    }
  };

  const handleExportDepartments = () => {
    downloadCsv(
      'departments-operations-report.csv',
      ['Code', 'Department', 'Status', 'Manager', 'Teams', 'Employees', 'Active Projects', 'Delayed Projects', 'Pending Tasks', 'Overdue Tasks', 'Productivity %', 'Health %'],
      filteredDepartments.map((d) => [
        d.code,
        d.name,
        d.status,
        d.manager ? getDisplayName(d.manager) : 'Vacant',
        d.teamsCount || 0,
        d.totalEmployees || 0,
        d.activeProjects || 0,
        d.delayedProjects || 0,
        d.pendingTasksCount || 0,
        d.overdueTasksCount || 0,
        d.productivityRate || 0,
        d.healthScore || 0,
      ])
    );
  };

  const handleExportTeams = () => {
    downloadCsv(
      'teams-operations-report.csv',
      ['Code', 'Team', 'Department', 'Status', 'Team Leader', 'Members', 'Capacity', 'Active Projects', 'Completed Tasks', 'Pending Tasks', 'Overdue Tasks', 'Productivity %'],
      filteredTeams.map((t) => [
        t.code,
        t.name,
        t.departmentName,
        t.status,
        t.teamLead ? getDisplayName(t.teamLead) : 'Vacant',
        t.memberCount || 0,
        t.capacity || 10,
        t.activeProjectsCount || 0,
        t.completedTasksCount || 0,
        t.pendingTasksCount || 0,
        t.overdueTasksCount || 0,
        t.productivityRate || 0,
      ])
    );
  };

  return (
    <AdminLayout>
      <div className="dto-shell">
        {/* Route Drill-Down 1: Team Workspace */}
        {selectedTeamId ? (
          <TeamWorkspaceView
            teamId={selectedTeamId}
            onBack={() => {
              setSelectedTeamId(null);
              loadOperationsData();
            }}
            onOpenDepartment={(dId) => {
              setSelectedTeamId(null);
              setSelectedDeptId(dId);
            }}
          />
        ) : selectedDeptId ? (
          /* Route Drill-Down 2: Department Workspace (12 Tabs) */
          <DepartmentWorkspaceView
            deptId={selectedDeptId}
            allDepartments={departments}
            onBack={() => {
              setSelectedDeptId(null);
              loadOperationsData();
            }}
            onOpenTeam={(tId) => setSelectedTeamId(tId)}
            onRefreshParent={loadOperationsData}
          />
        ) : (
          /* Operations Center Overview */
          <>
            <div className="dto-hero-header">
              <div>
                <span className="dto-eyebrow">
                  <span className="dto-live-dot" /> Enterprise Org Command
                </span>
                <h1 className="dto-hero-title">Department & Team Operations Center</h1>
                <p className="dto-hero-sub">
                  Govern company departments, multi-team hierarchies, leaders, workloads, deliverables, and performance from live CRM data.
                </p>
              </div>
              <div className="dto-hero-actions">
                <button type="button" className="dto-btn dto-btn-secondary" onClick={loadOperationsData} disabled={loading}>
                  Refresh
                </button>
                <button type="button" className="dto-btn dto-btn-secondary" onClick={centerMode === 'teams' ? handleExportTeams : handleExportDepartments}>
                  Export CSV
                </button>
                <button type="button" className="dto-btn dto-btn-indigo" onClick={handleOpenCreateTeamModal}>
                  + Create Team
                </button>
                <button type="button" className="dto-btn dto-btn-primary" onClick={openCreateDeptModal}>
                  + Create Department
                </button>
              </div>
            </div>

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

            {/* Compact 6-Card KPI Strip */}
            <div className="dto-kpi-grid">
              <div className="dto-kpi-card">
                <div className="dto-kpi-top">
                  <span className="dto-kpi-label">Departments</span>
                  <span className="dto-kpi-pill">Org</span>
                </div>
                <div className="dto-kpi-value"><CountUpNumber value={stats?.totalDepartments ?? departments.length} /></div>
                <span className="dto-kpi-sub">{stats?.activeDepartments ?? 0} active • {stats?.inactiveDepartments ?? 0} inactive</span>
              </div>

              <div className="dto-kpi-card">
                <div className="dto-kpi-top">
                  <span className="dto-kpi-label">Operational Teams</span>
                  <span className="dto-kpi-pill">Squads</span>
                </div>
                <div className="dto-kpi-value"><CountUpNumber value={stats?.totalTeams ?? teams.length} /></div>
                <span className="dto-kpi-sub">{stats?.activeTeams ?? 0} active • {stats?.teamAssignedEmployees ?? 0} assigned staff</span>
              </div>

              <div className="dto-kpi-card">
                <div className="dto-kpi-top">
                  <span className="dto-kpi-label">Workforce</span>
                  <span className="dto-kpi-pill">Staff</span>
                </div>
                <div className="dto-kpi-value"><CountUpNumber value={stats?.totalEmployees ?? employees.length} /></div>
                <span className="dto-kpi-sub">{stats?.unassignedEmployees ?? 0} without department</span>
              </div>

              <div className="dto-kpi-card">
                <div className="dto-kpi-top">
                  <span className="dto-kpi-label">Manager Coverage</span>
                  <span className="dto-kpi-pill">Heads</span>
                </div>
                <div className="dto-kpi-value">
                  <CountUpNumber value={Math.max(0, (stats?.activeDepartments ?? 0) - (stats?.departmentsWithoutManager ?? 0))} />
                </div>
                <span className="dto-kpi-sub" style={{ color: (stats?.departmentsWithoutManager || 0) > 0 ? '#b45309' : '#15803d' }}>
                  {stats?.departmentsWithoutManager ?? 0} manager vacancies
                </span>
              </div>

              <div className="dto-kpi-card">
                <div className="dto-kpi-top">
                  <span className="dto-kpi-label">Active Projects</span>
                  <span className="dto-kpi-pill">Delivery</span>
                </div>
                <div className="dto-kpi-value"><CountUpNumber value={stats?.activeProjectsCount ?? 0} /></div>
                <span className="dto-kpi-sub">{stats?.delayedProjectsCount ?? 0} delayed schedule</span>
              </div>

              <div className="dto-kpi-card">
                <div className="dto-kpi-top">
                  <span className="dto-kpi-label">Avg Productivity</span>
                  <span className="dto-kpi-pill">Tasks</span>
                </div>
                <div className="dto-kpi-value"><CountUpNumber value={stats?.avgProductivityRate ?? 0} suffix="%" /></div>
                <span className="dto-kpi-sub">{stats?.pendingTasksCount ?? 0} open • {stats?.overdueTasksCount ?? 0} overdue</span>
              </div>
            </div>

            {/* Real-Data Cross-Department Analytics Charts */}
            <div className="dto-charts-grid">
              <div className="dto-card">
                <div className="dto-card-header">
                  <div>
                    <h3 className="dto-card-title">Workforce & Team Footprint by Department</h3>
                    <p className="dto-card-sub">Live headcount, active teams, and task throughput across departments</p>
                  </div>
                </div>
                {departments.length === 0 ? (
                  <div className="dto-empty">No departments created yet.</div>
                ) : (
                  departments.slice(0, 7).map((d) => {
                    const pct = Math.max(4, Math.round(((d.totalEmployees || 0) / maxWorkforce) * 100));
                    return (
                      <div key={d._id} className="dto-bar-row">
                        <div className="dto-bar-meta">
                          <span>
                            <strong>{d.name}</strong> <span className="dto-code-chip">{d.code}</span>
                          </span>
                          <span style={{ color: '#475569' }}>
                            <strong>{d.totalEmployees}</strong> staff • {d.teamsCount || 0} teams • {d.productivityRate || 0}% prod.
                          </span>
                        </div>
                        <div className="dto-bar-track">
                          <div className="dto-bar-fill" style={{ width: `${pct}%`, background: d.manager ? '#ea580c' : '#d97706' }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="dto-card">
                <div className="dto-card-header">
                  <div>
                    <h3 className="dto-card-title">Organizational Health Snapshot</h3>
                    <p className="dto-card-sub">Governance readiness, task completion, and attention queues</p>
                  </div>
                </div>
                <div className="dto-stat-mini-grid" style={{ marginBottom: '0.9rem' }}>
                  <div className="dto-stat-mini">
                    <strong style={{ color: '#15803d' }}>{healthCounts.healthy}</strong>
                    <span>Healthy Depts</span>
                  </div>
                  <div className="dto-stat-mini">
                    <strong style={{ color: '#b45309' }}>{healthCounts.attention}</strong>
                    <span>Needs Attention</span>
                  </div>
                  <div className="dto-stat-mini">
                    <strong style={{ color: '#b91c1c' }}>{healthCounts.critical}</strong>
                    <span>Critical Health</span>
                  </div>
                </div>

                {[
                  { label: 'Departments with Assigned Manager', val: Math.max(0, departments.length - (stats?.departmentsWithoutManager || 0)), total: Math.max(1, departments.length), color: '#2563eb' },
                  { label: 'Task Completion Rate (All Depts)', val: stats?.completedTasksCount || 0, total: Math.max(1, (stats?.completedTasksCount || 0) + (stats?.pendingTasksCount || 0)), color: '#16a34a' },
                  { label: 'On-Schedule Projects', val: Math.max(0, (stats?.activeProjectsCount || 0) - (stats?.delayedProjectsCount || 0)), total: Math.max(1, stats?.activeProjectsCount || 1), color: '#ea580c' },
                ].map((metric) => {
                  const pct = Math.min(100, Math.round((metric.val / metric.total) * 100));
                  return (
                    <div key={metric.label} className="dto-bar-row">
                      <div className="dto-bar-meta">
                        <span>{metric.label}</span>
                        <strong>{pct}%</strong>
                      </div>
                      <div className="dto-bar-track">
                        <div className="dto-bar-fill" style={{ width: `${pct}%`, background: metric.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4 Center Modes */}
            <div className="dto-mode-tabs" role="tablist">
              <button type="button" role="tab" className={`dto-mode-tab ${centerMode === 'departments' ? 'active' : ''}`} onClick={() => setCenterMode('departments')}>
                Departments Directory ({departments.length})
              </button>
              <button type="button" role="tab" className={`dto-mode-tab ${centerMode === 'teams' ? 'active' : ''}`} onClick={() => setCenterMode('teams')}>
                All Teams ({teams.length})
              </button>
              <button type="button" role="tab" className={`dto-mode-tab ${centerMode === 'hierarchy' ? 'active' : ''}`} onClick={() => setCenterMode('hierarchy')}>
                Company Hierarchy Tree
              </button>
              <button type="button" role="tab" className={`dto-mode-tab ${centerMode === 'reports' ? 'active' : ''}`} onClick={() => setCenterMode('reports')}>
                Executive Reports
              </button>
            </div>

            {/* MODE 1: DEPARTMENTS DIRECTORY */}
            {centerMode === 'departments' && (
              <div className="dto-card">
                <div className="dto-toolbar">
                  <div className="dto-search-input-wrap">
                    <input
                      type="text"
                      placeholder="Search departments by name, code, or manager..."
                      value={deptSearch}
                      onChange={(e) => setDeptSearch(e.target.value)}
                    />
                  </div>
                  <div className="dto-filters-group">
                    <select className="dto-select" value={deptStatusFilter} onChange={(e) => setDeptStatusFilter(e.target.value)}>
                      <option value="All">All Statuses</option>
                      <option value="Active">Active Only</option>
                      <option value="Inactive">Inactive Only</option>
                    </select>
                    <select className="dto-select" value={deptHealthFilter} onChange={(e) => setDeptHealthFilter(e.target.value)}>
                      <option value="All">All Health States</option>
                      <option value="Healthy">Healthy</option>
                      <option value="Attention">Needs Attention</option>
                      <option value="Critical">Critical</option>
                      <option value="NeedsManager">Vacant Manager</option>
                    </select>
                    <select className="dto-select" value={deptSort} onChange={(e) => setDeptSort(e.target.value)}>
                      <option value="name-asc">Name (A-Z)</option>
                      <option value="name-desc">Name (Z-A)</option>
                      <option value="headcount-desc">Most Employees</option>
                      <option value="teams-desc">Most Teams</option>
                      <option value="health-asc">Lowest Health First</option>
                    </select>
                    <button
                      type="button"
                      className="dto-btn dto-btn-secondary dto-btn-sm"
                      onClick={() => setDeptViewStyle((s) => (s === 'table' ? 'cards' : 'table'))}
                    >
                      {deptViewStyle === 'table' ? 'Card View' : 'Table View'}
                    </button>
                  </div>
                </div>

                {loading && departments.length === 0 ? (
                  <div className="dto-empty">Loading departments...</div>
                ) : paginatedDepartments.length === 0 ? (
                  <div className="dto-empty">No departments match the current filters.</div>
                ) : deptViewStyle === 'table' ? (
                  <div className="dto-table-wrap">
                    <div className="dto-table-scroll">
                      <table className="dto-table">
                        <thead>
                          <tr>
                            <th>Department</th>
                            <th>Manager</th>
                            <th>Teams / Staff</th>
                            <th>Projects & Tasks</th>
                            <th>Health</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedDepartments.map((d) => (
                            <tr key={d._id}>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                                  <span className="dto-avatar">{getInitials(d.name)}</span>
                                  <div>
                                    <strong style={{ display: 'block', color: '#0f172a' }}>{d.name}</strong>
                                    <span className="dto-code-chip">{d.code}</span>
                                  </div>
                                </div>
                              </td>
                              <td>
                                {d.manager ? (
                                  <div>
                                    <strong style={{ display: 'block', fontSize: '0.82rem' }}>{getDisplayName(d.manager)}</strong>
                                    <span style={{ fontSize: '0.71rem', color: '#64748b' }}>{d.manager.email}</span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="dto-badge dto-badge-amber"
                                    style={{ border: 'none', cursor: 'pointer' }}
                                    onClick={() => {
                                      setManagerModalDept(d);
                                      setSelectedManagerId('');
                                    }}
                                  >
                                    Vacant — Assign Manager
                                  </button>
                                )}
                              </td>
                              <td>
                                <strong>{d.teamsCount || 0}</strong> teams • <strong>{d.totalEmployees || 0}</strong> staff
                                <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Attendance today: {d.attendanceRateToday || 0}%</div>
                              </td>
                              <td>
                                <strong>{d.activeProjects || 0}</strong> projects • <strong>{d.pendingTasksCount || 0}</strong> tasks
                                <div style={{ fontSize: '0.7rem', color: (d.overdueTasksCount || 0) > 0 ? '#b91c1c' : '#64748b' }}>
                                  {d.overdueTasksCount || 0} overdue • {d.productivityRate || 0}% done
                                </div>
                              </td>
                              <td>
                                <span className={`dto-badge ${d.healthStatus === 'Healthy' ? 'dto-badge-green' : d.healthStatus === 'Attention' ? 'dto-badge-amber' : 'dto-badge-red'}`}>
                                  {d.healthScore || 0}% {d.healthStatus}
                                </span>
                              </td>
                              <td>
                                <span className={`dto-badge ${d.status === 'Active' ? 'dto-badge-green' : 'dto-badge-slate'}`}>
                                  {d.status}
                                </span>
                              </td>
                              <td>
                                <div className="dto-actions-row">
                                  <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setSelectedDeptId(d._id)}>
                                    Open Workspace
                                  </button>
                                  <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => openEditDeptModal(d)}>
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className={`dto-btn dto-btn-sm ${d.status === 'Active' ? 'dto-btn-danger' : 'dto-btn-success'}`}
                                    onClick={() => handlePrepareStatusToggle(d)}
                                  >
                                    {d.status === 'Active' ? 'Deactivate' : 'Activate'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="dto-pagination">
                      <span>Showing {paginatedDepartments.length} of {filteredDepartments.length} departments (Page {deptPage} of {deptTotalPages})</span>
                      <div className="dto-actions-row">
                        <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" disabled={deptPage <= 1} onClick={() => setDeptPage((p) => p - 1)}>
                          Prev
                        </button>
                        <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" disabled={deptPage >= deptTotalPages} onClick={() => setDeptPage((p) => p + 1)}>
                          Next
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="dto-cards-grid">
                    {paginatedDepartments.map((d) => (
                      <div key={d._id} className="dto-entity-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <span className="dto-code-chip">{d.code}</span>
                            <h3 style={{ margin: '0.35rem 0 0', fontSize: '1.05rem', fontWeight: 700 }}>{d.name}</h3>
                          </div>
                          <span className={`dto-badge ${d.healthStatus === 'Healthy' ? 'dto-badge-green' : d.healthStatus === 'Attention' ? 'dto-badge-amber' : 'dto-badge-red'}`}>
                            {d.healthScore}% Health
                          </span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                          <strong>Manager:</strong> {d.manager ? getDisplayName(d.manager) : 'Vacant'}
                        </div>
                        <div className="dto-stat-mini-grid">
                          <div className="dto-stat-mini"><strong>{d.totalEmployees}</strong><span>Staff</span></div>
                          <div className="dto-stat-mini"><strong>{d.teamsCount || 0}</strong><span>Teams</span></div>
                          <div className="dto-stat-mini"><strong>{d.activeProjects}</strong><span>Projects</span></div>
                        </div>
                        <div className="dto-actions-row">
                          <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" style={{ flex: 1 }} onClick={() => setSelectedDeptId(d._id)}>
                            Open Workspace
                          </button>
                          <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => openEditDeptModal(d)}>
                            Edit
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* MODE 2: ALL TEAMS DIRECTORY */}
            {centerMode === 'teams' && (
              <div className="dto-card">
                <div className="dto-toolbar">
                  <div className="dto-search-input-wrap">
                    <input
                      type="text"
                      placeholder="Search teams by name, code, department, or leader..."
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                    />
                  </div>
                  <div className="dto-filters-group">
                    <select className="dto-select" value={teamDeptFilter} onChange={(e) => setTeamDeptFilter(e.target.value)}>
                      <option value="All">All Departments</option>
                      {departments.map((d) => (
                        <option key={d._id} value={d._id}>{d.name}</option>
                      ))}
                    </select>
                    <select className="dto-select" value={teamStatusFilter} onChange={(e) => setTeamStatusFilter(e.target.value)}>
                      <option value="All">All Statuses</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                    <select className="dto-select" value={teamSort} onChange={(e) => setTeamSort(e.target.value)}>
                      <option value="newest">Newest First</option>
                      <option value="name-asc">Name (A-Z)</option>
                      <option value="members-desc">Most Members</option>
                      <option value="productivity-desc">Highest Productivity</option>
                    </select>
                    <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={handleOpenCreateTeamModal}>
                      + Create Team
                    </button>
                  </div>
                </div>

                {paginatedTeams.length === 0 ? (
                  <div className="dto-empty">
                    <p>No teams found matching current filters.</p>
                    <button type="button" className="dto-btn dto-btn-primary" onClick={handleOpenCreateTeamModal}>Create New Team</button>
                  </div>
                ) : (
                  <div className="dto-table-wrap">
                    <div className="dto-table-scroll">
                      <table className="dto-table">
                        <thead>
                          <tr>
                            <th>Team</th>
                            <th>Department</th>
                            <th>Team Leader</th>
                            <th>Members / Capacity</th>
                            <th>Projects & Tasks</th>
                            <th>Productivity</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedTeams.map((t) => (
                            <tr key={t._id}>
                              <td>
                                <strong style={{ display: 'block', color: '#0f172a' }}>{t.name}</strong>
                                <span className="dto-code-chip">{t.code}</span>
                              </td>
                              <td>{t.departmentName}</td>
                              <td>{t.teamLead ? getDisplayName(t.teamLead) : <span className="dto-badge dto-badge-amber">Vacant</span>}</td>
                              <td><strong>{t.memberCount}</strong> / {t.capacity || 10}</td>
                              <td>
                                {t.activeProjectsCount} proj • {t.pendingTasksCount} open / {t.overdueTasksCount} overdue
                              </td>
                              <td><strong>{t.productivityRate}%</strong></td>
                              <td>
                                <span className={`dto-badge ${t.status === 'Active' ? 'dto-badge-green' : 'dto-badge-amber'}`}>{t.status}</span>
                              </td>
                              <td>
                                <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setSelectedTeamId(t._id)}>
                                  Open Team Workspace
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="dto-pagination">
                      <span>Showing {paginatedTeams.length} of {filteredTeams.length} teams (Page {teamPage} of {teamTotalPages})</span>
                      <div className="dto-actions-row">
                        <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" disabled={teamPage <= 1} onClick={() => setTeamPage((p) => p - 1)}>Prev</button>
                        <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" disabled={teamPage >= teamTotalPages} onClick={() => setTeamPage((p) => p + 1)}>Next</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* MODE 3: COMPANY HIERARCHY TREE */}
            {centerMode === 'hierarchy' && (
              <div className="dto-card">
                <div className="dto-card-header">
                  <div>
                    <h3 className="dto-card-title">Enterprise Organizational Hierarchy</h3>
                    <p className="dto-card-sub">Company → Departments → Managers → Teams → Team Leaders → Members</p>
                  </div>
                </div>
                {hierarchy.map((deptNode) => (
                  <div key={deptNode._id} className="dto-tree-dept">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div>
                        <span className="dto-code-chip">{deptNode.code}</span>{' '}
                        <strong style={{ fontSize: '1rem', marginLeft: 4 }}>{deptNode.name}</strong>
                        <span style={{ marginLeft: '0.6rem', fontSize: '0.78rem', color: '#64748b' }}>
                          Manager: {deptNode.manager ? getDisplayName(deptNode.manager) : 'Vacant'} • {deptNode.totalEmployees} staff
                        </span>
                      </div>
                      <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => setSelectedDeptId(deptNode._id)}>
                        Open Dept Workspace
                      </button>
                    </div>

                    <div className="dto-tree-teams">
                      {deptNode.teams.length === 0 ? (
                        <div className="dto-tree-team-node" style={{ color: '#64748b', fontSize: '0.8rem' }}>
                          No formal teams created in {deptNode.name}.
                        </div>
                      ) : (
                        deptNode.teams.map((t) => (
                          <div key={t._id} className="dto-tree-team-node">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                              <strong>{t.name}</strong>
                              <button type="button" className="dto-btn dto-btn-indigo dto-btn-sm" onClick={() => setSelectedTeamId(t._id)}>
                                Open
                              </button>
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#475569', marginBottom: '0.35rem' }}>
                              Leader: <strong>{t.teamLead ? getDisplayName(t.teamLead) : 'Vacant'}</strong>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                              {t.members.map((m) => (
                                <span key={m.user._id} className="dto-badge dto-badge-slate">
                                  {getDisplayName(m.user)}
                                </span>
                              ))}
                              {t.members.length === 0 && <span style={{ fontSize: '0.73rem', color: '#94a3b8' }}>No members</span>}
                            </div>
                          </div>
                        ))
                      )}
                      {deptNode.unassignedToTeam.length > 0 && (
                        <div className="dto-tree-team-node" style={{ borderStyle: 'dashed' }}>
                          <strong style={{ display: 'block', fontSize: '0.82rem', color: '#b45309', marginBottom: '0.35rem' }}>
                            Unassigned to a Team ({deptNode.unassignedToTeam.length})
                          </strong>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                            {deptNode.unassignedToTeam.slice(0, 8).map((u) => (
                              <span key={u._id} className="dto-badge dto-badge-amber">{getDisplayName(u)}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* MODE 4: EXECUTIVE REPORTS */}
            {centerMode === 'reports' && (
              <div className="dto-card">
                <div className="dto-card-header">
                  <div>
                    <h3 className="dto-card-title">Cross-Department & Team Performance Reports</h3>
                    <p className="dto-card-sub">Live metrics aggregated across MongoDB Departments, Teams, Projects, Tasks, and Targets</p>
                  </div>
                  <div className="dto-actions-row">
                    <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={handleExportDepartments}>
                      Export Departments CSV
                    </button>
                    <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={handleExportTeams}>
                      Export Teams CSV
                    </button>
                  </div>
                </div>
                <div className="dto-table-scroll">
                  <table className="dto-table">
                    <thead>
                      <tr>
                        <th>Department</th>
                        <th>Teams</th>
                        <th>Employees</th>
                        <th>Projects (Active/Delayed)</th>
                        <th>Tasks (Done/Overdue)</th>
                        <th>Attendance Today</th>
                        <th>Targets Avg</th>
                        <th>Health</th>
                      </tr>
                    </thead>
                    <tbody>
                      {departments.map((d) => (
                        <tr key={d._id}>
                          <td><strong>{d.name}</strong></td>
                          <td>{d.teamsCount || 0}</td>
                          <td>{d.totalEmployees || 0}</td>
                          <td>{d.activeProjects || 0} / {d.delayedProjects || 0}</td>
                          <td>{d.completedTasksCount || 0} / {d.overdueTasksCount || 0}</td>
                          <td>{d.attendanceRateToday || 0}%</td>
                          <td>{d.avgTargetProgress !== null && d.avgTargetProgress !== undefined ? `${d.avgTargetProgress}%` : '—'}</td>
                          <td><strong>{d.healthScore}% ({d.healthStatus})</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {/* MODAL: CREATE / EDIT DEPARTMENT */}
        {showDeptModal && (
          <div className="dto-modal-backdrop" onClick={() => setShowDeptModal(false)}>
            <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveDepartment}>
              <div className="dto-modal-header">
                <h3>{editingDept ? `Edit Department: ${editingDept.name}` : 'Create New Department'}</h3>
                <button type="button" className="dto-alert-close" onClick={() => setShowDeptModal(false)}>×</button>
              </div>
              <div className="dto-modal-body">
                <div className="dto-form-row">
                  <div className="dto-field">
                    <label>Department Name</label>
                    <input className="dto-input" required placeholder="e.g. Engineering" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} />
                  </div>
                  <div className="dto-field">
                    <label>Department Code</label>
                    <input className="dto-input" placeholder="e.g. ENG" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })} />
                  </div>
                </div>
                <div className="dto-form-row">
                  <div className="dto-field">
                    <label>Department Manager</label>
                    <select className="dto-select" value={deptForm.manager} onChange={(e) => setDeptForm({ ...deptForm, manager: e.target.value })}>
                      <option value="">-- Unassigned --</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>{getDisplayName(emp)} ({emp.designation || emp.email})</option>
                      ))}
                    </select>
                  </div>
                  <div className="dto-field">
                    <label>Status</label>
                    <select className="dto-select" value={deptForm.status} onChange={(e) => setDeptForm({ ...deptForm, status: e.target.value })}>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>
                <div className="dto-form-row">
                  <div className="dto-field">
                    <label>Office / Location</label>
                    <input className="dto-input" placeholder="e.g. Pune HQ" value={deptForm.location} onChange={(e) => setDeptForm({ ...deptForm, location: e.target.value })} />
                  </div>
                  <div className="dto-field">
                    <label>Budget</label>
                    <input className="dto-input" type="number" min="0" value={deptForm.budget} onChange={(e) => setDeptForm({ ...deptForm, budget: Number(e.target.value) })} />
                  </div>
                </div>
                <div className="dto-field">
                  <label>Description</label>
                  <textarea className="dto-textarea" rows="3" value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} />
                </div>
              </div>
              <div className="dto-modal-footer">
                <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowDeptModal(false)}>Cancel</button>
                <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>
                  {busy ? 'Saving...' : (editingDept ? 'Save Department' : 'Create Department')}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: CREATE TEAM (GLOBAL) */}
        {showCreateTeamModal && (
          <div className="dto-modal-backdrop" onClick={() => setShowCreateTeamModal(false)}>
            <form className="dto-modal dto-modal-lg" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateTeam}>
              <div className="dto-modal-header">
                <h3>Create Team inside Department</h3>
                <button type="button" className="dto-alert-close" onClick={() => setShowCreateTeamModal(false)}>×</button>
              </div>
              <div className="dto-modal-body">
                <div className="dto-form-row">
                  <div className="dto-field">
                    <label>Parent Department</label>
                    <select
                      className="dto-select"
                      required
                      value={teamForm.departmentId}
                      onChange={(e) => setTeamForm({ ...teamForm, departmentId: e.target.value, teamLead: '', members: [] })}
                    >
                      <option value="">-- Select Department --</option>
                      {departments.map((d) => (
                        <option key={d._id} value={d._id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="dto-field">
                    <label>Team Name</label>
                    <input className="dto-input" required placeholder="e.g. Platform Reliability" value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} />
                  </div>
                </div>
                <div className="dto-form-row">
                  <div className="dto-field">
                    <label>Team Code (Optional)</label>
                    <input className="dto-input" placeholder="Auto-generated if blank" value={teamForm.code} onChange={(e) => setTeamForm({ ...teamForm, code: e.target.value.toUpperCase() })} />
                  </div>
                  <div className="dto-field">
                    <label>Team Leader</label>
                    <select className="dto-select" value={teamForm.teamLead} onChange={(e) => setTeamForm({ ...teamForm, teamLead: e.target.value })}>
                      <option value="">-- Optional / Assign Later --</option>
                      {eligibleTeamEmployees.map((emp) => (
                        <option key={emp._id} value={emp._id}>{getDisplayName(emp)} ({emp.department || 'Unassigned'})</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="dto-form-row">
                  <div className="dto-field">
                    <label>Focus Area</label>
                    <input className="dto-input" placeholder="e.g. Enterprise CRM Delivery" value={teamForm.focusArea} onChange={(e) => setTeamForm({ ...teamForm, focusArea: e.target.value })} />
                  </div>
                  <div className="dto-field">
                    <label>Capacity</label>
                    <input className="dto-input" type="number" min="1" max="500" value={teamForm.capacity} onChange={(e) => setTeamForm({ ...teamForm, capacity: Number(e.target.value) })} />
                  </div>
                </div>
                <div className="dto-field">
                  <label>Initial Members ({teamForm.members.length} selected)</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', maxHeight: 130, overflowY: 'auto', padding: '0.4rem', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                    {eligibleTeamEmployees.map((emp) => {
                      const checked = teamForm.members.includes(emp._id);
                      return (
                        <label key={emp._id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.25rem 0.55rem', background: checked ? '#fff7ed' : '#f8fafc', border: `1px solid ${checked ? '#ea580c' : '#e2e8f0'}`, borderRadius: 7, fontSize: '0.75rem', cursor: 'pointer' }}>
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
                    })}
                  </div>
                </div>
              </div>
              <div className="dto-modal-footer">
                <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowCreateTeamModal(false)}>Cancel</button>
                <button type="submit" className="dto-btn dto-btn-primary" disabled={busy || !teamForm.departmentId}>Create Team</button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: ASSIGN MANAGER QUICKLY */}
        {managerModalDept && (
          <div className="dto-modal-backdrop" onClick={() => setManagerModalDept(null)}>
            <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAssignManager}>
              <div className="dto-modal-header">
                <h3>Assign Manager — {managerModalDept.name}</h3>
                <button type="button" className="dto-alert-close" onClick={() => setManagerModalDept(null)}>×</button>
              </div>
              <div className="dto-modal-body">
                <div className="dto-field">
                  <label>Select Employee</label>
                  <select className="dto-select" value={selectedManagerId} onChange={(e) => setSelectedManagerId(e.target.value)}>
                    <option value="">-- Unassigned --</option>
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>{getDisplayName(emp)} ({emp.department || 'Unassigned'})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="dto-modal-footer">
                <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setManagerModalDept(null)}>Cancel</button>
                <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Save Manager</button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: IMPACT CONFIRMATION BEFORE STATUS TOGGLE */}
        {impactModal && (
          <div className="dto-modal-backdrop" onClick={() => setImpactModal(null)}>
            <div className="dto-modal" onClick={(e) => e.stopPropagation()}>
              <div className="dto-modal-header">
                <h3>{impactModal.dept.status === 'Active' ? 'Deactivate' : 'Activate'} {impactModal.dept.name}?</h3>
                <button type="button" className="dto-alert-close" onClick={() => setImpactModal(null)}>×</button>
              </div>
              <div className="dto-modal-body">
                <div className="dto-alert dto-alert-warn" style={{ marginBottom: 0 }}>
                  <span>{impactModal.impact?.warningMessage}</span>
                </div>
                <div className="dto-stat-mini-grid">
                  <div className="dto-stat-mini"><strong>{impactModal.impact?.employeesCount || 0}</strong><span>Employees</span></div>
                  <div className="dto-stat-mini"><strong>{impactModal.impact?.activeProjectsCount || 0}</strong><span>Active Projects</span></div>
                  <div className="dto-stat-mini"><strong>{impactModal.impact?.pendingTasksCount || 0}</strong><span>Pending Tasks</span></div>
                </div>
              </div>
              <div className="dto-modal-footer">
                <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setImpactModal(null)}>Cancel</button>
                <button type="button" className="dto-btn dto-btn-danger" disabled={busy} onClick={handleConfirmStatusToggle}>
                  Confirm Status Change
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
