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

const TEAM_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'members', label: 'Members' },
  { id: 'leader', label: 'Leader' },
  { id: 'projects', label: 'Projects' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'workload', label: 'Workload' },
  { id: 'performance', label: 'Performance' },
  { id: 'reports', label: 'Reports' },
  { id: 'settings', label: 'Settings' },
];

export default function TeamWorkspaceView({ teamId, onBack, onOpenDepartment }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Filters inside Team Workspace
  const [memberSearch, setMemberSearch] = useState('');
  const [taskFilterStatus, setTaskFilterStatus] = useState('All');
  const [taskFilterPriority, setTaskFilterPriority] = useState('All');
  const [taskFilterAssignee, setTaskFilterAssignee] = useState('All');

  // Modals state
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [addMemberForm, setAddMemberForm] = useState({ userId: '', role: 'Member', allocationPct: 100 });

  const [editingMember, setEditingMember] = useState(null);
  const [memberRoleForm, setMemberRoleForm] = useState({ role: 'Member', allocationPct: 100 });

  const [transferringMember, setTransferringMember] = useState(null);
  const [transferForm, setTransferForm] = useState({ targetTeamId: '', role: 'Member', transferDepartment: false });

  const [showLeaderModal, setShowLeaderModal] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState('');

  const [showAssignProjectModal, setShowAssignProjectModal] = useState(false);
  const [projectMode, setProjectMode] = useState('existing');
  const [projectForm, setProjectForm] = useState({
    projectId: '',
    name: '',
    description: '',
    priority: 'Medium',
    dueDate: '',
  });

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskMode, setTaskMode] = useState('new');
  const [taskForm, setTaskForm] = useState({
    taskId: '',
    title: '',
    description: '',
    priority: 'Medium',
    dueDate: '',
    projectId: '',
    assignedTo: [],
    estimatedEffort: 4,
  });

  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalForm, setGoalForm] = useState({
    goalId: '',
    title: '',
    description: '',
    targetValue: 100,
    currentValue: 0,
    unit: '%',
    dueDate: '',
  });

  const [settingsForm, setSettingsForm] = useState({
    name: '',
    code: '',
    description: '',
    focusArea: '',
    capacity: 10,
    status: 'Active',
  });

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const flashSuccess = (msg) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 4000);
  };

  const fetchWorkspace = useCallback(async () => {
    if (!teamId) return;
    try {
      setLoading(true);
      setError('');
      const res = await apiClient.get(`/admin/teams/${teamId}/workspace`);
      const payload = res.data?.data || null;
      setData(payload);
      if (payload?.team) {
        setSettingsForm({
          name: payload.team.name || '',
          code: payload.team.code || '',
          description: payload.team.description || '',
          focusArea: payload.team.focusArea || '',
          capacity: payload.team.capacity || 10,
          status: payload.team.status || 'Active',
        });
        setSelectedLeadId(payload.team.teamLead?._id || '');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load team workspace');
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  const team = data?.team;
  const summary = data?.summary || {};
  const members = data?.members || [];
  const eligibleEmployees = data?.eligibleEmployees || [];
  const deptEmployees = data?.deptEmployees || [];
  const otherTeams = data?.otherTeams || [];
  const projects = data?.projects || [];
  const unassignedDeptProjects = data?.unassignedDeptProjects || [];
  const tasks = data?.tasks || [];
  const unassignedDeptTasks = data?.unassignedDeptTasks || [];
  const targets = data?.targets || [];
  const reviews = data?.reviews || [];
  const history = data?.history || [];

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (m.teamRole || '').toLowerCase().includes(q) ||
        (m.designation || '').toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (taskFilterStatus !== 'All' && t.status !== taskFilterStatus) return false;
      if (taskFilterPriority !== 'All' && t.priority !== taskFilterPriority) return false;
      if (taskFilterAssignee !== 'All') {
        const list = Array.isArray(t.assignedTo) ? t.assignedTo : [t.assignedTo];
        if (!list.some((a) => String(a?._id || a) === String(taskFilterAssignee))) return false;
      }
      return true;
    });
  }, [tasks, taskFilterStatus, taskFilterPriority, taskFilterAssignee]);

  // Actions
  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!addMemberForm.userId) return;
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/teams/${teamId}/members`, addMemberForm);
      setShowAddMemberModal(false);
      setAddMemberForm({ userId: '', role: 'Member', allocationPct: 100 });
      flashSuccess('Member added to team successfully');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add team member');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateMember = async (e) => {
    e.preventDefault();
    if (!editingMember) return;
    try {
      setBusy(true);
      setError('');
      await apiClient.patch(`/admin/teams/${teamId}/members/${editingMember._id}`, memberRoleForm);
      setEditingMember(null);
      flashSuccess('Member role and allocation updated');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update member');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (member) => {
    if (!window.confirm(`Remove ${member.name} from ${team?.name}?`)) return;
    try {
      setBusy(true);
      setError('');
      await apiClient.delete(`/admin/teams/${teamId}/members/${member._id}`);
      flashSuccess(`${member.name} removed from team`);
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove member');
    } finally {
      setBusy(false);
    }
  };

  const handleTransferMember = async (e) => {
    e.preventDefault();
    if (!transferringMember || !transferForm.targetTeamId) return;
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/teams/${teamId}/transfer-member`, {
        employeeId: transferringMember._id,
        ...transferForm,
      });
      setTransferringMember(null);
      flashSuccess(`${transferringMember.name} transferred cleanly`);
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to transfer member');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateLeader = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.patch(`/admin/teams/${teamId}`, { teamLead: selectedLeadId || null });
      setShowLeaderModal(false);
      flashSuccess('Team Leader updated successfully');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign team leader');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignProject = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/teams/${teamId}/assign-project`, {
        createNew: projectMode === 'new',
        ...projectForm,
      });
      setShowAssignProjectModal(false);
      setProjectForm({ projectId: '', name: '', description: '', priority: 'Medium', dueDate: '' });
      flashSuccess('Project linked to team successfully');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign project');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignTask = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/teams/${teamId}/assign-task`, {
        createNew: taskMode === 'new',
        ...taskForm,
      });
      setShowTaskModal(false);
      setTaskForm({
        taskId: '',
        title: '',
        description: '',
        priority: 'Medium',
        dueDate: '',
        projectId: '',
        assignedTo: [],
        estimatedEffort: 4,
      });
      flashSuccess('Task assigned to team successfully');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign task');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickTaskStatus = async (taskId, nextStatus) => {
    try {
      setError('');
      await apiClient.patch(`/tasks/${taskId}/status`, { status: nextStatus });
      flashSuccess(`Task marked as ${nextStatus}`);
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update task status');
    }
  };

  const handleSaveGoal = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.post(`/admin/teams/${teamId}/goals`, goalForm);
      setShowGoalModal(false);
      setGoalForm({ goalId: '', title: '', description: '', targetValue: 100, currentValue: 0, unit: '%', dueDate: '' });
      flashSuccess('Team goal saved');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save goal');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setBusy(true);
      setError('');
      await apiClient.patch(`/admin/teams/${teamId}`, settingsForm);
      flashSuccess('Team settings saved');
      fetchWorkspace();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update team settings');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTeam = async () => {
    try {
      setBusy(true);
      await apiClient.delete(`/admin/teams/${teamId}`);
      onBack();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete team');
      setBusy(false);
    }
  };

  const handleExportTeamReport = () => {
    downloadCsv(
      `${(team?.code || team?.name || 'team').toLowerCase()}-report.csv`,
      ['Member', 'Email', 'Team Role', 'Allocation %', 'Total Tasks', 'Completed', 'Pending', 'Overdue', 'Logged Hours', 'Workload'],
      members.map((m) => [
        m.name,
        m.email,
        m.teamRole,
        m.allocationPct,
        m.totalTasks,
        m.completedTasks,
        m.pendingTasks,
        m.overdueTasks,
        m.loggedHours,
        m.workloadLevel,
      ])
    );
  };

  if (loading && !data) {
    return (
      <div className="dto-card dto-empty">
        Loading Team Workspace...
      </div>
    );
  }

  if (!team) {
    return (
      <div className="dto-card dto-empty">
        <p>{error || 'Team not found.'}</p>
        <button type="button" className="dto-btn dto-btn-secondary" onClick={onBack}>
          ← Return
        </button>
      </div>
    );
  }

  const selectedTransferTeam = otherTeams.find((t) => String(t._id) === String(transferForm.targetTeamId));
  const isCrossDeptTransfer =
    selectedTransferTeam &&
    String(selectedTransferTeam.departmentName || '').toLowerCase() !== String(team.departmentName || '').toLowerCase();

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
            <div className="dto-actions-row" style={{ marginBottom: '0.45rem' }}>
              <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={onBack}>
                ← Back
              </button>
              {team.department?._id && onOpenDepartment && (
                <button
                  type="button"
                  className="dto-btn dto-btn-indigo dto-btn-sm"
                  onClick={() => onOpenDepartment(team.department._id)}
                >
                  Department: {team.departmentName}
                </button>
              )}
              <span className="dto-code-chip">{team.code}</span>
              <span className={`dto-badge ${team.status === 'Active' ? 'dto-badge-green' : 'dto-badge-amber'}`}>
                {team.status}
              </span>
            </div>
            <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>{team.name}</h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              {team.description || `${team.departmentName} operational team`}
              {team.focusArea ? ` • Focus: ${team.focusArea}` : ''}
            </p>
          </div>

          <div className="dto-actions-row">
            <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => setShowLeaderModal(true)}>
              {team.teamLead ? 'Change Leader' : 'Assign Leader'}
            </button>
            <button type="button" className="dto-btn dto-btn-indigo dto-btn-sm" onClick={() => setShowAddMemberModal(true)}>
              + Add Member
            </button>
            <button
              type="button"
              className="dto-btn dto-btn-primary dto-btn-sm"
              onClick={() => {
                setTaskMode('new');
                setShowTaskModal(true);
              }}
            >
              + Assign Task
            </button>
          </div>
        </div>

        {/* 9 Team Workspace Tabs */}
        <div className="dto-ws-tabs" role="tablist">
          {TEAM_TABS.map((tab) => {
            const badgeCount =
              tab.id === 'members'
                ? members.length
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
                {badgeCount !== null && <span className="dto-ws-tab-count">{badgeCount}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="dto-pane">
          <div className="dto-kpi-grid" style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }}>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Team Members</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.memberCount} /></div>
              <span className="dto-kpi-sub">Capacity: {summary.capacity} ({summary.utilizationPct}%)</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Active Projects</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.activeProjectsCount} /></div>
              <span className="dto-kpi-sub">{summary.delayedProjectsCount} delayed</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Open Tasks</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.pendingTasksCount} /></div>
              <span className="dto-kpi-sub">{summary.overdueTasksCount} overdue</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Task Completion</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.taskCompletionRate} suffix="%" /></div>
              <span className="dto-kpi-sub">{summary.completedTasksCount}/{summary.tasksCount} tasks</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Attendance Today</span>
              <div className="dto-kpi-value"><CountUpNumber value={summary.attendanceRate} suffix="%" /></div>
              <span className="dto-kpi-sub">{summary.presentTodayCount} checked in</span>
            </div>
            <div className="dto-kpi-card">
              <span className="dto-kpi-label">Logged Hours</span>
              <div className="dto-kpi-value"><CountUpNumber value={Math.round(summary.totalLoggedHours || 0)} suffix="h" /></div>
              <span className="dto-kpi-sub">On-time SLA: {summary.onTimeTaskRate}%</span>
            </div>
          </div>

          <div className="dto-two-col">
            <div className="dto-card">
              <div className="dto-card-header">
                <div>
                  <h3 className="dto-card-title">Team Leadership & Structure</h3>
                  <p className="dto-card-sub">Current team leader, member capacity, and workload alerts</p>
                </div>
                <button type="button" className="dto-btn dto-btn-secondary dto-btn-sm" onClick={() => setActiveTab('members')}>
                  Manage Members
                </button>
              </div>
              {team.teamLead ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', padding: '0.75rem', background: '#f8fafc', borderRadius: 12, marginBottom: '0.85rem' }}>
                  <div className="dto-avatar">{getInitials(getDisplayName(team.teamLead))}</div>
                  <div style={{ flex: 1 }}>
                    <strong style={{ display: 'block', fontSize: '0.9rem' }}>{getDisplayName(team.teamLead)}</strong>
                    <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      {team.teamLead.designation || 'Team Leader'} • {team.teamLead.email}
                    </span>
                  </div>
                  <span className="dto-badge dto-badge-orange">Team Leader</span>
                </div>
              ) : (
                <div className="dto-alert dto-alert-warn">
                  <span>No Team Leader assigned yet.</span>
                  <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setShowLeaderModal(true)}>
                    Assign Leader
                  </button>
                </div>
              )}

              {(team.goals || []).length > 0 && (
                <div>
                  <h4 style={{ margin: '0.5rem 0', fontSize: '0.84rem', color: '#334155' }}>Active Team Goals</h4>
                  {team.goals.slice(0, 3).map((g) => {
                    const pct = g.targetValue ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)) : 0;
                    return (
                      <div key={g.goalId} className="dto-bar-row">
                        <div className="dto-bar-meta">
                          <strong>{g.title}</strong>
                          <span>{g.currentValue}/{g.targetValue} {g.unit} ({pct}%)</span>
                        </div>
                        <div className="dto-bar-track">
                          <div className="dto-bar-fill" style={{ width: `${pct}%`, background: '#ea580c' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="dto-card">
              <div className="dto-card-header">
                <div>
                  <h3 className="dto-card-title">Recent Team Activity</h3>
                  <p className="dto-card-sub">Audited member, task, project, and goal updates</p>
                </div>
              </div>
              {history.length === 0 ? (
                <div className="dto-empty">No recent activity logged yet.</div>
              ) : (
                history.slice(0, 7).map((h, idx) => (
                  <div key={idx} className="dto-timeline-item">
                    <span className="dto-timeline-dot" />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0f172a' }}>{h.details || h.action}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        {h.performedByName || 'System'} • {formatDateTime(h.timestamp)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. MEMBERS */}
      {activeTab === 'members' && (
        <div className="dto-card dto-pane">
          <div className="dto-toolbar">
            <div className="dto-search-input-wrap">
              <input
                type="text"
                placeholder="Search members by name, email, or team role..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
              />
            </div>
            <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setShowAddMemberModal(true)}>
              + Add Department Employee
            </button>
          </div>

          <div className="dto-table-scroll">
            <table className="dto-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Team Role</th>
                  <th>Allocation</th>
                  <th>Reporting To</th>
                  <th>Open / Done Tasks</th>
                  <th>Workload</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.length === 0 ? (
                  <tr><td colSpan="7" className="dto-empty">No members assigned to this team yet.</td></tr>
                ) : (
                  filteredMembers.map((m) => (
                    <tr key={m._id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <span className="dto-avatar blue">{getInitials(m.name)}</span>
                          <div>
                            <strong style={{ display: 'block', color: '#0f172a' }}>{m.name}</strong>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{m.designation} • {m.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`dto-badge ${m.isLeader ? 'dto-badge-orange' : 'dto-badge-slate'}`}>
                          {m.isLeader ? 'Team Leader' : m.teamRole}
                        </span>
                      </td>
                      <td><strong>{m.allocationPct}%</strong></td>
                      <td>{m.reportingTo ? getDisplayName(m.reportingTo) : 'Department Head'}</td>
                      <td>{m.pendingTasks} open / {m.completedTasks} done</td>
                      <td>
                        <span className={`dto-badge ${m.workloadLevel === 'Overloaded' ? 'dto-badge-red' : m.workloadLevel === 'Balanced' ? 'dto-badge-amber' : 'dto-badge-green'}`}>
                          {m.workloadLevel}
                        </span>
                      </td>
                      <td>
                        <div className="dto-actions-row">
                          <button
                            type="button"
                            className="dto-btn dto-btn-secondary dto-btn-sm"
                            onClick={() => {
                              setEditingMember(m);
                              setMemberRoleForm({ role: m.teamRole || 'Member', allocationPct: m.allocationPct ?? 100 });
                            }}
                          >
                            Edit Role
                          </button>
                          <button
                            type="button"
                            className="dto-btn dto-btn-indigo dto-btn-sm"
                            onClick={() => {
                              setTransferringMember(m);
                              setTransferForm({ targetTeamId: '', role: m.teamRole || 'Member', transferDepartment: false });
                            }}
                          >
                            Transfer
                          </button>
                          <button
                            type="button"
                            className="dto-btn dto-btn-danger dto-btn-sm"
                            onClick={() => handleRemoveMember(m)}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. LEADER */}
      {activeTab === 'leader' && (
        <div className="dto-two-col dto-pane">
          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Assigned Team Leader</h3>
                <p className="dto-card-sub">Responsible for task distribution, sprint delivery, and member reporting</p>
              </div>
              <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={() => setShowLeaderModal(true)}>
                {team.teamLead ? 'Change Leader' : 'Assign Leader'}
              </button>
            </div>
            {team.teamLead ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <div className="dto-avatar" style={{ width: 48, height: 48, fontSize: '1rem' }}>
                    {getInitials(getDisplayName(team.teamLead))}
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1.05rem' }}>{getDisplayName(team.teamLead)}</h4>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      {team.teamLead.designation || 'Team Leader'} • {team.teamLead.email}
                    </div>
                  </div>
                </div>
                <div className="dto-stat-mini-grid">
                  <div className="dto-stat-mini">
                    <strong>{members.filter((m) => !m.isLeader).length}</strong>
                    <span>Direct Reports</span>
                  </div>
                  <div className="dto-stat-mini">
                    <strong>{projects.length}</strong>
                    <span>Projects Supervised</span>
                  </div>
                  <div className="dto-stat-mini">
                    <strong>{summary.taskCompletionRate}%</strong>
                    <span>Team Delivery Rate</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="dto-empty">
                <p>No Team Leader is currently assigned to this team.</p>
                <button type="button" className="dto-btn dto-btn-primary" onClick={() => setShowLeaderModal(true)}>
                  Assign Team Leader Now
                </button>
              </div>
            )}
          </div>

          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Reporting Chain</h3>
                <p className="dto-card-sub">Department Manager → Team Leader → Team Members</p>
              </div>
            </div>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <li style={{ padding: '0.6rem 0.75rem', background: '#fff7ed', borderRadius: 10, fontSize: '0.82rem' }}>
                <strong>Department:</strong> {team.departmentName}
              </li>
              <li style={{ padding: '0.6rem 0.75rem', background: '#eff6ff', borderRadius: 10, fontSize: '0.82rem' }}>
                <strong>Team Leader:</strong> {team.teamLead ? getDisplayName(team.teamLead) : 'Vacant'}
              </li>
              <li style={{ padding: '0.6rem 0.75rem', background: '#f8fafc', borderRadius: 10, fontSize: '0.82rem' }}>
                <strong>Members Reporting:</strong> {members.filter((m) => !m.isLeader).map((m) => m.name).join(', ') || 'None'}
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* 4. PROJECTS */}
      {activeTab === 'projects' && (
        <div className="dto-card dto-pane">
          <div className="dto-card-header">
            <div>
              <h3 className="dto-card-title">Team Projects ({projects.length})</h3>
              <p className="dto-card-sub">Projects owned or delivered by {team.name}</p>
            </div>
            <div className="dto-actions-row">
              <button
                type="button"
                className="dto-btn dto-btn-secondary dto-btn-sm"
                onClick={() => {
                  setProjectMode('existing');
                  setShowAssignProjectModal(true);
                }}
              >
                Link Existing Project
              </button>
              <button
                type="button"
                className="dto-btn dto-btn-primary dto-btn-sm"
                onClick={() => {
                  setProjectMode('new');
                  setShowAssignProjectModal(true);
                }}
              >
                + New Project for Team
              </button>
            </div>
          </div>

          {projects.length === 0 ? (
            <div className="dto-empty">No projects assigned to this team yet.</div>
          ) : (
            <div className="dto-table-scroll">
              <table className="dto-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Status</th>
                    <th>Health</th>
                    <th>Progress</th>
                    <th>Priority</th>
                    <th>Due Date</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p) => (
                    <tr key={p._id}>
                      <td>
                        <strong style={{ display: 'block', color: '#0f172a' }}>{p.name}</strong>
                        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{p.projectId || 'Project'}</span>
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
                            <div className="dto-bar-fill" style={{ width: `${p.progress || 0}%`, background: '#2563eb' }} />
                          </div>
                          <span>{p.progress || 0}%</span>
                        </div>
                      </td>
                      <td>{p.priority}</td>
                      <td>{formatDate(p.dueDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 5. TASKS */}
      {activeTab === 'tasks' && (
        <div className="dto-card dto-pane">
          <div className="dto-toolbar">
            <div className="dto-filters-group">
              <select className="dto-select" value={taskFilterStatus} onChange={(e) => setTaskFilterStatus(e.target.value)}>
                <option value="All">All Statuses</option>
                <option value="To Do">To Do</option>
                <option value="In Progress">In Progress</option>
                <option value="In Review">In Review</option>
                <option value="Completed">Completed</option>
                <option value="Blocked">Blocked</option>
              </select>
              <select className="dto-select" value={taskFilterPriority} onChange={(e) => setTaskFilterPriority(e.target.value)}>
                <option value="All">All Priorities</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
                <option value="Urgent">Urgent</option>
              </select>
              <select className="dto-select" value={taskFilterAssignee} onChange={(e) => setTaskFilterAssignee(e.target.value)}>
                <option value="All">All Members</option>
                {members.map((m) => (
                  <option key={m._id} value={m._id}>{m.name}</option>
                ))}
              </select>
            </div>
            <div className="dto-actions-row">
              <button
                type="button"
                className="dto-btn dto-btn-secondary dto-btn-sm"
                onClick={() => {
                  setTaskMode('existing');
                  setShowTaskModal(true);
                }}
              >
                Distribute Dept Task
              </button>
              <button
                type="button"
                className="dto-btn dto-btn-primary dto-btn-sm"
                onClick={() => {
                  setTaskMode('new');
                  setShowTaskModal(true);
                }}
              >
                + Create Team Task
              </button>
            </div>
          </div>

          <div className="dto-table-scroll">
            <table className="dto-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Assignees</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Due Date</th>
                  <th>Quick Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.length === 0 ? (
                  <tr><td colSpan="6" className="dto-empty">No matching team tasks found.</td></tr>
                ) : (
                  filteredTasks.map((t) => {
                    const isOverdue = !['Completed', 'Cancelled'].includes(t.status) && t.dueDate && new Date(t.dueDate) < new Date();
                    return (
                      <tr key={t._id}>
                        <td>
                          <strong style={{ display: 'block', color: '#0f172a' }}>{t.title}</strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{t.projectId?.name || t.taskId || 'Task'}</span>
                        </td>
                        <td>{t.assignedToName || (Array.isArray(t.assignedTo) ? t.assignedTo.map(getDisplayName).join(', ') : 'Unassigned') || 'Unassigned'}</td>
                        <td>
                          <span className={`dto-badge ${['Critical', 'Urgent', 'High'].includes(t.priority) ? 'dto-badge-red' : 'dto-badge-slate'}`}>
                            {t.priority}
                          </span>
                        </td>
                        <td>
                          <span className={`dto-badge ${t.status === 'Completed' ? 'dto-badge-green' : t.status === 'Blocked' ? 'dto-badge-red' : 'dto-badge-blue'}`}>
                            {t.status}
                          </span>
                        </td>
                        <td style={{ color: isOverdue ? '#b91c1c' : '#334155', fontWeight: isOverdue ? 700 : 400 }}>
                          {formatDate(t.dueDate)} {isOverdue ? '(Overdue)' : ''}
                        </td>
                        <td>
                          <select
                            className="dto-select"
                            style={{ padding: '0.28rem 0.5rem', fontSize: '0.74rem' }}
                            value={t.status}
                            onChange={(e) => handleQuickTaskStatus(t._id, e.target.value)}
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

      {/* 6. WORKLOAD */}
      {activeTab === 'workload' && (
        <div className="dto-card dto-pane">
          <div className="dto-card-header">
            <div>
              <h3 className="dto-card-title">Team Member Workload & Capacity</h3>
              <p className="dto-card-sub">Live task balance, overdue risk, and time allocation per team member</p>
            </div>
          </div>
          {members.length === 0 ? (
            <div className="dto-empty">Add members to analyze team workload.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {members.map((m) => {
                const loadPct = Math.min(100, Math.round((m.pendingTasks / 6) * 100));
                return (
                  <div key={m._id} style={{ padding: '0.85rem', border: '1px solid #e2e8f0', borderRadius: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div>
                        <strong>{m.name}</strong>
                        <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', color: '#64748b' }}>
                          ({m.teamRole} • {m.allocationPct}% allocated)
                        </span>
                      </div>
                      <div className="dto-actions-row">
                        <span className="dto-badge dto-badge-slate">{m.pendingTasks} open • {m.overdueTasks} overdue • {m.loggedHours}h logged</span>
                        <span className={`dto-badge ${m.workloadLevel === 'Overloaded' ? 'dto-badge-red' : m.workloadLevel === 'Balanced' ? 'dto-badge-amber' : 'dto-badge-green'}`}>
                          {m.workloadLevel}
                        </span>
                      </div>
                    </div>
                    <div className="dto-bar-track">
                      <div
                        className="dto-bar-fill"
                        style={{
                          width: `${Math.max(6, loadPct)}%`,
                          background: m.workloadLevel === 'Overloaded' ? '#dc2626' : m.workloadLevel === 'Balanced' ? '#d97706' : '#16a34a',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 7. PERFORMANCE */}
      {activeTab === 'performance' && (
        <div className="dto-two-col dto-pane">
          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Team Goals & Objectives</h3>
                <p className="dto-card-sub">Track measurable deliverables and milestone targets</p>
              </div>
              <button
                type="button"
                className="dto-btn dto-btn-primary dto-btn-sm"
                onClick={() => {
                  setGoalForm({ goalId: '', title: '', description: '', targetValue: 100, currentValue: 0, unit: '%', dueDate: '' });
                  setShowGoalModal(true);
                }}
              >
                + Add Team Goal
              </button>
            </div>
            {(team.goals || []).length === 0 ? (
              <div className="dto-empty">No team goals configured yet.</div>
            ) : (
              team.goals.map((g) => {
                const pct = g.targetValue ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100)) : 0;
                return (
                  <div key={g.goalId} style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: 10, marginBottom: '0.65rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                      <strong>{g.title}</strong>
                      <div className="dto-actions-row">
                        <span className="dto-badge dto-badge-blue">{g.status}</span>
                        <button
                          type="button"
                          className="dto-btn dto-btn-secondary dto-btn-sm"
                          onClick={() => {
                            setGoalForm({
                              goalId: g.goalId,
                              title: g.title,
                              description: g.description || '',
                              targetValue: g.targetValue,
                              currentValue: g.currentValue,
                              unit: g.unit || '%',
                              dueDate: g.dueDate ? String(g.dueDate).slice(0, 10) : '',
                            });
                            setShowGoalModal(true);
                          }}
                        >
                          Update
                        </button>
                      </div>
                    </div>
                    <div className="dto-bar-track">
                      <div className="dto-bar-fill" style={{ width: `${pct}%`, background: '#ea580c' }} />
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.35rem' }}>
                      Progress: {g.currentValue}/{g.targetValue} {g.unit} ({pct}%) • Due {formatDate(g.dueDate)}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Productivity & Appraisals</h3>
                <p className="dto-card-sub">Linked targets & HR performance ratings for team members</p>
              </div>
            </div>
            <div className="dto-stat-mini-grid" style={{ marginBottom: '1rem' }}>
              <div className="dto-stat-mini">
                <strong>{summary.taskCompletionRate}%</strong>
                <span>Completion Rate</span>
              </div>
              <div className="dto-stat-mini">
                <strong>{summary.onTimeTaskRate}%</strong>
                <span>On-Time Rate</span>
              </div>
              <div className="dto-stat-mini">
                <strong>{summary.avgRating ? `${summary.avgRating}/5` : 'N/A'}</strong>
                <span>Avg Review Rating</span>
              </div>
            </div>

            <h4 style={{ fontSize: '0.82rem', margin: '0 0 0.5rem' }}>CRM Targets ({targets.length})</h4>
            {targets.length === 0 ? (
              <p style={{ fontSize: '0.78rem', color: '#64748b' }}>No CRM targets directly assigned to this team.</p>
            ) : (
              targets.map((tg) => (
                <div key={tg._id} style={{ padding: '0.6rem', background: '#f8fafc', borderRadius: 8, marginBottom: '0.45rem', fontSize: '0.8rem' }}>
                  <strong>{tg.title}</strong> — {tg.achievementRate || 0}% ({tg.actualValue}/{tg.targetValue} {tg.unit})
                </div>
              ))
            )}
            <h4 style={{ fontSize: '0.82rem', margin: '0.85rem 0 0.5rem' }}>Performance Reviews ({reviews.length})</h4>
            {reviews.slice(0, 5).map((r) => (
              <div key={r._id} style={{ padding: '0.5rem 0.65rem', borderBottom: '1px solid #f1f5f9', fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between' }}>
                <span>{r.reviewCycle || r.reviewPeriod}</span>
                <strong>{r.overallRating}/5 ({r.status})</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 8. REPORTS */}
      {activeTab === 'reports' && (
        <div className="dto-card dto-pane">
          <div className="dto-card-header">
            <div>
              <h3 className="dto-card-title">Team Operational Report</h3>
              <p className="dto-card-sub">Export member allocation, task throughput, and SLA metrics</p>
            </div>
            <button type="button" className="dto-btn dto-btn-primary dto-btn-sm" onClick={handleExportTeamReport}>
              Export CSV Report
            </button>
          </div>
          <div className="dto-table-scroll">
            <table className="dto-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Role</th>
                  <th>Allocation</th>
                  <th>Tasks Assigned</th>
                  <th>Completed</th>
                  <th>Overdue</th>
                  <th>Logged Hours</th>
                  <th>Latest Rating</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m._id}>
                    <td><strong>{m.name}</strong></td>
                    <td>{m.teamRole}</td>
                    <td>{m.allocationPct}%</td>
                    <td>{m.totalTasks}</td>
                    <td>{m.completedTasks}</td>
                    <td>{m.overdueTasks}</td>
                    <td>{m.loggedHours}h</td>
                    <td>{m.latestRating ? `${m.latestRating}/5` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 9. SETTINGS */}
      {activeTab === 'settings' && (
        <div className="dto-two-col dto-pane">
          <form className="dto-card" onSubmit={handleSaveSettings}>
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Team Configuration</h3>
                <p className="dto-card-sub">Edit team metadata, focus area, seat capacity, and status</p>
              </div>
            </div>
            <div className="dto-form-row">
              <div className="dto-field">
                <label>Team Name</label>
                <input className="dto-input" required value={settingsForm.name} onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })} />
              </div>
              <div className="dto-field">
                <label>Team Code</label>
                <input className="dto-input" value={settingsForm.code} onChange={(e) => setSettingsForm({ ...settingsForm, code: e.target.value.toUpperCase() })} />
              </div>
            </div>
            <div className="dto-form-row" style={{ marginTop: '0.7rem' }}>
              <div className="dto-field">
                <label>Focus Area</label>
                <input className="dto-input" placeholder="e.g., Enterprise Accounts, Frontend UI" value={settingsForm.focusArea} onChange={(e) => setSettingsForm({ ...settingsForm, focusArea: e.target.value })} />
              </div>
              <div className="dto-field">
                <label>Capacity (Max Members)</label>
                <input className="dto-input" type="number" min="1" max="500" value={settingsForm.capacity} onChange={(e) => setSettingsForm({ ...settingsForm, capacity: Number(e.target.value) })} />
              </div>
            </div>
            <div className="dto-field" style={{ marginTop: '0.7rem' }}>
              <label>Status</label>
              <select className="dto-select" value={settingsForm.status} onChange={(e) => setSettingsForm({ ...settingsForm, status: e.target.value })}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
            <div className="dto-field" style={{ marginTop: '0.7rem' }}>
              <label>Description</label>
              <textarea className="dto-textarea" rows="3" value={settingsForm.description} onChange={(e) => setSettingsForm({ ...settingsForm, description: e.target.value })} />
            </div>
            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>
                {busy ? 'Saving...' : 'Save Team Settings'}
              </button>
            </div>
          </form>

          <div className="dto-card">
            <div className="dto-card-header">
              <div>
                <h3 className="dto-card-title">Danger Zone</h3>
                <p className="dto-card-sub">Deleting removes the team grouping while preserving projects, tasks, and employees</p>
              </div>
            </div>
            <div className="dto-alert dto-alert-warn">
              <span>{projects.length} projects and {tasks.length} tasks currently linked to this team will remain in {team.departmentName} after team removal.</span>
            </div>
            {!showDeleteConfirm ? (
              <button type="button" className="dto-btn dto-btn-danger" onClick={() => setShowDeleteConfirm(true)}>
                Delete Team
              </button>
            ) : (
              <div className="dto-actions-row">
                <button type="button" className="dto-btn dto-btn-danger" disabled={busy} onClick={handleDeleteTeam}>
                  Confirm Permanent Delete
                </button>
                <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowDeleteConfirm(false)}>
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODALS */}
      {showAddMemberModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowAddMemberModal(false)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAddMember}>
            <div className="dto-modal-header">
              <h3>Add Existing Employee to {team.name}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowAddMemberModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Department Employee ({team.departmentName})</label>
                <select
                  className="dto-select"
                  required
                  value={addMemberForm.userId}
                  onChange={(e) => setAddMemberForm({ ...addMemberForm, userId: e.target.value })}
                >
                  <option value="">-- Select eligible employee --</option>
                  {eligibleEmployees.map((emp) => (
                    <option key={emp._id} value={emp._id}>
                      {getDisplayName(emp)} — {emp.designation || emp.email}
                    </option>
                  ))}
                </select>
                {eligibleEmployees.length === 0 && (
                  <small style={{ color: '#b45309' }}>All employees in {team.departmentName} are already in this team. Transfer employees into {team.departmentName} first if needed.</small>
                )}
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Role in Team</label>
                  <select className="dto-select" value={addMemberForm.role} onChange={(e) => setAddMemberForm({ ...addMemberForm, role: e.target.value })}>
                    <option value="Member">Member</option>
                    <option value="Senior Member">Senior Member</option>
                    <option value="Coordinator">Coordinator</option>
                    <option value="Specialist">Specialist</option>
                    <option value="QA">QA</option>
                  </select>
                </div>
                <div className="dto-field">
                  <label>Allocation %</label>
                  <input className="dto-input" type="number" min="10" max="100" value={addMemberForm.allocationPct} onChange={(e) => setAddMemberForm({ ...addMemberForm, allocationPct: Number(e.target.value) })} />
                </div>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowAddMemberModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy || !addMemberForm.userId}>Add Member</button>
            </div>
          </form>
        </div>
      )}

      {editingMember && (
        <div className="dto-modal-backdrop" onClick={() => setEditingMember(null)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleUpdateMember}>
            <div className="dto-modal-header">
              <h3>Edit Member: {editingMember.name}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setEditingMember(null)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Team Role</label>
                  <input className="dto-input" required value={memberRoleForm.role} onChange={(e) => setMemberRoleForm({ ...memberRoleForm, role: e.target.value })} />
                </div>
                <div className="dto-field">
                  <label>Allocation %</label>
                  <input className="dto-input" type="number" min="0" max="100" value={memberRoleForm.allocationPct} onChange={(e) => setMemberRoleForm({ ...memberRoleForm, allocationPct: Number(e.target.value) })} />
                </div>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setEditingMember(null)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {transferringMember && (
        <div className="dto-modal-backdrop" onClick={() => setTransferringMember(null)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleTransferMember}>
            <div className="dto-modal-header">
              <h3>Transfer Member: {transferringMember.name}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setTransferringMember(null)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Destination Team</label>
                <select
                  className="dto-select"
                  required
                  value={transferForm.targetTeamId}
                  onChange={(e) => setTransferForm({ ...transferForm, targetTeamId: e.target.value, transferDepartment: false })}
                >
                  <option value="">-- Select target team --</option>
                  {otherTeams.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name} ({t.departmentName})
                    </option>
                  ))}
                </select>
              </div>
              {isCrossDeptTransfer && (
                <div className="dto-alert dto-alert-warn">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={transferForm.transferDepartment}
                      onChange={(e) => setTransferForm({ ...transferForm, transferDepartment: e.target.checked })}
                    />
                    <span>Also transfer employee department from {team.departmentName} to {selectedTransferTeam.departmentName}</span>
                  </label>
                </div>
              )}
              <div className="dto-field">
                <label>Role in Target Team</label>
                <input className="dto-input" value={transferForm.role} onChange={(e) => setTransferForm({ ...transferForm, role: e.target.value })} />
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setTransferringMember(null)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy || !transferForm.targetTeamId || (isCrossDeptTransfer && !transferForm.transferDepartment)}>
                Confirm Transfer
              </button>
            </div>
          </form>
        </div>
      )}

      {showLeaderModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowLeaderModal(false)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleUpdateLeader}>
            <div className="dto-modal-header">
              <h3>Assign / Change Team Leader</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowLeaderModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Select Leader from {team.departmentName}</label>
                <select className="dto-select" value={selectedLeadId} onChange={(e) => setSelectedLeadId(e.target.value)}>
                  <option value="">-- Unassigned --</option>
                  {deptEmployees.map((emp) => (
                    <option key={emp._id} value={emp._id}>
                      {getDisplayName(emp)} ({emp.designation || emp.email})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowLeaderModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Save Leader</button>
            </div>
          </form>
        </div>
      )}

      {showAssignProjectModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowAssignProjectModal(false)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAssignProject}>
            <div className="dto-modal-header">
              <h3>{projectMode === 'new' ? `Create Project for ${team.name}` : `Link Existing Project to ${team.name}`}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowAssignProjectModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              {projectMode === 'existing' ? (
                <div className="dto-field">
                  <label>Select Department Project</label>
                  <select className="dto-select" required value={projectForm.projectId} onChange={(e) => setProjectForm({ ...projectForm, projectId: e.target.value })}>
                    <option value="">-- Select project --</option>
                    {unassignedDeptProjects.map((p) => (
                      <option key={p._id} value={p._id}>{p.name} ({p.status})</option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div className="dto-field">
                    <label>Project Name</label>
                    <input className="dto-input" required value={projectForm.name} onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })} />
                  </div>
                  <div className="dto-form-row">
                    <div className="dto-field">
                      <label>Priority</label>
                      <select className="dto-select" value={projectForm.priority} onChange={(e) => setProjectForm({ ...projectForm, priority: e.target.value })}>
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                        <option value="Urgent">Urgent</option>
                      </select>
                    </div>
                    <div className="dto-field">
                      <label>Due Date</label>
                      <input className="dto-input" type="date" value={projectForm.dueDate} onChange={(e) => setProjectForm({ ...projectForm, dueDate: e.target.value })} />
                    </div>
                  </div>
                  <div className="dto-field">
                    <label>Description</label>
                    <textarea className="dto-textarea" rows="3" value={projectForm.description} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} />
                  </div>
                </>
              )}
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowAssignProjectModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Save Project</button>
            </div>
          </form>
        </div>
      )}

      {showTaskModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowTaskModal(false)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAssignTask}>
            <div className="dto-modal-header">
              <h3>{taskMode === 'new' ? `Create & Assign Task in ${team.name}` : `Distribute Task to ${team.name}`}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowTaskModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              {taskMode === 'existing' ? (
                <div className="dto-field">
                  <label>Select Department Task</label>
                  <select className="dto-select" required value={taskForm.taskId} onChange={(e) => setTaskForm({ ...taskForm, taskId: e.target.value })}>
                    <option value="">-- Select task --</option>
                    {unassignedDeptTasks.map((tk) => (
                      <option key={tk._id} value={tk._id}>{tk.title} ({tk.status})</option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div className="dto-field">
                    <label>Task Title</label>
                    <input className="dto-input" required value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} />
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
                    <label>Linked Project (Optional)</label>
                    <select className="dto-select" value={taskForm.projectId} onChange={(e) => setTaskForm({ ...taskForm, projectId: e.target.value })}>
                      <option value="">None</option>
                      {projects.map((p) => (
                        <option key={p._id} value={p._id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="dto-field">
                    <label>Description</label>
                    <textarea className="dto-textarea" rows="2" value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} />
                  </div>
                </>
              )}
              <div className="dto-field">
                <label>Assign to Team Member(s)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {members.map((m) => {
                    const checked = taskForm.assignedTo.includes(m._id);
                    return (
                      <label key={m._id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.3rem 0.6rem', background: checked ? '#fff7ed' : '#f8fafc', border: `1px solid ${checked ? '#ea580c' : '#e2e8f0'}`, borderRadius: 8, fontSize: '0.78rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setTaskForm((prev) => ({
                              ...prev,
                              assignedTo: checked
                                ? prev.assignedTo.filter((id) => id !== m._id)
                                : [...prev.assignedTo, m._id],
                            }))
                          }
                        />
                        <span>{m.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowTaskModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Assign Task</button>
            </div>
          </form>
        </div>
      )}

      {showGoalModal && (
        <div className="dto-modal-backdrop" onClick={() => setShowGoalModal(false)}>
          <form className="dto-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveGoal}>
            <div className="dto-modal-header">
              <h3>{goalForm.goalId ? 'Update Team Goal' : 'Add Team Goal'}</h3>
              <button type="button" className="dto-alert-close" onClick={() => setShowGoalModal(false)}>×</button>
            </div>
            <div className="dto-modal-body">
              <div className="dto-field">
                <label>Goal Title</label>
                <input className="dto-input" required value={goalForm.title} onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })} />
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Current Value</label>
                  <input className="dto-input" type="number" min="0" value={goalForm.currentValue} onChange={(e) => setGoalForm({ ...goalForm, currentValue: Number(e.target.value) })} />
                </div>
                <div className="dto-field">
                  <label>Target Value</label>
                  <input className="dto-input" type="number" min="1" required value={goalForm.targetValue} onChange={(e) => setGoalForm({ ...goalForm, targetValue: Number(e.target.value) })} />
                </div>
              </div>
              <div className="dto-form-row">
                <div className="dto-field">
                  <label>Unit</label>
                  <input className="dto-input" value={goalForm.unit} onChange={(e) => setGoalForm({ ...goalForm, unit: e.target.value })} />
                </div>
                <div className="dto-field">
                  <label>Due Date</label>
                  <input className="dto-input" type="date" value={goalForm.dueDate} onChange={(e) => setGoalForm({ ...goalForm, dueDate: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="dto-modal-footer">
              <button type="button" className="dto-btn dto-btn-secondary" onClick={() => setShowGoalModal(false)}>Cancel</button>
              <button type="submit" className="dto-btn dto-btn-primary" disabled={busy}>Save Goal</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
