import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import apiClient from '../../../../../services/apiClient';
import UserLayout from '../components/UserLayout';
import './Targets.css';

// ── SVG ICONS ─────────────────────────────────────────────────────────────
const Icons = {
  Plus: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>
    </svg>
  ),
  Search: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
  ),
  Download: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
  ),
  Refresh: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline>
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
    </svg>
  ),
  Calculator: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="2" width="16" height="20" rx="2"></rect><line x1="8" y1="6" x2="16" y2="6"></line><line x1="16" y1="14" x2="16" y2="18"></line><path d="M16 10h.01"></path><path d="M12 10h.01"></path><path d="M8 10h.01"></path><path d="M12 14h.01"></path><path d="M8 14h.01"></path><path d="M12 18h.01"></path><path d="M8 18h.01"></path>
    </svg>
  ),
  Close: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>
  ),
  Check: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  ),
};

const formatValueWithUnit = (val, unit) => {
  const num = Number(val) || 0;
  if (unit === 'INR') {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(num);
  }
  if (unit === 'USD') {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(num);
  }
  if (unit === 'Percentage') return `${num}%`;
  if (unit === 'Hours') return `${num} hrs`;
  if (unit === 'Deals') return `${num} deals`;
  if (unit === 'Leads') return `${num} leads`;
  return `${num.toLocaleString()}`;
};

const formatDate = (val) => {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '—';
  }
};

export default function Targets({ isEmbedded = false } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: routeTargetId } = useParams();

  // ── CURRENT AUTH USER ───────────────────────────────────────────────────
  const authUser = useMemo(() => {
    try {
      const raw = localStorage.getItem('authUser');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  // ── CORE STATE ──────────────────────────────────────────────────────────
  const [targets, setTargets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ── METRICS SUMMARY ─────────────────────────────────────────────────────
  const [metrics, setMetrics] = useState({
    totalTargets: 0,
    activeTargets: 0,
    achievedTargets: 0,
    atRiskTargets: 0,
    behindTargets: 0,
    pendingApprovalTargets: 0,
    overdueTargets: 0,
    myTargets: 0,
    totalTargetValue: 0,
    totalActualValue: 0,
    overallAttainmentPct: 0,
    departmentPerformance: [],
    categoryPerformance: [],
  });

  // ── VIEW & FILTER CONTROLS ──────────────────────────────────────────────
  // 7 Views: 'overview' | 'all' | 'my_targets' | 'team_dept' | 'sales' | 'reviews' | 'reports'
  const [activeView, setActiveView] = useState('overview');
  const [activeQuickFilter, setActiveQuickFilter] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [assignmentLevelFilter, setAssignmentLevelFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [healthFilter, setHealthFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [periodFilter, setPeriodFilter] = useState('All');
  const [sortField, setSortField] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // ── SELECTION & BULK ACTIONS ────────────────────────────────────────────
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatusModal, setBulkStatusModal] = useState({ open: false, status: 'Active' });
  const [bulkReassignModal, setBulkReassignModal] = useState({ open: false, assigneeId: '' });

  // ── REFERENCE DATA ──────────────────────────────────────────────────────
  const [users, setUsers] = useState([]);
  const [projectsList, setProjectsList] = useState([]);

  // ── CREATE / EDIT TARGET MODAL ──────────────────────────────────────────
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [createFormTab, setCreateFormTab] = useState('basic');
  const [editingTargetId, setEditingTargetId] = useState(null);

  const initialFormData = {
    title: '',
    description: '',
    category: 'Sales Revenue',
    assignmentLevel: 'Individual',
    department: '',
    departmentCoordinator: '',
    teamName: '',
    teamLead: '',
    assignedTo: [],
    targetOwner: '',
    reviewer: '',
    unit: 'INR',
    baselineValue: 0,
    targetValue: '',
    minimumThreshold: '',
    stretchGoal: '',
    direction: 'Higher is Better',
    weightage: 1,
    trackingMethod: 'Hybrid',
    sourceModule: 'Deals',
    periodType: 'Monthly',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    periodLabel: '',
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    status: 'Active',
    approvalDecision: 'Approved',
  };
  const [formData, setFormData] = useState(initialFormData);

  // ── DETAILS WORKSPACE MODAL ─────────────────────────────────────────────
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [workspaceTab, setWorkspaceTab] = useState('overview');

  // ── SUB-MODALS ──────────────────────────────────────────────────────────
  const [adjustmentModal, setAdjustmentModal] = useState({ open: false, target: null, proposedValue: '', type: 'Additive', reason: '', evidenceUrl: '' });
  const [reviewAdjModal, setReviewAdjModal] = useState({ open: false, target: null, adjustment: null, decision: 'Approved', reviewNotes: '' });
  const [reviewTargetModal, setReviewTargetModal] = useState({ open: false, target: null, decision: 'Approved', notes: '' });
  const [recoveryModal, setRecoveryModal] = useState({ open: false, target: null, title: '', identifiedIssue: '', correctiveActions: '', deadline: '', createFollowUpTask: true });
  const [distributeModal, setDistributeModal] = useState({ open: false, target: null, distributions: [] });
  const [commentText, setCommentText] = useState('');
  const [commentInternal, setCommentInternal] = useState(false);
  const [deleteModal, setDeleteModal] = useState({ open: false, target: null });
  const [submitting, setSubmitting] = useState(false);

  // ── FETCH METRICS ───────────────────────────────────────────────────────
  const fetchMetrics = useCallback(async () => {
    try {
      const res = await apiClient.get('/targets/metrics');
      if (res.data?.data) {
        setMetrics(res.data.data);
      }
    } catch {
      // maintain current metrics
    }
  }, []);

  // ── FETCH TARGETS ───────────────────────────────────────────────────────
  const fetchTargets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page,
        limit,
        sortBy: sortField,
        sortOrder,
      };

      if (search.trim()) params.search = search.trim();
      if (activeQuickFilter) params.quickFilter = activeQuickFilter;
      if (categoryFilter !== 'All') params.category = categoryFilter;
      if (assignmentLevelFilter !== 'All') params.assignmentLevel = assignmentLevelFilter;
      if (statusFilter !== 'All') params.status = statusFilter;
      if (healthFilter !== 'All') params.healthCondition = healthFilter;
      if (deptFilter !== 'All') params.department = deptFilter;
      if (periodFilter !== 'All') params.periodType = periodFilter;

      // View-based implicit filtering
      if (activeView === 'my_targets') params.quickFilter = 'myTargets';
      if (activeView === 'sales') params.quickFilter = 'salesTargets';
      if (activeView === 'reviews') params.quickFilter = 'pendingApproval';

      const res = await apiClient.get('/targets', { params });
      if (res.data?.data) {
        setTargets(res.data.data.targets || []);
        setTotalCount(res.data.data.total || 0);
        setTotalPages(res.data.data.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load targets from database');
    } finally {
      setLoading(false);
    }
  }, [page, limit, sortField, sortOrder, search, activeQuickFilter, categoryFilter, assignmentLevelFilter, statusFilter, healthFilter, deptFilter, periodFilter, activeView]);

  // ── FETCH REFERENCE DATA ────────────────────────────────────────────────
  const fetchReferences = useCallback(async () => {
    try {
      const [uRes, pRes] = await Promise.allSettled([
        apiClient.get('/users'),
        apiClient.get('/projects?limit=100'),
      ]);

      if (uRes.status === 'fulfilled') {
        const uList = uRes.value.data?.data?.users || uRes.value.data?.data || [];
        setUsers(Array.isArray(uList) ? uList : []);
      }
      if (pRes.status === 'fulfilled') {
        const pList = pRes.value.data?.data?.projects || pRes.value.data?.data || [];
        setProjectsList(Array.isArray(pList) ? pList : []);
      }
    } catch {
      // continue
    }
  }, []);

  useEffect(() => {
    fetchMetrics();
    fetchReferences();
  }, [fetchMetrics, fetchReferences]);

  useEffect(() => {
    fetchTargets();
  }, [fetchTargets]);

  useEffect(() => {
    if (routeTargetId && routeTargetId !== 'new') {
      loadTargetWorkspace(routeTargetId);
    }
  }, [routeTargetId]);

  const loadTargetWorkspace = async (id) => {
    try {
      const res = await apiClient.get(`/targets/${id}`);
      if (res.data?.data) {
        setSelectedTarget(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load target details');
    }
  };

  const reloadSelectedTarget = async () => {
    if (selectedTarget?._id) {
      await loadTargetWorkspace(selectedTarget._id);
      fetchMetrics();
      fetchTargets();
    }
  };

  const departmentsList = useMemo(() => {
    const set = new Set();
    users.forEach((u) => {
      if (u.department) set.add(u.department);
    });
    return Array.from(set).sort();
  }, [users]);

  // ── SELECTION LOGIC ─────────────────────────────────────────────────────
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(targets.map((t) => t._id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  // ── QUICK FILTER CHIPS ──────────────────────────────────────────────────
  const handleQuickFilterClick = (key) => {
    setActiveQuickFilter(activeQuickFilter === key ? '' : key);
    setPage(1);
  };

  const handleClearAllFilters = () => {
    setActiveQuickFilter('');
    setSearch('');
    setCategoryFilter('All');
    setAssignmentLevelFilter('All');
    setStatusFilter('All');
    setHealthFilter('All');
    setDeptFilter('All');
    setPeriodFilter('All');
    setPage(1);
  };

  // ── CSV EXPORT ──────────────────────────────────────────────────────────
  const handleExportCSV = () => {
    const listToExport = selectedIds.length > 0 ? targets.filter((t) => selectedIds.includes(t._id)) : targets;
    if (listToExport.length === 0) {
      setError('No targets to export');
      return;
    }

    const headers = [
      'Target ID',
      'Title',
      'Category',
      'Assignment Level',
      'Assignee/Group',
      'Target Value',
      'Actual Achieved',
      'Attainment %',
      'Unit',
      'Tracking Method',
      'Health Condition',
      'Status',
      'Start Date',
      'End Date',
    ];

    const rows = listToExport.map((t) => [
      `"${t.targetId || ''}"`,
      `"${(t.title || '').replace(/"/g, '""')}"`,
      `"${t.category || ''}"`,
      `"${t.assignmentLevel || ''}"`,
      `"${(t.assignedToName || t.teamName || t.department || 'Company').replace(/"/g, '""')}"`,
      `"${t.targetValue || 0}"`,
      `"${t.actualValue || 0}"`,
      `"${t.achievementRate || 0}%"`,
      `"${t.unit || ''}"`,
      `"${t.trackingMethod || ''}"`,
      `"${t.healthCondition || ''}"`,
      `"${t.status || ''}"`,
      `"${t.startDate ? new Date(t.startDate).toLocaleDateString() : ''}"`,
      `"${t.endDate ? new Date(t.endDate).toLocaleDateString() : ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `targets_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setSuccess(`Exported ${listToExport.length} targets successfully`);
    setTimeout(() => setSuccess(''), 3500);
  };

  // ── GENUINE RECALCULATION ACTION ────────────────────────────────────────
  const handleRecalculate = async (targetId) => {
    try {
      const res = await apiClient.post(`/targets/${targetId}/recalculate`);
      setSuccess(`Target recalculated against live CRM data (Attainment: ${res.data?.data?.achievementRate || 0}%)`);
      fetchMetrics();
      fetchTargets();
      if (selectedTarget?._id === targetId) reloadSelectedTarget();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Recalculation failed');
    }
  };

  const handleRecalculateAll = async () => {
    try {
      const allIds = targets.map((t) => t._id);
      if (allIds.length === 0) return;
      const res = await apiClient.post('/targets/bulk', { action: 'recalculate', targetIds: allIds });
      setSuccess(res.data?.data?.message || 'Targets recalculated successfully');
      fetchMetrics();
      fetchTargets();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk recalculation failed');
    }
  };

  // ── OPEN CREATE / EDIT MODAL ────────────────────────────────────────────
  const openCreateModal = () => {
    setModalMode('create');
    setFormData(initialFormData);
    setCreateFormTab('basic');
    setEditingTargetId(null);
    setShowCreateModal(true);
  };

  const openEditModal = (target) => {
    setModalMode('edit');
    setEditingTargetId(target._id);
    setCreateFormTab('basic');
    setFormData({
      title: target.title || '',
      description: target.description || '',
      category: target.category || 'Sales Revenue',
      assignmentLevel: target.assignmentLevel || 'Individual',
      department: target.department || '',
      departmentCoordinator: target.departmentCoordinator?._id || target.departmentCoordinator || '',
      teamName: target.teamName || '',
      teamLead: target.teamLead?._id || target.teamLead || '',
      assignedTo: Array.isArray(target.assignedTo) ? target.assignedTo.map((u) => u._id || u) : [],
      targetOwner: target.targetOwner?._id || target.targetOwner || '',
      reviewer: target.reviewer?._id || target.reviewer || '',
      unit: target.unit || 'INR',
      baselineValue: target.baselineValue || 0,
      targetValue: target.targetValue || '',
      minimumThreshold: target.minimumThreshold || '',
      stretchGoal: target.stretchGoal || '',
      direction: target.direction || 'Higher is Better',
      weightage: target.weightage || 1,
      trackingMethod: target.trackingMethod || 'Hybrid',
      sourceModule: target.sourceModule || 'Deals',
      periodType: target.periodType || 'Monthly',
      startDate: target.startDate ? new Date(target.startDate).toISOString().slice(0, 10) : '',
      endDate: target.endDate ? new Date(target.endDate).toISOString().slice(0, 10) : '',
      periodLabel: target.periodLabel || '',
      year: target.year || new Date().getFullYear(),
      month: target.month || new Date().getMonth() + 1,
      status: target.status || 'Active',
      approvalDecision: target.approvalDecision || 'Approved',
    });
    setShowCreateModal(true);
  };

  // ── SAVE CREATE / EDIT TARGET ───────────────────────────────────────────
  const handleSaveTarget = async (e) => {
    e.preventDefault();
    if (!formData.title?.trim() || !formData.targetValue) {
      setError('Target Title and Target Value are required');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (modalMode === 'create') {
        const res = await apiClient.post('/targets', formData);
        setSuccess('Target created successfully');
        setShowCreateModal(false);
        fetchMetrics();
        fetchTargets();
        if (res.data?.data?._id) {
          loadTargetWorkspace(res.data.data._id);
        }
      } else {
        await apiClient.put(`/targets/${editingTargetId}`, formData);
        setSuccess('Target updated successfully');
        setShowCreateModal(false);
        fetchMetrics();
        fetchTargets();
        if (selectedTarget?._id === editingTargetId) {
          loadTargetWorkspace(editingTargetId);
        }
      }
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save target');
    } finally {
      setSubmitting(false);
    }
  };

  // ── SUBMIT MANUAL ADJUSTMENT ────────────────────────────────────────────
  const handleSubmitAdjustmentConfirm = async () => {
    const { target, proposedValue, type, reason, evidenceUrl } = adjustmentModal;
    if (!target || !proposedValue || !reason.trim()) {
      setError('Proposed value and reason are required');
      return;
    }
    try {
      await apiClient.post(`/targets/${target._id}/adjustments`, {
        proposedValue: Number(proposedValue),
        type,
        reason: reason.trim(),
        evidenceUrl: evidenceUrl.trim(),
      });
      setSuccess('Manual adjustment submitted');
      setAdjustmentModal({ open: false, target: null, proposedValue: '', type: 'Additive', reason: '', evidenceUrl: '' });
      fetchMetrics();
      fetchTargets();
      if (selectedTarget?._id === target._id) reloadSelectedTarget();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit adjustment');
    }
  };

  const handleReviewAdjustmentConfirm = async () => {
    const { target, adjustment, decision, reviewNotes } = reviewAdjModal;
    if (!target || !adjustment) return;
    try {
      await apiClient.patch(`/targets/${target._id}/adjustments/${adjustment.adjustmentId}`, {
        decision,
        reviewNotes,
      });
      setSuccess(`Adjustment ${decision} successfully`);
      setReviewAdjModal({ open: false, target: null, adjustment: null, decision: 'Approved', reviewNotes: '' });
      fetchMetrics();
      fetchTargets();
      if (selectedTarget?._id === target._id) reloadSelectedTarget();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to review adjustment');
    }
  };

  // ── GOVERNANCE TARGET REVIEW ────────────────────────────────────────────
  const handleReviewTargetConfirm = async () => {
    const { target, decision, notes } = reviewTargetModal;
    if (!target) return;
    try {
      await apiClient.post(`/targets/${target._id}/review`, { decision, notes });
      setSuccess(`Target review decision "${decision}" recorded`);
      setReviewTargetModal({ open: false, target: null, decision: 'Approved', notes: '' });
      fetchMetrics();
      fetchTargets();
      if (selectedTarget?._id === target._id) reloadSelectedTarget();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record target review');
    }
  };

  // ── RECOVERY PLAN & LINKED TASK ─────────────────────────────────────────
  const handleAddRecoveryPlanConfirm = async () => {
    const { target, title, identifiedIssue, correctiveActions, deadline, createFollowUpTask } = recoveryModal;
    if (!target || !title.trim() || !correctiveActions.trim()) {
      setError('Title and corrective actions are required');
      return;
    }
    try {
      await apiClient.post(`/targets/${target._id}/recovery-plans`, {
        title: title.trim(),
        identifiedIssue: identifiedIssue.trim(),
        correctiveActions: correctiveActions.trim(),
        deadline: deadline || null,
        createFollowUpTask,
      });
      setSuccess(createFollowUpTask ? 'Recovery plan created with linked task in My Tasks' : 'Recovery plan created');
      setRecoveryModal({ open: false, target: null, title: '', identifiedIssue: '', correctiveActions: '', deadline: '', createFollowUpTask: true });
      fetchMetrics();
      fetchTargets();
      if (selectedTarget?._id === target._id) reloadSelectedTarget();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add recovery plan');
    }
  };

  // ── LIFECYCLE ACTION ────────────────────────────────────────────────────
  const handleLifecycleAction = async (targetId, action) => {
    try {
      await apiClient.patch(`/targets/${targetId}/lifecycle`, { action });
      setSuccess(`Target ${action} action completed`);
      fetchMetrics();
      fetchTargets();
      if (selectedTarget?._id === targetId) reloadSelectedTarget();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Lifecycle action failed');
    }
  };

  // ── BULK OPERATIONS ─────────────────────────────────────────────────────
  const handleBulkStatus = async () => {
    if (selectedIds.length === 0) return;
    try {
      await apiClient.post('/targets/bulk', { action: 'update_status', targetIds: selectedIds, status: bulkStatusModal.status });
      setSuccess(`Updated status for ${selectedIds.length} targets`);
      setBulkStatusModal({ open: false, status: 'Active' });
      setSelectedIds([]);
      fetchMetrics();
      fetchTargets();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk status update failed');
    }
  };

  const handleBulkArchive = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Archive ${selectedIds.length} selected targets?`)) return;
    try {
      await apiClient.post('/targets/bulk', { action: 'archive', targetIds: selectedIds });
      setSuccess(`Archived ${selectedIds.length} targets`);
      setSelectedIds([]);
      fetchMetrics();
      fetchTargets();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk archive failed');
    }
  };

  // ── BADGE HELPERS ───────────────────────────────────────────────────────
  const getHealthBadgeClass = (health) => {
    switch (health) {
      case 'Exceeded': return 'tgt-health-exceeded';
      case 'At Risk': return 'tgt-health-atrisk';
      case 'Behind': return 'tgt-health-behind';
      default: return 'tgt-health-ontrack';
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Active': return 'tgt-status-active';
      case 'Achieved': return 'tgt-status-achieved';
      case 'Under Review': return 'tgt-status-underreview';
      case 'Not Achieved': return 'tgt-status-notachieved';
      case 'Cancelled': return 'tgt-status-cancelled';
      default: return 'tgt-status-draft';
    }
  };

  // ── MAIN RENDER CONTENT ─────────────────────────────────────────────────
  const content = (
    <div className="tgt-container">
      {/* ── ALERTS (ERROR & SUCCESS) ── */}
      {error && (
        <div className="tgt-alert tgt-alert-error">
          <span>{error}</span>
          <button className="tgt-btn tgt-btn-icon" onClick={() => setError('')} style={{ border: 'none', background: 'transparent' }}>
            <Icons.Close />
          </button>
        </div>
      )}
      {success && (
        <div className="tgt-alert tgt-alert-success">
          <span>{success}</span>
          <button className="tgt-btn tgt-btn-icon" onClick={() => setSuccess('')} style={{ border: 'none', background: 'transparent' }}>
            <Icons.Close />
          </button>
        </div>
      )}

      {/* ── HEADER ── */}
      <div className="tgt-header">
        <div className="tgt-header-info">
          <h1>Targets Management System</h1>
          <p>Enterprise planning, allocation, hybrid performance measurement, reviews, and risk recovery.</p>
        </div>
        <div className="tgt-header-actions">
          <button className="tgt-btn tgt-btn-primary" onClick={openCreateModal}>
            <Icons.Plus /> Create Target
          </button>
          <button className="tgt-btn tgt-btn-secondary" onClick={handleRecalculateAll} title="Recalculate against live CRM sources">
            <Icons.Calculator /> Recalculate All
          </button>
          <button className="tgt-btn tgt-btn-secondary" onClick={handleExportCSV}>
            <Icons.Download /> Export Targets
          </button>
          <button className="tgt-btn tgt-btn-icon" title="Refresh" onClick={() => { fetchMetrics(); fetchTargets(); }}>
            <Icons.Refresh />
          </button>
        </div>
      </div>

      {/* ── METRICS SUMMARY GRID (10 CANONICAL CARDS) ── */}
      <div className="tgt-metrics-grid">
        <div className={`tgt-metric-card ${activeQuickFilter === '' ? 'active' : ''}`} onClick={() => setActiveQuickFilter('')}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">Total Targets</span>
            <span className="tgt-metric-indicator" style={{ background: '#2563eb' }}></span>
          </div>
          <span className="tgt-metric-value">{metrics.totalTargets}</span>
        </div>

        <div className={`tgt-metric-card ${activeQuickFilter === 'active' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('active')}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">Active</span>
            <span className="tgt-metric-indicator" style={{ background: '#3b82f6' }}></span>
          </div>
          <span className="tgt-metric-value">{metrics.activeTargets}</span>
        </div>

        <div className={`tgt-metric-card ${activeQuickFilter === 'achieved' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('achieved')}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">Achieved</span>
            <span className="tgt-metric-indicator" style={{ background: '#10b981' }}></span>
          </div>
          <span className="tgt-metric-value">{metrics.achievedTargets}</span>
        </div>

        <div className={`tgt-metric-card ${activeQuickFilter === 'atRisk' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('atRisk')}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">At Risk</span>
            <span className="tgt-metric-indicator" style={{ background: '#f59e0b' }}></span>
          </div>
          <span className="tgt-metric-value" style={{ color: metrics.atRiskTargets > 0 ? '#f59e0b' : undefined }}>
            {metrics.atRiskTargets}
          </span>
        </div>

        <div className={`tgt-metric-card ${activeQuickFilter === 'behind' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('behind')}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">Behind</span>
            <span className="tgt-metric-indicator" style={{ background: '#ef4444' }}></span>
          </div>
          <span className="tgt-metric-value" style={{ color: metrics.behindTargets > 0 ? '#ef4444' : undefined }}>
            {metrics.behindTargets}
          </span>
        </div>

        <div className={`tgt-metric-card ${activeQuickFilter === 'overdue' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('overdue')}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">Overdue</span>
            <span className="tgt-metric-indicator" style={{ background: '#b91c1c' }}></span>
          </div>
          <span className="tgt-metric-value" style={{ color: metrics.overdueTargets > 0 ? '#b91c1c' : undefined }}>
            {metrics.overdueTargets}
          </span>
        </div>

        <div className={`tgt-metric-card ${activeQuickFilter === 'pendingApproval' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('pendingApproval')}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">Pending Approval</span>
            <span className="tgt-metric-indicator" style={{ background: '#8b5cf6' }}></span>
          </div>
          <span className="tgt-metric-value">{metrics.pendingApprovalTargets}</span>
        </div>

        <div className={`tgt-metric-card ${activeQuickFilter === 'myTargets' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('myTargets')}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">My Targets</span>
            <span className="tgt-metric-indicator" style={{ background: '#06b6d4' }}></span>
          </div>
          <span className="tgt-metric-value">{metrics.myTargets}</span>
        </div>

        <div className="tgt-metric-card" style={{ cursor: 'default' }}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">Revenue Target</span>
            <span className="tgt-metric-indicator" style={{ background: '#10b981' }}></span>
          </div>
          <span className="tgt-metric-value" style={{ fontSize: '1.05rem' }}>
            {formatValueWithUnit(metrics.totalTargetValue, 'INR')}
          </span>
        </div>

        <div className="tgt-metric-card" style={{ cursor: 'default' }}>
          <div className="tgt-metric-top">
            <span className="tgt-metric-label">Actual Attained</span>
            <span className="tgt-metric-indicator" style={{ background: metrics.overallAttainmentPct >= 80 ? '#10b981' : '#f59e0b' }}></span>
          </div>
          <span className="tgt-metric-value" style={{ fontSize: '1.05rem', color: metrics.overallAttainmentPct >= 80 ? '#059669' : '#d97706' }}>
            {metrics.overallAttainmentPct}% ({formatValueWithUnit(metrics.totalActualValue, 'INR')})
          </span>
        </div>
      </div>

      {/* ── TOOLBAR & VIEWS SWITCHER ── */}
      <div className="tgt-toolbar">
        <div className="tgt-toolbar-top">
          {/* 7 Functional Views */}
          <div className="tgt-view-switcher">
            <button className={`tgt-view-btn ${activeView === 'overview' ? 'active' : ''}`} onClick={() => setActiveView('overview')}>
              Overview Dashboard
            </button>
            <button className={`tgt-view-btn ${activeView === 'all' ? 'active' : ''}`} onClick={() => setActiveView('all')}>
              All Targets
            </button>
            <button className={`tgt-view-btn ${activeView === 'my_targets' ? 'active' : ''}`} onClick={() => setActiveView('my_targets')}>
              My Targets
            </button>
            <button className={`tgt-view-btn ${activeView === 'team_dept' ? 'active' : ''}`} onClick={() => setActiveView('team_dept')}>
              Team & Department
            </button>
            <button className={`tgt-view-btn ${activeView === 'sales' ? 'active' : ''}`} onClick={() => setActiveView('sales')}>
              Sales Targets
            </button>
            <button className={`tgt-view-btn ${activeView === 'reviews' ? 'active' : ''}`} onClick={() => setActiveView('reviews')}>
              Reviews & Approvals
            </button>
            <button className={`tgt-view-btn ${activeView === 'reports' ? 'active' : ''}`} onClick={() => setActiveView('reports')}>
              Reports & Analytics
            </button>
          </div>

          {/* Search Box */}
          <div className="tgt-search-box">
            <span className="tgt-search-icon"><Icons.Search /></span>
            <input
              type="text"
              placeholder="Search by ID, title, owner, department..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                style={{ position: 'absolute', right: '0.6rem', border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8' }}
              >
                ×
              </button>
            )}
          </div>
        </div>

        {/* Dropdown Filters & Quick Chips */}
        <div className="tgt-filters-row">
          <select className="tgt-select" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}>
            <option value="All">All Categories</option>
            <option value="Sales Revenue">Sales Revenue</option>
            <option value="Lead Conversion">Lead Conversion</option>
            <option value="Deal Closure">Deal Closure</option>
            <option value="Task Completion">Task Completion</option>
            <option value="Project Delivery">Project Delivery</option>
            <option value="Quality KPI">Quality KPI</option>
            <option value="Productivity">Productivity</option>
            <option value="Learning & Development">Learning & Development</option>
            <option value="Custom Metric">Custom Metric</option>
          </select>

          <select className="tgt-select" value={assignmentLevelFilter} onChange={(e) => { setAssignmentLevelFilter(e.target.value); setPage(1); }}>
            <option value="All">All Levels</option>
            <option value="Company">Company</option>
            <option value="Department">Department</option>
            <option value="Team">Team / Group</option>
            <option value="Individual">Individual</option>
          </select>

          <select className="tgt-select" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Achieved">Achieved</option>
            <option value="Under Review">Under Review</option>
            <option value="Draft">Draft</option>
            <option value="Not Achieved">Not Achieved</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select className="tgt-select" value={healthFilter} onChange={(e) => { setHealthFilter(e.target.value); setPage(1); }}>
            <option value="All">All Health Conditions</option>
            <option value="On Track">On Track</option>
            <option value="At Risk">At Risk</option>
            <option value="Behind">Behind</option>
            <option value="Exceeded">Exceeded</option>
          </select>

          <select className="tgt-select" value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}>
            <option value="All">All Departments</option>
            {departmentsList.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select className="tgt-select" value={periodFilter} onChange={(e) => { setPeriodFilter(e.target.value); setPage(1); }}>
            <option value="All">All Period Types</option>
            <option value="Monthly">Monthly</option>
            <option value="Quarterly">Quarterly</option>
            <option value="Yearly">Yearly</option>
            <option value="Weekly">Weekly</option>
            <option value="Custom">Custom</option>
          </select>

          {/* Quick Filter Chips */}
          <button className={`tgt-chip ${activeQuickFilter === 'atRisk' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('atRisk')}>
            At Risk
          </button>
          <button className={`tgt-chip ${activeQuickFilter === 'behind' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('behind')}>
            Behind
          </button>
          <button className={`tgt-chip ${activeQuickFilter === 'pendingApproval' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('pendingApproval')}>
            Pending Approval
          </button>
          <button className={`tgt-chip ${activeQuickFilter === 'overdue' ? 'active' : ''}`} onClick={() => handleQuickFilterClick('overdue')}>
            Overdue
          </button>

          {(search || activeQuickFilter || categoryFilter !== 'All' || assignmentLevelFilter !== 'All' || statusFilter !== 'All' || healthFilter !== 'All' || deptFilter !== 'All' || periodFilter !== 'All') && (
            <button className="tgt-btn tgt-btn-sm tgt-btn-secondary" onClick={handleClearAllFilters}>
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* ── BULK SELECTION ACTIONS BAR ── */}
      {selectedIds.length > 0 && (
        <div className="tgt-bulk-bar">
          <div className="tgt-bulk-info">
            <span>{selectedIds.length} targets selected</span>
            <button
              className="tgt-btn tgt-btn-sm tgt-btn-secondary"
              onClick={() => setSelectedIds([])}
              style={{ background: 'transparent', color: '#cbd5e1', borderColor: '#475569' }}
            >
              Clear Selection
            </button>
          </div>
          <div className="tgt-bulk-actions">
            <button className="tgt-btn tgt-btn-sm tgt-btn-secondary" onClick={() => setBulkStatusModal({ open: true, status: 'Active' })}>
              Update Status
            </button>
            <button className="tgt-btn tgt-btn-sm tgt-btn-secondary" onClick={handleBulkArchive}>
              Archive
            </button>
            <button className="tgt-btn tgt-btn-sm tgt-btn-secondary" onClick={handleExportCSV}>
              Export Selected
            </button>
          </div>
        </div>
      )}

      {/* ── VIEW 1: OVERVIEW DASHBOARD ── */}
      {activeView === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          <div className="tgt-overview-grid">
            {/* Department Attainment Card */}
            <div className="tgt-detail-card">
              <h3 className="tgt-detail-card-title">Department Attainment Summary</h3>
              {metrics.departmentPerformance && metrics.departmentPerformance.length > 0 ? (
                metrics.departmentPerformance.map((dept) => (
                  <div key={dept.department} className="tgt-bar-item">
                    <div className="tgt-bar-label-row">
                      <span><strong>{dept.department}</strong> ({dept.count} targets)</span>
                      <span>{dept.achievementRate}% ({formatValueWithUnit(dept.actualValue, 'INR')} / {formatValueWithUnit(dept.targetValue, 'INR')})</span>
                    </div>
                    <div className="tgt-progress-bg">
                      <div className="tgt-progress-fill" style={{ width: `${Math.min(100, dept.achievementRate)}%` }}></div>
                    </div>
                  </div>
                ))
              ) : (
                <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No department target data available yet.</p>
              )}
            </div>

            {/* Category Distribution Card */}
            <div className="tgt-detail-card">
              <h3 className="tgt-detail-card-title">Category Breakdown</h3>
              {metrics.categoryPerformance && metrics.categoryPerformance.length > 0 ? (
                metrics.categoryPerformance.map((cat) => (
                  <div key={cat.category} className="tgt-bar-item">
                    <div className="tgt-bar-label-row">
                      <span><strong>{cat.category}</strong></span>
                      <span style={{ color: cat.achievementRate >= 80 ? '#059669' : '#d97706' }}>{cat.achievementRate}%</span>
                    </div>
                    <div className="tgt-progress-bg">
                      <div className="tgt-progress-fill" style={{ width: `${Math.min(100, cat.achievementRate)}%` }}></div>
                    </div>
                  </div>
                ))
              ) : (
                <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No category data available yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW 2 & ALL VIEWS: CANONICAL TARGETS REGISTER TABLE ── */}
      <div className="tgt-table-wrap">
        <table className="tgt-table">
          <thead>
            <tr>
              <th style={{ width: '32px' }}>
                <input
                  type="checkbox"
                  checked={targets.length > 0 && selectedIds.length === targets.length}
                  onChange={handleSelectAll}
                />
              </th>
              <th className="sortable" onClick={() => { setSortField('targetId'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                Target ID
              </th>
              <th className="sortable" onClick={() => { setSortField('title'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                Target Title & Objective
              </th>
              <th>Category</th>
              <th>Level</th>
              <th>Assignee / Group</th>
              <th className="sortable" onClick={() => { setSortField('targetValue'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                Target Value
              </th>
              <th className="sortable" onClick={() => { setSortField('actualValue'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                Actual Achieved
              </th>
              <th className="sortable" onClick={() => { setSortField('achievementRate'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                Attainment
              </th>
              <th>Health</th>
              <th>Status</th>
              <th className="sortable" onClick={() => { setSortField('endDate'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                Deadline
              </th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="13" style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                  Loading targets from database...
                </td>
              </tr>
            ) : targets.length === 0 ? (
              <tr>
                <td colSpan="13" style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                    <span style={{ fontSize: '1.8rem' }}>🎯</span>
                    <strong style={{ color: '#0f172a' }}>No targets found</strong>
                    <span style={{ fontSize: '0.8rem' }}>
                      {search || activeQuickFilter ? 'Try clearing your filters or search terms.' : 'Create your first target to start measuring performance.'}
                    </span>
                    <button className="tgt-btn tgt-btn-primary" onClick={openCreateModal} style={{ marginTop: '0.5rem' }}>
                      <Icons.Plus /> Create Target
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              targets.map((target) => (
                <tr key={target._id} className={selectedIds.includes(target._id) ? 'selected' : ''}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(target._id)}
                      onChange={() => handleToggleSelect(target._id)}
                    />
                  </td>
                  <td>
                    <span className="tgt-id-badge" onClick={() => loadTargetWorkspace(target._id)}>
                      {target.targetId || `TGT-${String(target._id).slice(-4)}`}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', maxWidth: '240px' }}>
                      <strong
                        style={{ color: '#0f172a', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                        onClick={() => loadTargetWorkspace(target._id)}
                      >
                        {target.title}
                      </strong>
                      {target.description && (
                        <span style={{ fontSize: '0.72rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {target.description}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#2563eb' }}>
                      {target.category}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.72rem', background: '#f1f5f9', padding: '0.2rem 0.45rem', borderRadius: '4px', fontWeight: 600 }}>
                      {target.assignmentLevel}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontWeight: 600, color: '#334155' }}>
                      {target.assignmentLevel === 'Team'
                        ? target.teamName || 'Team'
                        : target.assignmentLevel === 'Department'
                        ? target.department || 'Department'
                        : target.assignmentLevel === 'Company'
                        ? 'All Company'
                        : target.assignedToName || 'Unassigned'}
                    </span>
                  </td>
                  <td>
                    <strong>{formatValueWithUnit(target.targetValue, target.unit)}</strong>
                  </td>
                  <td>
                    <strong style={{ color: target.achievementRate >= 100 ? '#059669' : '#0f172a' }}>
                      {formatValueWithUnit(target.actualValue, target.unit)}
                    </strong>
                  </td>
                  <td>
                    <div className="tgt-progress-cell">
                      <div className="tgt-progress-bg">
                        <div
                          className="tgt-progress-fill"
                          style={{
                            width: `${Math.min(100, target.achievementRate || 0)}%`,
                            background: target.achievementRate >= 100 ? '#10b981' : target.healthCondition === 'At Risk' ? '#f59e0b' : target.healthCondition === 'Behind' ? '#ef4444' : undefined,
                          }}
                        ></div>
                      </div>
                      <span className="tgt-progress-txt">{target.achievementRate || 0}%</span>
                    </div>
                  </td>
                  <td>
                    <span className={`tgt-badge ${getHealthBadgeClass(target.healthCondition)}`}>
                      {target.healthCondition || 'On Track'}
                    </span>
                  </td>
                  <td>
                    <span className={`tgt-badge ${getStatusBadgeClass(target.status)}`}>
                      {target.status}
                    </span>
                  </td>
                  <td>
                    <span style={{ whiteSpace: 'nowrap', color: target.isOverdue ? '#ef4444' : undefined, fontWeight: target.isOverdue ? 700 : undefined }}>
                      {formatDate(target.endDate)}
                    </span>
                  </td>
                  <td>
                    {/* One clearly aligned Actions column with horizontal visible text buttons, NO three-dot dropdown */}
                    <div className="tgt-actions-row">
                      <button className="tgt-action-btn primary" onClick={() => loadTargetWorkspace(target._id)}>
                        View Details
                      </button>
                      <button className="tgt-action-btn" onClick={() => openEditModal(target)}>
                        Edit Target
                      </button>
                      <button className="tgt-action-btn" onClick={() => handleRecalculate(target._id)} title="Recalculate from live CRM records">
                        Recalculate
                      </button>
                      <button
                        className="tgt-action-btn"
                        onClick={() => setAdjustmentModal({ open: true, target, proposedValue: '', type: 'Additive', reason: '', evidenceUrl: '' })}
                      >
                        Submit Adjustment
                      </button>
                      <button
                        className="tgt-action-btn"
                        onClick={() => setRecoveryModal({ open: true, target, title: `Recovery Plan: ${target.title}`, identifiedIssue: '', correctiveActions: '', deadline: target.endDate ? new Date(target.endDate).toISOString().slice(0, 10) : '', createFollowUpTask: true })}
                      >
                        Recovery Plan
                      </button>
                      <button className="tgt-action-btn" onClick={() => handleLifecycleAction(target._id, 'archive')}>
                        Archive
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* ── PAGINATION ── */}
      <div className="tgt-pagination">
        <div>
          Showing <strong>{targets.length > 0 ? (page - 1) * limit + 1 : 0}</strong> to{' '}
          <strong>{Math.min(page * limit, totalCount)}</strong> of <strong>{totalCount}</strong> targets
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span>Show</span>
            <select className="tgt-select" value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}>
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
          <div className="tgt-page-controls">
            <button className="tgt-page-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              ◀ Prev
            </button>
            <span style={{ padding: '0 0.4rem', fontWeight: 600 }}>
              {page} / {totalPages}
            </span>
            <button className="tgt-page-btn" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              Next ▶
            </button>
          </div>
        </div>
      </div>

      {/* ── CREATE / EDIT TARGET MODAL ── */}
      {showCreateModal && (
        <div className="tgt-modal-overlay">
          <div className="tgt-modal" style={{ maxWidth: '820px' }}>
            <div className="tgt-modal-header">
              <h2>{modalMode === 'create' ? 'Create Target Plan' : 'Edit Target Plan'}</h2>
              <button className="tgt-btn tgt-btn-icon" onClick={() => setShowCreateModal(false)}>
                <Icons.Close />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="tgt-workspace-tabs">
              <button className={`tgt-workspace-tab-btn ${createFormTab === 'basic' ? 'active' : ''}`} onClick={() => setCreateFormTab('basic')}>
                1. Basic Info
              </button>
              <button className={`tgt-workspace-tab-btn ${createFormTab === 'assignment' ? 'active' : ''}`} onClick={() => setCreateFormTab('assignment')}>
                2. Assignment
              </button>
              <button className={`tgt-workspace-tab-btn ${createFormTab === 'measurement' ? 'active' : ''}`} onClick={() => setCreateFormTab('measurement')}>
                3. Measurement & Goals
              </button>
              <button className={`tgt-workspace-tab-btn ${createFormTab === 'planning' ? 'active' : ''}`} onClick={() => setCreateFormTab('planning')}>
                4. Period & Planning
              </button>
            </div>

            <form onSubmit={handleSaveTarget} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              <div className="tgt-modal-body">
                {/* TAB 1: BASIC INFO */}
                {createFormTab === 'basic' && (
                  <>
                    <div className="tgt-form-group">
                      <label>Target Title <span className="req">*</span></label>
                      <input
                        type="text"
                        className="tgt-input"
                        placeholder="e.g. Q4 BD Revenue Milestone"
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        required
                      />
                    </div>

                    <div className="tgt-form-row">
                      <div className="tgt-form-group">
                        <label>Category</label>
                        <select
                          className="tgt-select"
                          value={formData.category}
                          onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                        >
                          <option value="Sales Revenue">Sales Revenue</option>
                          <option value="Lead Conversion">Lead Conversion</option>
                          <option value="Deal Closure">Deal Closure</option>
                          <option value="Task Completion">Task Completion</option>
                          <option value="Project Delivery">Project Delivery</option>
                          <option value="Quality KPI">Quality KPI</option>
                          <option value="Productivity">Productivity</option>
                          <option value="Learning & Development">Learning & Development</option>
                          <option value="Custom Metric">Custom Metric</option>
                        </select>
                      </div>

                      <div className="tgt-form-group">
                        <label>Measurement Unit</label>
                        <select
                          className="tgt-select"
                          value={formData.unit}
                          onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                        >
                          <option value="INR">INR (₹)</option>
                          <option value="USD">USD ($)</option>
                          <option value="Count">Count</option>
                          <option value="Percentage">Percentage (%)</option>
                          <option value="Hours">Hours</option>
                          <option value="Deals">Deals</option>
                          <option value="Leads">Leads</option>
                          <option value="Points">Points</option>
                        </select>
                      </div>

                      <div className="tgt-form-group">
                        <label>Direction</label>
                        <select
                          className="tgt-select"
                          value={formData.direction}
                          onChange={(e) => setFormData({ ...formData, direction: e.target.value })}
                        >
                          <option value="Higher is Better">Higher is Better</option>
                          <option value="Lower is Better">Lower is Better</option>
                        </select>
                      </div>
                    </div>

                    <div className="tgt-form-group">
                      <label>Description & Scope</label>
                      <textarea
                        className="tgt-textarea"
                        placeholder="Detailed business context and goals..."
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      />
                    </div>
                  </>
                )}

                {/* TAB 2: ASSIGNMENT */}
                {createFormTab === 'assignment' && (
                  <>
                    <div className="tgt-form-group">
                      <label>Assignment Level</label>
                      <div style={{ display: 'flex', gap: '0.8rem' }}>
                        {['Individual', 'Team', 'Department', 'Company'].map((lvl) => (
                          <label key={lvl} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.82rem' }}>
                            <input
                              type="radio"
                              name="assignmentLevel"
                              value={lvl}
                              checked={formData.assignmentLevel === lvl}
                              onChange={(e) => setFormData({ ...formData, assignmentLevel: e.target.value })}
                            />
                            {lvl}
                          </label>
                        ))}
                      </div>
                    </div>

                    {formData.assignmentLevel === 'Individual' && (
                      <div className="tgt-form-group">
                        <label>Assignee (Employee)</label>
                        <select
                          className="tgt-select"
                          value={formData.assignedTo[0] || ''}
                          onChange={(e) => setFormData({ ...formData, assignedTo: e.target.value ? [e.target.value] : [] })}
                        >
                          <option value="">-- Choose Employee --</option>
                          {users.map((u) => (
                            <option key={u._id} value={u._id}>
                              {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name} ({u.department || 'Employee'} - {u.designation || u.role})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {formData.assignmentLevel === 'Team' && (
                      <div className="tgt-form-row">
                        <div className="tgt-form-group">
                          <label>Team Name</label>
                          <input
                            type="text"
                            className="tgt-input"
                            placeholder="e.g. Inbound Sales Pod"
                            value={formData.teamName}
                            onChange={(e) => setFormData({ ...formData, teamName: e.target.value })}
                          />
                        </div>
                        <div className="tgt-form-group">
                          <label>Team Lead</label>
                          <select
                            className="tgt-select"
                            value={formData.teamLead}
                            onChange={(e) => setFormData({ ...formData, teamLead: e.target.value })}
                          >
                            <option value="">-- Choose Team Lead --</option>
                            {users.map((u) => (
                              <option key={u._id} value={u._id}>
                                {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {formData.assignmentLevel === 'Department' && (
                      <div className="tgt-form-group">
                        <label>Department</label>
                        <select
                          className="tgt-select"
                          value={formData.department}
                          onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                        >
                          <option value="">-- Choose Department --</option>
                          {departmentsList.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="tgt-form-row">
                      <div className="tgt-form-group">
                        <label>Responsible Manager / Target Owner</label>
                        <select
                          className="tgt-select"
                          value={formData.targetOwner}
                          onChange={(e) => setFormData({ ...formData, targetOwner: e.target.value })}
                        >
                          <option value="">-- Select Manager --</option>
                          {users.map((u) => (
                            <option key={u._id} value={u._id}>
                              {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="tgt-form-group">
                        <label>Reviewer / Approver</label>
                        <select
                          className="tgt-select"
                          value={formData.reviewer}
                          onChange={(e) => setFormData({ ...formData, reviewer: e.target.value })}
                        >
                          <option value="">-- Select Reviewer --</option>
                          {users.map((u) => (
                            <option key={u._id} value={u._id}>
                              {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {/* TAB 3: MEASUREMENT & GOALS */}
                {createFormTab === 'measurement' && (
                  <>
                    <div className="tgt-form-row">
                      <div className="tgt-form-group">
                        <label>Target Value <span className="req">*</span></label>
                        <input
                          type="number"
                          className="tgt-input"
                          min="0"
                          step="any"
                          placeholder="e.g. 500000"
                          value={formData.targetValue}
                          onChange={(e) => setFormData({ ...formData, targetValue: e.target.value })}
                          required
                        />
                      </div>

                      <div className="tgt-form-group">
                        <label>Baseline Value</label>
                        <input
                          type="number"
                          className="tgt-input"
                          min="0"
                          step="any"
                          value={formData.baselineValue}
                          onChange={(e) => setFormData({ ...formData, baselineValue: Number(e.target.value) })}
                        />
                      </div>
                    </div>

                    <div className="tgt-form-row">
                      <div className="tgt-form-group">
                        <label>Minimum Threshold</label>
                        <input
                          type="number"
                          className="tgt-input"
                          min="0"
                          step="any"
                          placeholder="e.g. 400000"
                          value={formData.minimumThreshold}
                          onChange={(e) => setFormData({ ...formData, minimumThreshold: e.target.value })}
                        />
                      </div>

                      <div className="tgt-form-group">
                        <label>Stretch Goal</label>
                        <input
                          type="number"
                          className="tgt-input"
                          min="0"
                          step="any"
                          placeholder="e.g. 600000"
                          value={formData.stretchGoal}
                          onChange={(e) => setFormData({ ...formData, stretchGoal: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="tgt-form-row">
                      <div className="tgt-form-group">
                        <label>Tracking Method</label>
                        <select
                          className="tgt-select"
                          value={formData.trackingMethod}
                          onChange={(e) => setFormData({ ...formData, trackingMethod: e.target.value })}
                        >
                          <option value="Hybrid">Hybrid (Source + Approved Manual Adjustments)</option>
                          <option value="Automatic">Automatic (Live Database CRM Source)</option>
                          <option value="Manual">Manual (Manual Progress & Evidence)</option>
                        </select>
                      </div>

                      <div className="tgt-form-group">
                        <label>Live CRM Source Module</label>
                        <select
                          className="tgt-select"
                          value={formData.sourceModule}
                          onChange={(e) => setFormData({ ...formData, sourceModule: e.target.value })}
                        >
                          <option value="Deals">Deals (Won Deals Revenue / Count)</option>
                          <option value="Tasks">Tasks (Completed Tasks)</option>
                          <option value="Projects">Projects (Delivered Projects)</option>
                          <option value="Leads">Leads (Converted Leads)</option>
                          <option value="None">None (Standalone)</option>
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {/* TAB 4: PERIOD & PLANNING */}
                {createFormTab === 'planning' && (
                  <>
                    <div className="tgt-form-row">
                      <div className="tgt-form-group">
                        <label>Period Type</label>
                        <select
                          className="tgt-select"
                          value={formData.periodType}
                          onChange={(e) => setFormData({ ...formData, periodType: e.target.value })}
                        >
                          <option value="Monthly">Monthly</option>
                          <option value="Quarterly">Quarterly</option>
                          <option value="Yearly">Yearly</option>
                          <option value="Weekly">Weekly</option>
                          <option value="Custom">Custom</option>
                        </select>
                      </div>

                      <div className="tgt-form-group">
                        <label>Period Label</label>
                        <input
                          type="text"
                          className="tgt-input"
                          placeholder="e.g. Q4 2026 / October"
                          value={formData.periodLabel}
                          onChange={(e) => setFormData({ ...formData, periodLabel: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="tgt-form-row">
                      <div className="tgt-form-group">
                        <label>Start Date</label>
                        <input
                          type="date"
                          className="tgt-input"
                          value={formData.startDate}
                          onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                        />
                      </div>

                      <div className="tgt-form-group">
                        <label>End Date (Deadline)</label>
                        <input
                          type="date"
                          className="tgt-input"
                          value={formData.endDate}
                          onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="tgt-modal-footer">
                <button type="button" className="tgt-btn tgt-btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="tgt-btn tgt-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Target Plan' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── TARGET DETAILS WORKSPACE (MODAL / DRAWER) ── */}
      {selectedTarget && (
        <div className="tgt-modal-overlay">
          <div className="tgt-modal tgt-workspace-modal">
            {/* Top Workspace Bar */}
            <div className="tgt-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <span className="tgt-id-badge" style={{ fontSize: '0.85rem' }}>
                  {selectedTarget.targetId || `TGT-${String(selectedTarget._id).slice(-4)}`}
                </span>
                <h2 style={{ fontSize: '1.15rem' }}>{selectedTarget.title}</h2>
                <span className={`tgt-badge ${getHealthBadgeClass(selectedTarget.healthCondition)}`}>
                  {selectedTarget.healthCondition}
                </span>
                <span className={`tgt-badge ${getStatusBadgeClass(selectedTarget.status)}`}>
                  {selectedTarget.status}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button className="tgt-btn tgt-btn-sm tgt-btn-secondary" onClick={() => handleRecalculate(selectedTarget._id)}>
                  Recalculate
                </button>
                <button className="tgt-btn tgt-btn-icon" onClick={() => setSelectedTarget(null)}>
                  <Icons.Close />
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="tgt-workspace-tabs">
              <button className={`tgt-workspace-tab-btn ${workspaceTab === 'overview' ? 'active' : ''}`} onClick={() => setWorkspaceTab('overview')}>
                Overview
              </button>
              <button className={`tgt-workspace-tab-btn ${workspaceTab === 'performance' ? 'active' : ''}`} onClick={() => setWorkspaceTab('performance')}>
                Performance & Hybrid Engine
              </button>
              <button className={`tgt-workspace-tab-btn ${workspaceTab === 'assignment' ? 'active' : ''}`} onClick={() => setWorkspaceTab('assignment')}>
                Assignment & Contributions ({selectedTarget.memberContributions?.length || 0})
              </button>
              <button className={`tgt-workspace-tab-btn ${workspaceTab === 'adjustments' ? 'active' : ''}`} onClick={() => setWorkspaceTab('adjustments')}>
                Manual Adjustments ({selectedTarget.manualAdjustments?.length || 0})
              </button>
              <button className={`tgt-workspace-tab-btn ${workspaceTab === 'recovery' ? 'active' : ''}`} onClick={() => setWorkspaceTab('recovery')}>
                Recovery & Risk ({selectedTarget.recoveryPlans?.length || 0})
              </button>
              <button className={`tgt-workspace-tab-btn ${workspaceTab === 'comments' ? 'active' : ''}`} onClick={() => setWorkspaceTab('comments')}>
                Comments ({selectedTarget.comments?.length || 0})
              </button>
              <button className={`tgt-workspace-tab-btn ${workspaceTab === 'history' ? 'active' : ''}`} onClick={() => setWorkspaceTab('history')}>
                Activity History
              </button>
              <button className={`tgt-workspace-tab-btn ${workspaceTab === 'actions' ? 'active' : ''}`} onClick={() => setWorkspaceTab('actions')}>
                Target Actions
              </button>
            </div>

            {/* Content Body */}
            <div className="tgt-modal-body">
              {/* TAB 1: OVERVIEW */}
              {workspaceTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tgt-detail-card">
                    <h3 className="tgt-detail-card-title">Key Target Information</h3>
                    <div className="tgt-info-grid">
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Category</span>
                        <span className="tgt-info-val">{selectedTarget.category}</span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Assignment Level</span>
                        <span className="tgt-info-val">{selectedTarget.assignmentLevel}</span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Target Goal</span>
                        <span className="tgt-info-val">{formatValueWithUnit(selectedTarget.targetValue, selectedTarget.unit)}</span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Actual Achieved</span>
                        <span className="tgt-info-val" style={{ color: '#059669' }}>
                          {formatValueWithUnit(selectedTarget.actualValue, selectedTarget.unit)}
                        </span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Attainment Rate</span>
                        <span className="tgt-info-val" style={{ fontWeight: 700 }}>{selectedTarget.achievementRate}%</span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Remaining Gap</span>
                        <span className="tgt-info-val">{formatValueWithUnit(selectedTarget.remainingGap, selectedTarget.unit)}</span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Required Pace</span>
                        <span className="tgt-info-val">{formatValueWithUnit(selectedTarget.requiredPace, selectedTarget.unit)} / day</span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Deadline</span>
                        <span className="tgt-info-val">{formatDate(selectedTarget.endDate)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar Card */}
                  <div className="tgt-detail-card">
                    <div className="tgt-detail-card-title">
                      <span>Attainment Progress: {selectedTarget.achievementRate}%</span>
                      <button className="tgt-btn tgt-btn-sm tgt-btn-secondary" onClick={() => handleRecalculate(selectedTarget._id)}>
                        Recalculate Live
                      </button>
                    </div>
                    <div className="tgt-progress-bg" style={{ height: '8px' }}>
                      <div className="tgt-progress-fill" style={{ width: `${Math.min(100, selectedTarget.achievementRate)}%` }}></div>
                    </div>
                    <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                      Tracking Method: <strong>{selectedTarget.trackingMethod}</strong> (Source Module: {selectedTarget.sourceModule || 'None'})
                    </span>
                  </div>

                  {/* Description & Objective */}
                  <div className="tgt-detail-card">
                    <h3 className="tgt-detail-card-title">Objective & Description</h3>
                    <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: '1.5', color: '#334155' }}>
                      {selectedTarget.description || 'No detailed description provided.'}
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 2: PERFORMANCE & HYBRID ENGINE */}
              {workspaceTab === 'performance' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tgt-detail-card">
                    <h3 className="tgt-detail-card-title">Reconciliation Breakdown</h3>
                    <table className="tgt-table" style={{ marginTop: '0.5rem' }}>
                      <thead>
                        <tr>
                          <th>Measurement Component</th>
                          <th>Value</th>
                          <th>Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td><strong>Live Database Source Value</strong></td>
                          <td><strong>{formatValueWithUnit(selectedTarget.sourceActualValue, selectedTarget.unit)}</strong></td>
                          <td>Automatically calculated from live CRM {selectedTarget.sourceModule} records</td>
                        </tr>
                        <tr>
                          <td><strong>Approved Manual Adjustments</strong></td>
                          <td><strong>+{formatValueWithUnit(selectedTarget.manualAdjustmentValue, selectedTarget.unit)}</strong></td>
                          <td>Approved supplementary evidence and manual adjustments</td>
                        </tr>
                        <tr style={{ background: '#f8fafc' }}>
                          <td><strong style={{ color: '#059669' }}>Final Verified Actual Value</strong></td>
                          <td><strong style={{ color: '#059669', fontSize: '1rem' }}>{formatValueWithUnit(selectedTarget.actualValue, selectedTarget.unit)}</strong></td>
                          <td>Reconciled performance against target goal</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 3: ASSIGNMENT & CONTRIBUTIONS */}
              {workspaceTab === 'assignment' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tgt-detail-card">
                    <div className="tgt-detail-card-title">
                      <span>Target Governance & Ownership</span>
                    </div>
                    <div className="tgt-info-grid">
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Responsible Owner</span>
                        <span className="tgt-info-val">{selectedTarget.targetOwnerName || 'Unassigned'}</span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Reviewer / Approver</span>
                        <span className="tgt-info-val">{selectedTarget.reviewerName || 'Unassigned'}</span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Department</span>
                        <span className="tgt-info-val">{selectedTarget.department || 'All'}</span>
                      </div>
                      <div className="tgt-info-item">
                        <span className="tgt-info-label">Team</span>
                        <span className="tgt-info-val">{selectedTarget.teamName || 'All'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Member Contributions */}
                  <div className="tgt-detail-card">
                    <div className="tgt-detail-card-title">
                      <span>Member Contributions ({selectedTarget.memberContributions?.length || 0})</span>
                      <button
                        className="tgt-btn tgt-btn-sm tgt-btn-primary"
                        onClick={() => setDistributeModal({ open: true, target: selectedTarget, distributions: selectedTarget.memberContributions || [] })}
                      >
                        Distribute Target
                      </button>
                    </div>

                    {selectedTarget.memberContributions && selectedTarget.memberContributions.length > 0 ? (
                      <table className="tgt-table" style={{ marginTop: '0.5rem' }}>
                        <thead>
                          <tr>
                            <th>Member</th>
                            <th>Weightage (%)</th>
                            <th>Allocated Target</th>
                            <th>Actual Achieved</th>
                            <th>Attainment (%)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedTarget.memberContributions.map((m, idx) => (
                            <tr key={idx}>
                              <td><strong>{m.name || 'Member'}</strong></td>
                              <td>{m.weightage}%</td>
                              <td>{formatValueWithUnit(m.allocatedTarget, selectedTarget.unit)}</td>
                              <td>{formatValueWithUnit(m.actualAchievement, selectedTarget.unit)}</td>
                              <td><strong>{m.progressPct}%</strong></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No individual member contributions distributed yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: MANUAL ADJUSTMENTS */}
              {workspaceTab === 'adjustments' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tgt-detail-card">
                    <div className="tgt-detail-card-title">
                      <span>Manual Adjustments & Evidence</span>
                      <button
                        className="tgt-btn tgt-btn-sm tgt-btn-primary"
                        onClick={() => setAdjustmentModal({ open: true, target: selectedTarget, proposedValue: '', type: 'Additive', reason: '', evidenceUrl: '' })}
                      >
                        + Submit Adjustment
                      </button>
                    </div>

                    {selectedTarget.manualAdjustments && selectedTarget.manualAdjustments.length > 0 ? (
                      <table className="tgt-table" style={{ marginTop: '0.5rem' }}>
                        <thead>
                          <tr>
                            <th>Proposed Value</th>
                            <th>Type</th>
                            <th>Reason</th>
                            <th>Submitted By</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedTarget.manualAdjustments.map((a) => (
                            <tr key={a.adjustmentId}>
                              <td><strong>+{formatValueWithUnit(a.proposedValue, selectedTarget.unit)}</strong></td>
                              <td>{a.type}</td>
                              <td>{a.reason}</td>
                              <td>{a.submittedByName} ({formatDate(a.submittedAt)})</td>
                              <td>
                                <span className={`tgt-badge ${a.status === 'Approved' ? 'tgt-status-achieved' : a.status === 'Pending' ? 'tgt-status-underreview' : 'tgt-status-notachieved'}`}>
                                  {a.status}
                                </span>
                              </td>
                              <td>
                                {a.status === 'Pending' && (
                                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                                    <button
                                      className="tgt-action-btn primary"
                                      onClick={() => setReviewAdjModal({ open: true, target: selectedTarget, adjustment: a, decision: 'Approved', reviewNotes: '' })}
                                    >
                                      Approve
                                    </button>
                                    <button
                                      className="tgt-action-btn danger"
                                      onClick={() => setReviewAdjModal({ open: true, target: selectedTarget, adjustment: a, decision: 'Rejected', reviewNotes: '' })}
                                    >
                                      Reject
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No manual adjustments submitted yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: RECOVERY & RISK */}
              {workspaceTab === 'recovery' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tgt-detail-card">
                    <div className="tgt-detail-card-title">
                      <span>Recovery Plans & Corrective Actions</span>
                      <button
                        className="tgt-btn tgt-btn-sm tgt-btn-primary"
                        onClick={() => setRecoveryModal({ open: true, target: selectedTarget, title: `Recovery: ${selectedTarget.title}`, identifiedIssue: '', correctiveActions: '', deadline: '', createFollowUpTask: true })}
                      >
                        + Create Recovery Plan
                      </button>
                    </div>

                    {selectedTarget.recoveryPlans && selectedTarget.recoveryPlans.length > 0 ? (
                      selectedTarget.recoveryPlans.map((plan) => (
                        <div key={plan.planId} style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <strong style={{ color: '#0f172a' }}>{plan.title}</strong>
                            <span className="tgt-badge tgt-status-active">{plan.status}</span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.78rem', color: '#475569' }}>
                            <strong>Corrective Actions:</strong> {plan.correctiveActions}
                          </p>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
                            <span>Owner: <strong>{plan.recoveryOwnerName}</strong></span>
                            <span>Deadline: <strong>{formatDate(plan.deadline)}</strong></span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No recovery plans needed currently.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 6: COMMENTS */}
              {workspaceTab === 'comments' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tgt-detail-card">
                    <h3 className="tgt-detail-card-title">Target Discussion & Progress Notes</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <textarea
                        className="tgt-textarea"
                        placeholder="Add performance notes or discussion..."
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', color: '#64748b', cursor: 'pointer' }}>
                          <input type="checkbox" checked={commentInternal} onChange={(e) => setCommentInternal(e.target.checked)} />
                          Internal note
                        </label>
                        <button
                          className="tgt-btn tgt-btn-sm tgt-btn-primary"
                          disabled={!commentText.trim()}
                          onClick={async () => {
                            if (!commentText.trim()) return;
                            await apiClient.post(`/targets/${selectedTarget._id}/comments`, { content: commentText.trim(), isInternal: commentInternal });
                            setCommentText('');
                            reloadSelectedTarget();
                          }}
                        >
                          Post Note
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.8rem' }}>
                      {selectedTarget.comments && selectedTarget.comments.length > 0 ? (
                        selectedTarget.comments.slice().reverse().map((c) => (
                          <div key={c.commentId} style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                              <strong style={{ fontSize: '0.8rem' }}>{c.userName}</strong>
                              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{formatDate(c.createdAt)}</span>
                            </div>
                            <p style={{ margin: 0, fontSize: '0.8rem', color: '#334155' }}>{c.content}</p>
                          </div>
                        ))
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>No comments posted yet.</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 7: ACTIVITY HISTORY */}
              {workspaceTab === 'history' && (
                <div className="tgt-detail-card">
                  <h3 className="tgt-detail-card-title">Audit Log</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: '0.6rem' }}>
                    {selectedTarget.history && selectedTarget.history.length > 0 ? (
                      selectedTarget.history.slice().reverse().map((h, idx) => (
                        <div key={idx} style={{ padding: '0.65rem', background: '#f8fafc', borderRadius: '4px', border: '1px solid #e2e8f0', fontSize: '0.78rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <strong style={{ color: '#0f172a' }}>{h.action}</strong>
                            <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>{formatDate(h.timestamp)}</span>
                          </div>
                          <span style={{ color: '#64748b' }}>By <strong>{h.performedByName}</strong> • {h.note}</span>
                        </div>
                      ))
                    ) : (
                      <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No audit history yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 8: TARGET ACTIONS */}
              {workspaceTab === 'actions' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tgt-detail-card">
                    <h3 className="tgt-detail-card-title">Lifecycle & Governance Actions</h3>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
                      <button className="tgt-action-btn primary" onClick={() => handleRecalculate(selectedTarget._id)}>
                        Recalculate Live (CRM Engine)
                      </button>
                      <button className="tgt-action-btn primary" onClick={() => handleLifecycleAction(selectedTarget._id, 'activate')}>
                        Activate Target
                      </button>
                      <button className="tgt-action-btn" onClick={() => handleLifecycleAction(selectedTarget._id, 'mark_achieved')}>
                        Mark Achieved
                      </button>
                      <button className="tgt-action-btn" onClick={() => handleLifecycleAction(selectedTarget._id, 'close_period')}>
                        Close Target Period
                      </button>
                      <button className="tgt-action-btn" onClick={() => handleLifecycleAction(selectedTarget._id, 'reopen')}>
                        Reopen Target
                      </button>
                      <button className="tgt-action-btn" onClick={() => handleLifecycleAction(selectedTarget._id, 'pause')}>
                        Pause Target
                      </button>
                      <button className="tgt-action-btn" onClick={() => handleLifecycleAction(selectedTarget._id, 'archive')}>
                        Archive Target
                      </button>
                      <button className="tgt-action-btn danger" onClick={() => setDeleteModal({ open: true, target: selectedTarget })}>
                        Delete Permanently
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="tgt-modal-footer">
              <button className="tgt-btn tgt-btn-secondary" onClick={() => setSelectedTarget(null)}>
                Close Workspace
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: SUBMIT ADJUSTMENT ── */}
      {adjustmentModal.open && (
        <div className="tgt-modal-overlay">
          <div className="tgt-modal" style={{ maxWidth: '440px' }}>
            <div className="tgt-modal-header">
              <h2>Submit Manual Adjustment</h2>
              <button className="tgt-btn tgt-btn-icon" onClick={() => setAdjustmentModal({ open: false, target: null, proposedValue: '', type: 'Additive', reason: '', evidenceUrl: '' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tgt-modal-body">
              <div className="tgt-form-group">
                <label>Proposed Adjustment Value ({adjustmentModal.target?.unit}) <span className="req">*</span></label>
                <input
                  type="number"
                  className="tgt-input"
                  step="any"
                  placeholder="e.g. 50000"
                  value={adjustmentModal.proposedValue}
                  onChange={(e) => setAdjustmentModal({ ...adjustmentModal, proposedValue: e.target.value })}
                />
              </div>

              <div className="tgt-form-group">
                <label>Adjustment Type</label>
                <select
                  className="tgt-select"
                  value={adjustmentModal.type}
                  onChange={(e) => setAdjustmentModal({ ...adjustmentModal, type: e.target.value })}
                >
                  <option value="Additive">Additive (+ to source value)</option>
                  <option value="Replacement">Replacement (overrides source value)</option>
                </select>
              </div>

              <div className="tgt-form-group">
                <label>Reason & Justification <span className="req">*</span></label>
                <textarea
                  className="tgt-textarea"
                  placeholder="Explain why this adjustment is justified..."
                  value={adjustmentModal.reason}
                  onChange={(e) => setAdjustmentModal({ ...adjustmentModal, reason: e.target.value })}
                />
              </div>

              <div className="tgt-form-group">
                <label>Evidence Document URL</label>
                <input
                  type="text"
                  className="tgt-input"
                  placeholder="Link to invoice, bank receipt, or approval"
                  value={adjustmentModal.evidenceUrl}
                  onChange={(e) => setAdjustmentModal({ ...adjustmentModal, evidenceUrl: e.target.value })}
                />
              </div>
            </div>
            <div className="tgt-modal-footer">
              <button className="tgt-btn tgt-btn-secondary" onClick={() => setAdjustmentModal({ open: false, target: null, proposedValue: '', type: 'Additive', reason: '', evidenceUrl: '' })}>
                Cancel
              </button>
              <button className="tgt-btn tgt-btn-primary" onClick={handleSubmitAdjustmentConfirm}>
                Submit Adjustment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: REVIEW ADJUSTMENT ── */}
      {reviewAdjModal.open && (
        <div className="tgt-modal-overlay">
          <div className="tgt-modal" style={{ maxWidth: '420px' }}>
            <div className="tgt-modal-header">
              <h2>Review Adjustment</h2>
              <button className="tgt-btn tgt-btn-icon" onClick={() => setReviewAdjModal({ open: false, target: null, adjustment: null, decision: 'Approved', reviewNotes: '' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tgt-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                Review adjustment of <strong>+{formatValueWithUnit(reviewAdjModal.adjustment?.proposedValue, reviewAdjModal.target?.unit)}</strong>.
              </p>
              <div className="tgt-form-group">
                <label>Decision</label>
                <select
                  className="tgt-select"
                  value={reviewAdjModal.decision}
                  onChange={(e) => setReviewAdjModal({ ...reviewAdjModal, decision: e.target.value })}
                >
                  <option value="Approved">Approve Adjustment</option>
                  <option value="Rejected">Reject Adjustment</option>
                </select>
              </div>
              <div className="tgt-form-group">
                <label>Review Notes</label>
                <input
                  type="text"
                  className="tgt-input"
                  placeholder="Optional review notes..."
                  value={reviewAdjModal.reviewNotes}
                  onChange={(e) => setReviewAdjModal({ ...reviewAdjModal, reviewNotes: e.target.value })}
                />
              </div>
            </div>
            <div className="tgt-modal-footer">
              <button className="tgt-btn tgt-btn-secondary" onClick={() => setReviewAdjModal({ open: false, target: null, adjustment: null, decision: 'Approved', reviewNotes: '' })}>
                Cancel
              </button>
              <button className="tgt-btn tgt-btn-primary" onClick={handleReviewAdjustmentConfirm}>
                Confirm Decision
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: RECOVERY PLAN ── */}
      {recoveryModal.open && (
        <div className="tgt-modal-overlay">
          <div className="tgt-modal" style={{ maxWidth: '480px' }}>
            <div className="tgt-modal-header">
              <h2>Create Recovery Action Plan</h2>
              <button className="tgt-btn tgt-btn-icon" onClick={() => setRecoveryModal({ open: false, target: null, title: '', identifiedIssue: '', correctiveActions: '', deadline: '', createFollowUpTask: true })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tgt-modal-body">
              <div className="tgt-form-group">
                <label>Plan Title <span className="req">*</span></label>
                <input
                  type="text"
                  className="tgt-input"
                  value={recoveryModal.title}
                  onChange={(e) => setRecoveryModal({ ...recoveryModal, title: e.target.value })}
                />
              </div>

              <div className="tgt-form-group">
                <label>Identified Issue / Performance Gap</label>
                <input
                  type="text"
                  className="tgt-input"
                  placeholder="What caused the lag in target attainment?"
                  value={recoveryModal.identifiedIssue}
                  onChange={(e) => setRecoveryModal({ ...recoveryModal, identifiedIssue: e.target.value })}
                />
              </div>

              <div className="tgt-form-group">
                <label>Corrective Actions <span className="req">*</span></label>
                <textarea
                  className="tgt-textarea"
                  placeholder="Specific actionable recovery tasks to close the gap..."
                  value={recoveryModal.correctiveActions}
                  onChange={(e) => setRecoveryModal({ ...recoveryModal, correctiveActions: e.target.value })}
                />
              </div>

              <div className="tgt-form-group">
                <label>Recovery Deadline</label>
                <input
                  type="date"
                  className="tgt-input"
                  value={recoveryModal.deadline}
                  onChange={(e) => setRecoveryModal({ ...recoveryModal, deadline: e.target.value })}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', color: '#0f172a', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={recoveryModal.createFollowUpTask}
                  onChange={(e) => setRecoveryModal({ ...recoveryModal, createFollowUpTask: e.target.checked })}
                />
                Automatically create linked task in <strong>My Tasks</strong> module
              </label>
            </div>
            <div className="tgt-modal-footer">
              <button className="tgt-btn tgt-btn-secondary" onClick={() => setRecoveryModal({ open: false, target: null, title: '', identifiedIssue: '', correctiveActions: '', deadline: '', createFollowUpTask: true })}>
                Cancel
              </button>
              <button className="tgt-btn tgt-btn-primary" onClick={handleAddRecoveryPlanConfirm}>
                Create Recovery Plan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: DISTRIBUTE TARGET ── */}
      {distributeModal.open && (
        <div className="tgt-modal-overlay">
          <div className="tgt-modal" style={{ maxWidth: '600px' }}>
            <div className="tgt-modal-header">
              <h2>Distribute Target Across Team</h2>
              <button className="tgt-btn tgt-btn-icon" onClick={() => setDistributeModal({ open: false, target: null, distributions: [] })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tgt-modal-body">
              <p style={{ margin: 0, fontSize: '0.82rem' }}>
                Allocate target goal of <strong>{formatValueWithUnit(distributeModal.target?.targetValue, distributeModal.target?.unit)}</strong> across members:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.5rem' }}>
                {distributeModal.distributions.map((d, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <span style={{ flex: 1, fontSize: '0.8rem', fontWeight: 600 }}>{d.name}</span>
                    <input
                      type="number"
                      className="tgt-input"
                      style={{ width: '80px' }}
                      placeholder="Weight %"
                      value={d.weightage}
                      onChange={(e) => {
                        const updated = [...distributeModal.distributions];
                        updated[idx].weightage = Number(e.target.value);
                        setDistributeModal({ ...distributeModal, distributions: updated });
                      }}
                    />
                    <input
                      type="number"
                      className="tgt-input"
                      style={{ width: '130px' }}
                      placeholder="Target Value"
                      value={d.allocatedTarget}
                      onChange={(e) => {
                        const updated = [...distributeModal.distributions];
                        updated[idx].allocatedTarget = Number(e.target.value);
                        setDistributeModal({ ...distributeModal, distributions: updated });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="tgt-modal-footer">
              <button className="tgt-btn tgt-btn-secondary" onClick={() => setDistributeModal({ open: false, target: null, distributions: [] })}>
                Cancel
              </button>
              <button
                className="tgt-btn tgt-btn-primary"
                onClick={async () => {
                  try {
                    await apiClient.post(`/targets/${distributeModal.target._id}/distribute`, { distributions: distributeModal.distributions });
                    setSuccess('Target distributed successfully');
                    setDistributeModal({ open: false, target: null, distributions: [] });
                    reloadSelectedTarget();
                  } catch (err) {
                    setError(err.response?.data?.message || 'Distribution failed');
                  }
                }}
              >
                Save Allocation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: DELETE CONFIRMATION ── */}
      {deleteModal.open && (
        <div className="tgt-modal-overlay">
          <div className="tgt-modal" style={{ maxWidth: '400px' }}>
            <div className="tgt-modal-header">
              <h2>Delete Target</h2>
              <button className="tgt-btn tgt-btn-icon" onClick={() => setDeleteModal({ open: false, target: null })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tgt-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                Are you sure you want to permanently delete target <strong>{deleteModal.target?.title}</strong>? This action cannot be undone.
              </p>
            </div>
            <div className="tgt-modal-footer">
              <button className="tgt-btn tgt-btn-secondary" onClick={() => setDeleteModal({ open: false, target: null })}>
                Cancel
              </button>
              <button
                className="tgt-btn tgt-btn-danger"
                onClick={async () => {
                  try {
                    await apiClient.patch(`/targets/${deleteModal.target._id}/lifecycle`, { action: 'delete' });
                    setSuccess('Target permanently deleted');
                    setDeleteModal({ open: false, target: null });
                    setSelectedTarget(null);
                    fetchMetrics();
                    fetchTargets();
                  } catch (err) {
                    setError(err.response?.data?.message || 'Failed to delete target');
                  }
                }}
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return isEmbedded ? content : <UserLayout pageTitle="Targets Management System">{content}</UserLayout>;
}
