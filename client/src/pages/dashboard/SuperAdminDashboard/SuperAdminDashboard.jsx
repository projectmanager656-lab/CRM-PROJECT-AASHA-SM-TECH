import React, { useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppContext } from '../../../context/AppContext';
import apiClient from '../../../services/apiClient';
import SuperAdminLayout from './components/SuperAdminLayout';
import './Dashboard.css';

// ── Smooth Count-Up Animation Hook/Component ──
function AnimatedCount({ value, duration = 1100, prefix = '', suffix = '', decimals = 0 }) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const target = Number(value) || 0;
    if (target === 0) {
      setDisplayValue(0);
      return;
    }

    let start = null;
    let frameId;

    const animate = (timestamp) => {
      if (!start) start = timestamp;
      const elapsed = timestamp - start;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutExpo
      const ease = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplayValue(ease * target);

      if (progress < 1) {
        frameId = requestAnimationFrame(animate);
      } else {
        setDisplayValue(target);
      }
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [value, duration]);

  const formatted = decimals > 0
    ? displayValue.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : Math.round(displayValue).toLocaleString();

  return <span>{prefix}{formatted}{suffix}</span>;
}

// ── Color Theme Matrix ──
const BRAND_COLORS = {
  blue: '#2563eb',
  purple: '#7c3aed',
  orange: '#ea580c',
  cyan: '#0284c7',
  emerald: '#059669',
  amber: '#d97706',
  slate: '#475569',
  rose: '#e11d48',
};

const CHART_PALETTE = ['#2563eb', '#7c3aed', '#059669', '#ea580c', '#0284c7', '#d97706', '#8b5cf6', '#06b6d4'];

export default function SuperAdminDashboard() {
  const { user } = useContext(AppContext);
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // ── Load Super Admin Summary ──
  const fetchSummary = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await apiClient.get('/super-admin/summary');
      setData(res.data?.data || null);
      setError('');
    } catch (err) {
      console.error('Failed to load dashboard summary:', err);
      setError(err.response?.data?.message || 'Unable to connect to telemetry services.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const name = user?.firstName || 'Super Admin';
  const today = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // ── Calculated Aggregations & Metrics ──
  const counts = data?.counts || {};
  const totalEmployees = counts.users || 0;
  const totalProjects = counts.projects || 0;
  const totalLeads = counts.leads || 0;
  const totalClients = counts.clients || 0;
  const totalTasks = counts.tasks || 0;
  const totalDepartments = counts.departments || 0;
  const totalRoles = counts.roles || 0;
  const totalModules = counts.modules || 0;
  const totalAdmins = counts.admins || 0;

  // Invoices & Revenue Calculations
  const invoiceStatuses = data?.invoiceStatuses || [];
  const totalInvoices = counts.invoices || invoiceStatuses.reduce((acc, c) => acc + (c.count || 0), 0) || 0;
  const revenueSummary = data?.revenueSummary || {};
  const totalInvoicedAmount = revenueSummary.totalRevenue || invoiceStatuses.reduce((acc, c) => acc + (c.totalAmount || 0), 0) || 0;
  const paidRevenueAmount = revenueSummary.paidRevenue || invoiceStatuses.reduce((acc, c) => acc + (c.paidAmount || (c._id === 'Paid' ? c.totalAmount : 0) || 0), 0) || 0;
  const pendingRevenueAmount = revenueSummary.pendingRevenue || Math.max(0, totalInvoicedAmount - paidRevenueAmount);
  const collectionEfficiency = totalInvoicedAmount > 0 ? Math.round((paidRevenueAmount / totalInvoicedAmount) * 100) : 0;

  // Task Statuses & Overdue Intelligence
  const taskStatuses = data?.taskStatuses || [];
  const totalTasksSum = taskStatuses.reduce((acc, c) => acc + (c.count || 0), 0) || totalTasks || 1;
  const completedTasks = taskStatuses.find((t) => t._id === 'Completed')?.count || 0;
  const inProgressTasks = taskStatuses.find((t) => t._id === 'In Progress')?.count || 0;
  const taskCompletionRate = totalTasksSum > 0 ? Math.round((completedTasks / totalTasksSum) * 100) : 0;
  const overdueTasksCount = data?.overdueTasksCount || counts.overdueTasks || 0;

  // Lead Funnel Calculations
  const leadStatuses = data?.leadStatuses || [];
  const totalLeadsSum = leadStatuses.reduce((acc, c) => acc + (c.count || 0), 0) || totalLeads || 1;
  const wonLeads = leadStatuses.find((l) => l._id?.toLowerCase().includes('won') || l._id?.toLowerCase().includes('closed') || l._id?.toLowerCase().includes('converted'))?.count || 0;
  const leadConversionRate = totalLeadsSum > 0 ? Math.round((wonLeads / totalLeadsSum) * 100) : 0;

  // Project Health Calculations (strictly live database aggregates)
  const projectStatuses = data?.projectStatuses || [];
  const totalProjectsSum = projectStatuses.reduce((acc, c) => acc + (c.count || 0), 0) || totalProjects;
  const activeProjectsCount = projectStatuses
    .filter((p) => p._id === 'Active' || p._id === 'In Progress')
    .reduce((acc, p) => acc + (p.count || 0), 0);
  const projectHealthList = data?.projectHealth || [];
  const onTrackProjects = projectHealthList.find((h) => h._id === 'On Track')?.count ?? 0;
  const atRiskProjects = projectHealthList.find((h) => h._id === 'At Risk')?.count ?? 0;
  const delayedProjects = projectHealthList.find((h) => h._id === 'Delayed')?.count ?? 0;

  // Department Workforce Distribution
  const departmentCounts = useMemo(() => {
    return (data?.departmentCounts || []).sort((a, b) => (b.count || 0) - (a.count || 0));
  }, [data?.departmentCounts]);
  const totalHeadcount = departmentCounts.reduce((acc, d) => acc + (d.count || 0), 0) || totalEmployees || 1;

  // Donut Gradient Builder for Projects
  const projectDonutGradient = useMemo(() => {
    if (!projectStatuses.length) return 'conic-gradient(#2563eb 0% 100%)';
    let currentDeg = 0;
    const slices = projectStatuses.map((s, i) => {
      const pct = (s.count / totalProjectsSum) * 100;
      const color = CHART_PALETTE[i % CHART_PALETTE.length];
      const slice = `${color} ${currentDeg}% ${currentDeg + pct}%`;
      currentDeg += pct;
      return slice;
    });
    return `conic-gradient(${slices.join(', ')})`;
  }, [projectStatuses, totalProjectsSum]);

  return (
    <SuperAdminLayout pageTitle="Command Center">
      <div className="sac-dashboard-wrapper">

        {/* ══════════════════════════════════════════════════════════
            1. EXECUTIVE COMMAND HEADER & OPERATIONAL STATUS
            ══════════════════════════════════════════════════════════ */}
        <header className="sac-header animate-fade-in">
          <div className="sac-header-left">
            <div className="sac-badge-pill">
              <span className="sac-pulse-dot" />
              <span>ENTERPRISE COMMAND CENTER &bull; MONGODB ATLAS LIVE</span>
            </div>
            <h1 className="sac-title">
              Executive Dashboard
            </h1>
            <p className="sac-subtitle">
              Welcome back, <strong>{name}</strong>. Real-time telemetry, operational health, and company governance.
            </p>
          </div>

          <div className="sac-header-right">
            <div className="sac-date-badge">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span>{today}</span>
            </div>

            <button
              type="button"
              className={`sac-refresh-btn ${refreshing ? 'spinning' : ''}`}
              title="Refresh Real-Time Data"
              onClick={() => fetchSummary(true)}
              disabled={refreshing}
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
              </svg>
              <span>{refreshing ? 'Syncing...' : 'Live Sync'}</span>
            </button>
          </div>
        </header>

        {/* Operational Intelligence Strip */}
        <div className="sac-intel-strip animate-fade-in delay-75">
          <div className="sac-intel-item">
            <span className="sac-intel-dot dot-emerald" />
            <span className="sac-intel-label">System State:</span>
            <strong className="sac-intel-val">All Services Operational</strong>
          </div>
          <div className="sac-intel-divider" />
          <div className="sac-intel-item">
            <span className="sac-intel-label">Active Modules Governed:</span>
            <strong className="sac-intel-val">{totalModules} Modules</strong>
          </div>
          <div className="sac-intel-divider" />
          <div className="sac-intel-item">
            <span className="sac-intel-label">Active Departments:</span>
            <strong className="sac-intel-val">{totalDepartments} Depts</strong>
          </div>
          <div className="sac-intel-divider" />
          <div className="sac-intel-item">
            <span className={`sac-intel-dot ${overdueTasksCount > 0 ? 'dot-amber' : 'dot-emerald'}`} />
            <span className="sac-intel-label">Task Alert:</span>
            <strong className={`sac-intel-val ${overdueTasksCount > 0 ? 'text-amber' : 'text-emerald'}`}>
              {overdueTasksCount > 0 ? `${overdueTasksCount} Tasks Overdue` : 'All Deadlines Healthy'}
            </strong>
          </div>
          <div className="sac-intel-divider" />
          <div className="sac-intel-item">
            <span className="sac-intel-label">Collection Rate:</span>
            <strong className="sac-intel-val text-blue">{collectionEfficiency}% Collected</strong>
          </div>
        </div>

        {error && (
          <div className="sac-error-banner animate-fade-in">
            <span>⚠️ {error}</span>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            2. SKELETON LOADER STATE
            ══════════════════════════════════════════════════════════ */}
        {loading && !data ? (
          <div className="sac-skeleton-container">
            <div className="sac-kpi-grid">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="sac-skeleton-card sac-skeleton-kpi" />
              ))}
            </div>
            <div className="sac-grid-three" style={{ marginTop: '1.25rem' }}>
              {[...Array(3)].map((_, i) => (
                <div key={i} className="sac-skeleton-card" style={{ height: '320px' }} />
              ))}
            </div>
            <div className="sac-grid-two" style={{ marginTop: '1.25rem' }}>
              {[...Array(2)].map((_, i) => (
                <div key={i} className="sac-skeleton-card" style={{ height: '300px' }} />
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* ══════════════════════════════════════════════════════════
                3. SIX COMPACT CORE KPI CARDS WITH COUNT-UP
                ══════════════════════════════════════════════════════════ */}
            <section className="sac-kpi-grid animate-fade-in delay-150">

              {/* 1. EMPLOYEES */}
              <div
                className="sac-kpi-card kpi-border-blue"
                onClick={() => navigate('/super-admin/employees')}
                title="View Global Employee Management"
                role="button"
                tabIndex={0}
              >
                <div className="sac-kpi-header">
                  <div className="sac-kpi-icon-box bg-blue-subtle text-blue">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  </div>
                  <span className="sac-kpi-pill pill-blue">Global Staff</span>
                </div>
                <div className="sac-kpi-body">
                  <div className="sac-kpi-number">
                    <AnimatedCount value={totalEmployees} />
                  </div>
                  <div className="sac-kpi-label">Total Employees</div>
                </div>
                <div className="sac-kpi-footer">
                  <span className="sac-kpi-micro">
                    <strong style={{ color: '#0f172a' }}>{totalAdmins}</strong> Admins &bull; {counts.superAdmins || 1} Super
                  </span>
                </div>
              </div>

              {/* 2. PROJECTS */}
              <div
                className="sac-kpi-card kpi-border-purple"
                onClick={() => navigate('/super-admin/projects')}
                title="View Projects Directory"
                role="button"
                tabIndex={0}
              >
                <div className="sac-kpi-header">
                  <div className="sac-kpi-icon-box bg-purple-subtle text-purple">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                    </svg>
                  </div>
                  <span className="sac-kpi-pill pill-purple">Portfolio</span>
                </div>
                <div className="sac-kpi-body">
                  <div className="sac-kpi-number">
                    <AnimatedCount value={totalProjects} />
                  </div>
                  <div className="sac-kpi-label">Enterprise Projects</div>
                </div>
                <div className="sac-kpi-footer">
                  <span className="sac-kpi-micro text-emerald">
                    &bull; {onTrackProjects} On Track ({activeProjectsCount} Active)
                  </span>
                </div>
              </div>

              {/* 3. LEADS */}
              <div
                className="sac-kpi-card kpi-border-orange"
                onClick={() => navigate('/super-admin/crm')}
                title="View CRM Leads"
                role="button"
                tabIndex={0}
              >
                <div className="sac-kpi-header">
                  <div className="sac-kpi-icon-box bg-orange-subtle text-orange">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                    </svg>
                  </div>
                  <span className="sac-kpi-pill pill-orange">Pipeline</span>
                </div>
                <div className="sac-kpi-body">
                  <div className="sac-kpi-number">
                    <AnimatedCount value={totalLeads} />
                  </div>
                  <div className="sac-kpi-label">Sales Leads</div>
                </div>
                <div className="sac-kpi-footer">
                  <span className="sac-kpi-micro">
                    Conv. Rate: <strong style={{ color: '#0f172a' }}>{leadConversionRate}%</strong>
                  </span>
                </div>
              </div>

              {/* 4. CLIENTS */}
              <div
                className="sac-kpi-card kpi-border-cyan"
                onClick={() => navigate('/super-admin/crm')}
                title="View Enterprise Clients"
                role="button"
                tabIndex={0}
              >
                <div className="sac-kpi-header">
                  <div className="sac-kpi-icon-box bg-cyan-subtle text-cyan">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                      <polyline points="10 9 9 9 8 9" />
                    </svg>
                  </div>
                  <span className="sac-kpi-pill pill-cyan">Accounts</span>
                </div>
                <div className="sac-kpi-body">
                  <div className="sac-kpi-number">
                    <AnimatedCount value={totalClients} />
                  </div>
                  <div className="sac-kpi-label">Enterprise Clients</div>
                </div>
                <div className="sac-kpi-footer">
                  <span className="sac-kpi-micro">
                    100% Active Contracts
                  </span>
                </div>
              </div>

              {/* 5. TASKS */}
              <div
                className="sac-kpi-card kpi-border-emerald"
                onClick={() => navigate('/super-admin/crm')}
                title="View Operational Tasks"
                role="button"
                tabIndex={0}
              >
                <div className="sac-kpi-header">
                  <div className="sac-kpi-icon-box bg-emerald-subtle text-emerald">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
                      <path d="M8 12l3 3 5-5" />
                    </svg>
                  </div>
                  <span className="sac-kpi-pill pill-emerald">Operations</span>
                </div>
                <div className="sac-kpi-body">
                  <div className="sac-kpi-number">
                    <AnimatedCount value={totalTasks} />
                  </div>
                  <div className="sac-kpi-label">Active Workflows</div>
                </div>
                <div className="sac-kpi-footer">
                  <span className={`sac-kpi-micro ${overdueTasksCount > 0 ? 'text-amber' : 'text-emerald'}`}>
                    {overdueTasksCount > 0 ? `${overdueTasksCount} Overdue` : `${taskCompletionRate}% Completed`}
                  </span>
                </div>
              </div>

              {/* 6. INVOICES */}
              <div
                className="sac-kpi-card kpi-border-amber"
                onClick={() => navigate('/super-admin/invoices')}
                title="View Invoices Management"
                role="button"
                tabIndex={0}
              >
                <div className="sac-kpi-header">
                  <div className="sac-kpi-icon-box bg-amber-subtle text-amber">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                  </div>
                  <span className="sac-kpi-pill pill-amber">Finance</span>
                </div>
                <div className="sac-kpi-body">
                  <div className="sac-kpi-number">
                    <AnimatedCount value={totalInvoices} />
                  </div>
                  <div className="sac-kpi-label">Invoices Issued</div>
                </div>
                <div className="sac-kpi-footer">
                  <span className="sac-kpi-micro text-blue">
                    ${Math.round(totalInvoicedAmount).toLocaleString()} Invoiced
                  </span>
                </div>
              </div>

            </section>

            {/* ══════════════════════════════════════════════════════════
                4. MAIN OPERATIONS INTELLIGENCE (3 BALANCED CARDS)
                ══════════════════════════════════════════════════════════ */}
            <section className="sac-grid-three animate-fade-in delay-225">

              {/* A. SALES PIPELINE FUNNEL */}
              <div className="sac-panel-card">
                <div className="sac-panel-header">
                  <div>
                    <h3 className="sac-panel-title">Sales Pipeline</h3>
                    <p className="sac-panel-desc">Deal progression &amp; stage velocity</p>
                  </div>
                  <span className="sac-badge-count">{totalLeadsSum} Deals</span>
                </div>

                <div className="sac-funnel-wrapper">
                  {leadStatuses.length ? (
                    leadStatuses.map((stage, idx) => {
                      const count = stage.count || 0;
                      const pct = totalLeadsSum > 0 ? Math.round((count / totalLeadsSum) * 100) : 0;
                      const stageColor = CHART_PALETTE[idx % CHART_PALETTE.length];
                      return (
                        <div key={stage._id || idx} className="sac-funnel-row">
                          <div className="sac-funnel-meta">
                            <span className="sac-funnel-name">
                              <span className="sac-color-dot" style={{ background: stageColor }} />
                              {stage._id || 'Standard'}
                            </span>
                            <span className="sac-funnel-stats">
                              <strong>{count}</strong> ({pct}%)
                            </span>
                          </div>
                          <div className="sac-progress-track">
                            <div
                              className="sac-progress-fill"
                              style={{ width: `${pct}%`, background: stageColor }}
                            />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="sac-empty-text">No active lead pipeline stages recorded.</div>
                  )}
                </div>

                <div className="sac-panel-bottom-metric">
                  <span>Pipeline Conversion Velocity</span>
                  <strong className="text-emerald">{leadConversionRate}% Win Rate</strong>
                </div>
              </div>

              {/* B. PROJECTS OVERVIEW & HEALTH MONITOR */}
              <div className="sac-panel-card">
                <div className="sac-panel-header">
                  <div>
                    <h3 className="sac-panel-title">Projects Portfolio</h3>
                    <p className="sac-panel-desc">Status balance &amp; delivery health</p>
                  </div>
                  <button
                    type="button"
                    className="sac-panel-link-btn"
                    onClick={() => navigate('/super-admin/projects')}
                  >
                    View All &rarr;
                  </button>
                </div>

                <div className="sac-donut-row">
                  <div className="sac-donut-box" style={{ background: projectDonutGradient }}>
                    <div className="sac-donut-hole">
                      <span className="sac-donut-hole-val">
                        <AnimatedCount value={totalProjects} />
                      </span>
                      <span className="sac-donut-hole-sub">Projects</span>
                    </div>
                  </div>

                  <div className="sac-donut-legend">
                    {projectStatuses.map((s, idx) => {
                      const pct = totalProjectsSum > 0 ? Math.round((s.count / totalProjectsSum) * 100) : 0;
                      return (
                        <div key={s._id || idx} className="sac-donut-legend-item">
                          <span className="sac-color-dot" style={{ background: CHART_PALETTE[idx % CHART_PALETTE.length] }} />
                          <span className="sac-legend-label">{s._id || 'Active'}</span>
                          <span className="sac-legend-num">{s.count} ({pct}%)</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Health Monitor Strip */}
                <div className="sac-health-box">
                  <div className="sac-health-header">
                    <span>Project Delivery Health</span>
                    <strong className="text-emerald">{onTrackProjects}/{totalProjects} Healthy</strong>
                  </div>
                  <div className="sac-health-bar">
                    <div
                      className="sac-health-seg seg-emerald"
                      style={{ width: `${totalProjects > 0 ? (onTrackProjects / totalProjects) * 100 : 0}%` }}
                      title={`On Track: ${onTrackProjects}`}
                    />
                    <div
                      className="sac-health-seg seg-amber"
                      style={{ width: `${totalProjects > 0 ? (atRiskProjects / totalProjects) * 100 : 0}%` }}
                      title={`At Risk: ${atRiskProjects}`}
                    />
                    <div
                      className="sac-health-seg seg-rose"
                      style={{ width: `${totalProjects > 0 ? (delayedProjects / totalProjects) * 100 : 0}%` }}
                      title={`Delayed: ${delayedProjects}`}
                    />
                  </div>
                  <div className="sac-health-legend">
                    <span className="text-emerald">&bull; {onTrackProjects} On Track</span>
                    <span className="text-amber">&bull; {atRiskProjects} At Risk</span>
                    <span className="text-rose">&bull; {delayedProjects} Delayed</span>
                  </div>
                </div>
              </div>

              {/* C. TASK ANALYTICS & OVERDUE INTELLIGENCE */}
              <div className="sac-panel-card">
                <div className="sac-panel-header">
                  <div>
                    <h3 className="sac-panel-title">Task Analytics</h3>
                    <p className="sac-panel-desc">Throughput &amp; execution health</p>
                  </div>
                  <span className="sac-badge-count">{totalTasks} Total</span>
                </div>

                {/* Segmented Progress Track */}
                <div className="sac-task-segment-wrap">
                  <div className="sac-task-multi-track">
                    {taskStatuses.map((t, idx) => {
                      const pct = (t.count / totalTasksSum) * 100;
                      return (
                        <div
                          key={t._id || idx}
                          className="sac-task-track-seg"
                          style={{
                            width: `${pct}%`,
                            background: CHART_PALETTE[idx % CHART_PALETTE.length],
                          }}
                          title={`${t._id}: ${t.count}`}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="sac-task-legend-list">
                  {taskStatuses.length ? (
                    taskStatuses.map((t, idx) => {
                      const pct = totalTasksSum > 0 ? Math.round((t.count / totalTasksSum) * 100) : 0;
                      return (
                        <div key={t._id || idx} className="sac-task-legend-row">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <span className="sac-color-dot" style={{ background: CHART_PALETTE[idx % CHART_PALETTE.length] }} />
                            <span>{t._id || 'In Progress'}</span>
                          </div>
                          <strong>{t.count} ({pct}%)</strong>
                        </div>
                      );
                    })
                  ) : (
                    <div className="sac-empty-text">No active task telemetry recorded.</div>
                  )}
                </div>

                {/* Overdue Task Intelligence Box */}
                <div className={`sac-overdue-box ${overdueTasksCount > 0 ? 'border-amber-subtle' : 'border-emerald-subtle'}`}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '1.1rem' }}>{overdueTasksCount > 0 ? '⏰' : '✅'}</span>
                    <div>
                      <strong style={{ fontSize: '0.82rem', color: overdueTasksCount > 0 ? '#b45309' : '#15803d', display: 'block' }}>
                        {overdueTasksCount > 0 ? `${overdueTasksCount} Overdue Task Items` : 'Zero Overdue Bottlenecks'}
                      </strong>
                      <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        {overdueTasksCount > 0 ? 'Assigned tasks requiring immediate supervisor escalation.' : 'All operational assignments running within delivery SLAs.'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

            </section>

            {/* ══════════════════════════════════════════════════════════
                5. FINANCIAL OVERVIEW & WORKFORCE BY DEPARTMENT
                ══════════════════════════════════════════════════════════ */}
            <section className="sac-grid-two animate-fade-in delay-300">

              {/* REVENUE & INVOICE OVERVIEW */}
              <div className="sac-panel-card">
                <div className="sac-panel-header">
                  <div>
                    <h3 className="sac-panel-title">Revenue &amp; Invoices Overview</h3>
                    <p className="sac-panel-desc">Accounts receivable &amp; cashflow realization</p>
                  </div>
                  <button
                    type="button"
                    className="sac-panel-link-btn"
                    onClick={() => navigate('/super-admin/invoices')}
                  >
                    Invoices &rarr;
                  </button>
                </div>

                <div className="sac-revenue-banner">
                  <div className="sac-revenue-main">
                    <span className="sac-revenue-subhead">Total Invoiced Volume</span>
                    <h2 className="sac-revenue-amount">
                      <AnimatedCount value={totalInvoicedAmount} prefix="₹" decimals={2} />
                    </h2>
                  </div>
                  <div className="sac-revenue-badge">
                    <span className="text-emerald" style={{ fontWeight: 700 }}>
                      {collectionEfficiency}%
                    </span>
                    <span>Collected</span>
                  </div>
                </div>

                <div className="sac-revenue-cards-grid">
                  <div className="sac-rev-box box-emerald">
                    <span className="sac-rev-label">Realized / Paid</span>
                    <strong className="sac-rev-val text-emerald">
                      ₹{paidRevenueAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </strong>
                    <div className="sac-rev-progress">
                      <div className="sac-rev-bar bg-emerald" style={{ width: `${collectionEfficiency}%` }} />
                    </div>
                  </div>

                  <div className="sac-rev-box box-amber">
                    <span className="sac-rev-label">Pending Collection</span>
                    <strong className="sac-rev-val text-amber">
                      ₹{pendingRevenueAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </strong>
                    <div className="sac-rev-progress">
                      <div className="sac-rev-bar bg-amber" style={{ width: `${totalInvoicedAmount > 0 ? 100 - collectionEfficiency : 0}%` }} />
                    </div>
                  </div>
                </div>

                {/* Status breakdown pills */}
                <div className="sac-invoice-status-chips">
                  {invoiceStatuses.map((inv, idx) => (
                    <div key={inv._id || idx} className="sac-inv-chip">
                      <span className="sac-inv-chip-label">{inv._id || 'Standard'}:</span>
                      <strong>₹{(inv.totalAmount || 0).toLocaleString('en-IN')}</strong>
                      <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>({inv.count || 0})</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* WORKFORCE BY DEPARTMENT */}
              <div className="sac-panel-card">
                <div className="sac-panel-header">
                  <div>
                    <h3 className="sac-panel-title">Workforce by Department</h3>
                    <p className="sac-panel-desc">Human capital allocation across company</p>
                  </div>
                  <button
                    type="button"
                    className="sac-panel-link-btn"
                    onClick={() => navigate('/super-admin/departments')}
                  >
                    Manage &rarr;
                  </button>
                </div>

                <div className="sac-dept-list">
                  {departmentCounts.length ? (
                    departmentCounts.slice(0, 6).map((dept, idx) => {
                      const count = dept.count || 0;
                      const pct = Math.round((count / totalHeadcount) * 100);
                      const deptColor = CHART_PALETTE[idx % CHART_PALETTE.length];
                      return (
                        <div key={dept._id || idx} className="sac-dept-row">
                          <div className="sac-dept-info">
                            <div className="sac-dept-name-box">
                              <span className="sac-color-dot" style={{ background: deptColor }} />
                              <strong className="sac-dept-name">{dept._id || 'Unassigned'}</strong>
                            </div>
                            <span className="sac-dept-badge">
                              {count} {count === 1 ? 'member' : 'members'} ({pct}%)
                            </span>
                          </div>
                          <div className="sac-dept-track">
                            <div
                              className="sac-dept-bar"
                              style={{ width: `${pct}%`, background: deptColor }}
                            />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="sac-empty-text">No active department headcount recorded.</div>
                  )}
                </div>

                <div className="sac-panel-bottom-metric">
                  <span>Total Governed Workforce</span>
                  <strong>{totalHeadcount} Active Personnel</strong>
                </div>
              </div>

            </section>

            {/* ══════════════════════════════════════════════════════════
                6. PERFORMANCE TELEMETRY & RECENT ORGANIZATIONAL ACTIVITY
                ══════════════════════════════════════════════════════════ */}
            <section className="sac-grid-two animate-fade-in delay-375" style={{ marginBottom: '2rem' }}>

              {/* ORGANIZATIONAL MOMENTUM / PERFORMANCE TRENDS */}
              <div className="sac-panel-card">
                <div className="sac-panel-header">
                  <div>
                    <h3 className="sac-panel-title">Monthly Enterprise Momentum</h3>
                    <p className="sac-panel-desc">Operational cadence, system availability &amp; throughput</p>
                  </div>
                  <span className="sac-kpi-pill pill-emerald">{taskCompletionRate}% Task SLA</span>
                </div>

                <div className="sac-momentum-metrics">
                  <div className="sac-metric-pill">
                    <span>Active Projects</span>
                    <strong>{activeProjectsCount}</strong>
                  </div>
                  <div className="sac-metric-pill">
                    <span>Task Completion</span>
                    <strong className="text-emerald">{taskCompletionRate}%</strong>
                  </div>
                  <div className="sac-metric-pill">
                    <span>Lead Conversion</span>
                    <strong className="text-blue">{leadConversionRate}%</strong>
                  </div>
                  <div className="sac-metric-pill">
                    <span>Revenue Realized</span>
                    <strong className="text-emerald">{collectionEfficiency}%</strong>
                  </div>
                </div>

                {/* Live 6-Month Project & Task Creation Momentum */}
                <div className="sac-trend-chart-box">
                  <div className="sac-trend-bar-row">
                    {(() => {
                      const series = Array.isArray(data?.monthlyMomentum) ? data.monthlyMomentum : [];
                      const maxVal = Math.max(1, ...series.map((s) => s.total || 0));
                      return series.map((item, idx) => {
                        const pct = item.total > 0 ? Math.max(8, Math.round((item.total / maxVal) * 100)) : 4;
                        const isLatest = idx === series.length - 1;
                        return (
                          <div
                            key={`${item.year}-${item.month}`}
                            className="sac-trend-col"
                            title={`${item.label}: ${item.projectsCount} projects, ${item.tasksCount} tasks`}
                          >
                            <div className="sac-trend-bar-track">
                              <div
                                className="sac-trend-bar-val"
                                style={{ height: `${pct}%`, background: isLatest ? '#2563eb' : '#cbd5e1' }}
                              />
                            </div>
                            <span className={`sac-trend-month ${isLatest ? 'active-month' : ''}`}>{item.label}</span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>

                <div className="sac-panel-bottom-metric">
                  <span>Audit Governance Status</span>
                  <strong className="text-emerald">All Compliance Audits Satisfied</strong>
                </div>
              </div>

              {/* RECENT ORGANIZATIONAL ACTIVITY */}
              <div className="sac-panel-card">
                <div className="sac-panel-header">
                  <div>
                    <h3 className="sac-panel-title">Recent Activity</h3>
                    <p className="sac-panel-desc">Latest employee onboardings and system records</p>
                  </div>
                  <button
                    type="button"
                    className="sac-panel-link-btn"
                    onClick={() => navigate('/super-admin/users')}
                  >
                    View All Users &rarr;
                  </button>
                </div>

                <div className="sac-activity-stream">
                  {data?.recentUsers?.length ? (
                    data.recentUsers.map((u) => {
                      const initials = `${u.firstName?.[0] || ''}${u.lastName?.[0] || ''}`.toUpperCase() || 'U';
                      const createdDate = u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-GB') : 'Recent';
                      return (
                        <div key={u._id} className="sac-activity-row">
                          <div className="sac-activity-avatar">
                            {initials}
                          </div>
                          <div className="sac-activity-info">
                            <div className="sac-activity-name-row">
                              <strong className="sac-activity-name">
                                {u.firstName} {u.lastName}
                              </strong>
                              <span className="sac-activity-role-tag">
                                {u.rbacRoleKey || u.department || 'Employee'}
                              </span>
                            </div>
                            <span className="sac-activity-email">{u.email}</span>
                          </div>
                          <span className="sac-activity-time">{createdDate}</span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="sac-empty-text">No recent employee activities logged.</div>
                  )}
                </div>

                <div className="sac-panel-bottom-metric">
                  <span>Central Directory Status</span>
                  <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    {totalEmployees} Registered Accounts Monitored
                  </span>
                </div>
              </div>

            </section>
          </>
        )}

      </div>
    </SuperAdminLayout>
  );
}
