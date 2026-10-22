import React, { useState, useEffect, useMemo, useRef } from 'react';
import apiClient from '../../../../../services/apiClient';
import './ClientActivitiesWorkspace.css';

// ── SVG Icons ──
const EyeIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EditIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
  </svg>
);

const MoreVerticalIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="12" cy="5" r="1.5" />
    <circle cx="12" cy="19" r="1.5" />
  </svg>
);

const PlusIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const RefreshCwIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
  </svg>
);

const CheckCircleIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <polyline points="22 4 12 14.01 9 11.01" />
  </svg>
);

const CalendarIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
);

const CopyIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const ExternalLinkIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
);

const Trash2Icon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const ArchiveIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="21 8 21 21 3 21 3 8" />
    <rect x="1" y="3" width="22" height="5" />
    <line x1="10" y1="12" x2="14" y2="12" />
  </svg>
);

const XIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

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

const isDateOverdue = (dateVal, status, followUpStatus) => {
  if (!dateVal || status === 'Completed' || status === 'Cancelled' || followUpStatus === 'Completed' || followUpStatus === 'Cancelled') {
    return false;
  }
  const d = new Date(dateVal);
  const now = new Date();
  return d < new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const ACTIVITY_TYPES = [
  'Call',
  'Phone Call',
  'Meeting',
  'Follow-up',
  'WhatsApp',
  'Email',
  'Proposal',
  'Client Visit',
  'Note',
  'Status Change',
  'Other',
];

const STATUSES = ['Scheduled', 'In Progress', 'Attempted', 'Completed', 'Rescheduled', 'Cancelled'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const OUTCOMES = [
  'Connected & Discussed',
  'Meeting Scheduled',
  'Proposal Requested',
  'Requirements Gathered',
  'Interested',
  'Follow-up Required',
  'Payment Follow-up Done',
  'Contract Signed',
  'Deal Won',
  'Deal Lost',
  'Not Reached / Call Back',
  'Not Interested',
];

export default function ClientActivitiesWorkspace({
  clients = [],
  employees = [],
  user = {},
  onOpenManageWorkspace,
  showToast = () => {},
  onActivityMutated = () => {},
}) {
  // ── Core State ──
  const [activities, setActivities] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [summary, setSummary] = useState({
    total: 0,
    today: 0,
    upcoming: 0,
    overdue: 0,
    completed: 0,
  });
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [error, setError] = useState(null);

  // ── Filters State ──
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedClient, setSelectedClient] = useState('all');
  const [selectedUser, setSelectedUser] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedOutcome, setSelectedOutcome] = useState('all');
  const [selectedRange, setSelectedRange] = useState('all');

  // ── Pagination State ──
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // ── Action Dropdown Tracking ──
  const [openActionMenuId, setOpenActionMenuId] = useState(null);
  const actionMenuRef = useRef(null);

  // ── Modals / Drawers State ──
  const [drawerActivity, setDrawerActivity] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingActivity, setEditingActivity] = useState(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    title: '',
    type: 'Call',
    client: '',
    deal: '',
    assignedTo: '',
    followUpDate: '',
    followUpTime: '11:00 AM',
    priority: 'Medium',
    status: 'Scheduled',
    notes: '',
    outcome: '',
    nextAction: '',
    followUpRequired: false,
    nextFollowUpDate: '',
  });

  // Reschedule Modal
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [activityToReschedule, setActivityToReschedule] = useState(null);
  const [rescheduleData, setRescheduleData] = useState({ newDate: '', newTime: '11:00 AM', reason: '' });
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);

  // Complete Modal
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [activityToComplete, setActivityToComplete] = useState(null);
  const [completeData, setCompleteData] = useState({
    outcome: 'Connected & Discussed',
    notes: '',
    scheduleNext: false,
    nextDate: '',
    nextTime: '10:00 AM',
  });
  const [completeSubmitting, setCompleteSubmitting] = useState(false);

  // Confirm Action Modal (Archive / Delete)
  const [confirmModalConfig, setConfirmModalConfig] = useState(null); // { type: 'archive'|'delete', activity: {} }
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);

  // Debounce search
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Click outside to close action dropdown
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(e.target)) {
        setOpenActionMenuId(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpenActionMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Load auxiliary Deals for selection
  useEffect(() => {
    const fetchDeals = async () => {
      try {
        const res = await apiClient.get('/bd/deals', { params: { limit: 200 } });
        if (res.data?.success) {
          const list = Array.isArray(res.data.data) ? res.data.data : res.data.data?.deals || [];
          setDeals(list);
        }
      } catch (e) {
        // Ignore background failure
      }
    };
    fetchDeals();
  }, []);

  // Fetch Summary Metrics
  const fetchSummaryMetrics = async () => {
    setSummaryLoading(true);
    try {
      const params = {};
      if (selectedClient !== 'all') params.client = selectedClient;
      const res = await apiClient.get('/bd/activities/summary', { params });
      if (res.data?.success && res.data?.data) {
        setSummary(res.data.data);
      }
    } catch (e) {
      console.error('Failed to load activity summary metrics:', e);
    } finally {
      setSummaryLoading(false);
    }
  };

  // Fetch Activities from database
  const fetchActivities = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page: currentPage,
        limit: pageSize,
        paginated: 'true',
      };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (selectedType !== 'all') params.type = selectedType;
      if (selectedClient !== 'all') params.client = selectedClient;
      if (selectedUser !== 'all') params.assignedTo = selectedUser;
      if (selectedStatus !== 'all') params.status = selectedStatus;
      if (selectedOutcome !== 'all') params.outcome = selectedOutcome;
      if (selectedRange !== 'all') params.range = selectedRange;

      const res = await apiClient.get('/bd/activities', { params });
      if (res.data?.success) {
        const payload = res.data.data;
        if (Array.isArray(payload)) {
          setActivities(payload);
          setTotalCount(payload.length);
        } else if (payload && Array.isArray(payload.activities)) {
          setActivities(payload.activities);
          setTotalCount(payload.total || payload.activities.length);
        } else {
          setActivities([]);
          setTotalCount(0);
        }
      } else {
        setError(res.data?.message || 'Failed to retrieve activity records.');
      }
    } catch (err) {
      console.error('Activity fetching error:', err);
      setError(err.response?.data?.message || 'Failed to communicate with database server.');
    } finally {
      setLoading(false);
    }
  };

  // Trigger fetch whenever filters change
  useEffect(() => {
    fetchActivities();
  }, [
    debouncedSearch,
    selectedType,
    selectedClient,
    selectedUser,
    selectedStatus,
    selectedOutcome,
    selectedRange,
    currentPage,
    pageSize,
  ]);

  // Trigger metrics update whenever client or range filter changes
  useEffect(() => {
    fetchSummaryMetrics();
  }, [selectedClient]);

  // Refresh all
  const handleRefresh = () => {
    fetchActivities();
    fetchSummaryMetrics();
    onActivityMutated();
    showToast('Activity records refreshed from database.');
  };

  // Reset filters
  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedType('all');
    setSelectedClient('all');
    setSelectedUser('all');
    setSelectedStatus('all');
    setSelectedOutcome('all');
    setSelectedRange('all');
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    debouncedSearch ||
      selectedType !== 'all' ||
      selectedClient !== 'all' ||
      selectedUser !== 'all' ||
      selectedStatus !== 'all' ||
      selectedOutcome !== 'all' ||
      selectedRange !== 'all'
  );

  // ── Name & Identifier Resolvers ──
  const resolveClientName = (act) => {
    if (act.client?.company && act.client.company.trim()) return act.client.company.trim();
    if (act.client?.name && act.client.name.trim()) return act.client.name.trim();
    if (act.deal?.client?.company && act.deal.client.company.trim()) return act.deal.client.company.trim();
    if (act.deal?.client?.name && act.deal.client.name.trim()) return act.deal.client.name.trim();
    if (act.lead?.company && act.lead.company.trim()) return act.lead.company.trim();
    if (act.lead?.name && act.lead.name.trim()) return act.lead.name.trim();
    if (typeof act.client === 'string' && act.client.length === 24) {
      const match = clients.find((c) => c._id === act.client);
      if (match) return match.company || match.name;
    }
    return 'Client Account';
  };

  const resolveClientCode = (act) => {
    return act.client?.clientCode || act.deal?.client?.clientCode || act.lead?.leadCode || null;
  };

  const resolveClientId = (act) => {
    if (!act) return null;
    if (act.client?._id) return act.client._id;
    if (typeof act.client === 'string' && /^[0-9a-fA-F]{24}$/.test(act.client)) return act.client;
    if (act.deal?.client?._id) return act.deal.client._id;
    if (typeof act.deal?.client === 'string' && /^[0-9a-fA-F]{24}$/.test(act.deal.client)) return act.deal.client;
    if (act.lead?.convertedClient?._id) return act.lead.convertedClient._id;
    if (typeof act.lead?.convertedClient === 'string' && /^[0-9a-fA-F]{24}$/.test(act.lead.convertedClient)) return act.lead.convertedClient;
    return null;
  };

  const handleManageClientClick = (e, act) => {
    if (e && e.stopPropagation) {
      e.stopPropagation();
    }
    const cId = resolveClientId(act);
    if (!cId) {
      showToast('No linked client found for this activity record.');
      return;
    }
    if (onOpenManageWorkspace) {
      onOpenManageWorkspace(cId);
    }
  };

  const resolvePerformer = (act) => {
    if (act.user?.firstName) {
      return `${act.user.firstName} ${act.user.lastName || ''}`.trim();
    }
    if (act.completedByName && act.completedByName.trim()) {
      return act.completedByName.trim();
    }
    if (act.userName && act.userName.trim()) {
      return act.userName.trim();
    }
    return 'BD Team';
  };

  // ── Business Rules ──
  const canReschedule = (act) => {
    if (
      act.status === 'Completed' ||
      act.status === 'Cancelled' ||
      act.followUpStatus === 'Completed' ||
      act.followUpStatus === 'Cancelled'
    ) {
      return false;
    }
    return Boolean(act.followUpDate || act.isFollowUp || act.type === 'Follow-up' || act.type === 'Call' || act.type === 'Meeting');
  };

  const canComplete = (act) => {
    if (act.status === 'Completed' || act.followUpStatus === 'Completed') {
      return false;
    }
    if (act.type === 'Meeting' && act.status === 'Cancelled') {
      return false;
    }
    return true;
  };

  // ── Modal Actions ──
  const handleOpenAddModal = (initialClientId = '') => {
    setEditingActivity(null);
    setFormError('');
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    setFormData({
      title: '',
      type: 'Call',
      client: initialClientId || clients[0]?._id || '',
      deal: '',
      assignedTo: user?.userId || '',
      followUpDate: tomorrow,
      followUpTime: '11:00 AM',
      priority: 'Medium',
      status: 'Scheduled',
      notes: '',
      outcome: '',
      nextAction: '',
      followUpRequired: false,
      nextFollowUpDate: '',
    });
    setShowAddEditModal(true);
  };

  const handleOpenEditModal = (act) => {
    setEditingActivity(act);
    setFormError('');
    const fDate = act.followUpDate ? new Date(act.followUpDate).toISOString().split('T')[0] : '';
    const nfDate = act.nextFollowUpDate ? new Date(act.nextFollowUpDate).toISOString().split('T')[0] : '';
    setFormData({
      title: act.title || '',
      type: act.type || 'Call',
      client: act.client?._id || act.client || '',
      deal: act.deal?._id || act.deal || '',
      assignedTo: act.user?._id || act.user || '',
      followUpDate: fDate,
      followUpTime: act.followUpTime || '11:00 AM',
      priority: act.priority || 'Medium',
      status: act.status || 'Scheduled',
      notes: act.notes || '',
      outcome: act.outcome || '',
      nextAction: act.nextAction || '',
      followUpRequired: Boolean(act.nextFollowUpDate),
      nextFollowUpDate: nfDate,
    });
    setOpenActionMenuId(null);
    setShowAddEditModal(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.title.trim()) {
      setFormError('Activity title or subject is required.');
      return;
    }

    setFormSubmitting(true);
    try {
      const payload = {
        title: formData.title.trim(),
        type: formData.type,
        client: formData.client || null,
        deal: formData.deal || null,
        assignedTo: formData.assignedTo || null,
        followUpDate: formData.followUpDate || null,
        followUpTime: formData.followUpTime || '11:00 AM',
        priority: formData.priority,
        status: formData.status,
        notes: formData.notes.trim(),
        outcome: formData.outcome.trim(),
        nextAction: formData.nextAction.trim(),
        nextFollowUpDate: formData.followUpRequired && formData.nextFollowUpDate ? formData.nextFollowUpDate : null,
      };

      if (editingActivity) {
        await apiClient.put(`/bd/activities/${editingActivity._id}`, payload);
        showToast('Activity record updated successfully.');
      } else {
        await apiClient.post('/bd/activities', payload);
        showToast('New activity logged successfully.');
      }

      setShowAddEditModal(false);
      setEditingActivity(null);
      fetchActivities();
      fetchSummaryMetrics();
      onActivityMutated();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save activity record.');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Open Details Drawer
  const handleOpenDetails = async (act) => {
    setOpenActionMenuId(null);
    setDrawerActivity(act);
    setDrawerLoading(true);
    try {
      const res = await apiClient.get(`/bd/activities/${act._id}`);
      if (res.data?.success && res.data?.data) {
        setDrawerActivity(res.data.data);
      }
    } catch (e) {
      // Keep baseline act if detailed lookup fails
    } finally {
      setDrawerLoading(false);
    }
  };

  // Reschedule
  const handleOpenReschedule = (act) => {
    setOpenActionMenuId(null);
    setActivityToReschedule(act);
    const existingDate = act.followUpDate ? new Date(act.followUpDate).toISOString().split('T')[0] : '';
    setRescheduleData({
      newDate: existingDate || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      newTime: act.followUpTime || '11:00 AM',
      reason: 'Client requested reschedule',
    });
    setShowRescheduleModal(true);
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!activityToReschedule || !rescheduleData.newDate) return;
    setRescheduleSubmitting(true);
    try {
      await apiClient.patch(`/bd/activities/${activityToReschedule._id}/reschedule`, {
        rescheduledToDate: rescheduleData.newDate,
        rescheduledToTime: rescheduleData.newTime,
        reason: rescheduleData.reason.trim(),
      });

      showToast('Activity rescheduled successfully.');
      setShowRescheduleModal(false);
      setActivityToReschedule(null);
      if (drawerActivity?._id === activityToReschedule._id) {
        handleOpenDetails(activityToReschedule);
      }
      fetchActivities();
      fetchSummaryMetrics();
      onActivityMutated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reschedule activity.');
    } finally {
      setRescheduleSubmitting(false);
    }
  };

  // Complete
  const handleOpenComplete = (act) => {
    setOpenActionMenuId(null);
    setActivityToComplete(act);
    setCompleteData({
      outcome: 'Connected & Discussed',
      notes: '',
      scheduleNext: false,
      nextDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      nextTime: '10:00 AM',
    });
    setShowCompleteModal(true);
  };

  const handleCompleteSubmit = async (e) => {
    e.preventDefault();
    if (!activityToComplete) return;
    setCompleteSubmitting(true);
    try {
      await apiClient.patch(`/bd/activities/${activityToComplete._id}/complete`, {
        outcome: completeData.outcome,
        notes: completeData.notes.trim(),
        scheduleNextFollowUp: completeData.scheduleNext,
        nextFollowUpDate: completeData.scheduleNext ? completeData.nextDate : null,
        nextFollowUpTime: completeData.nextTime,
      });

      showToast('Activity marked as completed.');
      setShowCompleteModal(false);
      setActivityToComplete(null);
      if (drawerActivity?._id === activityToComplete._id) {
        handleOpenDetails(activityToComplete);
      }
      fetchActivities();
      fetchSummaryMetrics();
      onActivityMutated();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to complete activity.');
    } finally {
      setCompleteSubmitting(false);
    }
  };

  // Copy Details
  const handleCopyDetails = (act) => {
    setOpenActionMenuId(null);
    const clientName = resolveClientName(act);
    const clientCode = resolveClientCode(act);
    const performer = resolvePerformer(act);
    const dateStr = formatDateTime(act.followUpDate || act.createdAt);

    const textToCopy = `[CRM Activity] ${act.type || 'Interaction'} - ${act.title}
Client: ${clientName}${clientCode ? ` (${clientCode})` : ''}
Performer: ${performer}
Status: ${act.status || 'Scheduled'} | Outcome: ${act.outcome || 'N/A'}
Date: ${dateStr}
Notes: ${act.notes || 'None'}
${act.nextAction ? `Next Action: ${act.nextAction}` : ''}`.trim();

    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(textToCopy);
      showToast('Activity details copied to clipboard!');
    } else {
      showToast('Unable to access clipboard automatically.');
    }
  };

  // Confirm Archive / Delete
  const handleOpenConfirm = (type, act) => {
    setOpenActionMenuId(null);
    setConfirmModalConfig({ type, activity: act });
  };

  const handleExecuteConfirm = async () => {
    if (!confirmModalConfig?.activity) return;
    const { type, activity } = confirmModalConfig;
    setConfirmSubmitting(true);
    try {
      const isPermanent = type === 'delete';
      await apiClient.delete(`/bd/activities/${activity._id}`, {
        params: isPermanent ? { permanent: 'true' } : {},
      });

      showToast(isPermanent ? 'Activity permanently deleted.' : 'Activity archived successfully.');
      setConfirmModalConfig(null);
      if (drawerActivity?._id === activity._id) {
        setDrawerActivity(null);
      }
      fetchActivities();
      fetchSummaryMetrics();
      onActivityMutated();
    } catch (err) {
      alert(err.response?.data?.message || `Failed to ${type} activity.`);
    } finally {
      setConfirmSubmitting(false);
    }
  };

  // Deals filtered by client
  const availableDeals = useMemo(() => {
    if (!formData.client) return deals;
    return deals.filter((d) => (d.client?._id || d.client) === formData.client);
  }, [deals, formData.client]);

  // Pagination calculation
  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  return (
    <div className="caw-container">
      {/* ── 1. Real KPI Summary Metric Badges ── */}
      <div className="caw-summary-grid">
        <div
          className={`caw-summary-card caw-card-total ${selectedRange === 'all' ? 'active' : ''}`}
          onClick={() => {
            setSelectedRange('all');
            setCurrentPage(1);
          }}
          title="Filter all database activities"
        >
          <div className="caw-summary-info">
            <span className="caw-summary-label">Total Activities</span>
            <span className="caw-summary-value">{summaryLoading ? '...' : summary.total}</span>
            <span className="caw-summary-badge">Audit records</span>
          </div>
        </div>

        <div
          className={`caw-summary-card caw-card-today ${selectedRange === 'today' ? 'active' : ''}`}
          onClick={() => {
            setSelectedRange(selectedRange === 'today' ? 'all' : 'today');
            setCurrentPage(1);
          }}
          title="Filter activities scheduled or logged today"
        >
          <div className="caw-summary-info">
            <span className="caw-summary-label">Due Today</span>
            <span className="caw-summary-value">{summaryLoading ? '...' : summary.today}</span>
            <span className="caw-summary-badge">Today's schedule</span>
          </div>
        </div>

        <div
          className={`caw-summary-card caw-card-upcoming ${selectedRange === 'upcoming' ? 'active' : ''}`}
          onClick={() => {
            setSelectedRange(selectedRange === 'upcoming' ? 'all' : 'upcoming');
            setCurrentPage(1);
          }}
          title="Filter upcoming scheduled follow-ups"
        >
          <div className="caw-summary-info">
            <span className="caw-summary-label">Upcoming</span>
            <span className="caw-summary-value">{summaryLoading ? '...' : summary.upcoming}</span>
            <span className="caw-summary-badge">Future pipeline</span>
          </div>
        </div>

        <div
          className={`caw-summary-card caw-card-overdue ${selectedRange === 'overdue' ? 'active' : ''}`}
          onClick={() => {
            setSelectedRange(selectedRange === 'overdue' ? 'all' : 'overdue');
            setCurrentPage(1);
          }}
          title="Filter overdue client follow-ups"
        >
          <div className="caw-summary-info">
            <span className="caw-summary-label">Overdue</span>
            <span
              className="caw-summary-value"
              style={{ color: summary.overdue > 0 ? '#dc2626' : undefined }}
            >
              {summaryLoading ? '...' : summary.overdue}
            </span>
            <span className="caw-summary-badge">Requires action</span>
          </div>
        </div>

        <div
          className={`caw-summary-card caw-card-completed ${selectedRange === 'completed' ? 'active' : ''}`}
          onClick={() => {
            setSelectedRange(selectedRange === 'completed' ? 'all' : 'completed');
            setCurrentPage(1);
          }}
          title="Filter completed activities"
        >
          <div className="caw-summary-info">
            <span className="caw-summary-label">Completed</span>
            <span className="caw-summary-value" style={{ color: '#059669' }}>
              {summaryLoading ? '...' : summary.completed}
            </span>
            <span className="caw-summary-badge">Resolved history</span>
          </div>
        </div>
      </div>

      {/* ── 2. Tab Header with Prominent "+ Log Activity" ── */}
      <div className="caw-header">
        <div className="caw-header-title">
          <h3>Live Client Activities Audit</h3>
          <p>Full chronological database interaction records across all client accounts.</p>
        </div>

        <div className="caw-header-actions">
          <button
            type="button"
            className="caw-btn caw-btn-primary"
            onClick={() => handleOpenAddModal()}
          >
            <PlusIcon /> Log Activity
          </button>

          <button
            type="button"
            className="caw-btn caw-btn-secondary"
            onClick={handleRefresh}
            title="Refresh activities from database"
          >
            <RefreshCwIcon /> Refresh
          </button>
        </div>
      </div>

      {/* ── 3. Filters Toolbar ── */}
      <div className="caw-toolbar">
        <div className="caw-search-box">
          <input
            type="text"
            placeholder="Search by client, title, notes, outcome..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="caw-filters-group">
          {/* Activity Type Filter */}
          <select
            className="caw-select"
            value={selectedType}
            onChange={(e) => {
              setSelectedType(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">All Activity Types</option>
            {ACTIVITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          {/* Client Filter */}
          <select
            className="caw-select"
            value={selectedClient}
            onChange={(e) => {
              setSelectedClient(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">All Clients</option>
            {clients.map((c) => (
              <option key={c._id} value={c._id}>
                {c.company || c.name}
              </option>
            ))}
          </select>

          {/* User / Performer Filter */}
          <select
            className="caw-select"
            value={selectedUser}
            onChange={(e) => {
              setSelectedUser(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">All Performers</option>
            {employees.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.firstName} {emp.lastName || ''}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            className="caw-select"
            value={selectedStatus}
            onChange={(e) => {
              setSelectedStatus(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {/* Outcome Filter */}
          <select
            className="caw-select"
            value={selectedOutcome}
            onChange={(e) => {
              setSelectedOutcome(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">All Outcomes</option>
            {OUTCOMES.map((oc) => (
              <option key={oc} value={oc}>
                {oc}
              </option>
            ))}
          </select>

          {/* Range / Date Filter */}
          <select
            className="caw-select"
            value={selectedRange}
            onChange={(e) => {
              setSelectedRange(e.target.value);
              setCurrentPage(1);
            }}
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="this_week">This Week</option>
            <option value="this_month">This Month</option>
            <option value="upcoming">Upcoming</option>
            <option value="overdue">Overdue</option>
            <option value="completed">Completed</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              className="caw-btn-reset-filters"
              onClick={handleResetFilters}
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* ── 4. Live Client Activities Audit Table ── */}
      <div className="caw-table-container">
        {loading ? (
          <div className="caw-empty-state">
            <div className="caw-spinner" />
            <span>Loading client activities audit trail...</span>
          </div>
        ) : error ? (
          <div className="caw-empty-state">
            <strong style={{ color: '#dc2626' }}>{error}</strong>
            <p style={{ margin: '0.35rem 0 1rem 0' }}>Could not retrieve activity records.</p>
            <button type="button" className="caw-btn caw-btn-secondary" onClick={fetchActivities}>
              Retry Loading
            </button>
          </div>
        ) : activities.length === 0 ? (
          <div className="caw-empty-state">
            <strong>{hasActiveFilters ? 'No activities match your filters' : 'No client activities recorded yet'}</strong>
            <p style={{ margin: '0.35rem 0 1rem 0' }}>
              {hasActiveFilters
                ? 'Try resetting your filter parameters or search terms.'
                : 'Log client meetings, phone calls, emails, and follow-ups to maintain an authoritative audit trail.'}
            </p>
            {hasActiveFilters ? (
              <button type="button" className="caw-btn caw-btn-secondary" onClick={handleResetFilters}>
                Reset Filters
              </button>
            ) : (
              <button type="button" className="caw-btn caw-btn-primary" onClick={() => handleOpenAddModal()}>
                <PlusIcon /> Log First Activity
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="caw-table-scroll">
              <table className="caw-table">
                <thead>
                  <tr>
                    <th>Activity Type</th>
                    <th>Client</th>
                    <th>Summary / Content</th>
                    <th>User / Performer</th>
                    <th>Outcome</th>
                    <th>Date &amp; Time</th>
                    <th style={{ textAlign: 'right', paddingRight: '1.25rem' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((act) => {
                    const clientName = resolveClientName(act);
                    const clientCode = resolveClientCode(act);
                    const clientId = resolveClientId(act);
                    const performer = resolvePerformer(act);
                    const isOverdue = isDateOverdue(act.followUpDate, act.status, act.followUpStatus);

                    return (
                      <tr key={act._id}>
                        {/* 1. Activity Type */}
                        <td>
                          <span
                            className={`caw-type-badge caw-type-${(act.type || 'default').toLowerCase().replace(/\s+/g, '')}`}
                          >
                            {act.type || 'Interaction'}
                          </span>
                        </td>

                        {/* 2. Client */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <strong
                              style={{
                                color: '#0f172a',
                                cursor: clientId ? 'pointer' : 'default',
                              }}
                              onClick={() => clientId && onOpenManageWorkspace(clientId)}
                              title={clientId ? 'Click to open client workspace' : undefined}
                            >
                              {clientName}
                            </strong>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              {clientCode && (
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    color: '#2563eb',
                                    background: '#eff6ff',
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                  }}
                                >
                                  {clientCode}
                                </span>
                              )}
                              {act.deal?.title && (
                                <span style={{ fontSize: '0.7rem', color: '#64748b' }} title="Linked opportunity">
                                  • {act.deal.title}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 3. Summary / Content */}
                        <td>
                          <div style={{ maxWidth: '300px' }}>
                            <strong style={{ color: '#1e293b', fontSize: '0.825rem' }}>{act.title}</strong>
                            {act.notes && (
                              <span
                                style={{
                                  display: 'block',
                                  fontSize: '0.725rem',
                                  color: '#64748b',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  marginTop: '2px',
                                }}
                                title={act.notes}
                              >
                                {act.notes}
                              </span>
                            )}
                            {act.nextAction && (
                              <span
                                style={{
                                  display: 'inline-block',
                                  fontSize: '0.68rem',
                                  color: '#0369a1',
                                  background: '#e0f2fe',
                                  padding: '1px 5px',
                                  borderRadius: '3px',
                                  marginTop: '3px',
                                }}
                              >
                                Next: {act.nextAction}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 4. User / Performer */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: 600, color: '#1e293b' }}>{performer}</span>
                            {act.user?.department && (
                              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                                {act.user.department}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 5. Outcome */}
                        <td>
                          {act.outcome ? (
                            <span
                              style={{
                                display: 'inline-block',
                                fontSize: '0.725rem',
                                fontWeight: 600,
                                padding: '0.15rem 0.55rem',
                                borderRadius: '12px',
                                background: act.outcome.includes('Won')
                                  ? '#dcfce7'
                                  : act.outcome.includes('Lost')
                                  ? '#fee2e2'
                                  : act.outcome.includes('Connected') || act.outcome.includes('Scheduled')
                                  ? '#eff6ff'
                                  : '#f1f5f9',
                                color: act.outcome.includes('Won')
                                  ? '#15803d'
                                  : act.outcome.includes('Lost')
                                  ? '#b91c1c'
                                  : act.outcome.includes('Connected') || act.outcome.includes('Scheduled')
                                  ? '#1d4ed8'
                                  : '#475569',
                              }}
                            >
                              {act.outcome}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>—</span>
                          )}
                        </td>

                        {/* 6. Date & Time */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', whiteSpace: 'nowrap' }}>
                            <span className={isOverdue ? 'caw-date-overdue' : undefined}>
                              {isOverdue && <span className="caw-overdue-tag">Overdue</span>}
                              {formatDateTime(act.followUpDate || act.createdAt)}
                            </span>
                            {act.followUpDate && (
                              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                                Logged: {formatDateOnly(act.createdAt)}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 7. Action Column (Single Manage Client Button) */}
                        <td style={{ textAlign: 'right' }}>
                          <div className="caw-actions-cell" style={{ justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="caw-btn-manage"
                              onClick={(e) => handleManageClientClick(e, act)}
                              disabled={!clientId}
                              title={
                                clientId
                                  ? `Open full client workspace for ${clientName}`
                                  : 'No linked client found for this activity'
                              }
                              aria-label={
                                clientId
                                  ? `Manage client ${clientName}`
                                  : 'No linked client found for this activity'
                              }
                            >
                              <ExternalLinkIcon /> Manage Client
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="caw-pagination">
              <div>
                Showing{' '}
                <strong>
                  {Math.min(totalCount, (currentPage - 1) * pageSize + 1)} -{' '}
                  {Math.min(totalCount, currentPage * pageSize)}
                </strong>{' '}
                of <strong>{totalCount}</strong> activities
              </div>

              <div className="caw-pagination-controls">
                <select
                  className="caw-select"
                  style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                >
                  <option value={10}>10 per page</option>
                  <option value={25}>25 per page</option>
                  <option value={50}>50 per page</option>
                  <option value={100}>100 per page</option>
                </select>

                <button
                  type="button"
                  className="caw-page-btn"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(1)}
                >
                  « First
                </button>
                <button
                  type="button"
                  className="caw-page-btn"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => p - 1)}
                >
                  ‹ Prev
                </button>

                <span style={{ fontSize: '0.775rem', fontWeight: 600, padding: '0 0.4rem' }}>
                  Page {currentPage} of {totalPages}
                </span>

                <button
                  type="button"
                  className="caw-page-btn"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => p + 1)}
                >
                  Next ›
                </button>
                <button
                  type="button"
                  className="caw-page-btn"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(totalPages)}
                >
                  Last »
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── 5. Activity Detail Drawer ── */}
      {drawerActivity && (
        <div className="caw-drawer-backdrop" onClick={() => setDrawerActivity(null)}>
          <div className="caw-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="caw-drawer-header">
              <div>
                <span
                  className={`caw-type-badge caw-type-${(drawerActivity.type || 'default').toLowerCase().replace(/\s+/g, '')}`}
                >
                  {drawerActivity.type || 'Activity'}
                </span>
                <h3 style={{ margin: '0.4rem 0 0.15rem 0', fontSize: '1.15rem', color: '#0f172a' }}>
                  {drawerActivity.title}
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  ID: {drawerActivity._id}
                </span>
              </div>
              <button
                type="button"
                className="caw-modal-close-btn"
                onClick={() => setDrawerActivity(null)}
              >
                <XIcon />
              </button>
            </div>

            <div className="caw-drawer-body">
              {drawerLoading && (
                <div style={{ textAlign: 'center', padding: '1rem' }}>
                  <div className="caw-spinner" />
                </div>
              )}

              {/* Status & Priority Overview */}
              <div
                style={{
                  display: 'flex',
                  gap: '0.5rem',
                  alignItems: 'center',
                  background: '#f8fafc',
                  padding: '0.75rem 1rem',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Status</span>
                  <span
                    className={`caw-status-badge caw-status-${(drawerActivity.status || 'scheduled').toLowerCase().replace(/\s+/g, '-')}`}
                  >
                    {drawerActivity.status || 'Scheduled'}
                  </span>
                </div>
                <div style={{ marginLeft: '1.5rem' }}>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Priority</span>
                  <span
                    className={`caw-priority-badge caw-priority-${(drawerActivity.priority || 'medium').toLowerCase()}`}
                  >
                    {drawerActivity.priority || 'Medium'}
                  </span>
                </div>
                {drawerActivity.outcome && (
                  <div style={{ marginLeft: '1.5rem' }}>
                    <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Outcome</span>
                    <strong style={{ fontSize: '0.8rem', color: '#0f172a' }}>
                      {drawerActivity.outcome}
                    </strong>
                  </div>
                )}
              </div>

              {/* Client Information */}
              <div className="caw-detail-card">
                <h4>Client Account</h4>
                <div className="caw-detail-grid">
                  <div className="caw-detail-field">
                    <span className="caw-detail-label">Client Name</span>
                    <span className="caw-detail-value">{resolveClientName(drawerActivity)}</span>
                  </div>
                  <div className="caw-detail-field">
                    <span className="caw-detail-label">Client Code</span>
                    <span className="caw-detail-value">{resolveClientCode(drawerActivity) || '—'}</span>
                  </div>
                  {drawerActivity.client?.contactPerson && (
                    <div className="caw-detail-field">
                      <span className="caw-detail-label">Contact Person</span>
                      <span className="caw-detail-value">
                        {drawerActivity.client.contactPerson}{' '}
                        {drawerActivity.client.designation ? `(${drawerActivity.client.designation})` : ''}
                      </span>
                    </div>
                  )}
                  {drawerActivity.client?.phone && (
                    <div className="caw-detail-field">
                      <span className="caw-detail-label">Phone</span>
                      <span className="caw-detail-value">{drawerActivity.client.phone}</span>
                    </div>
                  )}
                  {drawerActivity.client?.email && (
                    <div className="caw-detail-field" style={{ gridColumn: '1 / -1' }}>
                      <span className="caw-detail-label">Email</span>
                      <span className="caw-detail-value">{drawerActivity.client.email}</span>
                    </div>
                  )}
                </div>

                {resolveClientId(drawerActivity) && (
                  <div style={{ marginTop: '0.85rem' }}>
                    <button
                      type="button"
                      className="caw-btn caw-btn-secondary"
                      style={{ fontSize: '0.75rem', padding: '0.3rem 0.75rem' }}
                      onClick={() => onOpenManageWorkspace(resolveClientId(drawerActivity))}
                    >
                      <ExternalLinkIcon /> Open Full Client Workspace
                    </button>
                  </div>
                )}
              </div>

              {/* Performer & Assignment */}
              <div className="caw-detail-card">
                <h4>Assigned Responsibility &amp; Audit</h4>
                <div className="caw-detail-grid">
                  <div className="caw-detail-field">
                    <span className="caw-detail-label">Assigned Performer</span>
                    <span className="caw-detail-value">{resolvePerformer(drawerActivity)}</span>
                  </div>
                  <div className="caw-detail-field">
                    <span className="caw-detail-label">Created By</span>
                    <span className="caw-detail-value">{drawerActivity.userName || 'System'}</span>
                  </div>
                  {drawerActivity.completedByName && (
                    <div className="caw-detail-field">
                      <span className="caw-detail-label">Completed By</span>
                      <span className="caw-detail-value">{drawerActivity.completedByName}</span>
                    </div>
                  )}
                  {drawerActivity.completedAt && (
                    <div className="caw-detail-field">
                      <span className="caw-detail-label">Completed At</span>
                      <span className="caw-detail-value">{formatDateTime(drawerActivity.completedAt)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Timing & Dates */}
              <div className="caw-detail-card">
                <h4>Schedule &amp; Timestamps</h4>
                <div className="caw-detail-grid">
                  <div className="caw-detail-field">
                    <span className="caw-detail-label">Scheduled Date</span>
                    <span className="caw-detail-value">{formatDateOnly(drawerActivity.followUpDate)}</span>
                  </div>
                  <div className="caw-detail-field">
                    <span className="caw-detail-label">Scheduled Time</span>
                    <span className="caw-detail-value">{drawerActivity.followUpTime || '10:00 AM'}</span>
                  </div>
                  <div className="caw-detail-field">
                    <span className="caw-detail-label">Record Created</span>
                    <span className="caw-detail-value">{formatDateTime(drawerActivity.createdAt)}</span>
                  </div>
                  <div className="caw-detail-field">
                    <span className="caw-detail-label">Last Updated</span>
                    <span className="caw-detail-value">{formatDateTime(drawerActivity.updatedAt)}</span>
                  </div>
                </div>
              </div>

              {/* Notes & Content */}
              <div className="caw-detail-card">
                <h4>Notes &amp; Interaction Content</h4>
                <p
                  style={{
                    fontSize: '0.825rem',
                    color: '#334155',
                    lineHeight: 1.5,
                    whiteSpace: 'pre-wrap',
                    margin: 0,
                  }}
                >
                  {drawerActivity.notes || 'No content or notes recorded for this activity.'}
                </p>
                {drawerActivity.nextAction && (
                  <div
                    style={{
                      marginTop: '0.75rem',
                      padding: '0.5rem 0.75rem',
                      background: '#f0f9ff',
                      borderRadius: '6px',
                      border: '1px solid #bae6fd',
                    }}
                  >
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0369a1' }}>
                      Next Action Required:
                    </span>
                    <span style={{ display: 'block', fontSize: '0.8rem', color: '#0c4a6e', marginTop: '2px' }}>
                      {drawerActivity.nextAction}
                    </span>
                  </div>
                )}
              </div>

              {/* Related Deals, Meetings or Tasks */}
              {(drawerActivity.deal || drawerActivity.relatedMeeting || drawerActivity.relatedTask) && (
                <div className="caw-detail-card">
                  <h4>Related Commercial Objects</h4>
                  {drawerActivity.deal && (
                    <div style={{ marginBottom: '0.6rem' }}>
                      <span className="caw-detail-label">Related Deal / Opportunity:</span>
                      <span className="caw-detail-value">
                        {drawerActivity.deal.title} ({drawerActivity.deal.stage || 'Pipeline'}) — ₹
                        {Number(drawerActivity.deal.finalValue || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  {drawerActivity.relatedMeeting && (
                    <div style={{ marginBottom: '0.6rem' }}>
                      <span className="caw-detail-label">Linked Calendar Event:</span>
                      <span className="caw-detail-value">
                        {drawerActivity.relatedMeeting.title} ({formatDateTime(drawerActivity.relatedMeeting.startAt)})
                      </span>
                    </div>
                  )}
                  {drawerActivity.relatedTask && (
                    <div>
                      <span className="caw-detail-label">Linked Operational Task:</span>
                      <span className="caw-detail-value">
                        {drawerActivity.relatedTask.title} — {drawerActivity.relatedTask.status}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Rescheduling Audit Trail */}
              {Array.isArray(drawerActivity.reschedulingHistory) &&
                drawerActivity.reschedulingHistory.length > 0 && (
                  <div className="caw-detail-card">
                    <h4>Rescheduling History ({drawerActivity.reschedulingHistory.length})</h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      {drawerActivity.reschedulingHistory.map((item, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: '0.5rem 0.75rem',
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <strong style={{ color: '#0f172a' }}>
                              Moved to {formatDateOnly(item.toDate)} at {item.toTime || '10:00 AM'}
                            </strong>
                            <span style={{ color: '#94a3b8' }}>{formatDateTime(item.timestamp)}</span>
                          </div>
                          <span style={{ display: 'block', color: '#64748b', marginTop: '3px' }}>
                            Reason: {item.reason || 'None specified'} • Rescheduled by:{' '}
                            {item.rescheduledByName || 'Staff'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>

            <div className="caw-drawer-footer">
              <button
                type="button"
                className="caw-btn caw-btn-secondary"
                onClick={() => handleCopyDetails(drawerActivity)}
              >
                <CopyIcon /> Copy Details
              </button>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {canReschedule(drawerActivity) && (
                  <button
                    type="button"
                    className="caw-btn caw-btn-secondary"
                    onClick={() => handleOpenReschedule(drawerActivity)}
                  >
                    <CalendarIcon /> Reschedule
                  </button>
                )}

                {canComplete(drawerActivity) && (
                  <button
                    type="button"
                    className="caw-btn caw-btn-primary"
                    style={{ background: '#16a34a', borderColor: '#16a34a' }}
                    onClick={() => handleOpenComplete(drawerActivity)}
                  >
                    <CheckCircleIcon /> Mark Done
                  </button>
                )}

                <button
                  type="button"
                  className="caw-btn caw-btn-primary"
                  onClick={() => handleOpenEditModal(drawerActivity)}
                >
                  <EditIcon /> Edit Activity
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 6. Log / Edit Activity Modal ── */}
      {showAddEditModal && (
        <div className="caw-modal-backdrop" onClick={() => setShowAddEditModal(false)}>
          <div className="caw-modal" onClick={(e) => e.stopPropagation()}>
            <div className="caw-modal-header">
              <h3>{editingActivity ? 'Edit Client Activity' : 'Log Client Activity'}</h3>
              <button
                type="button"
                className="caw-modal-close-btn"
                onClick={() => setShowAddEditModal(false)}
              >
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleFormSubmit}>
              <div className="caw-modal-body">
                {formError && (
                  <div
                    style={{
                      background: '#fee2e2',
                      color: '#991b1b',
                      padding: '0.65rem 0.9rem',
                      borderRadius: '8px',
                      marginBottom: '1rem',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                    }}
                  >
                    {formError}
                  </div>
                )}

                <div className="caw-form-grid">
                  {/* Client */}
                  <div className="caw-form-group">
                    <label className="caw-form-label">
                      Client Account <span className="req">*</span>
                    </label>
                    <select
                      className="caw-form-select"
                      value={formData.client}
                      onChange={(e) => setFormData({ ...formData, client: e.target.value, deal: '' })}
                      required
                    >
                      <option value="">-- Select Client Account --</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.company || c.name} {c.clientCode ? `(${c.clientCode})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Activity Type */}
                  <div className="caw-form-group">
                    <label className="caw-form-label">
                      Activity Type <span className="req">*</span>
                    </label>
                    <select
                      className="caw-form-select"
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    >
                      {ACTIVITY_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Title / Subject */}
                  <div className="caw-form-group full-width">
                    <label className="caw-form-label">
                      Subject / Title <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="caw-input"
                      placeholder="e.g. Call regarding annual maintenance contract renewal"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      required
                    />
                  </div>

                  {/* Related Opportunity / Deal */}
                  <div className="caw-form-group">
                    <label className="caw-form-label">Related Deal / Opportunity</label>
                    <select
                      className="caw-form-select"
                      value={formData.deal}
                      onChange={(e) => setFormData({ ...formData, deal: e.target.value })}
                    >
                      <option value="">-- None / General Account --</option>
                      {availableDeals.map((d) => (
                        <option key={d._id} value={d._id}>
                          {d.title} (₹{Number(d.finalValue || 0).toLocaleString('en-IN')})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Assigned Employee / Performer */}
                  <div className="caw-form-group">
                    <label className="caw-form-label">Assigned Performer</label>
                    <select
                      className="caw-form-select"
                      value={formData.assignedTo}
                      onChange={(e) => setFormData({ ...formData, assignedTo: e.target.value })}
                    >
                      <option value="">-- Myself ({user?.firstName || 'Current User'}) --</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName || ''} ({emp.department || 'BD'})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Follow-up Date */}
                  <div className="caw-form-group">
                    <label className="caw-form-label">Scheduled Date</label>
                    <input
                      type="date"
                      className="caw-input"
                      value={formData.followUpDate}
                      onChange={(e) => setFormData({ ...formData, followUpDate: e.target.value })}
                    />
                  </div>

                  {/* Follow-up Time */}
                  <div className="caw-form-group">
                    <label className="caw-form-label">Scheduled Time</label>
                    <input
                      type="text"
                      className="caw-input"
                      placeholder="11:00 AM"
                      value={formData.followUpTime}
                      onChange={(e) => setFormData({ ...formData, followUpTime: e.target.value })}
                    />
                  </div>

                  {/* Status */}
                  <div className="caw-form-group">
                    <label className="caw-form-label">Status</label>
                    <select
                      className="caw-form-select"
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    >
                      {STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Priority */}
                  <div className="caw-form-group">
                    <label className="caw-form-label">Priority</label>
                    <select
                      className="caw-form-select"
                      value={formData.priority}
                      onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Outcome */}
                  <div className="caw-form-group full-width">
                    <label className="caw-form-label">Outcome</label>
                    <input
                      type="text"
                      className="caw-input"
                      placeholder="e.g. Connected & Discussed, Proposal Requested..."
                      value={formData.outcome}
                      onChange={(e) => setFormData({ ...formData, outcome: e.target.value })}
                      list="activity-outcomes-list"
                    />
                    <datalist id="activity-outcomes-list">
                      {OUTCOMES.map((oc) => (
                        <option key={oc} value={oc} />
                      ))}
                    </datalist>
                  </div>

                  {/* Notes / Interaction Details */}
                  <div className="caw-form-group full-width">
                    <label className="caw-form-label">Interaction Notes &amp; Discussion Summary</label>
                    <textarea
                      className="caw-textarea"
                      placeholder="Enter detailed meeting notes, client responses, key discussion points, terms agreed..."
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    />
                  </div>

                  {/* Next Action */}
                  <div className="caw-form-group full-width">
                    <label className="caw-form-label">Next Action</label>
                    <input
                      type="text"
                      className="caw-input"
                      placeholder="e.g. Send revised contract draft by Thursday"
                      value={formData.nextAction}
                      onChange={(e) => setFormData({ ...formData, nextAction: e.target.value })}
                    />
                  </div>

                  {/* Next Follow-up Switch */}
                  <div className="caw-form-group full-width" style={{ marginTop: '0.4rem' }}>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: '#0f172a',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={formData.followUpRequired}
                        onChange={(e) =>
                          setFormData({ ...formData, followUpRequired: e.target.checked })
                        }
                      />
                      Schedule next consecutive follow-up date for this client account
                    </label>

                    {formData.followUpRequired && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <input
                          type="date"
                          className="caw-input"
                          value={formData.nextFollowUpDate}
                          onChange={(e) =>
                            setFormData({ ...formData, nextFollowUpDate: e.target.value })
                          }
                          required={formData.followUpRequired}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="caw-modal-footer">
                <button
                  type="button"
                  className="caw-btn caw-btn-secondary"
                  disabled={formSubmitting}
                  onClick={() => setShowAddEditModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="caw-btn caw-btn-primary"
                  disabled={formSubmitting}
                >
                  {formSubmitting ? 'Saving to Database...' : editingActivity ? 'Save Changes' : 'Log Activity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 7. Quick Reschedule Modal ── */}
      {showRescheduleModal && activityToReschedule && (
        <div className="caw-modal-backdrop" onClick={() => setShowRescheduleModal(false)}>
          <div className="caw-modal" style={{ width: '450px' }} onClick={(e) => e.stopPropagation()}>
            <div className="caw-modal-header">
              <h3>Reschedule Follow-up</h3>
              <button
                type="button"
                className="caw-modal-close-btn"
                onClick={() => setShowRescheduleModal(false)}
              >
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleRescheduleSubmit}>
              <div className="caw-modal-body">
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.825rem', color: '#475569' }}>
                  Rescheduling follow-up for <strong>{resolveClientName(activityToReschedule)}</strong>:{' '}
                  <em>{activityToReschedule.title}</em>
                </p>

                <div className="caw-form-group" style={{ marginBottom: '0.85rem' }}>
                  <label className="caw-form-label">
                    New Date <span className="req">*</span>
                  </label>
                  <input
                    type="date"
                    className="caw-input"
                    value={rescheduleData.newDate}
                    onChange={(e) => setRescheduleData({ ...rescheduleData, newDate: e.target.value })}
                    required
                  />
                </div>

                <div className="caw-form-group" style={{ marginBottom: '0.85rem' }}>
                  <label className="caw-form-label">New Time</label>
                  <input
                    type="text"
                    className="caw-input"
                    placeholder="11:00 AM"
                    value={rescheduleData.newTime}
                    onChange={(e) => setRescheduleData({ ...rescheduleData, newTime: e.target.value })}
                  />
                </div>

                <div className="caw-form-group">
                  <label className="caw-form-label">Reason for Rescheduling</label>
                  <textarea
                    className="caw-textarea"
                    style={{ minHeight: '65px' }}
                    placeholder="e.g. Client requested postponement due to internal meeting..."
                    value={rescheduleData.reason}
                    onChange={(e) => setRescheduleData({ ...rescheduleData, reason: e.target.value })}
                  />
                </div>
              </div>

              <div className="caw-modal-footer">
                <button
                  type="button"
                  className="caw-btn caw-btn-secondary"
                  disabled={rescheduleSubmitting}
                  onClick={() => setShowRescheduleModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="caw-btn caw-btn-primary"
                  disabled={rescheduleSubmitting || !rescheduleData.newDate}
                >
                  {rescheduleSubmitting ? 'Rescheduling...' : 'Confirm Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 8. Quick Complete Modal ── */}
      {showCompleteModal && activityToComplete && (
        <div className="caw-modal-backdrop" onClick={() => setShowCompleteModal(false)}>
          <div className="caw-modal" style={{ width: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="caw-modal-header">
              <h3>Mark Activity as Completed</h3>
              <button
                type="button"
                className="caw-modal-close-btn"
                onClick={() => setShowCompleteModal(false)}
              >
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleCompleteSubmit}>
              <div className="caw-modal-body">
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.825rem', color: '#475569' }}>
                  Completing activity for <strong>{resolveClientName(activityToComplete)}</strong>:{' '}
                  <em>{activityToComplete.title}</em>
                </p>

                <div className="caw-form-group" style={{ marginBottom: '0.85rem' }}>
                  <label className="caw-form-label">
                    Recorded Outcome <span className="req">*</span>
                  </label>
                  <select
                    className="caw-form-select"
                    value={completeData.outcome}
                    onChange={(e) => setCompleteData({ ...completeData, outcome: e.target.value })}
                  >
                    {OUTCOMES.map((oc) => (
                      <option key={oc} value={oc}>
                        {oc}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="caw-form-group" style={{ marginBottom: '0.85rem' }}>
                  <label className="caw-form-label">Completion Notes / Findings</label>
                  <textarea
                    className="caw-textarea"
                    style={{ minHeight: '70px' }}
                    placeholder="Summary of what was achieved, feedback received, agreements..."
                    value={completeData.notes}
                    onChange={(e) => setCompleteData({ ...completeData, notes: e.target.value })}
                  />
                </div>

                <div
                  style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    padding: '0.75rem',
                    borderRadius: '8px',
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      cursor: 'pointer',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      color: '#0f172a',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={completeData.scheduleNext}
                      onChange={(e) => setCompleteData({ ...completeData, scheduleNext: e.target.checked })}
                    />
                    Schedule next consecutive follow-up for this client
                  </label>

                  {completeData.scheduleNext && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.6rem' }}>
                      <div>
                        <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Date</span>
                        <input
                          type="date"
                          className="caw-input"
                          value={completeData.nextDate}
                          onChange={(e) => setCompleteData({ ...completeData, nextDate: e.target.value })}
                          required={completeData.scheduleNext}
                        />
                      </div>
                      <div>
                        <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Time</span>
                        <input
                          type="text"
                          className="caw-input"
                          placeholder="10:00 AM"
                          value={completeData.nextTime}
                          onChange={(e) => setCompleteData({ ...completeData, nextTime: e.target.value })}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="caw-modal-footer">
                <button
                  type="button"
                  className="caw-btn caw-btn-secondary"
                  disabled={completeSubmitting}
                  onClick={() => setShowCompleteModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="caw-btn caw-btn-primary"
                  style={{ background: '#16a34a', borderColor: '#16a34a' }}
                  disabled={completeSubmitting}
                >
                  {completeSubmitting ? 'Saving...' : 'Mark Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 9. Confirm Archive / Delete Dialog ── */}
      {confirmModalConfig && (
        <div className="caw-modal-backdrop" onClick={() => setConfirmModalConfig(null)}>
          <div className="caw-modal" style={{ width: '440px' }} onClick={(e) => e.stopPropagation()}>
            <div className="caw-modal-header">
              <h3>
                {confirmModalConfig.type === 'delete' ? 'Delete Activity Record' : 'Archive Activity Record'}
              </h3>
              <button
                type="button"
                className="caw-modal-close-btn"
                onClick={() => setConfirmModalConfig(null)}
              >
                <XIcon />
              </button>
            </div>

            <div className="caw-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#334155', lineHeight: 1.5 }}>
                {confirmModalConfig.type === 'delete' ? (
                  <>
                    Are you sure you want to permanently delete{' '}
                    <strong>{confirmModalConfig.activity.title}</strong>? This action will permanently
                    remove the record from MongoDB Atlas.
                  </>
                ) : (
                  <>
                    Are you sure you want to archive{' '}
                    <strong>{confirmModalConfig.activity.title}</strong>? The record will be archived
                    and hidden from active live audit tables while preserving historical logs.
                  </>
                )}
              </p>
            </div>

            <div className="caw-modal-footer">
              <button
                type="button"
                className="caw-btn caw-btn-secondary"
                disabled={confirmSubmitting}
                onClick={() => setConfirmModalConfig(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`caw-btn ${confirmModalConfig.type === 'delete' ? 'caw-btn-primary' : 'caw-btn-secondary'}`}
                style={
                  confirmModalConfig.type === 'delete'
                    ? { background: '#dc2626', borderColor: '#dc2626' }
                    : { borderColor: '#b91c1c', color: '#b91c1c' }
                }
                disabled={confirmSubmitting}
                onClick={handleExecuteConfirm}
              >
                {confirmSubmitting
                  ? 'Processing...'
                  : confirmModalConfig.type === 'delete'
                  ? 'Delete Permanently'
                  : 'Confirm Archive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
