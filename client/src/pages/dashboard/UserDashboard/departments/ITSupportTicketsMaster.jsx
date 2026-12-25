import React, { useEffect, useState, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import apiClient from '../../../../services/apiClient';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

export default function ITSupportTicketsMaster({ isEmbedded = false, onNavigateTab }) {
  const location = useLocation();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(() => {
    return new URLSearchParams(window.location.search).get('action') === 'new';
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'new') {
      setIsCreateOpen(true);
    }
  }, [location.search]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isMessageOpen, setIsMessageOpen] = useState(false);
  const [isResolveOpen, setIsResolveOpen] = useState(false);

  // Message form
  const [messageText, setMessageText] = useState('');
  const [isInternal, setIsInternal] = useState(false);

  // Resolve form
  const [resolutionSummary, setResolutionSummary] = useState('');

  // Create Form
  const [form, setForm] = useState({
    title: '',
    category: 'General Technical',
    priority: 'Medium',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadTickets = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (search.trim()) params.search = search.trim();

      const res = await apiClient.get('/it/tickets', { params });
      setTickets(res.data?.data?.tickets || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Support Tickets from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, [statusFilter, categoryFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadTickets();
  };

  const handleResetFilters = () => {
    setStatusFilter('all');
    setCategoryFilter('all');
    setSearch('');
    setTimeout(loadTickets, 10);
  };

  // KPIs
  const kpis = useMemo(() => {
    const total = tickets.length;
    const open = tickets.filter((t) => t.status === 'Open').length;
    const inProgress = tickets.filter((t) => t.status === 'In Progress').length;
    const resolved = tickets.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length;
    const now = new Date();
    const slaBreached = tickets.filter((t) => t.resolutionSla && new Date(t.resolutionSla) < now && t.status !== 'Resolved' && t.status !== 'Closed').length;
    return { total, open, inProgress, resolved, slaBreached };
  }, [tickets]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      alert('Please enter a ticket title');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post('/it/tickets', form);
      setIsCreateOpen(false);
      setForm({
        title: '',
        category: 'General Technical',
        priority: 'Medium',
        description: '',
      });
      showToast('Support ticket filed and SLA targets assigned');
      loadTickets();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create ticket');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddMessageSubmit = async (e) => {
    e.preventDefault();
    if (!messageText.trim()) {
      alert('Please enter a message note');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post(`/it/tickets/${selectedTicket._id}/messages`, {
        message: messageText,
        isInternal,
      });
      setIsMessageOpen(false);
      setMessageText('');
      showToast('Message added to ticket conversation thread');
      loadTickets();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to append message');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    if (!resolutionSummary.trim()) {
      alert('Please enter a resolution summary');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post(`/it/tickets/${selectedTicket._id}/resolve`, {
        resolutionSummary,
      });
      setIsResolveOpen(false);
      setResolutionSummary('');
      showToast('Ticket resolved and customer notification dispatched');
      loadTickets();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to resolve ticket');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusPillClass = (status) => {
    switch (status) {
      case 'Resolved':
      case 'Closed': return 'it-pill-green';
      case 'In Progress': return 'it-pill-blue';
      case 'Waiting on Customer': return 'it-pill-amber';
      case 'Escalated': return 'it-pill-red';
      default: return 'it-pill-purple';
    }
  };

  const getPriorityPillClass = (priority) => {
    switch (priority) {
      case 'Urgent': return 'it-pill-red';
      case 'High': return 'it-pill-amber';
      case 'Low': return 'it-pill-gray';
      default: return 'it-pill-blue';
    }
  };

  return (
    <div className="it-module-container" data-testid="it-tickets-master">
      {/* ── Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title it-title">IT Support Tickets &amp; SLA Helpdesk</h2>
          <p className="it-module-desc">
            Technical intake, automated SLA computation, threaded client communications, and escalation tracking.
          </p>
        </div>
        <div className="it-header-quick-actions">
          <button
            type="button"
            className="it-btn it-btn-primary"
            onClick={() => setIsCreateOpen(true)}
            id="btn-create-ticket"
            data-testid="create-ticket-btn"
          >
            <span>+</span> Create Support Ticket
          </button>
          <button
            type="button"
            className="it-btn it-btn-secondary"
            onClick={loadTickets}
            disabled={loading}
          >
            <span>↻</span> Refresh
          </button>
        </div>
      </div>

      {/* ── KPI Strip ── */}
      <div className="it-kpi-grid">
        <div className="it-kpi-card kpi-blue">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Total Tickets</span>
          </div>
          <div className="it-kpi-value">{loading ? '...' : kpis.total}</div>
        </div>

        <div className="it-kpi-card kpi-purple">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Open / New</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.open}
          </div>
        </div>

        <div className="it-kpi-card kpi-blue">
          <div className="it-kpi-header">
            <span className="it-kpi-label">In Progress</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.inProgress}
          </div>
        </div>

        <div className="it-kpi-card kpi-red">
          <div className="it-kpi-header">
            <span className="it-kpi-label">SLA Breached</span>
          </div>
          <div className={`it-kpi-value ${kpis.slaBreached > 0 ? 'status-danger' : ''}`}>
            {loading ? '...' : kpis.slaBreached}
          </div>
        </div>

        <div className="it-kpi-card kpi-green">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Resolved</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.resolved}
          </div>
        </div>
      </div>

      {/* ── Filter Toolbar ── */}
      <div className="it-filter-toolbar">
        <div className="it-filter-group">
          <select
            className="it-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by Category"
          >
            <option value="all">All Categories</option>
            <option value="General Technical">General Technical</option>
            <option value="Hosting / Server">Hosting / Server</option>
            <option value="Database">Database</option>
            <option value="Integration / API">Integration / API</option>
            <option value="Payment Gateway">Payment Gateway</option>
            <option value="Domain / SSL">Domain / SSL</option>
          </select>

          <select
            className="it-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            data-testid="ticket-status-filter"
            aria-label="Filter by Status"
          >
            <option value="all">All Statuses</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Waiting on Customer">Waiting on Customer</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>

          {(categoryFilter !== 'all' || statusFilter !== 'all' || search) && (
            <button
              type="button"
              className="it-btn it-btn-ghost it-btn-sm"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          )}
        </div>

        <form onSubmit={handleSearchSubmit} className="it-search-form">
          <input
            type="text"
            className="it-input it-search-input"
            placeholder="Search ticket ID or subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="ticket-search-input"
          />
          <button type="submit" className="it-btn it-btn-sm it-btn-secondary">
            Search
          </button>
        </form>
      </div>

      {toast && (
        <div className="it-alert-banner it-alert-success">
          <span>✓ {toast}</span>
        </div>
      )}

      {error && (
        <div className="it-alert-banner it-alert-error">
          <span>⚠️ {error}</span>
          <button type="button" className="it-btn it-btn-sm it-btn-secondary" onClick={loadTickets}>
            Retry
          </button>
        </div>
      )}

      {/* ── Table View ── */}
      <div className="it-table-container">
        {loading ? (
          <div className="it-state-box">
            <div className="it-skeleton-row" style={{ width: '80%' }} />
            <div className="it-skeleton-row" style={{ width: '60%' }} />
            <div className="it-skeleton-row" style={{ width: '70%' }} />
            <p className="it-state-desc" style={{ marginTop: '8px' }}>
              Loading Tickets from MongoDB Atlas...
            </p>
          </div>
        ) : tickets.length === 0 ? (
          <div className="it-state-box">
            <span className="it-state-icon">🎫</span>
            <h3 className="it-state-title">No Support Tickets Found</h3>
            <p className="it-state-desc">
              All helpdesk queues are clear or no tickets match the selected filters.
            </p>
            <button
              type="button"
              className="it-btn it-btn-primary"
              onClick={() => setIsCreateOpen(true)}
            >
              + Create Support Ticket
            </button>
          </div>
        ) : (
          <table className="it-mgmt-table" data-testid="it-tickets-table">
            <thead>
              <tr>
                <th>Ticket ID</th>
                <th>Subject &amp; Requester</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Assignee</th>
                <th>SLA Target</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket._id} data-testid={`ticket-row-${ticket.ticketId}`}>
                  <td>
                    <button
                      type="button"
                      className="it-id-link"
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                      onClick={() => {
                        setSelectedTicket(ticket);
                        setIsDetailOpen(true);
                      }}
                    >
                      {ticket.ticketId}
                    </button>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--it-slate-900)' }}>{ticket.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--it-slate-500)' }}>
                      Requester: {ticket.clientName || 'Internal Client'}
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>{ticket.category}</span>
                  </td>
                  <td>
                    <span className={`it-pill ${getPriorityPillClass(ticket.priority)}`}>
                      {ticket.priority}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.82rem', color: 'var(--it-slate-700)' }}>
                      {ticket.assignedTo?.name || 'Asha Support Desk'}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>
                      {ticket.resolutionSla ? new Date(ticket.resolutionSla).toLocaleString() : 'Standard SLA'}
                    </span>
                  </td>
                  <td>
                    <span className={`it-pill ${getStatusPillClass(ticket.status)}`}>
                      {ticket.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="it-btn it-btn-sm it-btn-secondary"
                        onClick={() => {
                          setSelectedTicket(ticket);
                          setIsDetailOpen(true);
                        }}
                      >
                        Thread
                      </button>

                      {ticket.status !== 'Resolved' && ticket.status !== 'Closed' && (
                        <button
                          type="button"
                          className="it-btn it-btn-sm it-btn-success-sm"
                          onClick={() => {
                            setSelectedTicket(ticket);
                            setIsResolveOpen(true);
                          }}
                          title="Resolve Ticket"
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── CREATE TICKET MODAL ── */}
      {isCreateOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Create Support Ticket</h3>
              <button type="button" className="it-modal-close it-close-btn" onClick={() => setIsCreateOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>Subject *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SSL Certificate Handshake failure on checkout portal"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    data-testid="ticket-title-input"
                  />
                </div>
                <div className="it-form-grid">
                  <div className="it-form-group">
                    <label>Category</label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    >
                      <option value="General Technical">General Technical</option>
                      <option value="Hosting / Server">Hosting / Server</option>
                      <option value="Database">Database</option>
                      <option value="Integration / API">Integration / API</option>
                      <option value="Payment Gateway">Payment Gateway</option>
                      <option value="Domain / SSL">Domain / SSL</option>
                    </select>
                  </div>
                  <div className="it-form-group">
                    <label>Priority</label>
                    <select
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>
                <div className="it-form-group">
                  <label>Detailed Issue Description</label>
                  <textarea
                    rows={4}
                    placeholder="Explain error symptoms, client impact, and steps already attempted..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Dispatching...' : 'Submit Support Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DETAIL & THREAD DRAWER ── */}
      {isDetailOpen && selectedTicket && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box it-modal-box-lg">
            <div className="it-modal-header">
              <div>
                <span className="it-pill it-pill-purple" style={{ marginBottom: '4px' }}>
                  {selectedTicket.ticketId}
                </span>
                <h3>{selectedTicket.title}</h3>
              </div>
              <button type="button" className="it-modal-close" onClick={() => setIsDetailOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="it-modal-body">
              <div className="it-detail-card">
                <div className="it-kv-grid">
                  <div className="it-kv-item">
                    <span className="it-kv-label">Category</span>
                    <span className="it-kv-val">{selectedTicket.category}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Status</span>
                    <span className={`it-pill ${getStatusPillClass(selectedTicket.status)}`}>
                      {selectedTicket.status}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Priority</span>
                    <span className={`it-pill ${getPriorityPillClass(selectedTicket.priority)}`}>
                      {selectedTicket.priority}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">SLA Target</span>
                    <span className="it-kv-val">
                      {selectedTicket.resolutionSla ? new Date(selectedTicket.resolutionSla).toLocaleString() : 'Standard SLA'}
                    </span>
                  </div>
                </div>
              </div>

              {selectedTicket.description && (
                <div className="it-detail-card">
                  <h4 style={{ margin: '0 0 6px 0', fontSize: '0.88rem', color: 'var(--it-slate-800)' }}>
                    Original Description
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--it-slate-600)' }}>
                    {selectedTicket.description}
                  </p>
                </div>
              )}

              {/* Conversation History */}
              <div className="it-detail-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <h4 style={{ margin: 0, fontSize: '0.88rem', color: 'var(--it-slate-800)' }}>
                    Conversation &amp; Worklog ({selectedTicket.messages?.length || 0})
                  </h4>
                  {selectedTicket.status !== 'Resolved' && selectedTicket.status !== 'Closed' && (
                    <button
                      type="button"
                      className="it-btn it-btn-sm it-btn-primary"
                      onClick={() => setIsMessageOpen(true)}
                    >
                      + Add Message
                    </button>
                  )}
                </div>

                {selectedTicket.messages?.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {selectedTicket.messages.map((msg, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '10px 14px',
                          borderRadius: '8px',
                          background: msg.isInternal ? '#fffbeb' : '#ffffff',
                          border: `1px solid ${msg.isInternal ? '#fef3c7' : 'var(--it-slate-200)'}`,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--it-slate-500)', marginBottom: '4px' }}>
                          <span style={{ fontWeight: 600 }}>{msg.senderName || 'Support Agent'} {msg.isInternal && '(Internal Note)'}</span>
                          <span>{msg.createdAt ? new Date(msg.createdAt).toLocaleString() : ''}</span>
                        </div>
                        <div style={{ fontSize: '0.83rem', color: 'var(--it-slate-800)' }}>{msg.message}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--it-slate-500)' }}>
                    No messages yet in this ticket thread.
                  </p>
                )}
              </div>
            </div>

            <div className="it-modal-footer" style={{ justifyContent: 'space-between' }}>
              <div>
                {selectedTicket.status !== 'Resolved' && selectedTicket.status !== 'Closed' && (
                  <button
                    type="button"
                    className="it-btn it-btn-sm it-btn-success-sm"
                    onClick={() => setIsResolveOpen(true)}
                  >
                    ✓ Resolve Ticket
                  </button>
                )}
              </div>
              <button type="button" className="it-btn it-btn-secondary it-btn-sm" onClick={() => setIsDetailOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ADD MESSAGE MODAL ── */}
      {isMessageOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Add Note or Response to Ticket</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsMessageOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleAddMessageSubmit}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>Message Content *</label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Enter technician diagnosis, update, or client reply..."
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    id="chkInternal"
                    checked={isInternal}
                    onChange={(e) => setIsInternal(e.target.checked)}
                  />
                  <label htmlFor="chkInternal" style={{ fontSize: '0.82rem', color: 'var(--it-slate-700)', cursor: 'pointer' }}>
                    Mark as internal technician note (hidden from customer)
                  </label>
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsMessageOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  Post Message
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── RESOLVE TICKET MODAL ── */}
      {isResolveOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Resolve Technical Support Ticket</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsResolveOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleResolveSubmit}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>Resolution Summary *</label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Document root cause and resolution applied (e.g. Cleared Redis cache, restarted nginx daemon)..."
                    value={resolutionSummary}
                    onChange={(e) => setResolutionSummary(e.target.value)}
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsResolveOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  Confirm Resolution
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
