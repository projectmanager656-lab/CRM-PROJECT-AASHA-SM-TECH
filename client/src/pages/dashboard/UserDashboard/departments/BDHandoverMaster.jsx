import React, { useState, useEffect, useCallback, useMemo } from 'react';
import apiClient from '../../../../services/apiClient';
import './BDHandoverMaster.css';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const formatDate = (val) => {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
};

const formatDateTime = (val) => {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

const INITIAL_FORM = {
  dealId: '',
  projectName: '',
  finalAmount: '',
  currency: 'INR',
  scopeOfWork: '',
  requirements: '',
  deliverables: '',
  timeline: '',
  startDate: '',
  targetDeliveryDate: '',
  paymentTerms: '50% Advance, 50% on Delivery',
  specialCommitments: '',
  bdNotes: '',
  projectManager: '',
  financeOwner: '',
  advancePayment: '',
  poNumber: '',
  dependencies: '',
  risks: '',
  exclusions: '',
  clientBillingDetails: '',
  invoicePrerequisites: '',
  billingMilestones: '',
};

export default function BDHandoverMaster() {
  const [handovers, setHandovers] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [metrics, setMetrics] = useState({
    totalHandovers: 0,
    drafts: 0,
    pendingReview: 0,
    changesRequested: 0,
    accepted: 0,
    totalCommercialValue: 0,
    liveProjectsCount: 0,
    liveInvoicesCount: 0,
  });
  const [eligibleDeals, setEligibleDeals] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Modals & Drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isWorkflowModalOpen, setIsWorkflowModalOpen] = useState(false);
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);

  const [selectedHandover, setSelectedHandover] = useState(null);
  const [viewTab, setViewTab] = useState('overview');
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [workflowForm, setWorkflowForm] = useState({ targetStatus: '', note: '' });

  // ── LOAD METRICS ──
  const fetchMetrics = useCallback(async () => {
    try {
      const res = await apiClient.get('/bd/handovers/metrics');
      if (res.data?.data) {
        setMetrics(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load handover metrics:', err);
    }
  }, []);

  // ── LOAD ELIGIBLE DEALS & EMPLOYEES ──
  const fetchDependencies = useCallback(async () => {
    try {
      const [dealsRes, empRes] = await Promise.all([
        apiClient.get('/bd/handovers/eligible-deals'),
        apiClient.get('/bd/employees'),
      ]);
      setEligibleDeals(dealsRes.data?.data || []);
      setEmployees(empRes.data?.data || []);
    } catch (err) {
      console.error('Failed to load eligible deals or employees:', err);
    }
  }, []);

  // ── LOAD HANDOVERS REGISTER ──
  const loadHandovers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page,
        limit: 15,
        status: activeFilter === 'All' ? 'all' : activeFilter,
        search: search.trim() || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };

      const res = await apiClient.get('/bd/handovers', { params });
      const rawData = res.data?.data;
      const list = Array.isArray(rawData)
        ? rawData
        : (Array.isArray(rawData?.handovers) ? rawData.handovers : []);
      const total = typeof rawData?.total === 'number' ? rawData.total : list.length;
      const totalPages = typeof rawData?.totalPages === 'number' && rawData.totalPages > 0
        ? rawData.totalPages
        : Math.max(1, Math.ceil(total / (params.limit || 15)));
      setHandovers(list);
      setTotalCount(total);
      setTotalPages(totalPages);
    } catch (err) {
      console.error('Failed to load handovers:', err);
      setError(err.response?.data?.message || 'Failed to fetch handovers from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  }, [page, activeFilter, search, startDate, endDate]);

  useEffect(() => {
    fetchMetrics();
    fetchDependencies();
  }, [fetchMetrics, fetchDependencies]);

  useEffect(() => {
    loadHandovers();
  }, [loadHandovers]);

  // Handle deal selection in Create form
  const handleDealSelect = (dealId) => {
    const selected = eligibleDeals.find((d) => d._id === dealId);
    if (!selected) {
      setFormData((prev) => ({ ...prev, dealId }));
      return;
    }

    const clientName = selected.client?.company || selected.client?.name || 'N/A';
    const clientBilling = [
      selected.client?.gstin ? `GSTIN: ${selected.client.gstin}` : '',
      selected.client?.address ? `Address: ${selected.client.address}` : '',
      selected.client?.email ? `Billing Email: ${selected.client.email}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    setFormData((prev) => ({
      ...prev,
      dealId,
      projectName: clientName !== 'N/A' ? `${clientName} - ${selected.title || 'Project Execution'}` : (selected.title || 'Project Execution'),
      finalAmount: selected.finalValue || selected.value || '',
      currency: selected.currency || 'INR',
      scopeOfWork: selected.lead?.requirement || selected.proposal?.scopeOfWork || '',
      paymentTerms: selected.paymentTerms || prev.paymentTerms,
      clientBillingDetails: clientBilling || prev.clientBillingDetails,
    }));
  };

  // Open Create Modal
  const openCreateModal = () => {
    setFormData(INITIAL_FORM);
    setIsCreateModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (handover) => {
    setSelectedHandover(handover);
    setFormData({
      dealId: handover.deal?._id || handover.deal || '',
      projectName: handover.projectName || '',
      finalAmount: handover.finalAmount || '',
      currency: handover.currency || 'INR',
      scopeOfWork: handover.scopeOfWork || '',
      requirements: handover.requirements || '',
      deliverables: handover.deliverables || '',
      timeline: handover.timeline || '',
      startDate: handover.startDate ? handover.startDate.slice(0, 10) : '',
      targetDeliveryDate: handover.targetDeliveryDate ? handover.targetDeliveryDate.slice(0, 10) : '',
      paymentTerms: handover.paymentTerms || '',
      specialCommitments: handover.specialCommitments || '',
      bdNotes: handover.bdNotes || '',
      projectManager: handover.projectManager?._id || handover.projectManager || '',
      financeOwner: handover.financeOwner?._id || handover.financeOwner || '',
      advancePayment: handover.advancePayment || '',
      poNumber: handover.poNumber || '',
      dependencies: handover.dependencies || '',
      risks: handover.risks || '',
      exclusions: handover.exclusions || '',
      clientBillingDetails: handover.clientBillingDetails || '',
      invoicePrerequisites: handover.invoicePrerequisites || '',
      billingMilestones: handover.billingMilestones || '',
    });
    setIsEditModalOpen(true);
  };

  // Open View Modal
  const openViewModal = async (handover) => {
    setSelectedHandover(handover);
    setViewTab('overview');
    setIsViewModalOpen(true);

    try {
      const res = await apiClient.get(`/bd/handovers/${handover._id}`);
      if (res.data?.data) {
        setSelectedHandover(res.data.data);
      }
    } catch (err) {
      console.error('Error fetching full handover details:', err);
    }
  };

  // Open Workflow Modal
  const openWorkflowModal = (handover) => {
    setSelectedHandover(handover);
    let defaultNext = '';
    if (handover.status === 'Draft') defaultNext = 'Submitted';
    else if (handover.status === 'Submitted') defaultNext = 'Under Review';
    else if (handover.status === 'Under Review') defaultNext = 'Accepted';
    else if (handover.status === 'Changes Requested') defaultNext = 'Resubmitted';
    else if (handover.status === 'Resubmitted') defaultNext = 'Under Review';

    setWorkflowForm({ targetStatus: defaultNext, note: '' });
    setIsWorkflowModalOpen(true);
  };

  // Open Archive Modal
  const openArchiveModal = (handover) => {
    setSelectedHandover(handover);
    setIsArchiveModalOpen(true);
  };

  // ── SAVE / SUBMIT HANDOVER ──
  const handleSaveHandover = async (isSubmit) => {
    if (!formData.dealId) return alert('Please select a Won Deal');
    if (!formData.projectName?.trim()) return alert('Please enter Project / Handover Name');
    if (!formData.finalAmount) return alert('Please specify Final Commercial Value');

    setActionLoading(true);
    try {
      const payload = {
        ...formData,
        isSubmit,
      };

      if (isEditModalOpen && selectedHandover) {
        await apiClient.put(`/bd/handovers/${selectedHandover._id}`, payload);
        setIsEditModalOpen(false);
      } else {
        await apiClient.post('/bd/handovers', payload);
        setIsCreateModalOpen(false);
      }

      fetchMetrics();
      loadHandovers();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to persist Commercial Handover');
    } finally {
      setActionLoading(false);
    }
  };

  // ── WORKFLOW STATUS TRANSITION ──
  const handleWorkflowTransition = async (e) => {
    e.preventDefault();
    if (!selectedHandover || !workflowForm.targetStatus) return;

    if (workflowForm.targetStatus === 'Changes Requested' && !workflowForm.note?.trim()) {
      return alert('A reason or comment is required when requesting changes.');
    }

    setActionLoading(true);
    try {
      await apiClient.patch(`/bd/handovers/${selectedHandover._id}/status`, {
        status: workflowForm.targetStatus,
        note: workflowForm.note,
        reason: workflowForm.note,
      });

      setIsWorkflowModalOpen(false);
      fetchMetrics();
      loadHandovers();

      if (isViewModalOpen) {
        const refreshed = await apiClient.get(`/bd/handovers/${selectedHandover._id}`);
        setSelectedHandover(refreshed.data?.data);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Status transition failed');
    } finally {
      setActionLoading(false);
    }
  };

  // ── TOGGLE READINESS CHECKLIST ITEM ──
  const handleToggleChecklist = async (key) => {
    if (!selectedHandover) return;
    const currentVal = Boolean(selectedHandover.readinessChecklist?.[key]);
    const updated = { [key]: !currentVal };

    // Optimistic UI update
    setSelectedHandover((prev) => ({
      ...prev,
      readinessChecklist: {
        ...prev.readinessChecklist,
        [key]: !currentVal,
      },
    }));

    try {
      const res = await apiClient.patch(`/bd/handovers/${selectedHandover._id}/checklist`, updated);
      if (res.data?.data?.handover) {
        setSelectedHandover(res.data.data.handover);
      }
      loadHandovers();
    } catch (err) {
      console.error('Failed to update checklist item:', err);
      // Revert on error
      setSelectedHandover((prev) => ({
        ...prev,
        readinessChecklist: {
          ...prev.readinessChecklist,
          [key]: currentVal,
        },
      }));
    }
  };

  // ── ARCHIVE CONFIRMATION ──
  const handleArchiveConfirm = async () => {
    if (!selectedHandover) return;
    setActionLoading(true);
    try {
      await apiClient.delete(`/bd/handovers/${selectedHandover._id}`);
      setIsArchiveModalOpen(false);
      fetchMetrics();
      loadHandovers();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to archive handover');
    } finally {
      setActionLoading(false);
    }
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSearch('');
    setActiveFilter('All');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const isFilterActive = search.trim() !== '' || activeFilter !== 'All' || startDate !== '' || endDate !== '';

  const getStatusBadge = (status) => {
    const s = status || 'Draft';
    let cls = 'ho-status-draft';
    if (s === 'Submitted') cls = 'ho-status-submitted';
    else if (s === 'Under Review' || s === 'Resubmitted') cls = 'ho-status-under-review';
    else if (s === 'Changes Requested') cls = 'ho-status-changes-requested';
    else if (s === 'Accepted') cls = 'ho-status-accepted';
    else if (s === 'Rejected') cls = 'ho-status-rejected';
    else if (s === 'Archived') cls = 'ho-status-archived';

    return <span className={`ho-status-badge ${cls}`}>{s}</span>;
  };

  // Readiness Checklist Items list
  const checklistItems = [
    { key: 'commercialScopeConfirmed', label: 'Commercial scope confirmed' },
    { key: 'deliverablesDocumented', label: 'Deliverables & milestones documented' },
    { key: 'proposalVerified', label: 'Proposal & quotation references verified' },
    { key: 'projectOwnerAssigned', label: 'Project Manager assigned' },
    { key: 'financeOwnerAssigned', label: 'Finance owner assigned' },
    { key: 'paymentTermsConfirmed', label: 'Commercial & payment terms confirmed' },
    { key: 'billingInfoVerified', label: 'Client billing details & GSTIN verified' },
    { key: 'documentsAttached', label: 'Required documents & contracts attached' },
    { key: 'risksRecorded', label: 'Dependencies & risk notes recorded' },
  ];

  const checklistCount = useMemo(() => {
    if (!selectedHandover?.readinessChecklist) return 0;
    return checklistItems.filter((item) => selectedHandover.readinessChecklist[item.key]).length;
  }, [selectedHandover]);

  const checklistPercent = Math.round((checklistCount / checklistItems.length) * 100);

  return (
    <div className="ho-container">
      {/* ── 2. PAGE HEADER ── */}
      <div className="ho-header-card">
        <div className="ho-header-left">
          <h1 className="ho-title">Commercial Handover Management</h1>
          <p className="ho-subtitle">
            Seamless transition from Won Deals to Project Management & Finance Invoicing.
          </p>
        </div>
        <div className="ho-header-actions">
          <button
            type="button"
            className="ho-btn ho-btn-primary"
            onClick={openCreateModal}
          >
            + Create Commercial Handover
          </button>
        </div>
      </div>

      {/* ── 3. PREMIUM, COMPACT SUMMARY METRICS ── */}
      <div className="ho-metrics-grid">
        <div
          className={`ho-metric-card color-all ${activeFilter === 'All' ? 'active-filter' : ''}`}
          onClick={() => setActiveFilter('All')}
        >
          <div className="ho-metric-label">Total Handovers</div>
          <div className="ho-metric-value">{metrics.totalHandovers}</div>
          <div className="ho-metric-sub">MongoDB Atlas</div>
        </div>

        <div
          className={`ho-metric-card color-draft ${activeFilter === 'Draft' ? 'active-filter' : ''}`}
          onClick={() => setActiveFilter('Draft')}
        >
          <div className="ho-metric-label">Drafts</div>
          <div className="ho-metric-value">{metrics.drafts}</div>
          <div className="ho-metric-sub">In preparation</div>
        </div>

        <div
          className={`ho-metric-card color-pending ${activeFilter === 'Pending Review' ? 'active-filter' : ''}`}
          onClick={() => setActiveFilter('Pending Review')}
        >
          <div className="ho-metric-label">Pending Review</div>
          <div className="ho-metric-value" style={{ color: '#d97706' }}>
            {metrics.pendingReview}
          </div>
          <div className="ho-metric-sub">Awaiting PM / Finance</div>
        </div>

        <div
          className={`ho-metric-card color-changes ${activeFilter === 'Changes Requested' ? 'active-filter' : ''}`}
          onClick={() => setActiveFilter('Changes Requested')}
        >
          <div className="ho-metric-label">Changes Requested</div>
          <div className="ho-metric-value" style={{ color: '#dc2626' }}>
            {metrics.changesRequested}
          </div>
          <div className="ho-metric-sub">Action required</div>
        </div>

        <div
          className={`ho-metric-card color-accepted ${activeFilter === 'Accepted' ? 'active-filter' : ''}`}
          onClick={() => setActiveFilter('Accepted')}
        >
          <div className="ho-metric-label">Accepted</div>
          <div className="ho-metric-value" style={{ color: '#16a34a' }}>
            {metrics.accepted}
          </div>
          <div className="ho-metric-sub">
            {metrics.liveProjectsCount} Projects | {metrics.liveInvoicesCount} Invoices
          </div>
        </div>

        <div className="ho-metric-card color-value">
          <div className="ho-metric-label">Commercial Value</div>
          <div className="ho-metric-value" style={{ color: '#0284c7' }}>
            {formatINR(metrics.totalCommercialValue)}
          </div>
          <div className="ho-metric-sub">Active Handover Volume</div>
        </div>
      </div>

      {/* ── 4. SIMPLE SEARCH AND FILTERS ── */}
      <div className="ho-toolbar">
        <div className="ho-toolbar-left">
          <div className="ho-search-box">
            <span className="ho-search-icon">🔍</span>
            <input
              type="text"
              className="ho-search-input"
              placeholder="Search by Handover ID, Client, Deal..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="ho-tabs">
            {['All', 'Draft', 'Submitted', 'Under Review', 'Changes Requested', 'Accepted'].map((tab) => (
              <button
                key={tab}
                type="button"
                className={`ho-tab-btn ${activeFilter === tab ? 'active' : ''}`}
                onClick={() => {
                  setActiveFilter(tab);
                  setPage(1);
                }}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="ho-toolbar-right">
          <div className="ho-date-filter">
            <span>From:</span>
            <input
              type="date"
              className="ho-date-input"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
            <span>To:</span>
            <input
              type="date"
              className="ho-date-input"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          {isFilterActive && (
            <button
              type="button"
              className="ho-reset-btn"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '0.75rem 1rem', borderRadius: '8px', color: '#b91c1c', fontSize: '0.82rem' }}>
          {error}
        </div>
      )}

      {/* ── 5. HANDOVER REGISTER (10 Columns) ── */}
      <div className="ho-table-card">
        <div className="ho-table-responsive">
          {loading ? (
            <div className="ho-loading-skeleton">
              <div className="ho-spinner" />
              <span>Fetching handovers from MongoDB Atlas...</span>
            </div>
          ) : handovers.length === 0 ? (
            <div className="ho-empty-state">
              <div className="ho-empty-icon">📁</div>
              <h3>No Commercial Handovers Found</h3>
              <p>
                {isFilterActive
                  ? 'No handovers match your current search and filter criteria. Try resetting filters.'
                  : 'Convert an eligible Won Deal into a commercial handover to transition to Project Management and Finance Invoicing.'}
              </p>
              {!isFilterActive && (
                <button
                  type="button"
                  className="ho-btn ho-btn-primary"
                  onClick={openCreateModal}
                >
                  + Create Commercial Handover
                </button>
              )}
            </div>
          ) : (
            <table className="ho-table">
              <thead>
                <tr>
                  <th>Handover ID</th>
                  <th>Client / Company</th>
                  <th>Won Deal Reference</th>
                  <th>Commercial Value</th>
                  <th>Project Manager</th>
                  <th>Finance Owner</th>
                  <th>Created Date</th>
                  <th>Submitted Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {handovers.map((h) => (
                  <tr key={h._id}>
                    {/* 1. Handover ID */}
                    <td>
                      <span className="ho-id-badge">{h.handoverId}</span>
                    </td>

                    {/* 2. Client / Company */}
                    <td>
                      <div className="ho-client-name">
                        {h.client?.company || h.client?.name || 'N/A'}
                      </div>
                      <div className="ho-client-sub">{h.client?.email || h.client?.phone || '—'}</div>
                    </td>

                    {/* 3. Won Deal Reference */}
                    <td>
                      <div className="ho-deal-ref" title={h.deal?.title || ''}>
                        <strong>{h.deal?.dealId || '—'}</strong>
                        {h.deal?.title ? ` - ${h.deal.title}` : ''}
                      </div>
                    </td>

                    {/* 4. Commercial Value */}
                    <td>
                      <span className="ho-amount">{formatINR(h.finalAmount)}</span>
                    </td>

                    {/* 5. Project Manager */}
                    <td>
                      {h.projectManager ? (
                        <span className="ho-owner-badge">
                          👤 {h.projectManagerName || `${h.projectManager?.firstName || ''} ${h.projectManager?.lastName || ''}`.trim() || 'Assigned'}
                        </span>
                      ) : (
                        <span className="ho-owner-unassigned">Unassigned</span>
                      )}
                    </td>

                    {/* 6. Finance Owner */}
                    <td>
                      {h.financeOwner ? (
                        <span className="ho-owner-badge">
                          💳 {h.financeOwnerName || `${h.financeOwner?.firstName || ''} ${h.financeOwner?.lastName || ''}`.trim() || 'Assigned'}
                        </span>
                      ) : (
                        <span className="ho-owner-unassigned">Unassigned</span>
                      )}
                    </td>

                    {/* 7. Created Date */}
                    <td>{formatDate(h.createdAt)}</td>

                    {/* 8. Submitted Date */}
                    <td>
                      {h.submittedAt ? formatDate(h.submittedAt) : <span style={{ color: '#94a3b8' }}>Draft</span>}
                    </td>

                    {/* 9. Status */}
                    <td>{getStatusBadge(h.status)}</td>

                    {/* 10. Actions */}
                    <td>
                      <div className="ho-actions-cell">
                        <button
                          type="button"
                          className="ho-action-btn"
                          onClick={() => openViewModal(h)}
                        >
                          View
                        </button>

                        <button
                          type="button"
                          className="ho-action-btn"
                          onClick={() => openEditModal(h)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="ho-action-btn ho-action-btn-status"
                          onClick={() => openWorkflowModal(h)}
                        >
                          Update Status
                        </button>

                        <button
                          type="button"
                          className="ho-action-btn ho-action-btn-archive"
                          onClick={() => openArchiveModal(h)}
                          title="Archive Handover"
                        >
                          Archive
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer / Pagination */}
        {handovers.length > 0 && (
          <div className="ho-table-footer">
            <div>
              Showing {handovers.length} of {totalCount} handovers (Page {page} of {totalPages})
            </div>
            <div className="ho-pagination">
              <button
                type="button"
                className="ho-page-btn"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="ho-page-btn"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── 6. CREATE / EDIT HANDOVER MODAL ── */}
      {(isCreateModalOpen || isEditModalOpen) && (
        <div className="ho-modal-overlay">
          <div className="ho-modal-box">
            <div className="ho-modal-header">
              <h2>{isEditModalOpen ? `Edit Commercial Handover (${selectedHandover?.handoverId})` : 'Create Commercial Handover'}</h2>
              <button
                type="button"
                className="ho-modal-close"
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setIsEditModalOpen(false);
                }}
              >
                ✕
              </button>
            </div>

            <div className="ho-modal-body">
              {/* Section A: Won Deal Selection */}
              <div className="ho-form-section">
                <div className="ho-form-section-title">A. Won Deal Reference</div>
                <div className="ho-form-group col-full">
                  <label className="ho-label">Select Won Deal *</label>
                  <select
                    className="ho-select"
                    value={formData.dealId}
                    onChange={(e) => handleDealSelect(e.target.value)}
                    disabled={isEditModalOpen}
                    required
                  >
                    <option value="">-- Choose an eligible Won Deal --</option>
                    {eligibleDeals.map((deal) => (
                      <option
                        key={deal._id}
                        value={deal._id}
                        disabled={deal.hasActiveHandover && deal._id !== formData.dealId}
                      >
                        {deal.dealId} - {deal.client?.company || deal.client?.name || 'Client'} | {deal.title || 'Deal'} ({formatINR(deal.finalValue || deal.value)})
                        {deal.hasActiveHandover && deal._id !== formData.dealId ? ' (Active Handover Exists)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Section B: Commercial Details */}
              <div className="ho-form-section">
                <div className="ho-form-section-title">B. Commercial Details</div>
                <div className="ho-form-grid">
                  <div className="ho-form-group col-full">
                    <label className="ho-label">Project / Handover Title *</label>
                    <input
                      type="text"
                      className="ho-input"
                      value={formData.projectName}
                      onChange={(e) => setFormData({ ...formData, projectName: e.target.value })}
                      placeholder="e.g. Acme Corp - Cloud Migration & ERP Execution"
                      required
                    />
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Final Commercial Value (₹) *</label>
                    <input
                      type="number"
                      className="ho-input"
                      value={formData.finalAmount}
                      onChange={(e) => setFormData({ ...formData, finalAmount: e.target.value })}
                      placeholder="500000"
                      required
                    />
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Commercial Terms & Payment *</label>
                    <input
                      type="text"
                      className="ho-input"
                      value={formData.paymentTerms}
                      onChange={(e) => setFormData({ ...formData, paymentTerms: e.target.value })}
                      placeholder="e.g. 50% Advance, 50% on Delivery"
                      required
                    />
                  </div>

                  <div className="ho-form-group col-full">
                    <label className="ho-label">Scope of Work *</label>
                    <textarea
                      rows="2"
                      className="ho-textarea"
                      value={formData.scopeOfWork}
                      onChange={(e) => setFormData({ ...formData, scopeOfWork: e.target.value })}
                      placeholder="Detailed statement of work and agreed technical boundaries..."
                      required
                    />
                  </div>

                  <div className="ho-form-group col-full">
                    <label className="ho-label">Agreed Deliverables & Milestones</label>
                    <textarea
                      rows="2"
                      className="ho-textarea"
                      value={formData.deliverables}
                      onChange={(e) => setFormData({ ...formData, deliverables: e.target.value })}
                      placeholder="Milestone 1: Design Signoff, Milestone 2: Beta Launch, Milestone 3: Production Deployment"
                    />
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Client Commitments / SLAs</label>
                    <input
                      type="text"
                      className="ho-input"
                      value={formData.specialCommitments}
                      onChange={(e) => setFormData({ ...formData, specialCommitments: e.target.value })}
                      placeholder="e.g. 3 months post-launch bug warranty"
                    />
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Exclusions & Assumptions</label>
                    <input
                      type="text"
                      className="ho-input"
                      value={formData.exclusions}
                      onChange={(e) => setFormData({ ...formData, exclusions: e.target.value })}
                      placeholder="e.g. Third-party cloud hosting paid directly by client"
                    />
                  </div>
                </div>
              </div>

              {/* Section C: Project Details */}
              <div className="ho-form-section">
                <div className="ho-form-section-title">C. Project Execution Details</div>
                <div className="ho-form-grid">
                  <div className="ho-form-group">
                    <label className="ho-label">Project Manager (PM)</label>
                    <select
                      className="ho-select"
                      value={formData.projectManager}
                      onChange={(e) => setFormData({ ...formData, projectManager: e.target.value })}
                    >
                      <option value="">-- Assign Project Manager --</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName} ({emp.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Expected Start Date</label>
                    <input
                      type="date"
                      className="ho-input"
                      value={formData.startDate}
                      onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    />
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Target Delivery Date</label>
                    <input
                      type="date"
                      className="ho-input"
                      value={formData.targetDeliveryDate}
                      onChange={(e) => setFormData({ ...formData, targetDeliveryDate: e.target.value })}
                    />
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Dependencies</label>
                    <input
                      type="text"
                      className="ho-input"
                      value={formData.dependencies}
                      onChange={(e) => setFormData({ ...formData, dependencies: e.target.value })}
                      placeholder="e.g. Client credentials, API access keys"
                    />
                  </div>

                  <div className="ho-form-group col-full">
                    <label className="ho-label">Risks & Implementation Notes</label>
                    <input
                      type="text"
                      className="ho-input"
                      value={formData.risks}
                      onChange={(e) => setFormData({ ...formData, risks: e.target.value })}
                      placeholder="e.g. Strict deadline; requires timely client signoff"
                    />
                  </div>
                </div>
              </div>

              {/* Section D: Finance Details */}
              <div className="ho-form-section">
                <div className="ho-form-section-title">D. Finance & Invoicing Details</div>
                <div className="ho-form-grid">
                  <div className="ho-form-group">
                    <label className="ho-label">Finance Owner</label>
                    <select
                      className="ho-select"
                      value={formData.financeOwner}
                      onChange={(e) => setFormData({ ...formData, financeOwner: e.target.value })}
                    >
                      <option value="">-- Assign Finance Owner --</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName} ({emp.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Advance Payment (₹)</label>
                    <input
                      type="number"
                      className="ho-input"
                      value={formData.advancePayment}
                      onChange={(e) => setFormData({ ...formData, advancePayment: e.target.value })}
                      placeholder="0"
                    />
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Purchase Order (PO Number)</label>
                    <input
                      type="text"
                      className="ho-input"
                      value={formData.poNumber}
                      onChange={(e) => setFormData({ ...formData, poNumber: e.target.value })}
                      placeholder="PO-2026-XXXX"
                    />
                  </div>

                  <div className="ho-form-group">
                    <label className="ho-label">Invoice Prerequisites</label>
                    <input
                      type="text"
                      className="ho-input"
                      value={formData.invoicePrerequisites}
                      onChange={(e) => setFormData({ ...formData, invoicePrerequisites: e.target.value })}
                      placeholder="e.g. Signed SOW and PO copy required"
                    />
                  </div>

                  <div className="ho-form-group col-full">
                    <label className="ho-label">Client Billing Details (GSTIN, Address)</label>
                    <textarea
                      rows="2"
                      className="ho-textarea"
                      value={formData.clientBillingDetails}
                      onChange={(e) => setFormData({ ...formData, clientBillingDetails: e.target.value })}
                      placeholder="GSTIN, registered address, billing contact..."
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="ho-modal-footer">
              <button
                type="button"
                className="ho-btn ho-btn-secondary"
                disabled={actionLoading}
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setIsEditModalOpen(false);
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                className="ho-btn ho-btn-outline"
                disabled={actionLoading}
                onClick={() => handleSaveHandover(false)}
              >
                Save Draft
              </button>

              <button
                type="button"
                className="ho-btn ho-btn-primary"
                disabled={actionLoading}
                onClick={() => handleSaveHandover(true)}
              >
                {actionLoading ? 'Saving...' : 'Submit Handover'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 7. WORKFLOW STATUS TRANSITION MODAL ── */}
      {isWorkflowModalOpen && selectedHandover && (
        <div className="ho-modal-overlay">
          <div className="ho-modal-box" style={{ maxWidth: '520px' }}>
            <div className="ho-modal-header">
              <h2>Update Status: {selectedHandover.handoverId}</h2>
              <button
                type="button"
                className="ho-modal-close"
                onClick={() => setIsWorkflowModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleWorkflowTransition}>
              <div className="ho-modal-body">
                <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Current Status</div>
                  <div style={{ marginTop: '0.2rem' }}>{getStatusBadge(selectedHandover.status)}</div>
                </div>

                <div className="ho-form-group">
                  <label className="ho-label">Target Workflow State *</label>
                  <select
                    className="ho-select"
                    value={workflowForm.targetStatus}
                    onChange={(e) => setWorkflowForm({ ...workflowForm, targetStatus: e.target.value })}
                    required
                  >
                    <option value="">-- Choose next state --</option>
                    {selectedHandover.status === 'Draft' && (
                      <option value="Submitted">Submit Handover for Review</option>
                    )}
                    {selectedHandover.status === 'Submitted' && (
                      <>
                        <option value="Under Review">Start Review (Under Review)</option>
                        <option value="Accepted">Accept Handover & Initialize PM/Finance</option>
                        <option value="Changes Requested">Request Changes</option>
                        <option value="Rejected">Reject Handover</option>
                      </>
                    )}
                    {selectedHandover.status === 'Under Review' && (
                      <>
                        <option value="Accepted">Accept Handover & Initialize PM/Finance</option>
                        <option value="Changes Requested">Request Changes</option>
                        <option value="Rejected">Reject Handover</option>
                      </>
                    )}
                    {selectedHandover.status === 'Changes Requested' && (
                      <>
                        <option value="Submitted">Resubmit Handover</option>
                        <option value="Draft">Revert to Draft</option>
                      </>
                    )}
                    {selectedHandover.status === 'Resubmitted' && (
                      <>
                        <option value="Under Review">Start Review (Under Review)</option>
                        <option value="Accepted">Accept Handover</option>
                        <option value="Changes Requested">Request Changes</option>
                      </>
                    )}
                    {selectedHandover.status === 'Accepted' && (
                      <option value="Completed">Mark Completed</option>
                    )}
                  </select>
                </div>

                {workflowForm.targetStatus === 'Accepted' && (
                  <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '0.75rem', borderRadius: '8px', color: '#047857', fontSize: '0.78rem' }}>
                    💡 <strong>Automatic Integration:</strong> Accepting this handover will verify or auto-generate an Active Project and Commercial Invoice in Finance!
                  </div>
                )}

                <div className="ho-form-group">
                  <label className="ho-label">
                    {workflowForm.targetStatus === 'Changes Requested' ? 'Reason / Requested Changes *' : 'Transition Notes (Optional)'}
                  </label>
                  <textarea
                    rows="3"
                    className="ho-textarea"
                    value={workflowForm.note}
                    onChange={(e) => setWorkflowForm({ ...workflowForm, note: e.target.value })}
                    placeholder={
                      workflowForm.targetStatus === 'Changes Requested'
                        ? 'Describe specifically what needs to be changed by BD...'
                        : 'Add optional internal handover transition notes...'
                    }
                    required={workflowForm.targetStatus === 'Changes Requested'}
                  />
                </div>
              </div>

              <div className="ho-modal-footer">
                <button
                  type="button"
                  className="ho-btn ho-btn-secondary"
                  disabled={actionLoading}
                  onClick={() => setIsWorkflowModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ho-btn ho-btn-primary"
                  disabled={actionLoading || !workflowForm.targetStatus}
                >
                  {actionLoading ? 'Updating...' : 'Confirm Status Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 8. HANDOVER DETAILS VIEW (Modal / Drawer) ── */}
      {isViewModalOpen && selectedHandover && (
        <div className="ho-modal-overlay">
          <div className="ho-modal-box" style={{ maxWidth: '820px' }}>
            <div className="ho-modal-header">
              <div>
                <h2>{selectedHandover.projectName}</h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '0.25rem' }}>
                  <span className="ho-id-badge">{selectedHandover.handoverId}</span>
                  {getStatusBadge(selectedHandover.status)}
                  <span style={{ fontSize: '0.76rem', color: '#64748b' }}>Created: {formatDate(selectedHandover.createdAt)}</span>
                </div>
              </div>
              <button
                type="button"
                className="ho-modal-close"
                onClick={() => setIsViewModalOpen(false)}
              >
                ✕
              </button>
            </div>

            {/* View Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', padding: '0 1.5rem' }}>
              {[
                { id: 'overview', label: 'Overview & Commercial' },
                { id: 'execution', label: 'Project & Finance' },
                { id: 'checklist', label: `Readiness Checklist (${checklistPercent}%)` },
                { id: 'timeline', label: 'Audit Timeline' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setViewTab(t.id)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    borderBottom: viewTab === t.id ? '2px solid #0284c7' : '2px solid transparent',
                    color: viewTab === t.id ? '#0284c7' : '#64748b',
                    fontWeight: 600,
                    fontSize: '0.82rem',
                    padding: '0.75rem 1rem',
                    cursor: 'pointer',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="ho-modal-body">
              {/* Tab 1: Overview & Commercial */}
              {viewTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="ho-form-section">
                    <div className="ho-form-section-title">Client & Deal Reference</div>
                    <div className="ho-form-grid">
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Client / Company</div>
                        <div style={{ fontWeight: 600 }}>{selectedHandover.client?.company || selectedHandover.client?.name || 'N/A'}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{selectedHandover.client?.email || ''}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Won Deal</div>
                        <div style={{ fontWeight: 600 }}>{selectedHandover.deal?.dealId || 'N/A'} - {selectedHandover.deal?.title || ''}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Value: {formatINR(selectedHandover.deal?.finalValue || selectedHandover.deal?.value)}</div>
                      </div>
                    </div>
                  </div>

                  <div className="ho-form-section">
                    <div className="ho-form-section-title">Commercial Values & Terms</div>
                    <div className="ho-form-grid">
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Final Commercial Value</div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0284c7' }}>{formatINR(selectedHandover.finalAmount)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Payment Terms</div>
                        <div style={{ fontWeight: 600 }}>{selectedHandover.paymentTerms || '—'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Advance Payment</div>
                        <div>{selectedHandover.advancePayment ? formatINR(selectedHandover.advancePayment) : 'None'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>PO Number</div>
                        <div>{selectedHandover.poNumber || 'Pending'}</div>
                      </div>
                    </div>
                  </div>

                  <div className="ho-form-section">
                    <div className="ho-form-section-title">Scope & Deliverables</div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Scope of Work</div>
                      <p style={{ margin: '0.25rem 0', fontSize: '0.82rem', whiteSpace: 'pre-wrap' }}>{selectedHandover.scopeOfWork || '—'}</p>
                    </div>
                    {selectedHandover.deliverables && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Agreed Deliverables</div>
                        <p style={{ margin: '0.25rem 0', fontSize: '0.82rem', whiteSpace: 'pre-wrap' }}>{selectedHandover.deliverables}</p>
                      </div>
                    )}
                    {selectedHandover.specialCommitments && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Client Commitments / SLAs</div>
                        <p style={{ margin: '0.25rem 0', fontSize: '0.82rem' }}>{selectedHandover.specialCommitments}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 2: Project & Finance Execution */}
              {viewTab === 'execution' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="ho-form-section">
                    <div className="ho-form-section-title">Stakeholder Ownership</div>
                    <div className="ho-form-grid">
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Project Manager</div>
                        <div style={{ fontWeight: 600 }}>{selectedHandover.projectManagerName || 'Unassigned'}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{selectedHandover.projectManager?.email || ''}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Finance Owner</div>
                        <div style={{ fontWeight: 600 }}>{selectedHandover.financeOwnerName || 'Unassigned'}</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{selectedHandover.financeOwner?.email || ''}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Expected Start Date</div>
                        <div>{formatDate(selectedHandover.startDate)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Target Delivery Date</div>
                        <div>{formatDate(selectedHandover.targetDeliveryDate)}</div>
                      </div>
                    </div>
                  </div>

                  <div className="ho-form-section">
                    <div className="ho-form-section-title">Active System Integrations</div>
                    <div className="ho-form-grid">
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginBottom: '0.25rem' }}>Project Management</div>
                        {selectedHandover.project ? (
                          <div className="ho-integration-badge ho-integration-active">
                            ✓ Project Linked: {selectedHandover.project?.name || 'Active'}
                          </div>
                        ) : (
                          <div className="ho-integration-badge ho-integration-pending">
                            Pending Handover Acceptance
                          </div>
                        )}
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginBottom: '0.25rem' }}>Finance & Invoicing</div>
                        {selectedHandover.invoice ? (
                          <div className="ho-integration-badge ho-integration-active">
                            ✓ Invoice Linked: {selectedHandover.invoice?.invoiceNumber || 'Created'}
                          </div>
                        ) : (
                          <div className="ho-integration-badge ho-integration-pending">
                            Pending Handover Acceptance
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="ho-form-section">
                    <div className="ho-form-section-title">Implementation Controls</div>
                    <div className="ho-form-grid">
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Dependencies</div>
                        <div>{selectedHandover.dependencies || 'None documented'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Identified Risks</div>
                        <div>{selectedHandover.risks || 'None documented'}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: Readiness Checklist */}
              {viewTab === 'checklist' && (
                <div className="ho-checklist-wrap">
                  <div className="ho-checklist-progress">
                    <span>Overall Handover Readiness</span>
                    <span>{checklistCount} of {checklistItems.length} Verified ({checklistPercent}%)</span>
                  </div>
                  <div className="ho-progress-bar-bg">
                    <div className="ho-progress-bar-fill" style={{ width: `${checklistPercent}%` }} />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {checklistItems.map((item) => {
                      const isChecked = Boolean(selectedHandover.readinessChecklist?.[item.key]);
                      return (
                        <div
                          key={item.key}
                          className={`ho-check-item ${isChecked ? 'checked' : ''}`}
                          onClick={() => handleToggleChecklist(item.key)}
                        >
                          <div className="ho-check-box">{isChecked ? '✓' : ''}</div>
                          <span style={{ fontWeight: isChecked ? 600 : 400 }}>{item.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tab 4: Audit Timeline */}
              {viewTab === 'timeline' && (
                <div className="ho-timeline">
                  {(!selectedHandover.history || selectedHandover.history.length === 0) ? (
                    <div style={{ color: '#94a3b8', fontSize: '0.82rem' }}>No history records yet.</div>
                  ) : (
                    selectedHandover.history.map((entry, idx) => (
                      <div key={idx} className="ho-timeline-item">
                        <div className="ho-timeline-dot" />
                        <div className="ho-timeline-action">{entry.action}</div>
                        <div className="ho-timeline-meta">
                          <span>By: {entry.performedByName || 'System'}</span>
                          <span>•</span>
                          <span>{formatDateTime(entry.timestamp)}</span>
                        </div>
                        {entry.note && <div className="ho-timeline-note">{entry.note}</div>}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="ho-modal-footer">
              <button
                type="button"
                className="ho-btn ho-btn-secondary"
                onClick={() => setIsViewModalOpen(false)}
              >
                Close
              </button>
              <button
                type="button"
                className="ho-btn ho-btn-primary"
                onClick={() => {
                  setIsViewModalOpen(false);
                  openWorkflowModal(selectedHandover);
                }}
              >
                Update Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 9. ARCHIVE CONFIRMATION MODAL ── */}
      {isArchiveModalOpen && selectedHandover && (
        <div className="ho-modal-overlay">
          <div className="ho-modal-box" style={{ maxWidth: '440px' }}>
            <div className="ho-modal-header">
              <h2>Archive Commercial Handover</h2>
              <button
                type="button"
                className="ho-modal-close"
                onClick={() => setIsArchiveModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="ho-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#334155', lineHeight: 1.5 }}>
                Are you sure you want to archive handover <strong>{selectedHandover.handoverId}</strong> ({selectedHandover.projectName})?
              </p>
              <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                Archiving will safely preserve the audit record while removing it from the active handover pipeline.
              </p>
            </div>
            <div className="ho-modal-footer">
              <button
                type="button"
                className="ho-btn ho-btn-secondary"
                disabled={actionLoading}
                onClick={() => setIsArchiveModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ho-btn ho-btn-danger"
                disabled={actionLoading}
                onClick={handleArchiveConfirm}
              >
                {actionLoading ? 'Archiving...' : 'Yes, Archive Handover'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
