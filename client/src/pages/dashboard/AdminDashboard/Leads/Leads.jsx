import React, { useState, useEffect, useContext, useMemo, useCallback } from 'react';
import AdminLayout from '../components/AdminLayout';
import apiClient from '../../../../services/apiClient';
import { AppContext } from '../../../../context/AppContext';
import BDLeadsWorkspace from '../../UserDashboard/users/Leads/Leads';
import LeadDetailDrawer from '../../UserDashboard/users/Leads/LeadDetailDrawer';
import LeadFormModal from '../../UserDashboard/users/Leads/LeadFormModal';
import BDActivitiesMaster from '../../UserDashboard/departments/BDActivitiesMaster';
import BDDealsMaster from '../../UserDashboard/departments/BDDealsMaster';
import BDCommercialDocumentsMaster from '../../UserDashboard/departments/BDCommercialDocumentsMaster';
import BDReportsAnalyticsMaster from '../../UserDashboard/departments/BDReportsAnalyticsMaster';
import BDMeetingsMaster from '../../UserDashboard/departments/BDMeetingsMaster';
import '../../UserDashboard/departments/BusinessDevelopment.css';
import './Leads.css';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const formatDate = (val) =>
  val
    ? new Date(val).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const PIPELINE_STAGES = [
  'New',
  'Contacted',
  'Qualified',
  'Meeting',
  'Proposal',
  'Negotiation',
  'Won',
  'Lost',
];

export default function AdminLeads({ Layout = AdminLayout }) {
  const { user, can } = useContext(AppContext) || {};
  const [activeTab, setActiveTab] = useState('overview');
  const [allLeads, setAllLeads] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [teamOverview, setTeamOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);

  // Admin Queue inline assign selection map { [leadId]: employeeId }
  const [queueAssignee, setQueueAssignee] = useState({});
  const [assigningLeadId, setAssigningLeadId] = useState('');

  // Follow-ups & Meetings sub-tab state
  const [followUps, setFollowUps] = useState([]);
  const [followUpRange, setFollowUpRange] = useState('all');
  const [followUpMetrics, setFollowUpMetrics] = useState({});
  const [followUpSearch, setFollowUpSearch] = useState('');
  const [followUpSubView, setFollowUpSubView] = useState('follow-ups'); // 'follow-ups' | 'meetings'
  const [selectedFollowUpIds, setSelectedFollowUpIds] = useState([]);
  const [bulkFollowUpOwner, setBulkFollowUpOwner] = useState('');
  const [bulkFollowUpDate, setBulkFollowUpDate] = useState('');

  // Modal & Drawer
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [drawerTab, setDrawerTab] = useState('overview');
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [allLeadsOwnerFilter, setAllLeadsOwnerFilter] = useState('all');

  const canCreate = !can || can('crm', 'leads', 'create');
  const canAssign = !can || can('crm', 'leads', 'assign');
  const canExport = !can || can('crm', 'leads', 'export');

  const loadOverviewData = useCallback(async () => {
    setLoading(true);
    try {
      const [leadsRes, empRes, metricsRes, teamRes] = await Promise.all([
        apiClient.get('/bd/leads').catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/employees').catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/dashboard/metrics').catch(() => ({ data: { data: null } })),
        apiClient.get('/bd/team/overview', { params: { period: 'this_month' } }).catch(() => ({ data: { data: null } })),
      ]);
      setAllLeads(Array.isArray(leadsRes.data?.data) ? leadsRes.data.data : []);
      setEmployees(Array.isArray(empRes.data?.data) ? empRes.data.data : []);
      setMetrics(metricsRes.data?.data || null);
      setTeamOverview(teamRes.data?.data || null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFollowUpsData = useCallback(async () => {
    try {
      const params = followUpRange !== 'all' ? { range: followUpRange } : {};
      const [fuRes, fuMetricsRes] = await Promise.all([
        apiClient.get('/bd/follow-ups', { params }).catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/follow-ups/dashboard-metrics').catch(() => ({ data: { data: {} } })),
      ]);
      setFollowUps(Array.isArray(fuRes.data?.data) ? fuRes.data.data : []);
      setFollowUpMetrics(fuMetricsRes.data?.data || {});
    } catch {
      setFollowUps([]);
    }
  }, [followUpRange]);

  useEffect(() => {
    loadOverviewData();
  }, [loadOverviewData]);

  useEffect(() => {
    if (activeTab === 'follow-ups') {
      loadFollowUpsData();
    }
  }, [activeTab, loadFollowUpsData]);

  const unassignedLeads = useMemo(
    () => allLeads.filter((l) => !l.owner || !l.owner._id),
    [allLeads]
  );

  const stageBreakdown = useMemo(() => {
    const total = allLeads.length || 1;
    return PIPELINE_STAGES.map((stage) => {
      const items = allLeads.filter((l) => l.status === stage);
      const value = items.reduce((s, l) => s + (Number(l.dealValue || l.estimatedValue) || 0), 0);
      return {
        stage,
        count: items.length,
        pct: Math.round((items.length / total) * 100),
        value,
      };
    });
  }, [allLeads]);

  const sourceBreakdown = useMemo(() => {
    const map = {};
    allLeads.forEach((l) => {
      const src = l.source || 'Direct';
      if (!map[src]) map[src] = { source: src, count: 0, won: 0, value: 0 };
      map[src].count += 1;
      if (l.status === 'Won' || l.status === 'Converted') map[src].won += 1;
      map[src].value += Number(l.dealValue || l.estimatedValue) || 0;
    });
    return Object.values(map).sort((a, b) => b.count - a.count);
  }, [allLeads]);

  const qualifiedCount = useMemo(
    () => allLeads.filter((l) => l.status === 'Qualified' || l.qualification?.isQualified === true).length,
    [allLeads]
  );
  const wonCount = useMemo(
    () => allLeads.filter((l) => l.status === 'Won' || l.status === 'Converted').length,
    [allLeads]
  );
  const openPipelineVal = useMemo(
    () =>
      allLeads
        .filter((l) => !['Won', 'Lost', 'Converted', 'Unqualified'].includes(l.status))
        .reduce((s, l) => s + (Number(l.estimatedValue) || 0), 0),
    [allLeads]
  );
  const conversionRate = allLeads.length > 0 ? ((wonCount / allLeads.length) * 100).toFixed(1) : '0.0';

  const handleQueueAssign = async (leadId) => {
    const targetEmp = queueAssignee[leadId];
    if (!targetEmp) return alert('Select a BD employee first');
    setAssigningLeadId(leadId);
    try {
      await apiClient.patch(`/bd/leads/${leadId}/assign`, {
        assigneeId: targetEmp,
        reason: 'Assigned by Admin from Unassigned Admin Queue',
      });
      setQueueAssignee((prev) => ({ ...prev, [leadId]: '' }));
      await loadOverviewData();
      setWorkspaceRefreshKey((k) => k + 1);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign lead');
    } finally {
      setAssigningLeadId('');
    }
  };

  const handleFollowUpStatus = async (actId, status) => {
    try {
      if (status === 'Rescheduled') {
        const newDate = window.prompt('Enter new follow-up date (YYYY-MM-DD):');
        if (!newDate) return;
        await apiClient.patch(`/bd/follow-ups/${actId}`, { status: 'Rescheduled', rescheduledTo: newDate });
      } else {
        await apiClient.patch(`/bd/follow-ups/${actId}`, { status });
      }
      await loadFollowUpsData();
      await loadOverviewData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update follow-up');
    }
  };

  const handleBulkFollowUpAssign = async () => {
    if (!bulkFollowUpOwner || selectedFollowUpIds.length === 0) return;
    try {
      await apiClient.post('/bd/follow-ups/bulk-assign', {
        ids: selectedFollowUpIds,
        assigneeId: bulkFollowUpOwner,
        reason: 'Bulk assigned by Admin',
      });
      setSelectedFollowUpIds([]);
      setBulkFollowUpOwner('');
      await loadFollowUpsData();
    } catch (err) {
      alert(err.response?.data?.message || 'Bulk follow-up assignment failed');
    }
  };

  const handleBulkFollowUpReschedule = async () => {
    if (!bulkFollowUpDate || selectedFollowUpIds.length === 0) return;
    try {
      await apiClient.post('/bd/follow-ups/bulk-reschedule', {
        ids: selectedFollowUpIds,
        date: bulkFollowUpDate,
        reason: 'Bulk rescheduled by Admin',
      });
      setSelectedFollowUpIds([]);
      setBulkFollowUpDate('');
      await loadFollowUpsData();
    } catch (err) {
      alert(err.response?.data?.message || 'Bulk follow-up reschedule failed');
    }
  };

  const filteredFollowUps = useMemo(() => {
    const q = followUpSearch.trim().toLowerCase();
    if (!q) return followUps;
    return followUps.filter((f) => {
      const text = [
        f.title,
        f.notes,
        f.lead?.name,
        f.lead?.company,
        f.lead?.leadCode,
        f.user?.firstName,
        f.user?.lastName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [followUps, followUpSearch]);

  const handleExportQueueCSV = () => {
    if (!allLeads.length) return alert('No leads available to export');
    const headers = ['Lead Code', 'Company', 'Contact Person', 'Email', 'Phone', 'Stage', 'Priority', 'Score', 'Value', 'Source', 'Owner'];
    const rows = allLeads.map((l) => [
      `"${l.leadCode || ''}"`,
      `"${(l.company || l.name || '').replace(/"/g, '""')}"`,
      `"${(l.contactPerson || l.name || '').replace(/"/g, '""')}"`,
      `"${l.email || ''}"`,
      `"${l.phone || ''}"`,
      `"${l.status || ''}"`,
      `"${l.priority || ''}"`,
      `"${l.leadScore || 0}"`,
      `"${l.dealValue || l.estimatedValue || 0}"`,
      `"${l.source || ''}"`,
      `"${l.owner ? `${l.owner.firstName || ''} ${l.owner.lastName || ''}`.trim() : 'Unassigned'}"`,
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.setAttribute('href', encodeURI(csv));
    a.setAttribute('download', `admin_leads_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const TABS = [
    { key: 'overview', label: 'Overview', badge: unassignedLeads.length > 0 ? `${unassignedLeads.length} queue` : null },
    { key: 'all-leads', label: 'All Leads', badge: allLeads.length },
    { key: 'pipeline', label: 'Pipeline' },
    { key: 'follow-ups', label: 'Follow-ups', badge: followUpMetrics?.overdue || metrics?.followUps?.overdue || null },
    { key: 'activities', label: 'Activities' },
    { key: 'opportunities', label: 'Opportunities' },
    { key: 'quotations', label: 'Quotations' },
    { key: 'reports', label: 'Reports' },
  ];

  return (
    <Layout pageTitle="Leads Management" pageSubtitle="Business Development Lead Control Center">
      <div className="admin-leads-shell">
        <div className="admin-leads-header">
          <div>
            <h1 className="admin-leads-title">Leads Management Control Center</h1>
            <p className="admin-leads-subtitle">
              Full organization-wide BD lead lifecycle: unassigned queue, pipeline, follow-ups, opportunities, quotations, conversion &amp; reports.
            </p>
          </div>
          <div className="admin-leads-header-actions">
            {canExport && (
              <button type="button" className="admin-leads-btn-outline" onClick={handleExportQueueCSV}>
                Export CSV
              </button>
            )}
            <button
              type="button"
              className="admin-leads-btn-outline"
              onClick={() => {
                loadOverviewData();
                if (activeTab === 'follow-ups') loadFollowUpsData();
                setWorkspaceRefreshKey((k) => k + 1);
              }}
            >
              Refresh
            </button>
            {canCreate && (
              <button
                type="button"
                className="admin-leads-btn-primary"
                onClick={() => {
                  setEditingLead(null);
                  setIsFormModalOpen(true);
                }}
              >
                + New Lead
              </button>
            )}
          </div>
        </div>

        {/* ── 8-Tab Navigation ── */}
        <div className="admin-leads-tabs" role="tablist" aria-label="Admin Leads sections">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={activeTab === t.key}
              className={`admin-leads-tab ${activeTab === t.key ? 'active' : ''}`}
              onClick={() => {
                if (t.key === 'all-leads') setAllLeadsOwnerFilter('all');
                setActiveTab(t.key);
              }}
            >
              <span>{t.label}</span>
              {t.badge !== null && t.badge !== undefined && t.badge !== 0 && (
                <span className="admin-leads-tab-badge">{t.badge}</span>
              )}
            </button>
          ))}
        </div>

        {/* ── TAB 1: OVERVIEW (KPIs + Unassigned Admin Queue + Pipeline + Team Performance) ── */}
        {activeTab === 'overview' && (
          <>
            <div className="admin-leads-kpi-grid">
              <div className="admin-leads-kpi-card" onClick={() => { setAllLeadsOwnerFilter('all'); setActiveTab('all-leads'); }}>
                <span className="admin-leads-kpi-label">Total Leads</span>
                <span className="admin-leads-kpi-val">{allLeads.length}</span>
                <span className="admin-leads-kpi-sub">Organization-wide</span>
              </div>
              <div className="admin-leads-kpi-card" onClick={() => { setAllLeadsOwnerFilter('unassigned'); setActiveTab('all-leads'); }}>
                <span className="admin-leads-kpi-label">Unassigned Queue</span>
                <span className="admin-leads-kpi-val" style={{ color: '#ea580c' }}>{unassignedLeads.length}</span>
                <span className="admin-leads-kpi-sub">Awaiting assignment</span>
              </div>
              <div className="admin-leads-kpi-card" onClick={() => setActiveTab('pipeline')}>
                <span className="admin-leads-kpi-label">Qualified</span>
                <span className="admin-leads-kpi-val" style={{ color: '#7c3aed' }}>{qualifiedCount}</span>
                <span className="admin-leads-kpi-sub">Ready for proposal</span>
              </div>
              <div className="admin-leads-kpi-card" onClick={() => setActiveTab('follow-ups')}>
                <span className="admin-leads-kpi-label">Meetings Today</span>
                <span className="admin-leads-kpi-val" style={{ color: '#d97706' }}>{metrics?.kpis?.meetingsToday ?? 0}</span>
                <span className="admin-leads-kpi-sub">Follow-ups due: {metrics?.kpis?.followUpsDueToday ?? 0}</span>
              </div>
              <div className="admin-leads-kpi-card" onClick={() => setActiveTab('opportunities')}>
                <span className="admin-leads-kpi-label">Open Pipeline</span>
                <span className="admin-leads-kpi-val" style={{ color: '#0284c7' }}>{formatINR(openPipelineVal)}</span>
                <span className="admin-leads-kpi-sub">Active estimated value</span>
              </div>
              <div className="admin-leads-kpi-card" onClick={() => setActiveTab('opportunities')}>
                <span className="admin-leads-kpi-label">Won Leads</span>
                <span className="admin-leads-kpi-val" style={{ color: '#059669' }}>{wonCount}</span>
                <span className="admin-leads-kpi-sub">Converted to clients</span>
              </div>
              <div className="admin-leads-kpi-card" onClick={() => setActiveTab('reports')}>
                <span className="admin-leads-kpi-label">Conversion Rate</span>
                <span className="admin-leads-kpi-val" style={{ color: '#0f172a' }}>{conversionRate}%</span>
                <span className="admin-leads-kpi-sub">Won / Total leads</span>
              </div>
            </div>

            <div className="admin-leads-grid-2">
              {/* Unassigned Leads Admin Queue */}
              <div className="admin-leads-card">
                <div className="admin-leads-card-head">
                  <div>
                    <h3 className="admin-leads-card-title">Unassigned Leads Admin Queue ({unassignedLeads.length})</h3>
                    <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      Leads without an assigned BD owner remain queued here until assigned by Admin.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="admin-leads-btn-outline"
                    onClick={() => {
                      setAllLeadsOwnerFilter('unassigned');
                      setActiveTab('all-leads');
                    }}
                  >
                    Open Queue in Table
                  </button>
                </div>

                {loading ? (
                  <p style={{ color: '#64748b', fontSize: '0.84rem' }}>Loading live queue from MongoDB Atlas...</p>
                ) : unassignedLeads.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '10px' }}>
                    All leads currently have assigned owners. Admin can unassign leads from any lead drawer or bulk toolbar to queue them here.
                  </div>
                ) : (
                  <div className="admin-leads-table-wrap">
                    <table className="admin-leads-table">
                      <thead>
                        <tr>
                          <th>Lead</th>
                          <th>Stage / Priority</th>
                          <th>Value</th>
                          <th>Assign To BD Employee</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {unassignedLeads.map((ld) => (
                          <tr key={ld._id}>
                            <td>
                              <strong style={{ color: '#0f172a' }}>{ld.company || ld.name}</strong>
                              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                {ld.leadCode} • {ld.contactPerson || ld.name} • {ld.source || 'Direct'}
                              </div>
                            </td>
                            <td>
                              <span className={`lead-status-badge lead-status-${ld.status}`}>{ld.status}</span>{' '}
                              <span className={`lead-priority-badge lead-priority-${ld.priority}`}>{ld.priority}</span>
                            </td>
                            <td><strong>{formatINR(ld.estimatedValue)}</strong></td>
                            <td>
                              {canAssign ? (
                                <select
                                  value={queueAssignee[ld._id] || ''}
                                  onChange={(e) => setQueueAssignee((prev) => ({ ...prev, [ld._id]: e.target.value }))}
                                  style={{ padding: '0.35rem 0.5rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem', maxWidth: '190px' }}
                                >
                                  <option value="">Select BD employee...</option>
                                  {employees.map((emp) => (
                                    <option key={emp._id} value={emp._id}>
                                      {emp.firstName} {emp.lastName}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>No assign permission</span>
                              )}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.4rem' }}>
                                {canAssign && (
                                  <button
                                    type="button"
                                    className="admin-leads-btn-primary"
                                    style={{ padding: '0.34rem 0.65rem', fontSize: '0.75rem' }}
                                    disabled={!queueAssignee[ld._id] || assigningLeadId === ld._id}
                                    onClick={() => handleQueueAssign(ld._id)}
                                  >
                                    {assigningLeadId === ld._id ? 'Assigning...' : 'Assign'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="admin-leads-btn-outline"
                                  style={{ padding: '0.32rem 0.6rem', fontSize: '0.75rem' }}
                                  onClick={() => {
                                    setDrawerTab('overview');
                                    setSelectedLeadId(ld._id);
                                  }}
                                >
                                  Open
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Pipeline Stage Funnel & Sources */}
              <div className="admin-leads-card">
                <div className="admin-leads-card-head">
                  <h3 className="admin-leads-card-title">Stage Funnel &amp; Source Mix</h3>
                  <button type="button" className="admin-leads-btn-outline" style={{ padding: '0.3rem 0.65rem', fontSize: '0.75rem' }} onClick={() => setActiveTab('pipeline')}>
                    Open Kanban
                  </button>
                </div>
                {stageBreakdown.map((s) => (
                  <div key={s.stage} className="admin-leads-stage-bar-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#334155' }}>
                      <strong>{s.stage}</strong>
                      <span>{s.count} leads • {formatINR(s.value)} ({s.pct}%)</span>
                    </div>
                    <div className="admin-leads-stage-track">
                      <div className="admin-leads-stage-fill" style={{ width: `${Math.max(s.count ? 4 : 0, s.pct)}%` }} />
                    </div>
                  </div>
                ))}

                {sourceBreakdown.length > 0 && (
                  <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                      Lead Sources
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                      {sourceBreakdown.map((src) => (
                        <span key={src.source} style={{ fontSize: '0.75rem', padding: '0.28rem 0.6rem', borderRadius: '999px', background: '#f8fafc', border: '1px solid #e2e8f0', color: '#334155' }}>
                          <strong>{src.source}:</strong> {src.count} ({src.won} won)
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* BD Team Performance & Workload */}
            <div className="admin-leads-card">
              <div className="admin-leads-card-head">
                <div>
                  <h3 className="admin-leads-card-title">BD Employee Workload &amp; Performance (Live Atlas Metrics)</h3>
                  <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                    Active leads, won deals, pipeline value, overdue follow-ups, and target attainment across BD staff.
                  </span>
                </div>
                <button type="button" className="admin-leads-btn-outline" onClick={() => setActiveTab('reports')}>
                  Full Reports
                </button>
              </div>
              <div className="admin-leads-table-wrap">
                <table className="admin-leads-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Designation</th>
                      <th>Total Leads</th>
                      <th>Active Pipeline Leads</th>
                      <th>Pipeline Value</th>
                      <th>Won Deals</th>
                      <th>Won Revenue</th>
                      <th>Overdue Follow-ups</th>
                      <th>Target Attainment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(teamOverview?.members || []).length === 0 ? (
                      <tr>
                        <td colSpan="9" style={{ textAlign: 'center', color: '#94a3b8' }}>No active BD team members found.</td>
                      </tr>
                    ) : (
                      (teamOverview?.members || []).map((m) => (
                        <tr key={m._id}>
                          <td>
                            <strong>{m.name}</strong>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{m.email}</div>
                          </td>
                          <td>{m.designation}</td>
                          <td>{m.metrics?.totalLeads ?? 0}</td>
                          <td>{m.metrics?.activeLeads ?? 0}</td>
                          <td>{formatINR(m.metrics?.pipelineValue ?? 0)}</td>
                          <td><strong style={{ color: '#059669' }}>{m.metrics?.wonDeals ?? 0}</strong></td>
                          <td><strong>{formatINR(m.metrics?.wonRevenue ?? 0)}</strong></td>
                          <td style={{ color: (m.metrics?.overdueFollowUps || 0) > 0 ? '#dc2626' : '#475569', fontWeight: 700 }}>
                            {m.metrics?.overdueFollowUps ?? 0}
                          </td>
                          <td>{m.metrics?.achievementPct ?? 0}%</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ── TAB 2: ALL LEADS (Complete Table + Bulk Ops + AI + CSV + Drawer) ── */}
        {activeTab === 'all-leads' && (
          <BDLeadsWorkspace
            key={`all-${workspaceRefreshKey}`}
            isEmbedded
            initialViewMode="table"
            defaultOwnerFilter={allLeadsOwnerFilter}
            hideHeaderTitle
            onNavigateTab={setActiveTab}
          />
        )}

        {/* ── TAB 3: PIPELINE (8-Stage Drag-and-Drop Kanban) ── */}
        {activeTab === 'pipeline' && (
          <BDLeadsWorkspace
            key={`kanban-${workspaceRefreshKey}`}
            isEmbedded
            initialViewMode="kanban"
            hideHeaderTitle
            onNavigateTab={setActiveTab}
          />
        )}

        {/* ── TAB 4: FOLLOW-UPS & MEETINGS DESK ── */}
        {activeTab === 'follow-ups' && (
          <div className="admin-leads-card">
            <div className="admin-followups-toolbar">
              <div className="admin-followups-pills">
                <button
                  type="button"
                  className={`admin-followup-pill ${followUpSubView === 'follow-ups' ? 'active' : ''}`}
                  onClick={() => setFollowUpSubView('follow-ups')}
                >
                  Follow-ups Queue ({followUpMetrics?.totalOpen ?? followUps.length})
                </button>
                <button
                  type="button"
                  className={`admin-followup-pill ${followUpSubView === 'meetings' ? 'active' : ''}`}
                  onClick={() => setFollowUpSubView('meetings')}
                >
                  Scheduled Meetings Desk
                </button>
              </div>

              {followUpSubView === 'follow-ups' && (
                <div className="admin-followups-pills">
                  {[
                    { key: 'all', label: 'All' },
                    { key: 'overdue', label: `Overdue (${followUpMetrics?.overdue ?? 0})` },
                    { key: 'today', label: `Today (${followUpMetrics?.dueToday ?? 0})` },
                    { key: 'upcoming', label: `Upcoming (${followUpMetrics?.upcoming ?? 0})` },
                    { key: 'completed', label: `Completed (${followUpMetrics?.completed ?? 0})` },
                  ].map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      className={`admin-followup-pill ${followUpRange === r.key ? 'active' : ''}`}
                      onClick={() => setFollowUpRange(r.key)}
                    >
                      {r.label}
                    </button>
                  ))}
                  <input
                    type="text"
                    value={followUpSearch}
                    onChange={(e) => setFollowUpSearch(e.target.value)}
                    placeholder="Search follow-ups..."
                    style={{ padding: '0.36rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
                  />
                </div>
              )}
            </div>

            {followUpSubView === 'meetings' ? (
              <BDMeetingsMaster />
            ) : (
              <>
                {selectedFollowUpIds.length > 0 && (
                  <div className="leads-bulk-bar" style={{ marginBottom: '0.85rem' }}>
                    <span><strong>{selectedFollowUpIds.length}</strong> follow-ups selected</span>
                    <div className="leads-bulk-actions">
                      {canAssign && (
                        <>
                          <select className="leads-bulk-select" value={bulkFollowUpOwner} onChange={(e) => setBulkFollowUpOwner(e.target.value)}>
                            <option value="">Assign Owner...</option>
                            {employees.map((emp) => (
                              <option key={emp._id} value={emp._id}>{emp.firstName} {emp.lastName}</option>
                            ))}
                          </select>
                          <button type="button" className="leads-bulk-btn" disabled={!bulkFollowUpOwner} onClick={handleBulkFollowUpAssign}>
                            Assign
                          </button>
                        </>
                      )}
                      <input type="date" className="leads-bulk-select" value={bulkFollowUpDate} onChange={(e) => setBulkFollowUpDate(e.target.value)} />
                      <button type="button" className="leads-bulk-btn" disabled={!bulkFollowUpDate} onClick={handleBulkFollowUpReschedule}>
                        Reschedule
                      </button>
                    </div>
                  </div>
                )}

                <div className="admin-leads-table-wrap">
                  <table className="admin-leads-table">
                    <thead>
                      <tr>
                        <th style={{ width: '32px' }}>
                          <input
                            type="checkbox"
                            checked={filteredFollowUps.length > 0 && selectedFollowUpIds.length === filteredFollowUps.length}
                            onChange={(e) =>
                              setSelectedFollowUpIds(e.target.checked ? filteredFollowUps.map((f) => f._id) : [])
                            }
                          />
                        </th>
                        <th>Title &amp; Notes</th>
                        <th>Lead</th>
                        <th>Due Date</th>
                        <th>Priority</th>
                        <th>Owner</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredFollowUps.length === 0 ? (
                        <tr>
                          <td colSpan="8" style={{ textAlign: 'center', color: '#94a3b8', padding: '1.5rem' }}>
                            No follow-ups matching this filter.
                          </td>
                        </tr>
                      ) : (
                        filteredFollowUps.map((f) => (
                          <tr key={f._id}>
                            <td>
                              <input
                                type="checkbox"
                                checked={selectedFollowUpIds.includes(f._id)}
                                onChange={() =>
                                  setSelectedFollowUpIds((prev) =>
                                    prev.includes(f._id) ? prev.filter((id) => id !== f._id) : [...prev, f._id]
                                  )
                                }
                              />
                            </td>
                            <td>
                              <strong>{f.title || 'Follow-up'}</strong>
                              {f.notes && <div style={{ fontSize: '0.73rem', color: '#64748b' }}>{f.notes}</div>}
                            </td>
                            <td>
                              {f.lead ? (
                                <button
                                  type="button"
                                  style={{ background: 'none', border: 'none', padding: 0, color: '#ea580c', fontWeight: 700, cursor: 'pointer' }}
                                  onClick={() => {
                                    setDrawerTab('follow-ups');
                                    setSelectedLeadId(f.lead._id);
                                  }}
                                >
                                  {f.lead.company || f.lead.name} ({f.lead.leadCode})
                                </button>
                              ) : '—'}
                            </td>
                            <td>{formatDate(f.followUpDate)} {f.followUpTime || ''}</td>
                            <td><span className={`lead-priority-badge lead-priority-${f.priority || 'Medium'}`}>{f.priority || 'Medium'}</span></td>
                            <td>{f.user ? `${f.user.firstName || ''} ${f.user.lastName || ''}`.trim() : 'Unassigned'}</td>
                            <td><strong>{f.followUpStatus || f.status}</strong></td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                {f.followUpStatus !== 'Completed' && (
                                  <button type="button" className="admin-leads-btn-outline" style={{ padding: '0.25rem 0.55rem', fontSize: '0.72rem' }} onClick={() => handleFollowUpStatus(f._id, 'Completed')}>
                                    Complete
                                  </button>
                                )}
                                <button type="button" className="admin-leads-btn-outline" style={{ padding: '0.25rem 0.55rem', fontSize: '0.72rem' }} onClick={() => handleFollowUpStatus(f._id, 'Rescheduled')}>
                                  Reschedule
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── TAB 5: ACTIVITIES ── */}
        {activeTab === 'activities' && <BDActivitiesMaster />}

        {/* ── TAB 6: OPPORTUNITIES ── */}
        {activeTab === 'opportunities' && <BDDealsMaster isEmbedded />}

        {/* ── TAB 7: QUOTATIONS & COMMERCIAL DOCUMENTS ── */}
        {activeTab === 'quotations' && <BDCommercialDocumentsMaster initialTab="all" />}

        {/* ── TAB 8: REPORTS & ANALYTICS ── */}
        {activeTab === 'reports' && <BDReportsAnalyticsMaster />}

        {/* ── Lead Workspace Drawer & Form Modal ── */}
        {selectedLeadId && (
          <LeadDetailDrawer
            leadId={selectedLeadId}
            currentUser={user}
            initialTab={drawerTab}
            onClose={() => setSelectedLeadId(null)}
            onUpdated={() => {
              loadOverviewData();
              setWorkspaceRefreshKey((k) => k + 1);
            }}
            onEdit={(ld) => {
              setEditingLead(ld);
              setIsFormModalOpen(true);
            }}
          />
        )}

        <LeadFormModal
          isOpen={isFormModalOpen}
          initialData={editingLead}
          onClose={() => setIsFormModalOpen(false)}
          onSaved={() => {
            loadOverviewData();
            setWorkspaceRefreshKey((k) => k + 1);
          }}
        />
      </div>
    </Layout>
  );
}
