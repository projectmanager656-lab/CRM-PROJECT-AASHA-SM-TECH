import React, { useEffect, useState, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import apiClient from '../../../../services/apiClient';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

export default function ITBugTrackingMaster({ isEmbedded = false, onNavigateTab }) {
  const location = useLocation();
  const [bugs, setBugs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals
  const [isReportOpen, setIsReportOpen] = useState(() => {
    return new URLSearchParams(window.location.search).get('action') === 'new';
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'new') {
      setIsReportOpen(true);
    }
  }, [location.search]);
  const [selectedBug, setSelectedBug] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isQaResultOpen, setIsQaResultOpen] = useState(false);
  const [qaPassed, setQaPassed] = useState(true);
  const [qaNotes, setQaNotes] = useState('');

  // Report Form
  const [form, setForm] = useState({
    title: '',
    severity: 'Medium',
    priority: 'Medium',
    reproductionSteps: '',
    environment: 'Production',
    affectedVersion: '1.0.0',
    rootCause: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadBugs = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (severityFilter !== 'all') params.severity = severityFilter;
      if (search.trim()) params.search = search.trim();

      const res = await apiClient.get('/it/bugs', { params });
      setBugs(res.data?.data?.bugs || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Bugs from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBugs();
  }, [statusFilter, severityFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadBugs();
  };

  const handleResetFilters = () => {
    setStatusFilter('all');
    setSeverityFilter('all');
    setSearch('');
    setTimeout(loadBugs, 10);
  };

  // KPIs
  const kpis = useMemo(() => {
    const total = bugs.length;
    const critical = bugs.filter((b) => b.severity === 'Critical' || b.severity === 'Blocker').length;
    const awaitingQA = bugs.filter((b) => b.status === 'Ready for QA').length;
    const inProgress = bugs.filter((b) => b.status === 'In Progress' || b.status === 'Assigned').length;
    const resolved = bugs.filter((b) => b.status === 'Resolved' || b.status === 'Closed' || b.status === 'QA Passed').length;
    return { total, critical, awaitingQA, inProgress, resolved };
  }, [bugs]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      alert('Please enter a bug summary');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post('/it/bugs', form);
      setIsReportOpen(false);
      setForm({
        title: '',
        severity: 'Medium',
        priority: 'Medium',
        reproductionSteps: '',
        environment: 'Production',
        affectedVersion: '1.0.0',
        rootCause: '',
      });
      showToast('Bug report filed and persisted to MongoDB Atlas');
      loadBugs();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to report bug');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitForQA = async (bugId) => {
    setSubmitting(true);
    try {
      await apiClient.patch(`/it/bugs/${bugId}/status`, { status: 'Ready for QA' });
      showToast('Bug submitted for QA verification');
      loadBugs();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update bug status');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQaReviewSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post(`/it/bugs/${selectedBug._id}/qa-verify`, {
        passed: qaPassed,
        notes: qaNotes || (qaPassed ? 'QA verification passed without regressions.' : 'Defect still reproducible in test build.'),
      });
      setIsQaResultOpen(false);
      setQaNotes('');
      showToast(qaPassed ? 'Bug verified and QA Passed!' : 'Defect failed QA; reassigned to developer.');
      loadBugs();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit QA result');
    } finally {
      setSubmitting(false);
    }
  };

  const getSeverityPillClass = (sev) => {
    switch (sev) {
      case 'Critical':
      case 'Blocker': return 'it-pill-red';
      case 'High': return 'it-pill-amber';
      case 'Low': return 'it-pill-gray';
      default: return 'it-pill-blue';
    }
  };

  const getStatusPillClass = (status) => {
    switch (status) {
      case 'Resolved':
      case 'Closed':
      case 'QA Passed': return 'it-pill-green';
      case 'Ready for QA': return 'it-pill-purple';
      case 'QA Failed': return 'it-pill-red';
      case 'In Progress': return 'it-pill-blue';
      default: return 'it-pill-gray';
    }
  };

  return (
    <div className="it-module-container" data-testid="it-bugs-master">
      {/* ── Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title it-title">Bug Tracking &amp; Quality Assurance (QA)</h2>
          <p className="it-module-desc">
            Report software defects, capture reproduction environments, track developer fixes, and enforce strict QA test sign-offs.
          </p>
        </div>
        <div className="it-header-quick-actions">
          <button
            type="button"
            className="it-btn it-btn-primary"
            onClick={() => setIsReportOpen(true)}
            id="btn-report-bug"
            data-testid="report-bug-btn"
          >
            <span>+</span> Report New Bug
          </button>
          <button
            type="button"
            className="it-btn it-btn-secondary"
            onClick={loadBugs}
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
            <span className="it-kpi-label">Total Defects</span>
          </div>
          <div className="it-kpi-value">{loading ? '...' : kpis.total}</div>
        </div>

        <div className="it-kpi-card kpi-red">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Critical / Blocker</span>
          </div>
          <div className={`it-kpi-value ${kpis.critical > 0 ? 'status-danger' : ''}`}>
            {loading ? '...' : kpis.critical}
          </div>
        </div>

        <div className="it-kpi-card kpi-purple">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Ready for QA</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.awaitingQA}
          </div>
        </div>

        <div className="it-kpi-card kpi-amber">
          <div className="it-kpi-header">
            <span className="it-kpi-label">In Progress</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.inProgress}
          </div>
        </div>

        <div className="it-kpi-card kpi-green">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Resolved &amp; Closed</span>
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
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            aria-label="Filter by Severity"
          >
            <option value="all">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            className="it-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            data-testid="bug-status-filter"
            aria-label="Filter by Status"
          >
            <option value="all">All Statuses</option>
            <option value="Reported">Reported</option>
            <option value="In Progress">In Progress</option>
            <option value="Ready for QA">Ready for QA</option>
            <option value="QA Passed">QA Passed</option>
            <option value="QA Failed">QA Failed</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>

          {(severityFilter !== 'all' || statusFilter !== 'all' || search) && (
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
            placeholder="Search bug ID or summary..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="bug-search-input"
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
          <button type="button" className="it-btn it-btn-sm it-btn-secondary" onClick={loadBugs}>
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
              Loading Bugs from MongoDB Atlas...
            </p>
          </div>
        ) : bugs.length === 0 ? (
          <div className="it-state-box">
            <span className="it-state-icon">🐞</span>
            <h3 className="it-state-title">No Bugs Reported</h3>
            <p className="it-state-desc">
              All systems operational or no defects match current filters.
            </p>
            <button
              type="button"
              className="it-btn it-btn-primary"
              onClick={() => setIsReportOpen(true)}
            >
              + Report Bug
            </button>
          </div>
        ) : (
          <table className="it-mgmt-table" data-testid="it-bugs-table">
            <thead>
              <tr>
                <th>Bug ID</th>
                <th>Summary &amp; Environment</th>
                <th>Severity</th>
                <th>Assignee</th>
                <th>Status</th>
                <th>Reported Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {bugs.map((bug) => (
                <tr key={bug._id} data-testid={`bug-row-${bug.bugId}`}>
                  <td>
                    <button
                      type="button"
                      className="it-id-link"
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                      onClick={() => {
                        setSelectedBug(bug);
                        setIsDetailOpen(true);
                      }}
                    >
                      {bug.bugId}
                    </button>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--it-slate-900)' }}>{bug.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--it-slate-500)' }}>
                      Env: {bug.environment || 'Production'} • v{bug.affectedVersion || '1.0.0'}
                    </div>
                  </td>
                  <td>
                    <span className={`it-pill ${getSeverityPillClass(bug.severity)}`}>
                      {bug.severity}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.82rem', color: 'var(--it-slate-700)' }}>
                      {bug.assignedTo?.name || 'Unassigned'}
                    </span>
                  </td>
                  <td>
                    <span className={`it-pill ${getStatusPillClass(bug.status)}`}>
                      {bug.status}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>
                      {bug.createdAt ? new Date(bug.createdAt).toLocaleDateString() : 'Recent'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="it-btn it-btn-sm it-btn-secondary"
                        onClick={() => {
                          setSelectedBug(bug);
                          setIsDetailOpen(true);
                        }}
                      >
                        Details
                      </button>

                      {bug.status === 'Ready for QA' && (
                        <button
                          type="button"
                          className="it-btn it-btn-sm it-btn-primary"
                          onClick={() => {
                            setSelectedBug(bug);
                            setIsQaResultOpen(true);
                          }}
                          data-testid="verify-qa-btn"
                        >
                          QA Review
                        </button>
                      )}

                      {bug.status === 'In Progress' && (
                        <button
                          type="button"
                          className="it-btn it-btn-sm it-btn-secondary"
                          onClick={() => handleSubmitForQA(bug._id)}
                          disabled={submitting}
                          title="Submit to QA"
                        >
                          To QA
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

      {/* ── REPORT BUG MODAL ── */}
      {isReportOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box it-modal-box-lg">
            <div className="it-modal-header">
              <h3>Report New Defect / Bug</h3>
              <button type="button" className="it-modal-close it-close-btn" onClick={() => setIsReportOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="it-modal-body">
                <div className="it-form-grid">
                  <div className="it-form-group it-form-full">
                    <label>Defect Summary *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. CSRF Token mismatch when rotating credentials in Secure Vault"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      data-testid="bug-title-input"
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Severity</label>
                    <select
                      value={form.severity}
                      onChange={(e) => setForm({ ...form, severity: e.target.value })}
                    >
                      <option value="Low">Low (Cosmetic/Typo)</option>
                      <option value="Medium">Medium (Non-blocking bug)</option>
                      <option value="High">High (Core feature degradation)</option>
                      <option value="Critical">Critical (Service down/Data loss)</option>
                    </select>
                  </div>
                  <div className="it-form-group">
                    <label>Environment</label>
                    <select
                      value={form.environment}
                      onChange={(e) => setForm({ ...form, environment: e.target.value })}
                    >
                      <option value="Production">Production</option>
                      <option value="Staging">Staging</option>
                      <option value="QA / Testing">QA / Testing</option>
                      <option value="Local Development">Local Development</option>
                    </select>
                  </div>
                  <div className="it-form-group">
                    <label>Affected Version</label>
                    <input
                      type="text"
                      value={form.affectedVersion}
                      onChange={(e) => setForm({ ...form, affectedVersion: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group it-form-full">
                    <label>Steps to Reproduce</label>
                    <textarea
                      rows={4}
                      placeholder="1. Navigate to...\n2. Enter payload...\n3. Observe error trace..."
                      value={form.reproductionSteps}
                      onChange={(e) => setForm({ ...form, reproductionSteps: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsReportOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Filing to Atlas...' : 'Submit Defect Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── QA REVIEW MODAL ── */}
      {isQaResultOpen && selectedBug && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>QA Verification for {selectedBug.bugId}</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsQaResultOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleQaReviewSubmit}>
              <div className="it-modal-body">
                <div style={{ fontSize: '0.84rem', color: 'var(--it-slate-700)', marginBottom: '10px' }}>
                  <strong>Defect:</strong> {selectedBug.title}
                </div>
                <div className="it-form-group">
                  <label>QA Test Result *</label>
                  <div style={{ display: 'flex', gap: '16px', marginTop: '4px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--it-success)', cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="qaOutcome"
                        checked={qaPassed}
                        onChange={() => setQaPassed(true)}
                        data-testid="qa-pass-radio"
                      />
                      <span>✓ Passed (Fix Verified)</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--it-danger)', cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="qaOutcome"
                        checked={!qaPassed}
                        onChange={() => setQaPassed(false)}
                        data-testid="qa-fail-radio"
                      />
                      <span>✕ Failed (Regression Detected)</span>
                    </label>
                  </div>
                </div>
                <div className="it-form-group">
                  <label>Verification Notes / Test Log</label>
                  <textarea
                    rows={4}
                    placeholder="Document test scenarios executed, device/browser details, and acceptance confirmation..."
                    value={qaNotes}
                    onChange={(e) => setQaNotes(e.target.value)}
                    data-testid="qa-notes-input"
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsQaResultOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting} data-testid="submit-qa-btn">
                  {submitting ? 'Recording in Atlas...' : 'Record QA Sign-Off'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DETAIL DRAWER ── */}
      {isDetailOpen && selectedBug && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box it-modal-box-lg">
            <div className="it-modal-header">
              <div>
                <span className="it-pill it-pill-red" style={{ marginBottom: '4px' }}>
                  {selectedBug.bugId}
                </span>
                <h3>{selectedBug.title}</h3>
              </div>
              <button type="button" className="it-modal-close" onClick={() => setIsDetailOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="it-modal-body">
              <div className="it-detail-card">
                <div className="it-kv-grid">
                  <div className="it-kv-item">
                    <span className="it-kv-label">Severity</span>
                    <span className={`it-pill ${getSeverityPillClass(selectedBug.severity)}`}>
                      {selectedBug.severity}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Status</span>
                    <span className={`it-pill ${getStatusPillClass(selectedBug.status)}`}>
                      {selectedBug.status}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Environment</span>
                    <span className="it-kv-val">{selectedBug.environment}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Affected Version</span>
                    <span className="it-kv-val">v{selectedBug.affectedVersion || '1.0.0'}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Assigned Developer</span>
                    <span className="it-kv-val">{selectedBug.assignedTo?.name || 'Unassigned'}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Reported Date</span>
                    <span className="it-kv-val">
                      {selectedBug.createdAt ? new Date(selectedBug.createdAt).toLocaleString() : 'Recent'}
                    </span>
                  </div>
                </div>
              </div>

              {selectedBug.reproductionSteps && (
                <div className="it-detail-card">
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '0.88rem', color: 'var(--it-slate-800)' }}>
                    Reproduction Procedure
                  </h4>
                  <pre style={{ margin: 0, fontSize: '0.82rem', color: 'var(--it-slate-700)', fontFamily: 'inherit', whiteSpace: 'pre-wrap' }}>
                    {selectedBug.reproductionSteps}
                  </pre>
                </div>
              )}
            </div>
            <div className="it-modal-footer" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                {selectedBug.status === 'Ready for QA' && (
                  <button
                    type="button"
                    className="it-btn it-btn-sm it-btn-primary"
                    onClick={() => {
                      setIsQaResultOpen(true);
                    }}
                  >
                    QA Review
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
    </div>
  );
}
