import React, { useState, useEffect } from 'react';
import apiClient from '../../../../../services/apiClient';
import ClientFormModal from './ClientFormModal';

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

const formatDateTime = (val) =>
  val
    ? new Date(val).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export default function ClientDetailDrawer({ clientId, onClose, onClientUpdated }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');

  // Modals state
  const [showEditModal, setShowEditModal] = useState(false);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showHealthModal, setShowHealthModal] = useState(false);
  const [showOwnerModal, setShowOwnerModal] = useState(false);

  // Form states for in-drawer actions
  const [activityForm, setActivityForm] = useState({
    type: 'Call',
    title: '',
    notes: '',
    outcome: 'Connected',
    nextAction: '',
    nextFollowUpDate: '',
  });

  const [meetingForm, setMeetingForm] = useState({
    title: '',
    startAt: '',
    endAt: '',
    meetingLink: '',
    location: 'Google Meet',
    agenda: '',
    notes: '',
  });

  const [statusForm, setStatusForm] = useState({ status: '', reason: '' });
  const [healthForm, setHealthForm] = useState({ health: '', reason: '' });
  const [ownerForm, setOwnerForm] = useState({ ownerId: '', reason: '' });
  const [employees, setEmployees] = useState([]);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  useEffect(() => {
    if (!clientId) return;
    fetchClientDetails();
    fetchEmployees();
  }, [clientId]);

  const fetchClientDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get(`/bd/clients/${clientId}`);
      if (res.data?.success) {
        setData(res.data.data);
      } else {
        setError(res.data?.message || 'Failed to load client details.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error connecting to database.');
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const res = await apiClient.get('/bd/employees');
      if (res.data?.success) {
        setEmployees(res.data.data || []);
      }
    } catch (e) {
      // Ignore
    }
  };

  if (!clientId) return null;

  const client = data?.client || {};
  const deals = data?.deals || [];
  const projects = data?.projects || [];
  const invoices = data?.invoices || [];
  const proposals = data?.proposals || [];
  const activities = data?.activities || [];
  const meetings = data?.meetings || [];
  const handovers = data?.handovers || [];
  const finance = data?.financeSummary || { totalBilled: 0, paid: 0, pending: 0, overdue: 0 };
  const history = client.history || [];

  // Handle Action: Add Activity
  const handleLogActivity = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.post('/bd/activities', {
        ...activityForm,
        client: client._id,
        lead: client.sourceLead?._id || client.sourceLead || null,
      });
      showToast('Activity successfully recorded in timeline.');
      setShowActivityModal(false);
      setActivityForm({ type: 'Call', title: '', notes: '', outcome: 'Connected', nextAction: '', nextFollowUpDate: '' });
      fetchClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to log activity.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Action: Schedule Meeting
  const handleScheduleMeeting = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError('');
    try {
      const start = new Date(meetingForm.startAt);
      const end = meetingForm.endAt ? new Date(meetingForm.endAt) : new Date(start.getTime() + 45 * 60000);
      await apiClient.post('/bd/meetings', {
        title: meetingForm.title || `Client Review: ${client.company}`,
        startAt: start,
        endAt: end,
        meetingLink: meetingForm.meetingLink,
        location: meetingForm.location,
        agenda: meetingForm.agenda,
        notes: meetingForm.notes,
        client: client._id,
        lead: client.sourceLead?._id || client.sourceLead || null,
      });
      showToast('Meeting scheduled and synced with calendar.');
      setShowMeetingModal(false);
      setMeetingForm({ title: '', startAt: '', endAt: '', meetingLink: '', location: 'Google Meet', agenda: '', notes: '' });
      fetchClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to schedule meeting.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Action: Update Status
  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.patch(`/bd/clients/${client._id}/status`, statusForm);
      showToast(`Client status updated to ${statusForm.status}.`);
      setShowStatusModal(false);
      fetchClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to change status.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Action: Update Health
  const handleUpdateHealth = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.patch(`/bd/clients/${client._id}/health`, healthForm);
      showToast(`Client health rating updated to ${healthForm.health}.`);
      setShowHealthModal(false);
      fetchClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to update health.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Action: Reassign Owner
  const handleUpdateOwner = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setActionError('');
    try {
      await apiClient.patch(`/bd/clients/${client._id}/owner`, ownerForm);
      showToast('Account owner successfully reassigned.');
      setShowOwnerModal(false);
      fetchClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to reassign owner.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Action: Archive / Deactivate Client
  const handleArchiveClient = async () => {
    if (!window.confirm(`Are you sure you want to archive client ${client.company}?`)) return;
    try {
      await apiClient.delete(`/bd/clients/${client._id}`);
      showToast('Client account archived successfully.');
      fetchClientDetails();
      if (onClientUpdated) onClientUpdated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to archive client.');
    }
  };

  const getHealthBadge = (health = 'Healthy') => {
    switch (health) {
      case 'At Risk':
        return <span className="client-health-badge health-at-risk">🔴 At Risk</span>;
      case 'Attention':
        return <span className="client-health-badge health-attention">🟡 Needs Attention</span>;
      case 'Healthy':
      default:
        return <span className="client-health-badge health-healthy">🟢 Healthy</span>;
    }
  };

  return (
    <div className="client-drawer-backdrop" onClick={onClose}>
      <div className="client-drawer client-workspace-drawer" onClick={(e) => e.stopPropagation()}>
        {/* Toast Feedback */}
        {toastMessage && (
          <div
            style={{
              position: 'absolute',
              top: '1rem',
              right: '2rem',
              zIndex: 100,
              background: '#0f172a',
              color: '#ffffff',
              padding: '0.65rem 1.25rem',
              borderRadius: '8px',
              fontSize: '0.85rem',
              fontWeight: 600,
              boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
            }}
          >
            ✓ {toastMessage}
          </div>
        )}

        {/* Top Header */}
        <div className="client-drawer-header">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
              <span className="client-code-tag">{client.clientCode || 'CL-0000'}</span>
              <button
                type="button"
                onClick={() => {
                  setStatusForm({ status: client.status || 'Active', reason: '' });
                  setShowStatusModal(true);
                }}
                className={`client-status-badge ${(client.status || 'Active').toLowerCase().replace(/\s+/g, '-')}`}
                style={{ cursor: 'pointer', border: 'none' }}
                title="Click to update status"
              >
                {client.status || 'Active'} ▾
              </button>
              <button
                type="button"
                onClick={() => {
                  setHealthForm({ health: client.health || 'Healthy', reason: '' });
                  setShowHealthModal(true);
                }}
                style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer' }}
                title="Click to update account health"
              >
                {getHealthBadge(client.health)}
              </button>
              {client.companyType && (
                <span style={{ fontSize: '0.75rem', background: '#f1f5f9', color: '#475569', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                  {client.companyType}
                </span>
              )}
            </div>

            <h2 style={{ margin: 0, fontSize: '1.4rem', color: '#0f172a', fontWeight: 700, wordBreak: 'break-word' }}>
              {client.company || client.name}
            </h2>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '0.25rem', flexWrap: 'wrap', fontSize: '0.825rem', color: '#64748b' }}>
              <span>Industry: <strong style={{ color: '#334155' }}>{client.industry || 'IT & Services'}</strong></span>
              <span>•</span>
              <span>
                Owner:{' '}
                <strong style={{ color: '#334155' }}>
                  {client.owner?.firstName ? `${client.owner.firstName} ${client.owner.lastName || ''}` : 'Team'}
                </strong>{' '}
                <button
                  type="button"
                  onClick={() => {
                    setOwnerForm({ ownerId: client.owner?._id || '', reason: '' });
                    setShowOwnerModal(true);
                  }}
                  style={{ background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', fontSize: '0.75rem', textDecoration: 'underline' }}
                >
                  (Reassign)
                </button>
              </span>
              {client.website && (
                <>
                  <span>•</span>
                  <a
                    href={client.website.startsWith('http') ? client.website : `https://${client.website}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: '#2563eb', textDecoration: 'none' }}
                  >
                    🌐 {client.website.replace(/^https?:\/\//, '')}
                  </a>
                </>
              )}
            </div>
          </div>

          {/* Quick Header Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => setShowEditModal(true)}
              className="client-action-btn edit-btn"
              title="Edit Client Information"
            >
              ✏️ Edit
            </button>
            <button
              type="button"
              onClick={() => setShowActivityModal(true)}
              className="client-action-btn action-primary"
              title="Log Call, WhatsApp, Email or Note"
            >
              + Log Activity
            </button>
            <button
              type="button"
              onClick={() => setShowMeetingModal(true)}
              className="client-action-btn"
              title="Schedule Client Meeting"
            >
              📅 Schedule Meeting
            </button>
            <button
              type="button"
              onClick={handleArchiveClient}
              className="client-action-btn danger-btn"
              title="Archive Client"
            >
              Archive
            </button>
            <button
              onClick={onClose}
              type="button"
              style={{
                border: 'none',
                background: '#f1f5f9',
                borderRadius: '8px',
                width: '34px',
                height: '34px',
                cursor: 'pointer',
                fontSize: '1.2rem',
                color: '#64748b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginLeft: '0.5rem',
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="client-drawer-tabs">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'commercial', label: `Commercial (${deals.length + proposals.length})` },
            { id: 'projects', label: `Projects & Delivery (${projects.length + handovers.length})` },
            { id: 'finance', label: `Finance (${invoices.length})` },
            { id: 'communication', label: `Communication (${activities.length})` },
            { id: 'documents', label: `Documents (${proposals.length + handovers.length})` },
            { id: 'timeline', label: 'Activity Timeline' },
            { id: 'audit', label: `Audit Trail (${history.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              className={`client-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Drawer Content */}
        <div className="client-drawer-content">
          {loading ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
              <div style={{ fontSize: '1.8rem', marginBottom: '0.5rem' }}>⏳</div>
              <strong style={{ display: 'block', color: '#0f172a' }}>Querying MongoDB Atlas client records...</strong>
              <span style={{ fontSize: '0.85rem' }}>Aggregating deals, projects, invoices, and activity logs.</span>
            </div>
          ) : error ? (
            <div style={{ padding: '1.5rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', color: '#b91c1c' }}>
              {error}
            </div>
          ) : (
            <>
              {/* ── TAB 1: OVERVIEW ── */}
              {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Top Metric Highlights */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                    <div className="client-metric-card">
                      <span className="client-metric-lbl">Total Won Revenue</span>
                      <strong className="client-metric-val" style={{ color: '#059669' }}>
                        {formatINR(deals.filter(d => d.status === 'Won').reduce((s, d) => s + (d.finalValue || 0), 0) || client.dealValue || 0)}
                      </strong>
                    </div>
                    <div className="client-metric-card">
                      <span className="client-metric-lbl">Active Projects</span>
                      <strong className="client-metric-val" style={{ color: '#2563eb' }}>
                        {projects.filter(p => p.status === 'Active').length} <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>of {projects.length}</span>
                      </strong>
                    </div>
                    <div className="client-metric-card">
                      <span className="client-metric-lbl">Total Billed</span>
                      <strong className="client-metric-val">{formatINR(finance.totalBilled)}</strong>
                    </div>
                    <div className="client-metric-card">
                      <span className="client-metric-lbl">Outstanding Balance</span>
                      <strong className="client-metric-val" style={{ color: finance.pending > 0 ? '#d97706' : '#16a34a' }}>
                        {formatINR(finance.pending)}
                      </strong>
                    </div>
                  </div>

                  {/* Company & Contact Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1.25rem' }}>
                    {/* Primary Contact Profile */}
                    <div className="client-summary-card">
                      <div className="client-card-section-title">
                        <span>👤 Primary Contact Person</span>
                      </div>
                      <div className="client-prop-grid">
                        <div className="client-prop-row">
                          <span className="client-prop-key">Name:</span>
                          <span className="client-prop-val"><strong>{client.contactPerson || client.name}</strong></span>
                        </div>
                        <div className="client-prop-row">
                          <span className="client-prop-key">Designation:</span>
                          <span className="client-prop-val">{client.designation || 'Key Decision Maker'}</span>
                        </div>
                        <div className="client-prop-row">
                          <span className="client-prop-key">Email:</span>
                          <span className="client-prop-val">
                            <a href={`mailto:${client.email}`} style={{ color: '#2563eb' }}>{client.email}</a>
                          </span>
                        </div>
                        <div className="client-prop-row">
                          <span className="client-prop-key">Phone:</span>
                          <span className="client-prop-val">
                            {client.phone ? <a href={`tel:${client.phone}`} style={{ color: '#2563eb' }}>{client.phone}</a> : '—'}
                          </span>
                        </div>
                        {client.alternatePhone && (
                          <div className="client-prop-row">
                            <span className="client-prop-key">Alternate Phone:</span>
                            <span className="client-prop-val">{client.alternatePhone}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Commercial Terms & Source */}
                    <div className="client-summary-card">
                      <div className="client-card-section-title">
                        <span>💼 Commercial Profile</span>
                      </div>
                      <div className="client-prop-grid">
                        <div className="client-prop-row">
                          <span className="client-prop-key">Acquisition Source:</span>
                          <span className="client-prop-val">{client.source || 'Direct'}</span>
                        </div>
                        <div className="client-prop-row">
                          <span className="client-prop-key">Payment Terms:</span>
                          <span className="client-prop-val">Net {client.paymentTerms || 30} Days</span>
                        </div>
                        <div className="client-prop-row">
                          <span className="client-prop-key">GSTIN / Tax ID:</span>
                          <span className="client-prop-val">{client.gstin || '—'}</span>
                        </div>
                        <div className="client-prop-row">
                          <span className="client-prop-key">PAN:</span>
                          <span className="client-prop-val">{client.pan || '—'}</span>
                        </div>
                        <div className="client-prop-row">
                          <span className="client-prop-key">Onboarded Since:</span>
                          <span className="client-prop-val">{formatDate(client.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Registered & Billing Addresses */}
                  <div className="client-summary-card">
                    <div className="client-card-section-title">
                      <span>📍 Office &amp; Billing Locations</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem', marginTop: '0.5rem' }}>
                      <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                          Registered Office
                        </span>
                        <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.85rem', color: '#1e293b' }}>
                          {client.address || 'Address not recorded'}
                          {client.city && `, ${client.city}`}
                          {client.state && `, ${client.state}`}
                          {client.pincode && ` - ${client.pincode}`}
                          {client.country && `, ${client.country}`}
                        </p>
                      </div>
                      <div style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                          Billing Address
                        </span>
                        <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.85rem', color: '#1e293b' }}>
                          {client.billingAddress || client.address || 'Same as registered office'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Contracted Services */}
                  {client.services?.length > 0 && (
                    <div className="client-summary-card">
                      <div className="client-card-section-title">
                        <span>🛠️ Contracted Services &amp; Solutions</span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
                        {client.services.map((srv, i) => (
                          <span
                            key={i}
                            style={{
                              background: '#eff6ff',
                              color: '#1d4ed8',
                              border: '1px solid #bfdbfe',
                              padding: '0.3rem 0.75rem',
                              borderRadius: '20px',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                            }}
                          >
                            {srv}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Notes & Follow-up */}
                  <div className="client-summary-card">
                    <div className="client-card-section-title">
                      <span>📝 Relationship Notes &amp; Follow-Up Schedule</span>
                    </div>
                    <div style={{ marginTop: '0.5rem' }}>
                      {client.nextFollowUp && (
                        <div
                          style={{
                            background: '#fef3c7',
                            border: '1px solid #fde68a',
                            color: '#92400e',
                            padding: '0.5rem 0.85rem',
                            borderRadius: '8px',
                            fontSize: '0.825rem',
                            fontWeight: 600,
                            marginBottom: '0.75rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                          }}
                        >
                          <span>📅 Next Scheduled Review / Follow-Up:</span>
                          <strong>{formatDate(client.nextFollowUp)}</strong>
                        </div>
                      )}
                      <p style={{ margin: 0, fontSize: '0.875rem', color: '#334155', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                        {client.notes || 'No general relationship notes recorded yet. Use "+ Log Activity" or "Edit" to record context.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 2: COMMERCIAL (DEALS, LEADS, PROPOSALS) ── */}
              {activeTab === 'commercial' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Source Lead Banner */}
                  {client.sourceLead && (
                    <div
                      style={{
                        background: '#f0fdf4',
                        border: '1px solid #bbf7d0',
                        borderRadius: '10px',
                        padding: '1rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#16a34a', textTransform: 'uppercase' }}>
                          Originating Pipeline Record
                        </span>
                        <h4 style={{ margin: '0.2rem 0', color: '#14532d', fontSize: '0.95rem' }}>
                          Converted from Lead: {client.sourceLead.leadCode || 'LD-XXXX'} ({client.sourceLead.name || client.name})
                        </h4>
                        <p style={{ margin: 0, fontSize: '0.8rem', color: '#166534' }}>
                          Estimated Value: ₹{client.sourceLead.estimatedValue || 0} • Status: {client.sourceLead.status || 'Won'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Deals List */}
                  <div>
                    <h4 style={{ margin: '0 0 0.75rem 0', color: '#0f172a', fontSize: '1rem' }}>
                      💼 Won &amp; Active Deals ({deals.length})
                    </h4>
                    {deals.length === 0 ? (
                      <div className="client-sub-empty">No commercial deals linked to this client yet.</div>
                    ) : (
                      <div className="client-table-scroll">
                        <table className="client-sub-table">
                          <thead>
                            <tr>
                              <th>Deal ID</th>
                              <th>Title</th>
                              <th>Deal Value</th>
                              <th>Stage</th>
                              <th>Payment Terms</th>
                              <th>Owner</th>
                              <th>Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {deals.map((deal) => (
                              <tr key={deal._id}>
                                <td><span className="client-code-tag">{deal.dealId || 'DEAL'}</span></td>
                                <td><strong>{deal.title}</strong></td>
                                <td style={{ color: '#059669', fontWeight: 700 }}>{formatINR(deal.finalValue)}</td>
                                <td>
                                  <span className={`client-status-badge ${(deal.stage || 'Won').toLowerCase()}`}>
                                    {deal.stage || 'Won'}
                                  </span>
                                </td>
                                <td>{deal.paymentTerms || 'Standard'}</td>
                                <td>{deal.owner?.firstName ? `${deal.owner.firstName} ${deal.owner.lastName || ''}` : deal.ownerName || 'Team'}</td>
                                <td>{formatDate(deal.createdAt)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Proposals & Quotes List */}
                  <div>
                    <h4 style={{ margin: '0 0 0.75rem 0', color: '#0f172a', fontSize: '1rem' }}>
                      📄 Commercial Proposals &amp; Quotations ({proposals.length})
                    </h4>
                    {proposals.length === 0 ? (
                      <div className="client-sub-empty">No formal proposals or quotations generated yet.</div>
                    ) : (
                      <div className="client-table-scroll">
                        <table className="client-sub-table">
                          <thead>
                            <tr>
                              <th>Proposal #</th>
                              <th>Title</th>
                              <th>Type</th>
                              <th>Total Amount</th>
                              <th>Status</th>
                              <th>Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {proposals.map((prop) => (
                              <tr key={prop._id}>
                                <td><span className="client-code-tag">{prop.proposalNumber}</span></td>
                                <td><strong>{prop.title}</strong></td>
                                <td>{prop.documentType || 'Proposal'}</td>
                                <td style={{ fontWeight: 700 }}>{formatINR(prop.total)}</td>
                                <td>
                                  <span className={`client-status-badge ${(prop.status || 'Draft').toLowerCase()}`}>
                                    {prop.status}
                                  </span>
                                </td>
                                <td>{formatDate(prop.createdAt)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── TAB 3: PROJECTS & DELIVERY ── */}
              {activeTab === 'projects' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Linked Projects */}
                  <div>
                    <h4 style={{ margin: '0 0 0.75rem 0', color: '#0f172a', fontSize: '1rem' }}>
                      🚀 Production Projects ({projects.length})
                    </h4>
                    {projects.length === 0 ? (
                      <div className="client-sub-empty">No projects allocated for this client in the system.</div>
                    ) : (
                      <div className="client-table-scroll">
                        <table className="client-sub-table">
                          <thead>
                            <tr>
                              <th>Project Name</th>
                              <th>Category</th>
                              <th>Status</th>
                              <th>Project Lead</th>
                              <th>Start Date</th>
                              <th>Due Date</th>
                              <th>Budget</th>
                            </tr>
                          </thead>
                          <tbody>
                            {projects.map((proj) => (
                              <tr key={proj._id}>
                                <td><strong>{proj.name}</strong></td>
                                <td>{proj.category || 'Tech'}</td>
                                <td>
                                  <span className={`client-status-badge ${(proj.status || 'Active').toLowerCase()}`}>
                                    {proj.status}
                                  </span>
                                </td>
                                <td>{proj.owner?.firstName ? `${proj.owner.firstName} ${proj.owner.lastName || ''}` : 'Team'}</td>
                                <td>{formatDate(proj.startDate)}</td>
                                <td>{formatDate(proj.dueDate)}</td>
                                <td style={{ fontWeight: 700 }}>{formatINR(proj.budget)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Commercial Handovers */}
                  <div>
                    <h4 style={{ margin: '0 0 0.75rem 0', color: '#0f172a', fontSize: '1rem' }}>
                      🤝 Commercial Delivery Handovers ({handovers.length})
                    </h4>
                    {handovers.length === 0 ? (
                      <div className="client-sub-empty">No commercial handovers submitted for this client.</div>
                    ) : (
                      <div className="client-table-scroll">
                        <table className="client-sub-table">
                          <thead>
                            <tr>
                              <th>Handover ID</th>
                              <th>Project Name</th>
                              <th>Scope</th>
                              <th>Amount</th>
                              <th>Status</th>
                              <th>BD Lead</th>
                              <th>Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {handovers.map((h) => (
                              <tr key={h._id}>
                                <td><span className="client-code-tag">{h.handoverId}</span></td>
                                <td><strong>{h.projectName}</strong></td>
                                <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {h.scopeOfWork || 'Standard deliverables'}
                                </td>
                                <td style={{ fontWeight: 700 }}>{formatINR(h.finalAmount)}</td>
                                <td>
                                  <span className={`client-status-badge ${(h.status || 'Draft').toLowerCase()}`}>
                                    {h.status}
                                  </span>
                                </td>
                                <td>{h.bdOwner?.firstName ? `${h.bdOwner.firstName} ${h.bdOwner.lastName || ''}` : 'Team'}</td>
                                <td>{formatDate(h.createdAt)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── TAB 4: FINANCE ── */}
              {activeTab === 'finance' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Summary row */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.75rem' }}>
                    <div className="client-metric-card">
                      <span className="client-metric-lbl">Total Billed</span>
                      <strong className="client-metric-val">{formatINR(finance.totalBilled)}</strong>
                    </div>
                    <div className="client-metric-card">
                      <span className="client-metric-lbl">Total Paid</span>
                      <strong className="client-metric-val" style={{ color: '#059669' }}>{formatINR(finance.paid)}</strong>
                    </div>
                    <div className="client-metric-card">
                      <span className="client-metric-lbl">Pending Balance</span>
                      <strong className="client-metric-val" style={{ color: '#d97706' }}>{formatINR(finance.pending)}</strong>
                    </div>
                    <div className="client-metric-card">
                      <span className="client-metric-lbl">Overdue Amount</span>
                      <strong className="client-metric-val" style={{ color: '#dc2626' }}>{formatINR(finance.overdue)}</strong>
                    </div>
                  </div>

                  {/* Invoices List */}
                  <div>
                    <h4 style={{ margin: '0 0 0.75rem 0', color: '#0f172a', fontSize: '1rem' }}>
                      🧾 Invoices &amp; Billing History ({invoices.length})
                    </h4>
                    {invoices.length === 0 ? (
                      <div className="client-sub-empty">No invoices issued for this client yet.</div>
                    ) : (
                      <div className="client-table-scroll">
                        <table className="client-sub-table">
                          <thead>
                            <tr>
                              <th>Invoice #</th>
                              <th>Issue Date</th>
                              <th>Due Date</th>
                              <th>Amount</th>
                              <th>Paid</th>
                              <th>Balance</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {invoices.map((inv) => (
                              <tr key={inv._id}>
                                <td><span className="client-code-tag">{inv.invoiceNumber}</span></td>
                                <td>{formatDate(inv.issueDate)}</td>
                                <td>{formatDate(inv.dueDate)}</td>
                                <td style={{ fontWeight: 700 }}>{formatINR(inv.total)}</td>
                                <td style={{ color: '#059669' }}>{formatINR(inv.paidAmount)}</td>
                                <td style={{ color: inv.balance > 0 ? '#dc2626' : '#64748b', fontWeight: 600 }}>
                                  {formatINR(inv.balance !== undefined ? inv.balance : (inv.total - inv.paidAmount))}
                                </td>
                                <td>
                                  <span className={`client-status-badge ${(inv.status || 'Sent').toLowerCase()}`}>
                                    {inv.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── TAB 5: COMMUNICATION ── */}
              {activeTab === 'communication' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4 style={{ margin: 0, color: '#0f172a' }}>Communication Log &amp; Interactions</h4>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setActivityForm((prev) => ({ ...prev, type: 'Call' }));
                          setShowActivityModal(true);
                        }}
                        className="client-action-btn"
                      >
                        📞 Log Call
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActivityForm((prev) => ({ ...prev, type: 'WhatsApp' }));
                          setShowActivityModal(true);
                        }}
                        className="client-action-btn"
                      >
                        💬 Log WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActivityForm((prev) => ({ ...prev, type: 'Email' }));
                          setShowActivityModal(true);
                        }}
                        className="client-action-btn"
                      >
                        ✉️ Log Email
                      </button>
                    </div>
                  </div>

                  {activities.length === 0 ? (
                    <div className="client-sub-empty">No calls, WhatsApp, or email interactions logged yet.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {activities.map((act) => (
                        <div
                          key={act._id}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            padding: '0.85rem 1rem',
                            display: 'flex',
                            gap: '0.75rem',
                          }}
                        >
                          <span style={{ fontSize: '1.25rem' }}>
                            {act.type === 'Call' ? '📞' : act.type === 'WhatsApp' ? '💬' : act.type === 'Email' ? '✉️' : act.type === 'Meeting' ? '🤝' : '📝'}
                          </span>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{act.title || act.type}</strong>
                              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{formatDateTime(act.createdAt)}</span>
                            </div>
                            {act.notes && (
                              <p style={{ margin: '0.3rem 0', fontSize: '0.825rem', color: '#475569', lineHeight: 1.4 }}>
                                {act.notes}
                              </p>
                            )}
                            <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
                              <span>Logged by: <strong>{act.userName || act.user?.firstName || 'User'}</strong></span>
                              {act.outcome && <span>Outcome: <strong style={{ color: '#059669' }}>{act.outcome}</strong></span>}
                              {act.nextAction && <span>Next Action: <strong>{act.nextAction}</strong></span>}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── TAB 6: DOCUMENTS ── */}
              {activeTab === 'documents' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <h4 style={{ margin: 0, color: '#0f172a' }}>Connected Contracts, Proposals &amp; Files</h4>
                  {proposals.length === 0 && handovers.length === 0 ? (
                    <div className="client-sub-empty">No proposals or formal documents linked yet.</div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                      {proposals.map((prop) => (
                        <div
                          key={prop._id}
                          style={{
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            padding: '1rem',
                            background: '#f8fafc',
                          }}
                        >
                          <span style={{ fontSize: '0.75rem', color: '#2563eb', fontWeight: 700 }}>
                            {prop.documentType || 'Proposal'} • {prop.proposalNumber}
                          </span>
                          <h4 style={{ margin: '0.25rem 0', color: '#0f172a', fontSize: '0.95rem' }}>
                            {prop.title}
                          </h4>
                          <strong style={{ color: '#059669', fontSize: '1.1rem', display: 'block', margin: '0.25rem 0' }}>
                            {formatINR(prop.total)}
                          </strong>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Generated on {formatDate(prop.createdAt)}</span>
                        </div>
                      ))}
                      {handovers.map((h) => (
                        <div
                          key={h._id}
                          style={{
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            padding: '1rem',
                            background: '#f8fafc',
                          }}
                        >
                          <span style={{ fontSize: '0.75rem', color: '#7c3aed', fontWeight: 700 }}>
                            Handover Document • {h.handoverId}
                          </span>
                          <h4 style={{ margin: '0.25rem 0', color: '#0f172a', fontSize: '0.95rem' }}>
                            {h.projectName}
                          </h4>
                          <strong style={{ color: '#059669', fontSize: '1.1rem', display: 'block', margin: '0.25rem 0' }}>
                            {formatINR(h.finalAmount)}
                          </strong>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Submitted on {formatDate(h.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── TAB 7: ACTIVITY TIMELINE ── */}
              {activeTab === 'timeline' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4 style={{ margin: 0, color: '#0f172a' }}>Chronological Relationship Activity</h4>
                    <button
                      type="button"
                      onClick={() => setShowActivityModal(true)}
                      className="client-action-btn action-primary"
                    >
                      + Add Note / Activity
                    </button>
                  </div>

                  {activities.length === 0 ? (
                    <div className="client-sub-empty">No chronological events logged yet.</div>
                  ) : (
                    <div className="client-timeline-stream">
                      {activities.map((item, idx) => (
                        <div key={item._id || idx} className="client-timeline-item">
                          <div className="client-timeline-dot"></div>
                          <div className="client-timeline-content">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <strong style={{ color: '#0f172a', fontSize: '0.9rem' }}>
                                {item.title || item.type}
                              </strong>
                              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {formatDateTime(item.createdAt)}
                              </span>
                            </div>
                            {item.notes && (
                              <p style={{ margin: '0.35rem 0', fontSize: '0.825rem', color: '#334155', lineHeight: 1.45 }}>
                                {item.notes}
                              </p>
                            )}
                            <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
                              <span>By: <strong>{item.userName || item.user?.firstName || 'System'}</strong></span>
                              {item.outcome && <span>Outcome: <strong style={{ color: '#16a34a' }}>{item.outcome}</strong></span>}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── TAB 8: AUDIT TRAIL ── */}
              {activeTab === 'audit' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <h4 style={{ margin: 0, color: '#0f172a' }}>Immutable Audit Log &amp; Lifecycle Records</h4>
                  {history.length === 0 ? (
                    <div className="client-sub-empty">No modification audit entries recorded yet.</div>
                  ) : (
                    <div className="client-table-scroll">
                      <table className="client-sub-table">
                        <thead>
                          <tr>
                            <th>Action</th>
                            <th>Performed By</th>
                            <th>Details</th>
                            <th>Timestamp</th>
                          </tr>
                        </thead>
                        <tbody>
                          {history
                            .slice()
                            .reverse()
                            .map((h, i) => (
                              <tr key={i}>
                                <td><span className="client-audit-badge">{h.action}</span></td>
                                <td>{h.performedByName || 'System'}</td>
                                <td>{h.details || '—'}</td>
                                <td>{formatDateTime(h.timestamp)}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* ── MODAL: EDIT CLIENT ── */}
        {showEditModal && (
          <ClientFormModal
            clientToEdit={client}
            onClose={() => setShowEditModal(false)}
            onUpdated={(updatedClient) => {
              setData((prev) => ({ ...prev, client: updatedClient }));
              showToast('Client details updated.');
              if (onClientUpdated) onClientUpdated();
            }}
          />
        )}

        {/* ── MODAL: LOG ACTIVITY ── */}
        {showActivityModal && (
          <div className="bd-modal-overlay" onClick={() => setShowActivityModal(false)}>
            <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
              <div className="bd-modal-head">
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>Log Client Activity</h3>
                <button onClick={() => setShowActivityModal(false)} type="button">✕</button>
              </div>
              <form onSubmit={handleLogActivity}>
                <div className="bd-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {actionError && <div style={{ color: '#b91c1c', fontSize: '0.85rem' }}>{actionError}</div>}
                  <div className="client-field-group">
                    <label className="client-field-label">Activity Type</label>
                    <select
                      className="client-field-input"
                      value={activityForm.type}
                      onChange={(e) => setActivityForm({ ...activityForm, type: e.target.value })}
                    >
                      <option value="Call">📞 Phone Call</option>
                      <option value="WhatsApp">💬 WhatsApp Message</option>
                      <option value="Email">✉️ Email Exchange</option>
                      <option value="Meeting">🤝 Meeting / Discussion</option>
                      <option value="Note">📝 Account Note</option>
                      <option value="Follow-up">📅 Scheduled Follow-up</option>
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Subject / Title *</label>
                    <input
                      type="text"
                      className="client-field-input"
                      placeholder="e.g. Discussed Q3 feature expansion"
                      value={activityForm.title}
                      onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })}
                      required
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Discussion Details / Notes</label>
                    <textarea
                      className="client-field-input"
                      rows="3"
                      placeholder="Conversation summary, blockers, decisions made..."
                      value={activityForm.notes}
                      onChange={(e) => setActivityForm({ ...activityForm, notes: e.target.value })}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div className="client-field-group">
                      <label className="client-field-label">Outcome</label>
                      <input
                        type="text"
                        className="client-field-input"
                        placeholder="e.g. Positive / Agreement"
                        value={activityForm.outcome}
                        onChange={(e) => setActivityForm({ ...activityForm, outcome: e.target.value })}
                      />
                    </div>
                    <div className="client-field-group">
                      <label className="client-field-label">Next Action</label>
                      <input
                        type="text"
                        className="client-field-input"
                        placeholder="e.g. Send updated quote"
                        value={activityForm.nextAction}
                        onChange={(e) => setActivityForm({ ...activityForm, nextAction: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="bd-modal-foot" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', padding: '0.85rem 1.25rem' }}>
                  <button type="button" onClick={() => setShowActivityModal(false)} className="client-action-btn">Cancel</button>
                  <button type="submit" disabled={actionLoading} className="client-action-btn action-primary">
                    {actionLoading ? 'Saving...' : 'Save Activity'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── MODAL: SCHEDULE MEETING ── */}
        {showMeetingModal && (
          <div className="bd-modal-overlay" onClick={() => setShowMeetingModal(false)}>
            <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
              <div className="bd-modal-head">
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>Schedule Client Meeting</h3>
                <button onClick={() => setShowMeetingModal(false)} type="button">✕</button>
              </div>
              <form onSubmit={handleScheduleMeeting}>
                <div className="bd-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {actionError && <div style={{ color: '#b91c1c', fontSize: '0.85rem' }}>{actionError}</div>}
                  <div className="client-field-group">
                    <label className="client-field-label">Meeting Title *</label>
                    <input
                      type="text"
                      className="client-field-input"
                      placeholder={`e.g. Monthly Review with ${client.company}`}
                      value={meetingForm.title}
                      onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })}
                      required
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div className="client-field-group">
                      <label className="client-field-label">Start Date &amp; Time *</label>
                      <input
                        type="datetime-local"
                        className="client-field-input"
                        value={meetingForm.startAt}
                        onChange={(e) => setMeetingForm({ ...meetingForm, startAt: e.target.value })}
                        required
                      />
                    </div>
                    <div className="client-field-group">
                      <label className="client-field-label">End Date &amp; Time</label>
                      <input
                        type="datetime-local"
                        className="client-field-input"
                        value={meetingForm.endAt}
                        onChange={(e) => setMeetingForm({ ...meetingForm, endAt: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Meeting Link / Platform</label>
                    <input
                      type="text"
                      className="client-field-input"
                      placeholder="https://meet.google.com/xyz-abc"
                      value={meetingForm.meetingLink}
                      onChange={(e) => setMeetingForm({ ...meetingForm, meetingLink: e.target.value })}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Agenda</label>
                    <textarea
                      className="client-field-input"
                      rows="2"
                      placeholder="Key objectives to discuss..."
                      value={meetingForm.agenda}
                      onChange={(e) => setMeetingForm({ ...meetingForm, agenda: e.target.value })}
                    />
                  </div>
                </div>
                <div className="bd-modal-foot" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', padding: '0.85rem 1.25rem' }}>
                  <button type="button" onClick={() => setShowMeetingModal(false)} className="client-action-btn">Cancel</button>
                  <button type="submit" disabled={actionLoading} className="client-action-btn action-primary">
                    {actionLoading ? 'Scheduling...' : 'Schedule & Sync'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── MODAL: CHANGE STATUS ── */}
        {showStatusModal && (
          <div className="bd-modal-overlay" onClick={() => setShowStatusModal(false)}>
            <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
              <div className="bd-modal-head">
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>Change Client Status</h3>
                <button onClick={() => setShowStatusModal(false)} type="button">✕</button>
              </div>
              <form onSubmit={handleUpdateStatus}>
                <div className="bd-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {actionError && <div style={{ color: '#b91c1c', fontSize: '0.85rem' }}>{actionError}</div>}
                  <div className="client-field-group">
                    <label className="client-field-label">New Status</label>
                    <select
                      className="client-field-input"
                      value={statusForm.status}
                      onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                    >
                      <option value="Active">Active Account</option>
                      <option value="Onboarding">Onboarding</option>
                      <option value="Prospect">Prospect</option>
                      <option value="On Hold">On Hold</option>
                      <option value="At Risk">At Risk</option>
                      <option value="Completed">Completed</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Reason for Transition</label>
                    <input
                      type="text"
                      className="client-field-input"
                      placeholder="e.g. Contract signed, payment pending"
                      value={statusForm.reason}
                      onChange={(e) => setStatusForm({ ...statusForm, reason: e.target.value })}
                    />
                  </div>
                </div>
                <div className="bd-modal-foot" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', padding: '0.85rem 1.25rem' }}>
                  <button type="button" onClick={() => setShowStatusModal(false)} className="client-action-btn">Cancel</button>
                  <button type="submit" disabled={actionLoading} className="client-action-btn action-primary">
                    {actionLoading ? 'Updating...' : 'Update Status'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── MODAL: CHANGE HEALTH ── */}
        {showHealthModal && (
          <div className="bd-modal-overlay" onClick={() => setShowHealthModal(false)}>
            <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
              <div className="bd-modal-head">
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>Update Account Health</h3>
                <button onClick={() => setShowHealthModal(false)} type="button">✕</button>
              </div>
              <form onSubmit={handleUpdateHealth}>
                <div className="bd-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {actionError && <div style={{ color: '#b91c1c', fontSize: '0.85rem' }}>{actionError}</div>}
                  <div className="client-field-group">
                    <label className="client-field-label">Health Rating</label>
                    <select
                      className="client-field-input"
                      value={healthForm.health}
                      onChange={(e) => setHealthForm({ ...healthForm, health: e.target.value })}
                    >
                      <option value="Healthy">🟢 Healthy (Smooth delivery, satisfied stakeholder)</option>
                      <option value="Attention">🟡 Attention (Upcoming deadline or payment query)</option>
                      <option value="At Risk">🔴 At Risk (Escalation, dispute, overdue balance)</option>
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Reason / Assessment Notes</label>
                    <input
                      type="text"
                      className="client-field-input"
                      placeholder="e.g. Invoice overdue by 14 days"
                      value={healthForm.reason}
                      onChange={(e) => setHealthForm({ ...healthForm, reason: e.target.value })}
                    />
                  </div>
                </div>
                <div className="bd-modal-foot" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', padding: '0.85rem 1.25rem' }}>
                  <button type="button" onClick={() => setShowHealthModal(false)} className="client-action-btn">Cancel</button>
                  <button type="submit" disabled={actionLoading} className="client-action-btn action-primary">
                    {actionLoading ? 'Updating...' : 'Save Health Rating'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── MODAL: REASSIGN OWNER ── */}
        {showOwnerModal && (
          <div className="bd-modal-overlay" onClick={() => setShowOwnerModal(false)}>
            <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
              <div className="bd-modal-head">
                <h3 style={{ margin: 0, fontSize: '1.15rem' }}>Reassign Account Owner</h3>
                <button onClick={() => setShowOwnerModal(false)} type="button">✕</button>
              </div>
              <form onSubmit={handleUpdateOwner}>
                <div className="bd-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {actionError && <div style={{ color: '#b91c1c', fontSize: '0.85rem' }}>{actionError}</div>}
                  <div className="client-field-group">
                    <label className="client-field-label">Select BD / Account Manager *</label>
                    <select
                      className="client-field-input"
                      value={ownerForm.ownerId}
                      onChange={(e) => setOwnerForm({ ...ownerForm, ownerId: e.target.value })}
                      required
                    >
                      <option value="">Select an employee...</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName || ''} ({emp.designation || emp.department})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Reason for Reassignment</label>
                    <input
                      type="text"
                      className="client-field-input"
                      placeholder="e.g. Strategic account realignment"
                      value={ownerForm.reason}
                      onChange={(e) => setOwnerForm({ ...ownerForm, reason: e.target.value })}
                    />
                  </div>
                </div>
                <div className="bd-modal-foot" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', padding: '0.85rem 1.25rem' }}>
                  <button type="button" onClick={() => setShowOwnerModal(false)} className="client-action-btn">Cancel</button>
                  <button type="submit" disabled={actionLoading} className="client-action-btn action-primary">
                    {actionLoading ? 'Reassigning...' : 'Reassign Owner'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
