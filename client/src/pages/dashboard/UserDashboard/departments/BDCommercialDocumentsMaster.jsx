import React, { useState, useEffect, useContext } from 'react';
import { AppContext } from '../../../../context/AppContext';
import apiClient from '../../../../services/apiClient';
import './BDCommercialDocumentsMaster.css';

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

export default function BDCommercialDocumentsMaster({ initialTab = 'all' }) {
  const { user } = useContext(AppContext) || {};

  // Active top-level tab: 'all' | 'proposals' | 'quotations' | 'archived'
  const [activeTab, setActiveTab] = useState(
    initialTab === 'proposals' ? 'proposals' : initialTab === 'quotations' ? 'quotations' : 'all'
  );

  // Listing state
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [totalRecords, setTotalRecords] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(4); // Default 4 records per page as required

  // Metrics state
  const [metrics, setMetrics] = useState({
    totalDocuments: 0,
    totalProposals: 0,
    totalQuotations: 0,
    draft: 0,
    sent: 0,
    pendingApproval: 0,
    underNegotiation: 0,
    accepted: 0,
    rejected: 0,
    expired: 0,
    pendingClientResponses: 0,
    activeValue: 0,
    proposalValue: 0,
    quotationValue: 0,
    archived: 0,
  });

  // Filter toolbar state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [clientFilter, setClientFilter] = useState('');
  const [leadFilter, setLeadFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [minValue, setMinValue] = useState('');
  const [maxValue, setMaxValue] = useState('');

  // Dropdown data sources
  const [clientsList, setClientsList] = useState([]);
  const [leadsList, setLeadsList] = useState([]);
  const [dealsList, setDealsList] = useState([]);
  const [proposalsList, setProposalsList] = useState([]);

  // Modals & Drawers state
  const [showProposalModal, setShowProposalModal] = useState(false);
  const [showQuotationModal, setShowQuotationModal] = useState(false);
  const [showManageDrawer, setShowManageDrawer] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [drawerTab, setDrawerTab] = useState('overview'); // overview, items, revisions, status, history, pdf
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    title: '',
    validUntil: '',
    notes: '',
    paymentTerms: '',
    deliveryTimeline: '',
    scopeOfWork: '',
  });
  const [showReviseModal, setShowReviseModal] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);

  // Form submitting state & toast
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', isError: false });

  // ── 1. Create Proposal Form State ──
  const defaultProposalForm = {
    title: '',
    entityType: 'lead', // 'lead' | 'client'
    lead: '',
    client: '',
    deal: '',
    proposalDate: new Date().toISOString().split('T')[0],
    validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    taxType: 'INTRA_STATE',
    discount: 0,
    scopeOfWork: '',
    deliverables: '',
    deliveryTimeline: '4-6 weeks',
    exclusions: 'Third-party cloud infrastructure licenses and domain fees',
    paymentTerms: '40% Advance on Kickoff, 30% Milestone 1, 30% Final Delivery & UAT Acceptance',
    termsAndConditions: 'Standard IT Services Agreement terms apply.',
    clientNotes: '',
    internalNotes: '',
    items: [
      { name: 'Enterprise Web Portal Development', description: 'Full-stack responsive web platform with admin dashboard and API integration', qty: 1, unit: 'Project', rate: 150000, discount: 0, taxRate: 18 }
    ],
  };
  const [proposalForm, setProposalForm] = useState(defaultProposalForm);

  // ── 2. Create Quotation Form State ──
  const defaultQuotationForm = {
    title: '',
    entityType: 'lead',
    lead: '',
    client: '',
    deal: '',
    parentProposal: '',
    proposalDate: new Date().toISOString().split('T')[0],
    validUntil: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    taxType: 'INTRA_STATE',
    discount: 0,
    paymentTerms: '50% Advance with PO, 50% upon deployment and client verification',
    deliveryTimeline: '2-3 weeks',
    termsAndConditions: 'Prices quoted are valid for 15 days from issue date.',
    clientNotes: '',
    internalNotes: '',
    items: [
      { name: 'Dedicated Cloud Infrastructure Provisioning', description: 'High-availability Kubernetes cluster, VPC network, and SSL certificates setup', qty: 1, unit: 'Setup', rate: 45000, discount: 0, taxRate: 18 }
    ],
  };
  const [quotationForm, setQuotationForm] = useState(defaultQuotationForm);

  // ── 3. Revision Form State ──
  const [revisionForm, setRevisionForm] = useState({
    reason: '',
    discount: 0,
    title: '',
    paymentTerms: '',
    scopeOfWork: '',
    validUntil: '',
    items: [],
  });

  // ── 4. Status Update State ──
  const [statusForm, setStatusForm] = useState({
    status: '',
    reason: '',
    notes: '',
  });

  // ── 5. Client Response State ──
  const [responseForm, setResponseForm] = useState({
    status: 'Accepted',
    contactPerson: '',
    reason: '',
    notes: '',
  });

  // Helper toast notification
  const showToast = (message, isError = false) => {
    setToast({ show: true, message, isError });
    setTimeout(() => setToast({ show: false, message: '', isError: false }), 4000);
  };

  // Sync internal tab changes with typeFilter
  useEffect(() => {
    if (activeTab === 'proposals') {
      setTypeFilter('Proposal');
    } else if (activeTab === 'quotations') {
      setTypeFilter('Quotation');
    } else {
      setTypeFilter('all');
    }
    setPage(1);
  }, [activeTab]);

  // Load initial dropdowns & support ?action=create
  useEffect(() => {
    fetchClients();
    fetchLeads();
    fetchDeals();
    fetchProposalsList();
    const qp = new URLSearchParams(window.location.search);
    if (qp.get('action') === 'create') {
      setShowProposalModal(true);
    }
  }, []);

  useEffect(() => {
    fetchMetrics();
    fetchDocuments();
  }, [activeTab, statusFilter, typeFilter, clientFilter, leadFilter, sortBy, page, limit]);

  // Fetch Metrics from MongoDB Atlas
  const fetchMetrics = async () => {
    try {
      const res = await apiClient.get('/bd/commercial-documents/metrics');
      if (res.data?.success && res.data.data) {
        setMetrics(res.data.data);
      }
    } catch (e) {
      console.warn('Failed to fetch commercial documents metrics:', e);
    }
  };

  // Fetch Documents with pagination and server-side filtering
  const fetchDocuments = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page,
        limit,
        isArchived: activeTab === 'archived' ? 'true' : 'false',
        documentType: typeFilter !== 'all' ? typeFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        client: clientFilter || undefined,
        lead: leadFilter || undefined,
        sortBy,
        search: search.trim() || undefined,
        minValue: minValue || undefined,
        maxValue: maxValue || undefined,
      };

      const res = await apiClient.get('/bd/commercial-documents', { params });
      if (res.data?.success) {
        const docs = Array.isArray(res.data.data) ? res.data.data : (res.data.data?.documents || []);
        setDocuments(docs);
        setTotalRecords(res.data.meta?.total ?? res.data.data?.total ?? docs.length);
      } else {
        setDocuments([]);
      }
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || 'Failed to load commercial documents from Atlas.');
    } finally {
      setLoading(false);
    }
  };

  const fetchClients = async () => {
    try {
      const res = await apiClient.get('/bd/clients', { params: { limit: 100 } });
      if (res.data?.success) setClientsList(Array.isArray(res.data.data) ? res.data.data : (res.data.data?.clients || []));
    } catch (e) { }
  };

  const fetchLeads = async () => {
    try {
      const res = await apiClient.get('/bd/leads', { params: { limit: 100 } });
      if (res.data?.success) setLeadsList(Array.isArray(res.data.data) ? res.data.data : (res.data.data?.leads || []));
    } catch (e) { }
  };

  const fetchDeals = async () => {
    try {
      const res = await apiClient.get('/bd/deals', { params: { limit: 100 } });
      if (res.data?.success) setDealsList(Array.isArray(res.data.data) ? res.data.data : (res.data.data?.deals || []));
    } catch (e) { }
  };

  const fetchProposalsList = async () => {
    try {
      const res = await apiClient.get('/bd/commercial-documents', { params: { documentType: 'Proposal', limit: 100 } });
      if (res.data?.success) {
        const list = Array.isArray(res.data.data) ? res.data.data : (res.data.data?.documents || []);
        setProposalsList(list);
      }
    } catch (e) { }
  };

  // Helper to open details drawer
  const openManageDrawer = async (doc, initialTabName = 'overview') => {
    try {
      const res = await apiClient.get(`/bd/commercial-documents/${doc._id}`);
      if (res.data?.success) {
        setSelectedDoc(res.data.data);
      } else {
        setSelectedDoc(doc);
      }
    } catch (e) {
      setSelectedDoc(doc);
    }
    setDrawerTab(initialTabName);
    setShowManageDrawer(true);
  };

  // Helper to open quick PDF preview
  const openPdfPreview = async (doc) => {
    try {
      const res = await apiClient.get(`/bd/commercial-documents/${doc._id}`);
      if (res.data?.success) {
        setSelectedDoc(res.data.data);
      } else {
        setSelectedDoc(doc);
      }
    } catch (e) {
      setSelectedDoc(doc);
    }
    setShowPdfModal(true);
  };

  // Calculate live financial summary for creation forms
  const computeFinancials = (items = [], discount = 0, taxType = 'INTRA_STATE') => {
    let subtotal = 0;
    let totalTax = 0;
    items.forEach((it) => {
      const q = Number(it.qty) || 1;
      const r = Number(it.rate) || 0;
      const d = Number(it.discount) || 0;
      const lineBase = Math.max(0, q * r - d);
      const taxRate = Number(it.taxRate) || 0;
      const tAmt = (lineBase * taxRate) / 100;
      subtotal += lineBase;
      totalTax += tAmt;
    });

    const disc = Number(discount) || 0;
    const taxable = Math.max(0, subtotal - disc);
    const grandTotal = Math.max(0, taxable + totalTax);

    return {
      subtotal: Math.round(subtotal),
      taxable: Math.round(taxable),
      totalTax: Math.round(totalTax),
      cgst: taxType === 'INTER_STATE' ? 0 : Math.round(totalTax / 2),
      sgst: taxType === 'INTER_STATE' ? 0 : Math.round(totalTax / 2),
      igst: taxType === 'INTER_STATE' ? Math.round(totalTax) : 0,
      grandTotal: Math.round(grandTotal),
    };
  };

  // ── Handle Proposal Submission ──
  const handleProposalSubmit = async (e, saveStatus = 'Draft') => {
    if (e) e.preventDefault();
    if (!proposalForm.title?.trim()) {
      return showToast('Proposal Title is required', true);
    }
    if (proposalForm.entityType === 'lead' && !proposalForm.lead) {
      return showToast('Please select a Lead for this Proposal', true);
    }
    if (proposalForm.entityType === 'client' && !proposalForm.client) {
      return showToast('Please select a Client for this Proposal', true);
    }

    setSubmitting(true);
    try {
      const payload = {
        documentType: 'Proposal',
        title: proposalForm.title.trim(),
        lead: proposalForm.entityType === 'lead' ? proposalForm.lead : null,
        client: proposalForm.entityType === 'client' ? proposalForm.client : null,
        deal: proposalForm.deal || null,
        proposalDate: proposalForm.proposalDate,
        validUntil: proposalForm.validUntil,
        taxType: proposalForm.taxType,
        discount: Number(proposalForm.discount) || 0,
        commercialTerms: {
          scopeOfWork: proposalForm.scopeOfWork,
          deliverables: proposalForm.deliverables,
          deliveryTimeline: proposalForm.deliveryTimeline,
          exclusions: proposalForm.exclusions,
          paymentTerms: proposalForm.paymentTerms,
          termsAndConditions: proposalForm.termsAndConditions,
          clientNotes: proposalForm.clientNotes,
          internalNotes: proposalForm.internalNotes,
        },
        items: proposalForm.items,
        status: saveStatus,
      };

      const res = await apiClient.post('/bd/commercial-documents', payload);
      if (res.data?.success) {
        showToast(`Proposal ${res.data.data?.proposalNumber || ''} created successfully!`);
        setShowProposalModal(false);
        setProposalForm(defaultProposalForm);
        fetchDocuments();
        fetchMetrics();
        fetchProposalsList();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create proposal', true);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Handle Quotation Submission ──
  const handleQuotationSubmit = async (e, saveStatus = 'Draft') => {
    if (e) e.preventDefault();
    if (!quotationForm.title?.trim()) {
      return showToast('Quotation Title is required', true);
    }
    if (quotationForm.entityType === 'lead' && !quotationForm.lead) {
      return showToast('Please select a Lead for this Quotation', true);
    }
    if (quotationForm.entityType === 'client' && !quotationForm.client) {
      return showToast('Please select a Client for this Quotation', true);
    }

    setSubmitting(true);
    try {
      const payload = {
        documentType: 'Quotation',
        title: quotationForm.title.trim(),
        lead: quotationForm.entityType === 'lead' ? quotationForm.lead : null,
        client: quotationForm.entityType === 'client' ? quotationForm.client : null,
        deal: quotationForm.deal || null,
        parentProposal: quotationForm.parentProposal || null,
        proposalDate: quotationForm.proposalDate,
        validUntil: quotationForm.validUntil,
        taxType: quotationForm.taxType,
        discount: Number(quotationForm.discount) || 0,
        commercialTerms: {
          paymentTerms: quotationForm.paymentTerms,
          deliveryTimeline: quotationForm.deliveryTimeline,
          termsAndConditions: quotationForm.termsAndConditions,
          clientNotes: quotationForm.clientNotes,
          internalNotes: quotationForm.internalNotes,
        },
        items: quotationForm.items,
        status: saveStatus,
      };

      const res = await apiClient.post('/bd/commercial-documents', payload);
      if (res.data?.success) {
        showToast(`Quotation ${res.data.data?.proposalNumber || ''} created successfully!`);
        setShowQuotationModal(false);
        setQuotationForm(defaultQuotationForm);
        fetchDocuments();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create quotation', true);
    } finally {
      setSubmitting(false);
    }
  };

  // When a Parent Proposal is selected in Quotation modal, prefill client/lead and line items
  const handleParentProposalSelect = (propId) => {
    setQuotationForm((prev) => ({ ...prev, parentProposal: propId }));
    if (!propId) return;

    const matched = proposalsList.find((p) => String(p._id) === String(propId));
    if (matched) {
      setQuotationForm((prev) => ({
        ...prev,
        title: `Quotation for ${matched.title}`,
        entityType: matched.client ? 'client' : 'lead',
        client: matched.client?._id || matched.client || '',
        lead: matched.lead?._id || matched.lead || '',
        deal: matched.deal?._id || matched.deal || prev.deal,
        items: matched.items && matched.items.length > 0 ? matched.items : prev.items,
        discount: matched.discount || 0,
        paymentTerms: matched.commercialTerms?.paymentTerms || prev.paymentTerms,
      }));
      showToast(`Prefilled commercial scope from Proposal ${matched.proposalNumber}`);
    }
  };

  // ── Handle Revision Submission ──
  const handleRevisionSubmit = async (e) => {
    e.preventDefault();
    if (!revisionForm.reason?.trim()) {
      return showToast('Please enter a revision reason', true);
    }
    setSubmitting(true);
    try {
      const res = await apiClient.post(`/bd/commercial-documents/${selectedDoc._id}/revise`, {
        reason: revisionForm.reason.trim(),
        title: revisionForm.title || selectedDoc.title,
        discount: Number(revisionForm.discount) || 0,
        items: revisionForm.items,
        paymentTerms: revisionForm.paymentTerms,
        scopeOfWork: revisionForm.scopeOfWork,
        validUntil: revisionForm.validUntil,
        status: 'Draft',
      });
      if (res.data?.success) {
        showToast(`Revision v${res.data.data?.version} created successfully!`);
        setSelectedDoc(res.data.data);
        setShowReviseModal(false);
        fetchDocuments();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create revision', true);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Handle Status Transition ──
  const handleStatusChange = async (newStatus) => {
    if (!selectedDoc) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post(`/bd/commercial-documents/${selectedDoc._id}/status`, {
        status: newStatus,
        reason: statusForm.reason || `Status updated to ${newStatus}`,
        notes: statusForm.notes,
      });
      if (res.data?.success) {
        showToast(`Document status updated to ${newStatus}`);
        setSelectedDoc(res.data.data);
        fetchDocuments();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update status', true);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Handle Client Response Recording ──
  const handleRecordClientResponse = async (e) => {
    if (e) e.preventDefault();
    if (!selectedDoc) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post(`/bd/commercial-documents/${selectedDoc._id}/client-response`, {
        status: responseForm.status,
        contactPerson: responseForm.contactPerson,
        reason: responseForm.reason,
        notes: responseForm.notes,
      });
      if (res.data?.success) {
        showToast(`Client response (${responseForm.status}) saved successfully!`);
        setSelectedDoc(res.data.data);
        fetchDocuments();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to record response', true);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Duplicate Document ──
  const handleDuplicate = async () => {
    if (!selectedDoc) return;
    if (!window.confirm(`Duplicate ${selectedDoc.documentType} "${selectedDoc.proposalNumber}"? A new draft will be generated.`)) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post(`/bd/commercial-documents/${selectedDoc._id}/duplicate`);
      if (res.data?.success) {
        showToast(`Duplicated into new document: ${res.data.data?.proposalNumber}`);
        setSelectedDoc(res.data.data);
        fetchDocuments();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to duplicate document', true);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Convert to Invoice ──
  const handleConvertToInvoice = async () => {
    if (!selectedDoc) return;
    if (!window.confirm(`Convert ${selectedDoc.proposalNumber} into a live Finance Invoice in MongoDB Atlas?`)) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post(`/bd/commercial-documents/${selectedDoc._id}/convert-to-invoice`);
      if (res.data?.success) {
        const updatedDoc = res.data.data;
        const invNum = updatedDoc?.convertedInvoice?.invoiceNumber;
        showToast(invNum ? `Converted to live Finance Invoice ${invNum}!` : 'Document converted to Finance Invoice!');
        setSelectedDoc(updatedDoc);
        fetchDocuments();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to convert document', true);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Edit Document Metadata ──
  const openEditModal = () => {
    if (!selectedDoc) return;
    setEditForm({
      title: selectedDoc.title || '',
      validUntil: selectedDoc.validUntil ? new Date(selectedDoc.validUntil).toISOString().split('T')[0] : '',
      notes: selectedDoc.notes || '',
      paymentTerms: selectedDoc.commercialTerms?.paymentTerms || '',
      deliveryTimeline: selectedDoc.commercialTerms?.deliveryTimeline || '',
      scopeOfWork: selectedDoc.commercialTerms?.scopeOfWork || '',
    });
    setShowEditModal(true);
  };

  const handleUpdateDocument = async (e) => {
    e.preventDefault();
    if (!selectedDoc) return;
    setSubmitting(true);
    try {
      const res = await apiClient.put(`/bd/commercial-documents/${selectedDoc._id}`, {
        title: editForm.title,
        validUntil: editForm.validUntil || undefined,
        notes: editForm.notes,
        commercialTerms: {
          ...(selectedDoc.commercialTerms || {}),
          paymentTerms: editForm.paymentTerms,
          deliveryTimeline: editForm.deliveryTimeline,
          scopeOfWork: editForm.scopeOfWork,
        },
      });
      if (res.data?.success) {
        showToast(`Document ${selectedDoc.proposalNumber} updated!`);
        setSelectedDoc(res.data.data);
        setShowEditModal(false);
        fetchDocuments();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update document', true);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Archive / Delete Document ──
  const handleDeleteDocument = async (permanent = false) => {
    if (!selectedDoc) return;
    const actionText = permanent ? 'permanently DELETE' : 'archive';
    if (!window.confirm(`Are you sure you want to ${actionText} document ${selectedDoc.proposalNumber}?`)) return;

    setSubmitting(true);
    try {
      const res = await apiClient.delete(`/bd/commercial-documents/${selectedDoc._id}`, {
        params: { permanent: permanent ? 'true' : 'false' }
      });
      if (res.data?.success) {
        showToast(`Document ${selectedDoc.proposalNumber} ${permanent ? 'deleted' : 'archived'} successfully`);
        setShowManageDrawer(false);
        setSelectedDoc(null);
        fetchDocuments();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete/archive document', true);
    } finally {
      setSubmitting(false);
    }
  };

  // Open Revision modal prefilled with current doc state
  const openReviseModal = () => {
    if (!selectedDoc) return;
    setRevisionForm({
      reason: '',
      title: selectedDoc.title,
      discount: selectedDoc.discount || 0,
      paymentTerms: selectedDoc.commercialTerms?.paymentTerms || '',
      scopeOfWork: selectedDoc.commercialTerms?.scopeOfWork || '',
      validUntil: selectedDoc.validUntil ? new Date(selectedDoc.validUntil).toISOString().split('T')[0] : '',
      items: selectedDoc.items && selectedDoc.items.length > 0
        ? selectedDoc.items.map((it) => ({ ...it }))
        : [{ name: '', description: '', qty: 1, unit: 'Unit', rate: 0, discount: 0, taxRate: 18 }],
    });
    setShowReviseModal(true);
  };

  // Reset Filters
  const handleResetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setTypeFilter(activeTab === 'proposals' ? 'Proposal' : activeTab === 'quotations' ? 'Quotation' : 'all');
    setClientFilter('');
    setLeadFilter('');
    setSortBy('newest');
    setMinValue('');
    setMaxValue('');
    setPage(1);
  };

  // Quick filter by KPI card click
  const handleKpiClick = (type, status = 'all') => {
    if (type === 'proposals') {
      setActiveTab('proposals');
      setStatusFilter('all');
    } else if (type === 'quotations') {
      setActiveTab('quotations');
      setStatusFilter('all');
    } else if (type === 'archived') {
      setActiveTab('archived');
      setStatusFilter('all');
    } else {
      setActiveTab('all');
      setStatusFilter(status);
    }
  };

  return (
    <div className="bcd-workspace">
      {/* Toast Alert */}
      {toast.show && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          zIndex: 9999,
          background: toast.isError ? '#ef4444' : '#10b981',
          color: '#ffffff',
          padding: '0.75rem 1.25rem',
          borderRadius: '8px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          fontWeight: 600,
          fontSize: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          animation: 'bcdFadeIn 0.2s ease',
        }}>
          {toast.isError ? '⚠️' : '✓'} {toast.message}
        </div>
      )}

      {/* ── Page Header ── */}
      <div className="bcd-header">
        <div className="bcd-header-left">
          <h2>
            <span>📄</span> Commercial Documents
          </h2>
          <p>Unified Proposals & Quotations Management, Scope Revisions, Financial Breakdown & Client Approvals</p>
        </div>
        <div className="bcd-header-actions">
          <button className="bcd-btn bcd-btn-secondary" onClick={() => { fetchMetrics(); fetchDocuments(); }} disabled={loading}>
            🔄 Refresh
          </button>
          <button className="bcd-btn bcd-btn-proposal" onClick={() => setShowProposalModal(true)}>
            + New Proposal
          </button>
          <button className="bcd-btn bcd-btn-quote" onClick={() => setShowQuotationModal(true)}>
            + New Quotation
          </button>
        </div>
      </div>

      {/* ── Top Internal Workspace Tabs ── */}
      <div className="bcd-tabs-bar">
        <button
          className={`bcd-tab-btn ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => setActiveTab('all')}
        >
          📂 All Documents
          <span className="bcd-tab-pill">{metrics.totalDocuments}</span>
        </button>
        <button
          className={`bcd-tab-btn ${activeTab === 'proposals' ? 'active' : ''}`}
          onClick={() => setActiveTab('proposals')}
        >
          📑 Proposals
          <span className="bcd-tab-pill">{metrics.totalProposals}</span>
        </button>
        <button
          className={`bcd-tab-btn ${activeTab === 'quotations' ? 'active' : ''}`}
          onClick={() => setActiveTab('quotations')}
        >
          🏷️ Quotations
          <span className="bcd-tab-pill">{metrics.totalQuotations}</span>
        </button>
        <button
          className={`bcd-tab-btn ${activeTab === 'archived' ? 'active' : ''}`}
          onClick={() => setActiveTab('archived')}
        >
          🗄️ Archived
          <span className="bcd-tab-pill">{metrics.archived}</span>
        </button>
      </div>

      {/* ── Dynamic KPI Cards (12 Metrics) ── */}
      <div className="bcd-kpi-grid">
        <div
          className={`bcd-kpi-card theme-total ${activeTab === 'all' && statusFilter === 'all' ? 'active' : ''}`}
          onClick={() => handleKpiClick('all', 'all')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Total Documents</span>
            <span style={{ fontSize: '1.1rem' }}>📁</span>
          </div>
          <div className="bcd-kpi-val">{metrics.totalDocuments}</div>
          <div className="bcd-kpi-sub">Active commercial files</div>
        </div>

        <div
          className={`bcd-kpi-card theme-proposals ${activeTab === 'proposals' ? 'active' : ''}`}
          onClick={() => handleKpiClick('proposals')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Proposals</span>
            <span style={{ fontSize: '1.1rem' }}>📑</span>
          </div>
          <div className="bcd-kpi-val">{metrics.totalProposals}</div>
          <div className="bcd-kpi-sub">{formatINR(metrics.proposalValue)} quoted</div>
        </div>

        <div
          className={`bcd-kpi-card theme-quotations ${activeTab === 'quotations' ? 'active' : ''}`}
          onClick={() => handleKpiClick('quotations')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Quotations</span>
            <span style={{ fontSize: '1.1rem' }}>🏷️</span>
          </div>
          <div className="bcd-kpi-val">{metrics.totalQuotations}</div>
          <div className="bcd-kpi-sub">{formatINR(metrics.quotationValue)} quoted</div>
        </div>

        <div
          className={`bcd-kpi-card theme-draft ${statusFilter === 'Draft' ? 'active' : ''}`}
          onClick={() => handleKpiClick('all', 'Draft')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Draft</span>
            <span style={{ fontSize: '1.1rem' }}>📝</span>
          </div>
          <div className="bcd-kpi-val">{metrics.draft}</div>
          <div className="bcd-kpi-sub">In preparation</div>
        </div>

        <div
          className={`bcd-kpi-card theme-sent ${statusFilter === 'Sent' ? 'active' : ''}`}
          onClick={() => handleKpiClick('all', 'Sent')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Sent to Client</span>
            <span style={{ fontSize: '1.1rem' }}>📤</span>
          </div>
          <div className="bcd-kpi-val">{metrics.sent}</div>
          <div className="bcd-kpi-sub">Awaiting response</div>
        </div>

        <div
          className={`bcd-kpi-card theme-pending ${statusFilter === 'Pending Approval' ? 'active' : ''}`}
          onClick={() => handleKpiClick('all', 'Pending Approval')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Pending Review</span>
            <span style={{ fontSize: '1.1rem' }}>⏳</span>
          </div>
          <div className="bcd-kpi-val">{metrics.pendingApproval}</div>
          <div className="bcd-kpi-sub">Review or approval</div>
        </div>

        <div
          className={`bcd-kpi-card theme-negotiation ${statusFilter === 'Negotiation' ? 'active' : ''}`}
          onClick={() => handleKpiClick('all', 'Negotiation')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Negotiation</span>
            <span style={{ fontSize: '1.1rem' }}>💬</span>
          </div>
          <div className="bcd-kpi-val">{metrics.underNegotiation}</div>
          <div className="bcd-kpi-sub">Revisions & discounts</div>
        </div>

        <div
          className={`bcd-kpi-card theme-accepted ${statusFilter === 'Accepted' ? 'active' : ''}`}
          onClick={() => handleKpiClick('all', 'Accepted')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Accepted / Won</span>
            <span style={{ fontSize: '1.1rem' }}>✅</span>
          </div>
          <div className="bcd-kpi-val">{metrics.accepted}</div>
          <div className="bcd-kpi-sub">Client confirmed</div>
        </div>

        <div
          className={`bcd-kpi-card theme-rejected ${statusFilter === 'Rejected' ? 'active' : ''}`}
          onClick={() => handleKpiClick('all', 'Rejected')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Rejected</span>
            <span style={{ fontSize: '1.1rem' }}>❌</span>
          </div>
          <div className="bcd-kpi-val">{metrics.rejected}</div>
          <div className="bcd-kpi-sub">Declined by client</div>
        </div>

        <div
          className={`bcd-kpi-card theme-expired ${statusFilter === 'Expired' ? 'active' : ''}`}
          onClick={() => handleKpiClick('all', 'Expired')}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Expired</span>
            <span style={{ fontSize: '1.1rem' }}>⏰</span>
          </div>
          <div className="bcd-kpi-val">{metrics.expired}</div>
          <div className="bcd-kpi-sub">Past validity date</div>
        </div>

        <div
          className="bcd-kpi-card theme-val"
          style={{ gridColumn: 'span 2' }}
        >
          <div className="bcd-kpi-header">
            <span className="bcd-kpi-title">Total Active Pipeline Value</span>
            <span style={{ fontSize: '1.1rem' }}>💰</span>
          </div>
          <div className="bcd-kpi-val" style={{ color: '#047857' }}>
            {formatINR(metrics.activeValue)}
          </div>
          <div className="bcd-kpi-sub">
            <span>Prop: {formatINR(metrics.proposalValue)}</span>
            <span>•</span>
            <span>Quot: {formatINR(metrics.quotationValue)}</span>
          </div>
        </div>
      </div>

      {/* ── Search & Filter Toolbar ── */}
      <div className="bcd-toolbar">
        <div className="bcd-toolbar-row">
          <div className="bcd-search-box">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
            <input
              type="text"
              className="bcd-input"
              placeholder="Search document #, title, client company, contact..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchDocuments()}
            />
          </div>

          {activeTab === 'all' && (
            <select
              className="bcd-select"
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            >
              <option value="all">All Document Types</option>
              <option value="Proposal">Proposals Only</option>
              <option value="Quotation">Quotations Only</option>
            </select>
          )}

          <select
            className="bcd-select"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          >
            <option value="all">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Sent">Sent</option>
            <option value="Pending Approval">Pending Approval / Review</option>
            <option value="Negotiation">Negotiation / Revision Req</option>
            <option value="Accepted">Accepted / Won</option>
            <option value="Rejected">Rejected / Declined</option>
            <option value="Expired">Expired</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            className="bcd-select"
            value={clientFilter}
            onChange={(e) => { setClientFilter(e.target.value); setPage(1); }}
          >
            <option value="">Filter by Client (All)</option>
            {clientsList.map((c) => (
              <option key={c._id} value={c._id}>{c.company || c.name} ({c.clientCode || 'Client'})</option>
            ))}
          </select>

          <select
            className="bcd-select"
            value={leadFilter}
            onChange={(e) => { setLeadFilter(e.target.value); setPage(1); }}
          >
            <option value="">Filter by Lead (All)</option>
            {leadsList.map((l) => (
              <option key={l._id} value={l._id}>{l.company || l.name} ({l.leadCode || 'Lead'})</option>
            ))}
          </select>

          <select
            className="bcd-select"
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
          >
            <option value="newest">Sort: Newest First</option>
            <option value="oldest">Sort: Oldest First</option>
            <option value="value_high">Sort: Highest Value</option>
            <option value="value_low">Sort: Lowest Value</option>
            <option value="validUntil">Sort: Validity / Expiry Date</option>
            <option value="updated">Sort: Recently Updated</option>
          </select>

          <input
            type="number"
            min="0"
            placeholder="Min Value ₹"
            value={minValue}
            onChange={(e) => { setMinValue(e.target.value); setPage(1); }}
            style={{ width: '115px', padding: '0.45rem 0.6rem', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.82rem' }}
          />
          <input
            type="number"
            min="0"
            placeholder="Max Value ₹"
            value={maxValue}
            onChange={(e) => { setMaxValue(e.target.value); setPage(1); }}
            style={{ width: '115px', padding: '0.45rem 0.6rem', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.82rem' }}
          />

          <button className="bcd-btn bcd-btn-secondary bcd-btn-sm" onClick={handleResetFilters}>
            Reset Filters
          </button>
        </div>
      </div>

      {/* ── Table Card ── */}
      <div className="bcd-table-card">
        {loading ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
            <div style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>⏳</div>
            Loading commercial documents from MongoDB Atlas...
          </div>
        ) : error ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: '#dc2626' }}>
            <p><strong>Error loading records:</strong> {error}</p>
            <button className="bcd-btn bcd-btn-secondary" onClick={fetchDocuments} style={{ marginTop: '0.5rem' }}>
              Retry Loading
            </button>
          </div>
        ) : documents.length === 0 ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#64748b' }}>
            <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📄</div>
            <h4 style={{ margin: '0 0 0.35rem 0', color: '#1e293b', fontSize: '1.05rem' }}>No commercial documents found</h4>
            <p style={{ margin: 0, fontSize: '0.85rem' }}>
              {search || statusFilter !== 'all' || clientFilter || leadFilter
                ? 'Try adjusting your search criteria or resetting filters.'
                : 'Create your first Proposal or Quotation using the buttons above.'}
            </p>
          </div>
        ) : (
          <div className="bcd-table-wrapper">
            <table className="bcd-table">
              <thead>
                <tr>
                  <th style={{ width: '130px' }}>Doc #</th>
                  <th style={{ minWidth: '180px' }}>Title & Scope</th>
                  <th style={{ width: '100px' }}>Type</th>
                  <th style={{ minWidth: '160px' }}>Client / Lead</th>
                  <th style={{ width: '80px' }}>Ver</th>
                  <th style={{ width: '120px' }}>Total (INR)</th>
                  <th style={{ width: '120px' }}>Owner</th>
                  <th style={{ width: '105px' }}>Date</th>
                  <th style={{ width: '105px' }}>Valid Until</th>
                  <th style={{ width: '115px' }}>Status</th>
                  <th style={{ width: '200px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => {
                  const isProposal = doc.documentType === 'Proposal';
                  const isExpired = doc.status === 'Expired' || (doc.validUntil && new Date(doc.validUntil) < new Date() && !['Accepted', 'Converted to Invoice', 'Cancelled'].includes(doc.status));

                  return (
                    <tr key={doc._id}>
                      {/* Doc # */}
                      <td>
                        <span style={{ fontWeight: 750, color: '#1e293b', fontFamily: 'monospace', fontSize: '0.85rem' }}>
                          {doc.proposalNumber}
                        </span>
                      </td>

                      {/* Title */}
                      <td>
                        <div style={{ fontWeight: 650, color: '#0f172a' }}>{doc.title || 'Untitled Document'}</div>
                        <div style={{ fontSize: '0.725rem', color: '#64748b', marginTop: '0.1rem' }}>
                          {doc.items?.length || 0} line item(s) • Tax: {doc.taxType === 'INTER_STATE' ? 'IGST' : 'CGST+SGST'}
                          {doc.parentProposal && (
                            <span style={{ marginLeft: '0.35rem', color: '#7c3aed', fontWeight: 600 }}>
                              🔗 Linked to Proposal
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Document Type */}
                      <td>
                        <span className={`bcd-badge ${isProposal ? 'bcd-badge-proposal' : 'bcd-badge-quotation'}`}>
                          {isProposal ? '📑 Proposal' : '🏷️ Quotation'}
                        </span>
                      </td>

                      {/* Client / Lead */}
                      <td>
                        <div style={{ fontWeight: 600, color: '#1e293b' }}>
                          {doc.clientCompany || doc.clientName || doc.client?.company || doc.lead?.company || 'Direct Client'}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          {doc.client ? `Client: ${doc.client.clientCode || doc.client.name}` : doc.lead ? `Lead: ${doc.lead.leadCode || doc.lead.name}` : doc.clientEmail || '—'}
                        </div>
                      </td>

                      {/* Version */}
                      <td>
                        <span className="bcd-version-chip">v{doc.version || 1}</span>
                      </td>

                      {/* Total Value */}
                      <td>
                        <div style={{ fontWeight: 750, color: '#0f172a' }}>{formatINR(doc.total)}</div>
                        <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Tax: {formatINR(doc.tax)}</div>
                      </td>

                      {/* Owner */}
                      <td>
                        <span style={{ fontSize: '0.775rem', color: '#475569' }}>
                          {doc.createdBy?.firstName ? `${doc.createdBy.firstName} ${doc.createdBy.lastName || ''}`.trim() : (doc.createdByName || 'Sales Team')}
                        </span>
                      </td>

                      {/* Issue Date */}
                      <td>
                        <span style={{ fontSize: '0.775rem', color: '#64748b' }}>
                          {formatDate(doc.proposalDate || doc.createdAt)}
                        </span>
                      </td>

                      {/* Valid Until */}
                      <td>
                        <span style={{
                          fontSize: '0.775rem',
                          fontWeight: isExpired ? 700 : 500,
                          color: isExpired ? '#dc2626' : '#475569',
                        }}>
                          {formatDate(doc.validUntil)}
                        </span>
                      </td>

                      {/* Status */}
                      <td>
                        <span className={`bcd-badge ${doc.status === 'Draft' ? 'bcd-badge-draft' :
                            doc.status === 'Sent' ? 'bcd-badge-sent' :
                              doc.status === 'Pending Approval' || doc.status === 'Under Review' ? 'bcd-badge-pending' :
                                doc.status === 'Negotiation' || doc.status === 'Under Negotiation' || doc.status === 'Revision Requested' ? 'bcd-badge-negotiation' :
                                  doc.status === 'Accepted' || doc.status === 'Approved' || doc.status === 'Converted to Invoice' || doc.status === 'Won' ? 'bcd-badge-accepted' :
                                    doc.status === 'Rejected' || doc.status === 'Declined' ? 'bcd-badge-rejected' :
                                      doc.status === 'Expired' ? 'bcd-badge-expired' : 'bcd-badge-cancelled'
                          }`}>
                          {doc.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center' }}>
                          <button
                            className="bcd-btn bcd-btn-primary bcd-btn-sm"
                            onClick={() => openManageDrawer(doc, 'overview')}
                          >
                            Manage Document
                          </button>
                          <button
                            className="bcd-btn bcd-btn-secondary bcd-btn-sm"
                            onClick={() => openPdfPreview(doc)}
                            title="Preview Branded PDF"
                          >
                            📄 PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Table Pagination ── */}
        <div className="bcd-pagination">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
            <div>
              Showing <strong>{documents.length}</strong> of <strong>{totalRecords}</strong> documents
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: '#64748b' }}>
              <span>Per page:</span>
              <select
                className="bcd-select"
                style={{ padding: '0.2rem 0.5rem', height: '28px', fontSize: '0.8rem', minWidth: '80px' }}
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={4}>4 (Default)</option>
                <option value={8}>8</option>
                <option value={12}>12</option>
                <option value={20}>20</option>
              </select>
            </label>
          </div>
          <div className="bcd-page-btns">
            <button
              className="bcd-btn bcd-btn-secondary bcd-btn-sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ◀ Previous
            </button>
            <span style={{ padding: '0 0.5rem', fontWeight: 600, fontSize: '0.825rem' }}>
              Page {page} of {Math.ceil(totalRecords / limit) || 1}
            </span>
            <button
              className="bcd-btn bcd-btn-secondary bcd-btn-sm"
              disabled={documents.length < limit || page * limit >= totalRecords}
              onClick={() => setPage((p) => p + 1)}
            >
              Next ▶
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          MODAL 1: CREATE PROPOSAL (Full Workflow)
          ========================================================================= */}
      {showProposalModal && (
        <div className="bcd-modal-overlay">
          <div className="bcd-modal" style={{ maxWidth: '920px' }}>
            <div className="bcd-modal-header">
              <h3>📑 Create New Commercial Proposal</h3>
              <button className="bcd-modal-close" onClick={() => setShowProposalModal(false)}>✕</button>
            </div>
            <form onSubmit={(e) => handleProposalSubmit(e, 'Draft')}>
              <div className="bcd-modal-body">
                {/* Basic Details */}
                <div className="bcd-form-grid">
                  <div className="bcd-form-group col-span-2">
                    <label className="bcd-label">Proposal Title <span className="req">*</span></label>
                    <input
                      type="text"
                      className="bcd-input"
                      placeholder="e.g. Enterprise Cloud ERP & SaaS Implementation (Phase 1)"
                      value={proposalForm.title}
                      onChange={(e) => setProposalForm({ ...proposalForm, title: e.target.value })}
                      required
                    />
                  </div>

                  <div className="bcd-form-group">
                    <label className="bcd-label">Entity Association <span className="req">*</span></label>
                    <select
                      className="bcd-select"
                      value={proposalForm.entityType}
                      onChange={(e) => setProposalForm({ ...proposalForm, entityType: e.target.value, lead: '', client: '' })}
                    >
                      <option value="lead">Sales Lead</option>
                      <option value="client">Existing Client</option>
                    </select>
                  </div>

                  {proposalForm.entityType === 'lead' ? (
                    <div className="bcd-form-group">
                      <label className="bcd-label">Select Lead <span className="req">*</span></label>
                      <select
                        className="bcd-select"
                        value={proposalForm.lead}
                        onChange={(e) => setProposalForm({ ...proposalForm, lead: e.target.value })}
                        required
                      >
                        <option value="">-- Choose Sales Lead --</option>
                        {leadsList.map((l) => (
                          <option key={l._id} value={l._id}>{l.company || l.name} ({l.leadCode})</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="bcd-form-group">
                      <label className="bcd-label">Select Client <span className="req">*</span></label>
                      <select
                        className="bcd-select"
                        value={proposalForm.client}
                        onChange={(e) => setProposalForm({ ...proposalForm, client: e.target.value })}
                        required
                      >
                        <option value="">-- Choose Client --</option>
                        {clientsList.map((c) => (
                          <option key={c._id} value={c._id}>{c.company || c.name} ({c.clientCode})</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="bcd-form-group">
                    <label className="bcd-label">Related Deal / Opportunity</label>
                    <select
                      className="bcd-select"
                      value={proposalForm.deal}
                      onChange={(e) => setProposalForm({ ...proposalForm, deal: e.target.value })}
                    >
                      <option value="">-- None / Optional --</option>
                      {dealsList.map((d) => (
                        <option key={d._id} value={d._id}>{d.title} (₹{d.value || d.dealValue || 0})</option>
                      ))}
                    </select>
                  </div>

                  <div className="bcd-form-group">
                    <label className="bcd-label">Proposal Date</label>
                    <input
                      type="date"
                      className="bcd-input"
                      value={proposalForm.proposalDate}
                      onChange={(e) => setProposalForm({ ...proposalForm, proposalDate: e.target.value })}
                    />
                  </div>

                  <div className="bcd-form-group">
                    <label className="bcd-label">Validity / Expiry Date</label>
                    <input
                      type="date"
                      className="bcd-input"
                      value={proposalForm.validUntil}
                      onChange={(e) => setProposalForm({ ...proposalForm, validUntil: e.target.value })}
                    />
                  </div>

                  <div className="bcd-form-group">
                    <label className="bcd-label">Tax Allocation</label>
                    <select
                      className="bcd-select"
                      value={proposalForm.taxType}
                      onChange={(e) => setProposalForm({ ...proposalForm, taxType: e.target.value })}
                    >
                      <option value="INTRA_STATE">Intra-State (CGST 9% + SGST 9%)</option>
                      <option value="INTER_STATE">Inter-State (IGST 18%)</option>
                    </select>
                  </div>
                </div>

                {/* Scope & Delivery */}
                <div className="bcd-form-grid">
                  <div className="bcd-form-group col-span-2">
                    <label className="bcd-label">Scope of Work</label>
                    <textarea
                      className="bcd-textarea"
                      placeholder="Outline project scope, architecture, core features..."
                      value={proposalForm.scopeOfWork}
                      onChange={(e) => setProposalForm({ ...proposalForm, scopeOfWork: e.target.value })}
                    />
                  </div>
                  <div className="bcd-form-group col-span-2">
                    <label className="bcd-label">Deliverables & Milestones</label>
                    <textarea
                      className="bcd-textarea"
                      placeholder="List of key deliverables, acceptance criteria, timeline milestones..."
                      value={proposalForm.deliverables}
                      onChange={(e) => setProposalForm({ ...proposalForm, deliverables: e.target.value })}
                    />
                  </div>
                  <div className="bcd-form-group">
                    <label className="bcd-label">Delivery Timeline</label>
                    <input
                      type="text"
                      className="bcd-input"
                      value={proposalForm.deliveryTimeline}
                      onChange={(e) => setProposalForm({ ...proposalForm, deliveryTimeline: e.target.value })}
                    />
                  </div>
                  <div className="bcd-form-group">
                    <label className="bcd-label">Payment Terms</label>
                    <input
                      type="text"
                      className="bcd-input"
                      value={proposalForm.paymentTerms}
                      onChange={(e) => setProposalForm({ ...proposalForm, paymentTerms: e.target.value })}
                    />
                  </div>
                </div>

                {/* Commercial Line Items */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                    <label className="bcd-label" style={{ fontSize: '0.85rem' }}>
                      Commercial Line Items <span className="req">*</span>
                    </label>
                    <button
                      type="button"
                      className="bcd-btn bcd-btn-secondary bcd-btn-sm"
                      onClick={() => setProposalForm({
                        ...proposalForm,
                        items: [...proposalForm.items, { name: '', description: '', qty: 1, unit: 'Unit', rate: 0, discount: 0, taxRate: 18 }]
                      })}
                    >
                      + Add Item
                    </button>
                  </div>

                  <table className="bcd-items-table">
                    <thead>
                      <tr>
                        <th style={{ width: '22%' }}>Service / Product</th>
                        <th style={{ width: '28%' }}>Description</th>
                        <th style={{ width: '10%' }}>Qty</th>
                        <th style={{ width: '15%' }}>Rate (₹)</th>
                        <th style={{ width: '10%' }}>Tax %</th>
                        <th style={{ width: '12%' }}>Total (₹)</th>
                        <th style={{ width: '3%' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {proposalForm.items.map((item, idx) => {
                        const lineSub = Math.max(0, (Number(item.qty) || 1) * (Number(item.rate) || 0) - (Number(item.discount) || 0));
                        const lineTax = (lineSub * (Number(item.taxRate) || 0)) / 100;
                        const lineTot = lineSub + lineTax;

                        return (
                          <tr key={idx}>
                            <td>
                              <input
                                type="text"
                                className="bcd-input"
                                placeholder="Service name"
                                value={item.name}
                                onChange={(e) => {
                                  const updated = [...proposalForm.items];
                                  updated[idx].name = e.target.value;
                                  setProposalForm({ ...proposalForm, items: updated });
                                }}
                                required
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="bcd-input"
                                placeholder="Description / Scope"
                                value={item.description}
                                onChange={(e) => {
                                  const updated = [...proposalForm.items];
                                  updated[idx].description = e.target.value;
                                  setProposalForm({ ...proposalForm, items: updated });
                                }}
                                required
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                className="bcd-input"
                                min="0.01"
                                step="any"
                                value={item.qty}
                                onChange={(e) => {
                                  const updated = [...proposalForm.items];
                                  updated[idx].qty = Number(e.target.value);
                                  setProposalForm({ ...proposalForm, items: updated });
                                }}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                className="bcd-input"
                                min="0"
                                value={item.rate}
                                onChange={(e) => {
                                  const updated = [...proposalForm.items];
                                  updated[idx].rate = Number(e.target.value);
                                  setProposalForm({ ...proposalForm, items: updated });
                                }}
                                required
                              />
                            </td>
                            <td>
                              <select
                                className="bcd-select"
                                value={item.taxRate}
                                onChange={(e) => {
                                  const updated = [...proposalForm.items];
                                  updated[idx].taxRate = Number(e.target.value);
                                  setProposalForm({ ...proposalForm, items: updated });
                                }}
                              >
                                <option value="0">0%</option>
                                <option value="5">5%</option>
                                <option value="12">12%</option>
                                <option value="18">18%</option>
                                <option value="28">28%</option>
                              </select>
                            </td>
                            <td style={{ verticalAlign: 'middle', fontWeight: 650, color: '#0f172a' }}>
                              {formatINR(lineTot)}
                            </td>
                            <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                              {proposalForm.items.length > 1 && (
                                <button
                                  type="button"
                                  style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1.1rem' }}
                                  onClick={() => {
                                    setProposalForm({
                                      ...proposalForm,
                                      items: proposalForm.items.filter((_, i) => i !== idx)
                                    });
                                  }}
                                >
                                  ✕
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Financial Summary */}
                {(() => {
                  const fin = computeFinancials(proposalForm.items, proposalForm.discount, proposalForm.taxType);
                  return (
                    <div className="bcd-calc-box">
                      <div className="bcd-calc-row">
                        <span>Items Subtotal:</span>
                        <span>{formatINR(fin.subtotal)}</span>
                      </div>
                      <div className="bcd-calc-row">
                        <span>Overall Discount (₹):</span>
                        <input
                          type="number"
                          style={{ width: '85px', height: '24px', textAlign: 'right', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                          min="0"
                          value={proposalForm.discount}
                          onChange={(e) => setProposalForm({ ...proposalForm, discount: Number(e.target.value) })}
                        />
                      </div>
                      <div className="bcd-calc-row">
                        <span>Taxable Amount:</span>
                        <span>{formatINR(fin.taxable)}</span>
                      </div>
                      {proposalForm.taxType === 'INTER_STATE' ? (
                        <div className="bcd-calc-row">
                          <span>IGST (18%):</span>
                          <span>{formatINR(fin.igst)}</span>
                        </div>
                      ) : (
                        <>
                          <div className="bcd-calc-row">
                            <span>CGST (9%):</span>
                            <span>{formatINR(fin.cgst)}</span>
                          </div>
                          <div className="bcd-calc-row">
                            <span>SGST (9%):</span>
                            <span>{formatINR(fin.sgst)}</span>
                          </div>
                        </>
                      )}
                      <div className="bcd-calc-row total">
                        <span>Grand Total:</span>
                        <span style={{ color: '#2563eb' }}>{formatINR(fin.grandTotal)}</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="bcd-modal-footer">
                <button type="button" className="bcd-btn bcd-btn-secondary" onClick={() => setShowProposalModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="bcd-btn bcd-btn-secondary" disabled={submitting}>
                  Save as Draft
                </button>
                <button
                  type="button"
                  className="bcd-btn bcd-btn-proposal"
                  disabled={submitting}
                  onClick={(e) => handleProposalSubmit(e, 'Sent')}
                >
                  Save &amp; Mark Sent
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: CREATE QUOTATION (Full Workflow)
          ========================================================================= */}
      {showQuotationModal && (
        <div className="bcd-modal-overlay">
          <div className="bcd-modal" style={{ maxWidth: '920px' }}>
            <div className="bcd-modal-header">
              <h3>🏷️ Create New Commercial Quotation</h3>
              <button className="bcd-modal-close" onClick={() => setShowQuotationModal(false)}>✕</button>
            </div>
            <form onSubmit={(e) => handleQuotationSubmit(e, 'Draft')}>
              <div className="bcd-modal-body">
                {/* Proposal Linking Header */}
                <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '8px', padding: '0.75rem 1rem' }}>
                  <label className="bcd-label" style={{ color: '#0369a1' }}>
                    🔗 Link to Existing Proposal (Optional)
                  </label>
                  <p style={{ margin: '0.2rem 0 0.5rem 0', fontSize: '0.75rem', color: '#0284c7' }}>
                    Select a proposal to automatically import client details, line items, and scope.
                  </p>
                  <select
                    className="bcd-select"
                    style={{ width: '100%', borderColor: '#7dd3fc' }}
                    value={quotationForm.parentProposal}
                    onChange={(e) => handleParentProposalSelect(e.target.value)}
                  >
                    <option value="">-- No Parent Proposal (Independent Quotation) --</option>
                    {proposalsList.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.proposalNumber} — {p.title} ({formatINR(p.total)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="bcd-form-grid">
                  <div className="bcd-form-group col-span-2">
                    <label className="bcd-label">Quotation Title <span className="req">*</span></label>
                    <input
                      type="text"
                      className="bcd-input"
                      placeholder="e.g. Quotation for Custom Software Development & Cloud Provisioning"
                      value={quotationForm.title}
                      onChange={(e) => setQuotationForm({ ...quotationForm, title: e.target.value })}
                      required
                    />
                  </div>

                  <div className="bcd-form-group">
                    <label className="bcd-label">Entity Association <span className="req">*</span></label>
                    <select
                      className="bcd-select"
                      value={quotationForm.entityType}
                      onChange={(e) => setQuotationForm({ ...quotationForm, entityType: e.target.value, lead: '', client: '' })}
                    >
                      <option value="lead">Sales Lead</option>
                      <option value="client">Existing Client</option>
                    </select>
                  </div>

                  {quotationForm.entityType === 'lead' ? (
                    <div className="bcd-form-group">
                      <label className="bcd-label">Select Lead <span className="req">*</span></label>
                      <select
                        className="bcd-select"
                        value={quotationForm.lead}
                        onChange={(e) => setQuotationForm({ ...quotationForm, lead: e.target.value })}
                        required
                      >
                        <option value="">-- Choose Sales Lead --</option>
                        {leadsList.map((l) => (
                          <option key={l._id} value={l._id}>{l.company || l.name} ({l.leadCode})</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="bcd-form-group">
                      <label className="bcd-label">Select Client <span className="req">*</span></label>
                      <select
                        className="bcd-select"
                        value={quotationForm.client}
                        onChange={(e) => setQuotationForm({ ...quotationForm, client: e.target.value })}
                        required
                      >
                        <option value="">-- Choose Client --</option>
                        {clientsList.map((c) => (
                          <option key={c._id} value={c._id}>{c.company || c.name} ({c.clientCode})</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="bcd-form-group">
                    <label className="bcd-label">Related Deal / Opportunity</label>
                    <select
                      className="bcd-select"
                      value={quotationForm.deal}
                      onChange={(e) => setQuotationForm({ ...quotationForm, deal: e.target.value })}
                    >
                      <option value="">-- None / Optional --</option>
                      {dealsList.map((d) => (
                        <option key={d._id} value={d._id}>{d.title} (₹{d.value || d.dealValue || 0})</option>
                      ))}
                    </select>
                  </div>

                  <div className="bcd-form-group">
                    <label className="bcd-label">Quotation Date</label>
                    <input
                      type="date"
                      className="bcd-input"
                      value={quotationForm.proposalDate}
                      onChange={(e) => setQuotationForm({ ...quotationForm, proposalDate: e.target.value })}
                    />
                  </div>

                  <div className="bcd-form-group">
                    <label className="bcd-label">Validity / Expiry Date</label>
                    <input
                      type="date"
                      className="bcd-input"
                      value={quotationForm.validUntil}
                      onChange={(e) => setQuotationForm({ ...quotationForm, validUntil: e.target.value })}
                    />
                  </div>

                  <div className="bcd-form-group">
                    <label className="bcd-label">Tax Allocation</label>
                    <select
                      className="bcd-select"
                      value={quotationForm.taxType}
                      onChange={(e) => setQuotationForm({ ...quotationForm, taxType: e.target.value })}
                    >
                      <option value="INTRA_STATE">Intra-State (CGST 9% + SGST 9%)</option>
                      <option value="INTER_STATE">Inter-State (IGST 18%)</option>
                    </select>
                  </div>
                </div>

                {/* Line Items */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                    <label className="bcd-label" style={{ fontSize: '0.85rem' }}>
                      Pricing Line Items <span className="req">*</span>
                    </label>
                    <button
                      type="button"
                      className="bcd-btn bcd-btn-secondary bcd-btn-sm"
                      onClick={() => setQuotationForm({
                        ...quotationForm,
                        items: [...quotationForm.items, { name: '', description: '', qty: 1, unit: 'Unit', rate: 0, discount: 0, taxRate: 18 }]
                      })}
                    >
                      + Add Item
                    </button>
                  </div>

                  <table className="bcd-items-table">
                    <thead>
                      <tr>
                        <th style={{ width: '22%' }}>Product / Service</th>
                        <th style={{ width: '26%' }}>Specification</th>
                        <th style={{ width: '8%' }}>Qty</th>
                        <th style={{ width: '10%' }}>Unit</th>
                        <th style={{ width: '14%' }}>Rate (₹)</th>
                        <th style={{ width: '8%' }}>Tax %</th>
                        <th style={{ width: '12%' }}>Total (₹)</th>
                        <th style={{ width: '3%' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {quotationForm.items.map((item, idx) => {
                        const lineSub = Math.max(0, (Number(item.qty) || 1) * (Number(item.rate) || 0) - (Number(item.discount) || 0));
                        const lineTax = (lineSub * (Number(item.taxRate) || 0)) / 100;
                        const lineTot = lineSub + lineTax;

                        return (
                          <tr key={idx}>
                            <td>
                              <input
                                type="text"
                                className="bcd-input"
                                placeholder="Item name"
                                value={item.name}
                                onChange={(e) => {
                                  const updated = [...quotationForm.items];
                                  updated[idx].name = e.target.value;
                                  setQuotationForm({ ...quotationForm, items: updated });
                                }}
                                required
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="bcd-input"
                                placeholder="Details"
                                value={item.description}
                                onChange={(e) => {
                                  const updated = [...quotationForm.items];
                                  updated[idx].description = e.target.value;
                                  setQuotationForm({ ...quotationForm, items: updated });
                                }}
                                required
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                className="bcd-input"
                                min="0.01"
                                step="any"
                                value={item.qty}
                                onChange={(e) => {
                                  const updated = [...quotationForm.items];
                                  updated[idx].qty = Number(e.target.value);
                                  setQuotationForm({ ...quotationForm, items: updated });
                                }}
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="bcd-input"
                                placeholder="Unit"
                                value={item.unit || 'Unit'}
                                onChange={(e) => {
                                  const updated = [...quotationForm.items];
                                  updated[idx].unit = e.target.value;
                                  setQuotationForm({ ...quotationForm, items: updated });
                                }}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                className="bcd-input"
                                min="0"
                                value={item.rate}
                                onChange={(e) => {
                                  const updated = [...quotationForm.items];
                                  updated[idx].rate = Number(e.target.value);
                                  setQuotationForm({ ...quotationForm, items: updated });
                                }}
                                required
                              />
                            </td>
                            <td>
                              <select
                                className="bcd-select"
                                value={item.taxRate}
                                onChange={(e) => {
                                  const updated = [...quotationForm.items];
                                  updated[idx].taxRate = Number(e.target.value);
                                  setQuotationForm({ ...quotationForm, items: updated });
                                }}
                              >
                                <option value="0">0%</option>
                                <option value="5">5%</option>
                                <option value="12">12%</option>
                                <option value="18">18%</option>
                                <option value="28">28%</option>
                              </select>
                            </td>
                            <td style={{ verticalAlign: 'middle', fontWeight: 650, color: '#0f172a' }}>
                              {formatINR(lineTot)}
                            </td>
                            <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                              {quotationForm.items.length > 1 && (
                                <button
                                  type="button"
                                  style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1.1rem' }}
                                  onClick={() => {
                                    setQuotationForm({
                                      ...quotationForm,
                                      items: quotationForm.items.filter((_, i) => i !== idx)
                                    });
                                  }}
                                >
                                  ✕
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Terms and Financials */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: '1rem', alignItems: 'start' }}>
                  <div className="bcd-form-grid" style={{ gridTemplateColumns: '1fr' }}>
                    <div className="bcd-form-group">
                      <label className="bcd-label">Payment Terms</label>
                      <input
                        type="text"
                        className="bcd-input"
                        value={quotationForm.paymentTerms}
                        onChange={(e) => setQuotationForm({ ...quotationForm, paymentTerms: e.target.value })}
                      />
                    </div>
                    <div className="bcd-form-group">
                      <label className="bcd-label">Delivery Timeline</label>
                      <input
                        type="text"
                        className="bcd-input"
                        value={quotationForm.deliveryTimeline}
                        onChange={(e) => setQuotationForm({ ...quotationForm, deliveryTimeline: e.target.value })}
                      />
                    </div>
                    <div className="bcd-form-group">
                      <label className="bcd-label">Terms and Conditions</label>
                      <input
                        type="text"
                        className="bcd-input"
                        value={quotationForm.termsAndConditions}
                        onChange={(e) => setQuotationForm({ ...quotationForm, termsAndConditions: e.target.value })}
                      />
                    </div>
                  </div>

                  {(() => {
                    const fin = computeFinancials(quotationForm.items, quotationForm.discount, quotationForm.taxType);
                    return (
                      <div className="bcd-calc-box" style={{ width: '100%' }}>
                        <div className="bcd-calc-row">
                          <span>Items Subtotal:</span>
                          <span>{formatINR(fin.subtotal)}</span>
                        </div>
                        <div className="bcd-calc-row">
                          <span>Discount (₹):</span>
                          <input
                            type="number"
                            style={{ width: '85px', height: '24px', textAlign: 'right', border: '1px solid #cbd5e1', borderRadius: '4px' }}
                            min="0"
                            value={quotationForm.discount}
                            onChange={(e) => setQuotationForm({ ...quotationForm, discount: Number(e.target.value) })}
                          />
                        </div>
                        <div className="bcd-calc-row">
                          <span>Taxable Amount:</span>
                          <span>{formatINR(fin.taxable)}</span>
                        </div>
                        {quotationForm.taxType === 'INTER_STATE' ? (
                          <div className="bcd-calc-row">
                            <span>IGST (18%):</span>
                            <span>{formatINR(fin.igst)}</span>
                          </div>
                        ) : (
                          <>
                            <div className="bcd-calc-row">
                              <span>CGST (9%):</span>
                              <span>{formatINR(fin.cgst)}</span>
                            </div>
                            <div className="bcd-calc-row">
                              <span>SGST (9%):</span>
                              <span>{formatINR(fin.sgst)}</span>
                            </div>
                          </>
                        )}
                        <div className="bcd-calc-row total">
                          <span>Grand Total:</span>
                          <span style={{ color: '#0284c7' }}>{formatINR(fin.grandTotal)}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="bcd-modal-footer">
                <button type="button" className="bcd-btn bcd-btn-secondary" onClick={() => setShowQuotationModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="bcd-btn bcd-btn-secondary" disabled={submitting}>
                  Save as Draft
                </button>
                <button
                  type="button"
                  className="bcd-btn bcd-btn-quote"
                  disabled={submitting}
                  onClick={(e) => handleQuotationSubmit(e, 'Sent')}
                >
                  Save &amp; Mark Sent
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          DRAWER: DEDICATED MANAGE DOCUMENT DRAWER (7 Tabs)
          ========================================================================= */}
      {showManageDrawer && selectedDoc && (
        <div className="bcd-drawer-overlay">
          <div className="bcd-drawer">
            {/* Header */}
            <div className="bcd-drawer-header">
              <div className="bcd-drawer-title-group">
                <h3>
                  <span>{selectedDoc.documentType === 'Proposal' ? '📑' : '🏷️'}</span>
                  {selectedDoc.proposalNumber}
                  <span className="bcd-version-chip">v{selectedDoc.version || 1}</span>
                  <span className={`bcd-badge ${selectedDoc.documentType === 'Proposal' ? 'bcd-badge-proposal' : 'bcd-badge-quotation'
                    }`}>
                    {selectedDoc.documentType}
                  </span>
                </h3>
                <div className="bcd-drawer-sub">
                  <strong>{selectedDoc.title}</strong> • Total: <strong style={{ color: '#0f172a' }}>{formatINR(selectedDoc.total)}</strong>
                </div>
              </div>
              <button className="bcd-modal-close" onClick={() => setShowManageDrawer(false)}>✕</button>
            </div>

            {/* Internal Drawer Navigation */}
            <div className="bcd-drawer-nav">
              <button
                className={`bcd-drawer-tab ${drawerTab === 'overview' ? 'active' : ''}`}
                onClick={() => setDrawerTab('overview')}
              >
                Summary &amp; Actions
              </button>
              <button
                className={`bcd-drawer-tab ${drawerTab === 'items' ? 'active' : ''}`}
                onClick={() => setDrawerTab('items')}
              >
                Line Items &amp; Scope ({selectedDoc.items?.length || 0})
              </button>
              <button
                className={`bcd-drawer-tab ${drawerTab === 'revisions' ? 'active' : ''}`}
                onClick={() => setDrawerTab('revisions')}
              >
                Revisions ({selectedDoc.revisions?.length || 0})
              </button>
              <button
                className={`bcd-drawer-tab ${drawerTab === 'status' ? 'active' : ''}`}
                onClick={() => setDrawerTab('status')}
              >
                Status &amp; Client Response
              </button>
              <button
                className={`bcd-drawer-tab ${drawerTab === 'history' ? 'active' : ''}`}
                onClick={() => setDrawerTab('history')}
              >
                Audit History ({selectedDoc.history?.length || 0})
              </button>
              <button
                className={`bcd-drawer-tab ${drawerTab === 'pdf' ? 'active' : ''}`}
                onClick={() => setDrawerTab('pdf')}
              >
                Branded PDF
              </button>
            </div>

            {/* Drawer Body */}
            <div className="bcd-drawer-body">
              {/* TAB 1: OVERVIEW */}
              {drawerTab === 'overview' && (
                <>
                  {/* Action Buttons Toolbar */}
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <button className="bcd-btn bcd-btn-secondary bcd-btn-sm" onClick={openEditModal}>
                      ✏️ Edit Details
                    </button>
                    <button className="bcd-btn bcd-btn-primary bcd-btn-sm" onClick={openReviseModal}>
                      📝 Create Revision
                    </button>
                    <button className="bcd-btn bcd-btn-secondary bcd-btn-sm" onClick={() => setDrawerTab('status')}>
                      🔄 Change Status
                    </button>
                    <button className="bcd-btn bcd-btn-secondary bcd-btn-sm" onClick={() => setDrawerTab('pdf')}>
                      📄 View PDF Preview
                    </button>
                    <button className="bcd-btn bcd-btn-secondary bcd-btn-sm" onClick={handleDuplicate}>
                      📋 Duplicate
                    </button>
                    {selectedDoc.status !== 'Converted to Invoice' && (
                      <button className="bcd-btn bcd-btn-success bcd-btn-sm" onClick={handleConvertToInvoice}>
                        💳 Convert to Invoice
                      </button>
                    )}
                    <button className="bcd-btn bcd-btn-danger bcd-btn-sm" onClick={() => handleDeleteDocument(false)}>
                      🗄️ Archive
                    </button>
                  </div>

                  {/* Metadata Card */}
                  <div className="bcd-detail-card">
                    <h4>Document Information</h4>
                    <div className="bcd-meta-grid">
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Document Number</span>
                        <span className="bcd-meta-value">{selectedDoc.proposalNumber}</span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Current Version</span>
                        <span className="bcd-meta-value">Version {selectedDoc.version || 1}</span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Current Status</span>
                        <span className="bcd-meta-value">
                          <span className="bcd-badge bcd-badge-sent">{selectedDoc.status}</span>
                        </span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Total Value</span>
                        <span className="bcd-meta-value" style={{ fontWeight: 800, color: '#0f172a' }}>
                          {formatINR(selectedDoc.total)}
                        </span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Issue Date</span>
                        <span className="bcd-meta-value">{formatDate(selectedDoc.proposalDate)}</span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Valid Until</span>
                        <span className="bcd-meta-value">{formatDate(selectedDoc.validUntil)}</span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Created By</span>
                        <span className="bcd-meta-value">
                          {selectedDoc.createdBy?.firstName ? `${selectedDoc.createdBy.firstName} ${selectedDoc.createdBy.lastName || ''}`.trim() : (selectedDoc.createdByName || 'Sales Team')}
                        </span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Tax Specification</span>
                        <span className="bcd-meta-value">
                          {selectedDoc.taxType === 'INTER_STATE' ? 'Inter-State (IGST 18%)' : 'Intra-State (CGST 9% + SGST 9%)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Client & Linked Records Card */}
                  <div className="bcd-detail-card">
                    <h4>Associated Entity Details</h4>
                    <div className="bcd-meta-grid">
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Company / Client</span>
                        <span className="bcd-meta-value">{selectedDoc.clientCompany || selectedDoc.client?.company || selectedDoc.lead?.company || 'Direct Client'}</span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Contact Person</span>
                        <span className="bcd-meta-value">{selectedDoc.clientName || selectedDoc.client?.name || selectedDoc.lead?.name || '—'}</span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Email</span>
                        <span className="bcd-meta-value">{selectedDoc.clientEmail || selectedDoc.client?.email || selectedDoc.lead?.email || '—'}</span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Phone</span>
                        <span className="bcd-meta-value">{selectedDoc.clientPhone || selectedDoc.client?.phone || selectedDoc.lead?.phone || '—'}</span>
                      </div>
                      {selectedDoc.deal && (
                        <div className="bcd-meta-item">
                          <span className="bcd-meta-label">Linked Sales Deal</span>
                          <span className="bcd-meta-value">{selectedDoc.deal.title} ({formatINR(selectedDoc.deal.value || selectedDoc.deal.dealValue)})</span>
                        </div>
                      )}
                      {selectedDoc.parentProposal && (
                        <div className="bcd-meta-item">
                          <span className="bcd-meta-label">Parent Proposal</span>
                          <span className="bcd-meta-value" style={{ color: '#7c3aed', fontWeight: 600 }}>
                            {selectedDoc.parentProposal.proposalNumber} — {selectedDoc.parentProposal.title}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Child Quotations if this is a proposal */}
                  {selectedDoc.childDocuments && selectedDoc.childDocuments.length > 0 && (
                    <div className="bcd-detail-card" style={{ background: '#f0fdf4', borderColor: '#bbf7d0' }}>
                      <h4 style={{ color: '#166534' }}>Connected Quotations ({selectedDoc.childDocuments.length})</h4>
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#15803d' }}>
                        The following quotations were generated referencing this proposal:
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.45rem' }}>
                        {selectedDoc.childDocuments.map((cq) => (
                          <div key={cq._id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', background: '#ffffff', borderRadius: '6px', border: '1px solid #86efac' }}>
                            <span style={{ fontWeight: 700, fontFamily: 'monospace' }}>{cq.proposalNumber}</span>
                            <span>{cq.title}</span>
                            <span style={{ fontWeight: 700 }}>{formatINR(cq.total)}</span>
                            <span className="bcd-badge bcd-badge-sent">{cq.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Financial Breakdown */}
                  <div className="bcd-detail-card">
                    <h4>Financial Summary</h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem', textAlign: 'center' }}>
                      <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>SUBTOTAL</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 750 }}>{formatINR(selectedDoc.subtotal)}</div>
                      </div>
                      <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>DISCOUNT</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 750, color: '#dc2626' }}>- {formatINR(selectedDoc.discount)}</div>
                      </div>
                      <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px' }}>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>TAX AMOUNT</div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 750, color: '#2563eb' }}>+ {formatINR(selectedDoc.tax)}</div>
                      </div>
                      <div style={{ background: '#eff6ff', padding: '0.75rem', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                        <div style={{ fontSize: '0.72rem', color: '#1d4ed8' }}>GRAND TOTAL</div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1e40af' }}>{formatINR(selectedDoc.total)}</div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 2: LINE ITEMS & SCOPE */}
              {drawerTab === 'items' && (
                <>
                  <div className="bcd-detail-card">
                    <h4>Scope of Work &amp; Delivery</h4>
                    <p style={{ margin: 0, fontSize: '0.85rem', whiteSpace: 'pre-line', color: '#334155' }}>
                      {selectedDoc.commercialTerms?.scopeOfWork || 'No detailed scope of work specified.'}
                    </p>
                    {selectedDoc.commercialTerms?.deliverables && (
                      <div style={{ marginTop: '0.75rem' }}>
                        <strong>Deliverables:</strong>
                        <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', whiteSpace: 'pre-line', color: '#334155' }}>
                          {selectedDoc.commercialTerms.deliverables}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="bcd-detail-card">
                    <h4>Itemized Products &amp; Services ({selectedDoc.items?.length || 0})</h4>
                    <table className="bcd-items-table">
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Specification</th>
                          <th>Qty</th>
                          <th>Unit Rate</th>
                          <th>Tax Rate</th>
                          <th>Line Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedDoc.items?.map((it, idx) => (
                          <tr key={idx}>
                            <td style={{ fontWeight: 650 }}>{it.name || 'Service Item'}</td>
                            <td style={{ color: '#475569' }}>{it.description}</td>
                            <td>{it.qty} {it.unit || 'Unit'}</td>
                            <td>{formatINR(it.rate)}</td>
                            <td>{it.taxRate}%</td>
                            <td style={{ fontWeight: 750 }}>{formatINR(it.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bcd-detail-card">
                    <h4>Commercial Terms &amp; Conditions</h4>
                    <div className="bcd-meta-grid">
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Payment Terms</span>
                        <span className="bcd-meta-value">{selectedDoc.commercialTerms?.paymentTerms || 'Standard'}</span>
                      </div>
                      <div className="bcd-meta-item">
                        <span className="bcd-meta-label">Delivery Timeline</span>
                        <span className="bcd-meta-value">{selectedDoc.commercialTerms?.deliveryTimeline || 'Standard'}</span>
                      </div>
                      <div className="bcd-meta-item col-span-2">
                        <span className="bcd-meta-label">Exclusions</span>
                        <span className="bcd-meta-value">{selectedDoc.commercialTerms?.exclusions || 'None specified'}</span>
                      </div>
                      <div className="bcd-meta-item col-span-2">
                        <span className="bcd-meta-label">Contract Terms</span>
                        <span className="bcd-meta-value">{selectedDoc.commercialTerms?.termsAndConditions || 'Standard IT agreement terms'}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 3: REVISIONS */}
              {drawerTab === 'revisions' && (
                <div className="bcd-detail-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4 style={{ margin: 0 }}>Version History (Current: v{selectedDoc.version || 1})</h4>
                    <button className="bcd-btn bcd-btn-primary bcd-btn-sm" onClick={openReviseModal}>
                      + Create Revision
                    </button>
                  </div>

                  {(!selectedDoc.revisions || selectedDoc.revisions.length === 0) ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                      No prior revisions recorded. This document is currently on its initial release (v1).
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.75rem' }}>
                      {selectedDoc.revisions.map((rev, idx) => (
                        <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.85rem 1rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 750, color: '#1e40af' }}>Revision v{rev.version}</span>
                            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{formatDate(rev.revisedAt)} by {rev.revisedBy || 'Team'}</span>
                          </div>
                          <div style={{ fontSize: '0.85rem', color: '#0f172a', marginTop: '0.25rem' }}>
                            <strong>Reason:</strong> {rev.reason || 'Commercial / scope adjustment'}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                            Total at snapshot: <strong>{formatINR(rev.total)}</strong> • Items: {rev.itemsCount || 0}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: STATUS & CLIENT RESPONSE */}
              {drawerTab === 'status' && (
                <>
                  <div className="bcd-detail-card">
                    <h4>Workflow Status Transition</h4>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {['Draft', 'Sent', 'Pending Approval', 'Under Review', 'Negotiation', 'Accepted', 'Approved', 'Rejected', 'Expired', 'Cancelled'].map((st) => (
                        <button
                          key={st}
                          className={`bcd-btn ${selectedDoc.status === st ? 'bcd-btn-primary' : 'bcd-btn-secondary'} bcd-btn-sm`}
                          disabled={submitting}
                          onClick={() => handleStatusChange(st)}
                        >
                          {st === selectedDoc.status ? `✓ ${st}` : st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bcd-detail-card">
                    <h4>Record Client Response</h4>
                    <form onSubmit={handleRecordClientResponse} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      <div className="bcd-form-grid">
                        <div className="bcd-form-group">
                          <label className="bcd-label">Client Decision</label>
                          <select
                            className="bcd-select"
                            value={responseForm.status}
                            onChange={(e) => setResponseForm({ ...responseForm, status: e.target.value })}
                          >
                            <option value="Accepted">Accepted (Proposal Won)</option>
                            <option value="Changes Requested">Changes / Revisions Requested</option>
                            <option value="Rejected">Rejected / Declined</option>
                            <option value="Awaiting Response">Awaiting Decision</option>
                          </select>
                        </div>
                        <div className="bcd-form-group">
                          <label className="bcd-label">Contact Person Name</label>
                          <input
                            type="text"
                            className="bcd-input"
                            placeholder="e.g. Rahul Sharma"
                            value={responseForm.contactPerson}
                            onChange={(e) => setResponseForm({ ...responseForm, contactPerson: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="bcd-form-group">
                        <label className="bcd-label">Reason / Feedback</label>
                        <textarea
                          className="bcd-textarea"
                          placeholder="Client feedback, requested revisions, or rejection reason..."
                          value={responseForm.reason}
                          onChange={(e) => setResponseForm({ ...responseForm, reason: e.target.value })}
                        />
                      </div>
                      <button type="submit" className="bcd-btn bcd-btn-primary" style={{ alignSelf: 'flex-start' }} disabled={submitting}>
                        Save Client Response
                      </button>
                    </form>
                  </div>
                </>
              )}

              {/* TAB 5: AUDIT HISTORY */}
              {drawerTab === 'history' && (
                <div className="bcd-detail-card">
                  <h4>Chronological Audit &amp; Event Trail</h4>
                  {(!selectedDoc.history || selectedDoc.history.length === 0) ? (
                    <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No history records logged yet.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {selectedDoc.history.map((h, idx) => (
                        <div key={idx} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', borderLeft: '3px solid #2563eb', paddingLeft: '0.75rem' }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.825rem', color: '#0f172a' }}>{h.action}</div>
                            <div style={{ fontSize: '0.775rem', color: '#475569', marginTop: '0.1rem' }}>{h.details}</div>
                            <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                              By {h.performedByName || 'User'} • {formatDate(h.timestamp)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: BRANDED PDF VIEW */}
              {drawerTab === 'pdf' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.75rem' }}>
                    <button className="bcd-btn bcd-btn-primary bcd-btn-sm" onClick={() => window.print()}>
                      🖨️ Print / Save as PDF
                    </button>
                  </div>

                  <div className="bcd-pdf-preview">
                    {/* Header */}
                    <div className="bcd-pdf-header">
                      <div className="bcd-pdf-brand">
                        <h2>ASHA SM TECHNOLOGIES</h2>
                        <p>IT Solutions, Enterprise Software &amp; Cloud Systems</p>
                        <p>GSTIN: 19AAACA0000A1Z5 • Email: contact@ashasmtechnologies.com</p>
                      </div>
                      <div className="bcd-pdf-meta">
                        <h3>{selectedDoc.documentType.toUpperCase()}</h3>
                        <p><strong>Doc #:</strong> {selectedDoc.proposalNumber}</p>
                        <p><strong>Version:</strong> v{selectedDoc.version || 1}</p>
                        <p><strong>Date:</strong> {formatDate(selectedDoc.proposalDate)}</p>
                        <p><strong>Valid Until:</strong> {formatDate(selectedDoc.validUntil)}</p>
                      </div>
                    </div>

                    {/* Client Box */}
                    <div className="bcd-pdf-client-box">
                      <div>
                        <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>PREPARED FOR:</div>
                        <div style={{ fontSize: '1rem', fontWeight: 750, color: '#0f172a', marginTop: '0.2rem' }}>
                          {selectedDoc.clientCompany || selectedDoc.clientName || 'Valued Client'}
                        </div>
                        <div style={{ fontSize: '0.825rem', color: '#475569', marginTop: '0.15rem' }}>
                          Attn: {selectedDoc.clientName || 'Management'}<br />
                          {selectedDoc.clientEmail && <>Email: {selectedDoc.clientEmail}<br /></>}
                          {selectedDoc.clientPhone && <>Phone: {selectedDoc.clientPhone}<br /></>}
                          {selectedDoc.clientAddress && <>Address: {selectedDoc.clientAddress}</>}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>DOCUMENT TITLE:</div>
                        <div style={{ fontSize: '0.95rem', fontWeight: 650, color: '#0f172a', marginTop: '0.2rem' }}>
                          {selectedDoc.title}
                        </div>
                        <div style={{ fontSize: '0.825rem', color: '#475569', marginTop: '0.2rem' }}>
                          Payment Terms: {selectedDoc.commercialTerms?.paymentTerms || 'Standard'}<br />
                          Delivery Timeline: {selectedDoc.commercialTerms?.deliveryTimeline || 'As scheduled'}
                        </div>
                      </div>
                    </div>

                    {/* Line Items Table */}
                    <table className="bcd-pdf-table">
                      <thead>
                        <tr>
                          <th style={{ width: '5%' }}>#</th>
                          <th style={{ width: '40%' }}>Service / Deliverable</th>
                          <th style={{ width: '15%' }}>Qty</th>
                          <th style={{ width: '20%', textAlign: 'right' }}>Unit Rate</th>
                          <th style={{ width: '20%', textAlign: 'right' }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedDoc.items?.map((it, i) => (
                          <tr key={i}>
                            <td>{i + 1}</td>
                            <td>
                              <strong>{it.name}</strong>
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{it.description}</div>
                            </td>
                            <td>{it.qty} {it.unit || 'Unit'}</td>
                            <td style={{ textAlign: 'right' }}>{formatINR(it.rate)}</td>
                            <td style={{ textAlign: 'right', fontWeight: 650 }}>{formatINR(it.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* Totals */}
                    <div style={{ width: '260px', marginLeft: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.85rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Subtotal:</span>
                        <span>{formatINR(selectedDoc.subtotal)}</span>
                      </div>
                      {selectedDoc.discount > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626' }}>
                          <span>Discount:</span>
                          <span>- {formatINR(selectedDoc.discount)}</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Tax ({selectedDoc.taxType === 'INTER_STATE' ? 'IGST 18%' : 'CGST+SGST 18%'}):</span>
                        <span>{formatINR(selectedDoc.tax)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1.05rem', borderTop: '2px solid #0f172a', paddingTop: '0.35rem' }}>
                        <span>Total:</span>
                        <span>{formatINR(selectedDoc.total)}</span>
                      </div>
                    </div>

                    {/* Signatures */}
                    <div className="bcd-pdf-sign-box">
                      <div>
                        <div className="bcd-sign-line"></div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>Authorized Signatory</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Asha SM Technologies</div>
                      </div>
                      <div>
                        <div className="bcd-sign-line"></div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>Client Acceptance &amp; Signature</div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{selectedDoc.clientCompany || 'Client Organization'}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="bcd-drawer-footer">
              <span style={{ fontSize: '0.775rem', color: '#64748b' }}>
                ID: {selectedDoc._id} • Created: {formatDate(selectedDoc.createdAt)}
              </span>
              <button className="bcd-btn bcd-btn-secondary" onClick={() => setShowManageDrawer(false)}>
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 3: CREATE REVISION MODAL
          ========================================================================= */}
      {showReviseModal && selectedDoc && (
        <div className="bcd-modal-overlay">
          <div className="bcd-modal" style={{ maxWidth: '850px' }}>
            <div className="bcd-modal-header">
              <h3>📝 Create Revision for {selectedDoc.proposalNumber}</h3>
              <button className="bcd-modal-close" onClick={() => setShowReviseModal(false)}>✕</button>
            </div>
            <form onSubmit={handleRevisionSubmit}>
              <div className="bcd-modal-body">
                <div className="bcd-form-group">
                  <label className="bcd-label">Revision Reason / Scope Adjustment Note <span className="req">*</span></label>
                  <textarea
                    className="bcd-textarea"
                    placeholder="Specify why this revision is being created (e.g. client requested 10% commercial discount, added mobile responsive deliverables)..."
                    value={revisionForm.reason}
                    onChange={(e) => setRevisionForm({ ...revisionForm, reason: e.target.value })}
                    required
                  />
                </div>

                <div className="bcd-form-grid">
                  <div className="bcd-form-group col-span-2">
                    <label className="bcd-label">Revised Document Title</label>
                    <input
                      type="text"
                      className="bcd-input"
                      value={revisionForm.title}
                      onChange={(e) => setRevisionForm({ ...revisionForm, title: e.target.value })}
                    />
                  </div>
                  <div className="bcd-form-group">
                    <label className="bcd-label">Overall Discount (₹)</label>
                    <input
                      type="number"
                      className="bcd-input"
                      value={revisionForm.discount}
                      onChange={(e) => setRevisionForm({ ...revisionForm, discount: Number(e.target.value) })}
                    />
                  </div>
                  <div className="bcd-form-group">
                    <label className="bcd-label">Revised Validity Date</label>
                    <input
                      type="date"
                      className="bcd-input"
                      value={revisionForm.validUntil}
                      onChange={(e) => setRevisionForm({ ...revisionForm, validUntil: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                    <label className="bcd-label">Adjust Line Items</label>
                    <button
                      type="button"
                      className="bcd-btn bcd-btn-secondary bcd-btn-sm"
                      onClick={() => setRevisionForm({
                        ...revisionForm,
                        items: [...revisionForm.items, { name: '', description: '', qty: 1, unit: 'Unit', rate: 0, discount: 0, taxRate: 18 }]
                      })}
                    >
                      + Add Item
                    </button>
                  </div>

                  <table className="bcd-items-table">
                    <thead>
                      <tr>
                        <th style={{ width: '25%' }}>Item</th>
                        <th style={{ width: '30%' }}>Description</th>
                        <th style={{ width: '12%' }}>Qty</th>
                        <th style={{ width: '18%' }}>Rate (₹)</th>
                        <th style={{ width: '12%' }}>Tax %</th>
                        <th style={{ width: '3%' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {revisionForm.items.map((item, idx) => (
                        <tr key={idx}>
                          <td>
                            <input
                              type="text"
                              className="bcd-input"
                              value={item.name}
                              onChange={(e) => {
                                const updated = [...revisionForm.items];
                                updated[idx].name = e.target.value;
                                setRevisionForm({ ...revisionForm, items: updated });
                              }}
                              required
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="bcd-input"
                              value={item.description}
                              onChange={(e) => {
                                const updated = [...revisionForm.items];
                                updated[idx].description = e.target.value;
                                setRevisionForm({ ...revisionForm, items: updated });
                              }}
                              required
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              className="bcd-input"
                              min="1"
                              value={item.qty}
                              onChange={(e) => {
                                const updated = [...revisionForm.items];
                                updated[idx].qty = Number(e.target.value);
                                setRevisionForm({ ...revisionForm, items: updated });
                              }}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              className="bcd-input"
                              min="0"
                              value={item.rate}
                              onChange={(e) => {
                                const updated = [...revisionForm.items];
                                updated[idx].rate = Number(e.target.value);
                                setRevisionForm({ ...revisionForm, items: updated });
                              }}
                              required
                            />
                          </td>
                          <td>
                            <select
                              className="bcd-select"
                              value={item.taxRate}
                              onChange={(e) => {
                                const updated = [...revisionForm.items];
                                updated[idx].taxRate = Number(e.target.value);
                                setRevisionForm({ ...revisionForm, items: updated });
                              }}
                            >
                              <option value="0">0%</option>
                              <option value="5">5%</option>
                              <option value="12">12%</option>
                              <option value="18">18%</option>
                            </select>
                          </td>
                          <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                            {revisionForm.items.length > 1 && (
                              <button
                                type="button"
                                style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                                onClick={() => setRevisionForm({ ...revisionForm, items: revisionForm.items.filter((_, i) => i !== idx) })}
                              >
                                ✕
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bcd-modal-footer">
                <button type="button" className="bcd-btn bcd-btn-secondary" onClick={() => setShowReviseModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="bcd-btn bcd-btn-primary" disabled={submitting}>
                  Save &amp; Generate v{(selectedDoc.version || 1) + 1}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 4: STANDALONE PDF PREVIEW MODAL
          ========================================================================= */}
      {showPdfModal && selectedDoc && (
        <div className="bcd-modal-overlay">
          <div className="bcd-modal" style={{ maxWidth: '850px' }}>
            <div className="bcd-modal-header">
              <h3>📄 PDF Preview — {selectedDoc.proposalNumber}</h3>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button className="bcd-btn bcd-btn-primary bcd-btn-sm" onClick={() => window.print()}>
                  🖨️ Print / Save
                </button>
                <button className="bcd-modal-close" onClick={() => setShowPdfModal(false)}>✕</button>
              </div>
            </div>
            <div className="bcd-modal-body" style={{ background: '#f8fafc', padding: '1.5rem' }}>
              <div className="bcd-pdf-preview" style={{ maxWidth: '100%', margin: 0 }}>
                {/* Header */}
                <div className="bcd-pdf-header">
                  <div className="bcd-pdf-brand">
                    <h2>ASHA SM TECHNOLOGIES</h2>
                    <p>IT Solutions, Enterprise Software &amp; Cloud Systems</p>
                    <p>GSTIN: 19AAACA0000A1Z5 • Email: contact@ashasmtechnologies.com</p>
                  </div>
                  <div className="bcd-pdf-meta">
                    <h3>{selectedDoc.documentType.toUpperCase()}</h3>
                    <p><strong>Doc #:</strong> {selectedDoc.proposalNumber}</p>
                    <p><strong>Version:</strong> v{selectedDoc.version || 1}</p>
                    <p><strong>Date:</strong> {formatDate(selectedDoc.proposalDate)}</p>
                    <p><strong>Valid Until:</strong> {formatDate(selectedDoc.validUntil)}</p>
                  </div>
                </div>

                {/* Client Box */}
                <div className="bcd-pdf-client-box">
                  <div>
                    <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>PREPARED FOR:</div>
                    <div style={{ fontSize: '1rem', fontWeight: 750, color: '#0f172a', marginTop: '0.2rem' }}>
                      {selectedDoc.clientCompany || selectedDoc.clientName || 'Valued Client'}
                    </div>
                    <div style={{ fontSize: '0.825rem', color: '#475569', marginTop: '0.15rem' }}>
                      Attn: {selectedDoc.clientName || 'Management'}<br />
                      {selectedDoc.clientEmail && <>Email: {selectedDoc.clientEmail}<br /></>}
                      {selectedDoc.clientPhone && <>Phone: {selectedDoc.clientPhone}<br /></>}
                      {selectedDoc.clientAddress && <>Address: {selectedDoc.clientAddress}</>}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>DOCUMENT TITLE:</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 650, color: '#0f172a', marginTop: '0.2rem' }}>
                      {selectedDoc.title}
                    </div>
                    <div style={{ fontSize: '0.825rem', color: '#475569', marginTop: '0.2rem' }}>
                      Payment Terms: {selectedDoc.commercialTerms?.paymentTerms || 'Standard'}<br />
                      Delivery Timeline: {selectedDoc.commercialTerms?.deliveryTimeline || 'As scheduled'}
                    </div>
                  </div>
                </div>

                {/* Line Items Table */}
                <table className="bcd-pdf-table">
                  <thead>
                    <tr>
                      <th style={{ width: '5%' }}>#</th>
                      <th style={{ width: '40%' }}>Service / Deliverable</th>
                      <th style={{ width: '15%' }}>Qty</th>
                      <th style={{ width: '20%', textAlign: 'right' }}>Unit Rate</th>
                      <th style={{ width: '20%', textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedDoc.items?.map((it, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>
                          <strong>{it.name}</strong>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{it.description}</div>
                        </td>
                        <td>{it.qty} {it.unit || 'Unit'}</td>
                        <td style={{ textAlign: 'right' }}>{formatINR(it.rate)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 650 }}>{formatINR(it.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Totals */}
                <div style={{ width: '260px', marginLeft: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Subtotal:</span>
                    <span>{formatINR(selectedDoc.subtotal)}</span>
                  </div>
                  {selectedDoc.discount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626' }}>
                      <span>Discount:</span>
                      <span>- {formatINR(selectedDoc.discount)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Tax:</span>
                    <span>{formatINR(selectedDoc.tax)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1.05rem', borderTop: '2px solid #0f172a', paddingTop: '0.35rem' }}>
                    <span>Total:</span>
                    <span>{formatINR(selectedDoc.total)}</span>
                  </div>
                </div>

                {/* Signatures */}
                <div className="bcd-pdf-sign-box">
                  <div>
                    <div className="bcd-sign-line"></div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>Authorized Signatory</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Asha SM Technologies</div>
                  </div>
                  <div>
                    <div className="bcd-sign-line"></div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>Client Acceptance &amp; Signature</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{selectedDoc.clientCompany || 'Client Organization'}</div>
                  </div>
                </div>
              </div>
            </div>
            <div className="bcd-modal-footer">
              <button className="bcd-btn bcd-btn-secondary" onClick={() => setShowPdfModal(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Document Modal ── */}
      {showEditModal && selectedDoc && (
        <div className="bcd-modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="bcd-modal" style={{ maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bcd-modal-header">
              <h3>✏️ Edit {selectedDoc.proposalNumber}</h3>
              <button className="bcd-modal-close" onClick={() => setShowEditModal(false)}>&times;</button>
            </div>
            <form onSubmit={handleUpdateDocument}>
              <div className="bcd-modal-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Document Title *</label>
                  <input
                    type="text"
                    required
                    value={editForm.title}
                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem 0.7rem', border: '1px solid #cbd5e1', borderRadius: '8px', marginTop: '0.25rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Valid Until</label>
                  <input
                    type="date"
                    value={editForm.validUntil}
                    onChange={(e) => setEditForm({ ...editForm, validUntil: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem 0.7rem', border: '1px solid #cbd5e1', borderRadius: '8px', marginTop: '0.25rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Delivery Timeline</label>
                  <input
                    type="text"
                    value={editForm.deliveryTimeline}
                    onChange={(e) => setEditForm({ ...editForm, deliveryTimeline: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem 0.7rem', border: '1px solid #cbd5e1', borderRadius: '8px', marginTop: '0.25rem' }}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Payment Terms</label>
                  <input
                    type="text"
                    value={editForm.paymentTerms}
                    onChange={(e) => setEditForm({ ...editForm, paymentTerms: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem 0.7rem', border: '1px solid #cbd5e1', borderRadius: '8px', marginTop: '0.25rem' }}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Scope of Work</label>
                  <textarea
                    rows="3"
                    value={editForm.scopeOfWork}
                    onChange={(e) => setEditForm({ ...editForm, scopeOfWork: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem 0.7rem', border: '1px solid #cbd5e1', borderRadius: '8px', marginTop: '0.25rem' }}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Internal Notes</label>
                  <textarea
                    rows="2"
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem 0.7rem', border: '1px solid #cbd5e1', borderRadius: '8px', marginTop: '0.25rem' }}
                  />
                </div>
              </div>
              <div className="bcd-modal-footer">
                <button type="button" className="bcd-btn bcd-btn-secondary" onClick={() => setShowEditModal(false)}>Cancel</button>
                <button type="submit" className="bcd-btn bcd-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
