import React, { useState, useEffect, useMemo, useCallback } from 'react';
import apiClient from '../../../../../services/apiClient';

// Helper Icons
const SearchIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const PlusIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const RefreshIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
  </svg>
);

const ExportIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const TableViewIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18M3 15h18M9 3v18" />
  </svg>
);

const CardsViewIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7" />
    <rect x="14" y="3" width="7" height="7" />
    <rect x="14" y="14" width="7" height="7" />
    <rect x="3" y="14" width="7" height="7" />
  </svg>
);

const CalendarIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
);

const ChartIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="20" x2="18" y2="10" />
    <line x1="12" y1="20" x2="12" y2="4" />
    <line x1="6" y1="20" x2="6" y2="14" />
  </svg>
);

const CheckCircleIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <polyline points="22 4 12 14.01 9 11.01" />
  </svg>
);

const ClockIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const AlertTriangleIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

const PhoneIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);

const MailIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
    <polyline points="22,6 12,13 2,6" />
  </svg>
);

const MessageSquareIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);

const UsersIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const FilterIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
  </svg>
);

const XIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const UserCheckIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="8.5" cy="7" r="4" />
    <polyline points="17 11 19 13 23 9" />
  </svg>
);

const formatDate = (val) =>
  val
    ? new Date(val).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

export default function FollowUpWorkspace({
  clients = [],
  employees = [],
  user = {},
  openManageWorkspace,
  showToast,
  refreshClientsData,
}) {
  // Authorization check
  const isManager = useMemo(() => {
    if (!user) return false;
    const r = (user.role || '').toLowerCase();
    const d = (user.designation || '').toLowerCase();
    return (
      r === 'admin' ||
      r === 'superadmin' ||
      r === 'bd_manager' ||
      (user.department === 'Business Development' && (d.includes('manager') || d.includes('head') || d.includes('lead')))
    );
  }, [user]);

  // Main UI Mode: 'workspace' | 'calendar' | 'analytics'
  const [activeTabMode, setActiveTabMode] = useState('workspace');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'cards'

  // Current Functional View (11 views)
  // 'all' | 'my' | 'today' | 'overdue' | 'upcoming' | 'completed' | 'rescheduled' | 'cancelled' | 'unassigned' | 'client' | 'employee'
  const [activeView, setActiveView] = useState('all');

  // Filters state
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('followUpDate');
  const [sortOrder, setSortOrder] = useState('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  // Selected rows for bulk operations
  const [selectedIds, setSelectedIds] = useState([]);

  // Data states
  const [followUps, setFollowUps] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [metrics, setMetrics] = useState({
    totalOpen: 0,
    dueToday: 0,
    overdue: 0,
    upcoming: 0,
    completed: 0,
    highPriorityOpen: 0,
    myAssigned: 0,
    unassigned: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Calendar & Analytics states
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  // Modals
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showLogAttemptModal, setShowLogAttemptModal] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false);
  const [showBulkRescheduleModal, setShowBulkRescheduleModal] = useState(false);
  const [showDetailDrawer, setShowDetailDrawer] = useState(false);
  const [activeFollowUp, setActiveFollowUp] = useState(null);
  const [startingId, setStartingId] = useState(null);

  // Schedule Modal Form
  const initialScheduleForm = {
    title: '',
    purpose: 'Proposal Discussion',
    type: 'Call',
    priority: 'Medium',
    client: '',
    lead: '',
    deal: '',
    project: '',
    contactPersonName: '',
    contactPersonPhone: '',
    contactPersonDesignation: '',
    contactPersonEmail: '',
    followUpDate: new Date().toISOString().split('T')[0],
    followUpTime: '11:00 AM',
    user: user?.userId || '',
    secondaryAssignee: '',
    notes: '',
    reminderBeforeMinutes: 30,
  };
  const [scheduleForm, setScheduleForm] = useState(initialScheduleForm);
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);

  // Action Forms
  const [attemptForm, setAttemptForm] = useState({ type: 'Call', outcome: 'Connected', notes: '' });
  const [completeForm, setCompleteForm] = useState({
    outcome: 'Connected',
    notes: '',
    scheduleNextFollowUp: false,
    nextFollowUpDate: '',
    nextFollowUpTime: '10:00 AM',
    nextFollowUpType: 'Call',
    nextFollowUpTitle: '',
    nextFollowUpPurpose: 'Proposal Discussion',
    nextPriority: 'Medium',
    nextAssigneeId: '',
  });
  const [rescheduleForm, setRescheduleForm] = useState({
    rescheduledToDate: '',
    rescheduledToTime: '10:00 AM',
    reason: '',
    assigneeId: '',
    notes: '',
  });
  const [cancelForm, setCancelForm] = useState({ reason: '' });
  const [reassignForm, setReassignForm] = useState({ assigneeId: '', notes: '' });
  const [reopenForm, setReopenForm] = useState({ reason: '' });
  const [bulkAssignForm, setBulkAssignForm] = useState({ assigneeId: '', reason: '' });
  const [bulkRescheduleForm, setBulkRescheduleForm] = useState({ date: '', time: '10:00 AM', reason: '' });
  const [actionSubmitting, setActionSubmitting] = useState(false);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load Follow-ups and Metrics
  const loadFollowUps = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        view: activeView,
        page: currentPage,
        limit: pageSize,
        search: debouncedSearch,
        client: selectedClient || undefined,
        employee: selectedEmployee || undefined,
        type: selectedType !== 'all' ? selectedType : undefined,
        priority: selectedPriority !== 'all' ? selectedPriority : undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy,
        sortOrder,
        paginated: 'true',
      };

      const res = await apiClient.get('/bd/follow-ups', { params });
      if (res.data?.success) {
        const payload = res.data.data;
        setFollowUps(payload.followUps || []);
        setTotalCount(payload.total || 0);
        setTotalPages(payload.totalPages || 1);
        if (payload.metrics) {
          setMetrics(payload.metrics);
        }
      } else {
        setError(res.data?.message || 'Failed to load follow-ups.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Error communicating with MongoDB Atlas.');
    } finally {
      setLoading(false);
    }
  }, [
    activeView,
    currentPage,
    debouncedSearch,
    selectedClient,
    selectedEmployee,
    selectedType,
    selectedPriority,
    selectedStatus,
    startDate,
    endDate,
    sortBy,
    sortOrder,
  ]);

  // Load Metrics explicitly if needed
  const loadMetricsOnly = useCallback(async () => {
    try {
      const res = await apiClient.get('/bd/follow-ups/dashboard-metrics');
      if (res.data?.success) {
        setMetrics(res.data.data);
      }
    } catch (e) {
      console.error('Failed to load metrics:', e);
    }
  }, []);

  // Load Calendar
  const loadCalendar = useCallback(async () => {
    setCalendarLoading(true);
    try {
      const params = {
        employee: selectedEmployee || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };
      const res = await apiClient.get('/bd/follow-ups/calendar', { params });
      if (res.data?.success) {
        setCalendarEvents(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load calendar events:', err);
    } finally {
      setCalendarLoading(false);
    }
  }, [selectedEmployee, startDate, endDate]);

  // Load Analytics
  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    try {
      const params = {
        employee: selectedEmployee || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };
      const res = await apiClient.get('/bd/follow-ups/analytics', { params });
      if (res.data?.success) {
        setAnalyticsData(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load follow-up analytics:', err);
    } finally {
      setAnalyticsLoading(false);
    }
  }, [selectedEmployee, startDate, endDate]);

  // Trigger main data load
  useEffect(() => {
    if (activeTabMode === 'workspace') {
      loadFollowUps();
    } else if (activeTabMode === 'calendar') {
      loadCalendar();
    } else if (activeTabMode === 'analytics') {
      loadAnalytics();
    }
  }, [activeTabMode, loadFollowUps, loadCalendar, loadAnalytics]);

  // Handle Client Selection inside Schedule Modal to Auto-populate Contact Person
  const handleScheduleClientChange = (clientId) => {
    setScheduleForm((prev) => {
      const foundClient = clients.find((c) => String(c._id) === String(clientId));
      return {
        ...prev,
        client: clientId,
        contactPersonName: foundClient?.contactPerson || '',
        contactPersonPhone: foundClient?.phone || '',
        contactPersonDesignation: foundClient?.designation || '',
        contactPersonEmail: foundClient?.email || '',
        title: foundClient ? `${prev.purpose}: ${foundClient.company || foundClient.name}` : prev.title,
      };
    });
  };

  // Schedule Follow-up Submit
  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!scheduleForm.followUpDate) {
      alert('Please select a due date.');
      return;
    }
    setScheduleSubmitting(true);
    try {
      const res = await apiClient.post('/bd/follow-ups', scheduleForm);
      if (res.data?.success) {
        showToast?.('Follow-up scheduled successfully in Atlas!');
        setShowScheduleModal(false);
        setScheduleForm(initialScheduleForm);
        loadFollowUps();
        loadMetricsOnly();
        refreshClientsData?.();
      } else {
        alert(res.data?.message || 'Failed to schedule follow-up.');
      }
    } catch (err) {
      alert(err.response?.data?.message || err.message || 'Error scheduling follow-up.');
    } finally {
      setScheduleSubmitting(false);
    }
  };

  // Action: Start Follow-up
  const handleStartFollowUp = async (id) => {
    if (startingId) return;
    setStartingId(id);
    try {
      const res = await apiClient.patch(`/bd/follow-ups/${id}/start`);
      if (res.data?.success) {
        showToast?.('Follow-up started (In Progress)');
        loadFollowUps();
        loadMetricsOnly();
      } else {
        alert(res.data?.message || 'Failed to start follow-up.');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to start follow-up.');
    } finally {
      setStartingId(null);
    }
  };

  // Action: Log Attempt Submit
  const handleAttemptSubmit = async (e) => {
    e.preventDefault();
    if (!activeFollowUp) return;
    setActionSubmitting(true);
    try {
      const res = await apiClient.post(`/bd/follow-ups/${activeFollowUp._id}/attempts`, attemptForm);
      if (res.data?.success) {
        showToast?.(`Interaction attempt (${attemptForm.outcome}) recorded.`);
        setShowLogAttemptModal(false);
        setActiveFollowUp(null);
        loadFollowUps();
        loadMetricsOnly();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to log attempt.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Action: Complete Follow-up Submit
  const handleCompleteSubmit = async (e) => {
    e.preventDefault();
    if (!activeFollowUp) return;
    setActionSubmitting(true);
    try {
      const res = await apiClient.patch(`/bd/follow-ups/${activeFollowUp._id}/complete`, completeForm);
      if (res.data?.success) {
        showToast?.('Follow-up marked completed!');
        setShowCompleteModal(false);
        setActiveFollowUp(null);
        loadFollowUps();
        loadMetricsOnly();
        refreshClientsData?.();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to complete follow-up.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Action: Reschedule Submit
  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!activeFollowUp) return;
    if (!rescheduleForm.rescheduledToDate) {
      alert('Please choose a new follow-up date.');
      return;
    }
    setActionSubmitting(true);
    try {
      const res = await apiClient.patch(`/bd/follow-ups/${activeFollowUp._id}/reschedule`, rescheduleForm);
      if (res.data?.success) {
        showToast?.('Follow-up successfully rescheduled!');
        setShowRescheduleModal(false);
        setActiveFollowUp(null);
        loadFollowUps();
        loadMetricsOnly();
        refreshClientsData?.();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reschedule follow-up.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Action: Cancel Submit
  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!activeFollowUp) return;
    if (!cancelForm.reason.trim()) {
      alert('Cancellation reason is required.');
      return;
    }
    setActionSubmitting(true);
    try {
      const res = await apiClient.patch(`/bd/follow-ups/${activeFollowUp._id}/cancel`, cancelForm);
      if (res.data?.success) {
        showToast?.('Follow-up cancelled.');
        setShowCancelModal(false);
        setActiveFollowUp(null);
        loadFollowUps();
        loadMetricsOnly();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel follow-up.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Action: Reassign Submit
  const handleReassignSubmit = async (e) => {
    e.preventDefault();
    if (!activeFollowUp) return;
    if (!reassignForm.assigneeId) {
      alert('Please choose an employee to assign.');
      return;
    }
    setActionSubmitting(true);
    try {
      const res = await apiClient.patch(`/bd/follow-ups/${activeFollowUp._id}/assign`, reassignForm);
      if (res.data?.success) {
        showToast?.('Follow-up reassigned successfully!');
        setShowReassignModal(false);
        setActiveFollowUp(null);
        loadFollowUps();
        loadMetricsOnly();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reassign follow-up.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Action: Reopen Submit
  const handleReopenSubmit = async (e) => {
    e.preventDefault();
    if (!activeFollowUp) return;
    setActionSubmitting(true);
    try {
      const res = await apiClient.patch(`/bd/follow-ups/${activeFollowUp._id}/reopen`, reopenForm);
      if (res.data?.success) {
        showToast?.('Follow-up reopened and scheduled.');
        setShowReopenModal(false);
        setActiveFollowUp(null);
        loadFollowUps();
        loadMetricsOnly();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reopen follow-up.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Bulk Assign Submit
  const handleBulkAssignSubmit = async (e) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    if (!bulkAssignForm.assigneeId) {
      alert('Please select an employee.');
      return;
    }
    setActionSubmitting(true);
    try {
      const res = await apiClient.post('/bd/follow-ups/bulk-assign', {
        ids: selectedIds,
        assigneeId: bulkAssignForm.assigneeId,
        reason: bulkAssignForm.reason,
      });
      if (res.data?.success) {
        showToast?.(`${selectedIds.length} follow-ups assigned successfully!`);
        setSelectedIds([]);
        setShowBulkAssignModal(false);
        loadFollowUps();
        loadMetricsOnly();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Bulk assignment failed.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Bulk Reschedule Submit
  const handleBulkRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    if (!bulkRescheduleForm.date) {
      alert('Please pick a date.');
      return;
    }
    setActionSubmitting(true);
    try {
      const res = await apiClient.post('/bd/follow-ups/bulk-reschedule', {
        ids: selectedIds,
        date: bulkRescheduleForm.date,
        time: bulkRescheduleForm.time,
        reason: bulkRescheduleForm.reason,
      });
      if (res.data?.success) {
        showToast?.(`${selectedIds.length} follow-ups rescheduled successfully!`);
        setSelectedIds([]);
        setShowBulkRescheduleModal(false);
        loadFollowUps();
        loadMetricsOnly();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Bulk rescheduling failed.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Export Filtered CSV
  const handleExportCSV = async () => {
    try {
      const params = {
        view: activeView,
        search: debouncedSearch,
        client: selectedClient || undefined,
        employee: selectedEmployee || undefined,
        type: selectedType !== 'all' ? selectedType : undefined,
        priority: selectedPriority !== 'all' ? selectedPriority : undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      };
      const res = await apiClient.get('/bd/follow-ups/export', { params });
      if (res.data?.success) {
        const records = res.data.data || [];
        if (records.length === 0) {
          alert('No records to export with the current filters.');
          return;
        }

        const headers = [
          'Follow-up ID',
          'Client',
          'Client Code',
          'Contact Person',
          'Phone',
          'Type',
          'Purpose',
          'Due Date',
          'Due Time',
          'Assigned BD',
          'Priority',
          'Status',
          'Derived Status',
          'Outcome',
          'Notes',
        ];

        const rows = records.map((r) => [
          `"${r.followUpCode || ''}"`,
          `"${r.client?.company || r.client?.name || ''}"`,
          `"${r.client?.clientCode || ''}"`,
          `"${r.contactPerson?.name || ''}"`,
          `"${r.contactPerson?.phone || ''}"`,
          `"${r.type || 'Call'}"`,
          `"${r.purpose || ''}"`,
          `"${r.followUpDate ? new Date(r.followUpDate).toISOString().split('T')[0] : ''}"`,
          `"${r.followUpTime || ''}"`,
          `"${r.user ? `${r.user.firstName} ${r.user.lastName || ''}`.trim() : 'Unassigned'}"`,
          `"${r.priority || 'Medium'}"`,
          `"${r.status || r.followUpStatus || 'Scheduled'}"`,
          `"${r.derivedStatus || ''}"`,
          `"${r.outcome || ''}"`,
          `"${(r.notes || '').replace(/"/g, '""')}"`,
        ]);

        const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `follow_ups_export_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast?.('Exported follow-ups to CSV successfully!');
      }
    } catch (err) {
      alert('Failed to export follow-ups: ' + (err.response?.data?.message || err.message));
    }
  };

  // Reset / Clear Filters
  const handleClearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedClient('');
    setSelectedEmployee('');
    setSelectedType('all');
    setSelectedPriority('all');
    setSelectedStatus('all');
    setStartDate('');
    setEndDate('');
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    search ||
      selectedClient ||
      selectedEmployee ||
      selectedType !== 'all' ||
      selectedPriority !== 'all' ||
      selectedStatus !== 'all' ||
      startDate ||
      endDate
  );

  // Table row selection helpers
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(followUps.map((f) => f._id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Type badge icon helper
  const renderTypeIcon = (type) => {
    switch (type) {
      case 'Call':
        return <PhoneIcon />;
      case 'WhatsApp':
        return <MessageSquareIcon />;
      case 'Email':
        return <MailIcon />;
      case 'Meeting':
      case 'In-person Visit':
        return <UsersIcon />;
      default:
        return <ClockIcon />;
    }
  };

  // Status badge styling helper
  const renderStatusBadge = (item) => {
    const derived = item.derivedStatus;
    const persisted = item.status || item.followUpStatus;

    if (derived === 'Overdue') {
      return (
        <span className="fu-status-badge fu-status-overdue" title="Overdue task past due date">
          <AlertTriangleIcon /> Overdue
        </span>
      );
    }
    if (derived === 'Due Today') {
      return (
        <span className="fu-status-badge fu-status-today" title="Due today">
          <ClockIcon /> Due Today
        </span>
      );
    }
    if (persisted === 'Completed') {
      return (
        <span className="fu-status-badge fu-status-completed" title="Completed">
          <CheckCircleIcon /> Completed
        </span>
      );
    }
    if (persisted === 'In Progress') {
      return (
        <span className="fu-status-badge fu-status-inprogress" title="In progress">
          In Progress
        </span>
      );
    }
    if (persisted === 'Attempted') {
      return (
        <span className="fu-status-badge fu-status-attempted" title="Attempted">
          Attempted
        </span>
      );
    }
    if (persisted === 'Rescheduled') {
      return (
        <span className="fu-status-badge fu-status-rescheduled" title="Rescheduled">
          Rescheduled
        </span>
      );
    }
    if (persisted === 'Cancelled') {
      return (
        <span className="fu-status-badge fu-status-cancelled" title="Cancelled">
          Cancelled
        </span>
      );
    }
    return (
      <span className="fu-status-badge fu-status-scheduled" title="Scheduled">
        Scheduled
      </span>
    );
  };

  return (
    <div className="followup-workspace-container">
      {/* ─────────────────────────────────────────────────────────────
          1. HEADER TITLE & TOP ACTION BAR
          ───────────────────────────────────────────────────────────── */}
      <div className="fu-top-header">
        <div className="fu-header-titles">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <h2 className="fu-main-title">Follow-up Management System</h2>
            <span className="fu-live-badge">Live Atlas</span>
          </div>
          <p className="fu-header-subtitle">
            Enterprise Client Follow-up Lifecycles • Communication History • Automated Status Calculation
          </p>
        </div>

        <div className="fu-header-actions">
          {/* Workspace / Calendar / Analytics Mode Switcher */}
          <div className="fu-mode-switcher">
            <button
              type="button"
              className={`fu-mode-btn ${activeTabMode === 'workspace' ? 'active' : ''}`}
              onClick={() => setActiveTabMode('workspace')}
            >
              <TableViewIcon /> Workspace
            </button>
            <button
              type="button"
              className={`fu-mode-btn ${activeTabMode === 'calendar' ? 'active' : ''}`}
              onClick={() => setActiveTabMode('calendar')}
            >
              <CalendarIcon /> Calendar
            </button>
            <button
              type="button"
              className={`fu-mode-btn ${activeTabMode === 'analytics' ? 'active' : ''}`}
              onClick={() => setActiveTabMode('analytics')}
            >
              <ChartIcon /> Analytics
            </button>
          </div>

          <button
            type="button"
            className="fu-btn-secondary"
            onClick={handleExportCSV}
            title="Export filtered records to CSV"
          >
            <ExportIcon /> Export CSV
          </button>

          <button
            type="button"
            className="fu-btn-secondary"
            onClick={() => {
              loadFollowUps();
              loadMetricsOnly();
            }}
            title="Refresh database records"
          >
            <RefreshIcon /> Refresh
          </button>

          <button
            type="button"
            className="fu-btn-primary"
            onClick={() => {
              setScheduleForm({
                ...initialScheduleForm,
                user: user?.userId || '',
              });
              setShowScheduleModal(true);
            }}
          >
            <PlusIcon /> Schedule Follow-up
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. DASHBOARD KPI CARDS (8 Live Calculated Metrics)
          ───────────────────────────────────────────────────────────── */}
      <div className="fu-kpi-grid">
        {/* Metric 1: Total Open */}
        <div
          className={`fu-kpi-card ${activeView === 'all' ? 'active' : ''}`}
          onClick={() => {
            setActiveTabMode('workspace');
            setActiveView('all');
            setCurrentPage(1);
          }}
          title="Click to view all open follow-ups"
        >
          <div className="fu-kpi-header">
            <span className="fu-kpi-label">Total Open</span>
            <span className="fu-kpi-indicator dot-blue" />
          </div>
          <div className="fu-kpi-value text-blue">{metrics.totalOpen}</div>
          <div className="fu-kpi-footer">Active commitments pending completion</div>
        </div>

        {/* Metric 2: Due Today */}
        <div
          className={`fu-kpi-card ${activeView === 'today' ? 'active' : ''}`}
          onClick={() => {
            setActiveTabMode('workspace');
            setActiveView('today');
            setCurrentPage(1);
          }}
          title="Click to view follow-ups due today"
        >
          <div className="fu-kpi-header">
            <span className="fu-kpi-label">Due Today</span>
            <span className="fu-kpi-indicator dot-amber" />
          </div>
          <div className="fu-kpi-value text-amber">{metrics.dueToday}</div>
          <div className="fu-kpi-footer">Required outreach today</div>
        </div>

        {/* Metric 3: Overdue */}
        <div
          className={`fu-kpi-card ${activeView === 'overdue' ? 'active' : ''}`}
          onClick={() => {
            setActiveTabMode('workspace');
            setActiveView('overdue');
            setCurrentPage(1);
          }}
          title="Click to view overdue follow-ups"
        >
          <div className="fu-kpi-header">
            <span className="fu-kpi-label">Overdue</span>
            <span className="fu-kpi-indicator dot-red" />
          </div>
          <div className="fu-kpi-value text-red">{metrics.overdue}</div>
          <div className="fu-kpi-footer">Due date past & still open</div>
        </div>

        {/* Metric 4: Upcoming */}
        <div
          className={`fu-kpi-card ${activeView === 'upcoming' ? 'active' : ''}`}
          onClick={() => {
            setActiveTabMode('workspace');
            setActiveView('upcoming');
            setCurrentPage(1);
          }}
          title="Click to view future scheduled follow-ups"
        >
          <div className="fu-kpi-header">
            <span className="fu-kpi-label">Upcoming</span>
            <span className="fu-kpi-indicator dot-purple" />
          </div>
          <div className="fu-kpi-value text-purple">{metrics.upcoming}</div>
          <div className="fu-kpi-footer">Scheduled after today</div>
        </div>

        {/* Metric 5: Completed */}
        <div
          className={`fu-kpi-card ${activeView === 'completed' ? 'active' : ''}`}
          onClick={() => {
            setActiveTabMode('workspace');
            setActiveView('completed');
            setCurrentPage(1);
          }}
          title="Click to view completed follow-ups"
        >
          <div className="fu-kpi-header">
            <span className="fu-kpi-label">Completed</span>
            <span className="fu-kpi-indicator dot-green" />
          </div>
          <div className="fu-kpi-value text-green">{metrics.completed}</div>
          <div className="fu-kpi-footer">Fulfilled interactions</div>
        </div>

        {/* Metric 6: High Priority Open */}
        <div
          className={`fu-kpi-card ${selectedPriority === 'High' ? 'active' : ''}`}
          onClick={() => {
            setActiveTabMode('workspace');
            setSelectedPriority(selectedPriority === 'High' ? 'all' : 'High');
            setCurrentPage(1);
          }}
          title="Click to filter high-priority tasks"
        >
          <div className="fu-kpi-header">
            <span className="fu-kpi-label">High Priority Open</span>
            <span className="fu-kpi-indicator dot-orange" />
          </div>
          <div className="fu-kpi-value text-orange">{metrics.highPriorityOpen}</div>
          <div className="fu-kpi-footer">Critical & urgent accounts</div>
        </div>

        {/* Metric 7: My Assigned */}
        <div
          className={`fu-kpi-card ${activeView === 'my' ? 'active' : ''}`}
          onClick={() => {
            setActiveTabMode('workspace');
            setActiveView('my');
            setCurrentPage(1);
          }}
          title="Click to view your personal follow-up queue"
        >
          <div className="fu-kpi-header">
            <span className="fu-kpi-label">My Assigned</span>
            <span className="fu-kpi-indicator dot-teal" />
          </div>
          <div className="fu-kpi-value text-teal">{metrics.myAssigned}</div>
          <div className="fu-kpi-footer">Allocated directly to you</div>
        </div>

        {/* Metric 8: Unassigned (Authorized Managers only) */}
        {isManager && (
          <div
            className={`fu-kpi-card ${activeView === 'unassigned' ? 'active' : ''}`}
            onClick={() => {
              setActiveTabMode('workspace');
              setActiveView('unassigned');
              setCurrentPage(1);
            }}
            title="Click to assign unassigned tasks"
          >
            <div className="fu-kpi-header">
              <span className="fu-kpi-label">Unassigned Desk</span>
              <span className="fu-kpi-indicator dot-yellow" />
            </div>
            <div className="fu-kpi-value text-yellow">{metrics.unassigned}</div>
            <div className="fu-kpi-footer">Needs employee allocation</div>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. WORKSPACE TAB CONTENT
          ───────────────────────────────────────────────────────────── */}
      {activeTabMode === 'workspace' && (
        <div className="fu-workspace-body">
          {/* View Filter Pill Bar (11 Views) */}
          <div className="fu-views-bar">
            {[
              { id: 'all', label: 'All Follow-ups' },
              { id: 'my', label: 'My Follow-ups' },
              { id: 'today', label: 'Due Today' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'completed', label: 'Completed' },
              { id: 'rescheduled', label: 'Rescheduled' },
              { id: 'cancelled', label: 'Cancelled' },
              ...(isManager ? [{ id: 'unassigned', label: 'Unassigned / Needs Assignment' }] : []),
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                className={`fu-view-pill ${activeView === v.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveView(v.id);
                  setCurrentPage(1);
                }}
              >
                {v.label}
              </button>
            ))}
          </div>

          {/* Search, Filter Toolbar & View Toggle */}
          <div className="fu-toolbar-card">
            <div className="fu-toolbar-row">
              {/* Search box */}
              <div className="fu-search-box">
                <SearchIcon />
                <input
                  type="text"
                  placeholder="Search by ID, client, contact, purpose, notes..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button type="button" className="fu-clear-search" onClick={() => setSearch('')}>
                    <XIcon />
                  </button>
                )}
              </div>

              {/* Client Filter */}
              <div className="fu-filter-select">
                <select
                  value={selectedClient}
                  onChange={(e) => {
                    setSelectedClient(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="">All Clients</option>
                  {clients.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.company || c.name} ({c.clientCode || 'CL'})
                    </option>
                  ))}
                </select>
              </div>

              {/* Employee Filter */}
              {isManager && (
                <div className="fu-filter-select">
                  <select
                    value={selectedEmployee}
                    onChange={(e) => {
                      setSelectedEmployee(e.target.value);
                      setCurrentPage(1);
                    }}
                  >
                    <option value="">All Assignees</option>
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.firstName} {emp.lastName || ''} ({emp.designation || 'BD'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Type Filter */}
              <div className="fu-filter-select">
                <select
                  value={selectedType}
                  onChange={(e) => {
                    setSelectedType(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="all">All Types</option>
                  <option value="Call">Call</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Email">Email</option>
                  <option value="Meeting">Meeting</option>
                  <option value="In-person Visit">In-person Visit</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* Priority Filter */}
              <div className="fu-filter-select">
                <select
                  value={selectedPriority}
                  onChange={(e) => {
                    setSelectedPriority(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="all">All Priorities</option>
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>

              {/* Status Filter */}
              <div className="fu-filter-select">
                <select
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="all">All Statuses</option>
                  <option value="Scheduled">Scheduled</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Attempted">Attempted</option>
                  <option value="Completed">Completed</option>
                  <option value="Rescheduled">Rescheduled</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>

              {/* View Mode Toggle */}
              <div className="fu-view-toggle">
                <button
                  type="button"
                  className={`fu-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setViewMode('table')}
                  title="Table View"
                >
                  <TableViewIcon />
                </button>
                <button
                  type="button"
                  className={`fu-toggle-btn ${viewMode === 'cards' ? 'active' : ''}`}
                  onClick={() => setViewMode('cards')}
                  title="Compact Cards View"
                >
                  <CardsViewIcon />
                </button>
              </div>

              {hasActiveFilters && (
                <button type="button" className="fu-btn-clear" onClick={handleClearFilters}>
                  <XIcon /> Clear Filters
                </button>
              )}
            </div>

            {/* Bulk Action Bar (when rows are selected) */}
            {selectedIds.length > 0 && isManager && (
              <div className="fu-bulk-bar">
                <div className="fu-bulk-info">
                  <strong>{selectedIds.length}</strong> follow-up{selectedIds.length > 1 ? 's' : ''} selected
                </div>
                <div className="fu-bulk-actions">
                  <button
                    type="button"
                    className="fu-btn-bulk"
                    onClick={() => {
                      setBulkAssignForm({ assigneeId: '', reason: '' });
                      setShowBulkAssignModal(true);
                    }}
                  >
                    <UserCheckIcon /> Bulk Assign
                  </button>
                  <button
                    type="button"
                    className="fu-btn-bulk"
                    onClick={() => {
                      setBulkRescheduleForm({
                        date: new Date().toISOString().split('T')[0],
                        time: '10:00 AM',
                        reason: '',
                      });
                      setShowBulkRescheduleModal(true);
                    }}
                  >
                    <ClockIcon /> Bulk Reschedule
                  </button>
                  <button type="button" className="fu-btn-clear-selection" onClick={() => setSelectedIds([])}>
                    Deselect All
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Error Banner */}
          {error && (
            <div className="fu-error-banner">
              <AlertTriangleIcon />
              <span>{error}</span>
              <button type="button" onClick={loadFollowUps}>
                Retry
              </button>
            </div>
          )}

          {/* Loading Skeletons */}
          {loading ? (
            <div className="fu-loading-container">
              <div className="fu-spinner" />
              <span>Querying MongoDB Atlas follow-up collection...</span>
            </div>
          ) : followUps.length === 0 ? (
            <div className="fu-empty-state">
              <div className="fu-empty-icon">
                <ClockIcon />
              </div>
              <h3>No follow-ups found for the selected view</h3>
              <p>Try clearing filters or schedule a new follow-up to keep outreach active.</p>
              <button
                type="button"
                className="fu-btn-primary"
                onClick={() => {
                  setScheduleForm({ ...initialScheduleForm, user: user?.userId || '' });
                  setShowScheduleModal(true);
                }}
              >
                <PlusIcon /> Schedule Follow-up Now
              </button>
            </div>
          ) : viewMode === 'table' ? (
            /* ─────────────────────────────────────────────────────────────
                12-COLUMN MAIN TABLE VIEW
                ───────────────────────────────────────────────────────────── */
            <div className="fu-table-container">
              <table className="fu-table">
                <thead>
                  <tr>
                    {isManager && (
                      <th style={{ width: '40px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={selectedIds.length === followUps.length && followUps.length > 0}
                          onChange={handleSelectAll}
                        />
                      </th>
                    )}
                    <th>Follow-up ID</th>
                    <th>Client / Company</th>
                    <th>Contact Person</th>
                    <th>Type</th>
                    <th>Purpose</th>
                    <th>Due Date & Time</th>
                    <th>Assigned BD</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Last Attempt / Outcome</th>
                    <th>Next Action</th>
                    <th className="fu-actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {followUps.map((item) => {
                    const isSelected = selectedIds.includes(item._id);
                    return (
                      <tr key={item._id} className={isSelected ? 'row-selected' : ''}>
                        {isManager && (
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectRow(item._id)}
                            />
                          </td>
                        )}
                        {/* 1. Follow-up ID */}
                        <td>
                          <span
                            className="fu-code-badge"
                            onClick={() => {
                              setActiveFollowUp(item);
                              setShowDetailDrawer(true);
                            }}
                            title="View audit details"
                          >
                            {item.followUpCode || `FU-${item._id.slice(-4).toUpperCase()}`}
                          </span>
                        </td>

                        {/* 2. Client / Company */}
                        <td>
                          <div className="fu-client-cell">
                            <strong
                              className={`fu-client-name ${openManageWorkspace && (item.client?._id || item.client) ? 'clickable' : ''}`}
                              onClick={() => {
                                if (openManageWorkspace && (item.client?._id || item.client)) {
                                  openManageWorkspace(item.client?._id || item.client);
                                }
                              }}
                              title={
                                openManageWorkspace && (item.client?._id || item.client)
                                  ? 'Click to open Client Workspace'
                                  : undefined
                              }
                            >
                              {item.client?.company || item.client?.name || item.lead?.company || 'Unlinked Account'}
                            </strong>
                            <div className="fu-client-sub">
                              {item.client?.clientCode && <span>{item.client.clientCode}</span>}
                              {item.lead?.leadCode && <span>Lead: {item.lead.leadCode}</span>}
                            </div>
                          </div>
                        </td>

                        {/* 3. Contact Person */}
                        <td>
                          <div className="fu-contact-cell">
                            <span className="fu-contact-name">
                              {item.contactPerson?.name || item.client?.contactPerson || '—'}
                            </span>
                            {(item.contactPerson?.phone || item.client?.phone) && (
                              <span className="fu-contact-phone">
                                <PhoneIcon /> {item.contactPerson?.phone || item.client?.phone}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 4. Type */}
                        <td>
                          <span className={`fu-type-pill type-${(item.type || 'Call').toLowerCase().replace(/\s+/g, '-')}`}>
                            {renderTypeIcon(item.type)} {item.type || 'Call'}
                          </span>
                        </td>

                        {/* 5. Purpose */}
                        <td>
                          <div className="fu-purpose-cell">
                            <span className="fu-purpose-title">{item.purpose || 'Proposal Discussion'}</span>
                            <span className="fu-purpose-desc" title={item.title}>
                              {item.title}
                            </span>
                          </div>
                        </td>

                        {/* 6. Due Date & Time */}
                        <td>
                          <div className="fu-datetime-cell">
                            <strong className="fu-date-text">{formatDate(item.followUpDate)}</strong>
                            <span className="fu-time-text">{item.followUpTime || '10:00 AM'}</span>
                          </div>
                        </td>

                        {/* 7. Assigned BD */}
                        <td>
                          <div className="fu-assignee-cell">
                            {item.user ? (
                              <>
                                <span className="fu-avatar">
                                  {item.user.firstName ? item.user.firstName[0].toUpperCase() : 'B'}
                                </span>
                                <span>{item.user.firstName} {item.user.lastName || ''}</span>
                              </>
                            ) : (
                              <span className="fu-unassigned-tag">Unassigned</span>
                            )}
                            {isManager && (
                              <button
                                type="button"
                                className="fu-assign-inline-btn"
                                onClick={() => {
                                  setActiveFollowUp(item);
                                  setReassignForm({ assigneeId: item.user?._id || '', notes: '' });
                                  setShowReassignModal(true);
                                }}
                                title="Reassign follow-up to team member"
                              >
                                Reassign
                              </button>
                            )}
                          </div>
                        </td>

                        {/* 8. Priority */}
                        <td>
                          <span className={`fu-priority-tag priority-${(item.priority || 'Medium').toLowerCase()}`}>
                            {item.priority || 'Medium'}
                          </span>
                        </td>

                        {/* 9. Status */}
                        <td>{renderStatusBadge(item)}</td>

                        {/* 10. Last Attempt / Outcome */}
                        <td>
                          <div className="fu-outcome-cell">
                            {item.outcome ? (
                              <span className="fu-outcome-tag">{item.outcome}</span>
                            ) : item.attempts && item.attempts.length > 0 ? (
                              <span className="fu-attempt-tag">
                                {item.attempts[item.attempts.length - 1].outcome} (Attempt #{item.attempts.length})
                              </span>
                            ) : (
                              <span className="fu-none-text">No attempts yet</span>
                            )}
                          </div>
                        </td>

                        {/* 11. Next Action */}
                        <td>
                          <div className="fu-next-cell">
                            {item.nextFollowUpId ? (
                              <span className="fu-next-tag">
                                Next: {item.nextFollowUpId.followUpCode || 'FU'}
                              </span>
                            ) : item.status === 'Completed' ? (
                              <span className="fu-resolved-tag">Lifecycle Closed</span>
                            ) : (
                              <span className="fu-pending-tag">Follow-up due</span>
                            )}
                          </div>
                        </td>

                        {/* 12. Actions: 5 Horizontal Action Buttons (Start, Attempt, Complete, Reschedule, Cancel) */}
                        <td className="fu-actions-col">
                          <div className="fu-actions-group">
                            {/* 1. Start */}
                            {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                              <button
                                type="button"
                                className="fu-act-btn fu-act-start"
                                onClick={() => handleStartFollowUp(item._id)}
                                disabled={startingId === item._id || item.status === 'In Progress'}
                                title={
                                  item.status === 'In Progress'
                                    ? 'Follow-up is already in progress'
                                    : 'Mark follow-up as In Progress'
                                }
                              >
                                {startingId === item._id ? 'Starting…' : 'Start'}
                              </button>
                            )}

                            {/* 2. Attempt */}
                            {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                              <button
                                type="button"
                                className="fu-act-btn fu-act-attempt"
                                onClick={() => {
                                  setActiveFollowUp(item);
                                  setAttemptForm({ type: item.type || 'Call', outcome: 'Connected', notes: '' });
                                  setShowLogAttemptModal(true);
                                }}
                                title="Log call, message or meeting attempt"
                              >
                                Attempt
                              </button>
                            )}

                            {/* 3. Complete */}
                            {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                              <button
                                type="button"
                                className="fu-act-btn fu-act-complete"
                                onClick={() => {
                                  setActiveFollowUp(item);
                                  setCompleteForm({
                                    outcome: 'Connected',
                                    notes: '',
                                    scheduleNextFollowUp: false,
                                    nextFollowUpDate: new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0],
                                    nextFollowUpTime: '10:00 AM',
                                    nextFollowUpType: item.type || 'Call',
                                    nextFollowUpTitle: `Follow-up: ${item.title || 'Discussion'}`,
                                    nextFollowUpPurpose: item.purpose || 'Proposal Discussion',
                                    nextPriority: item.priority || 'Medium',
                                    nextAssigneeId: item.user?._id || user?.userId || '',
                                  });
                                  setShowCompleteModal(true);
                                }}
                                title="Mark completed with outcome and optional next follow-up"
                              >
                                Complete
                              </button>
                            )}

                            {/* 4. Reschedule */}
                            {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                              <button
                                type="button"
                                className="fu-act-btn fu-act-reschedule"
                                onClick={() => {
                                  setActiveFollowUp(item);
                                  setRescheduleForm({
                                    rescheduledToDate: item.followUpDate
                                      ? new Date(item.followUpDate).toISOString().split('T')[0]
                                      : '',
                                    rescheduledToTime: item.followUpTime || '10:00 AM',
                                    reason: '',
                                    assigneeId: item.user?._id || '',
                                    notes: '',
                                  });
                                  setShowRescheduleModal(true);
                                }}
                                title="Reschedule date or time"
                              >
                                Reschedule
                              </button>
                            )}

                            {/* 5. Cancel */}
                            {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                              <button
                                type="button"
                                className="fu-act-btn fu-act-cancel"
                                onClick={() => {
                                  setActiveFollowUp(item);
                                  setCancelForm({ reason: '' });
                                  setShowCancelModal(true);
                                }}
                                title="Cancel this follow-up with reason"
                              >
                                Cancel
                              </button>
                            )}

                            {/* If Completed: Reopen */}
                            {item.status === 'Completed' && (
                              <button
                                type="button"
                                className="fu-act-btn fu-act-reopen"
                                onClick={() => {
                                  setActiveFollowUp(item);
                                  setReopenForm({ reason: '' });
                                  setShowReopenModal(true);
                                }}
                                title="Reopen completed follow-up"
                              >
                                Reopen
                              </button>
                            )}

                            {/* If Cancelled: Reopen */}
                            {item.status === 'Cancelled' && (
                              <button
                                type="button"
                                className="fu-act-btn fu-act-reopen"
                                onClick={() => {
                                  setActiveFollowUp(item);
                                  setReopenForm({ reason: '' });
                                  setShowReopenModal(true);
                                }}
                                title="Reopen cancelled follow-up"
                              >
                                Reopen
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* ─────────────────────────────────────────────────────────────
                COMPACT CARD VIEW
                ───────────────────────────────────────────────────────────── */
            <div className="fu-cards-grid">
              {followUps.map((item) => (
                <div key={item._id} className="fu-card">
                  <div className="fu-card-header">
                    <div>
                      <span className="fu-code-badge">{item.followUpCode || 'FU'}</span>
                      <h4 className="fu-card-title">{item.client?.company || item.client?.name || 'Client Account'}</h4>
                    </div>
                    {renderStatusBadge(item)}
                  </div>

                  <div className="fu-card-body">
                    <p className="fu-card-purpose">
                      <strong>{item.purpose || 'Follow-up'}:</strong> {item.title}
                    </p>
                    <div className="fu-card-meta">
                      <div>
                        <ClockIcon /> {formatDate(item.followUpDate)} at {item.followUpTime || '10:00 AM'}
                      </div>
                      <div>
                        <UsersIcon /> {item.user ? `${item.user.firstName} ${item.user.lastName || ''}` : 'Unassigned'}
                      </div>
                    </div>
                  </div>

                  <div className="fu-card-actions">
                    {item.status !== 'Completed' && item.status !== 'Cancelled' && (
                      <>
                        <button
                          type="button"
                          className="fu-act-btn fu-act-start"
                          onClick={() => handleStartFollowUp(item._id)}
                          disabled={startingId === item._id || item.status === 'In Progress'}
                          title={
                            item.status === 'In Progress'
                              ? 'Follow-up is already in progress'
                              : 'Mark follow-up as In Progress'
                          }
                        >
                          {startingId === item._id ? 'Starting…' : 'Start'}
                        </button>
                        <button
                          type="button"
                          className="fu-act-btn fu-act-attempt"
                          onClick={() => {
                            setActiveFollowUp(item);
                            setAttemptForm({ type: item.type || 'Call', outcome: 'Connected', notes: '' });
                            setShowLogAttemptModal(true);
                          }}
                        >
                          Attempt
                        </button>
                        <button
                          type="button"
                          className="fu-act-btn fu-act-complete"
                          onClick={() => {
                            setActiveFollowUp(item);
                            setCompleteForm({
                              outcome: 'Connected',
                              notes: '',
                              scheduleNextFollowUp: false,
                              nextFollowUpDate: new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0],
                              nextFollowUpTime: '10:00 AM',
                              nextFollowUpType: item.type || 'Call',
                              nextFollowUpTitle: `Follow-up: ${item.title || 'Discussion'}`,
                              nextFollowUpPurpose: item.purpose || 'Proposal Discussion',
                              nextPriority: item.priority || 'Medium',
                              nextAssigneeId: item.user?._id || user?.userId || '',
                            });
                            setShowCompleteModal(true);
                          }}
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          className="fu-act-btn fu-act-reschedule"
                          onClick={() => {
                            setActiveFollowUp(item);
                            setRescheduleForm({
                              rescheduledToDate: item.followUpDate
                                ? new Date(item.followUpDate).toISOString().split('T')[0]
                                : '',
                              rescheduledToTime: item.followUpTime || '10:00 AM',
                              reason: '',
                              assigneeId: item.user?._id || '',
                              notes: '',
                            });
                            setShowRescheduleModal(true);
                          }}
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          className="fu-act-btn fu-act-cancel"
                          onClick={() => {
                            setActiveFollowUp(item);
                            setCancelForm({ reason: '' });
                            setShowCancelModal(true);
                          }}
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    {item.status === 'Completed' && (
                      <button
                        type="button"
                        className="fu-act-btn fu-act-reopen"
                        onClick={() => {
                          setActiveFollowUp(item);
                          setReopenForm({ reason: '' });
                          setShowReopenModal(true);
                        }}
                      >
                        Reopen
                      </button>
                    )}
                    {item.status === 'Cancelled' && (
                      <button
                        type="button"
                        className="fu-act-btn fu-act-reopen"
                        onClick={() => {
                          setActiveFollowUp(item);
                          setReopenForm({ reason: '' });
                          setShowReopenModal(true);
                        }}
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="fu-pagination-bar">
              <span className="fu-pagination-info">
                Showing {followUps.length} of {totalCount} records (Page {currentPage} of {totalPages})
              </span>
              <div className="fu-pagination-buttons">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const pNum = i + 1;
                  return (
                    <button
                      key={pNum}
                      type="button"
                      className={currentPage === pNum ? 'active' : ''}
                      onClick={() => setCurrentPage(pNum)}
                    >
                      {pNum}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. CALENDAR VIEW SUB-TAB
          ───────────────────────────────────────────────────────────── */}
      {activeTabMode === 'calendar' && (
        <div className="fu-calendar-container">
          <div className="fu-calendar-header">
            <div>
              <h3>Follow-up Schedule Calendar</h3>
              <p>Visual workload distribution across BD commitments.</p>
            </div>
            <button type="button" className="fu-btn-secondary" onClick={loadCalendar}>
              <RefreshIcon /> Refresh Calendar
            </button>
          </div>

          {calendarLoading ? (
            <div className="fu-loading-container">
              <div className="fu-spinner" />
              <span>Loading calendar events...</span>
            </div>
          ) : calendarEvents.length === 0 ? (
            <div className="fu-empty-state">
              <h4>No follow-ups scheduled on the calendar.</h4>
              <p>Schedule new follow-ups to populate the workload grid.</p>
            </div>
          ) : (
            <div className="fu-calendar-events-list">
              {calendarEvents.map((ev) => (
                <div key={ev.id} className="fu-cal-event-card">
                  <div className="fu-cal-date-badge">{ev.start || 'Date'}</div>
                  <div className="fu-cal-details">
                    <strong className="fu-cal-title">{ev.title}</strong>
                    <div className="fu-cal-meta">
                      <span>Client: {ev.clientName}</span>
                      <span>Time: {ev.time}</span>
                      <span>Assigned: {ev.assignedTo}</span>
                      <span className={`status-${ev.status.toLowerCase()}`}>{ev.status}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          5. ANALYTICS & REPORTS VIEW SUB-TAB
          ───────────────────────────────────────────────────────────── */}
      {activeTabMode === 'analytics' && (
        <div className="fu-analytics-container">
          <div className="fu-analytics-header">
            <div>
              <h3>Follow-up Analytics & Performance Metrics</h3>
              <p>Real-time completion, outcome breakdown and employee workload from Atlas data.</p>
            </div>
            <button type="button" className="fu-btn-secondary" onClick={loadAnalytics}>
              <RefreshIcon /> Refresh Reports
            </button>
          </div>

          {analyticsLoading || !analyticsData ? (
            <div className="fu-loading-container">
              <div className="fu-spinner" />
              <span>Calculating metrics & aggregation pipelines...</span>
            </div>
          ) : (
            <div className="fu-analytics-body">
              {/* Metric Summary row */}
              <div className="fu-analytics-cards-row">
                <div className="fu-stat-card">
                  <span className="fu-stat-label">Total Scheduled</span>
                  <div className="fu-stat-num">{analyticsData.totalScheduled}</div>
                </div>
                <div className="fu-stat-card">
                  <span className="fu-stat-label">Total Completed</span>
                  <div className="fu-stat-num text-green">{analyticsData.totalCompleted}</div>
                </div>
                <div className="fu-stat-card">
                  <span className="fu-stat-label">Completion Rate</span>
                  <div className="fu-stat-num text-blue">{analyticsData.completionRate}%</div>
                </div>
                <div className="fu-stat-card">
                  <span className="fu-stat-label">Rescheduling Rate</span>
                  <div className="fu-stat-num text-purple">{analyticsData.reschedulingRate}%</div>
                </div>
                <div className="fu-stat-card">
                  <span className="fu-stat-label">Overdue Tasks</span>
                  <div className="fu-stat-num text-red">{analyticsData.overdueCount}</div>
                </div>
              </div>

              {/* Outcome Breakdown & Purpose Breakdown */}
              <div className="fu-analytics-grid-two">
                {/* Outcomes */}
                <div className="fu-analytics-panel">
                  <h4>Communication Outcomes Breakdown</h4>
                  <div className="fu-breakdown-list">
                    {Object.entries(analyticsData.outcomes || {}).map(([outcome, count]) => (
                      <div key={outcome} className="fu-breakdown-row">
                        <span>{outcome}</span>
                        <div className="fu-bar-wrap">
                          <div
                            className="fu-bar-fill"
                            style={{
                              width: `${Math.min(100, Math.round((count / (analyticsData.totalScheduled || 1)) * 100))}%`,
                            }}
                          />
                        </div>
                        <span className="fu-breakdown-count">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* By Type */}
                <div className="fu-analytics-panel">
                  <h4>Follow-up Channels / Types</h4>
                  <div className="fu-breakdown-list">
                    {Object.entries(analyticsData.byType || {}).map(([channel, count]) => (
                      <div key={channel} className="fu-breakdown-row">
                        <span>{channel}</span>
                        <div className="fu-bar-wrap">
                          <div
                            className="fu-bar-fill bg-teal"
                            style={{
                              width: `${Math.min(100, Math.round((count / (analyticsData.totalScheduled || 1)) * 100))}%`,
                            }}
                          />
                        </div>
                        <span className="fu-breakdown-count">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Employee Workload Table */}
              <div className="fu-analytics-panel" style={{ marginTop: '1.25rem' }}>
                <h4>Employee Workload & Performance Desk</h4>
                <table className="fu-table" style={{ marginTop: '0.75rem' }}>
                  <thead>
                    <tr>
                      <th>BD Employee</th>
                      <th>Scheduled</th>
                      <th>Completed</th>
                      <th>Overdue</th>
                      <th>Completion %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(analyticsData.byEmployee || {}).map(([empName, stats]) => {
                      const rate = stats.scheduled > 0 ? Math.round((stats.completed / stats.scheduled) * 100) : 0;
                      return (
                        <tr key={empName}>
                          <td>
                            <strong>{empName}</strong>
                          </td>
                          <td>{stats.scheduled}</td>
                          <td>
                            <span className="text-green" style={{ fontWeight: 600 }}>
                              {stats.completed}
                            </span>
                          </td>
                          <td>
                            <span className={stats.overdue > 0 ? 'text-red' : ''} style={{ fontWeight: 600 }}>
                              {stats.overdue}
                            </span>
                          </td>
                          <td>
                            <span className="fu-code-badge">{rate}%</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 1: SCHEDULE FOLLOW-UP FORM
          ───────────────────────────────────────────────────────────── */}
      {showScheduleModal && (
        <div className="fu-modal-backdrop" onClick={() => setShowScheduleModal(false)}>
          <div className="fu-modal-dialog fu-modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="fu-modal-header">
              <div>
                <h3 className="fu-modal-title">Schedule New Follow-up</h3>
                <p className="fu-modal-sub">Create relationship follow-up with real MongoDB Atlas persistence</p>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowScheduleModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit}>
              <div className="fu-modal-body">
                {/* Row 1: Client & Contact Person */}
                <div className="fu-form-grid-two">
                  <div className="fu-form-group">
                    <label>
                      Select Client Account <span className="text-red">*</span>
                    </label>
                    <select
                      value={scheduleForm.client}
                      onChange={(e) => handleScheduleClientChange(e.target.value)}
                      required
                    >
                      <option value="">-- Choose Existing Client --</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.company || c.name} ({c.clientCode || 'CL'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="fu-form-group">
                    <label>Contact Person Name</label>
                    <input
                      type="text"
                      placeholder="e.g. John Doe (Director)"
                      value={scheduleForm.contactPersonName}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, contactPersonName: e.target.value })}
                    />
                  </div>
                </div>

                {/* Row 2: Phone & Email */}
                <div className="fu-form-grid-two">
                  <div className="fu-form-group">
                    <label>Contact Phone</label>
                    <input
                      type="text"
                      placeholder="e.g. +91 98765 43210"
                      value={scheduleForm.contactPersonPhone}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, contactPersonPhone: e.target.value })}
                    />
                  </div>

                  <div className="fu-form-group">
                    <label>Contact Email</label>
                    <input
                      type="email"
                      placeholder="e.g. contact@client.com"
                      value={scheduleForm.contactPersonEmail}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, contactPersonEmail: e.target.value })}
                    />
                  </div>
                </div>

                {/* Row 3: Follow-up Type & Purpose */}
                <div className="fu-form-grid-two">
                  <div className="fu-form-group">
                    <label>Follow-up Type</label>
                    <select
                      value={scheduleForm.type}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, type: e.target.value })}
                    >
                      <option value="Call">Call</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Email">Email</option>
                      <option value="Meeting">Meeting</option>
                      <option value="In-person Visit">In-person Visit</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="fu-form-group">
                    <label>Purpose</label>
                    <select
                      value={scheduleForm.purpose}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, purpose: e.target.value })}
                    >
                      <option value="Proposal Discussion">Proposal Discussion</option>
                      <option value="Lead Conversion">Lead Conversion</option>
                      <option value="Requirement Gathering">Requirement Gathering</option>
                      <option value="Payment Reminder">Payment Reminder</option>
                      <option value="Project Review">Project Review</option>
                      <option value="Feedback">Feedback</option>
                      <option value="Renewal">Renewal</option>
                      <option value="Issue Resolution">Issue Resolution</option>
                      <option value="Custom">Custom</option>
                    </select>
                  </div>
                </div>

                {/* Row 4: Title / Summary */}
                <div className="fu-form-group">
                  <label>
                    Follow-up Title / Objective <span className="text-red">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Proposal Discussion with Client Director"
                    value={scheduleForm.title}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, title: e.target.value })}
                    required
                  />
                </div>

                {/* Row 5: Due Date, Due Time & Priority */}
                <div className="fu-form-grid-three">
                  <div className="fu-form-group">
                    <label>
                      Due Date <span className="text-red">*</span>
                    </label>
                    <input
                      type="date"
                      value={scheduleForm.followUpDate}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, followUpDate: e.target.value })}
                      required
                    />
                  </div>

                  <div className="fu-form-group">
                    <label>Due Time</label>
                    <input
                      type="text"
                      placeholder="e.g. 11:30 AM"
                      value={scheduleForm.followUpTime}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, followUpTime: e.target.value })}
                    />
                  </div>

                  <div className="fu-form-group">
                    <label>Priority</label>
                    <select
                      value={scheduleForm.priority}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, priority: e.target.value })}
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                {/* Row 6: Assigned Employee & Reminder */}
                <div className="fu-form-grid-two">
                  <div className="fu-form-group">
                    <label>Assigned BD Employee</label>
                    <select
                      value={scheduleForm.user}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, user: e.target.value })}
                    >
                      <option value="">-- Assign to Me ({user?.firstName || 'Current User'}) --</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName || ''} ({emp.designation || 'BD'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="fu-form-group">
                    <label>In-App Reminder</label>
                    <select
                      value={scheduleForm.reminderBeforeMinutes}
                      onChange={(e) =>
                        setScheduleForm({ ...scheduleForm, reminderBeforeMinutes: Number(e.target.value) })
                      }
                    >
                      <option value="15">15 Minutes Before</option>
                      <option value="30">30 Minutes Before</option>
                      <option value="60">1 Hour Before</option>
                      <option value="1440">1 Day Before</option>
                      <option value="0">At Due Time</option>
                    </select>
                  </div>
                </div>

                {/* Notes & Discussion points */}
                <div className="fu-form-group">
                  <label>Agenda & Discussion Points</label>
                  <textarea
                    rows={3}
                    placeholder="Specific questions, agenda items, or proposal numbers to discuss..."
                    value={scheduleForm.notes}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="fu-modal-footer">
                <button
                  type="button"
                  className="fu-btn-secondary"
                  onClick={() => setShowScheduleModal(false)}
                  disabled={scheduleSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="fu-btn-primary" disabled={scheduleSubmitting}>
                  {scheduleSubmitting ? 'Scheduling in Atlas...' : 'Schedule Follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 2: LOG ATTEMPT / INTERACTION
          ───────────────────────────────────────────────────────────── */}
      {showLogAttemptModal && activeFollowUp && (
        <div className="fu-modal-backdrop" onClick={() => setShowLogAttemptModal(false)}>
          <div className="fu-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="fu-modal-header">
              <div>
                <h3 className="fu-modal-title">Log Communication Attempt</h3>
                <p className="fu-modal-sub">
                  Recording outreach for {activeFollowUp.followUpCode || 'Follow-up'} — {activeFollowUp.client?.company || activeFollowUp.client?.name}
                </p>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowLogAttemptModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleAttemptSubmit}>
              <div className="fu-modal-body">
                <div className="fu-form-grid-two">
                  <div className="fu-form-group">
                    <label>Interaction Type</label>
                    <select
                      value={attemptForm.type}
                      onChange={(e) => setAttemptForm({ ...attemptForm, type: e.target.value })}
                    >
                      <option value="Call">Call</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Email">Email</option>
                      <option value="Meeting">Meeting</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="fu-form-group">
                    <label>Outcome</label>
                    <select
                      value={attemptForm.outcome}
                      onChange={(e) => setAttemptForm({ ...attemptForm, outcome: e.target.value })}
                    >
                      <option value="Connected">Connected</option>
                      <option value="No Answer">No Answer</option>
                      <option value="Busy">Busy</option>
                      <option value="Call Back Requested">Call Back Requested</option>
                      <option value="Email Sent">Email Sent</option>
                      <option value="Message Sent">Message Sent</option>
                      <option value="Meeting Completed">Meeting Completed</option>
                      <option value="Client Interested">Client Interested</option>
                      <option value="Not Interested">Not Interested</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="fu-form-group">
                  <label>Attempt Notes</label>
                  <textarea
                    rows={3}
                    placeholder="Details of the interaction attempt (e.g. Ringing no response, or requested to call back at 4 PM)..."
                    value={attemptForm.notes}
                    onChange={(e) => setAttemptForm({ ...attemptForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="fu-modal-footer">
                <button
                  type="button"
                  className="fu-btn-secondary"
                  onClick={() => setShowLogAttemptModal(false)}
                  disabled={actionSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="fu-btn-primary" disabled={actionSubmitting}>
                  {actionSubmitting ? 'Saving Attempt...' : 'Record Attempt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 3: COMPLETE FOLLOW-UP (With Next Follow-up Option)
          ───────────────────────────────────────────────────────────── */}
      {showCompleteModal && activeFollowUp && (
        <div className="fu-modal-backdrop" onClick={() => setShowCompleteModal(false)}>
          <div className="fu-modal-dialog fu-modal-large" onClick={(e) => e.stopPropagation()}>
            <div className="fu-modal-header">
              <div>
                <h3 className="fu-modal-title">Complete Follow-up Task</h3>
                <p className="fu-modal-sub">
                  Finalize {activeFollowUp.followUpCode || 'Task'} — {activeFollowUp.client?.company || activeFollowUp.client?.name}
                </p>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowCompleteModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleCompleteSubmit}>
              <div className="fu-modal-body">
                <div className="fu-form-group">
                  <label>Final Outcome</label>
                  <select
                    value={completeForm.outcome}
                    onChange={(e) => setCompleteForm({ ...completeForm, outcome: e.target.value })}
                  >
                    <option value="Connected">Connected & Discussed</option>
                    <option value="Client Interested">Client Highly Interested</option>
                    <option value="Meeting Completed">Meeting Completed</option>
                    <option value="Proposal Sent">Proposal Sent & Acknowledged</option>
                    <option value="Call Back Requested">Call Back Requested</option>
                    <option value="Not Interested">Not Interested / Closed</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="fu-form-group">
                  <label>Completion Notes & Findings</label>
                  <textarea
                    rows={3}
                    placeholder="Summary of discussion, agreement, next steps..."
                    value={completeForm.notes}
                    onChange={(e) => setCompleteForm({ ...completeForm, notes: e.target.value })}
                  />
                </div>

                {/* Auto Next Follow-up Checkbox */}
                <div className="fu-checkbox-card">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', cursor: 'pointer', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={completeForm.scheduleNextFollowUp}
                      onChange={(e) =>
                        setCompleteForm({ ...completeForm, scheduleNextFollowUp: e.target.checked })
                      }
                    />
                    <div>
                      <strong style={{ color: '#0f172a' }}>Schedule Next Follow-up for this Account</strong>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                        Seamlessly link the next engagement to the client record without losing momentum.
                      </p>
                    </div>
                  </label>
                </div>

                {/* Next Follow-up fields revealed if checked */}
                {completeForm.scheduleNextFollowUp && (
                  <div className="fu-next-box">
                    <div className="fu-form-grid-two">
                      <div className="fu-form-group">
                        <label>Next Due Date</label>
                        <input
                          type="date"
                          value={completeForm.nextFollowUpDate}
                          onChange={(e) => setCompleteForm({ ...completeForm, nextFollowUpDate: e.target.value })}
                          required={completeForm.scheduleNextFollowUp}
                        />
                      </div>
                      <div className="fu-form-group">
                        <label>Next Due Time</label>
                        <input
                          type="text"
                          value={completeForm.nextFollowUpTime}
                          onChange={(e) => setCompleteForm({ ...completeForm, nextFollowUpTime: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="fu-form-grid-two">
                      <div className="fu-form-group">
                        <label>Next Type</label>
                        <select
                          value={completeForm.nextFollowUpType}
                          onChange={(e) => setCompleteForm({ ...completeForm, nextFollowUpType: e.target.value })}
                        >
                          <option value="Call">Call</option>
                          <option value="Meeting">Meeting</option>
                          <option value="WhatsApp">WhatsApp</option>
                          <option value="Email">Email</option>
                          <option value="In-person Visit">In-person Visit</option>
                        </select>
                      </div>

                      <div className="fu-form-group">
                        <label>Next Purpose</label>
                        <select
                          value={completeForm.nextFollowUpPurpose}
                          onChange={(e) => setCompleteForm({ ...completeForm, nextFollowUpPurpose: e.target.value })}
                        >
                          <option value="Proposal Discussion">Proposal Discussion</option>
                          <option value="Project Review">Project Review</option>
                          <option value="Payment Reminder">Payment Reminder</option>
                          <option value="Feedback">Feedback</option>
                          <option value="Renewal">Renewal</option>
                        </select>
                      </div>
                    </div>

                    <div className="fu-form-group">
                      <label>Next Follow-up Title</label>
                      <input
                        type="text"
                        value={completeForm.nextFollowUpTitle}
                        onChange={(e) => setCompleteForm({ ...completeForm, nextFollowUpTitle: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="fu-modal-footer">
                <button
                  type="button"
                  className="fu-btn-secondary"
                  onClick={() => setShowCompleteModal(false)}
                  disabled={actionSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="fu-btn-primary" disabled={actionSubmitting}>
                  {actionSubmitting ? 'Completing...' : 'Mark Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 4: RESCHEDULE FOLLOW-UP
          ───────────────────────────────────────────────────────────── */}
      {showRescheduleModal && activeFollowUp && (
        <div className="fu-modal-backdrop" onClick={() => setShowRescheduleModal(false)}>
          <div className="fu-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="fu-modal-header">
              <div>
                <h3 className="fu-modal-title">Reschedule Follow-up</h3>
                <p className="fu-modal-sub">
                  Postpone or advance {activeFollowUp.followUpCode || 'Task'} with audit reason
                </p>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowRescheduleModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleRescheduleSubmit}>
              <div className="fu-modal-body">
                <div className="fu-form-grid-two">
                  <div className="fu-form-group">
                    <label>
                      New Follow-up Date <span className="text-red">*</span>
                    </label>
                    <input
                      type="date"
                      value={rescheduleForm.rescheduledToDate}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, rescheduledToDate: e.target.value })}
                      required
                    />
                  </div>

                  <div className="fu-form-group">
                    <label>New Due Time</label>
                    <input
                      type="text"
                      value={rescheduleForm.rescheduledToTime}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, rescheduledToTime: e.target.value })}
                    />
                  </div>
                </div>

                <div className="fu-form-group">
                  <label>
                    Reason for Rescheduling <span className="text-red">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Client requested callback next Tuesday after internal meeting"
                    value={rescheduleForm.reason}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, reason: e.target.value })}
                    required
                  />
                </div>

                {isManager && (
                  <div className="fu-form-group">
                    <label>Optionally Reassign Employee</label>
                    <select
                      value={rescheduleForm.assigneeId}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, assigneeId: e.target.value })}
                    >
                      <option value="">Keep Existing Assignee</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName || ''} ({emp.designation || 'BD'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="fu-modal-footer">
                <button
                  type="button"
                  className="fu-btn-secondary"
                  onClick={() => setShowRescheduleModal(false)}
                  disabled={actionSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="fu-btn-primary" disabled={actionSubmitting}>
                  {actionSubmitting ? 'Rescheduling...' : 'Confirm Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 5: CANCEL FOLLOW-UP
          ───────────────────────────────────────────────────────────── */}
      {showCancelModal && activeFollowUp && (
        <div className="fu-modal-backdrop" onClick={() => setShowCancelModal(false)}>
          <div className="fu-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="fu-modal-header">
              <div>
                <h3 className="fu-modal-title">Cancel Follow-up Task</h3>
                <p className="fu-modal-sub">Preserves operational history in Atlas (will not delete data)</p>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowCancelModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleCancelSubmit}>
              <div className="fu-modal-body">
                <div className="fu-form-group">
                  <label>
                    Reason for Cancellation <span className="text-red">*</span>
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Explain why this follow-up is no longer necessary..."
                    value={cancelForm.reason}
                    onChange={(e) => setCancelForm({ reason: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="fu-modal-footer">
                <button
                  type="button"
                  className="fu-btn-secondary"
                  onClick={() => setShowCancelModal(false)}
                  disabled={actionSubmitting}
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="fu-btn-primary"
                  style={{ background: '#dc2626' }}
                  disabled={actionSubmitting}
                >
                  {actionSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 6: REASSIGN EMPLOYEE
          ───────────────────────────────────────────────────────────── */}
      {showReassignModal && activeFollowUp && (
        <div className="fu-modal-backdrop" onClick={() => setShowReassignModal(false)}>
          <div className="fu-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="fu-modal-header">
              <div>
                <h3 className="fu-modal-title">Reassign Follow-up Task</h3>
                <p className="fu-modal-sub">Allocate task to a Business Development team member</p>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowReassignModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleReassignSubmit}>
              <div className="fu-modal-body">
                <div className="fu-form-group">
                  <label>
                    Select Assignee <span className="text-red">*</span>
                  </label>
                  <select
                    value={reassignForm.assigneeId}
                    onChange={(e) => setReassignForm({ ...reassignForm, assigneeId: e.target.value })}
                    required
                  >
                    <option value="">-- Choose BD Employee --</option>
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.firstName} {emp.lastName || ''} ({emp.designation || 'BD'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fu-form-group">
                  <label>Assignment Notes</label>
                  <input
                    type="text"
                    placeholder="Instructions or context for the new assignee..."
                    value={reassignForm.notes}
                    onChange={(e) => setReassignForm({ ...reassignForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="fu-modal-footer">
                <button
                  type="button"
                  className="fu-btn-secondary"
                  onClick={() => setShowReassignModal(false)}
                  disabled={actionSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="fu-btn-primary" disabled={actionSubmitting}>
                  {actionSubmitting ? 'Reassigning...' : 'Assign Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 7: REOPEN COMPLETED FOLLOW-UP
          ───────────────────────────────────────────────────────────── */}
      {showReopenModal && activeFollowUp && (
        <div className="fu-modal-backdrop" onClick={() => setShowReopenModal(false)}>
          <div className="fu-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="fu-modal-header">
              <div>
                <h3 className="fu-modal-title">Reopen Completed Follow-up</h3>
                <p className="fu-modal-sub">Restores task status to Scheduled for continued action</p>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowReopenModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleReopenSubmit}>
              <div className="fu-modal-body">
                <div className="fu-form-group">
                  <label>Reason for Reopening</label>
                  <input
                    type="text"
                    placeholder="e.g. Additional client queries received on proposal"
                    value={reopenForm.reason}
                    onChange={(e) => setReopenForm({ reason: e.target.value })}
                  />
                </div>
              </div>

              <div className="fu-modal-footer">
                <button
                  type="button"
                  className="fu-btn-secondary"
                  onClick={() => setShowReopenModal(false)}
                  disabled={actionSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="fu-btn-primary" disabled={actionSubmitting}>
                  {actionSubmitting ? 'Reopening...' : 'Reopen Follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 8: BULK ASSIGN
          ───────────────────────────────────────────────────────────── */}
      {showBulkAssignModal && (
        <div className="fu-modal-backdrop" onClick={() => setShowBulkAssignModal(false)}>
          <div className="fu-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="fu-modal-header">
              <div>
                <h3 className="fu-modal-title">Bulk Assign Follow-ups</h3>
                <p className="fu-modal-sub">Assigning {selectedIds.length} selected tasks</p>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowBulkAssignModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleBulkAssignSubmit}>
              <div className="fu-modal-body">
                <div className="fu-form-group">
                  <label>
                    Target BD Employee <span className="text-red">*</span>
                  </label>
                  <select
                    value={bulkAssignForm.assigneeId}
                    onChange={(e) => setBulkAssignForm({ ...bulkAssignForm, assigneeId: e.target.value })}
                    required
                  >
                    <option value="">-- Choose BD Employee --</option>
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.firstName} {emp.lastName || ''} ({emp.designation || 'BD'})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fu-form-group">
                  <label>Bulk Note</label>
                  <input
                    type="text"
                    placeholder="Context for bulk assignment..."
                    value={bulkAssignForm.reason}
                    onChange={(e) => setBulkAssignForm({ ...bulkAssignForm, reason: e.target.value })}
                  />
                </div>
              </div>

              <div className="fu-modal-footer">
                <button
                  type="button"
                  className="fu-btn-secondary"
                  onClick={() => setShowBulkAssignModal(false)}
                  disabled={actionSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="fu-btn-primary" disabled={actionSubmitting}>
                  {actionSubmitting ? 'Assigning...' : `Assign ${selectedIds.length} Tasks`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 9: BULK RESCHEDULE
          ───────────────────────────────────────────────────────────── */}
      {showBulkRescheduleModal && (
        <div className="fu-modal-backdrop" onClick={() => setShowBulkRescheduleModal(false)}>
          <div className="fu-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="fu-modal-header">
              <div>
                <h3 className="fu-modal-title">Bulk Reschedule Follow-ups</h3>
                <p className="fu-modal-sub">Postponing {selectedIds.length} selected tasks</p>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowBulkRescheduleModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleBulkRescheduleSubmit}>
              <div className="fu-modal-body">
                <div className="fu-form-grid-two">
                  <div className="fu-form-group">
                    <label>
                      New Date <span className="text-red">*</span>
                    </label>
                    <input
                      type="date"
                      value={bulkRescheduleForm.date}
                      onChange={(e) => setBulkRescheduleForm({ ...bulkRescheduleForm, date: e.target.value })}
                      required
                    />
                  </div>
                  <div className="fu-form-group">
                    <label>New Time</label>
                    <input
                      type="text"
                      value={bulkRescheduleForm.time}
                      onChange={(e) => setBulkRescheduleForm({ ...bulkRescheduleForm, time: e.target.value })}
                    />
                  </div>
                </div>
                <div className="fu-form-group">
                  <label>Reschedule Reason</label>
                  <input
                    type="text"
                    placeholder="Reason for bulk rescheduling..."
                    value={bulkRescheduleForm.reason}
                    onChange={(e) => setBulkRescheduleForm({ ...bulkRescheduleForm, reason: e.target.value })}
                  />
                </div>
              </div>

              <div className="fu-modal-footer">
                <button
                  type="button"
                  className="fu-btn-secondary"
                  onClick={() => setShowBulkRescheduleModal(false)}
                  disabled={actionSubmitting}
                >
                  Cancel
                </button>
                <button type="submit" className="fu-btn-primary" disabled={actionSubmitting}>
                  {actionSubmitting ? 'Rescheduling...' : `Reschedule ${selectedIds.length} Tasks`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          DRAWER: AUDIT DETAILS DRAWER
          ───────────────────────────────────────────────────────────── */}
      {showDetailDrawer && activeFollowUp && (
        <div className="fu-drawer-backdrop" onClick={() => setShowDetailDrawer(false)}>
          <div className="fu-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="fu-drawer-header">
              <div>
                <span className="fu-code-badge">{activeFollowUp.followUpCode}</span>
                <h3 style={{ margin: '0.35rem 0 0 0', fontSize: '1.2rem', color: '#0f172a' }}>
                  {activeFollowUp.title}
                </h3>
              </div>
              <button type="button" className="fu-modal-close" onClick={() => setShowDetailDrawer(false)}>
                <XIcon />
              </button>
            </div>

            <div className="fu-drawer-body">
              <div className="fu-drawer-section">
                <h4>Client Relationship</h4>
                <div className="fu-drawer-grid">
                  <div>
                    <label>Client</label>
                    <p>{activeFollowUp.client?.company || activeFollowUp.client?.name || '—'}</p>
                  </div>
                  <div>
                    <label>Contact Person</label>
                    <p>{activeFollowUp.contactPerson?.name || activeFollowUp.client?.contactPerson || '—'}</p>
                  </div>
                  <div>
                    <label>Phone</label>
                    <p>{activeFollowUp.contactPerson?.phone || activeFollowUp.client?.phone || '—'}</p>
                  </div>
                  <div>
                    <label>Email</label>
                    <p>{activeFollowUp.contactPerson?.email || activeFollowUp.client?.email || '—'}</p>
                  </div>
                </div>
              </div>

              <div className="fu-drawer-section">
                <h4>Task Specifics</h4>
                <div className="fu-drawer-grid">
                  <div>
                    <label>Type</label>
                    <p>{activeFollowUp.type || 'Call'}</p>
                  </div>
                  <div>
                    <label>Purpose</label>
                    <p>{activeFollowUp.purpose || 'Proposal Discussion'}</p>
                  </div>
                  <div>
                    <label>Due Date & Time</label>
                    <p>{formatDate(activeFollowUp.followUpDate)} at {activeFollowUp.followUpTime || '10:00 AM'}</p>
                  </div>
                  <div>
                    <label>Priority</label>
                    <p>{activeFollowUp.priority || 'Medium'}</p>
                  </div>
                  <div>
                    <label>Status</label>
                    <p>{activeFollowUp.status || activeFollowUp.followUpStatus}</p>
                  </div>
                  <div>
                    <label>Assigned To</label>
                    <p>{activeFollowUp.user ? `${activeFollowUp.user.firstName} ${activeFollowUp.user.lastName || ''}` : 'Unassigned'}</p>
                  </div>
                </div>
                {activeFollowUp.notes && (
                  <div style={{ marginTop: '0.75rem' }}>
                    <label>Notes & Discussion Log</label>
                    <pre className="fu-notes-pre">{activeFollowUp.notes}</pre>
                  </div>
                )}
              </div>

              {/* Interaction Attempts Log */}
              {activeFollowUp.attempts && activeFollowUp.attempts.length > 0 && (
                <div className="fu-drawer-section">
                  <h4>Communication Attempts ({activeFollowUp.attempts.length})</h4>
                  <div className="fu-history-timeline">
                    {activeFollowUp.attempts.map((att, idx) => (
                      <div key={idx} className="fu-history-item">
                        <span className="fu-history-dot" />
                        <div>
                          <strong>{att.outcome}</strong> ({att.type || 'Call'})
                          <span className="fu-history-time">
                            {formatDate(att.timestamp)} by {att.performedByName || 'BD'}
                          </span>
                          {att.notes && <p className="fu-history-notes">{att.notes}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Rescheduling History */}
              {activeFollowUp.reschedulingHistory && activeFollowUp.reschedulingHistory.length > 0 && (
                <div className="fu-drawer-section">
                  <h4>Rescheduling Audit History ({activeFollowUp.reschedulingHistory.length})</h4>
                  <div className="fu-history-timeline">
                    {activeFollowUp.reschedulingHistory.map((rh, idx) => (
                      <div key={idx} className="fu-history-item">
                        <span className="fu-history-dot bg-amber" />
                        <div>
                          <strong>Rescheduled to {formatDate(rh.toDate)} at {rh.toTime}</strong>
                          <span className="fu-history-time">
                            {formatDate(rh.timestamp)} by {rh.rescheduledByName || 'User'}
                          </span>
                          <p className="fu-history-notes">Reason: {rh.reason}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="fu-drawer-footer">
              {(activeFollowUp?.client?._id || (typeof activeFollowUp?.client === 'string' && activeFollowUp.client)) && openManageWorkspace && (
                <button
                  type="button"
                  className="fu-btn-primary"
                  onClick={() => {
                    const cid = activeFollowUp.client?._id || activeFollowUp.client;
                    setShowDetailDrawer(false);
                    openManageWorkspace(cid);
                  }}
                >
                  Open Manage Client
                </button>
              )}
              <button type="button" className="fu-btn-secondary" onClick={() => setShowDetailDrawer(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
