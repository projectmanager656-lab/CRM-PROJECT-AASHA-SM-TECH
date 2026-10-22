import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../../../../services/apiClient';
import './BDActivitiesMaster.css';

// ── Helpers ──
const formatDateTime = (val) => {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch (e) {
    return String(val);
  }
};

const formatDateOnly = (val) => {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch (e) {
    return String(val);
  }
};

const ACTIVITY_TYPES = [
  'Call',
  'Phone Call',
  'WhatsApp',
  'Email',
  'Meeting',
  'Follow-up',
  'Note',
  'Proposal',
  'Client Visit',
  'Other',
];

const OUTCOMES = [
  'Connected & Discussed',
  'Meeting Scheduled',
  'Proposal Requested',
  'Quotation Required',
  'Interested',
  'Follow-up Required',
  'Deal Won',
  'Deal Lost',
  'No Answer / Voicemail',
  'Not Interested',
];

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const STATUSES = ['Scheduled', 'In Progress', 'Attempted', 'Completed', 'Rescheduled', 'Cancelled'];

export default function BDActivitiesMaster() {
  const navigate = useNavigate();

  // ── Core Data State ──
  const [activities, setActivities] = useState([]);
  const [totalActivitiesCount, setTotalActivitiesCount] = useState(0);
  const [followUps, setFollowUps] = useState([]);
  const [kpis, setKpis] = useState({
    total: 0,
    today: 0,
    upcoming: 0,
    overdue: 0,
    completed: 0,
    requiringFollowUp: 0,
  });

  const [loading, setLoading] = useState(true);
  const [streamLoading, setStreamLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // ── Filters & Active View State ──
  const [activeKpiFilter, setActiveKpiFilter] = useState('all'); // 'all' | 'today' | 'upcoming' | 'overdue' | 'completed'
  const [followUpFilter, setFollowUpFilter] = useState('today'); // 'today' | 'upcoming' | 'overdue' | 'completed' | 'all'
  const [deskLimitExpanded, setDeskLimitExpanded] = useState(false);

  // Stream Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [entityFilter, setEntityFilter] = useState('all'); // 'all' | 'client' | 'lead' | 'deal'
  const [selectedClient, setSelectedClient] = useState('all');
  const [selectedLead, setSelectedLead] = useState('all');
  const [selectedEmployee, setSelectedEmployee] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [dateRangeFilter, setDateRangeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  // Pagination State
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalPages, setTotalPages] = useState(1);

  // ── Linked Entities for Form / Selectors ──
  const [leadsList, setLeadsList] = useState([]);
  const [clientsList, setClientsList] = useState([]);
  const [dealsList, setDealsList] = useState([]);
  const [employeesList, setEmployeesList] = useState([]);

  // ── Modals / Drawers State ──
  const [showLogModal, setShowLogModal] = useState(false);
  const [detailActivity, setDetailActivity] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // Complete Modal
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [activityToComplete, setActivityToComplete] = useState(null);
  const [completeForm, setCompleteForm] = useState({
    outcome: 'Connected & Discussed',
    notes: '',
    scheduleNextFollowUp: false,
    nextFollowUpDate: '',
    nextFollowUpTime: '10:00 AM',
    nextFollowUpType: 'Follow-up',
    nextFollowUpTitle: '',
  });

  // Reschedule Modal
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [activityToReschedule, setActivityToReschedule] = useState(null);
  const [rescheduleData, setRescheduleData] = useState({
    newDate: '',
    newTime: '11:00 AM',
    reason: '',
  });

  // Edit Activity Modal
  const [showEditActivityModal, setShowEditActivityModal] = useState(false);
  const [editingActivity, setEditingActivity] = useState(null);
  const [editActivityForm, setEditActivityForm] = useState({
    title: '',
    type: 'Call',
    status: 'Scheduled',
    priority: 'Medium',
    outcome: '',
    nextAction: '',
    notes: '',
  });

  // Reassign Modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [activityToAssign, setActivityToAssign] = useState(null);
  const [assignForm, setAssignForm] = useState({ assigneeId: '', notes: '' });

  // Cancel Modal
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [activityToCancel, setActivityToCancel] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  // ── Form State for New Activity ──
  const [formData, setFormData] = useState({
    type: 'Call',
    title: '',
    outcome: '',
    notes: '',
    nextAction: '',
    scheduledDate: '',
    scheduledTime: '11:00 AM',
    priority: 'Medium',
    status: 'Scheduled',
    relatedEntityType: 'none', // 'none' | 'client' | 'lead' | 'deal'
    lead: '',
    client: '',
    deal: '',
    assignedTo: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4500);
  };

  // ── Initial Mount ──
  useEffect(() => {
    fetchMetadata();
  }, []);

  // ── Fetch KPIs & Desk When Desk Filter or KPI Filter Changes ──
  useEffect(() => {
    fetchKpisAndDesk();
  }, [followUpFilter]);

  // ── Fetch Stream When Stream Filters or Pagination Change ──
  useEffect(() => {
    fetchStreamActivities();
  }, [
    page,
    pageSize,
    typeFilter,
    selectedClient,
    selectedLead,
    selectedEmployee,
    statusFilter,
    outcomeFilter,
    priorityFilter,
    dateRangeFilter,
    sortBy,
    sortOrder,
    activeKpiFilter,
  ]);

  // ── Fetch Metadata (Leads, Clients, Deals, Users) ──
  const fetchMetadata = async () => {
    try {
      const [leadsRes, clientsRes, dealsRes, empRes] = await Promise.all([
        apiClient.get('/bd/leads', { params: { limit: 200 } }).catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/clients', { params: { limit: 200 } }).catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/deals', { params: { limit: 200 } }).catch(() => ({ data: { data: [] } })),
        apiClient.get('/users', { params: { limit: 200 } }).catch(() => ({ data: { data: [] } })),
      ]);

      if (leadsRes.data?.success) {
        setLeadsList(Array.isArray(leadsRes.data.data) ? leadsRes.data.data : leadsRes.data.data?.leads || []);
      }
      if (clientsRes.data?.success) {
        setClientsList(Array.isArray(clientsRes.data.data) ? clientsRes.data.data : clientsRes.data.data?.clients || []);
      }
      if (dealsRes.data?.success) {
        setDealsList(Array.isArray(dealsRes.data.data) ? dealsRes.data.data : []);
      }
      if (empRes.data?.success) {
        setEmployeesList(Array.isArray(empRes.data.data) ? empRes.data.data : []);
      }
    } catch (e) {
      console.warn('Metadata fetch warning:', e);
    }
  };

  // ── Fetch KPIs & Follow-up Action Desk ──
  const fetchKpisAndDesk = async () => {
    try {
      const [kpiRes, deskRes] = await Promise.all([
        apiClient.get('/bd/activities/summary'),
        apiClient.get('/bd/follow-ups', { params: { range: followUpFilter } }),
      ]);

      if (kpiRes.data?.success) {
        const d = kpiRes.data.data || {};
        setKpis({
          total: d.total || d.totalActivities || 0,
          today: d.today || d.activeDeskItems || 0,
          upcoming: d.upcoming || 0,
          overdue: d.overdue || d.overdueActionItems || 0,
          completed: d.completed || 0,
          requiringFollowUp: d.requiringFollowUp || d.pendingFollowUps || 0,
        });
      }

      if (deskRes.data?.success) {
        setFollowUps(deskRes.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load KPIs or Desk items:', err);
    }
  };

  // ── Fetch Stream Activities with Server-Side Pagination & Filters ──
  const fetchStreamActivities = async () => {
    setStreamLoading(true);
    setError('');
    try {
      const params = {
        paginated: 'true',
        page,
        limit: pageSize,
        search: searchTerm.trim() || undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        client: selectedClient !== 'all' ? selectedClient : undefined,
        lead: selectedLead !== 'all' ? selectedLead : undefined,
        assignedTo: selectedEmployee !== 'all' ? selectedEmployee : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        outcome: outcomeFilter !== 'all' ? outcomeFilter : undefined,
        priority: priorityFilter !== 'all' ? priorityFilter : undefined,
        range: activeKpiFilter !== 'all' ? activeKpiFilter : (dateRangeFilter !== 'all' ? dateRangeFilter : undefined),
        sortBy,
        sortOrder,
      };

      const res = await apiClient.get('/bd/activities', { params });
      if (res.data?.success) {
        const payload = res.data.data;
        if (Array.isArray(payload)) {
          setActivities(payload);
          setTotalActivitiesCount(payload.length);
          setTotalPages(1);
        } else {
          setActivities(payload.activities || []);
          setTotalActivitiesCount(payload.total || 0);
          setTotalPages(payload.totalPages || 1);
        }
      }
    } catch (err) {
      console.error('Failed to load activity stream:', err);
      setError(err.response?.data?.message || 'Failed to load activity records from Atlas.');
    } finally {
      setStreamLoading(false);
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ── Master Refresh Handler ──
  const handleRefreshAll = async () => {
    setRefreshing(true);
    await Promise.all([fetchKpisAndDesk(), fetchStreamActivities()]);
    showToast('Activity data refreshed from Atlas.');
  };

  // ── Prioritized Follow-ups Logic & Helpers ──
  const isDateToday = (d) => {
    if (!d) return false;
    const target = new Date(d);
    const now = new Date();
    return (
      target.getFullYear() === now.getFullYear() &&
      target.getMonth() === now.getMonth() &&
      target.getDate() === now.getDate()
    );
  };

  const prioritizedFollowUps = useMemo(() => {
    if (!Array.isArray(followUps)) return [];
    const list = [...followUps];
    return list.sort((a, b) => {
      const isDoneA = a.followUpStatus === 'Completed' || a.status === 'Completed';
      const isDoneB = b.followUpStatus === 'Completed' || b.status === 'Completed';
      if (isDoneA !== isDoneB) return isDoneA ? 1 : -1;

      const dateA = a.followUpDate ? new Date(a.followUpDate).getTime() : 0;
      const dateB = b.followUpDate ? new Date(b.followUpDate).getTime() : 0;
      const now = Date.now();
      const isOverdueA = !isDoneA && dateA > 0 && dateA < now;
      const isOverdueB = !isDoneB && dateB > 0 && dateB < now;
      if (isOverdueA !== isOverdueB) return isOverdueA ? -1 : 1;

      const priorityOrder = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
      const pA = priorityOrder[a.priority] ?? 2;
      const pB = priorityOrder[b.priority] ?? 2;
      if (pA !== pB) return pA - pB;

      return dateA - dateB;
    });
  }, [followUps]);

  const displayedFollowUps = deskLimitExpanded ? prioritizedFollowUps : prioritizedFollowUps.slice(0, 5);

  // ── Quick Open Create Follow-Up Modal ──
  const handleOpenCreateFollowUp = () => {
    setFormData({
      type: 'Follow-up',
      title: '',
      outcome: '',
      notes: '',
      nextAction: '',
      scheduledDate: new Date().toISOString().substring(0, 10),
      scheduledTime: '11:00 AM',
      priority: 'Medium',
      status: 'Scheduled',
      relatedEntityType: 'none',
      lead: '',
      client: '',
      deal: '',
      assignedTo: '',
      contactName: '',
      contactPhone: '',
      contactEmail: '',
    });
    setShowLogModal(true);
  };

  // ── Interactive KPI Card Click ──
  const handleKpiCardClick = (filterKey) => {
    if (activeKpiFilter === filterKey) {
      // Toggle off -> reset to all
      setActiveKpiFilter('all');
      setFollowUpFilter('all');
      setDateRangeFilter('all');
    } else {
      setActiveKpiFilter(filterKey);
      setFollowUpFilter(filterKey);
      setDateRangeFilter(filterKey === 'all' ? 'all' : filterKey);
    }
    setDeskLimitExpanded(false);
    setPage(1);
  };

  // ── Create Activity Handler ──
  const handleCreateActivity = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) return alert('Activity title is required.');
    setSubmitting(true);
    try {
      const isFu = Boolean(formData.scheduledDate) || formData.type === 'Follow-up';
      const payload = {
        title: formData.title.trim(),
        type: formData.type,
        status: formData.status,
        priority: formData.priority,
        outcome: formData.outcome.trim() || undefined,
        notes: formData.notes.trim() || undefined,
        nextAction: formData.nextAction.trim() || undefined,
        followUpDate: formData.scheduledDate || undefined,
        followUpTime: formData.scheduledTime || '11:00 AM',
        isFollowUp: isFu,
        client: formData.relatedEntityType === 'client' && formData.client ? formData.client : undefined,
        lead: formData.relatedEntityType === 'lead' && formData.lead ? formData.lead : undefined,
        deal: formData.relatedEntityType === 'deal' && formData.deal ? formData.deal : undefined,
        assignedTo: formData.assignedTo || undefined,
        contactPerson: (formData.contactName || formData.contactPhone || formData.contactEmail) ? {
          name: formData.contactName,
          phone: formData.contactPhone,
          email: formData.contactEmail,
        } : undefined,
      };

      const res = await apiClient.post('/bd/activities', payload);
      if (res.data?.success) {
        setShowLogModal(false);
        showToast('Activity record logged successfully.');
        setFormData({
          type: 'Call',
          title: '',
          outcome: '',
          notes: '',
          nextAction: '',
          scheduledDate: '',
          scheduledTime: '11:00 AM',
          priority: 'Medium',
          status: 'Scheduled',
          relatedEntityType: 'none',
          lead: '',
          client: '',
          deal: '',
          assignedTo: '',
          contactName: '',
          contactPhone: '',
          contactEmail: '',
        });
        handleRefreshAll();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save activity record.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Manage Activity Drawer Workflow ──
  const handleOpenManageActivity = async (item) => {
    if (!item) return;
    setDrawerLoading(true);
    setDetailActivity(item);
    try {
      const res = await apiClient.get(`/bd/activities/${item._id}`);
      if (res.data?.success && res.data.data) {
        setDetailActivity(res.data.data);
      }
    } catch (err) {
      console.warn('Could not load enriched activity details, using current record:', err);
    } finally {
      setDrawerLoading(false);
    }
  };
  const handleOpenDetails = handleOpenManageActivity;

  // ── Complete Activity Workflow ──
  const handleOpenCompleteModal = (item) => {
    setActivityToComplete(item);
    setCompleteForm({
      outcome: item.outcome || 'Connected & Discussed',
      notes: '',
      scheduleNextFollowUp: false,
      nextFollowUpDate: '',
      nextFollowUpTime: '10:00 AM',
      nextFollowUpType: 'Follow-up',
      nextFollowUpTitle: `Follow-up on ${item.title || 'discussion'}`,
    });
    setShowCompleteModal(true);
  };

  const handleSubmitComplete = async (e) => {
    e.preventDefault();
    if (!activityToComplete) return;
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/activities/${activityToComplete._id}/complete`, {
        outcome: completeForm.outcome,
        notes: completeForm.notes,
        scheduleNextFollowUp: completeForm.scheduleNextFollowUp,
        nextFollowUpDate: completeForm.nextFollowUpDate || undefined,
        nextFollowUpTime: completeForm.nextFollowUpTime || '10:00 AM',
        nextFollowUpType: completeForm.nextFollowUpType || 'Follow-up',
        nextFollowUpTitle: completeForm.nextFollowUpTitle || undefined,
      });

      setShowCompleteModal(false);
      const completedId = activityToComplete._id;
      setActivityToComplete(null);
      if (detailActivity?._id === completedId) {
        handleOpenManageActivity({ _id: completedId });
      }
      showToast('Activity marked as Completed.');
      handleRefreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to mark activity as completed.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Reschedule Activity Workflow ──
  const handleOpenRescheduleModal = (item) => {
    setActivityToReschedule(item);
    setRescheduleData({
      newDate: item.followUpDate ? new Date(item.followUpDate).toISOString().substring(0, 10) : '',
      newTime: item.followUpTime || '11:00 AM',
      reason: '',
    });
    setShowRescheduleModal(true);
  };

  const handleSubmitReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleData.newDate || !activityToReschedule) return;
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/activities/${activityToReschedule._id}/reschedule`, {
        rescheduledToDate: rescheduleData.newDate,
        rescheduledToTime: rescheduleData.newTime,
        reason: rescheduleData.reason.trim() || 'Client requested reschedule',
      });

      setShowRescheduleModal(false);
      const reschedId = activityToReschedule._id;
      setActivityToReschedule(null);
      if (detailActivity?._id === reschedId) {
        handleOpenManageActivity({ _id: reschedId });
      }
      showToast('Follow-up schedule updated in Atlas.');
      handleRefreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reschedule follow-up.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Cancel Activity Workflow ──
  const handleOpenCancelModal = (item) => {
    setActivityToCancel(item);
    setCancelReason('');
    setShowCancelModal(true);
  };

  const handleSubmitCancel = async (e) => {
    e.preventDefault();
    if (!activityToCancel) return;
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/activities/${activityToCancel._id}/cancel`, {
        reason: cancelReason.trim() || 'Client cancelled outreach / follow-up',
      });

      setShowCancelModal(false);
      const cancelledId = activityToCancel._id;
      setActivityToCancel(null);
      if (detailActivity?._id === cancelledId) {
        handleOpenManageActivity({ _id: cancelledId });
      }
      showToast('Activity marked as Cancelled.');
      handleRefreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel activity.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Edit Activity Modal ──
  const handleOpenEditActivity = (act) => {
    setEditingActivity(act);
    setEditActivityForm({
      title: act.title || '',
      type: act.type || 'Call',
      status: act.status || 'Scheduled',
      priority: act.priority || 'Medium',
      outcome: act.outcome || '',
      nextAction: act.nextAction || '',
      notes: act.notes || '',
      followUpDate: act.followUpDate ? new Date(act.followUpDate).toISOString().substring(0, 10) : '',
      followUpTime: act.followUpTime || '11:00 AM',
      assignedTo: act.user?._id || act.user || '',
    });
    setShowEditActivityModal(true);
  };

  const handleSubmitEditActivity = async (e) => {
    e.preventDefault();
    if (!editingActivity) return;
    setSubmitting(true);
    try {
      await apiClient.put(`/bd/activities/${editingActivity._id}`, editActivityForm);
      setShowEditActivityModal(false);
      const editedId = editingActivity._id;
      setEditingActivity(null);
      if (detailActivity?._id === editedId) {
        handleOpenManageActivity({ _id: editedId });
      }
      showToast('Activity record updated.');
      handleRefreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update activity record.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Reassign Owner ──
  const handleOpenAssignModal = (item) => {
    setActivityToAssign(item);
    setAssignForm({
      assigneeId: item.user?._id || item.user || '',
      notes: '',
    });
    setShowAssignModal(true);
  };

  const handleSubmitAssign = async (e) => {
    e.preventDefault();
    if (!activityToAssign || !assignForm.assigneeId) return alert('Select an employee.');
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/activities/${activityToAssign._id}/assign`, assignForm);
      setShowAssignModal(false);
      const assignedId = activityToAssign._id;
      setActivityToAssign(null);
      if (detailActivity?._id === assignedId) {
        handleOpenManageActivity({ _id: assignedId });
      }
      showToast('Activity owner reassigned successfully.');
      handleRefreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reassign owner.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Delete / Archive ──
  const handleDeleteActivity = async (id) => {
    if (!window.confirm('Are you sure you want to archive this activity record?')) return;
    try {
      await apiClient.delete(`/bd/activities/${id}`);
      showToast('Activity record archived.');
      if (detailActivity?._id === id) setDetailActivity(null);
      handleRefreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete activity.');
    }
  };


  // ── Reset Filters ──
  const handleResetFilters = () => {
    setSearchTerm('');
    setTypeFilter('all');
    setEntityFilter('all');
    setSelectedClient('all');
    setSelectedLead('all');
    setSelectedEmployee('all');
    setStatusFilter('all');
    setOutcomeFilter('all');
    setPriorityFilter('all');
    setDateRangeFilter('all');
    setActiveKpiFilter('all');
    setFollowUpFilter('all');
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
  };

  return (
    <div className="bdm-workspace">
      {/* ── Toast Notification ── */}
      {toastMessage && (
        <div className="bdm-toast">
          <span>✓ {toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage('')}
            className="bdm-btn bdm-btn-secondary bdm-btn-sm"
            style={{ padding: '2px 8px', fontSize: '0.75rem', background: '#334155', color: '#fff', border: 'none' }}
          >
            Close
          </button>
        </div>
      )}

      {/* ── Section A: Page Header ── */}
      <div className="bdm-header">
        <div className="bdm-header-left">
          <h2>⚡ Activities &amp; Follow-ups</h2>
          <p>Central customer interaction hub: track calls, emails, meetings, and scheduled business outreach</p>
        </div>
        <div className="bdm-header-actions">
          <button
            type="button"
            className="bdm-btn bdm-btn-secondary"
            onClick={handleRefreshAll}
            disabled={refreshing}
            title="Refresh records from MongoDB Atlas"
          >
            <span style={{ display: 'inline-block', transform: refreshing ? 'rotate(360deg)' : 'none', transition: 'transform 0.5s linear' }}>
              🔄
            </span>
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="bdm-btn bdm-btn-primary"
            onClick={() => setShowLogModal(true)}
            title="Create new activity record"
          >
            <span>+</span> Create Activity
          </button>
        </div>
      </div>

      {/* ── Section B: 5 Live Clickable Summary Cards ── */}
      <div className="bdm-kpis-grid">
        {/* Card 1: Total Activities */}
        <div
          className={`bdm-kpi-card ${activeKpiFilter === 'all' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('all')}
          title="Click to view all activities"
        >
          {activeKpiFilter === 'all' && <div className="bdm-kpi-active-indicator" />}
          <div className="bdm-kpi-top">
            <span className="bdm-kpi-title">Total Activities</span>
            <span className="bdm-kpi-icon">📊</span>
          </div>
          <div className="bdm-kpi-value" style={{ color: '#0f172a' }}>
            {kpis.total || 0}
          </div>
          <div className="bdm-kpi-sub">All logged pipeline touchpoints</div>
        </div>

        {/* Card 2: Due Today */}
        <div
          className={`bdm-kpi-card ${activeKpiFilter === 'today' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('today')}
          title="Click to filter activities due today"
        >
          {activeKpiFilter === 'today' && <div className="bdm-kpi-active-indicator" />}
          <div className="bdm-kpi-top">
            <span className="bdm-kpi-title">Due Today</span>
            <span className="bdm-kpi-icon">⚡</span>
          </div>
          <div className="bdm-kpi-value" style={{ color: '#d97706' }}>
            {kpis.today || 0}
          </div>
          <div className="bdm-kpi-sub">Immediate outreach required</div>
        </div>

        {/* Card 3: Upcoming */}
        <div
          className={`bdm-kpi-card ${activeKpiFilter === 'upcoming' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('upcoming')}
          title="Click to filter upcoming follow-ups"
        >
          {activeKpiFilter === 'upcoming' && <div className="bdm-kpi-active-indicator" />}
          <div className="bdm-kpi-top">
            <span className="bdm-kpi-title">Upcoming</span>
            <span className="bdm-kpi-icon">📅</span>
          </div>
          <div className="bdm-kpi-value" style={{ color: '#2563eb' }}>
            {kpis.upcoming || 0}
          </div>
          <div className="bdm-kpi-sub">Scheduled future touchpoints</div>
        </div>

        {/* Card 4: Overdue */}
        <div
          className={`bdm-kpi-card ${activeKpiFilter === 'overdue' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('overdue')}
          title="Click to filter overdue action items"
        >
          {activeKpiFilter === 'overdue' && <div className="bdm-kpi-active-indicator" />}
          <div className="bdm-kpi-top">
            <span className="bdm-kpi-title">Overdue</span>
            <span className="bdm-kpi-icon">⚠️</span>
          </div>
          <div className="bdm-kpi-value" style={{ color: '#ef4444' }}>
            {kpis.overdue || 0}
          </div>
          <div className="bdm-kpi-sub">Target deadline passed &amp; uncompleted</div>
        </div>

        {/* Card 5: Completed */}
        <div
          className={`bdm-kpi-card ${activeKpiFilter === 'completed' ? 'active' : ''}`}
          onClick={() => handleKpiCardClick('completed')}
          title="Click to filter completed interactions"
        >
          {activeKpiFilter === 'completed' && <div className="bdm-kpi-active-indicator" />}
          <div className="bdm-kpi-top">
            <span className="bdm-kpi-title">Completed</span>
            <span className="bdm-kpi-icon">✓</span>
          </div>
          <div className="bdm-kpi-value" style={{ color: '#16a34a' }}>
            {kpis.completed || 0}
          </div>
          <div className="bdm-kpi-sub">Successfully resolved outreach</div>
        </div>
      </div>

      {/* ── Section C: Follow-up Action Desk ── */}
      <div className="bdm-section-card bdm-desk-section">
        <div className="bdm-section-header">
          <div className="bdm-section-title-group">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <h3>⚡ Follow-up Action Desk</h3>
              <span className="bdm-queue-count-badge">
                {followUps.length} {followUps.length === 1 ? 'record' : 'records'}
              </span>
            </div>
            <p>Actionable outreach tasks prioritized for business development closure</p>
          </div>
          <div className="bdm-desk-header-actions">
            <div className="bdm-filter-pills">
              {['today', 'upcoming', 'overdue', 'completed', 'all'].map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`bdm-filter-pill ${followUpFilter === f ? 'active' : ''}`}
                  onClick={() => {
                    setFollowUpFilter(f);
                    setDeskLimitExpanded(false);
                  }}
                >
                  {f === 'today' ? 'Due Today' : f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="bdm-btn bdm-btn-primary bdm-btn-sm"
              onClick={handleOpenCreateFollowUp}
              title="Create a new scheduled follow-up"
            >
              <span>+</span> Create Follow-up
            </button>
          </div>
        </div>

        {prioritizedFollowUps.length === 0 ? (
          <div className="bdm-desk-empty-state-card">
            <div className="bdm-desk-empty-content">
              <span className="bdm-desk-empty-icon">✓</span>
              <div className="bdm-desk-empty-text">
                <strong>No follow-ups found in the "{followUpFilter === 'today' ? 'Due Today' : followUpFilter.charAt(0).toUpperCase() + followUpFilter.slice(1)}" queue.</strong>
                <span>All scheduled outreach tasks in this queue are completed or none have been assigned yet.</span>
              </div>
            </div>
            <button
              type="button"
              className="bdm-btn bdm-btn-primary"
              onClick={handleOpenCreateFollowUp}
            >
              <span>+</span> Create Follow-up
            </button>
          </div>
        ) : (
          <div className="bdm-followups-list">
            <div className="bdm-desk-table-header">
              <div className="bdm-th bdm-th-details">Activity Details &amp; Relationships</div>
              <div className="bdm-th bdm-th-deadline">Target Due Date</div>
              <div className="bdm-th bdm-th-status">Status</div>
              <div className="bdm-th bdm-th-priority">Priority</div>
              <div className="bdm-th bdm-th-action">Manage Activity</div>
            </div>
            {displayedFollowUps.map((item) => {
              const isOverdue = item.isOverdue || (item.followUpStatus !== 'Completed' && item.status !== 'Completed' && item.followUpDate && new Date(item.followUpDate) < new Date());
              const isDone = item.followUpStatus === 'Completed' || item.status === 'Completed';
              const isDueToday = !isDone && !isOverdue && item.followUpDate && isDateToday(item.followUpDate);

              return (
                <div
                  key={item._id}
                  className={`bdm-followup-row ${isDone ? 'row-completed' : (isOverdue ? 'row-overdue' : (isDueToday ? 'row-today' : ''))}`}
                >
                  {/* Column 1: Details */}
                  <div className="bdm-col-details">
                    <div className="bdm-row-header">
                      <span className="bdm-row-title" title={item.title}>
                        {item.title}
                      </span>
                      <span className="bdm-type-pill">
                        {item.type || 'Follow-up'}
                      </span>
                      {item.purpose && item.purpose !== item.type && (
                        <span className="bdm-purpose-pill">
                          {item.purpose}
                        </span>
                      )}
                    </div>

                    <div className="bdm-row-meta">
                      {/* Association chip */}
                      <div className="bdm-row-entity">
                        {item.client ? (
                          <button
                            type="button"
                            className="bdm-entity-chip bdm-entity-client"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/user/clients/${item.client._id || item.client}`);
                            }}
                            title="Open client workspace"
                          >
                            🏢 {item.client?.company || item.client?.name || 'Client'}
                          </button>
                        ) : item.lead ? (
                          <button
                            type="button"
                            className="bdm-entity-chip bdm-entity-lead"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/dashboard/business-development?tab=leads&leadId=${item.lead._id || item.lead}`);
                            }}
                            title="View linked lead"
                          >
                            🎯 {item.lead?.name || item.lead?.company || 'Lead'}
                          </button>
                        ) : item.deal ? (
                          <button
                            type="button"
                            className="bdm-entity-chip bdm-entity-deal"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/dashboard/business-development?tab=deals&dealId=${item.deal._id || item.deal}`);
                            }}
                            title="View linked deal"
                          >
                            💼 {item.deal?.title || 'Deal'}
                          </button>
                        ) : (
                          <span className="bdm-entity-none">Direct Task</span>
                        )}
                      </div>

                      {/* Assigned Representative */}
                      <span className="bdm-meta-item" title="Assigned Representative">
                        <span className="bdm-meta-icon">👤</span>
                        <span className="bdm-meta-label">Assigned:</span>
                        <strong className="bdm-meta-val">
                          {item.user?.firstName ? `${item.user.firstName} ${item.user.lastName || ''}`.trim() : item.userName || 'Unassigned'}
                        </strong>
                      </span>
                    </div>

                    {/* Summary or Notes */}
                    {(item.notes || item.nextAction) && (
                      <div className="bdm-row-notes-line">
                        {item.nextAction && (
                          <span className="bdm-note-action">
                            <strong>Next:</strong> {item.nextAction}
                          </span>
                        )}
                        {item.notes && (
                          <span className="bdm-note-body" title={item.notes}>
                            {item.notes}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Column 2: Fixed-width Deadline */}
                  <div className="bdm-col-deadline">
                    <span
                      className={`bdm-deadline-badge ${isOverdue ? 'due-overdue' : (isDueToday ? 'due-today' : (isDone ? 'due-done' : ''))}`}
                      title="Scheduled Due Date & Time"
                    >
                      <span className="bdm-deadline-date">
                        {formatDateOnly(item.followUpDate)}
                      </span>
                      <span className="bdm-deadline-time">
                        {item.followUpTime || '10:00 AM'}
                      </span>
                    </span>
                  </div>

                  {/* Column 3: Fixed-width Status */}
                  <div className="bdm-col-status">
                    <span className={`bdm-badge bdm-badge-${isDone ? 'completed' : (isOverdue ? 'overdue' : (isDueToday ? 'today' : 'pending'))}`}>
                      {isDone ? '✓ Completed' : (isOverdue ? '⚠️ Overdue' : (isDueToday ? '⚡ Due Today' : '⏳ Pending'))}
                    </span>
                  </div>

                  {/* Column 4: Fixed-width Priority */}
                  <div className="bdm-col-priority">
                    <span
                      className="bdm-priority-badge"
                      style={{
                        background: item.priority === 'Urgent' ? '#fee2e2' : item.priority === 'High' ? '#ffedd5' : item.priority === 'Low' ? '#f1f5f9' : '#eff6ff',
                        color: item.priority === 'Urgent' ? '#b91c1c' : item.priority === 'High' ? '#c2410c' : item.priority === 'Low' ? '#475569' : '#1d4ed8',
                        borderColor: item.priority === 'Urgent' ? '#fca5a5' : item.priority === 'High' ? '#fdba74' : item.priority === 'Low' ? '#cbd5e1' : '#bfdbfe',
                      }}
                    >
                      {item.priority || 'Normal'}
                    </span>
                  </div>

                  {/* Column 5: Fixed-width Action Button */}
                  <div className="bdm-col-action">
                    <button
                      type="button"
                      className="bdm-btn bdm-btn-manage"
                      onClick={() => handleOpenManageActivity(item)}
                      title={`Manage Activity: ${item.title}`}
                    >
                      Manage Activity
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* View All / Show Less Toggle Bar */}
        {prioritizedFollowUps.length > 5 && (
          <div className="bdm-desk-footer-bar">
            <span className="bdm-desk-counter">
              Showing {displayedFollowUps.length} of {prioritizedFollowUps.length} prioritized follow-ups
            </span>
            <button
              type="button"
              className="bdm-btn bdm-btn-secondary bdm-btn-sm"
              onClick={() => setDeskLimitExpanded(!deskLimitExpanded)}
            >
              {deskLimitExpanded ? '▲ Show Top 5' : `▼ View All (${prioritizedFollowUps.length})`}
            </button>
          </div>
        )}
      </div>

      {/* ── Section D: Communication & Interaction Stream ── */}
      <div className="bdm-section-card">
        <div className="bdm-section-header">
          <div className="bdm-section-title-group">
            <h3>💬 Communication &amp; Interaction Stream</h3>
            <p>Searchable timeline of every call, email, meeting, and outreach event recorded across the pipeline</p>
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
            {totalActivitiesCount} Total Records
          </div>
        </div>

        {/* Stream Filters Toolbar */}
        <div className="bdm-stream-toolbar">
          <div className="bdm-stream-top-filters">
            <input
              type="text"
              placeholder="Search stream by title, notes, client, or lead..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchStreamActivities()}
              className="bdm-stream-search-input"
            />
            <button
              type="button"
              className="bdm-btn bdm-btn-secondary bdm-btn-sm"
              onClick={fetchStreamActivities}
            >
              Search
            </button>
            <button
              type="button"
              className="bdm-btn bdm-btn-secondary bdm-btn-sm"
              onClick={handleResetFilters}
              title="Reset all filters"
            >
              Reset Filters
            </button>
          </div>

          <div className="bdm-stream-secondary-filters">
            {/* Type */}
            <select
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
              className="bdm-stream-select"
            >
              <option value="all">All Types</option>
              {ACTIVITY_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            {/* Client */}
            <select
              value={selectedClient}
              onChange={(e) => { setSelectedClient(e.target.value); setPage(1); }}
              className="bdm-stream-select"
            >
              <option value="all">All Clients</option>
              {clientsList.map((c) => (
                <option key={c._id} value={c._id}>{c.company || c.name}</option>
              ))}
            </select>

            {/* Lead */}
            <select
              value={selectedLead}
              onChange={(e) => { setSelectedLead(e.target.value); setPage(1); }}
              className="bdm-stream-select"
            >
              <option value="all">All Leads</option>
              {leadsList.map((l) => (
                <option key={l._id} value={l._id}>{l.name} ({l.leadCode})</option>
              ))}
            </select>

            {/* Owner */}
            <select
              value={selectedEmployee}
              onChange={(e) => { setSelectedEmployee(e.target.value); setPage(1); }}
              className="bdm-stream-select"
            >
              <option value="all">All Team Members</option>
              {employeesList.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.firstName} {emp.lastName || ''}
                </option>
              ))}
            </select>

            {/* Status */}
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="bdm-stream-select"
            >
              <option value="all">All Statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            {/* Outcome */}
            <select
              value={outcomeFilter}
              onChange={(e) => { setOutcomeFilter(e.target.value); setPage(1); }}
              className="bdm-stream-select"
            >
              <option value="all">All Outcomes</option>
              {OUTCOMES.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>

            {/* Priority */}
            <select
              value={priorityFilter}
              onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}
              className="bdm-stream-select"
            >
              <option value="all">All Priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            {/* Date Range */}
            <select
              value={dateRangeFilter}
              onChange={(e) => { setDateRangeFilter(e.target.value); setPage(1); }}
              className="bdm-stream-select"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="this_week">This Week</option>
              <option value="this_month">This Month</option>
            </select>

            {/* Sort By */}
            <select
              value={sortBy}
              onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
              className="bdm-stream-select"
            >
              <option value="createdAt">Sort: Created Date</option>
              <option value="followUpDate">Sort: Target Date</option>
              <option value="priority">Sort: Priority</option>
            </select>
          </div>
        </div>

        {/* Stream List Content */}
        {streamLoading ? (
          <div className="bdm-stream-loading-state">
            <span>⏳</span> Loading activities from MongoDB Atlas...
          </div>
        ) : activities.length === 0 ? (
          <div className="bdm-stream-empty-state">
            No activity records match your current filter criteria.
          </div>
        ) : (
          <div className="bdm-stream-list">
            {activities.map((act) => {
              const typeIcon = act.type === 'Call' ? '📞' : act.type === 'Email' ? '✉️' : act.type === 'Meeting' ? '🤝' : act.type === 'WhatsApp' ? '💬' : act.type === 'Follow-up' ? '⏰' : act.type === 'Proposal' ? '📄' : '📝';
              const typeBg = act.type === 'Call' ? '#eff6ff' : act.type === 'Email' ? '#f3e8ff' : act.type === 'Meeting' ? '#ecfdf5' : act.type === 'WhatsApp' ? '#dcfce7' : '#fffbeb';
              const typeColor = act.type === 'Call' ? '#2563eb' : act.type === 'Email' ? '#7c3aed' : act.type === 'Meeting' ? '#059669' : act.type === 'WhatsApp' ? '#16a34a' : '#d97706';
              const isClosed = act.status === 'Completed' || act.followUpStatus === 'Completed' || act.status === 'Cancelled' || act.followUpStatus === 'Cancelled';

              return (
                <div key={act._id} className="bdm-stream-item">
                  <div className="bdm-stream-item-main">
                    <div className="bdm-stream-type-icon" style={{ background: typeBg, color: typeColor }}>
                      {typeIcon}
                    </div>
                    <div className="bdm-stream-item-content">
                      <div className="bdm-stream-header-row">
                        <strong className="bdm-stream-title">{act.title || act.type}</strong>
                        <span className="bdm-badge" style={{ background: typeBg, color: typeColor }}>
                          {act.type}
                        </span>
                        {act.outcome && (
                          <span className="bdm-badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                            {act.outcome}
                          </span>
                        )}
                        <span
                          className="bdm-badge"
                          style={{
                            background: act.status === 'Completed' ? '#dcfce7' : act.status === 'Cancelled' ? '#f1f5f9' : '#fef3c7',
                            color: act.status === 'Completed' ? '#15803d' : act.status === 'Cancelled' ? '#64748b' : '#b45309',
                          }}
                        >
                          {act.status}
                        </span>
                        {act.priority && (
                          <span
                            className="bdm-badge"
                            style={{
                              background: act.priority === 'Urgent' ? '#fee2e2' : '#f1f5f9',
                              color: act.priority === 'Urgent' ? '#b91c1c' : '#475569',
                            }}
                          >
                            {act.priority}
                          </span>
                        )}
                      </div>

                      {/* Associated Entities */}
                      <div className="bdm-stream-entity-row">
                        {act.client && (
                          <button
                            type="button"
                            className="bdm-entity-chip bdm-entity-client"
                            onClick={() => navigate(`/user/clients/${act.client._id || act.client}`)}
                          >
                            🏢 {act.client?.company || act.client?.name || 'Client'}
                          </button>
                        )}
                        {act.lead && (
                          <button
                            type="button"
                            className="bdm-entity-chip bdm-entity-lead"
                            onClick={() => navigate(`/dashboard/business-development?tab=leads&leadId=${act.lead._id || act.lead}`)}
                          >
                            🎯 Lead: {act.lead?.name || 'Lead'}
                          </button>
                        )}
                        {act.deal && (
                          <button
                            type="button"
                            className="bdm-entity-chip bdm-entity-deal"
                            onClick={() => navigate(`/dashboard/business-development?tab=deals&dealId=${act.deal._id || act.deal}`)}
                          >
                            💼 Deal: {act.deal?.title || 'Deal'}
                          </button>
                        )}
                        <span>• Logged by <strong>{act.user?.firstName ? `${act.user.firstName} ${act.user.lastName || ''}` : act.userName || 'BD Staff'}</strong></span>
                        {act.followUpDate && (
                          <span>• Target Date: <strong>{formatDateOnly(act.followUpDate)}</strong> {act.followUpTime || ''}</span>
                        )}
                      </div>

                      {act.notes && <p className="bdm-stream-notes">{act.notes}</p>}

                      {act.nextAction && (
                        <div className="bdm-stream-next-action">
                          👉 Next Action: {act.nextAction}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions & Timestamps */}
                  <div className="bdm-stream-item-right">
                    <div className="bdm-stream-timestamp">
                      {formatDateTime(act.createdAt)}
                    </div>
                    <div className="bdm-stream-actions">
                      <button
                        type="button"
                        className="bdm-btn bdm-btn-manage"
                        onClick={() => handleOpenManageActivity(act)}
                        title="Manage Activity"
                      >
                        Manage Activity
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Bar */}
        <div className="bdm-pagination">
          <div className="bdm-pagination-info">
            Showing Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalActivitiesCount} Total Activities)
          </div>
          <div className="bdm-pagination-controls">
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
              className="bdm-stream-select"
              style={{ padding: '0.3rem 0.5rem' }}
            >
              <option value={10}>10 per page</option>
              <option value={25}>25 per page</option>
              <option value={50}>50 per page</option>
            </select>
            <button
              type="button"
              className="bdm-btn bdm-btn-secondary bdm-btn-sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || streamLoading}
            >
              Previous
            </button>
            <button
              type="button"
              className="bdm-btn bdm-btn-secondary bdm-btn-sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || streamLoading}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ── Complete Activity Management Drawer (Phase 6) ── */}
      {detailActivity && (
        <div className="bdm-drawer-overlay" onClick={() => setDetailActivity(null)}>
          <div className="bdm-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="bdm-drawer-head">
              <div>
                <h3>Manage Activity</h3>
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Record ID: {detailActivity._id} • {detailActivity.type || 'Activity'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetailActivity(null)}
                className="bdm-btn bdm-btn-secondary bdm-btn-sm"
              >
                Close
              </button>
            </div>

            {/* Top Management Actions Bar (Text Buttons) */}
            <div className="bdm-mgmt-actions-bar">
              <button
                type="button"
                className="bdm-btn bdm-btn-secondary bdm-btn-sm"
                onClick={() => handleOpenEditActivity(detailActivity)}
              >
                Edit Activity
              </button>
              {detailActivity.status !== 'Completed' && detailActivity.status !== 'Cancelled' && (
                <>
                  <button
                    type="button"
                    className="bdm-btn bdm-btn-success bdm-btn-sm"
                    onClick={() => handleOpenCompleteModal(detailActivity)}
                  >
                    Mark Completed
                  </button>
                  <button
                    type="button"
                    className="bdm-btn bdm-btn-secondary bdm-btn-sm"
                    onClick={() => handleOpenRescheduleModal(detailActivity)}
                  >
                    Reschedule Follow-up
                  </button>
                  <button
                    type="button"
                    className="bdm-btn bdm-btn-secondary bdm-btn-sm"
                    onClick={() => handleOpenAssignModal(detailActivity)}
                  >
                    Assign Employee
                  </button>
                  <button
                    type="button"
                    className="bdm-btn bdm-btn-danger bdm-btn-sm"
                    onClick={() => handleOpenCancelModal(detailActivity)}
                  >
                    Cancel Activity
                  </button>
                </>
              )}
              <button
                type="button"
                className="bdm-btn bdm-btn-secondary bdm-btn-sm"
                style={{ color: '#ef4444' }}
                onClick={() => handleDeleteActivity(detailActivity._id)}
              >
                Archive Activity
              </button>
            </div>

            <div className="bdm-drawer-body">
              {drawerLoading ? (
                <div style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                  Loading detailed associations from MongoDB Atlas...
                </div>
              ) : (
                <>
                  {/* Section 1: Activity Details */}
                  <div className="bdm-mgmt-section">
                    <div className="bdm-mgmt-section-title">1. Activity Details</div>
                    <div className="bdm-detail-grid-2">
                      <div>
                        <span className="bdm-detail-label">Subject / Title</span>
                        <div className="bdm-detail-value" style={{ fontWeight: 700 }}>
                          {detailActivity.title}
                        </div>
                      </div>
                      <div>
                        <span className="bdm-detail-label">Activity Type</span>
                        <div className="bdm-detail-value">
                          <span className="bdm-badge" style={{ background: '#eff6ff', color: '#2563eb' }}>
                            {detailActivity.type}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="bdm-detail-label">Current Status</span>
                        <div className="bdm-detail-value">
                          <span
                            className="bdm-badge"
                            style={{
                              background: detailActivity.status === 'Completed' ? '#dcfce7' : detailActivity.status === 'Cancelled' ? '#f1f5f9' : '#fef3c7',
                              color: detailActivity.status === 'Completed' ? '#15803d' : detailActivity.status === 'Cancelled' ? '#64748b' : '#b45309',
                            }}
                          >
                            {detailActivity.status}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="bdm-detail-label">Priority Level</span>
                        <div className="bdm-detail-value">
                          <span
                            className="bdm-badge"
                            style={{
                              background: detailActivity.priority === 'Urgent' ? '#fee2e2' : '#f8fafc',
                              color: detailActivity.priority === 'Urgent' ? '#b91c1c' : '#475569',
                            }}
                          >
                            {detailActivity.priority || 'Medium'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Outcome & Notes */}
                  <div className="bdm-mgmt-section">
                    <div className="bdm-mgmt-section-title">2. Engagement Outcome &amp; Discussion Notes</div>
                    <div className="bdm-detail-grid-2">
                      <div style={{ gridColumn: 'span 2' }}>
                        <span className="bdm-detail-label">Recorded Outcome</span>
                        <div className="bdm-detail-value">
                          {detailActivity.outcome ? (
                            <span className="bdm-badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                              {detailActivity.outcome}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>No outcome recorded yet</span>
                          )}
                        </div>
                      </div>
                      {detailActivity.nextAction && (
                        <div style={{ gridColumn: 'span 2' }}>
                          <span className="bdm-detail-label">Next Action Plan</span>
                          <div className="bdm-detail-value" style={{ color: '#0369a1', fontWeight: 600 }}>
                            👉 {detailActivity.nextAction}
                          </div>
                        </div>
                      )}
                      {detailActivity.notes && (
                        <div style={{ gridColumn: 'span 2' }}>
                          <span className="bdm-detail-label">Discussion Notes &amp; Minutes</span>
                          <div className="bdm-detail-value" style={{ background: '#f8fafc', padding: '0.65rem', borderRadius: '8px', border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>
                            {detailActivity.notes}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section 3: Schedule & Timing */}
                  <div className="bdm-mgmt-section">
                    <div className="bdm-mgmt-section-title">3. Schedule &amp; Timing</div>
                    <div className="bdm-detail-grid-2">
                      <div>
                        <span className="bdm-detail-label">Logged Date</span>
                        <div className="bdm-detail-value">{formatDateTime(detailActivity.createdAt)}</div>
                      </div>
                      <div>
                        <span className="bdm-detail-label">Target Due Date</span>
                        <div className="bdm-detail-value">
                          {detailActivity.followUpDate ? (
                            <span>{formatDateOnly(detailActivity.followUpDate)} {detailActivity.followUpTime || ''}</span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>Not scheduled</span>
                          )}
                        </div>
                      </div>
                      {detailActivity.completedAt && (
                        <div>
                          <span className="bdm-detail-label">Completed Timestamp</span>
                          <div className="bdm-detail-value" style={{ color: '#16a34a', fontWeight: 600 }}>
                            ✓ {formatDateTime(detailActivity.completedAt)}
                            {detailActivity.completedByName && <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>by {detailActivity.completedByName}</span>}
                          </div>
                        </div>
                      )}
                      {detailActivity.cancelledAt && (
                        <div style={{ gridColumn: 'span 2' }}>
                          <span className="bdm-detail-label">Cancellation Record</span>
                          <div className="bdm-detail-value" style={{ color: '#dc2626' }}>
                            Cancelled at {formatDateTime(detailActivity.cancelledAt)}
                            {detailActivity.cancellationReason && (
                              <div style={{ fontSize: '0.8rem', marginTop: '0.2rem', color: '#7f1d1d' }}>
                                Reason: {detailActivity.cancellationReason}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section 4: Associated CRM Relationships */}
                  <div className="bdm-mgmt-section">
                    <div className="bdm-mgmt-section-title">4. Associated CRM Relationships</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {detailActivity.client && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '0.6rem 0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <div>
                            <span className="bdm-detail-label" style={{ marginBottom: 0 }}>Linked Client</span>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>{detailActivity.client.company || detailActivity.client.name}</div>
                          </div>
                          <button
                            type="button"
                            className="bdm-btn bdm-btn-secondary bdm-btn-sm"
                            onClick={() => navigate(`/user/clients/${detailActivity.client._id || detailActivity.client}`)}
                          >
                            Manage Client in CRM →
                          </button>
                        </div>
                      )}

                      {detailActivity.lead && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '0.6rem 0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <div>
                            <span className="bdm-detail-label" style={{ marginBottom: 0 }}>Linked Sales Lead</span>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>{detailActivity.lead.name} ({detailActivity.lead.leadCode || 'LEAD'})</div>
                          </div>
                          <button
                            type="button"
                            className="bdm-btn bdm-btn-secondary bdm-btn-sm"
                            onClick={() => navigate(`/dashboard/business-development?tab=leads&leadId=${detailActivity.lead._id || detailActivity.lead}`)}
                          >
                            View Lead Record →
                          </button>
                        </div>
                      )}

                      {detailActivity.deal && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '0.6rem 0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <div>
                            <span className="bdm-detail-label" style={{ marginBottom: 0 }}>Linked Opportunity / Deal</span>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>{detailActivity.deal.title}</div>
                          </div>
                          <button
                            type="button"
                            className="bdm-btn bdm-btn-secondary bdm-btn-sm"
                            onClick={() => navigate(`/dashboard/business-development?tab=deals&dealId=${detailActivity.deal._id || detailActivity.deal}`)}
                          >
                            View Opportunity →
                          </button>
                        </div>
                      )}

                      {detailActivity.relatedMeeting && (
                        <div style={{ background: '#f8fafc', padding: '0.6rem 0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <span className="bdm-detail-label" style={{ marginBottom: 0 }}>Calendar Meeting</span>
                          <div style={{ fontWeight: 600 }}>{detailActivity.relatedMeeting.title} ({formatDateTime(detailActivity.relatedMeeting.startAt)})</div>
                        </div>
                      )}

                      {detailActivity.contactPerson && (detailActivity.contactPerson.name || detailActivity.contactPerson.phone || detailActivity.contactPerson.email) && (
                        <div style={{ background: '#f8fafc', padding: '0.6rem 0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <span className="bdm-detail-label">Contact Person</span>
                          <div style={{ fontSize: '0.825rem', color: '#0f172a' }}>
                            <strong>{detailActivity.contactPerson.name || 'Contact'}</strong>
                            {detailActivity.contactPerson.phone && <span> • 📞 {detailActivity.contactPerson.phone}</span>}
                            {detailActivity.contactPerson.email && <span> • ✉️ {detailActivity.contactPerson.email}</span>}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section 5: Assignment & Ownership */}
                  <div className="bdm-mgmt-section">
                    <div className="bdm-mgmt-section-title">5. Assignment &amp; Ownership</div>
                    <div className="bdm-detail-grid-2">
                      <div>
                        <span className="bdm-detail-label">Assigned Representative</span>
                        <div className="bdm-detail-value" style={{ fontWeight: 700 }}>
                          {detailActivity.user?.firstName ? `${detailActivity.user.firstName} ${detailActivity.user.lastName || ''}` : detailActivity.userName || 'BD Representative'}
                        </div>
                      </div>
                      <div>
                        <span className="bdm-detail-label">Original Creator</span>
                        <div className="bdm-detail-value">
                          {detailActivity.userName || 'BD Representative'}
                        </div>
                      </div>
                      <div style={{ gridColumn: 'span 2', marginTop: '0.25rem' }}>
                        <button
                          type="button"
                          className="bdm-btn bdm-btn-secondary bdm-btn-sm"
                          onClick={() => handleOpenAssignModal(detailActivity)}
                        >
                          Reassign Employee
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Section 6: Rescheduling History */}
                  {Array.isArray(detailActivity.reschedulingHistory) && detailActivity.reschedulingHistory.length > 0 && (
                    <div className="bdm-mgmt-section">
                      <div className="bdm-mgmt-section-title">6. Rescheduling Audit Trail ({detailActivity.reschedulingHistory.length})</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {detailActivity.reschedulingHistory.map((hist, idx) => (
                          <div key={idx} style={{ fontSize: '0.8rem', paddingBottom: '0.4rem', borderBottom: idx < detailActivity.reschedulingHistory.length - 1 ? '1px dashed #cbd5e1' : 'none' }}>
                            <div style={{ color: '#0f172a', fontWeight: 600 }}>
                              Rescheduled to {formatDateOnly(hist.toDate)} ({hist.toTime || '11:00 AM'})
                            </div>
                            <div style={{ color: '#64748b' }}>
                              Reason: {hist.reason || 'None specified'} • by {hist.rescheduledByName || 'User'} on {formatDateTime(hist.timestamp)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="bdm-drawer-foot">
              <div style={{ display: 'flex', gap: '0.5rem', marginRight: 'auto' }}>
                <button
                  type="button"
                  className="bdm-btn bdm-btn-danger bdm-btn-sm"
                  onClick={() => handleDeleteActivity(detailActivity._id)}
                  title="Archive or Delete this activity"
                >
                  Delete Activity
                </button>
              </div>
              <button
                type="button"
                className="bdm-btn bdm-btn-secondary"
                onClick={() => setDetailActivity(null)}
              >
                Close
              </button>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {detailActivity.status !== 'Completed' && detailActivity.status !== 'Cancelled' && (
                  <>
                    <button
                      type="button"
                      className="bdm-btn bdm-btn-success"
                      onClick={() => handleOpenCompleteModal(detailActivity)}
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      className="bdm-btn bdm-btn-secondary"
                      onClick={() => handleOpenRescheduleModal(detailActivity)}
                    >
                      Reschedule Follow-up
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="bdm-btn bdm-btn-primary"
                  onClick={() => handleOpenEditActivity(detailActivity)}
                >
                  Edit Activity
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Create Activity Modal (Section 4) ── */}
      {showLogModal && (
        <div className="bdm-modal-overlay" onClick={() => setShowLogModal(false)}>
          <div className="bdm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="bdm-modal-head">
              <h3>+ Create New Activity Record</h3>
              <button type="button" onClick={() => setShowLogModal(false)} className="bdm-btn bdm-btn-secondary bdm-btn-sm">Close</button>
            </div>
            <form onSubmit={handleCreateActivity}>
              <div className="bdm-modal-body">
                <div className="bdm-form-grid">
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Activity Type *</label>
                    <select
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                      className="bdm-select"
                      required
                    >
                      {ACTIVITY_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>

                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Priority</label>
                    <select
                      value={formData.priority}
                      onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                      className="bdm-select"
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>

                  <div className="bdm-field-group" style={{ gridColumn: 'span 2' }}>
                    <label className="bdm-field-label">Subject / Title *</label>
                    <input
                      type="text"
                      placeholder="e.g. Discovery meeting with VP Technology"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      className="bdm-input"
                      required
                    />
                  </div>

                  {/* Relationship Link */}
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Related Entity Type</label>
                    <select
                      value={formData.relatedEntityType}
                      onChange={(e) => setFormData({ ...formData, relatedEntityType: e.target.value, client: '', lead: '', deal: '' })}
                      className="bdm-select"
                    >
                      <option value="none">None / General</option>
                      <option value="client">Client</option>
                      <option value="lead">Lead</option>
                      <option value="deal">Opportunity / Deal</option>
                    </select>
                  </div>

                  {formData.relatedEntityType === 'client' && (
                    <div className="bdm-field-group">
                      <label className="bdm-field-label">Select Client *</label>
                      <select
                        value={formData.client}
                        onChange={(e) => setFormData({ ...formData, client: e.target.value })}
                        className="bdm-select"
                        required
                      >
                        <option value="">Select a Client...</option>
                        {clientsList.map((c) => (
                          <option key={c._id} value={c._id}>{c.company || c.name} ({c.clientCode || 'CL'})</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {formData.relatedEntityType === 'lead' && (
                    <div className="bdm-field-group">
                      <label className="bdm-field-label">Select Lead *</label>
                      <select
                        value={formData.lead}
                        onChange={(e) => setFormData({ ...formData, lead: e.target.value })}
                        className="bdm-select"
                        required
                      >
                        <option value="">Select a Lead...</option>
                        {leadsList.map((l) => (
                          <option key={l._id} value={l._id}>{l.name} ({l.leadCode})</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {formData.relatedEntityType === 'deal' && (
                    <div className="bdm-field-group">
                      <label className="bdm-field-label">Select Opportunity *</label>
                      <select
                        value={formData.deal}
                        onChange={(e) => setFormData({ ...formData, deal: e.target.value })}
                        className="bdm-select"
                        required
                      >
                        <option value="">Select an Opportunity...</option>
                        {dealsList.map((d) => (
                          <option key={d._id} value={d._id}>{d.title} ({d.dealId || 'DEAL'})</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Assigned Employee */}
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Assigned BD Representative</label>
                    <select
                      value={formData.assignedTo}
                      onChange={(e) => setFormData({ ...formData, assignedTo: e.target.value })}
                      className="bdm-select"
                    >
                      <option value="">Assign to Me / Default</option>
                      {employeesList.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName || ''} ({emp.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Initial Status & Outcome */}
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Activity Status</label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      className="bdm-select"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>

                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Outcome (If Handled)</label>
                    <select
                      value={formData.outcome}
                      onChange={(e) => setFormData({ ...formData, outcome: e.target.value })}
                      className="bdm-select"
                    >
                      <option value="">Select an Outcome...</option>
                      {OUTCOMES.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </div>

                  {/* Schedule Target Date & Time */}
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Target Date (Optional Follow-up)</label>
                    <input
                      type="date"
                      value={formData.scheduledDate}
                      onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })}
                      className="bdm-input"
                    />
                  </div>

                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Target Time</label>
                    <input
                      type="text"
                      placeholder="e.g. 11:30 AM"
                      value={formData.scheduledTime}
                      onChange={(e) => setFormData({ ...formData, scheduledTime: e.target.value })}
                      className="bdm-input"
                    />
                  </div>

                  {/* Next Action Plan */}
                  <div className="bdm-field-group" style={{ gridColumn: 'span 2' }}>
                    <label className="bdm-field-label">Next Action Plan</label>
                    <input
                      type="text"
                      placeholder="e.g. Send technical proposal and commercial contract"
                      value={formData.nextAction}
                      onChange={(e) => setFormData({ ...formData, nextAction: e.target.value })}
                      className="bdm-input"
                    />
                  </div>

                  {/* Notes */}
                  <div className="bdm-field-group" style={{ gridColumn: 'span 2' }}>
                    <label className="bdm-field-label">Detailed Notes / Minutes of Meeting</label>
                    <textarea
                      rows={3}
                      placeholder="Key discussion points, customer objections, next milestones..."
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      className="bdm-textarea"
                    />
                  </div>
                </div>
              </div>
              <div className="bdm-modal-foot">
                <button
                  type="button"
                  className="bdm-btn bdm-btn-secondary"
                  onClick={() => setShowLogModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bdm-btn bdm-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Save Activity Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Complete Activity / Follow-up Modal (Section 4) ── */}
      {showCompleteModal && activityToComplete && (
        <div className="bdm-modal-overlay" onClick={() => setShowCompleteModal(false)}>
          <div className="bdm-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bdm-modal-head">
              <h3>Mark Activity as Completed</h3>
              <button type="button" onClick={() => setShowCompleteModal(false)} className="bdm-btn bdm-btn-secondary bdm-btn-sm">Close</button>
            </div>
            <form onSubmit={handleSubmitComplete}>
              <div className="bdm-modal-body">
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#64748b' }}>
                  Marking completion for: <strong>{activityToComplete.title}</strong>
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Engagement Outcome *</label>
                    <select
                      value={completeForm.outcome}
                      onChange={(e) => setCompleteForm({ ...completeForm, outcome: e.target.value })}
                      className="bdm-select"
                      required
                    >
                      {OUTCOMES.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </div>

                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Completion Notes</label>
                    <textarea
                      rows={3}
                      placeholder="Summary of conversation, agreed terms, next steps..."
                      value={completeForm.notes}
                      onChange={(e) => setCompleteForm({ ...completeForm, notes: e.target.value })}
                      className="bdm-textarea"
                    />
                  </div>

                  <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={completeForm.scheduleNextFollowUp}
                        onChange={(e) => setCompleteForm({ ...completeForm, scheduleNextFollowUp: e.target.checked })}
                      />
                      Schedule Next Follow-up Action
                    </label>

                    {completeForm.scheduleNextFollowUp && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', marginTop: '0.75rem' }}>
                        <div className="bdm-field-group">
                          <label className="bdm-field-label">Next Date *</label>
                          <input
                            type="date"
                            value={completeForm.nextFollowUpDate}
                            onChange={(e) => setCompleteForm({ ...completeForm, nextFollowUpDate: e.target.value })}
                            className="bdm-input"
                            required={completeForm.scheduleNextFollowUp}
                          />
                        </div>
                        <div className="bdm-field-group">
                          <label className="bdm-field-label">Next Time</label>
                          <input
                            type="text"
                            value={completeForm.nextFollowUpTime}
                            onChange={(e) => setCompleteForm({ ...completeForm, nextFollowUpTime: e.target.value })}
                            className="bdm-input"
                          />
                        </div>
                        <div className="bdm-field-group" style={{ gridColumn: 'span 2' }}>
                          <label className="bdm-field-label">Next Follow-up Title</label>
                          <input
                            type="text"
                            value={completeForm.nextFollowUpTitle}
                            onChange={(e) => setCompleteForm({ ...completeForm, nextFollowUpTitle: e.target.value })}
                            className="bdm-input"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="bdm-modal-foot">
                <button
                  type="button"
                  className="bdm-btn bdm-btn-secondary"
                  onClick={() => setShowCompleteModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bdm-btn bdm-btn-success"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Confirm Completion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Reschedule Follow-up Modal (Section 4) ── */}
      {showRescheduleModal && activityToReschedule && (
        <div className="bdm-modal-overlay" onClick={() => setShowRescheduleModal(false)}>
          <div className="bdm-modal" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bdm-modal-head">
              <h3>Reschedule Follow-up</h3>
              <button type="button" onClick={() => setShowRescheduleModal(false)} className="bdm-btn bdm-btn-secondary bdm-btn-sm">Close</button>
            </div>
            <form onSubmit={handleSubmitReschedule}>
              <div className="bdm-modal-body">
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#64748b' }}>
                  Rescheduling: <strong>{activityToReschedule.title}</strong>
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">New Target Date *</label>
                    <input
                      type="date"
                      value={rescheduleData.newDate}
                      onChange={(e) => setRescheduleData({ ...rescheduleData, newDate: e.target.value })}
                      className="bdm-input"
                      required
                    />
                  </div>
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">New Target Time</label>
                    <input
                      type="text"
                      placeholder="e.g. 11:30 AM"
                      value={rescheduleData.newTime}
                      onChange={(e) => setRescheduleData({ ...rescheduleData, newTime: e.target.value })}
                      className="bdm-input"
                    />
                  </div>
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Reason for Rescheduling *</label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Client requested callback next Tuesday after internal review"
                      value={rescheduleData.reason}
                      onChange={(e) => setRescheduleData({ ...rescheduleData, reason: e.target.value })}
                      className="bdm-textarea"
                      required
                    />
                  </div>
                </div>
              </div>
              <div className="bdm-modal-foot">
                <button
                  type="button"
                  className="bdm-btn bdm-btn-secondary"
                  onClick={() => setShowRescheduleModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bdm-btn bdm-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Update Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Cancel Activity Modal (Section 4) ── */}
      {showCancelModal && activityToCancel && (
        <div className="bdm-modal-overlay" onClick={() => setShowCancelModal(false)}>
          <div className="bdm-modal" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bdm-modal-head">
              <h3>Cancel Activity / Follow-up</h3>
              <button type="button" onClick={() => setShowCancelModal(false)} className="bdm-btn bdm-btn-secondary bdm-btn-sm">Close</button>
            </div>
            <form onSubmit={handleSubmitCancel}>
              <div className="bdm-modal-body">
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#64748b' }}>
                  Are you sure you want to cancel: <strong>{activityToCancel.title}</strong>?
                  <br />
                  <span style={{ fontSize: '0.78rem', color: '#ef4444' }}>
                    Cancelled activities are immediately excluded from active pending and overdue queues.
                  </span>
                </p>
                <div className="bdm-field-group">
                  <label className="bdm-field-label">Cancellation Reason *</label>
                  <textarea
                    rows={3}
                    placeholder="e.g. Lead dropped requirements / client postponed outreach indefinitely"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="bdm-textarea"
                    required
                  />
                </div>
              </div>
              <div className="bdm-modal-foot">
                <button
                  type="button"
                  className="bdm-btn bdm-btn-secondary"
                  onClick={() => setShowCancelModal(false)}
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="bdm-btn bdm-btn-danger"
                  disabled={submitting}
                >
                  {submitting ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Edit Activity Modal (Phase 6.2) ── */}
      {showEditActivityModal && editingActivity && (
        <div className="bdm-modal-overlay" onClick={() => setShowEditActivityModal(false)}>
          <div className="bdm-modal" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bdm-modal-head">
              <h3>Edit Activity Record</h3>
              <button type="button" onClick={() => setShowEditActivityModal(false)} className="bdm-btn bdm-btn-secondary bdm-btn-sm">Close</button>
            </div>
            <form onSubmit={handleSubmitEditActivity}>
              <div className="bdm-modal-body">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Activity Title / Subject *</label>
                    <input
                      type="text"
                      value={editActivityForm.title}
                      onChange={(e) => setEditActivityForm({ ...editActivityForm, title: e.target.value })}
                      className="bdm-input"
                      required
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                    <div className="bdm-field-group">
                      <label className="bdm-field-label">Activity Type</label>
                      <select
                        value={editActivityForm.type}
                        onChange={(e) => setEditActivityForm({ ...editActivityForm, type: e.target.value })}
                        className="bdm-select"
                      >
                        {ACTIVITY_TYPES.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>

                    <div className="bdm-field-group">
                      <label className="bdm-field-label">Priority</label>
                      <select
                        value={editActivityForm.priority}
                        onChange={(e) => setEditActivityForm({ ...editActivityForm, priority: e.target.value })}
                        className="bdm-select"
                      >
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                    <div className="bdm-field-group">
                      <label className="bdm-field-label">Activity Status</label>
                      <select
                        value={editActivityForm.status}
                        onChange={(e) => setEditActivityForm({ ...editActivityForm, status: e.target.value })}
                        className="bdm-select"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>

                    <div className="bdm-field-group">
                      <label className="bdm-field-label">Assigned Representative</label>
                      <select
                        value={editActivityForm.assignedTo}
                        onChange={(e) => setEditActivityForm({ ...editActivityForm, assignedTo: e.target.value })}
                        className="bdm-select"
                      >
                        <option value="">Default Assignee</option>
                        {employeesList.map((emp) => (
                          <option key={emp._id} value={emp._id}>
                            {emp.firstName} {emp.lastName || ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                    <div className="bdm-field-group">
                      <label className="bdm-field-label">Target Due Date</label>
                      <input
                        type="date"
                        value={editActivityForm.followUpDate}
                        onChange={(e) => setEditActivityForm({ ...editActivityForm, followUpDate: e.target.value })}
                        className="bdm-input"
                      />
                    </div>

                    <div className="bdm-field-group">
                      <label className="bdm-field-label">Target Due Time</label>
                      <input
                        type="text"
                        placeholder="e.g. 11:30 AM"
                        value={editActivityForm.followUpTime}
                        onChange={(e) => setEditActivityForm({ ...editActivityForm, followUpTime: e.target.value })}
                        className="bdm-input"
                      />
                    </div>
                  </div>

                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Outcome</label>
                    <input
                      type="text"
                      placeholder="e.g. Connected & Discussed / Proposal Requested"
                      value={editActivityForm.outcome}
                      onChange={(e) => setEditActivityForm({ ...editActivityForm, outcome: e.target.value })}
                      className="bdm-input"
                    />
                  </div>

                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Next Action Plan</label>
                    <input
                      type="text"
                      placeholder="e.g. Send formal SOW and pricing quotation"
                      value={editActivityForm.nextAction}
                      onChange={(e) => setEditActivityForm({ ...editActivityForm, nextAction: e.target.value })}
                      className="bdm-input"
                    />
                  </div>

                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Detailed Notes</label>
                    <textarea
                      rows={3}
                      placeholder="Engagement notes, client feedback, discussion points..."
                      value={editActivityForm.notes}
                      onChange={(e) => setEditActivityForm({ ...editActivityForm, notes: e.target.value })}
                      className="bdm-textarea"
                    />
                  </div>
                </div>
              </div>
              <div className="bdm-modal-foot">
                <button
                  type="button"
                  className="bdm-btn bdm-btn-secondary"
                  onClick={() => setShowEditActivityModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bdm-btn bdm-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Reassign Owner Modal ── */}
      {showAssignModal && activityToAssign && (
        <div className="bdm-modal-overlay" onClick={() => setShowAssignModal(false)}>
          <div className="bdm-modal" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bdm-modal-head">
              <h3>Reassign Follow-up Owner</h3>
              <button type="button" onClick={() => setShowAssignModal(false)} className="bdm-btn bdm-btn-secondary bdm-btn-sm">Close</button>
            </div>
            <form onSubmit={handleSubmitAssign}>
              <div className="bdm-modal-body">
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#64748b' }}>
                  Reassigning: <strong>{activityToAssign.title}</strong>
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Select New Owner *</label>
                    <select
                      value={assignForm.assigneeId}
                      onChange={(e) => setAssignForm({ ...assignForm, assigneeId: e.target.value })}
                      className="bdm-select"
                      required
                    >
                      <option value="">Select Team Member...</option>
                      {employeesList.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName || ''} ({emp.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="bdm-field-group">
                    <label className="bdm-field-label">Handover Note</label>
                    <textarea
                      rows={2}
                      placeholder="Reason for reassignment, context..."
                      value={assignForm.notes}
                      onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })}
                      className="bdm-textarea"
                    />
                  </div>
                </div>
              </div>
              <div className="bdm-modal-foot">
                <button
                  type="button"
                  className="bdm-btn bdm-btn-secondary"
                  onClick={() => setShowAssignModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bdm-btn bdm-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Reassign Owner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
