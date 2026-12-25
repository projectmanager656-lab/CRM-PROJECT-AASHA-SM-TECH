import React, { useState, useEffect, useContext, useMemo, useCallback } from 'react';
import AdminLayout from '../components/AdminLayout';
import apiClient from '../../../../services/apiClient';
import { AppContext } from '../../../../context/AppContext';
import BDClientsWorkspace from '../../UserDashboard/users/Clients/Clients';
import ClientWorkspace from '../../UserDashboard/users/Clients/ClientWorkspace';
import ClientFormModal from '../../UserDashboard/users/Clients/ClientFormModal';
import ClientErrorBoundary from '../../UserDashboard/users/Clients/ClientErrorBoundary';
import BDDealsMaster from '../../UserDashboard/departments/BDDealsMaster';
import '../../UserDashboard/users/Clients/Clients.css';
import './Clients.css';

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

export default function AdminClients({ Layout = AdminLayout }) {
  const { can } = useContext(AppContext) || {};
  const [activeTab, setActiveTab] = useState('overview');
  const [clients, setClients] = useState([]);
  const [summary, setSummary] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [wonLeads, setWonLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  // Queue / Reassign
  const [queueAssignee, setQueueAssignee] = useState({});
  const [assigningId, setAssigningId] = useState('');
  const [convertingLeadId, setConvertingLeadId] = useState('');

  // Embedded Directory Filters / Workspace
  const [directoryOwnerFilter, setDirectoryOwnerFilter] = useState('all');
  const [selectedClientId, setSelectedClientId] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const canCreate = !can || can('crm', 'clients', 'create');
  const canAssign = !can || can('crm', 'clients', 'assign');
  const canExport = !can || can('crm', 'clients', 'export');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, sRes, eRes, wRes] = await Promise.all([
        apiClient.get('/bd/clients').catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/clients/dashboard-summary').catch(() => ({ data: { data: null } })),
        apiClient.get('/bd/employees').catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/clients/won-leads').catch(() => ({ data: { data: [] } })),
      ]);
      const rawClients = Array.isArray(cRes.data?.data)
        ? cRes.data.data
        : (cRes.data?.data?.clients || []);
      setClients(rawClients);
      setSummary(sRes.data?.data || (cRes.data?.data?.kpis ? { kpis: cRes.data.data.kpis } : null));
      setEmployees(Array.isArray(eRes.data?.data) ? eRes.data.data : []);
      setWonLeads(Array.isArray(wRes.data?.data) ? wRes.data.data : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const total = clients.length;
    const active = clients.filter((c) => c.status === 'Active').length;
    const prospects = clients.filter((c) => c.status === 'Prospect' || c.status === 'New' || c.status === 'Onboarding').length;
    const inactive = clients.filter((c) => ['Inactive', 'On Hold', 'Archived'].includes(c.status)).length;
    const activeEngagements = clients.reduce((sum, c) => {
      const subs = Array.isArray(c.activeSubscriptions)
        ? c.activeSubscriptions.filter((s) => s.status === 'Active').length
        : 0;
      const proj = Number(c.openProjectsCount || 0);
      return sum + (subs > 0 || proj > 0 ? subs + proj : c.status === 'Active' ? 1 : 0);
    }, 0);
    const totalValue = summary?.kpis?.totalContractValue ?? clients.reduce((s, c) => s + (Number(c.dealValue) || 0), 0);
    const unassigned = clients.filter((c) => !c.owner || !c.owner._id);
    const convertedFromLeads = clients.filter((c) => Boolean(c.sourceLead));
    return { total, active, prospects, inactive, activeEngagements, totalValue, unassigned, convertedFromLeads };
  }, [clients, summary]);

  const monthlyGrowth = useMemo(() => {
    const map = {};
    clients.forEach((c) => {
      if (!c.createdAt) return;
      const d = new Date(c.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
      if (!map[key]) map[key] = { key, label, count: 0, value: 0 };
      map[key].count += 1;
      map[key].value += Number(c.dealValue) || 0;
    });
    return Object.values(map).sort((a, b) => a.key.localeCompare(b.key)).slice(-6);
  }, [clients]);

  const employeeAllocation = useMemo(() => {
    const map = {};
    clients.forEach((c) => {
      const oid = c.owner?._id || 'unassigned';
      const name = c.owner ? `${c.owner.firstName || ''} ${c.owner.lastName || ''}`.trim() || c.owner.email : 'Unassigned Queue';
      if (!map[oid]) map[oid] = { id: oid, name, total: 0, active: 0, atRisk: 0, value: 0 };
      map[oid].total += 1;
      if (c.status === 'Active') map[oid].active += 1;
      if (c.health === 'At Risk') map[oid].atRisk += 1;
      map[oid].value += Number(c.dealValue) || 0;
    });
    return Object.values(map).sort((a, b) => b.value - a.value);
  }, [clients]);

  const handleAssignClient = async (clientId) => {
    const target = queueAssignee[clientId];
    if (!target) return alert('Select an employee first');
    setAssigningId(clientId);
    try {
      await apiClient.patch(`/bd/clients/${clientId}/owner`, {
        ownerId: target,
        reason: 'Assigned by Admin from Client Control Center',
      });
      setQueueAssignee((prev) => ({ ...prev, [clientId]: '' }));
      await loadData();
      setRefreshKey((k) => k + 1);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign client');
    } finally {
      setAssigningId('');
    }
  };

  const handleConvertWonLead = async (leadId) => {
    setConvertingLeadId(leadId);
    try {
      await apiClient.post(`/bd/clients/convert-lead/${leadId}`);
      await loadData();
      setRefreshKey((k) => k + 1);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to convert lead');
    } finally {
      setConvertingLeadId('');
    }
  };

  const handleExportCSV = () => {
    if (!clients.length) return alert('No clients to export');
    const headers = ['Client Code', 'Company', 'Primary Contact', 'Email', 'Phone', 'Industry', 'Owner', 'Status', 'Health', 'Business Value', 'Source Lead'];
    const rows = clients.map((c) => [
      `"${c.clientCode || ''}"`,
      `"${(c.company || c.name || '').replace(/"/g, '""')}"`,
      `"${(c.contactPerson || c.name || '').replace(/"/g, '""')}"`,
      `"${c.email || ''}"`,
      `"${c.phone || ''}"`,
      `"${c.industry || ''}"`,
      `"${c.owner ? `${c.owner.firstName || ''} ${c.owner.lastName || ''}`.trim() : 'Unassigned'}"`,
      `"${c.status || ''}"`,
      `"${c.health || ''}"`,
      `"${c.dealValue || 0}"`,
      `"${c.sourceLead?.leadCode || ''}"`,
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.setAttribute('href', encodeURI(csv));
    a.setAttribute('download', `admin_clients_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (selectedClientId) {
    return (
      <Layout pageTitle="Client Workspace" pageSubtitle="Enterprise Client 360 Control Center">
        <div className="admin-clients-shell">
          <ClientErrorBoundary onBack={() => setSelectedClientId(null)} clientId={selectedClientId}>
            <ClientWorkspace
              key={selectedClientId}
              clientId={selectedClientId}
              onBack={() => setSelectedClientId(null)}
              onClientUpdated={() => {
                loadData();
                setRefreshKey((k) => k + 1);
              }}
            />
          </ClientErrorBoundary>
        </div>
      </Layout>
    );
  }

  const TABS = [
    { key: 'overview', label: 'Overview', badge: stats.unassigned.length > 0 ? `${stats.unassigned.length} unassigned` : null },
    { key: 'directory', label: 'Client Directory', badge: stats.total },
    { key: 'followups', label: 'Follow-ups & Activities' },
    { key: 'deals', label: 'Deals & Engagements' },
    { key: 'reports', label: 'Reports & Performance' },
  ];

  const maxGrowth = Math.max(1, ...monthlyGrowth.map((m) => m.count));

  return (
    <Layout pageTitle="Clients Management" pageSubtitle="Enterprise B2B Client Relationship Control Center">
      <div className="admin-clients-shell">
        <div className="admin-clients-header">
          <div>
            <h1 className="admin-clients-title">Enterprise Clients Management</h1>
            <p className="admin-clients-subtitle">
              Organization-wide B2B account directory, multi-contact management, engagements, deals, ownership control &amp; performance analytics.
            </p>
          </div>
          <div className="admin-clients-actions">
            {canExport && (
              <button type="button" className="admin-clients-btn-outline" onClick={handleExportCSV}>
                Export CSV
              </button>
            )}
            <button
              type="button"
              className="admin-clients-btn-outline"
              onClick={() => {
                loadData();
                setRefreshKey((k) => k + 1);
              }}
            >
              Refresh
            </button>
            {canCreate && (
              <button type="button" className="admin-clients-btn-primary" onClick={() => setShowAddModal(true)}>
                + Add Client
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="admin-clients-tabs" role="tablist" aria-label="Admin Clients sections">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={activeTab === t.key}
              className={`admin-clients-tab ${activeTab === t.key ? 'active' : ''}`}
              onClick={() => {
                if (t.key === 'directory') setDirectoryOwnerFilter('all');
                setActiveTab(t.key);
              }}
            >
              <span>{t.label}</span>
              {t.badge !== null && t.badge !== undefined && t.badge !== 0 && (
                <span className="admin-clients-tab-badge">{t.badge}</span>
              )}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <>
            <div className="admin-clients-kpi-grid">
              <div className="admin-clients-kpi-card" onClick={() => { setDirectoryOwnerFilter('all'); setActiveTab('directory'); }}>
                <span className="admin-clients-kpi-label">Total Clients</span>
                <span className="admin-clients-kpi-val">{stats.total}</span>
                <span className="admin-clients-kpi-sub">All organization accounts</span>
              </div>
              <div className="admin-clients-kpi-card" onClick={() => setActiveTab('directory')}>
                <span className="admin-clients-kpi-label">Active</span>
                <span className="admin-clients-kpi-val" style={{ color: '#059669' }}>{stats.active}</span>
                <span className="admin-clients-kpi-sub">Engaged client accounts</span>
              </div>
              <div className="admin-clients-kpi-card" onClick={() => setActiveTab('directory')}>
                <span className="admin-clients-kpi-label">Prospects</span>
                <span className="admin-clients-kpi-val" style={{ color: '#2563eb' }}>{stats.prospects}</span>
                <span className="admin-clients-kpi-sub">Onboarding &amp; prospects</span>
              </div>
              <div className="admin-clients-kpi-card" onClick={() => setActiveTab('directory')}>
                <span className="admin-clients-kpi-label">Inactive</span>
                <span className="admin-clients-kpi-val" style={{ color: '#64748b' }}>{stats.inactive}</span>
                <span className="admin-clients-kpi-sub">Inactive / On Hold / Archived</span>
              </div>
              <div className="admin-clients-kpi-card" onClick={() => setActiveTab('deals')}>
                <span className="admin-clients-kpi-label">Active Engagements</span>
                <span className="admin-clients-kpi-val" style={{ color: '#7c3aed' }}>{stats.activeEngagements}</span>
                <span className="admin-clients-kpi-sub">Projects &amp; subscriptions</span>
              </div>
              <div className="admin-clients-kpi-card" onClick={() => setActiveTab('reports')}>
                <span className="admin-clients-kpi-label">Total Business Value</span>
                <span className="admin-clients-kpi-val" style={{ color: '#E85D2A', fontSize: '1.25rem' }}>{formatINR(stats.totalValue)}</span>
                <span className="admin-clients-kpi-sub">Authoritative deal book</span>
              </div>
              <div className="admin-clients-kpi-card" onClick={() => { setDirectoryOwnerFilter('unassigned'); setActiveTab('directory'); }}>
                <span className="admin-clients-kpi-label">Unassigned</span>
                <span className="admin-clients-kpi-val" style={{ color: '#d97706' }}>{stats.unassigned.length}</span>
                <span className="admin-clients-kpi-sub">Pending allocation</span>
              </div>
            </div>

            <div className="admin-clients-grid-2">
              {/* Unassigned Queue & Ownership Control */}
              <div className="admin-clients-card">
                <div className="admin-clients-card-head">
                  <div>
                    <h3 className="admin-clients-card-title">Unassigned Clients &amp; Allocation Queue ({stats.unassigned.length})</h3>
                    <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      Clients without an account owner remain safely queued here for Admin assignment.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="admin-clients-btn-outline"
                    onClick={() => {
                      setDirectoryOwnerFilter('unassigned');
                      setActiveTab('directory');
                    }}
                  >
                    Open in Directory
                  </button>
                </div>

                {loading ? (
                  <p style={{ color: '#64748b', fontSize: '0.84rem' }}>Loading client accounts from MongoDB Atlas...</p>
                ) : stats.unassigned.length === 0 ? (
                  <div style={{ padding: '1.4rem', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '10px' }}>
                    Every client account currently has an assigned owner. Use Client Directory or Client 360 Workspace to reassign or unassign accounts.
                  </div>
                ) : (
                  <div className="admin-clients-table-wrap">
                    <table className="admin-clients-table">
                      <thead>
                        <tr>
                          <th>Client</th>
                          <th>Status</th>
                          <th>Business Value</th>
                          <th>Assign Employee</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.unassigned.map((c) => (
                          <tr key={c._id}>
                            <td>
                              <strong>{c.company || c.name}</strong>
                              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{c.clientCode} • {c.contactPerson || c.name}</div>
                            </td>
                            <td>{c.status}</td>
                            <td><strong>{formatINR(c.dealValue)}</strong></td>
                            <td>
                              {canAssign ? (
                                <select
                                  value={queueAssignee[c._id] || ''}
                                  onChange={(e) => setQueueAssignee((prev) => ({ ...prev, [c._id]: e.target.value }))}
                                  style={{ padding: '0.32rem 0.5rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                                >
                                  <option value="">Select Employee...</option>
                                  {employees.map((emp) => (
                                    <option key={emp._id} value={emp._id}>{emp.firstName} {emp.lastName}</option>
                                  ))}
                                </select>
                              ) : 'Restricted'}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.4rem' }}>
                                {canAssign && (
                                  <button
                                    type="button"
                                    className="admin-clients-btn-primary"
                                    style={{ padding: '0.32rem 0.65rem', fontSize: '0.75rem' }}
                                    disabled={!queueAssignee[c._id] || assigningId === c._id}
                                    onClick={() => handleAssignClient(c._id)}
                                  >
                                    {assigningId === c._id ? 'Assigning...' : 'Assign'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="admin-clients-btn-outline"
                                  style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                                  onClick={() => setSelectedClientId(c._id)}
                                >
                                  Open 360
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

              {/* Client Growth Analytics */}
              <div className="admin-clients-card">
                <div className="admin-clients-card-head">
                  <h3 className="admin-clients-card-title">Client Growth &amp; Engagement (MongoDB)</h3>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{stats.convertedFromLeads.length} lead-converted accounts</span>
                </div>
                {monthlyGrowth.length === 0 ? (
                  <p style={{ color: '#94a3b8', fontSize: '0.84rem' }}>No dated client onboarding records found.</p>
                ) : (
                  monthlyGrowth.map((m) => (
                    <div key={m.key} style={{ marginBottom: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#334155', marginBottom: '0.25rem' }}>
                        <strong>{m.label}</strong>
                        <span>{m.count} accounts • {formatINR(m.value)}</span>
                      </div>
                      <div className="admin-clients-bar-track">
                        <div className="admin-clients-bar-fill" style={{ width: `${Math.round((m.count / maxGrowth) * 100)}%` }} />
                      </div>
                    </div>
                  ))
                )}

                {wonLeads.length > 0 && (
                  <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#E85D2A', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                      Won Leads Ready for Client Conversion ({wonLeads.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      {wonLeads.slice(0, 3).map((ld) => (
                        <div key={ld._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', background: '#fff7ed', padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #fed7aa' }}>
                          <span><strong>{ld.company || ld.name}</strong> ({ld.leadCode})</span>
                          <button
                            type="button"
                            className="admin-clients-btn-primary"
                            style={{ padding: '0.25rem 0.55rem', fontSize: '0.72rem' }}
                            disabled={convertingLeadId === ld._id}
                            onClick={() => handleConvertWonLead(ld._id)}
                          >
                            {convertingLeadId === ld._id ? 'Converting...' : 'Convert'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Employee-wise Client Performance + Lead-Converted Relationships */}
            <div className="admin-clients-grid-2">
              <div className="admin-clients-card">
                <div className="admin-clients-card-head">
                  <h3 className="admin-clients-card-title">Employee-Wise Client Portfolio</h3>
                  <button type="button" className="admin-clients-btn-outline" style={{ padding: '0.28rem 0.6rem', fontSize: '0.74rem' }} onClick={() => setActiveTab('reports')}>
                    Detailed Reports
                  </button>
                </div>
                <div className="admin-clients-table-wrap">
                  <table className="admin-clients-table">
                    <thead>
                      <tr>
                        <th>Account Owner</th>
                        <th>Accounts</th>
                        <th>Active</th>
                        <th>At Risk</th>
                        <th>Total Business Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {employeeAllocation.length === 0 ? (
                        <tr><td colSpan="5" style={{ textAlign: 'center', color: '#94a3b8' }}>No client portfolios yet.</td></tr>
                      ) : (
                        employeeAllocation.map((row) => (
                          <tr key={row.id}>
                            <td><strong>{row.name}</strong></td>
                            <td>{row.total}</td>
                            <td style={{ color: '#059669', fontWeight: 700 }}>{row.active}</td>
                            <td style={{ color: row.atRisk > 0 ? '#dc2626' : '#64748b', fontWeight: 700 }}>{row.atRisk}</td>
                            <td><strong>{formatINR(row.value)}</strong></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="admin-clients-card">
                <div className="admin-clients-card-head">
                  <h3 className="admin-clients-card-title">Client-to-Lead Relationship Preservation</h3>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Traceable source lead lineage</span>
                </div>
                <div className="admin-clients-table-wrap">
                  <table className="admin-clients-table">
                    <thead>
                      <tr>
                        <th>Client</th>
                        <th>Origin Lead</th>
                        <th>Value</th>
                        <th>Workspace</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.convertedFromLeads.length === 0 ? (
                        <tr><td colSpan="4" style={{ textAlign: 'center', color: '#94a3b8' }}>No lead-converted clients yet.</td></tr>
                      ) : (
                        stats.convertedFromLeads.slice(0, 6).map((c) => (
                          <tr key={c._id}>
                            <td>
                              <strong>{c.company || c.name}</strong>
                              <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{c.clientCode} • {formatDate(c.createdAt)}</div>
                            </td>
                            <td>
                              <span style={{ background: '#fff7ed', color: '#c2410c', border: '1px solid #fed7aa', borderRadius: '999px', padding: '0.15rem 0.5rem', fontSize: '0.72rem', fontWeight: 700 }}>
                                {c.sourceLead?.leadCode || 'Lead Linked'}
                              </span>
                            </td>
                            <td><strong>{formatINR(c.dealValue)}</strong></td>
                            <td>
                              <button type="button" className="admin-clients-btn-outline" style={{ padding: '0.25rem 0.55rem', fontSize: '0.73rem' }} onClick={() => setSelectedClientId(c._id)}>
                                Manage Client
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}

        {/* TAB 2: CLIENT DIRECTORY */}
        {activeTab === 'directory' && (
          <BDClientsWorkspace
            key={`dir-${refreshKey}`}
            isEmbedded
            initialClientTab="clients"
            defaultOwnerFilter={directoryOwnerFilter}
            hideHeaderTitle
          />
        )}

        {/* TAB 3: FOLLOW-UPS & ACTIVITIES */}
        {activeTab === 'followups' && (
          <BDClientsWorkspace
            key={`fu-${refreshKey}`}
            isEmbedded
            initialClientTab="followups"
            hideHeaderTitle
          />
        )}

        {/* TAB 4: DEALS & ENGAGEMENTS */}
        {activeTab === 'deals' && <BDDealsMaster isEmbedded />}

        {/* TAB 5: REPORTS & PERFORMANCE */}
        {activeTab === 'reports' && (
          <BDClientsWorkspace
            key={`rep-${refreshKey}`}
            isEmbedded
            initialClientTab="reports"
            hideHeaderTitle
          />
        )}

        {showAddModal && (
          <ClientFormModal
            onClose={() => setShowAddModal(false)}
            onCreated={() => {
              setShowAddModal(false);
              loadData();
              setRefreshKey((k) => k + 1);
            }}
          />
        )}
      </div>
    </Layout>
  );
}
