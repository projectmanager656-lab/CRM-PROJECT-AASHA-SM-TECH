import React, { useEffect, useState, useContext, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppContext } from '../../../../context/AppContext';
import apiClient from '../../../../services/apiClient';
import UserLayout from '../users/components/UserLayout';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

// Import all 10 module master components
import ITTechnicalRequestsMaster from './ITTechnicalRequestsMaster';
import ITProjectsMaster from './ITProjectsMaster';
import ITTasksMaster from './ITTasksMaster';
import ITBugTrackingMaster from './ITBugTrackingMaster';
import ITSupportTicketsMaster from './ITSupportTicketsMaster';
import ITInfrastructureMaster from './ITInfrastructureMaster';
import ITGmbMaster from './ITGmbMaster';
import ITCredentialsMaster from './ITCredentialsMaster';
import ITReportsMaster from './ITReportsMaster';
import ITPersonalDeskMaster from './ITPersonalDeskMaster';

export default function ITDashboard() {
  const { user } = useContext(AppContext) || {};
  const location = useLocation();
  const navigate = useNavigate();

  // Normalize tab from URL query params (supports both 'overview' and 'dashboard')
  const getTabFromUrl = () => {
    const params = new URLSearchParams(location.search);
    const t = params.get('tab');
    if (!t || t === 'dashboard' || t === 'overview') return 'overview';
    return t;
  };

  const [activeTab, setActiveTab] = useState(getTabFromUrl());
  const [metrics, setMetrics] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loadingMetrics, setLoadingMetrics] = useState(true);
  const [metricsError, setMetricsError] = useState('');

  // Local dashboard operational filters
  const [tasksFilter, setTasksFilter] = useState('all'); // 'all' | 'in_progress' | 'urgent'
  const [issueTab, setIssueTab] = useState('tickets'); // 'tickets' | 'bugs'

  // Keep state synced with URL changes
  useEffect(() => {
    setActiveTab(getTabFromUrl());
  }, [location.search]);

  const switchTab = (tabKey, extraParams = {}) => {
    const targetKey = tabKey === 'overview' ? 'dashboard' : tabKey;
    setActiveTab(tabKey);
    const params = new URLSearchParams();
    params.set('tab', targetKey);
    Object.entries(extraParams).forEach(([k, v]) => {
      if (v !== undefined && v !== null) params.set(k, v);
    });
    navigate(`/dashboard/it?${params.toString()}`, { replace: true });
  };

  const loadDashboardData = async () => {
    setLoadingMetrics(true);
    setMetricsError('');
    try {
      const [metricsRes, tasksRes] = await Promise.allSettled([
        apiClient.get('/it/dashboard/metrics'),
        apiClient.get('/it/tasks', { params: { limit: 10 } }),
      ]);

      if (metricsRes.status === 'fulfilled') {
        setMetrics(metricsRes.value.data?.data || null);
      } else {
        setMetricsError(
          metricsRes.reason?.response?.data?.message ||
          'Failed to query live IT metrics from MongoDB Atlas'
        );
      }

      if (tasksRes.status === 'fulfilled') {
        const rawTasks = tasksRes.value.data?.data?.tasks || tasksRes.value.data?.data || [];
        setTasks(Array.isArray(rawTasks) ? rawTasks : []);
      }
    } catch (err) {
      setMetricsError(err.response?.data?.message || 'Failed to query live IT metrics');
    } finally {
      setLoadingMetrics(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const getPageTitle = () => {
    switch (activeTab) {
      case 'requests': return 'Technical Requests Management';
      case 'projects': return 'IT Projects & Delivery';
      case 'tasks': return 'IT Tasks & Time Tracking';
      case 'bugs': return 'Bug Tracking & QA Verification';
      case 'tickets': return 'Client Technical Support Tickets';
      case 'infrastructure': return 'Hosting, Domain & SSL Infrastructure';
      case 'gmb': return 'Google Business Profile Management';
      case 'credentials': return 'Secure Credentials Vault';
      case 'reports': return 'IT Operational Reports & Analytics';
      case 'personal-desk': return 'My Personal IT Desk';
      case 'overview':
      default: return 'Information Technology Department';
    }
  };

  // Helper date formatters
  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return '—';
    }
  };

  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return 'Recently';
    try {
      const d = new Date(dateStr);
      const now = new Date();
      const diffMs = now - d;
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);
      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 7) return `${diffDays}d ago`;
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch {
      return 'Recently';
    }
  };

  // Filter tasks based on active filter chip
  const filteredTasks = useMemo(() => {
    if (!tasks || !tasks.length) return [];
    const now = new Date();
    if (tasksFilter === 'in_progress') {
      return tasks.filter((t) => t.status === 'In Progress');
    }
    if (tasksFilter === 'urgent') {
      return tasks.filter(
        (t) =>
          t.priority === 'Urgent' ||
          t.priority === 'High' ||
          (t.dueDate && new Date(t.dueDate) < now && t.status !== 'Completed')
      );
    }
    return tasks.filter((t) => t.status !== 'Completed');
  }, [tasks, tasksFilter]);

  // Combine recent requests, tickets, and bugs into a chronological activity feed
  const recentActivities = useMemo(() => {
    const list = [];
    (metrics?.recentRequests || []).forEach((r) => {
      list.push({
        id: r.requestId || r._id,
        type: 'request',
        badge: 'REQ',
        badgeClass: 'it-badge-req',
        title: r.title,
        person: r.requesterName || 'Requester',
        date: r.createdAt,
        status: r.status,
        tab: 'requests',
      });
    });
    (metrics?.recentTickets || []).forEach((t) => {
      list.push({
        id: t.ticketId || t._id,
        type: 'ticket',
        badge: 'TICK',
        badgeClass: 'it-badge-ticket',
        title: t.title,
        person: t.clientName || 'Client',
        date: t.createdAt,
        status: t.status,
        tab: 'tickets',
      });
    });
    (metrics?.recentBugs || []).forEach((b) => {
      list.push({
        id: b.bugId || b._id,
        type: 'bug',
        badge: 'BUG',
        badgeClass: 'it-badge-bug',
        title: b.title,
        person: b.assignedDeveloperName || 'Developer',
        date: b.createdAt,
        status: b.status,
        tab: 'bugs',
      });
    });
    return list.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).slice(0, 7);
  }, [metrics]);

  // Extract KPI numbers reliably
  const kpiData = metrics?.kpis || metrics || {};
  const activeProjectsCount =
    typeof kpiData.activeProjects === 'number'
      ? kpiData.activeProjects
      : Array.isArray(metrics?.activeProjects)
        ? metrics.activeProjects.length
        : 0;
  const pendingRequestsCount =
    kpiData.pendingTechnicalRequests ?? kpiData.pendingRequests ?? 0;
  const openTicketsCount =
    kpiData.openSupportTickets ?? kpiData.openTickets ?? 0;
  const credentialsCount =
    kpiData.credentialsCount ?? metrics?.credentialsCount ?? 0;

  const renderOverviewContent = () => (
    <div className="it-module-container" data-testid="it-overview-workspace">
      {/* ── Overview Module Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title">IT Department Overview & Operational Pulse</h2>
        </div>
      </div>

      {metricsError && (
        <div className="it-alert-banner it-alert-error">
          <span>⚠️ {metricsError}</span>
          <button
            type="button"
            className="it-btn it-btn-sm it-btn-secondary"
            onClick={loadDashboardData}
          >
            Retry Query
          </button>
        </div>
      )}

      {/* ── KPI METRICS GRID ── */}
      <div className="it-kpi-grid">
        {/* My Open Tasks */}
        <div
          className="it-kpi-card it-kpi-clickable"
          onClick={() => switchTab('tasks')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && switchTab('tasks')}
        >
          <div className="it-kpi-header">
            <span className="it-kpi-label">My Open Tasks</span>
          </div>
          <div className="it-kpi-value">
            {loadingMetrics ? '...' : (kpiData.myOpenTasks ?? 0)}
          </div>
        </div>

        {/* Overdue Tasks */}
        <div
          className="it-kpi-card it-kpi-clickable"
          onClick={() => switchTab('tasks')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && switchTab('tasks')}
        >
          <div className="it-kpi-header">
            <span className="it-kpi-label">Overdue Tasks</span>
          </div>
          <div className={`it-kpi-value ${(kpiData.overdueTasks ?? 0) > 0 ? 'status-danger' : ''}`}>
            {loadingMetrics ? '...' : (kpiData.overdueTasks ?? 0)}
          </div>
        </div>

        {/* Active Projects (Fixed: Displays actual count, never blank) */}
        <div
          className="it-kpi-card it-kpi-clickable"
          onClick={() => switchTab('projects')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && switchTab('projects')}
        >
          <div className="it-kpi-header">
            <span className="it-kpi-label">Active Projects</span>
          </div>
          <div className="it-kpi-value">
            {loadingMetrics ? '...' : activeProjectsCount}
          </div>
        </div>

        {/* Pending Technical Requests */}
        <div
          className="it-kpi-card it-kpi-clickable"
          onClick={() => switchTab('requests')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && switchTab('requests')}
        >
          <div className="it-kpi-header">
            <span className="it-kpi-label">Pending Requests</span>
          </div>
          <div className={`it-kpi-value ${pendingRequestsCount > 0 ? 'status-warning' : ''}`}>
            {loadingMetrics ? '...' : pendingRequestsCount}
          </div>
        </div>

        {/* Open Bugs */}
        <div
          className="it-kpi-card it-kpi-clickable"
          onClick={() => switchTab('bugs')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && switchTab('bugs')}
        >
          <div className="it-kpi-header">
            <span className="it-kpi-label">Open Bugs</span>
          </div>
          <div className={`it-kpi-value ${(kpiData.openBugs ?? 0) > 0 ? 'status-danger' : ''}`}>
            {loadingMetrics ? '...' : (kpiData.openBugs ?? 0)}
          </div>
        </div>

        {/* Support Tickets */}
        <div
          className="it-kpi-card it-kpi-clickable"
          onClick={() => switchTab('tickets')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && switchTab('tickets')}
        >
          <div className="it-kpi-header">
            <span className="it-kpi-label">Support Tickets</span>
          </div>
          <div className="it-kpi-value">
            {loadingMetrics ? '...' : openTicketsCount}
          </div>
        </div>

        {/* Upcoming Renewals */}
        <div
          className="it-kpi-card it-kpi-clickable"
          onClick={() => switchTab('infrastructure')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && switchTab('infrastructure')}
        >
          <div className="it-kpi-header">
            <span className="it-kpi-label">Upcoming Renewals</span>
          </div>
          <div className="it-kpi-value">
            {loadingMetrics ? '...' : (kpiData.upcomingRenewals ?? 0)}
          </div>
        </div>

        {/* Secure Vault Keys */}
        <div
          className="it-kpi-card it-kpi-clickable"
          onClick={() => switchTab('credentials')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && switchTab('credentials')}
        >
          <div className="it-kpi-header">
            <span className="it-kpi-label">Secure Vault Keys</span>
          </div>
          <div className="it-kpi-value">
            {loadingMetrics ? '...' : credentialsCount}
          </div>
        </div>
      </div>

      {/* ── QUICK ACTIONS TOOLBAR ── */}
      <div className="it-quick-actions-bar">
        <div className="it-qa-header">
          <ITLucideIcon name="zap" size={16} color="#ea580c" />
          <span className="it-qa-title">Quick Actions</span>
        </div>
        <div className="it-qa-group">
          <button
            type="button"
            className="it-qa-btn it-qa-btn-primary"
            onClick={() => switchTab('tasks', { action: 'new' })}
          >
            <ITLucideIcon name="plus" size={14} color="#ffffff" />
            <span>Create IT Task</span>
          </button>
          <button
            type="button"
            className="it-qa-btn"
            onClick={() => switchTab('requests', { action: 'new' })}
          >
            <ITLucideIcon name="fileText" size={14} color="#ea580c" />
            <span>Submit Request</span>
          </button>
          <button
            type="button"
            className="it-qa-btn"
            onClick={() => switchTab('tickets', { action: 'new' })}
          >
            <ITLucideIcon name="helpCircle" size={14} color="#0284c7" />
            <span>Create Ticket</span>
          </button>
          <button
            type="button"
            className="it-qa-btn"
            onClick={() => switchTab('projects', { action: 'new' })}
          >
            <ITLucideIcon name="folder" size={14} color="#7c3aed" />
            <span>Add IT Project</span>
          </button>
          <button
            type="button"
            className="it-qa-btn"
            onClick={() => switchTab('bugs', { action: 'new' })}
          >
            <ITLucideIcon name="alertOctagon" size={14} color="#dc2626" />
            <span>Report Bug</span>
          </button>
        </div>
      </div>

      {/* ── MAIN OPERATIONS 2-COLUMN GRID ── */}
      <div className="it-ops-main-grid">
        {/* ── LEFT COLUMN: TASKS & PROJECTS OVERVIEW ── */}
        <div className="it-ops-column">
          {/* Card B1: Tasks & Workload */}
          <div className="it-ops-card">
            <div className="it-ops-card-header">
              <div className="it-ops-card-header-left">
                <ITLucideIcon name="checkSquare" size={16} color="#ea580c" />
                <h3 className="it-ops-card-title">Tasks & Workload Overview</h3>
                <span className="it-ops-badge-count">{filteredTasks.length}</span>
              </div>
              <div className="it-ops-filter-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className={`it-btn it-btn-xs ${tasksFilter === 'all' ? 'it-btn-primary' : 'it-btn-secondary'}`}
                    onClick={() => setTasksFilter('all')}
                  >
                    Active
                  </button>
                  <button
                    type="button"
                    className={`it-btn it-btn-xs ${tasksFilter === 'in_progress' ? 'it-btn-primary' : 'it-btn-secondary'}`}
                    onClick={() => setTasksFilter('in_progress')}
                  >
                    In Progress
                  </button>
                  <button
                    type="button"
                    className={`it-btn it-btn-xs ${tasksFilter === 'urgent' ? 'it-btn-primary' : 'it-btn-secondary'}`}
                    onClick={() => setTasksFilter('urgent')}
                  >
                    Urgent
                  </button>
                </div>
                <button
                  type="button"
                  className="it-ops-link-btn"
                  onClick={() => switchTab('tasks')}
                >
                  View All &rarr;
                </button>
              </div>
            </div>

            <div className="it-ops-card-body">
              {loadingMetrics ? (
                <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  Loading IT tasks...
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="it-ops-empty">
                  <div className="it-ops-empty-icon">📋</div>
                  <div className="it-ops-empty-text">No active tasks in this view</div>
                  <div className="it-ops-empty-sub">
                    {tasksFilter === 'urgent'
                      ? 'No urgent or overdue tasks found. All workloads are healthy.'
                      : 'Create a new engineering or infrastructure task to track deliverables.'}
                  </div>
                  <button
                    type="button"
                    className="it-ops-empty-btn"
                    onClick={() => switchTab('tasks', { action: 'new' })}
                  >
                    + Create Task
                  </button>
                </div>
              ) : (
                filteredTasks.slice(0, 5).map((task) => {
                  const isOverdue =
                    task.dueDate &&
                    new Date(task.dueDate) < new Date() &&
                    task.status !== 'Completed';

                  return (
                    <div
                      key={task._id || task.taskId}
                      className="it-ops-task-row"
                      onClick={() => switchTab('tasks')}
                    >
                      <div className="it-ops-task-info">
                        <span className="it-ops-task-title">{task.title}</span>
                        <div className="it-ops-task-meta">
                          {task.taskId && (
                            <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                              {task.taskId}
                            </span>
                          )}
                          <span>•</span>
                          <span>Due: {formatDate(task.dueDate)}</span>
                          {isOverdue && (
                            <span style={{ color: '#dc2626', fontWeight: 700 }}>
                              (Overdue)
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="it-ops-task-badges">
                        <span
                          className={`it-badge it-badge-${task.priority === 'Urgent'
                              ? 'danger'
                              : task.priority === 'High'
                                ? 'warning'
                                : 'neutral'
                            }`}
                        >
                          {task.priority || 'Normal'}
                        </span>
                        <span
                          className={`it-badge it-badge-${task.status === 'Completed'
                              ? 'success'
                              : task.status === 'In Progress'
                                ? 'info'
                                : 'neutral'
                            }`}
                        >
                          {task.status || 'To Do'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Card B2: Active Projects Progress */}
          <div className="it-ops-card">
            <div className="it-ops-card-header">
              <div className="it-ops-card-header-left">
                <ITLucideIcon name="folder" size={16} color="#7c3aed" />
                <h3 className="it-ops-card-title">Active Project Delivery Progress</h3>
                <span className="it-ops-badge-count">
                  {metrics?.activeProjects?.length || 0}
                </span>
              </div>
              <button
                type="button"
                className="it-ops-link-btn"
                onClick={() => switchTab('projects')}
              >
                View All &rarr;
              </button>
            </div>

            <div className="it-ops-card-body">
              {loadingMetrics ? (
                <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  Loading delivery progress...
                </div>
              ) : !metrics?.activeProjects || metrics.activeProjects.length === 0 ? (
                <div className="it-ops-empty">
                  <div className="it-ops-empty-icon">🚀</div>
                  <div className="it-ops-empty-text">No active delivery projects</div>
                  <div className="it-ops-empty-sub">
                    Start a new IT project to monitor milestones, sprints, and delivery health.
                  </div>
                  <button
                    type="button"
                    className="it-ops-empty-btn"
                    onClick={() => switchTab('projects', { action: 'new' })}
                  >
                    + Add IT Project
                  </button>
                </div>
              ) : (
                metrics.activeProjects.slice(0, 4).map((proj) => {
                  const pct = Math.min(Math.max(proj.progress || 0, 0), 100);
                  const isDelayed = proj.health === 'Delayed';
                  const isAtRisk = proj.health === 'At Risk';

                  return (
                    <div
                      key={proj._id || proj.projectId}
                      className="it-ops-proj-row"
                      onClick={() => switchTab('projects')}
                    >
                      <div className="it-ops-proj-top">
                        <span className="it-ops-proj-name">{proj.name}</span>
                        <span
                          className={`it-badge it-badge-${isDelayed ? 'danger' : isAtRisk ? 'warning' : 'success'
                            }`}
                        >
                          {proj.health || 'On Track'}
                        </span>
                      </div>
                      <div className="it-ops-proj-bar-wrap">
                        <div className="it-ops-proj-track">
                          <div
                            className="it-ops-proj-fill"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: isDelayed
                                ? '#dc2626'
                                : isAtRisk
                                  ? '#d97706'
                                  : '#3b82f6',
                            }}
                          />
                        </div>
                        <span className="it-ops-proj-pct">{pct}%</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#64748b' }}>
                        <span>Lead: {proj.ownerName || 'IT Lead'}</span>
                        <span>Target: {formatDate(proj.dueDate)}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* ── RIGHT COLUMN: SUPPORT, ISSUES & ACTIVITY ── */}
        <div className="it-ops-column">
          {/* Card C: Support & Issues Overview */}
          <div className="it-ops-card">
            <div className="it-ops-card-header">
              <div className="it-ops-card-header-left">
                <ITLucideIcon name="alertTriangle" size={16} color="#d97706" />
                <h3 className="it-ops-card-title">Support & Issues Overview</h3>
              </div>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  type="button"
                  className={`it-btn it-btn-xs ${issueTab === 'tickets' ? 'it-btn-primary' : 'it-btn-secondary'}`}
                  onClick={() => setIssueTab('tickets')}
                >
                  Tickets ({metrics?.recentTickets?.length || 0})
                </button>
                <button
                  type="button"
                  className={`it-btn it-btn-xs ${issueTab === 'bugs' ? 'it-btn-primary' : 'it-btn-secondary'}`}
                  onClick={() => setIssueTab('bugs')}
                >
                  Bugs ({metrics?.recentBugs?.length || 0})
                </button>
              </div>
            </div>

            <div className="it-ops-card-body">
              {loadingMetrics ? (
                <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  Loading operational issues...
                </div>
              ) : issueTab === 'tickets' ? (
                !metrics?.recentTickets || metrics.recentTickets.length === 0 ? (
                  <div className="it-ops-empty">
                    <div className="it-ops-empty-icon">🎫</div>
                    <div className="it-ops-empty-text">No active support tickets</div>
                    <div className="it-ops-empty-sub">
                      All client helpdesk inquiries and technical assistance requests are resolved.
                    </div>
                    <button
                      type="button"
                      className="it-ops-empty-btn"
                      onClick={() => switchTab('tickets', { action: 'new' })}
                    >
                      + Create Ticket
                    </button>
                  </div>
                ) : (
                  metrics.recentTickets.slice(0, 4).map((ticket) => (
                    <div
                      key={ticket._id || ticket.ticketId}
                      className="it-ops-issue-row"
                      onClick={() => switchTab('tickets')}
                    >
                      <div className="it-ops-issue-left">
                        <span className="it-ops-issue-id">
                          {ticket.ticketId || '#TICK'}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div className="it-ops-issue-title">{ticket.title}</div>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            {ticket.clientName || 'General Client'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`it-badge it-badge-${ticket.status === 'Open' ? 'warning' : 'info'
                          }`}
                      >
                        {ticket.status}
                      </span>
                    </div>
                  ))
                )
              ) : !metrics?.recentBugs || metrics.recentBugs.length === 0 ? (
                <div className="it-ops-empty">
                  <div className="it-ops-empty-icon">🐞</div>
                  <div className="it-ops-empty-text">No critical defects found</div>
                  <div className="it-ops-empty-sub">
                    No active software defects or QA bugs pending in the triage pipeline.
                  </div>
                  <button
                    type="button"
                    className="it-ops-empty-btn"
                    onClick={() => switchTab('bugs', { action: 'new' })}
                  >
                    + Report Bug
                  </button>
                </div>
              ) : (
                metrics.recentBugs.slice(0, 4).map((bug) => (
                  <div
                    key={bug._id || bug.bugId}
                    className="it-ops-issue-row"
                    onClick={() => switchTab('bugs')}
                  >
                    <div className="it-ops-issue-left">
                      <span className="it-ops-issue-id" style={{ color: '#b91c1c' }}>
                        {bug.bugId || '#BUG'}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="it-ops-issue-title">{bug.title}</div>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          Dev: {bug.assignedDeveloperName || 'Unassigned'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`it-badge it-badge-${bug.severity === 'Critical' ? 'danger' : 'warning'
                        }`}
                    >
                      {bug.severity || bug.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Card A: Recent IT Activity Stream */}
          <div className="it-ops-card">
            <div className="it-ops-card-header">
              <div className="it-ops-card-header-left">
                <ITLucideIcon name="activity" size={16} color="#0284c7" />
                <h3 className="it-ops-card-title">Recent IT Activity</h3>
              </div>
              <button
                type="button"
                className="it-ops-link-btn"
                onClick={() => switchTab('personal-desk')}
              >
                Personal Desk &rarr;
              </button>
            </div>

            <div className="it-ops-card-body">
              {loadingMetrics ? (
                <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  Loading operational stream...
                </div>
              ) : recentActivities.length === 0 ? (
                <div className="it-ops-empty">
                  <div className="it-ops-empty-icon">⚡</div>
                  <div className="it-ops-empty-text">No recent operational activity</div>
                  <div className="it-ops-empty-sub">
                    Recent technical requests, bug reports, and ticket submissions will appear here.
                  </div>
                </div>
              ) : (
                <div className="it-ops-activity-list">
                  {recentActivities.map((act) => (
                    <div
                      key={`${act.type}-${act.id}`}
                      className="it-ops-activity-row"
                      onClick={() => switchTab(act.tab)}
                    >
                      <span className={`it-ops-activity-badge ${act.badgeClass}`}>
                        {act.badge}
                      </span>
                      <div className="it-ops-activity-content">
                        <div className="it-ops-activity-text">
                          <strong>{act.title}</strong>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.73rem', color: '#64748b' }}>
                          <span>{act.person}</span>
                          <span>•</span>
                          <span className="it-ops-activity-time">{formatTimeAgo(act.date)}</span>
                          <span>•</span>
                          <span style={{ fontWeight: 600 }}>{act.status}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <UserLayout pageTitle={getPageTitle()}>
      <div className="it-hub-page">
        {/* ── Active Module Content View ── */}
        {(activeTab === 'overview' || activeTab === 'dashboard') && renderOverviewContent()}

        {activeTab === 'requests' && (
          <ITTechnicalRequestsMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}

        {activeTab === 'projects' && (
          <ITProjectsMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}

        {activeTab === 'tasks' && (
          <ITTasksMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}

        {activeTab === 'bugs' && (
          <ITBugTrackingMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}

        {activeTab === 'tickets' && (
          <ITSupportTicketsMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}

        {activeTab === 'infrastructure' && (
          <ITInfrastructureMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}

        {activeTab === 'gmb' && (
          <ITGmbMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}

        {activeTab === 'credentials' && (
          <ITCredentialsMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}

        {activeTab === 'reports' && (
          <ITReportsMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}

        {activeTab === 'personal-desk' && (
          <ITPersonalDeskMaster isEmbedded={true} onNavigateTab={switchTab} />
        )}
      </div>
    </UserLayout>
  );
}
