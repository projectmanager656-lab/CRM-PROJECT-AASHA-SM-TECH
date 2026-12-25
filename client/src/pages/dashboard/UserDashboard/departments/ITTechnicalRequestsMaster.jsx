import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import apiClient from '../../../../services/apiClient';
import './ITDepartment.css';
import './ITTechnicalRequests.css';

const DEFAULT_CATEGORIES = [
  'Website Development',
  'CRM Development',
  'Software Development',
  'Website Maintenance',
  'WhatsApp API / Account Management / Bulk Campaign / Chatbot',
  'Payment Gateway Accounts',
  'Bug Fixing',
  'Hosting / Server Management',
  'Domain / SSL Management',
  'Technical Support',
];

const DEFAULT_STATUSES = [
  'Draft',
  'Submitted',
  'Under Review',
  'More Info Requested',
  'Revision Requested',
  'Approved',
  'Rejected',
  'Converted to Project',
  'Converted to Task',
  'Converted to Bug',
  'Converted to Ticket',
  'Closed',
  'Archived',
];

const INITIAL_FORM = {
  title: '',
  category: 'Website Development',
  description: '',
  priority: 'Medium',
  urgency: 'Standard',
  businessImpact: 'Moderate',
  dueDate: '',
  client: '',
  clientName: '',
  owner: '',
};

const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString(undefined, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const toDateInputValue = (val) => {
  if (!val) return '';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};

const getStatusPillClass = (status) => {
  switch (status) {
    case 'Approved':
    case 'Converted to Project':
    case 'Converted to Task':
    case 'Closed':
      return 'itsm-pill-green';
    case 'Under Review':
      return 'itsm-pill-blue';
    case 'More Info Requested':
    case 'Revision Requested':
      return 'itsm-pill-amber';
    case 'Rejected':
      return 'itsm-pill-red';
    case 'Draft':
    case 'Archived':
      return 'itsm-pill-gray';
    default:
      return 'itsm-pill-orange';
  }
};

const getPriorityPillClass = (priority) => {
  switch (priority) {
    case 'Urgent':
      return 'itsm-pill-red';
    case 'High':
      return 'itsm-pill-orange';
    case 'Low':
      return 'itsm-pill-gray';
    default:
      return 'itsm-pill-blue';
  }
};

const getSlaPillClass = (slaStatus) => {
  switch (slaStatus) {
    case 'Escalated':
    case 'Overdue':
      return 'itsm-pill-red';
    case 'Due Soon':
      return 'itsm-pill-amber';
    case 'Completed':
      return 'itsm-pill-green';
    default:
      return 'itsm-pill-dark';
  }
};

const formatRemaining = (req) => {
  if (req.slaStatus === 'Completed') return 'Closed';
  if (req.slaRemainingHours === null || req.slaRemainingHours === undefined) return 'Flexible';
  const hrs = req.slaRemainingHours;
  if (hrs < 0) return `${Math.abs(hrs)}h overdue`;
  if (hrs < 24) return `${hrs}h left`;
  const days = Math.round((hrs / 24) * 10) / 10;
  return `${days}d left`;
};

const getRoleLabel = (itsmRole) => {
  if (itsmRole === 'IT_MANAGER') return 'IT Manager';
  if (itsmRole === 'IT_EMPLOYEE') return 'IT Employee';
  return 'Requester';
};

export default function ITTechnicalRequestsMaster({ onNavigateTab }) {
  const location = useLocation();

  // Active sub-view inside Technical Requests ITSM
  const [activeView, setActiveView] = useState('queue'); // 'queue' | 'analytics' | 'workload' | 'reports'

  // Metadata & RBAC context
  const [meta, setMeta] = useState({
    accessContext: { itsmRole: 'REQUESTER', permissions: {} },
    itTeamWorkload: [],
    clients: [],
    categories: DEFAULT_CATEGORIES,
    statuses: DEFAULT_STATUSES,
  });

  // Queue data
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    submitted: 0,
    underReview: 0,
    moreInfo: 0,
    approved: 0,
    converted: 0,
    overdue: 0,
    escalated: 0,
    unassigned: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState({ type: 'success', text: '' });

  // Filters, sorting & search
  const [scopeFilter, setScopeFilter] = useState('all'); // 'all' | 'mine' | 'assigned'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [slaFilter, setSlaFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);

  // Analytics & Reports state
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [reportFilters, setReportFilters] = useState({
    period: 'last_30_days',
    status: 'all',
    category: 'all',
    priority: 'all',
  });
  const [reportResult, setReportResult] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Create / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(() => new URLSearchParams(window.location.search).get('action') === 'new');
  const [editingRequest, setEditingRequest] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Detail workspace modal state
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [drawerTab, setDrawerTab] = useState('overview'); // 'overview' | 'comments' | 'attachments' | 'history'

  // Comment & attachment inputs
  const [commentText, setCommentText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [attachmentLink, setAttachmentLink] = useState({ name: '', url: '' });

  // Action sub-modals
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [assignOwnerId, setAssignOwnerId] = useState('');
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [infoQuestion, setInfoQuestion] = useState('');
  const [isRespondOpen, setIsRespondOpen] = useState(false);
  const [activeInfoItem, setActiveInfoItem] = useState(null);
  const [infoResponseText, setInfoResponseText] = useState('');
  const [isEscalateOpen, setIsEscalateOpen] = useState(false);
  const [escalateForm, setEscalateForm] = useState({ reason: '', bumpPriority: true });
  const [isConvertProjectOpen, setIsConvertProjectOpen] = useState(false);
  const [projectData, setProjectData] = useState({ name: '', budget: 0, scope: '', dueDate: '', projectHead: '' });
  const [isConvertTaskOpen, setIsConvertTaskOpen] = useState(false);
  const [taskData, setTaskData] = useState({ title: '', estimatedHours: 8, priority: 'Medium', dueDate: '', assignedTo: '' });
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'new') {
      setEditingRequest(null);
      setForm(INITIAL_FORM);
      setIsFormOpen(true);
    }
  }, [location.search]);

  const notify = useCallback((text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast((prev) => (prev.text === text ? { type: 'success', text: '' } : prev)), 4500);
  }, []);

  const ctx = meta.accessContext || { itsmRole: 'REQUESTER', permissions: {} };
  const perms = ctx.permissions || {};

  const loadMeta = useCallback(async () => {
    try {
      const res = await apiClient.get('/it/requests/meta');
      if (res.data?.data) {
        setMeta(res.data.data);
      }
    } catch (_err) {
      // Meta errors are surfaced if listRequests also fails
    }
  }, []);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit, sortBy, sortOrder };
      if (scopeFilter !== 'all') params.scope = scopeFilter;
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (priorityFilter !== 'all') params.priority = priorityFilter;
      if (slaFilter !== 'all') params.slaState = slaFilter;
      if (ownerFilter !== 'all') params.owner = ownerFilter;
      if (appliedSearch.trim()) params.search = appliedSearch.trim();

      const res = await apiClient.get('/it/requests', { params });
      const data = res.data?.data || {};
      setRequests(data.requests || []);
      if (data.summary) setSummary(data.summary);
      setPagination({
        page: data.page || 1,
        limit: data.limit || limit,
        total: data.total || 0,
        totalPages: data.totalPages || 1,
      });
      if (data.accessContext) {
        setMeta((prev) => ({ ...prev, accessContext: data.accessContext }));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Technical Requests from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  }, [page, limit, sortBy, sortOrder, scopeFilter, categoryFilter, statusFilter, priorityFilter, slaFilter, ownerFilter, appliedSearch]);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const res = await apiClient.get('/it/requests/analytics');
      setAnalytics(res.data?.data || null);
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to load live analytics', 'error');
    } finally {
      setAnalyticsLoading(false);
    }
  }, [notify]);

  const loadReport = useCallback(async () => {
    setReportLoading(true);
    try {
      const res = await apiClient.post('/it/reports/generate', {
        reportType: 'technical_requests',
        ...reportFilters,
      });
      setReportResult(res.data?.data || null);
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to generate Technical Requests report', 'error');
    } finally {
      setReportLoading(false);
    }
  }, [reportFilters, notify]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    if (activeView === 'analytics' || activeView === 'workload') {
      loadAnalytics();
      loadMeta();
    } else if (activeView === 'reports') {
      loadReport();
    }
  }, [activeView, loadAnalytics, loadMeta, loadReport]);

  const refreshAll = async (updatedDoc = null) => {
    await Promise.all([loadRequests(), loadMeta()]);
    if (updatedDoc) {
      setSelectedRequest(updatedDoc);
    } else if (selectedRequest?._id && isDetailOpen) {
      try {
        const res = await apiClient.get(`/it/requests/${selectedRequest._id}`);
        if (res.data?.data) setSelectedRequest(res.data.data);
      } catch (_err) {}
    }
    if (activeView === 'analytics' || activeView === 'workload') {
      loadAnalytics();
    }
  };

  const openDetailWorkspace = async (reqRow) => {
    setSelectedRequest(reqRow);
    setDrawerTab('overview');
    setIsDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await apiClient.get(`/it/requests/${reqRow._id}`);
      if (res.data?.data) setSelectedRequest(res.data.data);
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to fetch full request details', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingRequest(null);
    setForm(INITIAL_FORM);
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (reqDoc) => {
    setEditingRequest(reqDoc);
    setForm({
      title: reqDoc.title || '',
      category: reqDoc.category || 'Website Development',
      description: reqDoc.description || '',
      priority: reqDoc.priority || 'Medium',
      urgency: reqDoc.urgency || 'Standard',
      businessImpact: reqDoc.businessImpact || 'Moderate',
      dueDate: toDateInputValue(reqDoc.dueDate),
      client: reqDoc.client?._id || reqDoc.client || '',
      clientName: reqDoc.clientName || '',
      owner: reqDoc.owner?._id || reqDoc.owner || '',
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSaveRequest = async (e, asDraft = false) => {
    if (e) e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Please enter a request title.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      const payload = {
        ...form,
        title: form.title.trim(),
        isDraft: editingRequest ? undefined : asDraft,
      };
      if (editingRequest) {
        const res = await apiClient.put(`/it/requests/${editingRequest._id}`, payload);
        notify(`Updated ${editingRequest.requestId} successfully`);
        setIsFormOpen(false);
        await refreshAll(res.data?.data || null);
      } else {
        const res = await apiClient.post('/it/requests', payload);
        notify(
          asDraft
            ? `Saved draft ${res.data?.data?.requestId || ''}`
            : `Submitted ${res.data?.data?.requestId || 'Technical Request'} to MongoDB Atlas`
        );
        setIsFormOpen(false);
        await refreshAll();
      }
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save technical request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStatusOrPriority = async (field, value) => {
    if (!selectedRequest) return;
    setSubmitting(true);
    try {
      const res = await apiClient.patch(`/it/requests/${selectedRequest._id}`, {
        [field]: value,
        note: `Updated ${field} to ${value}`,
      });
      notify(`${field === 'status' ? 'Status' : 'Priority'} updated to ${value}`);
      await refreshAll(res.data?.data || null);
    } catch (err) {
      notify(err.response?.data?.message || `Failed to update ${field}`, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRequest) return;
    setSubmitting(true);
    setActionError('');
    try {
      const res = await apiClient.patch(`/it/requests/${selectedRequest._id}/assign`, {
        ownerId: assignOwnerId || null,
      });
      setIsAssignOpen(false);
      notify(assignOwnerId ? 'IT assignee updated' : 'Returned request to unassigned queue');
      await refreshAll(res.data?.data || null);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to assign request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelfClaim = async (reqDoc) => {
    if (!ctx.userId) return;
    setSubmitting(true);
    try {
      const res = await apiClient.patch(`/it/requests/${reqDoc._id}/assign`, { ownerId: ctx.userId });
      notify(`Claimed ${reqDoc.requestId}`);
      await refreshAll(isDetailOpen ? res.data?.data : null);
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to claim request', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (reqId) => {
    setSubmitting(true);
    try {
      const res = await apiClient.patch(`/it/requests/${reqId}/approve`, {
        notes: 'Approved by IT Reviewer',
      });
      notify('Technical Request approved');
      await refreshAll(isDetailOpen ? res.data?.data : null);
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to approve request', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      setActionError('Rejection reason is required.');
      return;
    }
    setSubmitting(true);
    setActionError('');
    try {
      const res = await apiClient.patch(`/it/requests/${selectedRequest._id}/reject`, {
        reason: rejectReason.trim(),
      });
      setIsRejectOpen(false);
      setRejectReason('');
      notify('Request marked as Rejected');
      await refreshAll(res.data?.data || null);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to reject request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleInfoSubmit = async (e) => {
    e.preventDefault();
    if (!infoQuestion.trim()) {
      setActionError('Please enter your question or clarification request.');
      return;
    }
    setSubmitting(true);
    setActionError('');
    try {
      const res = await apiClient.post(`/it/requests/${selectedRequest._id}/request-info`, {
        question: infoQuestion.trim(),
      });
      setIsInfoOpen(false);
      setInfoQuestion('');
      notify('Clarification requested from requester');
      await refreshAll(res.data?.data || null);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to request clarification');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespondSubmit = async (e) => {
    e.preventDefault();
    if (!infoResponseText.trim()) {
      setActionError('Please enter your response.');
      return;
    }
    setSubmitting(true);
    setActionError('');
    try {
      const res = await apiClient.post(`/it/requests/${selectedRequest._id}/respond-info`, {
        infoId: activeInfoItem?.infoId || activeInfoItem?._id,
        response: infoResponseText.trim(),
      });
      setIsRespondOpen(false);
      setInfoResponseText('');
      notify('Response submitted; status moved to Under Review');
      await refreshAll(res.data?.data || null);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to submit response');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !selectedRequest) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post(`/it/requests/${selectedRequest._id}/comments`, {
        content: commentText.trim(),
        isInternal: perms.canAddInternalNote ? isInternalNote : false,
      });
      setCommentText('');
      setIsInternalNote(false);
      notify('Comment added');
      await refreshAll(res.data?.data || null);
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to post comment', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadAttachment = async (e) => {
    e.preventDefault();
    if (!selectedRequest) return;
    if (!attachmentFile && !attachmentLink.url.trim()) {
      notify('Select a file or enter an external attachment URL', 'error');
      return;
    }
    setSubmitting(true);
    try {
      let res;
      if (attachmentFile) {
        const fd = new FormData();
        fd.append('file', attachmentFile);
        res = await apiClient.post(`/it/requests/${selectedRequest._id}/attachments`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        res = await apiClient.post(`/it/requests/${selectedRequest._id}/attachments`, {
          name: attachmentLink.name.trim() || 'External Resource',
          url: attachmentLink.url.trim(),
        });
      }
      setAttachmentFile(null);
      setAttachmentLink({ name: '', url: '' });
      notify('Attachment uploaded');
      await refreshAll(res.data?.data || null);
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to upload attachment', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadAttachment = async (att) => {
    if (!selectedRequest) return;
    if (!att.storedFilename && att.url && att.url.startsWith('http')) {
      window.open(att.url, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const res = await apiClient.get(
        `/it/requests/${selectedRequest._id}/attachments/${att.attachmentId}/download`,
        { responseType: 'blob' }
      );
      const blobUrl = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = att.name || 'attachment';
      a.click();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to download attachment', 'error');
    }
  };

  const handleDeleteAttachment = async (attachmentId) => {
    if (!selectedRequest) return;
    setSubmitting(true);
    try {
      const res = await apiClient.delete(`/it/requests/${selectedRequest._id}/attachments/${attachmentId}`);
      notify('Attachment removed');
      await refreshAll(res.data?.data || null);
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to delete attachment', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEscalateSubmit = async (e) => {
    e.preventDefault();
    if (!escalateForm.reason.trim()) {
      setActionError('Please explain why this request is being escalated.');
      return;
    }
    setSubmitting(true);
    setActionError('');
    try {
      const res = await apiClient.post(`/it/requests/${selectedRequest._id}/escalate`, escalateForm);
      setIsEscalateOpen(false);
      setEscalateForm({ reason: '', bumpPriority: true });
      notify('Request escalated and IT Managers notified');
      await refreshAll(res.data?.data || null);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to escalate request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvertToProjectSubmit = async (e) => {
    e.preventDefault();
    if (!projectData.name.trim()) {
      setActionError('Project name is required.');
      return;
    }
    setSubmitting(true);
    setActionError('');
    try {
      const res = await apiClient.post(`/it/requests/${selectedRequest._id}/convert-to-project`, projectData);
      setIsConvertProjectOpen(false);
      notify(`Converted to IT Project ${res.data?.data?.project?.projectId || ''}`);
      await refreshAll(res.data?.data?.request || null);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to convert to IT Project');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvertToTaskSubmit = async (e) => {
    e.preventDefault();
    if (!taskData.title.trim()) {
      setActionError('Task title is required.');
      return;
    }
    setSubmitting(true);
    setActionError('');
    try {
      const res = await apiClient.post(`/it/requests/${selectedRequest._id}/convert-to-task`, taskData);
      setIsConvertTaskOpen(false);
      notify(`Converted to IT Task ${res.data?.data?.task?.taskId || ''}`);
      await refreshAll(res.data?.data?.request || null);
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to convert to IT Task');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetFilters = () => {
    setScopeFilter('all');
    setCategoryFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setSlaFilter('all');
    setOwnerFilter('all');
    setSortBy('createdAt');
    setSortOrder('desc');
    setSearchInput('');
    setAppliedSearch('');
    setPage(1);
  };

  const buildReportRows = (records = []) =>
    records.map((r) => ({
      'Request ID': r.requestId || '',
      Title: r.title || '',
      Category: r.category || '',
      Priority: r.priority || '',
      Status: r.status || '',
      Requester: r.requesterName || '',
      Assignee: r.ownerName || 'Unassigned',
      Client: r.clientName || 'Internal',
      'SLA Status': r.slaStatus || '',
      'Escalated': r.isEscalated ? 'Yes' : 'No',
      'Due / SLA Target': formatDate(r.slaDueAt || r.dueDate),
      'Linked Project': r.linkedProjectName || '',
      'Linked Task': r.linkedTaskTitle || '',
      Created: formatDate(r.createdAt),
    }));

  const handleExportCSV = () => {
    const rows = buildReportRows(reportResult?.records || []);
    if (!rows.length) return notify('No report records to export', 'error');
    const headers = Object.keys(rows[0]);
    const csvLines = [
      headers.join(','),
      ...rows.map((row) =>
        headers.map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ITSM_Technical_Requests_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    notify('Exported CSV report');
  };

  const handleExportXLSX = () => {
    const rows = buildReportRows(reportResult?.records || []);
    if (!rows.length) return notify('No report records to export', 'error');
    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.json_to_sheet([reportResult.summary || {}]);
    const wsData = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');
    XLSX.utils.book_append_sheet(wb, wsData, 'Technical Requests');
    XLSX.writeFile(wb, `ITSM_Technical_Requests_${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify('Exported Excel (.xlsx) report');
  };

  const handleExportPDF = () => {
    const rows = buildReportRows(reportResult?.records || []);
    if (!rows.length) return notify('No report records to export', 'error');
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text('ASHA SM TECHNOLOGIES — ITSM Technical Requests Report', 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString()} | Records: ${rows.length}`, 14, 23);

    const sum = reportResult?.summary || {};
    doc.text(
      `Total: ${sum.totalRequests ?? rows.length} | Pending: ${sum.pending ?? 0} | Approved: ${sum.approved ?? 0} | Converted: ${sum.converted ?? 0} | Overdue: ${sum.overdue ?? 0} | Escalated: ${sum.escalated ?? 0}`,
      14,
      30
    );

    let y = 40;
    doc.setFontSize(8);
    rows.slice(0, 35).forEach((r, i) => {
      if (y > 190) {
        doc.addPage();
        y = 18;
      }
      const line = `${i + 1}. [${r['Request ID']}] ${r.Title.slice(0, 40)} | ${r.Category} | ${r.Priority} | ${r.Status} | Owner: ${r.Assignee} | SLA: ${r['SLA Status']}`;
      doc.text(line, 14, y);
      y += 6;
    });

    doc.save(`ITSM_Technical_Requests_${new Date().toISOString().slice(0, 10)}.pdf`);
    notify('Exported PDF report');
  };

  const canEditSelected = useMemo(() => {
    if (!selectedRequest) return false;
    if (perms.canApproveReject) return true;
    const isReq = String(selectedRequest.requester?._id || selectedRequest.requester || '') === ctx.userId;
    return isReq && ['Draft', 'Submitted', 'More Info Requested', 'Revision Requested'].includes(selectedRequest.status);
  }, [selectedRequest, perms.canApproveReject, ctx.userId]);

  return (
    <div className="itsm-root" data-testid="technical-requests-master">
      {/* ── Hero Header ── */}
      <div className="itsm-hero-bar">
        <div className="itsm-hero-left">
          <div className="itsm-hero-title-row">
            <h2 className="itsm-hero-title">IT Service Management — Technical Requests</h2>
            <span className="itsm-role-badge" data-testid="itsm-role-badge">
              {getRoleLabel(ctx.itsmRole)}
            </span>
          </div>
          <p className="itsm-hero-sub">
            End-to-end IT request intake, SLA tracking, escalation, team workload balancing, and Project/Task conversion backed by MongoDB Atlas.
          </p>
        </div>
        <div className="itsm-hero-actions">
          <button
            type="button"
            className="itsm-btn itsm-btn-primary"
            onClick={openCreateModal}
            id="btn-new-request"
            data-testid="create-request-btn"
          >
            + New Request
          </button>
          <button
            type="button"
            className="itsm-btn itsm-btn-outline-dark"
            onClick={() => refreshAll()}
            disabled={loading}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {/* ── Sub-Navigation Tabs ── */}
      <div className="itsm-view-tabs" role="tablist">
        <button
          type="button"
          className={`itsm-view-tab ${activeView === 'queue' ? 'active' : ''}`}
          onClick={() => setActiveView('queue')}
        >
          Service Queue <span className="itsm-tab-count">{summary.total}</span>
        </button>
        <button
          type="button"
          className={`itsm-view-tab ${activeView === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveView('analytics')}
        >
          Live SLA &amp; Analytics
        </button>
        {perms.canViewWorkload && (
          <button
            type="button"
            className={`itsm-view-tab ${activeView === 'workload' ? 'active' : ''}`}
            onClick={() => setActiveView('workload')}
          >
            IT Team Workload <span className="itsm-tab-count">{meta.itTeamWorkload?.length || 0}</span>
          </button>
        )}
        <button
          type="button"
          className={`itsm-view-tab ${activeView === 'reports' ? 'active' : ''}`}
          onClick={() => setActiveView('reports')}
        >
          Reports &amp; Export
        </button>
      </div>

      {toast.text && (
        <div className={`itsm-toast ${toast.type}`}>
          <span>{toast.type === 'success' ? '✓' : '⚠️'} {toast.text}</span>
          <button
            type="button"
            className="itsm-btn itsm-btn-sm itsm-btn-outline"
            onClick={() => setToast({ type: 'success', text: '' })}
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="itsm-toast error">
          <span>⚠️ {error}</span>
          <button type="button" className="itsm-btn itsm-btn-sm itsm-btn-outline" onClick={loadRequests}>
            Retry
          </button>
        </div>
      )}

      {/* ── Overdue / Escalation Alert Banner ── */}
      {(summary.overdue > 0 || summary.escalated > 0) && activeView === 'queue' && (
        <div className="itsm-sla-alert">
          <div className="itsm-sla-alert-text">
            <span>⚠️ SLA Attention Required:</span>
            {summary.overdue > 0 && <span>{summary.overdue} overdue request(s)</span>}
            {summary.overdue > 0 && summary.escalated > 0 && <span>•</span>}
            {summary.escalated > 0 && <span>{summary.escalated} escalated request(s)</span>}
          </div>
          <div className="itsm-sla-alert-actions">
            {summary.overdue > 0 && (
              <button
                type="button"
                className="itsm-btn itsm-btn-sm itsm-btn-danger-soft"
                onClick={() => {
                  setSlaFilter('overdue');
                  setPage(1);
                }}
              >
                View Overdue
              </button>
            )}
            {summary.escalated > 0 && (
              <button
                type="button"
                className="itsm-btn itsm-btn-sm itsm-btn-outline"
                onClick={() => {
                  setSlaFilter('escalated');
                  setPage(1);
                }}
              >
                View Escalated
              </button>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 1: SERVICE QUEUE
         ===================================================================== */}
      {activeView === 'queue' && (
        <>
          {/* KPI Strip */}
          <div className="itsm-kpi-grid">
            <div className="itsm-kpi-card" onClick={handleResetFilters}>
              <span className="itsm-kpi-label">Total Requests</span>
              <span className="itsm-kpi-val">{summary.total}</span>
            </div>
            <div
              className="itsm-kpi-card is-orange"
              onClick={() => {
                setStatusFilter('Submitted');
                setPage(1);
              }}
            >
              <span className="itsm-kpi-label">Awaiting Triage</span>
              <span className="itsm-kpi-val orange">{summary.submitted}</span>
            </div>
            <div
              className="itsm-kpi-card"
              onClick={() => {
                setStatusFilter('Under Review');
                setPage(1);
              }}
            >
              <span className="itsm-kpi-label">Under Review</span>
              <span className="itsm-kpi-val">{summary.underReview}</span>
            </div>
            <div
              className="itsm-kpi-card is-danger"
              onClick={() => {
                setSlaFilter('overdue');
                setPage(1);
              }}
            >
              <span className="itsm-kpi-label">Overdue SLA</span>
              <span className={`itsm-kpi-val ${summary.overdue > 0 ? 'danger' : ''}`}>
                {summary.overdue}
              </span>
            </div>
            <div
              className="itsm-kpi-card is-orange"
              onClick={() => {
                setSlaFilter('escalated');
                setPage(1);
              }}
            >
              <span className="itsm-kpi-label">Escalated</span>
              <span className="itsm-kpi-val orange">{summary.escalated}</span>
            </div>
            <div
              className="itsm-kpi-card"
              onClick={() => {
                if (perms.canViewAll) {
                  setOwnerFilter('unassigned');
                } else {
                  setStatusFilter('Approved');
                }
                setPage(1);
              }}
            >
              <span className="itsm-kpi-label">
                {perms.canViewAll ? 'Unassigned Queue' : 'Approved / Converted'}
              </span>
              <span className="itsm-kpi-val">
                {perms.canViewAll ? summary.unassigned : summary.approved + summary.converted}
              </span>
            </div>
          </div>

          {/* Filters, Scope, Sort & Search */}
          <div className="itsm-filter-panel">
            <div className="itsm-scope-row">
              <div className="itsm-scope-pills">
                <button
                  type="button"
                  className={`itsm-scope-pill ${scopeFilter === 'all' && slaFilter === 'all' && ownerFilter === 'all' ? 'active' : ''}`}
                  onClick={() => {
                    setScopeFilter('all');
                    setSlaFilter('all');
                    setOwnerFilter('all');
                    setPage(1);
                  }}
                >
                  All Authorized
                </button>
                <button
                  type="button"
                  className={`itsm-scope-pill ${scopeFilter === 'mine' ? 'active' : ''}`}
                  onClick={() => {
                    setScopeFilter('mine');
                    setPage(1);
                  }}
                >
                  Submitted by Me
                </button>
                {perms.canViewAll && (
                  <>
                    <button
                      type="button"
                      className={`itsm-scope-pill ${scopeFilter === 'assigned' ? 'active' : ''}`}
                      onClick={() => {
                        setScopeFilter('assigned');
                        setPage(1);
                      }}
                    >
                      Assigned to Me
                    </button>
                    <button
                      type="button"
                      className={`itsm-scope-pill ${ownerFilter === 'unassigned' ? 'active' : ''}`}
                      onClick={() => {
                        setOwnerFilter(ownerFilter === 'unassigned' ? 'all' : 'unassigned');
                        setPage(1);
                      }}
                    >
                      Unassigned ({summary.unassigned})
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className={`itsm-scope-pill ${slaFilter === 'overdue' ? 'active' : ''}`}
                  onClick={() => {
                    setSlaFilter(slaFilter === 'overdue' ? 'all' : 'overdue');
                    setPage(1);
                  }}
                >
                  Overdue ({summary.overdue})
                </button>
              </div>

              <button type="button" className="itsm-btn itsm-btn-sm itsm-btn-outline" onClick={handleResetFilters}>
                Reset All Filters
              </button>
            </div>

            <div className="itsm-filter-controls">
              <select
                className="itsm-select"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Category Filter"
                data-testid="category-filter"
              >
                <option value="all">All Categories</option>
                {(meta.categories || DEFAULT_CATEGORIES).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <select
                className="itsm-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Status Filter"
                data-testid="status-filter"
              >
                <option value="all">All Statuses</option>
                {(meta.statuses || DEFAULT_STATUSES).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <select
                className="itsm-select"
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Priority Filter"
              >
                <option value="all">All Priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>

              <select
                className="itsm-select"
                value={slaFilter}
                onChange={(e) => {
                  setSlaFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="SLA Filter"
              >
                <option value="all">All SLA States</option>
                <option value="overdue">Overdue</option>
                <option value="due_soon">Due Soon (&le;8h)</option>
                <option value="escalated">Escalated</option>
                <option value="on_track">On Track</option>
              </select>

              {perms.canViewWorkload && (
                <select
                  className="itsm-select"
                  value={ownerFilter}
                  onChange={(e) => {
                    setOwnerFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Assignee Filter"
                >
                  <option value="all">All Assignees</option>
                  <option value="unassigned">Unassigned Only</option>
                  {meta.itTeamWorkload.map((w) => (
                    <option key={w._id} value={w._id}>
                      {w.name} ({w.activeRequests})
                    </option>
                  ))}
                </select>
              )}

              <select
                className="itsm-select"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(':');
                  setSortBy(sb);
                  setSortOrder(so);
                  setPage(1);
                }}
                aria-label="Sort Requests"
              >
                <option value="createdAt:desc">Sort: Newest First</option>
                <option value="createdAt:asc">Sort: Oldest First</option>
                <option value="slaDueAt:asc">Sort: SLA Target (Earliest)</option>
                <option value="dueDate:asc">Sort: Due Date (Earliest)</option>
                <option value="priority:desc">Sort: Priority</option>
                <option value="updatedAt:desc">Sort: Recently Updated</option>
              </select>
            </div>

            <form
              className="itsm-search-row"
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedSearch(searchInput);
                setPage(1);
              }}
            >
              <div className="itsm-search-wrap">
                <input
                  type="text"
                  className="itsm-input"
                  placeholder="Search by Request ID, title, scope, client, requester, or IT owner..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  data-testid="search-input"
                />
              </div>
              <button type="submit" className="itsm-btn itsm-btn-sm itsm-btn-dark">
                Search
              </button>
              <select
                className="itsm-select"
                style={{ width: '115px' }}
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
              >
                <option value={10}>10 / page</option>
                <option value={15}>15 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </form>
          </div>

          {/* Table */}
          <div className="itsm-table-card">
            {loading ? (
              <div className="itsm-empty">
                <p>Loading Technical Requests from MongoDB Atlas...</p>
              </div>
            ) : requests.length === 0 ? (
              <div className="itsm-empty">
                <h3 style={{ margin: 0, color: '#0f172a' }}>No Technical Requests Found</h3>
                <p style={{ margin: 0, fontSize: '0.84rem' }}>
                  Adjust your filters or submit a new technical request.
                </p>
                <button type="button" className="itsm-btn itsm-btn-primary" onClick={openCreateModal}>
                  + Submit Technical Request
                </button>
              </div>
            ) : (
              <div className="itsm-table-wrap">
                <table className="itsm-table" data-testid="technical-requests-table">
                  <thead>
                    <tr>
                      <th>Request ID</th>
                      <th>Title &amp; Client</th>
                      <th>Category</th>
                      <th>Requester</th>
                      <th>IT Assignee</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>SLA</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((req) => (
                      <tr key={req._id} data-testid={`request-row-${req.requestId}`}>
                        <td>
                          <button type="button" className="itsm-id-btn" onClick={() => openDetailWorkspace(req)}>
                            {req.requestId}
                          </button>
                          {req.isEscalated && (
                            <div style={{ marginTop: '4px' }}>
                              <span className="itsm-pill itsm-pill-red">Escalated L{req.escalationLevel || 1}</span>
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{req.title}</div>
                          <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                            {req.clientName ? `Client: ${req.clientName}` : 'Internal Request'}
                            {req.comments?.length > 0 ? ` • ${req.comments.length} comment(s)` : ''}
                            {req.attachments?.length > 0 ? ` • ${req.attachments.length} file(s)` : ''}
                          </div>
                        </td>
                        <td>{req.category}</td>
                        <td>{req.requesterName || 'Employee'}</td>
                        <td>
                          {req.ownerName ? (
                            <span style={{ fontWeight: 600 }}>{req.ownerName}</span>
                          ) : (
                            <span className="itsm-pill itsm-pill-gray">Unassigned</span>
                          )}
                        </td>
                        <td>
                          <span className={`itsm-pill ${getPriorityPillClass(req.priority)}`}>
                            {req.priority}
                          </span>
                        </td>
                        <td>
                          <span className={`itsm-pill ${getStatusPillClass(req.status)}`}>
                            {req.status}
                          </span>
                        </td>
                        <td>
                          <span className={`itsm-pill ${getSlaPillClass(req.slaStatus)}`}>
                            {req.slaStatus}
                          </span>
                          <div style={{ fontSize: '0.71rem', color: '#64748b', marginTop: '3px' }}>
                            {formatRemaining(req)}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="itsm-btn itsm-btn-sm itsm-btn-dark"
                              onClick={() => openDetailWorkspace(req)}
                              data-testid={`view-details-${req.requestId}`}
                            >
                              Open
                            </button>
                            {perms.canSelfAssign && !req.owner && (
                              <button
                                type="button"
                                className="itsm-btn itsm-btn-sm itsm-btn-outline"
                                onClick={() => handleSelfClaim(req)}
                                disabled={submitting}
                              >
                                Claim
                              </button>
                            )}
                            {perms.canApproveReject && req.status === 'Submitted' && (
                              <button
                                type="button"
                                className="itsm-btn itsm-btn-sm itsm-btn-success-soft"
                                onClick={() => handleApprove(req._id)}
                                disabled={submitting}
                              >
                                Approve
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Footer */}
            <div className="itsm-pagination">
              <span>
                Showing {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}–
                {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} request(s)
              </span>
              <div className="itsm-page-controls">
                <button
                  type="button"
                  className="itsm-btn itsm-btn-sm itsm-btn-outline"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ← Prev
                </button>
                <span style={{ fontWeight: 700, padding: '0 6px', color: '#0f172a' }}>
                  Page {pagination.page} / {pagination.totalPages}
                </span>
                <button
                  type="button"
                  className="itsm-btn itsm-btn-sm itsm-btn-outline"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* =====================================================================
          VIEW 2: LIVE SLA & ANALYTICS
         ===================================================================== */}
      {activeView === 'analytics' && (
        <div className="itsm-root">
          {analyticsLoading || !analytics ? (
            <div className="itsm-card">
              <p style={{ margin: 0 }}>Aggregating live MongoDB SLA &amp; request analytics...</p>
            </div>
          ) : (
            <>
              <div className="itsm-kpi-grid">
                <div className="itsm-kpi-card">
                  <span className="itsm-kpi-label">Total Scoped</span>
                  <span className="itsm-kpi-val">{analytics.kpis.total}</span>
                </div>
                <div className="itsm-kpi-card is-orange">
                  <span className="itsm-kpi-label">Open Active</span>
                  <span className="itsm-kpi-val orange">{analytics.kpis.openCount}</span>
                </div>
                <div className="itsm-kpi-card">
                  <span className="itsm-kpi-label">SLA Compliance</span>
                  <span className="itsm-kpi-val">{analytics.kpis.slaComplianceRate}%</span>
                </div>
                <div className="itsm-kpi-card">
                  <span className="itsm-kpi-label">Avg Resolution</span>
                  <span className="itsm-kpi-val">{analytics.kpis.avgResolutionHours}h</span>
                </div>
                <div className="itsm-kpi-card is-danger">
                  <span className="itsm-kpi-label">Overdue</span>
                  <span className="itsm-kpi-val danger">{analytics.kpis.overdueCount}</span>
                </div>
                <div className="itsm-kpi-card is-orange">
                  <span className="itsm-kpi-label">Due Soon (&le;8h)</span>
                  <span className="itsm-kpi-val orange">{analytics.kpis.dueSoonCount}</span>
                </div>
              </div>

              <div className="itsm-analytics-grid">
                <div className="itsm-card">
                  <h3 className="itsm-card-title">Requests by Status</h3>
                  <div className="itsm-bar-list">
                    {Object.entries(analytics.byStatus || {}).map(([k, v]) => (
                      <div key={k} className="itsm-bar-item">
                        <div className="itsm-bar-meta">
                          <span>{k}</span>
                          <span>{v}</span>
                        </div>
                        <div className="itsm-bar-track">
                          <div
                            className="itsm-bar-fill"
                            style={{ width: `${analytics.kpis.total ? Math.round((v / analytics.kpis.total) * 100) : 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="itsm-card">
                  <h3 className="itsm-card-title">Requests by Priority</h3>
                  <div className="itsm-bar-list">
                    {Object.entries(analytics.byPriority || {}).map(([k, v]) => (
                      <div key={k} className="itsm-bar-item">
                        <div className="itsm-bar-meta">
                          <span>{k}</span>
                          <span>{v}</span>
                        </div>
                        <div className="itsm-bar-track">
                          <div
                            className="itsm-bar-fill dark"
                            style={{ width: `${analytics.kpis.total ? Math.round((v / analytics.kpis.total) * 100) : 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="itsm-card">
                  <h3 className="itsm-card-title">Requests by Category</h3>
                  <div className="itsm-bar-list">
                    {Object.entries(analytics.byCategory || {}).map(([k, v]) => (
                      <div key={k} className="itsm-bar-item">
                        <div className="itsm-bar-meta">
                          <span>{k}</span>
                          <span>{v}</span>
                        </div>
                        <div className="itsm-bar-track">
                          <div
                            className="itsm-bar-fill"
                            style={{ width: `${analytics.kpis.total ? Math.round((v / analytics.kpis.total) * 100) : 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="itsm-card">
                  <h3 className="itsm-card-title">14-Day Intake vs Resolution Trend</h3>
                  <div className="itsm-bar-list">
                    {(analytics.recentTrend || []).slice(-7).map((d) => (
                      <div key={d.date} className="itsm-bar-item">
                        <div className="itsm-bar-meta">
                          <span>{d.date}</span>
                          <span>Created: {d.created} | Resolved: {d.resolved}</span>
                        </div>
                        <div className="itsm-bar-track">
                          <div
                            className="itsm-bar-fill"
                            style={{ width: `${Math.min(100, d.created * 20)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* =====================================================================
          VIEW 3: IT TEAM WORKLOAD (IT Manager & IT Employees)
         ===================================================================== */}
      {activeView === 'workload' && perms.canViewWorkload && (
        <div className="itsm-card">
          <div className="itsm-card-title">
            <span>IT Employee Assignment &amp; Live Workload Distribution</span>
            <button type="button" className="itsm-btn itsm-btn-sm itsm-btn-outline" onClick={loadMeta}>
              ↻ Sync Workload
            </button>
          </div>
          {meta.itTeamWorkload.length === 0 ? (
            <div className="itsm-empty">No active IT / Tech team members found in database.</div>
          ) : (
            <div className="itsm-workload-grid">
              {meta.itTeamWorkload.map((member) => (
                <div
                  key={member._id}
                  className={`itsm-worker-card ${member.capacityStatus.toLowerCase()}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>{member.name}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        {member.designation} • {member.department}
                      </div>
                    </div>
                    <span
                      className={`itsm-pill ${
                        member.capacityStatus === 'Overloaded'
                          ? 'itsm-pill-red'
                          : member.capacityStatus === 'Busy'
                          ? 'itsm-pill-orange'
                          : 'itsm-pill-green'
                      }`}
                    >
                      {member.capacityStatus}
                    </span>
                  </div>

                  <div className="itsm-worker-stats">
                    <div>
                      <span className="itsm-worker-stat-num">{member.activeRequests}</span>
                      <span className="itsm-worker-stat-lbl">Requests</span>
                    </div>
                    <div>
                      <span className="itsm-worker-stat-num">{member.openTasks}</span>
                      <span className="itsm-worker-stat-lbl">Open Tasks</span>
                    </div>
                    <div>
                      <span
                        className="itsm-worker-stat-num"
                        style={{ color: member.overdueRequests > 0 ? '#dc2626' : '#0f172a' }}
                      >
                        {member.overdueRequests}
                      </span>
                      <span className="itsm-worker-stat-lbl">Overdue</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: '#64748b' }}>
                    <span>Logged: {member.loggedHours}h</span>
                    <button
                      type="button"
                      className="itsm-btn itsm-btn-sm itsm-btn-dark"
                      onClick={() => {
                        setOwnerFilter(member._id);
                        setActiveView('queue');
                        setPage(1);
                      }}
                    >
                      View Queue →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          VIEW 4: REPORTS & EXPORT
         ===================================================================== */}
      {activeView === 'reports' && (
        <div className="itsm-root">
          <div className="itsm-filter-panel">
            <div className="itsm-scope-row">
              <strong style={{ fontSize: '0.94rem' }}>Technical Requests Operational Report</strong>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" className="itsm-btn itsm-btn-sm itsm-btn-outline" onClick={handleExportCSV}>
                  Export CSV
                </button>
                <button type="button" className="itsm-btn itsm-btn-sm itsm-btn-dark" onClick={handleExportXLSX}>
                  Export Excel (.xlsx)
                </button>
                <button type="button" className="itsm-btn itsm-btn-sm itsm-btn-primary" onClick={handleExportPDF}>
                  Export PDF
                </button>
              </div>
            </div>

            <div className="itsm-filter-controls">
              <select
                className="itsm-select"
                value={reportFilters.period}
                onChange={(e) => setReportFilters((p) => ({ ...p, period: e.target.value }))}
              >
                <option value="today">Today</option>
                <option value="last_7_days">Last 7 Days</option>
                <option value="last_30_days">Last 30 Days</option>
                <option value="this_quarter">This Quarter</option>
                <option value="this_year">This Year</option>
                <option value="all_time">All Time</option>
              </select>

              <select
                className="itsm-select"
                value={reportFilters.status}
                onChange={(e) => setReportFilters((p) => ({ ...p, status: e.target.value }))}
              >
                <option value="all">All Statuses</option>
                {(meta.statuses || DEFAULT_STATUSES).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <select
                className="itsm-select"
                value={reportFilters.category}
                onChange={(e) => setReportFilters((p) => ({ ...p, category: e.target.value }))}
              >
                <option value="all">All Categories</option>
                {(meta.categories || DEFAULT_CATEGORIES).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <select
                className="itsm-select"
                value={reportFilters.priority}
                onChange={(e) => setReportFilters((p) => ({ ...p, priority: e.target.value }))}
              >
                <option value="all">All Priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          {reportResult && (
            <>
              <div className="itsm-kpi-grid">
                <div className="itsm-kpi-card">
                  <span className="itsm-kpi-label">Total Records</span>
                  <span className="itsm-kpi-val">{reportResult.summary?.totalRequests ?? 0}</span>
                </div>
                <div className="itsm-kpi-card is-orange">
                  <span className="itsm-kpi-label">Pending</span>
                  <span className="itsm-kpi-val orange">{reportResult.summary?.pending ?? 0}</span>
                </div>
                <div className="itsm-kpi-card">
                  <span className="itsm-kpi-label">Approved</span>
                  <span className="itsm-kpi-val">{reportResult.summary?.approved ?? 0}</span>
                </div>
                <div className="itsm-kpi-card">
                  <span className="itsm-kpi-label">Converted</span>
                  <span className="itsm-kpi-val">{reportResult.summary?.converted ?? 0}</span>
                </div>
                <div className="itsm-kpi-card is-danger">
                  <span className="itsm-kpi-label">Overdue</span>
                  <span className="itsm-kpi-val danger">{reportResult.summary?.overdue ?? 0}</span>
                </div>
                <div className="itsm-kpi-card is-orange">
                  <span className="itsm-kpi-label">Escalated</span>
                  <span className="itsm-kpi-val orange">{reportResult.summary?.escalated ?? 0}</span>
                </div>
              </div>

              <div className="itsm-table-card">
                {reportLoading ? (
                  <div className="itsm-empty">Generating live MongoDB report...</div>
                ) : (reportResult.records || []).length === 0 ? (
                  <div className="itsm-empty">No records matched the selected report filters.</div>
                ) : (
                  <div className="itsm-table-wrap">
                    <table className="itsm-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Title</th>
                          <th>Category</th>
                          <th>Priority</th>
                          <th>Status</th>
                          <th>Assignee</th>
                          <th>SLA</th>
                          <th>Created</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportResult.records.map((r) => (
                          <tr key={r._id}>
                            <td>
                              <button type="button" className="itsm-id-btn" onClick={() => openDetailWorkspace(r)}>
                                {r.requestId}
                              </button>
                            </td>
                            <td>{r.title}</td>
                            <td>{r.category}</td>
                            <td><span className={`itsm-pill ${getPriorityPillClass(r.priority)}`}>{r.priority}</span></td>
                            <td><span className={`itsm-pill ${getStatusPillClass(r.status)}`}>{r.status}</span></td>
                            <td>{r.ownerName || 'Unassigned'}</td>
                            <td><span className={`itsm-pill ${getSlaPillClass(r.slaStatus)}`}>{r.slaStatus}</span></td>
                            <td>{formatDate(r.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* =====================================================================
          MODAL: CREATE / EDIT TECHNICAL REQUEST
         ===================================================================== */}
      {isFormOpen && (
        <div className="itsm-modal-overlay" role="dialog" aria-modal="true">
          <div className="itsm-modal">
            <div className="itsm-modal-head">
              <h3>{editingRequest ? `Edit ${editingRequest.requestId}` : 'Submit Technical Request'}</h3>
              <button type="button" className="itsm-modal-close" onClick={() => setIsFormOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={(e) => handleSaveRequest(e, false)}>
              <div className="itsm-modal-body">
                {formError && <div className="itsm-toast error">{formError}</div>}

                <div className="itsm-form-grid">
                  <div className="itsm-field itsm-form-full">
                    <label>Request Title *</label>
                    <input
                      type="text"
                      className="itsm-input"
                      required
                      placeholder="e.g. Deploy SSL & Custom CRM Portal Integration"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      data-testid="request-title-input"
                    />
                  </div>

                  <div className="itsm-field">
                    <label>Category *</label>
                    <select
                      className="itsm-select"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      data-testid="request-category-select"
                    >
                      {(meta.categories || DEFAULT_CATEGORIES).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  <div className="itsm-field">
                    <label>Client (From CRM)</label>
                    <select
                      className="itsm-select"
                      value={form.client}
                      onChange={(e) => {
                        const c = meta.clients.find((item) => item._id === e.target.value);
                        setForm({
                          ...form,
                          client: e.target.value,
                          clientName: c ? c.company || c.name : form.clientName,
                        });
                      }}
                    >
                      <option value="">Internal / Select Client</option>
                      {meta.clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.company || c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="itsm-field">
                    <label>Custom Client / Account Label</label>
                    <input
                      type="text"
                      className="itsm-input"
                      placeholder="Optional client name if not listed"
                      value={form.clientName}
                      onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                    />
                  </div>

                  <div className="itsm-field">
                    <label>Priority</label>
                    <select
                      className="itsm-select"
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    >
                      <option value="Low">Low (96h SLA)</option>
                      <option value="Medium">Medium (48h SLA)</option>
                      <option value="High">High (24h SLA)</option>
                      <option value="Urgent">Urgent (8h SLA)</option>
                    </select>
                  </div>

                  <div className="itsm-field">
                    <label>Business Impact</label>
                    <select
                      className="itsm-select"
                      value={form.businessImpact}
                      onChange={(e) => setForm({ ...form, businessImpact: e.target.value })}
                    >
                      <option value="Low">Low</option>
                      <option value="Moderate">Moderate</option>
                      <option value="High">High</option>
                      <option value="Severe">Severe</option>
                    </select>
                  </div>

                  <div className="itsm-field">
                    <label>Urgency</label>
                    <select
                      className="itsm-select"
                      value={form.urgency}
                      onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                    >
                      <option value="Standard">Standard</option>
                      <option value="Expedited">Expedited</option>
                      <option value="Critical">Critical</option>
                    </select>
                  </div>

                  <div className="itsm-field">
                    <label>Target Due Date</label>
                    <input
                      type="date"
                      className="itsm-input"
                      value={form.dueDate}
                      onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    />
                  </div>

                  {!editingRequest && perms.canAssignAny && (
                    <div className="itsm-field">
                      <label>Initial IT Assignee (Optional)</label>
                      <select
                        className="itsm-select"
                        value={form.owner}
                        onChange={(e) => setForm({ ...form, owner: e.target.value })}
                      >
                        <option value="">Unassigned Queue</option>
                        {meta.itTeamWorkload.map((w) => (
                          <option key={w._id} value={w._id}>
                            {w.name} — {w.activeRequests} req / {w.openTasks} tasks ({w.capacityStatus})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="itsm-field itsm-form-full">
                    <label>Technical Scope &amp; Specifications</label>
                    <textarea
                      rows={4}
                      className="itsm-textarea"
                      placeholder="Outline requirements, stack, credentials needed, acceptance criteria..."
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="itsm-modal-foot">
                <button type="button" className="itsm-btn itsm-btn-outline" onClick={() => setIsFormOpen(false)}>
                  Cancel
                </button>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {!editingRequest && (
                    <button
                      type="button"
                      className="itsm-btn itsm-btn-dark"
                      disabled={submitting}
                      onClick={() => handleSaveRequest(null, true)}
                    >
                      Save Draft
                    </button>
                  )}
                  <button
                    type="submit"
                    className="itsm-btn itsm-btn-primary"
                    disabled={submitting}
                    data-testid="submit-request-form-btn"
                  >
                    {submitting
                      ? 'Saving...'
                      : editingRequest
                      ? 'Save Changes'
                      : 'Submit Technical Request'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: FULL ITSM WORKSPACE DRAWER
         ===================================================================== */}
      {isDetailOpen && selectedRequest && (
        <div className="itsm-modal-overlay" role="dialog" aria-modal="true">
          <div className="itsm-modal itsm-modal-xl">
            <div className="itsm-modal-head">
              <div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                  <span className="itsm-pill itsm-pill-orange">{selectedRequest.requestId}</span>
                  <span className={`itsm-pill ${getStatusPillClass(selectedRequest.status)}`}>
                    {selectedRequest.status}
                  </span>
                  <span className={`itsm-pill ${getSlaPillClass(selectedRequest.slaStatus)}`}>
                    SLA: {selectedRequest.slaStatus} ({formatRemaining(selectedRequest)})
                  </span>
                </div>
                <h3>{selectedRequest.title}</h3>
              </div>
              <button type="button" className="itsm-modal-close" onClick={() => setIsDetailOpen(false)}>
                ✕
              </button>
            </div>

            <div className="itsm-modal-body">
              <div className="itsm-drawer-tabs">
                <button
                  type="button"
                  className={`itsm-drawer-tab ${drawerTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setDrawerTab('overview')}
                >
                  Overview &amp; Triage
                </button>
                <button
                  type="button"
                  className={`itsm-drawer-tab ${drawerTab === 'comments' ? 'active' : ''}`}
                  onClick={() => setDrawerTab('comments')}
                >
                  Comments &amp; Info ({(selectedRequest.comments?.length || 0) + (selectedRequest.infoRequests?.length || 0)})
                </button>
                <button
                  type="button"
                  className={`itsm-drawer-tab ${drawerTab === 'attachments' ? 'active' : ''}`}
                  onClick={() => setDrawerTab('attachments')}
                >
                  Attachments ({selectedRequest.attachments?.length || 0})
                </button>
                <button
                  type="button"
                  className={`itsm-drawer-tab ${drawerTab === 'history' ? 'active' : ''}`}
                  onClick={() => setDrawerTab('history')}
                >
                  Activity History ({selectedRequest.history?.length || 0})
                </button>
              </div>

              {detailLoading && (
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>Syncing latest details from MongoDB Atlas...</div>
              )}

              {/* ── DRAWER TAB 1: OVERVIEW & TRIAGE ── */}
              {drawerTab === 'overview' && (
                <>
                  <div className="itsm-kv-grid">
                    <div className="itsm-kv-item">
                      <span className="itsm-kv-label">Category</span>
                      <span className="itsm-kv-val">{selectedRequest.category}</span>
                    </div>
                    <div className="itsm-kv-item">
                      <span className="itsm-kv-label">Priority</span>
                      {perms.canApproveReject ? (
                        <select
                          className="itsm-select"
                          value={selectedRequest.priority}
                          disabled={submitting}
                          onChange={(e) => handleQuickStatusOrPriority('priority', e.target.value)}
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Urgent">Urgent</option>
                        </select>
                      ) : (
                        <span className={`itsm-pill ${getPriorityPillClass(selectedRequest.priority)}`}>
                          {selectedRequest.priority}
                        </span>
                      )}
                    </div>
                    <div className="itsm-kv-item">
                      <span className="itsm-kv-label">Workflow Status</span>
                      {perms.canApproveReject ? (
                        <select
                          className="itsm-select"
                          value={selectedRequest.status}
                          disabled={submitting}
                          onChange={(e) => handleQuickStatusOrPriority('status', e.target.value)}
                        >
                          {(meta.statuses || DEFAULT_STATUSES).map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      ) : (
                        <span className={`itsm-pill ${getStatusPillClass(selectedRequest.status)}`}>
                          {selectedRequest.status}
                        </span>
                      )}
                    </div>
                    <div className="itsm-kv-item">
                      <span className="itsm-kv-label">Requester</span>
                      <span className="itsm-kv-val">{selectedRequest.requesterName || 'Employee'}</span>
                    </div>
                    <div className="itsm-kv-item">
                      <span className="itsm-kv-label">Assigned IT Owner</span>
                      <span className="itsm-kv-val">{selectedRequest.ownerName || 'Unassigned'}</span>
                    </div>
                    <div className="itsm-kv-item">
                      <span className="itsm-kv-label">Client</span>
                      <span className="itsm-kv-val">{selectedRequest.clientName || 'Internal'}</span>
                    </div>
                    <div className="itsm-kv-item">
                      <span className="itsm-kv-label">SLA Target / Due</span>
                      <span className="itsm-kv-val">{formatDateTime(selectedRequest.slaDueAt || selectedRequest.dueDate)}</span>
                    </div>
                    <div className="itsm-kv-item">
                      <span className="itsm-kv-label">Impact / Urgency</span>
                      <span className="itsm-kv-val">
                        {selectedRequest.businessImpact || 'Moderate'} / {selectedRequest.urgency || 'Standard'}
                      </span>
                    </div>
                  </div>

                  {selectedRequest.isEscalated && (
                    <div className="itsm-sla-alert">
                      <div className="itsm-sla-alert-text">
                        <span>🚨 Escalated (Level {selectedRequest.escalationLevel || 1}) by {selectedRequest.escalatedByName || 'User'}:</span>
                        <span>{selectedRequest.escalationReason}</span>
                      </div>
                    </div>
                  )}

                  {selectedRequest.rejectionReason && (
                    <div className="itsm-toast error">
                      <span>Rejection Reason: {selectedRequest.rejectionReason}</span>
                    </div>
                  )}

                  <div className="itsm-card">
                    <h4 style={{ margin: 0, fontSize: '0.88rem' }}>Technical Scope &amp; Deliverables</h4>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: '#334155', whiteSpace: 'pre-line' }}>
                      {selectedRequest.description || 'No detailed scope provided.'}
                    </p>
                  </div>

                  {selectedRequest.linkedProject && (
                    <div className="itsm-toast success">
                      <span>
                        Linked IT Project:{' '}
                        <strong>
                          {selectedRequest.linkedProject?.projectId || ''} {selectedRequest.linkedProjectName || selectedRequest.linkedProject?.name}
                        </strong>
                      </span>
                      {onNavigateTab && (
                        <button
                          type="button"
                          className="itsm-btn itsm-btn-sm itsm-btn-primary"
                          onClick={() => {
                            setIsDetailOpen(false);
                            onNavigateTab('projects');
                          }}
                        >
                          Open IT Projects →
                        </button>
                      )}
                    </div>
                  )}

                  {selectedRequest.linkedTask && (
                    <div className="itsm-toast success">
                      <span>
                        Linked IT Task:{' '}
                        <strong>
                          {selectedRequest.linkedTask?.taskId || ''} {selectedRequest.linkedTaskTitle || selectedRequest.linkedTask?.title}
                        </strong>
                      </span>
                      {onNavigateTab && (
                        <button
                          type="button"
                          className="itsm-btn itsm-btn-sm itsm-btn-dark"
                          onClick={() => {
                            setIsDetailOpen(false);
                            onNavigateTab('tasks');
                          }}
                        >
                          Open IT Tasks →
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* ── DRAWER TAB 2: COMMENTS & INFO REQUESTS ── */}
              {drawerTab === 'comments' && (
                <>
                  {selectedRequest.infoRequests?.length > 0 && (
                    <div className="itsm-card">
                      <h4 style={{ margin: 0, fontSize: '0.88rem' }}>Clarification &amp; Info Requests</h4>
                      {selectedRequest.infoRequests.map((item, idx) => (
                        <div key={item.infoId || idx} className="itsm-comment-item">
                          <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                            Q ({item.askedByName || 'IT'}): {item.question}
                          </div>
                          {item.response ? (
                            <div style={{ fontSize: '0.82rem', color: '#15803d', marginTop: '4px' }}>
                              A ({item.respondedByName || 'Requester'}): {item.response}
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="itsm-btn itsm-btn-sm itsm-btn-primary"
                              style={{ marginTop: '6px' }}
                              onClick={() => {
                                setActiveInfoItem(item);
                                setInfoResponseText('');
                                setActionError('');
                                setIsRespondOpen(true);
                              }}
                            >
                              Respond to Clarification
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="itsm-card">
                    <h4 style={{ margin: 0, fontSize: '0.88rem' }}>Discussion &amp; Work Notes</h4>
                    {(!selectedRequest.comments || selectedRequest.comments.length === 0) ? (
                      <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>No comments posted yet.</p>
                    ) : (
                      selectedRequest.comments.map((c, idx) => (
                        <div key={c.commentId || idx} className={`itsm-comment-item ${c.isInternal ? 'internal' : ''}`}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#64748b', marginBottom: '4px' }}>
                            <strong>
                              {c.userName || 'User'} {c.isInternal ? '• Internal IT Note' : ''}
                            </strong>
                            <span>{formatDateTime(c.createdAt)}</span>
                          </div>
                          <div style={{ fontSize: '0.84rem', whiteSpace: 'pre-line' }}>{c.content}</div>
                        </div>
                      ))
                    )}

                    <form onSubmit={handleAddComment} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <textarea
                        rows={3}
                        className="itsm-textarea"
                        placeholder="Add an update, technical note, or reply..."
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        {perms.canAddInternalNote ? (
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600 }}>
                            <input
                              type="checkbox"
                              checked={isInternalNote}
                              onChange={(e) => setIsInternalNote(e.target.checked)}
                            />
                            Internal IT Note (hidden from requester)
                          </label>
                        ) : (
                          <span />
                        )}
                        <button type="submit" className="itsm-btn itsm-btn-sm itsm-btn-primary" disabled={submitting || !commentText.trim()}>
                          Post Comment
                        </button>
                      </div>
                    </form>
                  </div>
                </>
              )}

              {/* ── DRAWER TAB 3: ATTACHMENTS ── */}
              {drawerTab === 'attachments' && (
                <div className="itsm-card">
                  <h4 style={{ margin: 0, fontSize: '0.88rem' }}>Request Attachments &amp; Reference Files</h4>

                  {(!selectedRequest.attachments || selectedRequest.attachments.length === 0) ? (
                    <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>No files attached yet.</p>
                  ) : (
                    selectedRequest.attachments.map((att) => (
                      <div
                        key={att.attachmentId}
                        className="itsm-comment-item"
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{att.name}</div>
                          <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                            Uploaded by {att.uploadedByName || 'User'} • {formatDateTime(att.uploadedAt)}
                            {att.size ? ` • ${Math.round(att.size / 1024)} KB` : ''}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="itsm-btn itsm-btn-sm itsm-btn-dark"
                            onClick={() => handleDownloadAttachment(att)}
                          >
                            Download / Open
                          </button>
                          {(perms.canAssignAny || String(att.uploadedBy || '') === ctx.userId) && (
                            <button
                              type="button"
                              className="itsm-btn itsm-btn-sm itsm-btn-danger-soft"
                              onClick={() => handleDeleteAttachment(att.attachmentId)}
                              disabled={submitting}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}

                  <form onSubmit={handleUploadAttachment} className="itsm-form-grid" style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
                    <div className="itsm-field">
                      <label>Upload File (Max 15 MB)</label>
                      <input
                        type="file"
                        className="itsm-input"
                        onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                      />
                    </div>
                    <div className="itsm-field">
                      <label>Or External Reference URL</label>
                      <input
                        type="url"
                        className="itsm-input"
                        placeholder="https://..."
                        value={attachmentLink.url}
                        onChange={(e) => setAttachmentLink({ ...attachmentLink, url: e.target.value })}
                      />
                    </div>
                    {attachmentLink.url && (
                      <div className="itsm-field itsm-form-full">
                        <label>Link Display Name</label>
                        <input
                          type="text"
                          className="itsm-input"
                          placeholder="e.g. Architecture Diagram"
                          value={attachmentLink.name}
                          onChange={(e) => setAttachmentLink({ ...attachmentLink, name: e.target.value })}
                        />
                      </div>
                    )}
                    <div className="itsm-form-full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" className="itsm-btn itsm-btn-sm itsm-btn-primary" disabled={submitting}>
                        {submitting ? 'Uploading...' : 'Add Attachment'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* ── DRAWER TAB 4: ACTIVITY HISTORY ── */}
              {drawerTab === 'history' && (
                <div className="itsm-card">
                  <h4 style={{ margin: 0, fontSize: '0.88rem' }}>MongoDB Audit &amp; Activity History</h4>
                  {(!selectedRequest.history || selectedRequest.history.length === 0) ? (
                    <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>No history entries recorded.</p>
                  ) : (
                    [...selectedRequest.history].reverse().map((h, idx) => (
                      <div key={idx} className="itsm-timeline-item">
                        <div style={{ fontWeight: 700, fontSize: '0.83rem', color: '#0f172a' }}>
                          {h.action} <span style={{ fontWeight: 500, color: '#64748b' }}>by {h.performedByName || 'System'}</span>
                        </div>
                        {(h.fromValue || h.toValue) && (
                          <div style={{ fontSize: '0.76rem', color: '#ea580c', fontWeight: 600 }}>
                            {h.fromValue ? `${h.fromValue} → ` : ''}{h.toValue}
                          </div>
                        )}
                        {h.note && <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: '2px' }}>{h.note}</div>}
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px' }}>{formatDateTime(h.timestamp)}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Footer Action Bar */}
            <div className="itsm-modal-foot">
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {canEditSelected && (
                  <button
                    type="button"
                    className="itsm-btn itsm-btn-sm itsm-btn-outline"
                    onClick={() => openEditModal(selectedRequest)}
                  >
                    Edit Request
                  </button>
                )}

                {perms.canAssignAny && (
                  <button
                    type="button"
                    className="itsm-btn itsm-btn-sm itsm-btn-dark"
                    onClick={() => {
                      setAssignOwnerId(selectedRequest.owner?._id || selectedRequest.owner || '');
                      setActionError('');
                      setIsAssignOpen(true);
                    }}
                  >
                    Assign IT Owner
                  </button>
                )}

                {!perms.canAssignAny && perms.canSelfAssign && !selectedRequest.owner && (
                  <button
                    type="button"
                    className="itsm-btn itsm-btn-sm itsm-btn-dark"
                    onClick={() => handleSelfClaim(selectedRequest)}
                    disabled={submitting}
                  >
                    Claim Request
                  </button>
                )}

                {perms.canApproveReject &&
                  !['Approved', 'Rejected', 'Converted to Project', 'Converted to Task', 'Closed', 'Archived'].includes(selectedRequest.status) && (
                    <>
                      <button
                        type="button"
                        className="itsm-btn itsm-btn-sm itsm-btn-success-soft"
                        onClick={() => handleApprove(selectedRequest._id)}
                        disabled={submitting}
                        data-testid="drawer-approve-btn"
                      >
                        ✓ Approve
                      </button>
                      <button
                        type="button"
                        className="itsm-btn itsm-btn-sm itsm-btn-outline"
                        onClick={() => {
                          setInfoQuestion('');
                          setActionError('');
                          setIsInfoOpen(true);
                        }}
                        disabled={submitting}
                        data-testid="drawer-request-info-btn"
                      >
                        ? Request Info
                      </button>
                      <button
                        type="button"
                        className="itsm-btn itsm-btn-sm itsm-btn-danger-soft"
                        onClick={() => {
                          setRejectReason('');
                          setActionError('');
                          setIsRejectOpen(true);
                        }}
                        disabled={submitting}
                        data-testid="drawer-reject-btn"
                      >
                        ✕ Reject
                      </button>
                    </>
                  )}

                {!['Approved', 'Rejected', 'Converted to Project', 'Converted to Task', 'Closed', 'Archived'].includes(selectedRequest.status) && (
                  <button
                    type="button"
                    className="itsm-btn itsm-btn-sm itsm-btn-danger-soft"
                    onClick={() => {
                      setEscalateForm({ reason: '', bumpPriority: true });
                      setActionError('');
                      setIsEscalateOpen(true);
                    }}
                  >
                    🚨 Escalate
                  </button>
                )}

                {perms.canConvert &&
                  !selectedRequest.linkedProject &&
                  ['Approved', 'Under Review', 'Submitted'].includes(selectedRequest.status) && (
                    <button
                      type="button"
                      className="itsm-btn itsm-btn-sm itsm-btn-primary"
                      onClick={() => {
                        setProjectData({
                          name: selectedRequest.title,
                          budget: 0,
                          scope: selectedRequest.description || '',
                          dueDate: toDateInputValue(selectedRequest.dueDate),
                          projectHead: selectedRequest.owner?._id || selectedRequest.owner || '',
                        });
                        setActionError('');
                        setIsConvertProjectOpen(true);
                      }}
                      data-testid="convert-to-project-btn"
                    >
                      Convert → IT Project
                    </button>
                  )}

                {perms.canConvert &&
                  !selectedRequest.linkedTask &&
                  ['Approved', 'Under Review', 'Submitted'].includes(selectedRequest.status) && (
                    <button
                      type="button"
                      className="itsm-btn itsm-btn-sm itsm-btn-outline"
                      onClick={() => {
                        setTaskData({
                          title: selectedRequest.title,
                          estimatedHours: 8,
                          priority: selectedRequest.priority || 'Medium',
                          dueDate: toDateInputValue(selectedRequest.dueDate),
                          assignedTo: selectedRequest.owner?._id || selectedRequest.owner || '',
                        });
                        setActionError('');
                        setIsConvertTaskOpen(true);
                      }}
                      data-testid="convert-to-task-btn"
                    >
                      Convert → IT Task
                    </button>
                  )}
              </div>

              <button type="button" className="itsm-btn itsm-btn-sm itsm-btn-outline" onClick={() => setIsDetailOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: ASSIGN IT EMPLOYEE ── */}
      {isAssignOpen && (
        <div className="itsm-modal-overlay" role="dialog" aria-modal="true">
          <div className="itsm-modal">
            <div className="itsm-modal-head">
              <h3>Assign IT Employee — {selectedRequest?.requestId}</h3>
              <button type="button" className="itsm-modal-close" onClick={() => setIsAssignOpen(false)}>✕</button>
            </div>
            <form onSubmit={handleAssignSubmit}>
              <div className="itsm-modal-body">
                {actionError && <div className="itsm-toast error">{actionError}</div>}
                <div className="itsm-field">
                  <label>Select IT Assignee (with Live Workload)</label>
                  <select className="itsm-select" value={assignOwnerId} onChange={(e) => setAssignOwnerId(e.target.value)}>
                    <option value="">Unassigned Queue</option>
                    {meta.itTeamWorkload.map((w) => (
                      <option key={w._id} value={w._id}>
                        {w.name} — {w.activeRequests} active req / {w.openTasks} open tasks ({w.capacityStatus})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="itsm-modal-foot">
                <button type="button" className="itsm-btn itsm-btn-outline" onClick={() => setIsAssignOpen(false)}>Cancel</button>
                <button type="submit" className="itsm-btn itsm-btn-primary" disabled={submitting}>
                  {submitting ? 'Assigning...' : 'Save Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ESCALATE ── */}
      {isEscalateOpen && (
        <div className="itsm-modal-overlay" role="dialog" aria-modal="true">
          <div className="itsm-modal">
            <div className="itsm-modal-head">
              <h3>Escalate Request — {selectedRequest?.requestId}</h3>
              <button type="button" className="itsm-modal-close" onClick={() => setIsEscalateOpen(false)}>✕</button>
            </div>
            <form onSubmit={handleEscalateSubmit}>
              <div className="itsm-modal-body">
                {actionError && <div className="itsm-toast error">{actionError}</div>}
                <div className="itsm-field">
                  <label>Escalation Reason *</label>
                  <textarea
                    rows={3}
                    className="itsm-textarea"
                    required
                    placeholder="Explain SLA risk, blocker, or business urgency..."
                    value={escalateForm.reason}
                    onChange={(e) => setEscalateForm({ ...escalateForm, reason: e.target.value })}
                  />
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={escalateForm.bumpPriority}
                    onChange={(e) => setEscalateForm({ ...escalateForm, bumpPriority: e.target.checked })}
                  />
                  Automatically escalate priority level by one step
                </label>
              </div>
              <div className="itsm-modal-foot">
                <button type="button" className="itsm-btn itsm-btn-outline" onClick={() => setIsEscalateOpen(false)}>Cancel</button>
                <button type="submit" className="itsm-btn itsm-btn-danger" disabled={submitting}>
                  {submitting ? 'Escalating...' : 'Confirm Escalation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: CONVERT TO PROJECT ── */}
      {isConvertProjectOpen && (
        <div className="itsm-modal-overlay" role="dialog" aria-modal="true">
          <div className="itsm-modal">
            <div className="itsm-modal-head">
              <h3>Convert Request to IT Project</h3>
              <button type="button" className="itsm-modal-close" onClick={() => setIsConvertProjectOpen(false)}>✕</button>
            </div>
            <form onSubmit={handleConvertToProjectSubmit}>
              <div className="itsm-modal-body">
                {actionError && <div className="itsm-toast error">{actionError}</div>}
                <div className="itsm-form-grid">
                  <div className="itsm-field itsm-form-full">
                    <label>Project Name *</label>
                    <input
                      type="text"
                      className="itsm-input"
                      required
                      value={projectData.name}
                      onChange={(e) => setProjectData({ ...projectData, name: e.target.value })}
                    />
                  </div>
                  <div className="itsm-field">
                    <label>Project Head / Owner</label>
                    <select
                      className="itsm-select"
                      value={projectData.projectHead}
                      onChange={(e) => setProjectData({ ...projectData, projectHead: e.target.value })}
                    >
                      <option value="">Default (Current IT Reviewer)</option>
                      {meta.itTeamWorkload.map((w) => (
                        <option key={w._id} value={w._id}>{w.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="itsm-field">
                    <label>Allocated Budget (₹)</label>
                    <input
                      type="number"
                      min="0"
                      className="itsm-input"
                      value={projectData.budget}
                      onChange={(e) => setProjectData({ ...projectData, budget: Number(e.target.value) })}
                    />
                  </div>
                  <div className="itsm-field itsm-form-full">
                    <label>Target Delivery Date</label>
                    <input
                      type="date"
                      className="itsm-input"
                      value={projectData.dueDate}
                      onChange={(e) => setProjectData({ ...projectData, dueDate: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="itsm-modal-foot">
                <button type="button" className="itsm-btn itsm-btn-outline" onClick={() => setIsConvertProjectOpen(false)}>Cancel</button>
                <button type="submit" className="itsm-btn itsm-btn-primary" disabled={submitting}>
                  {submitting ? 'Creating Project...' : 'Create Linked IT Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: CONVERT TO TASK ── */}
      {isConvertTaskOpen && (
        <div className="itsm-modal-overlay" role="dialog" aria-modal="true">
          <div className="itsm-modal">
            <div className="itsm-modal-head">
              <h3>Convert Request to IT Task</h3>
              <button type="button" className="itsm-modal-close" onClick={() => setIsConvertTaskOpen(false)}>✕</button>
            </div>
            <form onSubmit={handleConvertToTaskSubmit}>
              <div className="itsm-modal-body">
                {actionError && <div className="itsm-toast error">{actionError}</div>}
                <div className="itsm-form-grid">
                  <div className="itsm-field itsm-form-full">
                    <label>Task Title *</label>
                    <input
                      type="text"
                      className="itsm-input"
                      required
                      value={taskData.title}
                      onChange={(e) => setTaskData({ ...taskData, title: e.target.value })}
                    />
                  </div>
                  <div className="itsm-field">
                    <label>Assign To IT Employee</label>
                    <select
                      className="itsm-select"
                      value={taskData.assignedTo}
                      onChange={(e) => setTaskData({ ...taskData, assignedTo: e.target.value })}
                    >
                      <option value="">Default (Owner / Current User)</option>
                      {meta.itTeamWorkload.map((w) => (
                        <option key={w._id} value={w._id}>
                          {w.name} ({w.openTasks} open tasks)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="itsm-field">
                    <label>Estimated Hours</label>
                    <input
                      type="number"
                      min="1"
                      className="itsm-input"
                      value={taskData.estimatedHours}
                      onChange={(e) => setTaskData({ ...taskData, estimatedHours: Number(e.target.value) })}
                    />
                  </div>
                  <div className="itsm-field">
                    <label>Priority</label>
                    <select
                      className="itsm-select"
                      value={taskData.priority}
                      onChange={(e) => setTaskData({ ...taskData, priority: e.target.value })}
                    >
                      <option value="Urgent">Urgent</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                  <div className="itsm-field">
                    <label>Due Date</label>
                    <input
                      type="date"
                      className="itsm-input"
                      value={taskData.dueDate}
                      onChange={(e) => setTaskData({ ...taskData, dueDate: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="itsm-modal-foot">
                <button type="button" className="itsm-btn itsm-btn-outline" onClick={() => setIsConvertTaskOpen(false)}>Cancel</button>
                <button type="submit" className="itsm-btn itsm-btn-primary" disabled={submitting}>
                  {submitting ? 'Creating Task...' : 'Create Linked IT Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: REQUEST MORE INFO ── */}
      {isInfoOpen && (
        <div className="itsm-modal-overlay" role="dialog" aria-modal="true">
          <div className="itsm-modal">
            <div className="itsm-modal-head">
              <h3>Request Clarification / More Info</h3>
              <button type="button" className="itsm-modal-close" onClick={() => setIsInfoOpen(false)}>✕</button>
            </div>
            <form onSubmit={handleInfoSubmit}>
              <div className="itsm-modal-body">
                {actionError && <div className="itsm-toast error">{actionError}</div>}
                <div className="itsm-field">
                  <label>Question for Requester *</label>
                  <textarea
                    rows={4}
                    className="itsm-textarea"
                    required
                    placeholder="Specify missing credentials, technical scope, or approvals..."
                    value={infoQuestion}
                    onChange={(e) => setInfoQuestion(e.target.value)}
                  />
                </div>
              </div>
              <div className="itsm-modal-foot">
                <button type="button" className="itsm-btn itsm-btn-outline" onClick={() => setIsInfoOpen(false)}>Cancel</button>
                <button type="submit" className="itsm-btn itsm-btn-primary" disabled={submitting}>Send Request</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: RESPOND TO INFO ── */}
      {isRespondOpen && (
        <div className="itsm-modal-overlay" role="dialog" aria-modal="true">
          <div className="itsm-modal">
            <div className="itsm-modal-head">
              <h3>Provide Clarification Response</h3>
              <button type="button" className="itsm-modal-close" onClick={() => setIsRespondOpen(false)}>✕</button>
            </div>
            <form onSubmit={handleRespondSubmit}>
              <div className="itsm-modal-body">
                {actionError && <div className="itsm-toast error">{actionError}</div>}
                <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                  Question: {activeInfoItem?.question}
                </div>
                <div className="itsm-field">
                  <label>Your Response *</label>
                  <textarea
                    rows={4}
                    className="itsm-textarea"
                    required
                    value={infoResponseText}
                    onChange={(e) => setInfoResponseText(e.target.value)}
                  />
                </div>
              </div>
              <div className="itsm-modal-foot">
                <button type="button" className="itsm-btn itsm-btn-outline" onClick={() => setIsRespondOpen(false)}>Cancel</button>
                <button type="submit" className="itsm-btn itsm-btn-primary" disabled={submitting}>Submit Response</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: REJECT REQUEST ── */}
      {isRejectOpen && (
        <div className="itsm-modal-overlay" role="dialog" aria-modal="true">
          <div className="itsm-modal">
            <div className="itsm-modal-head">
              <h3>Reject Technical Request</h3>
              <button type="button" className="itsm-modal-close" onClick={() => setIsRejectOpen(false)}>✕</button>
            </div>
            <form onSubmit={handleRejectSubmit}>
              <div className="itsm-modal-body">
                {actionError && <div className="itsm-toast error">{actionError}</div>}
                <div className="itsm-field">
                  <label>Rejection Reason *</label>
                  <textarea
                    rows={4}
                    className="itsm-textarea"
                    required
                    placeholder="Provide a clear reason for rejecting this request..."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                </div>
              </div>
              <div className="itsm-modal-foot">
                <button type="button" className="itsm-btn itsm-btn-outline" onClick={() => setIsRejectOpen(false)}>Cancel</button>
                <button type="submit" className="itsm-btn itsm-btn-danger" disabled={submitting}>Confirm Rejection</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
