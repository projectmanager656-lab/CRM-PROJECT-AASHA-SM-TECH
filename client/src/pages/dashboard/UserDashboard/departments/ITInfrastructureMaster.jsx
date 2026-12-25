import React, { useEffect, useState, useMemo } from 'react';
import apiClient from '../../../../services/apiClient';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

export default function ITInfrastructureMaster({ isEmbedded = false, onNavigateTab }) {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Filters
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isRenewOpen, setIsRenewOpen] = useState(false);

  // Renewal Form
  const [renewForm, setRenewForm] = useState({
    newExpiryDate: '',
    renewalCost: '',
    notes: '',
  });

  // Register Form
  const [form, setForm] = useState({
    name: '',
    assetType: 'Domain',
    provider: '',
    domainOrIp: '',
    expiryDate: '',
    renewalCost: '',
    autoRenewal: false,
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadAssets = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (typeFilter !== 'all') params.assetType = typeFilter;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const res = await apiClient.get('/it/assets', { params });
      setAssets(res.data?.data?.assets || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Infrastructure Assets from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssets();
  }, [typeFilter, statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadAssets();
  };

  const handleResetFilters = () => {
    setTypeFilter('all');
    setStatusFilter('all');
    setSearch('');
    setTimeout(loadAssets, 10);
  };

  // KPIs
  const kpis = useMemo(() => {
    const total = assets.length;
    const active = assets.filter((a) => a.status === 'Active').length;
    const expiringSoon = assets.filter((a) => a.status === 'Expiring Soon' || (a.daysUntilExpiry >= 0 && a.daysUntilExpiry <= 30)).length;
    const expired = assets.filter((a) => a.status === 'Expired' || a.daysUntilExpiry < 0).length;
    return { total, active, expiringSoon, expired };
  }, [assets]);

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      alert('Please enter an asset name');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post('/it/assets', form);
      setIsRegisterOpen(false);
      setForm({
        name: '',
        assetType: 'Domain',
        provider: '',
        domainOrIp: '',
        expiryDate: '',
        renewalCost: '',
        autoRenewal: false,
        notes: '',
      });
      showToast('Infrastructure asset registered in Atlas');
      loadAssets();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to register asset');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenewSubmit = async (e) => {
    e.preventDefault();
    if (!renewForm.newExpiryDate) {
      alert('Please select a new expiry date');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post(`/it/assets/${selectedAsset._id}/renew`, renewForm);
      setIsRenewOpen(false);
      setRenewForm({ newExpiryDate: '', renewalCost: '', notes: '' });
      showToast('Asset renewal recorded and status updated to Active');
      loadAssets();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record renewal');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusPillClass = (status) => {
    switch (status) {
      case 'Active': return 'it-pill-green';
      case 'Expiring Soon': return 'it-pill-amber';
      case 'Expired': return 'it-pill-red';
      default: return 'it-pill-blue';
    }
  };

  return (
    <div className="it-module-container" data-testid="it-infrastructure-master">
      {/* ── Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title it-title">Hosting, Domain &amp; SSL Infrastructure</h2>
          <p className="it-module-desc">
            Automated renewal tracking, provider contracts, SSL certificate expiration alerts, and DNS management.
          </p>
        </div>
        <div className="it-header-quick-actions">
          <button
            type="button"
            className="it-btn it-btn-primary"
            onClick={() => setIsRegisterOpen(true)}
            id="btn-register-asset"
            data-testid="register-asset-btn"
          >
            <span>+</span> Register New Asset
          </button>
          <button
            type="button"
            className="it-btn it-btn-secondary"
            onClick={loadAssets}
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
            <span className="it-kpi-label">Total Assets</span>
          </div>
          <div className="it-kpi-value">{loading ? '...' : kpis.total}</div>
        </div>

        <div className="it-kpi-card kpi-green">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Active &amp; Secure</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.active}
          </div>
        </div>

        <div className="it-kpi-card kpi-orange">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Expiring Soon (≤30d)</span>
          </div>
          <div className={`it-kpi-value ${kpis.expiringSoon > 0 ? 'status-warning' : ''}`}>
            {loading ? '...' : kpis.expiringSoon}
          </div>
        </div>

        <div className="it-kpi-card kpi-red">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Expired</span>
          </div>
          <div className={`it-kpi-value ${kpis.expired > 0 ? 'status-danger' : ''}`}>
            {loading ? '...' : kpis.expired}
          </div>
        </div>
      </div>

      {/* ── Filter Toolbar ── */}
      <div className="it-filter-toolbar">
        <div className="it-filter-group">
          <select
            className="it-select"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by Asset Type"
          >
            <option value="all">All Asset Types</option>
            <option value="Domain">Domain</option>
            <option value="Hosting / Server">Hosting / Server</option>
            <option value="SSL Certificate">SSL Certificate</option>
            <option value="Email Service">Email Service</option>
            <option value="CDN / DNS">CDN / DNS</option>
          </select>

          <select
            className="it-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            data-testid="asset-status-filter"
            aria-label="Filter by Status"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Expiring Soon">Expiring Soon</option>
            <option value="Expired">Expired</option>
          </select>

          {(typeFilter !== 'all' || statusFilter !== 'all' || search) && (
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
            placeholder="Search domain, server name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="asset-search-input"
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
          <button type="button" className="it-btn it-btn-sm it-btn-secondary" onClick={loadAssets}>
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
              Loading Infrastructure from MongoDB Atlas...
            </p>
          </div>
        ) : assets.length === 0 ? (
          <div className="it-state-box">
            <span className="it-state-icon">🌐</span>
            <h3 className="it-state-title">No Infrastructure Assets Found</h3>
            <p className="it-state-desc">
              Register servers, domains, and certificates to receive automated expiry warnings.
            </p>
            <button
              type="button"
              className="it-btn it-btn-primary"
              onClick={() => setIsRegisterOpen(true)}
            >
              + Register New Asset
            </button>
          </div>
        ) : (
          <table className="it-mgmt-table" data-testid="it-infrastructure-table">
            <thead>
              <tr>
                <th>Asset Name</th>
                <th>Type</th>
                <th>Provider</th>
                <th>Domain / IP</th>
                <th>Expiry Date</th>
                <th>Days Remaining</th>
                <th>Renewal Cost</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => (
                <tr key={asset._id} data-testid={`asset-row-${asset._id}`}>
                  <td>
                    <button
                      type="button"
                      className="it-id-link"
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => {
                        setSelectedAsset(asset);
                        setIsDetailOpen(true);
                      }}
                    >
                      {asset.name}
                    </button>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>{asset.assetType}</span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.82rem', color: 'var(--it-slate-700)' }}>{asset.provider || 'Direct'}</span>
                  </td>
                  <td>
                    <code style={{ fontSize: '0.78rem', background: 'var(--it-slate-100)', padding: '2px 6px', borderRadius: '4px' }}>
                      {asset.domainOrIp || '—'}
                    </code>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.8rem', color: 'var(--it-slate-800)' }}>
                      {asset.expiryDate ? new Date(asset.expiryDate).toLocaleDateString() : 'Perpetual'}
                    </span>
                  </td>
                  <td>
                    <span className={`it-pill ${asset.daysUntilExpiry <= 30 ? 'it-pill-amber' : 'it-pill-green'}`}>
                      {asset.daysUntilExpiry !== undefined ? `${asset.daysUntilExpiry} days` : 'Active'}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                      ₹{Number(asset.renewalCost || 0).toLocaleString('en-IN')}
                    </span>
                  </td>
                  <td>
                    <span className={`it-pill ${getStatusPillClass(asset.status)}`}>
                      {asset.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="it-btn it-btn-sm it-btn-secondary"
                        onClick={() => {
                          setSelectedAsset(asset);
                          setIsDetailOpen(true);
                        }}
                      >
                        Details
                      </button>

                      <button
                        type="button"
                        className="it-btn it-btn-sm it-btn-primary"
                        onClick={() => {
                          setSelectedAsset(asset);
                          setIsRenewOpen(true);
                        }}
                        title="Record Asset Renewal"
                      >
                        Renew
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── REGISTER ASSET MODAL ── */}
      {isRegisterOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Register Infrastructure Asset</h3>
              <button type="button" className="it-modal-close it-close-btn" onClick={() => setIsRegisterOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleRegister}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>Asset Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ashatechcrm.com Domain"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    data-testid="asset-name-input"
                  />
                </div>
                <div className="it-form-grid">
                  <div className="it-form-group">
                    <label>Asset Type</label>
                    <select
                      value={form.assetType}
                      onChange={(e) => setForm({ ...form, assetType: e.target.value })}
                    >
                      <option value="Domain">Domain</option>
                      <option value="Hosting / Server">Hosting / Server</option>
                      <option value="SSL Certificate">SSL Certificate</option>
                      <option value="Email Service">Email Service</option>
                      <option value="CDN / DNS">CDN / DNS</option>
                    </select>
                  </div>
                  <div className="it-form-group">
                    <label>Provider / Registrar</label>
                    <input
                      type="text"
                      placeholder="e.g. AWS, GoDaddy, Hostinger"
                      value={form.provider}
                      onChange={(e) => setForm({ ...form, provider: e.target.value })}
                    />
                  </div>
                </div>
                <div className="it-form-group">
                  <label>Domain or Server IP Address</label>
                  <input
                    type="text"
                    placeholder="e.g. 13.232.14.88 or api.ashatech.com"
                    value={form.domainOrIp}
                    onChange={(e) => setForm({ ...form, domainOrIp: e.target.value })}
                  />
                </div>
                <div className="it-form-grid">
                  <div className="it-form-group">
                    <label>Expiry Date</label>
                    <input
                      type="date"
                      value={form.expiryDate}
                      onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Renewal Cost (₹)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 1299"
                      value={form.renewalCost}
                      onChange={(e) => setForm({ ...form, renewalCost: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsRegisterOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Registering...' : 'Register Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── RENEW MODAL ── */}
      {isRenewOpen && selectedAsset && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Record Renewal for {selectedAsset.name}</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsRenewOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleRenewSubmit}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>New Expiry Date *</label>
                  <input
                    type="date"
                    required
                    value={renewForm.newExpiryDate}
                    onChange={(e) => setRenewForm({ ...renewForm, newExpiryDate: e.target.value })}
                  />
                </div>
                <div className="it-form-group">
                  <label>Renewal Amount Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 1599"
                    value={renewForm.renewalCost}
                    onChange={(e) => setRenewForm({ ...renewForm, renewalCost: e.target.value })}
                  />
                </div>
                <div className="it-form-group">
                  <label>Renewal Notes / Invoice Ref</label>
                  <textarea
                    rows={3}
                    placeholder="Invoice #, transaction ID, payment method..."
                    value={renewForm.notes}
                    onChange={(e) => setRenewForm({ ...renewForm, notes: e.target.value })}
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsRenewOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  Confirm Renewal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DETAIL DRAWER ── */}
      {isDetailOpen && selectedAsset && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <div>
                <span className="it-pill it-pill-green" style={{ marginBottom: '4px' }}>
                  {selectedAsset.assetType}
                </span>
                <h3>{selectedAsset.name}</h3>
              </div>
              <button type="button" className="it-modal-close" onClick={() => setIsDetailOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="it-modal-body">
              <div className="it-detail-card">
                <div className="it-kv-grid">
                  <div className="it-kv-item">
                    <span className="it-kv-label">Provider</span>
                    <span className="it-kv-val">{selectedAsset.provider || 'Direct'}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Status</span>
                    <span className={`it-pill ${getStatusPillClass(selectedAsset.status)}`}>
                      {selectedAsset.status}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Expiry Date</span>
                    <span className="it-kv-val">
                      {selectedAsset.expiryDate ? new Date(selectedAsset.expiryDate).toLocaleDateString() : 'Perpetual'}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Renewal Cost</span>
                    <span className="it-kv-val">₹{Number(selectedAsset.renewalCost || 0).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              {selectedAsset.domainOrIp && (
                <div className="it-detail-card">
                  <span className="it-kv-label">Target Address</span>
                  <div style={{ marginTop: '4px' }}>
                    <code>{selectedAsset.domainOrIp}</code>
                  </div>
                </div>
              )}
            </div>
            <div className="it-modal-footer">
              <button
                type="button"
                className="it-btn it-btn-primary it-btn-sm"
                onClick={() => {
                  setIsRenewOpen(true);
                }}
              >
                Record Renewal
              </button>
              <button
                type="button"
                className="it-btn it-btn-secondary it-btn-sm"
                onClick={() => setIsDetailOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
