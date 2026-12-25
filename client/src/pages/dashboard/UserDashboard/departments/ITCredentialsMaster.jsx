import React, { useEffect, useState, useMemo } from 'react';
import apiClient from '../../../../services/apiClient';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

export default function ITCredentialsMaster({ isEmbedded = false, onNavigateTab }) {
  const [credentials, setCredentials] = useState([]);
  const [audits, setAudits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Filters
  const [typeFilter, setTypeFilter] = useState('all');
  const [envFilter, setEnvFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('vault'); // 'vault' or 'audit'

  // Modals
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [selectedCred, setSelectedCred] = useState(null);
  const [revealedSecret, setRevealedSecret] = useState(null);
  const [isRevealOpen, setIsRevealOpen] = useState(false);
  const [revealReason, setRevealReason] = useState('Production deployment verification');
  const [isRotateOpen, setIsRotateOpen] = useState(false);
  const [newSecretVal, setNewSecretVal] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Register Form
  const [form, setForm] = useState({
    title: '',
    credentialType: 'Website Admin',
    environment: 'Production',
    usernameOrKey: '',
    secretValue: '',
    serviceUrl: '',
    notes: '',
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadCredentials = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (typeFilter !== 'all') params.credentialType = typeFilter;
      if (envFilter !== 'all') params.environment = envFilter;
      if (search.trim()) params.search = search.trim();

      const res = await apiClient.get('/it/credentials', { params });
      setCredentials(res.data?.data?.credentials || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Credentials Vault from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/it/credentials/audit-logs');
      setAudits(res.data?.data?.audits || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Audit Trail');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'vault') {
      loadCredentials();
    } else {
      loadAuditLogs();
    }
  }, [activeTab, typeFilter, envFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (activeTab === 'vault') loadCredentials();
  };

  const handleResetFilters = () => {
    setTypeFilter('all');
    setEnvFilter('all');
    setSearch('');
    setTimeout(loadCredentials, 10);
  };

  // KPIs
  const kpis = useMemo(() => {
    const total = credentials.length;
    const prod = credentials.filter((c) => c.environment === 'Production').length;
    const dbKeys = credentials.filter((c) => c.credentialType === 'Database' || c.credentialType === 'API Key').length;
    const auditCount = audits.length;
    return { total, prod, dbKeys, auditCount };
  }, [credentials, audits]);

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.secretValue.trim()) {
      alert('Please fill all required secret fields');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post('/it/credentials', form);
      setIsRegisterOpen(false);
      setForm({
        title: '',
        credentialType: 'Website Admin',
        environment: 'Production',
        usernameOrKey: '',
        secretValue: '',
        serviceUrl: '',
        notes: '',
      });
      showToast('Secret encrypted with AES-256-GCM and stored in Vault');
      loadCredentials();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to store secret');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReveal = async (cred) => {
    setSelectedCred(cred);
    setSubmitting(true);
    try {
      const res = await apiClient.post(`/it/credentials/${cred._id}/reveal`, {
        reason: revealReason,
      });
      setRevealedSecret(res.data?.data?.secretValue || 'Secret unavailable');
      setIsRevealOpen(true);
      showToast('Decrypted secret retrieved. Access logged to audit trail.');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to decrypt secret');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRotateSubmit = async (e) => {
    e.preventDefault();
    if (!newSecretVal.trim()) {
      alert('Please enter a new secret string');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post(`/it/credentials/${selectedCred._id}/rotate`, {
        newSecret: newSecretVal,
      });
      setIsRotateOpen(false);
      setNewSecretVal('');
      showToast('Secret rotated, version incremented, and audit event recorded');
      loadCredentials();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to rotate secret');
    } finally {
      setSubmitting(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    showToast('Secret copied to clipboard');
  };

  const getEnvPillClass = (env) => {
    switch (env) {
      case 'Production': return 'it-pill-red';
      case 'Staging': return 'it-pill-amber';
      default: return 'it-pill-blue';
    }
  };

  return (
    <div className="it-module-container" data-testid="it-credentials-master">
      {/* ── Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title it-title">Secure Technical Credentials Vault &amp; Audit Trail</h2>
          <p className="it-module-desc">
            AES-256-GCM zero-exposure secret storage, least-privilege decryption, versioned rotation, and immutable audit logs.
          </p>
        </div>
        <div className="it-header-quick-actions">
          <button
            type="button"
            className="it-btn it-btn-primary"
            onClick={() => setIsRegisterOpen(true)}
            id="btn-register-credential"
            data-testid="store-secret-btn"
          >
            <span>+</span> Store New Secret
          </button>
          <button
            type="button"
            className="it-btn it-btn-secondary"
            onClick={activeTab === 'vault' ? loadCredentials : loadAuditLogs}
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
            <span className="it-kpi-label">Vault Keys Stored</span>
          </div>
          <div className="it-kpi-value">{loading && activeTab === 'vault' ? '...' : kpis.total}</div>
        </div>

        <div className="it-kpi-card kpi-red">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Production Secrets</span>
          </div>
          <div className="it-kpi-value">
            {loading && activeTab === 'vault' ? '...' : kpis.prod}
          </div>
        </div>

        <div className="it-kpi-card kpi-green">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Database &amp; API Keys</span>
          </div>
          <div className="it-kpi-value">
            {loading && activeTab === 'vault' ? '...' : kpis.dbKeys}
          </div>
        </div>

        <div className="it-kpi-card kpi-purple">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Security Audit Logs</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : (audits.length || 'Active')}
          </div>
        </div>
      </div>

      {/* ── Vault vs Audit Log Sub-Tabs ── */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--it-slate-200)', paddingBottom: '8px' }}>
        <button
          type="button"
          className={`it-btn it-btn-sm ${activeTab === 'vault' ? 'it-btn-primary' : 'it-btn-secondary'}`}
          onClick={() => setActiveTab('vault')}
        >
          🔒 Encrypted Vault Keys
        </button>
        <button
          type="button"
          className={`it-btn it-btn-sm ${activeTab === 'audit' ? 'it-btn-primary' : 'it-btn-secondary'}`}
          onClick={() => setActiveTab('audit')}
          data-testid="audit-trail-tab"
        >
          📜 Immutable Audit Log ({audits.length || 0})
        </button>
      </div>

      {activeTab === 'vault' && (
        <>
          {/* ── Filter Toolbar ── */}
          <div className="it-filter-toolbar">
            <div className="it-filter-group">
              <select
                className="it-select"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter by Credential Type"
              >
                <option value="all">All Secret Types</option>
                <option value="Database">Database Credentials</option>
                <option value="API Key">API Key / Token</option>
                <option value="AWS / Cloud">AWS / Cloud</option>
                <option value="Payment Gateway">Payment Gateway</option>
                <option value="SSH / Server">SSH / Server</option>
                <option value="Website Admin">Website Admin</option>
              </select>

              <select
                className="it-select"
                value={envFilter}
                onChange={(e) => setEnvFilter(e.target.value)}
                aria-label="Filter by Environment"
              >
                <option value="all">All Environments</option>
                <option value="Production">Production</option>
                <option value="Staging">Staging</option>
                <option value="Development">Development</option>
              </select>

              {(typeFilter !== 'all' || envFilter !== 'all' || search) && (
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
                placeholder="Search key title or service..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="cred-search-input"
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
              <button type="button" className="it-btn it-btn-sm it-btn-secondary" onClick={loadCredentials}>
                Retry
              </button>
            </div>
          )}

          {/* ── Vault Table View ── */}
          <div className="it-table-container">
            {loading ? (
              <div className="it-state-box">
                <div className="it-skeleton-row" style={{ width: '80%' }} />
                <div className="it-skeleton-row" style={{ width: '60%' }} />
                <div className="it-skeleton-row" style={{ width: '70%' }} />
                <p className="it-state-desc" style={{ marginTop: '8px' }}>
                  Loading Vault from MongoDB Atlas...
                </p>
              </div>
            ) : credentials.length === 0 ? (
              <div className="it-state-box">
                <span className="it-state-icon">🔒</span>
                <h3 className="it-state-title">No Secrets in Vault</h3>
                <p className="it-state-desc">
                  Store database passwords, payment gateway secrets, and production keys safely with AES-256-GCM encryption.
                </p>
                <button
                  type="button"
                  className="it-btn it-btn-primary"
                  onClick={() => setIsRegisterOpen(true)}
                >
                  + Store First Secret
                </button>
              </div>
            ) : (
              <table className="it-mgmt-table" data-testid="it-credentials-table">
                <thead>
                  <tr>
                    <th>Title &amp; Service</th>
                    <th>Type</th>
                    <th>Environment</th>
                    <th>Username / Key ID</th>
                    <th>Encrypted Secret</th>
                    <th>Version</th>
                    <th>Last Rotated</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {credentials.map((c) => (
                    <tr key={c._id} data-testid={`cred-row-${c._id}`}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--it-slate-900)' }}>{c.title}</div>
                        {c.serviceUrl && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--it-slate-500)' }}>
                            {c.serviceUrl}
                          </div>
                        )}
                      </td>
                      <td>
                        <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>{c.credentialType}</span>
                      </td>
                      <td>
                        <span className={`it-pill ${getEnvPillClass(c.environment)}`}>
                          {c.environment}
                        </span>
                      </td>
                      <td>
                        <code style={{ fontSize: '0.78rem', background: 'var(--it-slate-100)', padding: '2px 6px', borderRadius: '4px' }}>
                          {c.usernameOrKey || '—'}
                        </code>
                      </td>
                      <td>
                        <span style={{ letterSpacing: '0.15em', fontWeight: 700, color: 'var(--it-slate-400)' }}>
                          ••••••••••••
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                          v{c.version || 1}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>
                          {c.lastRotated ? new Date(c.lastRotated).toLocaleDateString() : 'Initial'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="it-btn it-btn-sm it-btn-primary"
                            onClick={() => handleReveal(c)}
                            disabled={submitting}
                            data-testid={`reveal-btn-${c._id}`}
                          >
                            Reveal
                          </button>
                          <button
                            type="button"
                            className="it-btn it-btn-sm it-btn-secondary"
                            onClick={() => {
                              setSelectedCred(c);
                              setIsRotateOpen(true);
                            }}
                            title="Rotate Secret"
                          >
                            Rotate
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* ── AUDIT LOG TAB ── */}
      {activeTab === 'audit' && (
        <div className="it-table-container">
          <div style={{ padding: '16px 16px 8px' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--it-slate-800)', fontWeight: 600 }}>Vault Access &amp; Modification Audit Trail</h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--it-slate-600)' }}>Tamper-evident security ledger recorded in MongoDB Atlas</p>
          </div>
          {loading ? (
            <div className="it-state-box">
              <div className="it-skeleton-row" style={{ width: '80%' }} />
              <p className="it-state-desc" style={{ marginTop: '8px' }}>
                Querying audit events from MongoDB Atlas...
              </p>
            </div>
          ) : audits.length === 0 ? (
            <div className="it-state-box">
              <span className="it-state-icon">📜</span>
              <h3 className="it-state-title">No Audit Events Logged</h3>
              <p className="it-state-desc">
                Every secret creation, decryption reveal, and rotation is recorded here with user, timestamp, and IP address.
              </p>
            </div>
          ) : (
            <table className="it-mgmt-table" data-testid="it-audit-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Performed By</th>
                  <th>Credential Title</th>
                  <th>Client IP Address</th>
                  <th>Reason / Notes</th>
                </tr>
              </thead>
              <tbody>
                {audits.map((a, idx) => (
                  <tr key={idx}>
                    <td>
                      <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>
                        {new Date(a.timestamp).toLocaleString()}
                      </span>
                    </td>
                    <td>
                      <span className={`it-pill ${a.action === 'REVEALED' ? 'it-pill-amber' : a.action === 'ROTATED' ? 'it-pill-purple' : 'it-pill-green'}`}>
                        {a.action}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>
                        {a.performedBy?.name || a.performedBy?.email || 'Authorized User'}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.82rem', color: 'var(--it-slate-800)' }}>
                        {a.credentialId?.title || 'Vault Secret'}
                      </span>
                    </td>
                    <td>
                      <code style={{ fontSize: '0.75rem' }}>{a.ipAddress || '127.0.0.1'}</code>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>
                        {a.reason || 'Standard operation'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── STORE NEW SECRET MODAL ── */}
      {isRegisterOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box it-modal-box-lg">
            <div className="it-modal-header">
              <h3>Store Encrypted Credential in Vault</h3>
              <button type="button" className="it-modal-close it-close-btn" onClick={() => setIsRegisterOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleRegister}>
              <div className="it-modal-body">
                <div className="it-form-grid">
                  <div className="it-form-group it-form-full">
                    <label>Secret Title / Alias *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Production Stripe Secret Webhook Key"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      data-testid="secret-title-input"
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Credential Type</label>
                    <select
                      value={form.credentialType}
                      onChange={(e) => setForm({ ...form, credentialType: e.target.value })}
                    >
                      <option value="Website Admin">Website Admin</option>
                      <option value="Database">Database</option>
                      <option value="API Key">API Key / Token</option>
                      <option value="AWS / Cloud">AWS / Cloud</option>
                      <option value="Payment Gateway">Payment Gateway</option>
                      <option value="SSH / Server">SSH / Server</option>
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
                      <option value="Development">Development</option>
                    </select>
                  </div>
                  <div className="it-form-group">
                    <label>Username / Access Key ID</label>
                    <input
                      type="text"
                      placeholder="e.g. admin_db_prod"
                      value={form.usernameOrKey}
                      onChange={(e) => setForm({ ...form, usernameOrKey: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Service Host / URL</label>
                    <input
                      type="text"
                      placeholder="e.g. https://api.stripe.com"
                      value={form.serviceUrl}
                      onChange={(e) => setForm({ ...form, serviceUrl: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group it-form-full">
                    <label>Secret Plaintext Value *</label>
                    <input
                      type="password"
                      required
                      placeholder="Enter sensitive secret, API token, or private key..."
                      value={form.secretValue}
                      onChange={(e) => setForm({ ...form, secretValue: e.target.value })}
                      data-testid="secret-value-input"
                    />
                    <span style={{ fontSize: '0.72rem', color: 'var(--it-slate-500)', marginTop: '4px' }}>
                      🔒 Encrypted with AES-256-GCM prior to storage in Atlas. Never logged or exposed in responses.
                    </span>
                  </div>
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsRegisterOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Encrypting & Storing...' : 'Store Secret'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── REVEAL MODAL ── */}
      {isRevealOpen && selectedCred && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Decrypted Secret: {selectedCred.title}</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsRevealOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="it-modal-body">
              <div className="it-alert-banner it-alert-success">
                <span>Decrypted via server-side AES-256-GCM. Event logged to audit ledger.</span>
              </div>
              <div className="it-form-group">
                <label>Secret Value (Plaintext)</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    readOnly
                    value={revealedSecret || ''}
                    style={{ flex: 1, fontFamily: 'monospace', fontWeight: 700, color: 'var(--it-brand)' }}
                    data-testid="revealed-secret-display"
                  />
                  <button
                    type="button"
                    className="it-btn it-btn-secondary"
                    onClick={() => copyToClipboard(revealedSecret)}
                  >
                    Copy
                  </button>
                </div>
              </div>
            </div>
            <div className="it-modal-footer">
              <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsRevealOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ROTATE MODAL ── */}
      {isRotateOpen && selectedCred && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Rotate Secret: {selectedCred.title} (v{selectedCred.version || 1})</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsRotateOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleRotateSubmit}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>New Secret String *</label>
                  <input
                    type="password"
                    required
                    placeholder="Enter newly generated secret or API token..."
                    value={newSecretVal}
                    onChange={(e) => setNewSecretVal(e.target.value)}
                  />
                  <span style={{ fontSize: '0.72rem', color: 'var(--it-slate-500)', marginTop: '4px' }}>
                    Will be re-encrypted and increment secret version to v{(selectedCred.version || 1) + 1}.
                  </span>
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsRotateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Rotating...' : 'Rotate & Encrypt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
