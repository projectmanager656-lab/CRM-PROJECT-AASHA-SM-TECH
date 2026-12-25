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

export default function BDQuotationsMaster() {
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals & Drawers
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showReviseModal, setShowReviseModal] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState(null);
  const [viewDrawerQuote, setViewDrawerQuote] = useState(null);

  // Forms
  const [leadsList, setLeadsList] = useState([]);
  const [serviceCatalog, setServiceCatalog] = useState([]);
  const [createForm, setCreateForm] = useState({
    lead: '',
    title: '',
    paymentTerms: '50% Advance on PO, 50% on Final Delivery & UAT Acceptance',
    validityDays: 15,
    items: [
      { name: 'Core IT Development & Cloud Hosting', description: 'Development and hosting provisioning', qty: 1, rate: 85000, taxRate: 18 }
    ],
  });
  const [revisionForm, setRevisionForm] = useState({
    reason: '',
    discount: 0,
    items: [],
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchQuotations();
    fetchLeads();
    fetchServices();
  }, [statusFilter]);

  const fetchQuotations = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/bd/proposals', {
        params: { documentType: 'Quotation', status: statusFilter === 'all' ? undefined : statusFilter, search },
      });
      if (res.data?.success) {
        setQuotations(res.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load quotations from Atlas.');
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
        documentType: 'Quotation',
      };
      const res = await apiClient.post('/bd/proposals', payload);
      if (res.data?.success) {
        setShowCreateModal(false);
        fetchQuotations();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create quotation');
    } finally {
      setSubmitting(false);
    }
  };

  const openReviseModal = (quote) => {
    setSelectedQuote(quote);
    setRevisionForm({
      reason: '',
      discount: quote.discount || 0,
      items: (quote.items || []).map((it) => ({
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
      const res = await apiClient.post(`/bd/proposals/${selectedQuote._id}/revise`, revisionForm);
      if (res.data?.success) {
        setShowReviseModal(false);
        setSelectedQuote(null);
        fetchQuotations();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to revise quotation');
    } finally {
      setSubmitting(false);
    }
  };

  const totalQuotes = quotations.length;
  const draftCount = quotations.filter((q) => q.status === 'Draft').length;
  const sentCount = quotations.filter((q) => q.status === 'Sent' || q.status === 'Under Review').length;
  const approvedCount = quotations.filter((q) => q.status === 'Approved').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', animation: 'fadeIn 0.25s ease-out' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
            Quotation Management & Pricing
          </h2>
          <p style={{ color: '#64748b', fontSize: '0.875rem', margin: '0.25rem 0 0 0' }}>
            Generate formal commercial pricing estimates, itemized quotes, and manage revisions (QT-001 V1 → V2)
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
          <span>+</span> Generate Quotation
        </button>
      </div>

      {/* KPI Badges */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Total Quotations</span>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginTop: '0.2rem' }}>{totalQuotes}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Active / Sent Quotes</span>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#2563eb', marginTop: '0.2rem' }}>{sentCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Accepted Quotations</span>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#16a34a', marginTop: '0.2rem' }}>{approvedCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.25rem' }}>
          <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Draft Quotations</span>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#d97706', marginTop: '0.2rem' }}>{draftCount}</div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bd-clients-filters">
        <div className="bd-search-input-wrap">
          <span className="bd-search-icon">🔍</span>
          <input
            type="text"
            className="bd-search-input"
            placeholder="Search quotations by number, client, or terms..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchQuotations()}
          />
        </div>
        <div className="bd-view-toggle">
          {['all', 'Draft', 'Sent', 'Approved'].map((st) => (
            <button
              key={st}
              className={`bd-view-btn ${statusFilter === st ? 'active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'all' ? 'All Quotes' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Quotations Table */}
      {loading ? (
        <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>Loading quotations from Atlas...</div>
      ) : quotations.length === 0 ? (
        <div style={{ padding: '3.5rem', textAlign: 'center', background: '#fff', border: '1px dashed #cbd5e1', borderRadius: '16px' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🧾</div>
          <h3 style={{ margin: '0 0 0.5rem 0', color: '#1e293b' }}>No quotations created yet</h3>
          <p style={{ margin: '0 0 1.25rem 0', color: '#64748b', fontSize: '0.875rem' }}>
            Generate a commercial quote for an active opportunity or qualified lead.
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '0.65rem 1.25rem', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
          >
            + Generate Quotation
          </button>
        </div>
      ) : (
        <div className="bd-table-wrap">
          <table className="bd-data-table">
            <thead>
              <tr>
                <th>Quote Number</th>
                <th>Client / Company</th>
                <th>Amount (Incl. Tax)</th>
                <th>Validity</th>
                <th>Status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {quotations.map((q) => (
                <tr key={q._id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span className="client-code-tag">{q.proposalNumber}</span>
                      <span style={{ fontSize: '0.72rem', background: '#dcfce7', color: '#15803d', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                        v{q.version}
                      </span>
                    </div>
                  </td>
                  <td>
                    <strong>{q.clientCompany || q.clientName || 'Prospect'}</strong>
                    <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>
                      {q.title}
                    </span>
                  </td>
                  <td>
                    <strong style={{ color: '#16a34a', fontSize: '0.95rem' }}>
                      {formatINR(q.total)}
                    </strong>
                  </td>
                  <td>{formatDate(q.validUntil)}</td>
                  <td>
                    <span className="client-badge-pill client-badge-blue">
                      {q.status}
                    </span>
                  </td>
                  <td>{formatDate(q.createdAt)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={() => setViewDrawerQuote(q)}
                        style={{ border: '1px solid #cbd5e1', background: '#fff', padding: '0.35rem 0.65rem', borderRadius: '6px', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
                      >
                        View Quote
                      </button>
                      <button
                        onClick={() => openReviseModal(q)}
                        style={{ border: 'none', background: '#eff6ff', color: '#2563eb', padding: '0.35rem 0.65rem', borderRadius: '6px', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
                      >
                        ⚡ Revise (v{q.version + 1})
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Generate Quotation Modal */}
      {showCreateModal && (
        <div className="bd-modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="bd-modal-box" style={{ maxWidth: '720px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-head">
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a', fontWeight: 700 }}>Generate Commercial Quotation</h3>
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
                    <label className="client-field-label">Quotation Title *</label>
                    <input
                      type="text"
                      placeholder="e.g. Commercial Quotation for Corporate IT Services"
                      value={createForm.title}
                      onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                      className="bd-search-input"
                      style={{ padding: '0.65rem 0.85rem' }}
                      required
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Payment Terms</label>
                    <input
                      type="text"
                      value={createForm.paymentTerms}
                      onChange={(e) => setCreateForm({ ...createForm, paymentTerms: e.target.value })}
                      className="bd-search-input"
                      style={{ padding: '0.65rem 0.85rem' }}
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Validity (Days)</label>
                    <input
                      type="number"
                      value={createForm.validityDays}
                      onChange={(e) => setCreateForm({ ...createForm, validityDays: Number(e.target.value) })}
                      className="bd-search-input"
                      style={{ padding: '0.65rem 0.85rem' }}
                    />
                  </div>
                </div>

                {/* Line Items */}
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>Itemized Pricing Breakdown</strong>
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
                              <option value="">(Select from Pricing Matrix...)</option>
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
                  {submitting ? 'Generating...' : 'Save & Issue Quotation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Revise Quotation Modal */}
      {showReviseModal && selectedQuote && (
        <div className="bd-modal-overlay" onClick={() => setShowReviseModal(false)}>
          <div className="bd-modal-box" style={{ maxWidth: '650px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-head">
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a', fontWeight: 700 }}>
                Revise Quotation {selectedQuote.proposalNumber} → v{selectedQuote.version + 1}
              </h3>
              <button onClick={() => setShowReviseModal(false)} style={{ border: 'none', background: '#f1f5f9', borderRadius: '8px', cursor: 'pointer' }}>✕</button>
            </div>
            <form onSubmit={handleReviseSubmit}>
              <div className="bd-modal-body">
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '0.85rem', marginBottom: '1rem', fontSize: '0.825rem', color: '#1e40af' }}>
                  ℹ️ A complete snapshot of Version {selectedQuote.version} will be preserved in MongoDB Atlas history.
                </div>
                <div className="client-field-group" style={{ marginBottom: '1rem' }}>
                  <label className="client-field-label">Revision Reason / Discount Description *</label>
                  <input
                    type="text"
                    placeholder="e.g. Applied 5% corporate discount after negotiation round"
                    value={revisionForm.reason}
                    onChange={(e) => setRevisionForm({ ...revisionForm, reason: e.target.value })}
                    className="bd-search-input"
                    style={{ padding: '0.65rem 0.85rem' }}
                    required
                  />
                </div>
                <div className="client-field-group">
                  <label className="client-field-label">Commercial Discount (₹)</label>
                  <input
                    type="number"
                    value={revisionForm.discount}
                    onChange={(e) => setRevisionForm({ ...revisionForm, discount: Number(e.target.value) })}
                    className="bd-search-input"
                    style={{ padding: '0.65rem 0.85rem' }}
                  />
                </div>
              </div>
              <div className="bd-modal-foot">
                <button type="button" onClick={() => setShowReviseModal(false)} style={{ border: '1px solid #cbd5e1', background: '#fff', padding: '0.65rem 1.25rem', borderRadius: '10px', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={submitting} style={{ background: '#2563eb', color: '#fff', border: 'none', padding: '0.65rem 1.4rem', borderRadius: '10px', fontWeight: 600, cursor: 'pointer' }}>
                  {submitting ? 'Revising...' : `Confirm Revision to V${selectedQuote.version + 1}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Quotation Drawer */}
      {viewDrawerQuote && (
        <div className="client-drawer-backdrop" onClick={() => setViewDrawerQuote(null)}>
          <div className="client-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="client-drawer-header">
              <div>
                <span className="client-code-tag">{viewDrawerQuote.proposalNumber} (v{viewDrawerQuote.version})</span>
                <h3 style={{ margin: '0.4rem 0 0.2rem 0', fontSize: '1.25rem', color: '#0f172a' }}>{viewDrawerQuote.title}</h3>
                <span style={{ fontSize: '0.825rem', color: '#64748b' }}>Client: {viewDrawerQuote.clientCompany || viewDrawerQuote.clientName}</span>
              </div>
              <button onClick={() => setViewDrawerQuote(null)} style={{ border: 'none', background: '#f1f5f9', borderRadius: '8px', cursor: 'pointer', padding: '4px 8px' }}>✕</button>
            </div>
            <div className="client-drawer-content">
              <div className="client-summary-card">
                <h4 style={{ margin: '0 0 0.85rem 0', color: '#1e293b' }}>Commercial Quotation Breakdown</h4>
                <div className="client-grid-2col">
                  <div className="client-field-group">
                    <span className="client-field-label">Total Payable Value</span>
                    <span className="client-field-val" style={{ color: '#16a34a', fontSize: '1.2rem' }}>
                      {formatINR(viewDrawerQuote.total)}
                    </span>
                  </div>
                  <div className="client-field-group">
                    <span className="client-field-label">Validity</span>
                    <span className="client-field-val">{formatDate(viewDrawerQuote.validUntil)}</span>
                  </div>
                  <div className="client-field-group" style={{ gridColumn: 'span 2' }}>
                    <span className="client-field-label">Payment Terms</span>
                    <span className="client-field-val">{viewDrawerQuote.commercialTerms?.paymentTerms || 'Standard'}</span>
                  </div>
                </div>
              </div>

              {/* Version History Archive */}
              <div style={{ marginTop: '1.5rem' }}>
                <h4 style={{ margin: '0 0 0.85rem 0', color: '#1e293b' }}>
                  Quotation Revision Archive ({viewDrawerQuote.revisions?.length || 0})
                </h4>
                {viewDrawerQuote.revisions && viewDrawerQuote.revisions.length > 0 ? (
                  viewDrawerQuote.revisions.map((rev, idx) => (
                    <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.85rem', marginBottom: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>Version {rev.version} Snapshot</strong>
                        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{formatDate(rev.revisedAt)}</span>
                      </div>
                      <p style={{ margin: '0.35rem 0 0.2rem 0', fontSize: '0.8rem', color: '#475569' }}>
                        Reason: {rev.reason || 'Commercial revision'}
                      </p>
                      <div style={{ fontSize: '0.78rem', color: '#16a34a', fontWeight: 600 }}>
                        Value: {formatINR(rev.total)}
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
