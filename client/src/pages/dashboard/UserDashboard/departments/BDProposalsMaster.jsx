import React, { useState, useEffect } from 'react';
import apiClient from '../../../../services/apiClient';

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

export default function BDProposalsMaster() {
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals & Drawers
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showReviseModal, setShowReviseModal] = useState(false);
  const [selectedProposal, setSelectedProposal] = useState(null);
  const [viewDrawerProp, setViewDrawerProp] = useState(null);

  // Forms
  const [leadsList, setLeadsList] = useState([]);
  const [serviceCatalog, setServiceCatalog] = useState([]);
  const [createForm, setCreateForm] = useState({
    lead: '',
    title: '',
    scopeOfWork: '',
    paymentTerms: '40% Advance, 30% Milestone 1, 30% UAT Delivery',
    validityDays: 30,
    items: [
      { name: 'Custom Web Application Development', description: 'Responsive portal development', qty: 1, rate: 150000, taxRate: 18 }
    ],
  });
  const [revisionForm, setRevisionForm] = useState({
    reason: '',
    discount: 0,
    scopeOfWork: '',
    items: [],
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchProposals();
    fetchLeads();
    fetchServices();
  }, [statusFilter]);

  const fetchProposals = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/bd/proposals', {
        params: { documentType: 'Proposal', status: statusFilter === 'all' ? undefined : statusFilter, search },
      });
      if (res.data?.success) {
        setProposals(res.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load proposals from Atlas.');
    } finally {
      setLoading(false);
    }
  };

  const fetchLeads = async () => {
    try {
      const res = await apiClient.get('/bd/leads', { params: { limit: 100 } });
      if (res.data?.success) setLeadsList(Array.isArray(res.data.data) ? res.data.data : (res.data.data?.leads || []));
    } catch (e) {}
  };

  const fetchServices = async () => {
    try {
      const res = await apiClient.get('/bd/services');
      if (res.data?.success) setServiceCatalog(res.data.data || []);
    } catch (e) {}
  };

  const handleAddItem = () => {
    setCreateForm((prev) => ({
      ...prev,
      items: [...prev.items, { name: '', description: '', qty: 1, rate: 0, taxRate: 18 }],
    }));
  };

  const handleRemoveItem = (index) => {
    setCreateForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const handleItemChange = (index, field, value) => {
    const updated = [...createForm.items];
    updated[index][field] = value;
    setCreateForm((prev) => ({ ...prev, items: updated }));
  };

  const handleSelectCatalogService = (index, serviceId) => {
    const s = serviceCatalog.find((x) => x._id === serviceId);
    if (!s) return;
    const updated = [...createForm.items];
    updated[index] = {
      name: `${s.category} - ${s.name} (${s.tier})`,
      description: s.description,
      qty: 1,
      rate: s.basePrice,
      taxRate: 18,
    };
    setCreateForm((prev) => ({ ...prev, items: updated }));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createForm.lead) return alert('Please select a target Lead');
    if (!createForm.items.length) return alert('At least one item is required');
    setSubmitting(true);
    try {
      const payload = {
        ...createForm,
        documentType: 'Proposal',
      };
      const res = await apiClient.post('/bd/proposals', payload);
      if (res.data?.success) {
        setShowCreateModal(false);
        fetchProposals();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create proposal');
    } finally {
      setSubmitting(false);
    }
  };

  const openReviseModal = (prop) => {
    setSelectedProposal(prop);
    setRevisionForm({
      reason: '',
      discount: prop.discount || 0,
      scopeOfWork: prop.commercialTerms?.scopeOfWork || '',
      items: (prop.items || []).map((it) => ({
        name: it.name || it.description,
        description: it.description || it.name,
        qty: it.qty || 1,
        rate: it.rate || 0,
        taxRate: it.taxRate || 18,
      })),
    });
    setShowReviseModal(true);
  };

  const handleReviseSubmit = async (e) => {
    e.preventDefault();
    if (!revisionForm.reason) return alert('Revision reason is required to maintain version audit trail');
    setSubmitting(true);
    try {
      const res = await apiClient.post(`/bd/proposals/${selectedProposal._id}/revise`, revisionForm);
      if (res.data?.success) {
        setShowReviseModal(false);
        setSelectedProposal(null);
        fetchProposals();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to revise proposal');
    } finally {
      setSubmitting(false);
    }
  };

  const totalProposals = proposals.length;
  const draftCount = proposals.filter((p) => p.status === 'Draft').length;
  const sentCount = proposals.filter((p) => p.status === 'Sent' || p.status === 'Under Review').length;
  const approvedCount = proposals.filter((p) => p.status === 'Approved').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', animation: 'fadeIn 0.25s ease-out' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
            Proposal Management & Versioning
          </h2>
          <p style={{ color: '#64748b', fontSize: '0.875rem', margin: '0.25rem 0 0 0' }}>
            Draft commercial scopes, generate multi-version proposals (V1 → V2 → V3), and track client sign-offs
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          style={{
            background: '#2563eb',
            color: '#fff',
            border: 'none',
            padding: '0.65rem 1.25rem',
            borderRadius: '10px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)',
          }}
        >
          <span>+</span> Create Proposal
        </button>
      </div>

      {/* KPI Badges */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Total Proposals</span>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>{totalProposals}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>In Review / Sent</span>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#2563eb', marginTop: '0.2rem' }}>{sentCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Approved Proposals</span>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#16a34a', marginTop: '0.2rem' }}>{approvedCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Draft Status</span>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#d97706', marginTop: '0.2rem' }}>{draftCount}</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bd-clients-filters">
        <div className="bd-search-input-wrap">
          <span className="bd-search-icon">🔍</span>
          <input
            type="text"
            className="bd-search-input"
            placeholder="Search by proposal number, client, or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchProposals()}
          />
        </div>
        <div className="bd-view-toggle">
          {['all', 'Draft', 'Sent', 'Under Review', 'Approved'].map((st) => (
            <button
              key={st}
              className={`bd-view-btn ${statusFilter === st ? 'active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'all' ? 'All Status' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Proposals Table */}
      {loading ? (
        <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>Loading proposals from Atlas...</div>
      ) : proposals.length === 0 ? (
        <div style={{ padding: '3.5rem', textAlign: 'center', background: '#fff', border: '1px dashed #cbd5e1', borderRadius: '16px' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>📄</div>
          <h3 style={{ margin: '0 0 0.5rem 0', color: '#1e293b' }}>No proposals created yet</h3>
          <p style={{ margin: '0 0 1.25rem 0', color: '#64748b', fontSize: '0.875rem' }}>
            Generate your first client proposal with custom line items and automatic version management.
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '0.65rem 1.25rem', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
          >
            + Create Proposal
          </button>
        </div>
      ) : (
        <div className="bd-table-wrap">
          <table className="bd-data-table">
            <thead>
              <tr>
                <th>Code & Version</th>
                <th>Title & Client</th>
                <th>Total Value</th>
                <th>Line Items</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {proposals.map((prop) => (
                <tr key={prop._id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span className="client-code-tag">{prop.proposalNumber}</span>
                      <span style={{ fontSize: '0.72rem', background: '#e0f2fe', color: '#0369a1', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                        v{prop.version}
                      </span>
                    </div>
                  </td>
                  <td>
                    <strong>{prop.title}</strong>
                    <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>
                      {prop.clientCompany || prop.clientName || 'Prospective Client'}
                    </span>
                  </td>
                  <td>
                    <strong style={{ color: '#16a34a', fontSize: '0.95rem' }}>
                      {formatINR(prop.total)}
                    </strong>
                  </td>
                  <td>{prop.items?.length || 0} services</td>
                  <td>
                    <span className="client-badge-pill client-badge-blue">
                      {prop.status}
                    </span>
                  </td>
                  <td>{formatDate(prop.createdAt)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={() => setViewDrawerProp(prop)}
                        style={{ border: '1px solid #cbd5e1', background: '#fff', padding: '0.35rem 0.65rem', borderRadius: '6px', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
                      >
                        View Details
                      </button>
                      <button
                        onClick={() => openReviseModal(prop)}
                        style={{ border: 'none', background: '#eff6ff', color: '#2563eb', padding: '0.35rem 0.65rem', borderRadius: '6px', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
                      >
                        ⚡ Revise (v{prop.version + 1})
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Proposal Modal */}
      {showCreateModal && (
        <div className="bd-modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="bd-modal-box" style={{ maxWidth: '720px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-head">
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a', fontWeight: 700 }}>Generate Commercial Proposal</h3>
              <button onClick={() => setShowCreateModal(false)} style={{ border: 'none', background: '#f1f5f9', borderRadius: '8px', cursor: 'pointer' }}>✕</button>
            </div>
            <form onSubmit={handleCreateSubmit}>
              <div className="bd-modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', marginBottom: '1.25rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">Target Lead *</label>
                    <select
                      value={createForm.lead}
                      onChange={(e) => setCreateForm({ ...createForm, lead: e.target.value })}
                      className="bd-filter-select"
                      style={{ width: '100%' }}
                      required
                    >
                      <option value="">Select Opportunity / Lead...</option>
                      {leadsList.map((ld) => (
                        <option key={ld._id} value={ld._id}>{ld.name} ({ld.leadCode}) - ₹{ld.estimatedValue}</option>
                      ))}
                    </select>
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Proposal Title *</label>
                    <input
                      type="text"
                      placeholder="e.g. Bespoke Enterprise Portal Development"
                      value={createForm.title}
                      onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                      className="bd-search-input"
                      style={{ padding: '0.65rem 0.85rem' }}
                      required
                    />
                  </div>
                  <div className="client-field-group" style={{ gridColumn: 'span 2' }}>
                    <label className="client-field-label">Payment Terms</label>
                    <input
                      type="text"
                      value={createForm.paymentTerms}
                      onChange={(e) => setCreateForm({ ...createForm, paymentTerms: e.target.value })}
                      className="bd-search-input"
                      style={{ padding: '0.65rem 0.85rem' }}
                    />
                  </div>
                  <div className="client-field-group" style={{ gridColumn: 'span 2' }}>
                    <label className="client-field-label">Scope of Work</label>
                    <textarea
                      rows={2}
                      placeholder="High level architectural scope and deliverables..."
                      value={createForm.scopeOfWork}
                      onChange={(e) => setCreateForm({ ...createForm, scopeOfWork: e.target.value })}
                      className="bd-search-input"
                      style={{ padding: '0.65rem 0.85rem', resize: 'vertical' }}
                    />
                  </div>
                </div>

                {/* Line Items Section */}
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>Service Line Items & Commercials</strong>
                    <button
                      type="button"
                      onClick={handleAddItem}
                      style={{ background: '#eff6ff', color: '#2563eb', border: 'none', padding: '0.35rem 0.75rem', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                      + Add Item
                    </button>
                  </div>

                  {createForm.items.map((item, idx) => (
                    <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.85rem', marginBottom: '0.75rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 30px', gap: '0.75rem', alignItems: 'center' }}>
                        <div>
                          <input
                            type="text"
                            placeholder="Service Name"
                            value={item.name}
                            onChange={(e) => handleItemChange(idx, 'name', e.target.value)}
                            className="bd-search-input"
                            style={{ padding: '0.45rem 0.65rem', marginBottom: '0.35rem' }}
                            required
                          />
                          {serviceCatalog.length > 0 && (
                            <select
                              onChange={(e) => handleSelectCatalogService(idx, e.target.value)}
                              className="bd-filter-select"
                              style={{ width: '100%', fontSize: '0.72rem', padding: '0.3rem 0.5rem' }}
                            >
                              <option value="">(Pick from Service Pricing Matrix...)</option>
                              {serviceCatalog.map((sc) => (
                                <option key={sc._id} value={sc._id}>{sc.name} ({sc.tier}) - ₹{sc.basePrice}</option>
                              ))}
                            </select>
                          )}
                        </div>
                        <div>
                          <label style={{ fontSize: '0.7rem', color: '#64748b' }}>Qty</label>
                          <input
                            type="number"
                            value={item.qty}
                            onChange={(e) => handleItemChange(idx, 'qty', Number(e.target.value))}
                            className="bd-search-input"
                            style={{ padding: '0.45rem 0.65rem' }}
                            min={1}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '0.7rem', color: '#64748b' }}>Rate (₹)</label>
                          <input
                            type="number"
                            value={item.rate}
                            onChange={(e) => handleItemChange(idx, 'rate', Number(e.target.value))}
                            className="bd-search-input"
                            style={{ padding: '0.45rem 0.65rem' }}
                            required
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          style={{ border: 'none', background: 'transparent', color: '#ef4444', cursor: 'pointer', fontSize: '1.1rem' }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bd-modal-foot">
                <button type="button" onClick={() => setShowCreateModal(false)} style={{ border: '1px solid #cbd5e1', background: '#fff', padding: '0.65rem 1.25rem', borderRadius: '10px', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={submitting} style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '0.65rem 1.4rem', borderRadius: '10px', fontWeight: 600, cursor: 'pointer' }}>
                  {submitting ? 'Generating...' : 'Save & Generate Proposal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Revise Proposal Modal */}
      {showReviseModal && selectedProposal && (
        <div className="bd-modal-overlay" onClick={() => setShowReviseModal(false)}>
          <div className="bd-modal-box" style={{ maxWidth: '650px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-head">
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a', fontWeight: 700 }}>
                Revise Proposal {selectedProposal.proposalNumber} → v{selectedProposal.version + 1}
              </h3>
              <button onClick={() => setShowReviseModal(false)} style={{ border: 'none', background: '#f1f5f9', borderRadius: '8px', cursor: 'pointer' }}>✕</button>
            </div>
            <form onSubmit={handleReviseSubmit}>
              <div className="bd-modal-body">
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '0.85rem', marginBottom: '1rem', fontSize: '0.825rem', color: '#1e40af' }}>
                  ℹ️ A complete snapshot of Version {selectedProposal.version} will be archived in the database.
                </div>
                <div className="client-field-group" style={{ marginBottom: '1rem' }}>
                  <label className="client-field-label">Reason for Revision *</label>
                  <input
                    type="text"
                    placeholder="e.g. Client requested 5% discount and added SLA maintenance"
                    value={revisionForm.reason}
                    onChange={(e) => setRevisionForm({ ...revisionForm, reason: e.target.value })}
                    className="bd-search-input"
                    style={{ padding: '0.65rem 0.85rem' }}
                    required
                  />
                </div>
                <div className="client-field-group" style={{ marginBottom: '1rem' }}>
                  <label className="client-field-label">Discount Amount (₹)</label>
                  <input
                    type="number"
                    value={revisionForm.discount}
                    onChange={(e) => setRevisionForm({ ...revisionForm, discount: Number(e.target.value) })}
                    className="bd-search-input"
                    style={{ padding: '0.65rem 0.85rem' }}
                  />
                </div>
                <div className="client-field-group">
                  <label className="client-field-label">Updated Scope of Work</label>
                  <textarea
                    rows={3}
                    value={revisionForm.scopeOfWork}
                    onChange={(e) => setRevisionForm({ ...revisionForm, scopeOfWork: e.target.value })}
                    className="bd-search-input"
                    style={{ padding: '0.65rem 0.85rem', resize: 'vertical' }}
                  />
                </div>
              </div>
              <div className="bd-modal-foot">
                <button type="button" onClick={() => setShowReviseModal(false)} style={{ border: '1px solid #cbd5e1', background: '#fff', padding: '0.65rem 1.25rem', borderRadius: '10px', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={submitting} style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '0.65rem 1.4rem', borderRadius: '10px', fontWeight: 600, cursor: 'pointer' }}>
                  {submitting ? 'Revising...' : `Confirm Revision to V${selectedProposal.version + 1}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Proposal Details Drawer */}
      {viewDrawerProp && (
        <div className="client-drawer-backdrop" onClick={() => setViewDrawerProp(null)}>
          <div className="client-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="client-drawer-header">
              <div>
                <span className="client-code-tag">{viewDrawerProp.proposalNumber} (v{viewDrawerProp.version})</span>
                <h3 style={{ margin: '0.4rem 0 0.2rem 0', fontSize: '1.25rem', color: '#0f172a' }}>{viewDrawerProp.title}</h3>
                <span style={{ fontSize: '0.825rem', color: '#64748b' }}>Client: {viewDrawerProp.clientCompany || viewDrawerProp.clientName}</span>
              </div>
              <button onClick={() => setViewDrawerProp(null)} style={{ border: 'none', background: '#f1f5f9', borderRadius: '8px', cursor: 'pointer', padding: '4px 8px' }}>✕</button>
            </div>
            <div className="client-drawer-content">
              <div className="client-summary-card">
                <h4 style={{ margin: '0 0 0.85rem 0', color: '#1e293b' }}>Commercial Summary</h4>
                <div className="client-grid-2col">
                  <div className="client-field-group">
                    <span className="client-field-label">Total Contract Value</span>
                    <span className="client-field-val" style={{ color: '#16a34a', fontSize: '1.2rem' }}>
                      {formatINR(viewDrawerProp.total)}
                    </span>
                  </div>
                  <div className="client-field-group">
                    <span className="client-field-label">Validity</span>
                    <span className="client-field-val">{formatDate(viewDrawerProp.validUntil)}</span>
                  </div>
                  <div className="client-field-group" style={{ gridColumn: 'span 2' }}>
                    <span className="client-field-label">Payment Terms</span>
                    <span className="client-field-val">{viewDrawerProp.commercialTerms?.paymentTerms || 'Standard'}</span>
                  </div>
                </div>
              </div>

              {/* Version History Archive */}
              <div style={{ marginTop: '1.5rem' }}>
                <h4 style={{ margin: '0 0 0.85rem 0', color: '#1e293b' }}>
                  Version Revision History Archive ({viewDrawerProp.revisions?.length || 0})
                </h4>
                {viewDrawerProp.revisions && viewDrawerProp.revisions.length > 0 ? (
                  viewDrawerProp.revisions.map((rev, idx) => (
                    <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.85rem', marginBottom: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>Version {rev.version} Snapshot</strong>
                        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{formatDate(rev.revisedAt)}</span>
                      </div>
                      <p style={{ margin: '0.35rem 0 0.2rem 0', fontSize: '0.8rem', color: '#475569' }}>
                        Reason: {rev.reason || 'Commercial adjustment'}
                      </p>
                      <div style={{ fontSize: '0.78rem', color: '#16a34a', fontWeight: 600 }}>
                        Value at revision: {formatINR(rev.total)}
                      </div>
                    </div>
                  ))
                ) : (
                  <p style={{ fontSize: '0.85rem', color: '#64748b' }}>Currently on original Version 1.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
