import React, { useEffect, useState, useMemo } from 'react';
import apiClient from '../../../../services/apiClient';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

export default function ITGmbMaster({ isEmbedded = false, onNavigateTab }) {
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals
  const [isAddLocationOpen, setIsAddLocationOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isAddPostOpen, setIsAddPostOpen] = useState(false);

  // Post form
  const [postForm, setPostForm] = useState({
    postType: 'Update',
    summary: '',
    actionType: 'LEARN_MORE',
    actionUrl: '',
  });

  // Location form
  const [locForm, setLocForm] = useState({
    businessName: '',
    locationName: '',
    storeCode: '',
    primaryCategory: 'IT Service Provider',
    phone: '',
    websiteUrl: '',
    verificationStatus: 'Unverified',
    street: '',
    city: '',
    state: '',
    postalCode: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadLocations = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter !== 'all') params.verificationStatus = statusFilter;
      if (search.trim()) params.search = search.trim();

      const res = await apiClient.get('/it/gmb', { params });
      setLocations(res.data?.data?.locations || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load GMB Locations from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLocations();
  }, [statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadLocations();
  };

  const handleResetFilters = () => {
    setStatusFilter('all');
    setSearch('');
    setTimeout(loadLocations, 10);
  };

  // KPIs
  const kpis = useMemo(() => {
    const total = locations.length;
    const verified = locations.filter((l) => l.verificationStatus === 'Verified').length;
    const pending = locations.filter((l) => l.verificationStatus === 'Pending Verification' || l.verificationStatus === 'Unverified').length;
    const totalPosts = locations.reduce((sum, l) => sum + (l.posts?.length || 0), 0);
    return { total, verified, pending, totalPosts };
  }, [locations]);

  const handleAddLocationSubmit = async (e) => {
    e.preventDefault();
    if (!locForm.businessName.trim()) {
      alert('Please enter a business profile name');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post('/it/gmb', {
        ...locForm,
        address: {
          street: locForm.street,
          city: locForm.city,
          state: locForm.state,
          postalCode: locForm.postalCode,
        },
      });
      setIsAddLocationOpen(false);
      setLocForm({
        businessName: '',
        locationName: '',
        storeCode: '',
        primaryCategory: 'IT Service Provider',
        phone: '',
        websiteUrl: '',
        verificationStatus: 'Unverified',
        street: '',
        city: '',
        state: '',
        postalCode: '',
      });
      showToast('GMB Location profile registered in MongoDB Atlas');
      loadLocations();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to register location');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddPostSubmit = async (e) => {
    e.preventDefault();
    if (!postForm.summary.trim()) {
      alert('Please enter post content');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post(`/it/gmb/${selectedLocation._id}/posts`, postForm);
      setIsAddPostOpen(false);
      setPostForm({ postType: 'Update', summary: '', actionType: 'LEARN_MORE', actionUrl: '' });
      showToast('Post drafted and logged to Google Business profile');
      loadLocations();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to publish post');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusPillClass = (status) => {
    switch (status) {
      case 'Verified': return 'it-pill-green';
      case 'Pending Verification': return 'it-pill-amber';
      case 'Suspended': return 'it-pill-red';
      default: return 'it-pill-gray';
    }
  };

  return (
    <div className="it-module-container" data-testid="it-gmb-master">
      {/* ── Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title it-title">Google Business Profile (GMB) Management</h2>
          <p className="it-module-desc">
            Maintain local search presence, store code locations, verification statuses, and promotional updates.
          </p>
        </div>
        <div className="it-header-quick-actions">
          <button
            type="button"
            className="it-btn it-btn-primary"
            onClick={() => setIsAddLocationOpen(true)}
            id="btn-add-location"
            data-testid="add-location-btn"
          >
            <span>+</span> Add GMB Location
          </button>
          <button
            type="button"
            className="it-btn it-btn-secondary"
            onClick={loadLocations}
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
            <span className="it-kpi-label">Total Locations</span>
          </div>
          <div className="it-kpi-value">{loading ? '...' : kpis.total}</div>
        </div>

        <div className="it-kpi-card kpi-green">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Verified</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.verified}
          </div>
        </div>

        <div className="it-kpi-card kpi-amber">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Pending Verification</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.pending}
          </div>
        </div>

        <div className="it-kpi-card kpi-purple">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Published Posts</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.totalPosts}
          </div>
        </div>
      </div>

      {/* ── Filter Toolbar ── */}
      <div className="it-filter-toolbar">
        <div className="it-filter-group">
          <select
            className="it-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            data-testid="gmb-status-filter"
            aria-label="Filter by Verification Status"
          >
            <option value="all">All Statuses</option>
            <option value="Verified">Verified</option>
            <option value="Pending Verification">Pending Verification</option>
            <option value="Unverified">Unverified</option>
            <option value="Suspended">Suspended</option>
          </select>

          {(statusFilter !== 'all' || search) && (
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
            placeholder="Search business name or store code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="gmb-search-input"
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
          <button type="button" className="it-btn it-btn-sm it-btn-secondary" onClick={loadLocations}>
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
              Loading GMB Locations from MongoDB Atlas...
            </p>
          </div>
        ) : locations.length === 0 ? (
          <div className="it-state-box">
            <span className="it-state-icon">📍</span>
            <h3 className="it-state-title">No GMB Locations Configured</h3>
            <p className="it-state-desc">
              Add branch or client Google Business Profile locations to track updates and verification.
            </p>
            <button
              type="button"
              className="it-btn it-btn-primary"
              onClick={() => setIsAddLocationOpen(true)}
            >
              + Add GMB Location
            </button>
          </div>
        ) : (
          <table className="it-mgmt-table" data-testid="it-gmb-table">
            <thead>
              <tr>
                <th>Business Name</th>
                <th>Store Code</th>
                <th>Primary Category</th>
                <th>City / Region</th>
                <th>Phone</th>
                <th>Verification Status</th>
                <th>Posts Count</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {locations.map((loc) => (
                <tr key={loc._id} data-testid={`gmb-row-${loc._id}`}>
                  <td>
                    <button
                      type="button"
                      className="it-id-link"
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
                      onClick={() => {
                        setSelectedLocation(loc);
                        setIsDetailOpen(true);
                      }}
                    >
                      {loc.businessName}
                    </button>
                    {loc.locationName && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--it-slate-500)' }}>
                        {loc.locationName}
                      </div>
                    )}
                  </td>
                  <td>
                    <code style={{ fontSize: '0.78rem', background: 'var(--it-slate-100)', padding: '2px 6px', borderRadius: '4px' }}>
                      {loc.storeCode || '—'}
                    </code>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-700)' }}>
                      {loc.primaryCategory}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.8rem', color: 'var(--it-slate-600)' }}>
                      {loc.address?.city ? `${loc.address.city}, ${loc.address.state || ''}` : 'Direct'}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-700)' }}>
                      {loc.phone || '—'}
                    </span>
                  </td>
                  <td>
                    <span className={`it-pill ${getStatusPillClass(loc.verificationStatus)}`}>
                      {loc.verificationStatus}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                      {loc.posts?.length || 0}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="it-btn it-btn-sm it-btn-secondary"
                        onClick={() => {
                          setSelectedLocation(loc);
                          setIsDetailOpen(true);
                        }}
                      >
                        Details
                      </button>

                      <button
                        type="button"
                        className="it-btn it-btn-sm it-btn-primary"
                        onClick={() => {
                          setSelectedLocation(loc);
                          setIsAddPostOpen(true);
                        }}
                        title="Create Post"
                      >
                        Post
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── ADD LOCATION MODAL ── */}
      {isAddLocationOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box it-modal-box-lg">
            <div className="it-modal-header">
              <h3>Add Google Business Profile Location</h3>
              <button type="button" className="it-modal-close it-close-btn" onClick={() => setIsAddLocationOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleAddLocationSubmit}>
              <div className="it-modal-body">
                <div className="it-form-grid">
                  <div className="it-form-group it-form-full">
                    <label>Business Name (as on Google) *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Asha SM Technologies Pvt Ltd"
                      value={locForm.businessName}
                      onChange={(e) => setLocForm({ ...locForm, businessName: e.target.value })}
                      data-testid="gmb-business-name-input"
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Store Code / Identifier</label>
                    <input
                      type="text"
                      placeholder="e.g. BLR-HQ-01"
                      value={locForm.storeCode}
                      onChange={(e) => setLocForm({ ...locForm, storeCode: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Primary Category</label>
                    <input
                      type="text"
                      placeholder="e.g. Software Company, IT Service"
                      value={locForm.primaryCategory}
                      onChange={(e) => setLocForm({ ...locForm, primaryCategory: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Business Phone</label>
                    <input
                      type="text"
                      placeholder="+91 9876543210"
                      value={locForm.phone}
                      onChange={(e) => setLocForm({ ...locForm, phone: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group">
                    <label>Website URL</label>
                    <input
                      type="url"
                      placeholder="https://ashatechcrm.com"
                      value={locForm.websiteUrl}
                      onChange={(e) => setLocForm({ ...locForm, websiteUrl: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group it-form-full">
                    <label>Street Address</label>
                    <input
                      type="text"
                      placeholder="Building, street, suite..."
                      value={locForm.street}
                      onChange={(e) => setLocForm({ ...locForm, street: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group">
                    <label>City</label>
                    <input
                      type="text"
                      placeholder="e.g. Mumbai"
                      value={locForm.city}
                      onChange={(e) => setLocForm({ ...locForm, city: e.target.value })}
                    />
                  </div>
                  <div className="it-form-group">
                    <label>State</label>
                    <input
                      type="text"
                      placeholder="e.g. Maharashtra"
                      value={locForm.state}
                      onChange={(e) => setLocForm({ ...locForm, state: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsAddLocationOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Registering...' : 'Add Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CREATE POST MODAL ── */}
      {isAddPostOpen && selectedLocation && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Draft GMB Post for {selectedLocation.businessName}</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsAddPostOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleAddPostSubmit}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>Post Type</label>
                  <select
                    value={postForm.postType}
                    onChange={(e) => setPostForm({ ...postForm, postType: e.target.value })}
                  >
                    <option value="Update">What's New / Update</option>
                    <option value="Offer">Special Offer / Promotion</option>
                    <option value="Event">Event Announcement</option>
                  </select>
                </div>
                <div className="it-form-group">
                  <label>Post Summary Content *</label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Write post text to be published on the Google Business knowledge panel..."
                    value={postForm.summary}
                    onChange={(e) => setPostForm({ ...postForm, summary: e.target.value })}
                  />
                </div>
                <div className="it-form-group">
                  <label>Call to Action Link</label>
                  <input
                    type="url"
                    placeholder="https://ashatechcrm.com/offers"
                    value={postForm.actionUrl}
                    onChange={(e) => setPostForm({ ...postForm, actionUrl: e.target.value })}
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsAddPostOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  Save &amp; Publish Post
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DETAIL DRAWER ── */}
      {isDetailOpen && selectedLocation && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box it-modal-box-lg">
            <div className="it-modal-header">
              <div>
                <span className="it-pill it-pill-green" style={{ marginBottom: '4px' }}>
                  {selectedLocation.storeCode || 'GMB'}
                </span>
                <h3>{selectedLocation.businessName}</h3>
              </div>
              <button type="button" className="it-modal-close" onClick={() => setIsDetailOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="it-modal-body">
              <div className="it-detail-card">
                <div className="it-kv-grid">
                  <div className="it-kv-item">
                    <span className="it-kv-label">Verification</span>
                    <span className={`it-pill ${getStatusPillClass(selectedLocation.verificationStatus)}`}>
                      {selectedLocation.verificationStatus}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Category</span>
                    <span className="it-kv-val">{selectedLocation.primaryCategory}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Phone</span>
                    <span className="it-kv-val">{selectedLocation.phone || '—'}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Website</span>
                    <span className="it-kv-val">{selectedLocation.websiteUrl || '—'}</span>
                  </div>
                </div>
              </div>

              {/* Published Posts List */}
              <div className="it-detail-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <h4 style={{ margin: 0, fontSize: '0.88rem', color: 'var(--it-slate-800)' }}>
                    Published GMB Posts ({selectedLocation.posts?.length || 0})
                  </h4>
                  <button
                    type="button"
                    className="it-btn it-btn-sm it-btn-primary"
                    onClick={() => setIsAddPostOpen(true)}
                  >
                    + Create Post
                  </button>
                </div>
                {selectedLocation.posts?.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {selectedLocation.posts.map((p, idx) => (
                      <div key={idx} style={{ padding: '8px 12px', background: '#ffffff', border: '1px solid var(--it-slate-200)', borderRadius: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--it-slate-500)', marginBottom: '4px' }}>
                          <span style={{ fontWeight: 600 }}>{p.postType}</span>
                          <span>{p.createdAt ? new Date(p.createdAt).toLocaleDateString() : ''}</span>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--it-slate-800)' }}>{p.summary}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--it-slate-500)' }}>
                    No posts published yet for this business listing.
                  </p>
                )}
              </div>
            </div>
            <div className="it-modal-footer">
              <button
                type="button"
                className="it-btn it-btn-secondary it-btn-sm"
                onClick={() => setIsDetailOpen(false)}
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
