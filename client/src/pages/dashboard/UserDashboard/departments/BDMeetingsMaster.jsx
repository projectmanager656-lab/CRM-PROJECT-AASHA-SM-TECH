import React, { useState, useEffect, useCallback, useMemo } from 'react';
import apiClient from '../../../../services/apiClient';
import { useAuth } from '../../../../hooks/useAuth';
import './BDMeetingsMaster.css';

const formatDateTime = (val) => {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (e) {
    return '—';
  }
};

const formatDateOnly = (val) => {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch (e) {
    return '—';
  }
};

const formatTimeOnly = (val) => {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (e) {
    return '—';
  }
};

const getStatusBadgeClass = (status) => {
  switch (status?.toLowerCase()) {
    case 'completed': return 'bmm-badge-completed';
    case 'rescheduled': return 'bmm-badge-rescheduled';
    case 'cancelled': return 'bmm-badge-cancelled';
    case 'no-show':
    case 'missed': return 'bmm-badge-noshow';
    default: return 'bmm-badge-scheduled';
  }
};

const getPriorityBadgeClass = (priority) => {
  switch (priority?.toLowerCase()) {
    case 'urgent': return 'bmm-priority-urgent';
    case 'high': return 'bmm-priority-high';
    case 'low': return 'bmm-priority-low';
    default: return 'bmm-priority-normal';
  }
};

export default function BDMeetingsMaster() {
  const { user } = useAuth();

  // Primary Data State
  const [meetings, setMeetings] = useState([]);
  const [metrics, setMetrics] = useState({
    total: 0,
    upcoming: 0,
    today: 0,
    completed: 0,
    cancelled: 0,
    overdue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // View Mode: List vs Calendar
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'calendar'
  const [calViewMode, setCalViewMode] = useState('month'); // 'month' | 'week' | 'day'
  const [calCurrentDate, setCalCurrentDate] = useState(new Date());

  // Search & Filters State
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [meetingTypeFilter, setMeetingTypeFilter] = useState('all');
  const [meetingModeFilter, setMeetingModeFilter] = useState('all');
  const [clientFilter, setClientFilter] = useState('all');
  const [leadFilter, setLeadFilter] = useState('all');
  const [assignedToFilter, setAssignedToFilter] = useState('all');
  const [dateRangeFilter, setDateRangeFilter] = useState('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [sortBy, setSortBy] = useState('startAt');
  const [sortOrder, setSortOrder] = useState('desc');

  // Related Dropdown Data
  const [leadsList, setLeadsList] = useState([]);
  const [clientsList, setClientsList] = useState([]);
  const [employeesList, setEmployeesList] = useState([]);
  const [dealsList, setDealsList] = useState([]);

  // Modals & Management Drawer
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [manageMeeting, setManageMeeting] = useState(null);
  const [manageTab, setManageTab] = useState('overview'); // 'overview' | 'edit' | 'reschedule' | 'outcome' | 'noshow' | 'cancel' | 'assign' | 'followup' | 'delete'
  const [submitting, setSubmitting] = useState(false);
  const [conflictWarning, setConflictWarning] = useState(null);

  // Form 1: Schedule New Meeting (all 18 fields)
  const [scheduleForm, setScheduleForm] = useState({
    title: '',
    entityType: 'lead', // 'lead' | 'client' | 'none'
    lead: '',
    client: '',
    deal: '',
    meetingType: 'Discovery Call',
    date: '',
    startTime: '',
    endTime: '',
    durationMinutes: 45,
    timezone: 'Asia/Kolkata',
    meetingMode: 'Google Meet',
    location: '',
    meetingLink: '',
    assignedTo: '',
    participants: [],
    externalContactName: '',
    externalContactEmail: '',
    externalContactPhone: '',
    externalContactRole: 'Client Contact',
    agenda: '',
    priority: 'Normal',
    reminderMinutes: 15,
    preparationNotes: '',
    nextFollowUpDate: '',
    followUpNotes: '',
  });

  // Form 2: Edit Meeting
  const [editForm, setEditForm] = useState({});

  // Form 3: Reschedule Meeting
  const [rescheduleForm, setRescheduleForm] = useState({
    startAt: '',
    durationMinutes: 45,
    reason: '',
  });

  // Form 4: Outcome & Completion
  const [outcomeForm, setOutcomeForm] = useState({
    actualCompletionDate: '',
    outcome: 'Proposal Required',
    minutes: '',
    decisions: '',
    clientRequirements: '',
    clientFeedback: '',
    objections: '',
    agreedNextSteps: '',
    nextSteps: '',
    actionItems: [],
    followUpOwner: '',
    nextFollowUpDate: '',
    markCompleted: true,
  });

  // Form 5: No-show Reason
  const [noShowReason, setNoShowReason] = useState('');

  // Form 6: Cancellation Reason
  const [cancelReason, setCancelReason] = useState('');

  // Form 7: Reassign Host & Attendees
  const [assignForm, setAssignForm] = useState({
    assignedTo: '',
    participants: [],
  });

  // Form 8: Add Follow-up Activity
  const [followUpForm, setFollowUpForm] = useState({
    title: '',
    followUpDate: '',
    priority: 'Normal',
    notes: '',
  });

  // Feedback Toast
  const showToast = (msg, isErr = false) => {
    if (isErr) {
      setError(msg);
      setTimeout(() => setError(''), 4500);
    } else {
      setSuccessMsg(msg);
      setTimeout(() => setSuccessMsg(''), 4000);
    }
  };

  // Initial Data Fetch
  useEffect(() => {
    fetchMetrics();
    fetchMetadata();
  }, []);

  // Fetch Meetings on Filter Change
  useEffect(() => {
    fetchMeetings();
  }, [
    statusFilter,
    meetingTypeFilter,
    meetingModeFilter,
    clientFilter,
    leadFilter,
    assignedToFilter,
    dateRangeFilter,
    customStartDate,
    customEndDate,
    sortBy,
    sortOrder,
  ]);

  const fetchMetrics = async () => {
    try {
      const res = await apiClient.get('/bd/meetings/metrics');
      if (res.data?.success) {
        setMetrics(res.data.data);
      }
    } catch (e) {
      console.warn('Failed to load meeting metrics:', e);
    }
  };

  const fetchMeetings = async () => {
    setLoading(true);
    try {
      const params = {
        status: statusFilter === 'all' ? undefined : statusFilter,
        meetingType: meetingTypeFilter === 'all' ? undefined : meetingTypeFilter,
        meetingMode: meetingModeFilter === 'all' ? undefined : meetingModeFilter,
        client: clientFilter === 'all' ? undefined : clientFilter,
        lead: leadFilter === 'all' ? undefined : leadFilter,
        assignedTo: assignedToFilter === 'all' ? undefined : assignedToFilter,
        dateRange: dateRangeFilter === 'all' ? undefined : (dateRangeFilter === 'custom' ? undefined : dateRangeFilter),
        startDate: dateRangeFilter === 'custom' && customStartDate ? customStartDate : undefined,
        endDate: dateRangeFilter === 'custom' && customEndDate ? customEndDate : undefined,
        search: search.trim() ? search.trim() : undefined,
        sortBy,
        sortOrder,
      };

      const res = await apiClient.get('/bd/meetings', { params });
      if (res.data?.success) {
        const raw = res.data.data;
        const list = Array.isArray(raw) ? raw : (raw?.meetings || []);
        setMeetings(list);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load meetings from backend', true);
    } finally {
      setLoading(false);
    }
  };

  const fetchMetadata = async () => {
    try {
      const [leadsRes, clientsRes, usersRes, dealsRes] = await Promise.all([
        apiClient.get('/bd/leads', { params: { limit: 200 } }).catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/clients', { params: { limit: 200 } }).catch(() => ({ data: { data: [] } })),
        apiClient.get('/users').catch(() => ({ data: { data: [] } })),
        apiClient.get('/bd/deals', { params: { limit: 200 } }).catch(() => ({ data: { data: [] } })),
      ]);

      const leadsArr = Array.isArray(leadsRes.data?.data)
        ? leadsRes.data.data
        : (leadsRes.data?.data?.leads || []);
      const clientsArr = Array.isArray(clientsRes.data?.data)
        ? clientsRes.data.data
        : (clientsRes.data?.data?.clients || []);
      const usersArr = Array.isArray(usersRes.data?.data)
        ? usersRes.data.data
        : (usersRes.data?.data?.users || usersRes.data || []);
      const dealsArr = Array.isArray(dealsRes.data?.data)
        ? dealsRes.data.data
        : (dealsRes.data?.data?.deals || []);

      setLeadsList(leadsArr);
      setClientsList(clientsArr);
      setEmployeesList(Array.isArray(usersArr) ? usersArr : []);
      setDealsList(dealsArr);
    } catch (e) {
      console.warn('Failed to fetch meeting metadata dropdowns:', e);
    }
  };

  // Open Full Meeting Management Drawer
  const handleOpenManage = async (meeting) => {
    try {
      const res = await apiClient.get(`/bd/meetings/${meeting._id}`);
      const m = res.data?.success ? res.data.data : meeting;
      setManageMeeting(m);
      setManageTab('overview');

      // Pre-fill Edit form
      setEditForm({
        title: m.title || '',
        meetingType: m.meetingType || 'Discovery Call',
        meetingMode: m.meetingMode || 'Google Meet',
        priority: m.priority || 'Normal',
        timezone: m.timezone || 'Asia/Kolkata',
        location: m.location || '',
        meetingLink: m.meetingLink || '',
        agenda: m.agenda || '',
        preparationNotes: m.preparationNotes || '',
        notes: m.notes || '',
        reminderMinutes: m.reminderMinutes || 15,
        lead: m.lead?._id || m.lead || '',
        client: m.client?._id || m.client || '',
        deal: m.deal?._id || m.deal || '',
        externalParticipants: m.externalParticipants || [],
      });

      // Pre-fill Reschedule form
      const startIso = m.startAt ? new Date(m.startAt).toISOString().slice(0, 16) : '';
      setRescheduleForm({
        startAt: startIso,
        durationMinutes: 45,
        reason: '',
      });

      // Pre-fill Outcome form
      const compDateIso = m.actualCompletionDate
        ? new Date(m.actualCompletionDate).toISOString().slice(0, 16)
        : new Date().toISOString().slice(0, 16);

      setOutcomeForm({
        actualCompletionDate: compDateIso,
        outcome: m.outcome || 'Proposal Required',
        minutes: m.minutes || '',
        decisions: m.decisions || '',
        clientRequirements: m.clientRequirements || '',
        clientFeedback: m.clientFeedback || '',
        objections: m.objections || '',
        agreedNextSteps: m.agreedNextSteps || '',
        nextSteps: m.nextSteps || '',
        actionItems: m.actionItems || [],
        followUpOwner: m.assignedTo?._id || m.assignedTo || '',
        nextFollowUpDate: m.nextFollowUpDate ? new Date(m.nextFollowUpDate).toISOString().slice(0, 16) : '',
        markCompleted: m.status !== 'Completed',
      });

      // Pre-fill Assign form
      setAssignForm({
        assignedTo: m.assignedTo?._id || m.assignedTo || '',
        participants: Array.isArray(m.participants) ? m.participants.map((p) => p._id || p) : [],
      });

      // Pre-fill Follow-up form
      setFollowUpForm({
        title: `Follow-up on Meeting: ${m.title}`,
        followUpDate: '',
        priority: 'Normal',
        notes: '',
      });

      setCancelReason('');
      setNoShowReason('');
    } catch (err) {
      showToast('Failed to load full meeting details', true);
    }
  };

  // 1. Schedule Form Submit
  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!scheduleForm.title?.trim()) {
      return showToast('Meeting Title is required', true);
    }

    let startIso = '';
    if (scheduleForm.date && scheduleForm.startTime) {
      startIso = `${scheduleForm.date}T${scheduleForm.startTime}`;
    } else if (scheduleForm.startAt) {
      startIso = scheduleForm.startAt;
    } else {
      return showToast('Meeting Date and Start Time are required', true);
    }

    const startDateObj = new Date(startIso);
    if (isNaN(startDateObj.getTime())) {
      return showToast('Invalid meeting start date/time format', true);
    }

    let endIso = null;
    if (scheduleForm.date && scheduleForm.endTime) {
      endIso = `${scheduleForm.date}T${scheduleForm.endTime}`;
      if (new Date(endIso) <= startDateObj) {
        return showToast('Meeting End Time must be after Start Time', true);
      }
    }

    setSubmitting(true);
    setConflictWarning(null);

    try {
      const payload = {
        title: scheduleForm.title.trim(),
        meetingType: scheduleForm.meetingType,
        meetingMode: scheduleForm.meetingMode,
        priority: scheduleForm.priority,
        timezone: scheduleForm.timezone || 'Asia/Kolkata',
        startAt: startDateObj.toISOString(),
        endAt: endIso ? new Date(endIso).toISOString() : undefined,
        durationMinutes: Number(scheduleForm.durationMinutes) || 45,
        location: scheduleForm.location,
        meetingLink: scheduleForm.meetingLink,
        agenda: scheduleForm.agenda,
        preparationNotes: scheduleForm.preparationNotes,
        reminderMinutes: Number(scheduleForm.reminderMinutes) || 15,
        assignedTo: scheduleForm.assignedTo || user?._id || user?.userId,
        participants: scheduleForm.participants,
        relatedEntityType: scheduleForm.entityType === 'lead' ? 'Lead' : scheduleForm.entityType === 'client' ? 'Client' : 'None',
        lead: scheduleForm.entityType === 'lead' && scheduleForm.lead ? scheduleForm.lead : null,
        client: scheduleForm.entityType === 'client' && scheduleForm.client ? scheduleForm.client : null,
        deal: scheduleForm.deal || null,
        nextFollowUpDate: scheduleForm.nextFollowUpDate || undefined,
        followUpNotes: scheduleForm.followUpNotes || undefined,
      };

      if (scheduleForm.externalContactEmail || scheduleForm.externalContactName) {
        payload.externalParticipants = [
          {
            name: scheduleForm.externalContactName.trim(),
            email: scheduleForm.externalContactEmail.trim(),
            phone: scheduleForm.externalContactPhone.trim(),
            role: scheduleForm.externalContactRole || 'Client Contact',
          },
        ];
      }

      const res = await apiClient.post('/bd/meetings', payload);
      if (res.data?.success) {
        if (res.data.data?.hasConflict) {
          showToast('Meeting scheduled, but notice: host has overlapping calendar events.');
        } else {
          showToast('Meeting scheduled successfully and synced with CRM Activities!');
        }
        setShowScheduleModal(false);

        // Reset Schedule Form
        setScheduleForm({
          title: '',
          entityType: 'lead',
          lead: '',
          client: '',
          deal: '',
          meetingType: 'Discovery Call',
          date: '',
          startTime: '',
          endTime: '',
          durationMinutes: 45,
          timezone: 'Asia/Kolkata',
          meetingMode: 'Google Meet',
          location: '',
          meetingLink: '',
          assignedTo: user?._id || user?.userId || '',
          participants: [],
          externalContactName: '',
          externalContactEmail: '',
          externalContactPhone: '',
          externalContactRole: 'Client Contact',
          agenda: '',
          priority: 'Normal',
          reminderMinutes: 15,
          preparationNotes: '',
          nextFollowUpDate: '',
          followUpNotes: '',
        });

        fetchMeetings();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to schedule meeting', true);
    } finally {
      setSubmitting(false);
    }
  };

  // 2. Edit Form Submit
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!manageMeeting) return;
    setSubmitting(true);
    try {
      const res = await apiClient.put(`/bd/meetings/${manageMeeting._id}`, editForm);
      if (res.data?.success) {
        showToast('Meeting updated successfully in MongoDB Atlas');
        setManageMeeting(res.data.data);
        setManageTab('overview');
        fetchMeetings();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update meeting', true);
    } finally {
      setSubmitting(false);
    }
  };

  // 3. Reschedule Form Submit
  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!manageMeeting) return;
    if (!rescheduleForm.startAt) return showToast('Please select a new start date and time', true);
    if (!rescheduleForm.reason?.trim()) return showToast('Reschedule reason is required for CRM audit history', true);

    setSubmitting(true);
    try {
      const res = await apiClient.patch(`/bd/meetings/${manageMeeting._id}/reschedule`, rescheduleForm);
      if (res.data?.success) {
        showToast('Meeting rescheduled and Activity updated!');
        setManageMeeting(res.data.data);
        setManageTab('overview');
        fetchMeetings();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to reschedule meeting', true);
    } finally {
      setSubmitting(false);
    }
  };

  // 4. Outcome & Completion Form Submit
  const handleOutcomeSubmit = async (e) => {
    e.preventDefault();
    if (!manageMeeting) return;
    setSubmitting(true);
    try {
      const endpoint = outcomeForm.markCompleted
        ? `/bd/meetings/${manageMeeting._id}/complete`
        : `/bd/meetings/${manageMeeting._id}/outcome`;

      const res = await apiClient.patch(endpoint, outcomeForm);
      if (res.data?.success) {
        showToast('Meeting outcome logged and CRM follow-up updated successfully!');
        setManageMeeting(res.data.data);
        setManageTab('overview');
        fetchMeetings();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to record meeting outcome', true);
    } finally {
      setSubmitting(false);
    }
  };

  // 5. Mark No-show / Missed Form Submit
  const handleNoShowSubmit = async (e) => {
    e.preventDefault();
    if (!manageMeeting) return;
    setSubmitting(true);
    try {
      const res = await apiClient.patch(`/bd/meetings/${manageMeeting._id}/no-show`, {
        reason: noShowReason.trim() || 'Client / Attendee did not join the scheduled call',
      });
      if (res.data?.success) {
        showToast('Meeting marked as No-show and recorded in CRM timeline');
        setManageMeeting(res.data.data);
        setManageTab('overview');
        fetchMeetings();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to mark meeting as No-show', true);
    } finally {
      setSubmitting(false);
    }
  };

  // 6. Cancel Form Submit
  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!manageMeeting) return;
    if (!cancelReason.trim()) return showToast('Cancellation reason is required', true);

    setSubmitting(true);
    try {
      const res = await apiClient.patch(`/bd/meetings/${manageMeeting._id}/cancel`, {
        reason: cancelReason.trim(),
      });
      if (res.data?.success) {
        showToast('Meeting cancelled and audit history updated');
        setManageMeeting(res.data.data);
        setManageTab('overview');
        fetchMeetings();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to cancel meeting', true);
    } finally {
      setSubmitting(false);
    }
  };

  // 7. Reassign Host Submit
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!manageMeeting) return;
    setSubmitting(true);
    try {
      const res = await apiClient.patch(`/bd/meetings/${manageMeeting._id}/assign`, assignForm);
      if (res.data?.success) {
        showToast('Meeting host & internal participants updated');
        setManageMeeting(res.data.data);
        setManageTab('overview');
        fetchMeetings();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update meeting host', true);
    } finally {
      setSubmitting(false);
    }
  };

  // 8. Follow-up Activity Submit
  const handleFollowUpSubmit = async (e) => {
    e.preventDefault();
    if (!manageMeeting) return;
    if (!followUpForm.followUpDate) return showToast('Follow-up date & time are required', true);

    setSubmitting(true);
    try {
      const res = await apiClient.post(`/bd/meetings/${manageMeeting._id}/follow-up`, followUpForm);
      if (res.data?.success) {
        showToast('Follow-up activity scheduled and linked in CRM!');
        setManageMeeting(res.data.data.meeting);
        setManageTab('overview');
        fetchMeetings();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to schedule CRM follow-up', true);
    } finally {
      setSubmitting(false);
    }
  };

  // 9. Delete / Archive Submit
  const handleDeleteSubmit = async (permanent = false) => {
    if (!manageMeeting) return;
    const confirmMsg = permanent
      ? `Permanently delete "${manageMeeting.title}" from MongoDB Atlas? This cannot be undone.`
      : `Archive meeting "${manageMeeting.title}"? Audit logs will be preserved.`;
    if (!window.confirm(confirmMsg)) return;

    setSubmitting(true);
    try {
      const res = await apiClient.delete(`/bd/meetings/${manageMeeting._id}`, {
        params: { permanent: permanent ? 'true' : 'false' },
      });
      if (res.data?.success) {
        showToast(permanent ? 'Meeting permanently deleted' : 'Meeting archived successfully');
        setManageMeeting(null);
        fetchMeetings();
        fetchMetrics();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete meeting', true);
    } finally {
      setSubmitting(false);
    }
  };

  // Copy Meeting Details Helper
  const handleCopyDetails = (m) => {
    const text = `Meeting: ${m.title}
Schedule: ${formatDateTime(m.startAt)}
Mode: ${m.meetingMode || 'Online'}
${m.meetingLink ? `Join Link: ${m.meetingLink}` : m.location ? `Location: ${m.location}` : ''}
${m.agenda ? `Agenda: ${m.agenda}` : ''}
Host: ${m.assignedTo?.firstName || m.assignedTo?.email || 'Asha SM Technologies'}`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        showToast('Meeting details copied to clipboard!');
      }).catch(() => {
        showToast('Failed to copy to clipboard', true);
      });
    } else {
      showToast('Clipboard not supported in this browser', true);
    }
  };

  // Action Items helpers in Outcome form
  const addActionItem = () => {
    setOutcomeForm((prev) => ({
      ...prev,
      actionItems: [...prev.actionItems, { task: '', ownerName: '', dueDate: '' }],
    }));
  };

  const updateActionItem = (idx, field, val) => {
    setOutcomeForm((prev) => {
      const copy = [...prev.actionItems];
      copy[idx] = { ...copy[idx], [field]: val };
      return { ...prev, actionItems: copy };
    });
  };

  const removeActionItem = (idx) => {
    setOutcomeForm((prev) => ({
      ...prev,
      actionItems: prev.actionItems.filter((_, i) => i !== idx),
    }));
  };

  // Reset Filters
  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setMeetingTypeFilter('all');
    setMeetingModeFilter('all');
    setClientFilter('all');
    setLeadFilter('all');
    setAssignedToFilter('all');
    setDateRangeFilter('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setSortBy('startAt');
    setSortOrder('desc');
  };

  // Calendar Helpers: Month Grid
  const calendarDays = useMemo(() => {
    const year = calCurrentDate.getFullYear();
    const month = calCurrentDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const startDayIndex = firstDayOfMonth.getDay();
    const days = [];

    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayIndex - 1; i >= 0; i--) {
      days.push({
        date: new Date(year, month - 1, prevMonthLastDay - i),
        isCurrentMonth: false,
      });
    }

    for (let d = 1; d <= lastDayOfMonth.getDate(); d++) {
      days.push({
        date: new Date(year, month, d),
        isCurrentMonth: true,
      });
    }

    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      days.push({
        date: new Date(year, month + 1, i),
        isCurrentMonth: false,
      });
    }

    return days;
  }, [calCurrentDate]);

  // Calendar Helpers: Week Grid
  const weekDays = useMemo(() => {
    const curr = new Date(calCurrentDate);
    const day = curr.getDay();
    const firstDayOfWeek = new Date(curr);
    firstDayOfWeek.setDate(curr.getDate() - day);
    firstDayOfWeek.setHours(0, 0, 0, 0);

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(firstDayOfWeek);
      d.setDate(firstDayOfWeek.getDate() + i);
      days.push(d);
    }
    return days;
  }, [calCurrentDate]);

  // Calendar Navigation
  const handleCalPrev = () => {
    if (calViewMode === 'month') {
      setCalCurrentDate(new Date(calCurrentDate.getFullYear(), calCurrentDate.getMonth() - 1, 1));
    } else if (calViewMode === 'week') {
      const d = new Date(calCurrentDate);
      d.setDate(d.getDate() - 7);
      setCalCurrentDate(d);
    } else {
      const d = new Date(calCurrentDate);
      d.setDate(d.getDate() - 1);
      setCalCurrentDate(d);
    }
  };

  const handleCalNext = () => {
    if (calViewMode === 'month') {
      setCalCurrentDate(new Date(calCurrentDate.getFullYear(), calCurrentDate.getMonth() + 1, 1));
    } else if (calViewMode === 'week') {
      const d = new Date(calCurrentDate);
      d.setDate(d.getDate() + 7);
      setCalCurrentDate(d);
    } else {
      const d = new Date(calCurrentDate);
      d.setDate(d.getDate() + 1);
      setCalCurrentDate(d);
    }
  };

  const calHeaderTitle = useMemo(() => {
    if (calViewMode === 'month') {
      return calCurrentDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    } else if (calViewMode === 'week') {
      const start = weekDays[0];
      const end = weekDays[6];
      return `Week: ${formatDateOnly(start)} – ${formatDateOnly(end)}`;
    } else {
      return calCurrentDate.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
    }
  }, [calViewMode, calCurrentDate, weekDays]);

  return (
    <div className="bmm-workspace">
      {/* Toast Alert Feedback */}
      {error && (
        <div style={{ background: '#fee2e2', border: '1px solid #fecaca', color: '#b91c1c', padding: '0.65rem 1rem', borderRadius: '8px', fontSize: '0.825rem', fontWeight: 600 }}>
          ⚠️ {error}
        </div>
      )}
      {successMsg && (
        <div style={{ background: '#dcfce7', border: '1px solid #bbf7d0', color: '#15803d', padding: '0.65rem 1rem', borderRadius: '8px', fontSize: '0.825rem', fontWeight: 600 }}>
          ✓ {successMsg}
        </div>
      )}

      {/* ── 1. Page Header (Strictly per Master Prompt Section 4.A) ── */}
      <div className="bmm-header">
        <div className="bmm-header-left">
          <h2>
            <span>🤝</span> Client & Discovery Meetings
          </h2>
          <p>
            Schedule, manage, and track client meetings and outcomes.
          </p>
        </div>
        <div className="bmm-header-actions">
          <button
            type="button"
            className="bmm-btn bmm-btn-secondary"
            onClick={() => {
              fetchMeetings();
              fetchMetrics();
            }}
            disabled={loading}
          >
            <span>🔄</span> Refresh
          </button>
          <button
            type="button"
            className="bmm-btn bmm-btn-primary"
            onClick={() => {
              setShowScheduleModal(true);
              setScheduleForm((prev) => ({
                ...prev,
                assignedTo: user?._id || user?.userId || '',
              }));
            }}
          >
            <span>+</span> Schedule Meeting
          </button>
        </div>
      </div>

      {/* ── 2. Compact Summary KPI Cards (Strictly per Master Prompt Section 4.B) ── */}
      <div className="bmm-kpis-grid">
        {/* Total Meetings */}
        <div
          className={`bmm-kpi-card ${statusFilter === 'all' ? 'active' : ''}`}
          onClick={() => setStatusFilter('all')}
        >
          {statusFilter === 'all' && <div className="bmm-kpi-active-indicator" />}
          <div className="bmm-kpi-top">
            <span className="bmm-kpi-title">Total Meetings</span>
            <span className="bmm-kpi-icon">📊</span>
          </div>
          <div className="bmm-kpi-value" style={{ color: '#0f172a' }}>
            {metrics.total}
          </div>
          <div className="bmm-kpi-sub">All active sessions</div>
        </div>

        {/* Upcoming Meetings */}
        <div
          className={`bmm-kpi-card ${statusFilter === 'upcoming' ? 'active' : ''}`}
          onClick={() => setStatusFilter('upcoming')}
        >
          {statusFilter === 'upcoming' && <div className="bmm-kpi-active-indicator" />}
          <div className="bmm-kpi-top">
            <span className="bmm-kpi-title">Upcoming</span>
            <span className="bmm-kpi-icon">📅</span>
          </div>
          <div className="bmm-kpi-value" style={{ color: '#2563eb' }}>
            {metrics.upcoming}
          </div>
          <div className="bmm-kpi-sub">Future scheduled calls</div>
        </div>

        {/* Today's Meetings */}
        <div
          className={`bmm-kpi-card ${statusFilter === 'today' ? 'active' : ''}`}
          onClick={() => setStatusFilter('today')}
        >
          {statusFilter === 'today' && <div className="bmm-kpi-active-indicator" />}
          <div className="bmm-kpi-top">
            <span className="bmm-kpi-title">Today's Meetings</span>
            <span className="bmm-kpi-icon">🎯</span>
          </div>
          <div className="bmm-kpi-value" style={{ color: '#0284c7' }}>
            {metrics.today}
          </div>
          <div className="bmm-kpi-sub">Scheduled for today</div>
        </div>

        {/* Completed Meetings */}
        <div
          className={`bmm-kpi-card ${statusFilter === 'Completed' ? 'active' : ''}`}
          onClick={() => setStatusFilter('Completed')}
        >
          {statusFilter === 'Completed' && <div className="bmm-kpi-active-indicator" />}
          <div className="bmm-kpi-top">
            <span className="bmm-kpi-title">Completed</span>
            <span className="bmm-kpi-icon">✓</span>
          </div>
          <div className="bmm-kpi-value" style={{ color: '#16a34a' }}>
            {metrics.completed}
          </div>
          <div className="bmm-kpi-sub">Conducted & logged</div>
        </div>

        {/* Cancelled Meetings */}
        <div
          className={`bmm-kpi-card ${statusFilter === 'Cancelled' ? 'active' : ''}`}
          onClick={() => setStatusFilter('Cancelled')}
        >
          {statusFilter === 'Cancelled' && <div className="bmm-kpi-active-indicator" />}
          <div className="bmm-kpi-top">
            <span className="bmm-kpi-title">Cancelled</span>
            <span className="bmm-kpi-icon">✕</span>
          </div>
          <div className="bmm-kpi-value" style={{ color: '#64748b' }}>
            {metrics.cancelled}
          </div>
          <div className="bmm-kpi-sub">Called off with reason</div>
        </div>

        {/* Overdue / Missed Meetings */}
        <div
          className={`bmm-kpi-card ${statusFilter === 'overdue' ? 'active' : ''}`}
          onClick={() => setStatusFilter('overdue')}
        >
          {statusFilter === 'overdue' && <div className="bmm-kpi-active-indicator" style={{ background: '#dc2626' }} />}
          <div className="bmm-kpi-top">
            <span className="bmm-kpi-title">Overdue / Missed</span>
            <span className="bmm-kpi-icon">⏰</span>
          </div>
          <div className="bmm-kpi-value" style={{ color: '#dc2626' }}>
            {metrics.overdue}
          </div>
          <div className="bmm-kpi-sub">Pending outcome log</div>
        </div>
      </div>

      {/* ── 3. Search and Filter Toolbar (Strictly per Master Prompt Section 4.C) ── */}
      <div className="bmm-toolbar">
        {/* Row 1: Search, Status Quick Pills & View Mode Toggle */}
        <div className="bmm-toolbar-row">
          <div className="bmm-search-wrap">
            <input
              type="text"
              className="bmm-search-input"
              placeholder="Search by title, client, lead, attendee, agenda, or location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchMeetings()}
            />
            {search && (
              <button
                type="button"
                className="bmm-search-clear"
                onClick={() => {
                  setSearch('');
                  fetchMeetings();
                }}
              >
                ✕
              </button>
            )}
          </div>

          <div className="bmm-filter-pills">
            {[
              { id: 'all', label: 'All' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'today', label: 'Today' },
              { id: 'Completed', label: 'Completed' },
              { id: 'Cancelled', label: 'Cancelled' },
              { id: 'No-show', label: 'No-show' },
              { id: 'overdue', label: 'Overdue' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                className={`bmm-filter-pill ${statusFilter === st.id ? 'active' : ''}`}
                onClick={() => setStatusFilter(st.id)}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="bmm-view-toggle">
            <button
              type="button"
              className={`bmm-view-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              <span>📋</span> List View
            </button>
            <button
              type="button"
              className={`bmm-view-btn ${viewMode === 'calendar' ? 'active' : ''}`}
              onClick={() => setViewMode('calendar')}
            >
              <span>📅</span> Calendar View
            </button>
          </div>
        </div>

        {/* Row 2: Entity Filters, Mode, Owner, Date Range, Sort & Reset */}
        <div className="bmm-toolbar-row">
          {/* Meeting Type Filter */}
          <select
            className="bmm-select"
            value={meetingTypeFilter}
            onChange={(e) => setMeetingTypeFilter(e.target.value)}
          >
            <option value="all">All Meeting Types</option>
            <option value="Discovery Call">Discovery Call</option>
            <option value="Technical Demo">Technical Demo</option>
            <option value="Architecture Review">Architecture Review</option>
            <option value="Commercial Pitch">Commercial Pitch</option>
            <option value="Requirement Gathering">Requirement Gathering</option>
            <option value="Proposal Review">Proposal Review</option>
            <option value="Negotiation">Negotiation</option>
            <option value="Client Review">Client Review</option>
            <option value="Project Kickoff">Project Kickoff</option>
            <option value="Other">Other</option>
          </select>

          {/* Meeting Mode Filter */}
          <select
            className="bmm-select"
            value={meetingModeFilter}
            onChange={(e) => setMeetingModeFilter(e.target.value)}
          >
            <option value="all">All Modes</option>
            <option value="Google Meet">Google Meet</option>
            <option value="Zoom">Zoom</option>
            <option value="Microsoft Teams">Microsoft Teams</option>
            <option value="Office">Office In-Person</option>
            <option value="Client Site">Client Site</option>
            <option value="Phone">Phone Call</option>
            <option value="Other">Other Location</option>
          </select>

          {/* Client Filter */}
          <select
            className="bmm-select"
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
          >
            <option value="all">All Clients</option>
            {clientsList.map((cl) => (
              <option key={cl._id} value={cl._id}>
                {cl.company || cl.name}
              </option>
            ))}
          </select>

          {/* Lead Filter */}
          <select
            className="bmm-select"
            value={leadFilter}
            onChange={(e) => setLeadFilter(e.target.value)}
          >
            <option value="all">All Leads</option>
            {leadsList.map((ld) => (
              <option key={ld._id} value={ld._id}>
                {ld.company || ld.name} ({ld.leadCode || 'LEAD'})
              </option>
            ))}
          </select>

          {/* Host / Owner Filter */}
          <select
            className="bmm-select"
            value={assignedToFilter}
            onChange={(e) => setAssignedToFilter(e.target.value)}
          >
            <option value="all">All Meeting Owners</option>
            {employeesList.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.firstName} {emp.lastName || ''}
              </option>
            ))}
          </select>

          {/* Date Range Filter */}
          <select
            className="bmm-select"
            value={dateRangeFilter}
            onChange={(e) => setDateRangeFilter(e.target.value)}
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="custom">Custom Range...</option>
          </select>

          {dateRangeFilter === 'custom' && (
            <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
              <input
                type="date"
                className="bmm-select"
                style={{ height: '32px' }}
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                title="Start Date"
              />
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>to</span>
              <input
                type="date"
                className="bmm-select"
                style={{ height: '32px' }}
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                title="End Date"
              />
            </div>
          )}

          {/* Sort Selector */}
          <select
            className="bmm-select"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [sb, so] = e.target.value.split(':');
              setSortBy(sb);
              setSortOrder(so);
            }}
          >
            <option value="startAt:desc">Date (Newest First)</option>
            <option value="startAt:asc">Date (Oldest First)</option>
            <option value="updatedAt:desc">Recently Updated</option>
            <option value="title:asc">Title (A-Z)</option>
            <option value="status:asc">Status</option>
          </select>

          {/* Reset Filters */}
          <button
            type="button"
            className="bmm-btn bmm-btn-secondary bmm-btn-sm"
            onClick={resetFilters}
            style={{ marginLeft: 'auto' }}
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* ── 4. Main Content: List View OR Calendar View ── */}
      {loading ? (
        <div className="bmm-loading-state">
          <span>Loading meetings and schedule from MongoDB Atlas...</span>
        </div>
      ) : viewMode === 'calendar' ? (
        /* ── Calendar View (Strictly per Master Prompt Section 4.E) ── */
        <div className="bmm-section-card">
          <div className="bmm-section-header">
            <div className="bmm-section-title-group">
              <h3>
                <span>📅</span> {calHeaderTitle}
              </h3>
              <p>Visual CRM meeting schedule. Click on any meeting to open details & management.</p>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Month / Week / Day sub-view tabs */}
              <div className="bmm-cal-tabs">
                <button
                  type="button"
                  className={`bmm-cal-tab ${calViewMode === 'month' ? 'active' : ''}`}
                  onClick={() => setCalViewMode('month')}
                >
                  Month
                </button>
                <button
                  type="button"
                  className={`bmm-cal-tab ${calViewMode === 'week' ? 'active' : ''}`}
                  onClick={() => setCalViewMode('week')}
                >
                  Week
                </button>
                <button
                  type="button"
                  className={`bmm-cal-tab ${calViewMode === 'day' ? 'active' : ''}`}
                  onClick={() => setCalViewMode('day')}
                >
                  Day
                </button>
              </div>

              {/* Prev / Today / Next Navigation */}
              <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="bmm-btn bmm-btn-secondary bmm-btn-sm"
                  onClick={handleCalPrev}
                >
                  ◀ Previous
                </button>
                <button
                  type="button"
                  className="bmm-btn bmm-btn-secondary bmm-btn-sm"
                  onClick={() => setCalCurrentDate(new Date())}
                >
                  Today
                </button>
                <button
                  type="button"
                  className="bmm-btn bmm-btn-secondary bmm-btn-sm"
                  onClick={handleCalNext}
                >
                  Next ▶
                </button>
              </div>
            </div>
          </div>

          {/* CALENDAR VIEW MODE 1: MONTH VIEW */}
          {calViewMode === 'month' && (
            <div className="bmm-calendar-grid">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="bmm-calendar-day-head">
                  {d}
                </div>
              ))}
              {calendarDays.map((cd, idx) => {
                const dayStr = cd.date.toISOString().slice(0, 10);
                const isToday = dayStr === new Date().toISOString().slice(0, 10);

                const dayMeetings = meetings.filter((m) => {
                  if (!m.startAt) return false;
                  return new Date(m.startAt).toISOString().slice(0, 10) === dayStr;
                });

                return (
                  <div
                    key={idx}
                    className={`bmm-calendar-day-cell ${
                      !cd.isCurrentMonth ? 'other-month' : ''
                    } ${isToday ? 'is-today' : ''}`}
                  >
                    <div className="bmm-calendar-day-num">
                      <span>{cd.date.getDate()}</span>
                      {dayMeetings.length > 0 && (
                        <span style={{ fontSize: '0.65rem', color: '#2563eb', fontWeight: 700 }}>
                          {dayMeetings.length}
                        </span>
                      )}
                    </div>
                    {dayMeetings.map((dm) => (
                      <div
                        key={dm._id}
                        className={`bmm-calendar-event-chip ${
                          dm.status === 'Completed'
                            ? 'chip-completed'
                            : dm.status === 'Cancelled'
                            ? 'chip-cancelled'
                            : dm.status === 'No-show' || dm.status === 'Missed'
                            ? 'chip-noshow'
                            : ''
                        }`}
                        onClick={() => handleOpenManage(dm)}
                        title={`${formatTimeOnly(dm.startAt)} - ${dm.title}`}
                      >
                        <strong>{formatTimeOnly(dm.startAt)}</strong> {dm.title}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          {/* CALENDAR VIEW MODE 2: WEEK VIEW */}
          {calViewMode === 'week' && (
            <div className="bmm-week-grid">
              {weekDays.map((wDate, idx) => {
                const dayStr = wDate.toISOString().slice(0, 10);
                const isToday = dayStr === new Date().toISOString().slice(0, 10);

                const dayMeetings = meetings.filter((m) => {
                  if (!m.startAt) return false;
                  return new Date(m.startAt).toISOString().slice(0, 10) === dayStr;
                });

                return (
                  <div key={idx} className="bmm-week-col">
                    <div className={`bmm-week-col-header ${isToday ? 'is-today' : ''}`}>
                      <span>{wDate.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                      <strong>{wDate.getDate()} {wDate.toLocaleDateString('en-IN', { month: 'short' })}</strong>
                    </div>
                    <div className={`bmm-week-col-body ${isToday ? 'is-today' : ''}`}>
                      {dayMeetings.length === 0 ? (
                        <span style={{ fontSize: '0.72rem', color: '#94a3b8', textAlign: 'center', marginTop: '1rem' }}>
                          No calls
                        </span>
                      ) : (
                        dayMeetings.map((dm) => (
                          <div
                            key={dm._id}
                            className={`bmm-week-card ${
                              dm.status === 'Completed'
                                ? 'chip-completed'
                                : dm.status === 'Cancelled'
                                ? 'chip-cancelled'
                                : dm.status === 'No-show'
                                ? 'chip-noshow'
                                : ''
                            }`}
                            onClick={() => handleOpenManage(dm)}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.2rem' }}>
                              <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#2563eb' }}>
                                {formatTimeOnly(dm.startAt)}
                              </span>
                              <span className={`bmm-badge ${getStatusBadgeClass(dm.status)}`} style={{ fontSize: '0.6rem' }}>
                                {dm.status}
                              </span>
                            </div>
                            <strong style={{ fontSize: '0.78rem', color: '#0f172a', display: 'block', lineHeight: 1.25 }}>
                              {dm.title}
                            </strong>
                            <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
                              {dm.client?.company || dm.lead?.company || dm.meetingMode || 'Meeting'}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* CALENDAR VIEW MODE 3: DAY VIEW */}
          {calViewMode === 'day' && (
            <div className="bmm-day-view">
              {(() => {
                const dayStr = calCurrentDate.toISOString().slice(0, 10);
                const dayMeetings = meetings.filter((m) => {
                  if (!m.startAt) return false;
                  return new Date(m.startAt).toISOString().slice(0, 10) === dayStr;
                });

                if (dayMeetings.length === 0) {
                  return (
                    <div className="bmm-day-empty">
                      <strong>No meetings scheduled for {calHeaderTitle}</strong>
                      <p style={{ margin: '0.35rem 0 1rem 0' }}>Schedule a discovery call or client review session for this date.</p>
                      <button
                        type="button"
                        className="bmm-btn bmm-btn-primary bmm-btn-sm"
                        onClick={() => {
                          setScheduleForm((prev) => ({
                            ...prev,
                            date: dayStr,
                          }));
                          setShowScheduleModal(true);
                        }}
                      >
                        + Schedule Meeting for Today
                      </button>
                    </div>
                  );
                }

                return dayMeetings.map((dm) => (
                  <div
                    key={dm._id}
                    className={`bmm-day-card ${
                      dm.status === 'Completed'
                        ? 'chip-completed'
                        : dm.status === 'Cancelled'
                        ? 'chip-cancelled'
                        : dm.status === 'No-show'
                        ? 'chip-noshow'
                        : ''
                    }`}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a' }}>
                          {formatTimeOnly(dm.startAt)} {dm.endAt ? `– ${formatTimeOnly(dm.endAt)}` : ''}
                        </span>
                        <span className={`bmm-badge ${getStatusBadgeClass(dm.status)}`}>{dm.status}</span>
                        <span className={`bmm-priority-badge ${getPriorityBadgeClass(dm.priority)}`}>{dm.priority || 'Normal'}</span>
                        <span style={{ fontSize: '0.74rem', color: '#64748b' }}>{dm.meetingType}</span>
                      </div>
                      <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>{dm.title}</strong>
                      {dm.agenda && <span style={{ fontSize: '0.78rem', color: '#475569' }}>Agenda: {dm.agenda}</span>}
                      <div style={{ display: 'flex', gap: '0.85rem', fontSize: '0.74rem', color: '#64748b', marginTop: '0.2rem' }}>
                        <span>🏢 {dm.client?.company || dm.lead?.company || 'General BD'}</span>
                        <span>👤 Host: {dm.assignedTo?.firstName || 'Staff'}</span>
                        <span>🌐 Mode: {dm.meetingMode || 'Online'}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                      {dm.meetingLink && (
                        <a href={dm.meetingLink} target="_blank" rel="noreferrer" className="bmm-link-btn">
                          Join Call ↗
                        </a>
                      )}
                      <button
                        type="button"
                        className="bmm-btn bmm-btn-manage"
                        onClick={() => handleOpenManage(dm)}
                      >
                        Manage
                      </button>
                    </div>
                  </div>
                ));
              })()}
            </div>
          )}
        </div>
      ) : meetings.length === 0 ? (
        /* Empty State */
        <div className="bmm-empty-state">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ fontSize: '1.5rem' }}>🤝</span>
            <strong style={{ color: '#0f172a' }}>No meetings found matching your filter criteria</strong>
            <span>Try resetting active filters or schedule a new meeting with a client or prospective lead.</span>
            <button
              type="button"
              className="bmm-btn bmm-btn-primary bmm-btn-sm"
              onClick={() => setShowScheduleModal(true)}
              style={{ marginTop: '0.25rem' }}
            >
              + Schedule Meeting
            </button>
          </div>
        </div>
      ) : (
        /* ── List View Table (Strictly per Master Prompt Section 4.D) ── */
        <div className="bmm-table-container">
          <table className="bmm-table">
            <thead>
              <tr>
                <th style={{ width: '22%' }}>Meeting Title</th>
                <th style={{ width: '13%' }}>Client / Lead</th>
                <th style={{ width: '10%' }}>Type</th>
                <th style={{ width: '12%' }}>Date & Time</th>
                <th style={{ width: '11%' }}>Mode / Link</th>
                <th style={{ width: '9%' }}>Owner</th>
                <th style={{ width: '6%' }}>Attendees</th>
                <th style={{ width: '7%' }}>Status</th>
                <th style={{ width: '8%' }}>Outcome</th>
                <th style={{ width: '8%' }}>Next Follow-up</th>
                <th style={{ width: '14%', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {meetings.map((m) => {
                const now = new Date();
                const isOverdue =
                  ['Scheduled', 'Rescheduled'].includes(m.status) &&
                  m.endAt &&
                  new Date(m.endAt) < now;

                const internalCount = Array.isArray(m.participants) ? m.participants.length : 0;
                const externalCount = Array.isArray(m.externalParticipants) ? m.externalParticipants.length : 0;
                const totalAttendees = internalCount + externalCount + 1; // +1 for host

                return (
                  <tr key={m._id} className={isOverdue ? 'bmm-table-row-overdue' : ''}>
                    {/* 1. Meeting Title & Priority */}
                    <td>
                      <div className="bmm-table-title-cell">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <span className={`bmm-priority-badge ${getPriorityBadgeClass(m.priority)}`}>
                            {m.priority || 'Normal'}
                          </span>
                          {m.preparationNotes && (
                            <span title="Preparation Notes Attached" style={{ fontSize: '0.7rem', color: '#2563eb' }}>
                              📝
                            </span>
                          )}
                        </div>
                        <span className="bmm-table-title">{m.title}</span>
                        {m.agenda && <span className="bmm-table-agenda">{m.agenda}</span>}
                      </div>
                    </td>

                    {/* 2. Related Client or Lead */}
                    <td>
                      {m.client ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          <span className="bmm-entity-pill bmm-entity-client">
                            🏢 Client
                          </span>
                          <strong style={{ fontSize: '0.78rem', color: '#0369a1' }}>
                            {m.client.company || m.client.name}
                          </strong>
                        </div>
                      ) : m.lead ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          <span className="bmm-entity-pill bmm-entity-lead">
                            🎯 Lead ({m.lead.leadCode || 'BD'})
                          </span>
                          <strong style={{ fontSize: '0.78rem', color: '#b45309' }}>
                            {m.lead.company || m.lead.name}
                          </strong>
                        </div>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.74rem' }}>General BD</span>
                      )}
                    </td>

                    {/* 3. Meeting Type */}
                    <td>
                      <span style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 600 }}>
                        {m.meetingType || 'Meeting'}
                      </span>
                    </td>

                    {/* 4. Date and Time */}
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
                        <strong style={{ fontSize: '0.8rem', color: '#0f172a' }}>
                          {formatDateTime(m.startAt)}
                        </strong>
                        <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                          {m.endAt
                            ? `${formatTimeOnly(m.startAt)} – ${formatTimeOnly(m.endAt)}`
                            : '45 mins'}
                        </span>
                      </div>
                    </td>

                    {/* 5. Mode / Location */}
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#334155' }}>
                          {m.meetingMode || 'Google Meet'}
                        </span>
                        {m.meetingLink ? (
                          <a
                            href={m.meetingLink}
                            target="_blank"
                            rel="noreferrer"
                            className="bmm-link-btn"
                          >
                            <span>🔗</span> Join Call ↗
                          </a>
                        ) : m.location ? (
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>📍 {m.location}</span>
                        ) : (
                          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>—</span>
                        )}
                      </div>
                    </td>

                    {/* 6. Meeting Owner */}
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <strong style={{ fontSize: '0.78rem', color: '#1e293b' }}>
                          {m.assignedTo?.firstName
                            ? `${m.assignedTo.firstName} ${m.assignedTo.lastName || ''}`.trim()
                            : m.assignedTo?.email?.split('@')[0] || 'Unassigned'}
                        </strong>
                        <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
                          {m.assignedTo?.department || 'BD'}
                        </span>
                      </div>
                    </td>

                    {/* 7. Attendees */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                          👥 {totalAttendees}
                        </span>
                      </div>
                    </td>

                    {/* 8. Status */}
                    <td>
                      <span className={`bmm-badge ${getStatusBadgeClass(m.status)}`}>
                        {m.status}
                      </span>
                    </td>

                    {/* 9. Outcome */}
                    <td>
                      {m.outcome ? (
                        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#166534' }}>
                          ✓ {m.outcome}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.74rem' }}>Pending</span>
                      )}
                    </td>

                    {/* 10. Next Follow-up */}
                    <td>
                      {m.nextFollowUpDate ? (
                        <span style={{ fontSize: '0.74rem', color: '#0369a1', fontWeight: 600 }}>
                          {formatDateOnly(m.nextFollowUpDate)}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.74rem' }}>—</span>
                      )}
                    </td>

                    {/* 11. Actions: Permanently Visible Labelled Buttons */}
                    <td style={{ textAlign: 'right' }}>
                      <div className="bmm-table-actions">
                        <button
                          type="button"
                          className="bmm-btn bmm-btn-manage"
                          onClick={() => handleOpenManage(m)}
                          title="Open full meeting management desk"
                        >
                          Manage
                        </button>
                        {m.status !== 'Completed' && m.status !== 'Cancelled' && (
                          <>
                            <button
                              type="button"
                              className="bmm-btn-action-reschedule"
                              onClick={() => {
                                handleOpenManage(m);
                                setManageTab('reschedule');
                              }}
                              title="Reschedule meeting date & time"
                            >
                              Reschedule
                            </button>
                            <button
                              type="button"
                              className="bmm-btn-action-complete"
                              onClick={() => {
                                handleOpenManage(m);
                                setManageTab('outcome');
                                setOutcomeForm((prev) => ({ ...prev, markCompleted: true }));
                              }}
                              title="Record outcome and complete meeting"
                            >
                              Complete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── 5. Schedule Meeting Modal (Strictly per Master Prompt Section 5) ── */}
      {showScheduleModal && (
        <div className="bmm-modal-overlay" onClick={() => setShowScheduleModal(false)}>
          <div className="bmm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="bmm-modal-head">
              <h3 className="bmm-modal-title">
                <span>📅</span> Schedule Client or Discovery Meeting
              </h3>
              <button
                type="button"
                className="bmm-modal-close"
                onClick={() => setShowScheduleModal(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit}>
              <div className="bmm-modal-body">
                {conflictWarning && (
                  <div className="bmm-conflict-alert">
                    <strong>⚠️ Schedule Warning:</strong>
                    <span>{conflictWarning}</span>
                  </div>
                )}

                <div className="bmm-form-grid">
                  {/* Field 1: Meeting Title */}
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Meeting Title *</label>
                    <input
                      type="text"
                      className="bmm-form-input"
                      placeholder="e.g. Solution Architecture & Technical Discovery"
                      value={scheduleForm.title}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, title: e.target.value })}
                      required
                    />
                  </div>

                  {/* Field 2 & 3: Related Entity Type & Entity Record */}
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Related CRM Entity</label>
                    <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.4rem', fontSize: '0.8rem' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="entityType"
                          value="lead"
                          checked={scheduleForm.entityType === 'lead'}
                          onChange={() => setScheduleForm({ ...scheduleForm, entityType: 'lead' })}
                        />
                        Target Lead
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="entityType"
                          value="client"
                          checked={scheduleForm.entityType === 'client'}
                          onChange={() => setScheduleForm({ ...scheduleForm, entityType: 'client' })}
                        />
                        Existing Client
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="entityType"
                          value="none"
                          checked={scheduleForm.entityType === 'none'}
                          onChange={() => setScheduleForm({ ...scheduleForm, entityType: 'none', lead: '', client: '' })}
                        />
                        General / Internal Only
                      </label>
                    </div>

                    {scheduleForm.entityType === 'lead' && (
                      <select
                        className="bmm-form-select"
                        value={scheduleForm.lead}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, lead: e.target.value })}
                      >
                        <option value="">Select a prospective Lead...</option>
                        {leadsList.map((ld) => (
                          <option key={ld._id} value={ld._id}>
                            {ld.company || ld.name} ({ld.leadCode || 'LEAD'}) - {ld.contactPerson || ld.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {scheduleForm.entityType === 'client' && (
                      <select
                        className="bmm-form-select"
                        value={scheduleForm.client}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, client: e.target.value })}
                      >
                        <option value="">Select an active Client...</option>
                        {clientsList.map((cl) => (
                          <option key={cl._id} value={cl._id}>
                            {cl.company || cl.name} ({cl.email || ''})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Field 4: Related Deal / Opportunity (optional) */}
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Related Deal / Opportunity (Optional)</label>
                    <select
                      className="bmm-form-select"
                      value={scheduleForm.deal}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, deal: e.target.value })}
                    >
                      <option value="">None / Not Deal-Specific</option>
                      {dealsList.map((dl) => (
                        <option key={dl._id} value={dl._id}>
                          {dl.title} — Stage: {dl.stage || 'Pipeline'} {dl.value ? `(₹${dl.value.toLocaleString('en-IN')})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Field 5: Meeting Type */}
                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Meeting Type *</label>
                    <select
                      className="bmm-form-select"
                      value={scheduleForm.meetingType}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, meetingType: e.target.value })}
                    >
                      <option value="Discovery Call">Discovery Call</option>
                      <option value="Technical Demo">Technical Demo</option>
                      <option value="Architecture Review">Architecture Review</option>
                      <option value="Commercial Pitch">Commercial Pitch</option>
                      <option value="Requirement Gathering">Requirement Gathering</option>
                      <option value="Proposal Review">Proposal Review</option>
                      <option value="Negotiation">Negotiation</option>
                      <option value="Client Review">Client Review</option>
                      <option value="Project Kickoff">Project Kickoff</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  {/* Field 6 & 7: Meeting Date & Start/End Times */}
                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Meeting Date *</label>
                    <input
                      type="date"
                      className="bmm-form-input"
                      value={scheduleForm.date}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, date: e.target.value })}
                      required
                    />
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Start Time *</label>
                    <input
                      type="time"
                      className="bmm-form-input"
                      value={scheduleForm.startTime}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, startTime: e.target.value })}
                      required
                    />
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">End Time (Optional)</label>
                    <input
                      type="time"
                      className="bmm-form-input"
                      value={scheduleForm.endTime}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, endTime: e.target.value })}
                    />
                  </div>

                  {/* Field 8: Timezone */}
                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Timezone</label>
                    <select
                      className="bmm-form-select"
                      value={scheduleForm.timezone}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, timezone: e.target.value })}
                    >
                      <option value="Asia/Kolkata">Asia/Kolkata (IST - UTC+5:30)</option>
                      <option value="UTC">UTC (Universal Coordinated Time)</option>
                      <option value="America/New_York">America/New_York (EST)</option>
                      <option value="Europe/London">Europe/London (GMT)</option>
                      <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                      <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                    </select>
                  </div>

                  {/* Field 9: Meeting Mode */}
                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Meeting Platform / Mode</label>
                    <select
                      className="bmm-form-select"
                      value={scheduleForm.meetingMode}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, meetingMode: e.target.value })}
                    >
                      <option value="Google Meet">Google Meet</option>
                      <option value="Zoom">Zoom</option>
                      <option value="Microsoft Teams">Microsoft Teams</option>
                      <option value="Office">Office In-Person</option>
                      <option value="Client Site">Client Site</option>
                      <option value="Phone">Phone Call</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  {/* Field 10: Location or Meeting Link */}
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">
                      {scheduleForm.meetingMode === 'Office' || scheduleForm.meetingMode === 'Client Site'
                        ? 'Location / Address'
                        : 'Video Call Link / URL'}
                    </label>
                    <input
                      type={scheduleForm.meetingMode === 'Office' || scheduleForm.meetingMode === 'Client Site' ? 'text' : 'url'}
                      className="bmm-form-input"
                      placeholder={
                        scheduleForm.meetingMode === 'Office'
                          ? 'Asha SM Technologies Conference Room A'
                          : 'https://meet.google.com/xyz-abc'
                      }
                      value={scheduleForm.meetingLink || scheduleForm.location}
                      onChange={(e) =>
                        setScheduleForm({
                          ...scheduleForm,
                          meetingLink: e.target.value,
                          location: e.target.value,
                        })
                      }
                    />
                  </div>

                  {/* Field 11: Meeting Owner / Host */}
                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Meeting Owner / Host *</label>
                    <select
                      className="bmm-form-select"
                      value={scheduleForm.assignedTo}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, assignedTo: e.target.value })}
                      required
                    >
                      <option value="">Select Staff Host...</option>
                      {employeesList.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName || ''} ({emp.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Field 15 & 16: Priority and Reminder */}
                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Priority</label>
                    <select
                      className="bmm-form-select"
                      value={scheduleForm.priority}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, priority: e.target.value })}
                    >
                      <option value="Normal">Normal</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Reminder Notification</label>
                    <select
                      className="bmm-form-select"
                      value={scheduleForm.reminderMinutes}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, reminderMinutes: Number(e.target.value) })}
                    >
                      <option value={15}>15 minutes before</option>
                      <option value={30}>30 minutes before</option>
                      <option value={60}>1 hour before</option>
                      <option value={1440}>1 day before</option>
                      <option value={0}>No reminder</option>
                    </select>
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Duration (Minutes)</label>
                    <input
                      type="number"
                      className="bmm-form-input"
                      value={scheduleForm.durationMinutes}
                      min={10}
                      max={480}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, durationMinutes: e.target.value })}
                    />
                  </div>

                  {/* Field 12: Internal Attendees */}
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Internal Attendees (Team Members)</label>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', maxHeight: '90px', overflowY: 'auto', padding: '0.4rem', border: '1px solid #cbd5e1', borderRadius: '7px', background: '#f8fafc' }}>
                      {employeesList.map((emp) => {
                        const isSelected = scheduleForm.participants.includes(emp._id);
                        return (
                          <label
                            key={emp._id}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.2rem 0.45rem',
                              background: isSelected ? '#dbeafe' : '#ffffff',
                              border: isSelected ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                              borderRadius: '5px',
                              fontSize: '0.74rem',
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setScheduleForm((prev) => ({ ...prev, participants: [...prev.participants, emp._id] }));
                                } else {
                                  setScheduleForm((prev) => ({ ...prev, participants: prev.participants.filter((p) => p !== emp._id) }));
                                }
                              }}
                            />
                            {emp.firstName} {emp.lastName || ''}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Field 13: External Attendees */}
                  <div className="bmm-form-group">
                    <label className="bmm-form-label">External Contact Name</label>
                    <input
                      type="text"
                      className="bmm-form-input"
                      placeholder="e.g. John Smith (CTO)"
                      value={scheduleForm.externalContactName}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, externalContactName: e.target.value })}
                    />
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">External Email</label>
                    <input
                      type="email"
                      className="bmm-form-input"
                      placeholder="client@enterprise.com"
                      value={scheduleForm.externalContactEmail}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, externalContactEmail: e.target.value })}
                    />
                  </div>

                  {/* Field 14: Agenda */}
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Meeting Agenda & Objectives</label>
                    <textarea
                      rows={2}
                      className="bmm-form-textarea"
                      placeholder="Key objectives, deliverables to discuss, commercial questions..."
                      value={scheduleForm.agenda}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, agenda: e.target.value })}
                    />
                  </div>

                  {/* Field 17: Preparation Notes */}
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Internal Preparation Notes</label>
                    <textarea
                      rows={2}
                      className="bmm-form-textarea"
                      placeholder="Internal team notes, technical prerequisites, pitch guidance..."
                      value={scheduleForm.preparationNotes}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, preparationNotes: e.target.value })}
                    />
                  </div>

                  {/* Field 18: Optional Next Follow-up Date and Description */}
                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Next Follow-up Date (Optional)</label>
                    <input
                      type="datetime-local"
                      className="bmm-form-input"
                      value={scheduleForm.nextFollowUpDate}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, nextFollowUpDate: e.target.value })}
                    />
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Follow-up Instructions (Optional)</label>
                    <input
                      type="text"
                      className="bmm-form-input"
                      placeholder="e.g. Call client to verify revised quotation"
                      value={scheduleForm.followUpNotes}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, followUpNotes: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="bmm-modal-foot">
                <button
                  type="button"
                  className="bmm-btn bmm-btn-secondary"
                  onClick={() => setShowScheduleModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bmm-btn bmm-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving to Atlas...' : 'Schedule & Sync Meeting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 6. Comprehensive Meeting Management Drawer (Strictly per Master Prompt Section 6) ── */}
      {manageMeeting && (
        <div className="bmm-modal-overlay" onClick={() => setManageMeeting(null)}>
          <div className="bmm-drawer-card" onClick={(e) => e.stopPropagation()}>
            {/* Drawer Head */}
            <div className="bmm-modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <span className={`bmm-badge ${getStatusBadgeClass(manageMeeting.status)}`}>
                  {manageMeeting.status}
                </span>
                <span className={`bmm-priority-badge ${getPriorityBadgeClass(manageMeeting.priority)}`}>
                  {manageMeeting.priority || 'Normal'}
                </span>
                <h3 className="bmm-modal-title" style={{ margin: 0 }}>
                  {manageMeeting.title}
                </h3>
              </div>
              <button
                type="button"
                className="bmm-modal-close"
                onClick={() => setManageMeeting(null)}
              >
                ✕
              </button>
            </div>

            {/* Complete Operation Tabs Navigation */}
            <div className="bmm-drawer-tabs">
              <button
                type="button"
                className={`bmm-drawer-tab ${manageTab === 'overview' ? 'active' : ''}`}
                onClick={() => setManageTab('overview')}
              >
                <span>🔍</span> View Details
              </button>
              <button
                type="button"
                className={`bmm-drawer-tab ${manageTab === 'edit' ? 'active' : ''}`}
                onClick={() => setManageTab('edit')}
              >
                <span>✏️</span> Edit Meeting
              </button>
              <button
                type="button"
                className={`bmm-drawer-tab ${manageTab === 'reschedule' ? 'active' : ''}`}
                onClick={() => setManageTab('reschedule')}
              >
                <span>📅</span> Reschedule
              </button>
              <button
                type="button"
                className={`bmm-drawer-tab ${manageTab === 'outcome' ? 'active' : ''}`}
                onClick={() => {
                  setManageTab('outcome');
                  setOutcomeForm((prev) => ({ ...prev, markCompleted: true }));
                }}
              >
                <span>✓</span> Mark Completed
              </button>
              <button
                type="button"
                className={`bmm-drawer-tab ${manageTab === 'noshow' ? 'active' : ''}`}
                onClick={() => setManageTab('noshow')}
              >
                <span>⚠️</span> Mark No-show
              </button>
              <button
                type="button"
                className={`bmm-drawer-tab ${manageTab === 'cancel' ? 'active' : ''}`}
                onClick={() => setManageTab('cancel')}
              >
                <span>✕</span> Cancel
              </button>
              <button
                type="button"
                className={`bmm-drawer-tab ${manageTab === 'assign' ? 'active' : ''}`}
                onClick={() => setManageTab('assign')}
              >
                <span>👤</span> Reassign
              </button>
              <button
                type="button"
                className={`bmm-drawer-tab ${manageTab === 'followup' ? 'active' : ''}`}
                onClick={() => setManageTab('followup')}
              >
                <span>⏰</span> Follow-up
              </button>
              <button
                type="button"
                className={`bmm-drawer-tab ${manageTab === 'delete' ? 'active' : ''}`}
                style={{ color: '#dc2626' }}
                onClick={() => setManageTab('delete')}
              >
                <span>🗑️</span> Delete
              </button>
              <button
                type="button"
                className="bmm-drawer-tab"
                onClick={() => handleCopyDetails(manageMeeting)}
                title="Copy formatted meeting details"
              >
                <span>📋</span> Copy Details
              </button>
            </div>

            {/* Active Tab Panel */}
            <div className="bmm-modal-body">
              {/* OPERATION TAB A: VIEW DETAILS */}
              {manageTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {/* Top Key Metadata Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                    <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <span className="bmm-form-label">Schedule & Time</span>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', marginTop: '0.2rem' }}>
                        {formatDateTime(manageMeeting.startAt)}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                        Duration: {manageMeeting.endAt ? `${Math.round((new Date(manageMeeting.endAt) - new Date(manageMeeting.startAt)) / 60000)} mins` : '45 mins'} ({manageMeeting.timezone || 'Asia/Kolkata'})
                      </div>
                    </div>

                    <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <span className="bmm-form-label">Platform & Mode</span>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', marginTop: '0.2rem' }}>
                        {manageMeeting.meetingMode || 'Google Meet'}
                      </div>
                      {manageMeeting.meetingLink ? (
                        <a href={manageMeeting.meetingLink} target="_blank" rel="noreferrer" className="bmm-link-btn" style={{ marginTop: '0.25rem' }}>
                          <span>🔗</span> Open Meeting URL ↗
                        </a>
                      ) : (
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{manageMeeting.location || 'Online Call'}</div>
                      )}
                    </div>

                    <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <span className="bmm-form-label">Host / Meeting Owner</span>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', marginTop: '0.2rem' }}>
                        {manageMeeting.assignedTo?.firstName
                          ? `${manageMeeting.assignedTo.firstName} ${manageMeeting.assignedTo.lastName || ''}`.trim()
                          : manageMeeting.assignedTo?.email || 'Unassigned'}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                        {manageMeeting.assignedTo?.email || ''}
                      </div>
                    </div>

                    <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <span className="bmm-form-label">Related CRM Entity</span>
                      {manageMeeting.client ? (
                        <div>
                          <span className="bmm-entity-pill bmm-entity-client">🏢 Client</span>
                          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0369a1', marginTop: '0.2rem' }}>
                            {manageMeeting.client.company || manageMeeting.client.name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{manageMeeting.client.email || ''}</div>
                        </div>
                      ) : manageMeeting.lead ? (
                        <div>
                          <span className="bmm-entity-pill bmm-entity-lead">🎯 Lead ({manageMeeting.lead.leadCode || 'BD'})</span>
                          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#b45309', marginTop: '0.2rem' }}>
                            {manageMeeting.lead.company || manageMeeting.lead.name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Contact: {manageMeeting.lead.contactPerson || '—'}</div>
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.2rem' }}>General BD Session</div>
                      )}
                    </div>
                  </div>

                  {/* Agenda & Preparation Notes */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.75rem' }}>
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', padding: '0.85rem 1rem', borderRadius: '8px' }}>
                      <span className="bmm-form-label">Meeting Agenda</span>
                      <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.825rem', color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                        {manageMeeting.agenda || 'No explicit agenda recorded.'}
                      </p>
                    </div>

                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', padding: '0.85rem 1rem', borderRadius: '8px' }}>
                      <span className="bmm-form-label">Internal Preparation Notes</span>
                      <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.825rem', color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                        {manageMeeting.preparationNotes || 'No internal prep notes recorded.'}
                      </p>
                    </div>
                  </div>

                  {/* Outcome & Minutes (if logged) */}
                  {(manageMeeting.outcome || manageMeeting.minutes) && (
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '0.85rem 1rem', borderRadius: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span className="bmm-form-label" style={{ color: '#166534' }}>Meeting Outcome</span>
                        <strong style={{ color: '#15803d', fontSize: '0.85rem' }}>{manageMeeting.outcome}</strong>
                      </div>
                      {manageMeeting.minutes && (
                        <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: '#14532d' }}>
                          <strong>Discussion Summary:</strong>
                          <p style={{ margin: '0.2rem 0 0 0', whiteSpace: 'pre-wrap' }}>{manageMeeting.minutes}</p>
                        </div>
                      )}
                      {manageMeeting.decisions && (
                        <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: '#14532d' }}>
                          <strong>Decisions Taken:</strong> {manageMeeting.decisions}
                        </div>
                      )}
                      {manageMeeting.clientFeedback && (
                        <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: '#14532d' }}>
                          <strong>Client Feedback:</strong> {manageMeeting.clientFeedback}
                        </div>
                      )}
                      {manageMeeting.agreedNextSteps && (
                        <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: '#14532d' }}>
                          <strong>Agreed Next Steps:</strong> {manageMeeting.agreedNextSteps}
                        </div>
                      )}
                    </div>
                  )}

                  {/* No-show / Cancellation Reason (if applicable) */}
                  {manageMeeting.status === 'No-show' && manageMeeting.noShowReason && (
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '0.85rem 1rem', borderRadius: '8px', color: '#991b1b' }}>
                      <span className="bmm-form-label" style={{ color: '#991b1b' }}>No-show Notice</span>
                      <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.825rem' }}>{manageMeeting.noShowReason}</p>
                    </div>
                  )}

                  {manageMeeting.status === 'Cancelled' && manageMeeting.cancellationReason && (
                    <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: '0.85rem 1rem', borderRadius: '8px', color: '#475569' }}>
                      <span className="bmm-form-label">Cancellation Reason</span>
                      <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.825rem' }}>{manageMeeting.cancellationReason}</p>
                    </div>
                  )}

                  {/* Action Items List */}
                  {Array.isArray(manageMeeting.actionItems) && manageMeeting.actionItems.length > 0 && (
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', padding: '0.85rem 1rem', borderRadius: '8px' }}>
                      <span className="bmm-form-label">Action Items ({manageMeeting.actionItems.length})</span>
                      <ul style={{ margin: '0.4rem 0 0 0', paddingLeft: '1.25rem', fontSize: '0.8rem', color: '#334155' }}>
                        {manageMeeting.actionItems.map((ai, i) => (
                          <li key={i} style={{ marginBottom: '0.25rem' }}>
                            <strong>{ai.task}</strong>
                            {ai.ownerName && <span> — Assigned to {ai.ownerName}</span>}
                            {ai.dueDate && <span> (Due: {formatDateOnly(ai.dueDate)})</span>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Audit & Activity Timeline History */}
                  <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', padding: '0.85rem 1rem', borderRadius: '8px' }}>
                    <span className="bmm-form-label">Activity & Lifecycle History</span>
                    <div className="bmm-timeline" style={{ marginTop: '0.4rem' }}>
                      {Array.isArray(manageMeeting.history) && manageMeeting.history.length > 0 ? (
                        manageMeeting.history.map((h, i) => (
                          <div key={i} className="bmm-timeline-item">
                            <span className="bmm-timeline-time">{formatDateTime(h.timestamp)}</span>
                            <span className="bmm-timeline-content">
                              <strong>{h.action}</strong>: {h.details || ''}
                              {h.performedByName && <span style={{ color: '#64748b' }}> by {h.performedByName}</span>}
                            </span>
                          </div>
                        ))
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                          Created on {formatDateTime(manageMeeting.createdAt)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* OPERATION TAB B: EDIT MEETING */}
              {manageTab === 'edit' && (
                <form onSubmit={handleEditSubmit} className="bmm-form-grid">
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Meeting Title *</label>
                    <input
                      type="text"
                      className="bmm-form-input"
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                      required
                    />
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Meeting Type</label>
                    <select
                      className="bmm-form-select"
                      value={editForm.meetingType}
                      onChange={(e) => setEditForm({ ...editForm, meetingType: e.target.value })}
                    >
                      <option value="Discovery Call">Discovery Call</option>
                      <option value="Technical Demo">Technical Demo</option>
                      <option value="Architecture Review">Architecture Review</option>
                      <option value="Commercial Pitch">Commercial Pitch</option>
                      <option value="Requirement Gathering">Requirement Gathering</option>
                      <option value="Proposal Review">Proposal Review</option>
                      <option value="Negotiation">Negotiation</option>
                      <option value="Client Review">Client Review</option>
                      <option value="Project Kickoff">Project Kickoff</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Priority</label>
                    <select
                      className="bmm-form-select"
                      value={editForm.priority}
                      onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                    >
                      <option value="Normal">Normal</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Meeting Mode</label>
                    <select
                      className="bmm-form-select"
                      value={editForm.meetingMode}
                      onChange={(e) => setEditForm({ ...editForm, meetingMode: e.target.value })}
                    >
                      <option value="Google Meet">Google Meet</option>
                      <option value="Zoom">Zoom</option>
                      <option value="Microsoft Teams">Microsoft Teams</option>
                      <option value="Office">Office In-Person</option>
                      <option value="Client Site">Client Site</option>
                      <option value="Phone">Phone Call</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Meeting Link / Location</label>
                    <input
                      type="text"
                      className="bmm-form-input"
                      value={editForm.meetingLink || editForm.location || ''}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          meetingLink: e.target.value,
                          location: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Agenda</label>
                    <textarea
                      rows={2}
                      className="bmm-form-textarea"
                      value={editForm.agenda}
                      onChange={(e) => setEditForm({ ...editForm, agenda: e.target.value })}
                    />
                  </div>

                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Preparation Notes</label>
                    <textarea
                      rows={2}
                      className="bmm-form-textarea"
                      value={editForm.preparationNotes}
                      onChange={(e) => setEditForm({ ...editForm, preparationNotes: e.target.value })}
                    />
                  </div>

                  <div className="bmm-form-group col-span-2" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <button type="button" className="bmm-btn bmm-btn-secondary" onClick={() => setManageTab('overview')}>
                      Cancel
                    </button>
                    <button type="submit" className="bmm-btn bmm-btn-primary" disabled={submitting}>
                      {submitting ? 'Saving Changes...' : 'Save Updates to Atlas'}
                    </button>
                  </div>
                </form>
              )}

              {/* OPERATION TAB C: RESCHEDULE MEETING */}
              {manageTab === 'reschedule' && (
                <form onSubmit={handleRescheduleSubmit} className="bmm-form-grid">
                  <div className="bmm-form-group col-span-2">
                    <div style={{ background: '#f8fafc', padding: '0.65rem 0.85rem', borderRadius: '7px', fontSize: '0.8rem', color: '#475569' }}>
                      Current Schedule: <strong>{formatDateTime(manageMeeting.startAt)}</strong>
                    </div>
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">New Date & Start Time *</label>
                    <input
                      type="datetime-local"
                      className="bmm-form-input"
                      value={rescheduleForm.startAt}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, startAt: e.target.value })}
                      required
                    />
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Duration (Minutes)</label>
                    <input
                      type="number"
                      className="bmm-form-input"
                      value={rescheduleForm.durationMinutes}
                      min={10}
                      max={480}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, durationMinutes: e.target.value })}
                    />
                  </div>

                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Reason for Rescheduling *</label>
                    <input
                      type="text"
                      className="bmm-form-input"
                      placeholder="e.g. Client requested 24-hour postponement due to budget review"
                      value={rescheduleForm.reason}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, reason: e.target.value })}
                      required
                    />
                  </div>

                  <div className="bmm-form-group col-span-2" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <button type="button" className="bmm-btn bmm-btn-secondary" onClick={() => setManageTab('overview')}>
                      Cancel
                    </button>
                    <button type="submit" className="bmm-btn bmm-btn-primary" disabled={submitting}>
                      {submitting ? 'Rescheduling...' : 'Confirm Reschedule'}
                    </button>
                  </div>
                </form>
              )}

              {/* OPERATION TAB D: MARK COMPLETED & RECORD OUTCOME */}
              {manageTab === 'outcome' && (
                <form onSubmit={handleOutcomeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                    <div className="bmm-form-group">
                      <label className="bmm-form-label">Actual Completion Date/Time</label>
                      <input
                        type="datetime-local"
                        className="bmm-form-input"
                        value={outcomeForm.actualCompletionDate}
                        onChange={(e) => setOutcomeForm({ ...outcomeForm, actualCompletionDate: e.target.value })}
                      />
                    </div>

                    <div className="bmm-form-group">
                      <label className="bmm-form-label">Meeting Outcome *</label>
                      <select
                        className="bmm-form-select"
                        value={outcomeForm.outcome}
                        onChange={(e) => setOutcomeForm({ ...outcomeForm, outcome: e.target.value })}
                      >
                        <option value="Proposal Required">Proposal Required</option>
                        <option value="Quotation Required">Quotation Required</option>
                        <option value="Follow-up Call Required">Follow-up Call Required</option>
                        <option value="Technical Review Required">Technical Review Required</option>
                        <option value="Interested">Interested / Qualified</option>
                        <option value="Deal Won">Deal Won / Converted</option>
                        <option value="Not Interested">Not Interested / Disqualified</option>
                        <option value="Completed">Completed Successfully</option>
                      </select>
                    </div>
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Discussion Summary / Minutes</label>
                    <textarea
                      rows={3}
                      className="bmm-form-textarea"
                      placeholder="Comprehensive meeting minutes, topics discussed, client reactions..."
                      value={outcomeForm.minutes}
                      onChange={(e) => setOutcomeForm({ ...outcomeForm, minutes: e.target.value })}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                    <div className="bmm-form-group">
                      <label className="bmm-form-label">Decisions Taken</label>
                      <input
                        type="text"
                        className="bmm-form-input"
                        placeholder="Agreed technology stack, budget signoff..."
                        value={outcomeForm.decisions}
                        onChange={(e) => setOutcomeForm({ ...outcomeForm, decisions: e.target.value })}
                      />
                    </div>

                    <div className="bmm-form-group">
                      <label className="bmm-form-label">Client Feedback</label>
                      <input
                        type="text"
                        className="bmm-form-input"
                        placeholder="Prospect's comments on our proposal/demo..."
                        value={outcomeForm.clientFeedback}
                        onChange={(e) => setOutcomeForm({ ...outcomeForm, clientFeedback: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Agreed Next Steps</label>
                    <input
                      type="text"
                      className="bmm-form-input"
                      placeholder="e.g. Deliver revised quotation by Thursday 4 PM"
                      value={outcomeForm.agreedNextSteps}
                      onChange={(e) => setOutcomeForm({ ...outcomeForm, agreedNextSteps: e.target.value })}
                    />
                  </div>

                  {/* Action items list */}
                  <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                      <span className="bmm-form-label">Action Items ({outcomeForm.actionItems.length})</span>
                      <button
                        type="button"
                        className="bmm-btn bmm-btn-secondary bmm-btn-sm"
                        onClick={addActionItem}
                      >
                        + Add Action Item
                      </button>
                    </div>
                    {outcomeForm.actionItems.map((ai, i) => (
                      <div key={i} style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.4rem', alignItems: 'center' }}>
                        <input
                          type="text"
                          className="bmm-form-input"
                          style={{ flex: 2 }}
                          placeholder="Task description"
                          value={ai.task}
                          onChange={(e) => updateActionItem(i, 'task', e.target.value)}
                        />
                        <input
                          type="text"
                          className="bmm-form-input"
                          style={{ flex: 1 }}
                          placeholder="Owner name"
                          value={ai.ownerName}
                          onChange={(e) => updateActionItem(i, 'ownerName', e.target.value)}
                        />
                        <input
                          type="date"
                          className="bmm-form-input"
                          style={{ flex: 1 }}
                          value={ai.dueDate ? new Date(ai.dueDate).toISOString().slice(0, 10) : ''}
                          onChange={(e) => updateActionItem(i, 'dueDate', e.target.value)}
                        />
                        <button
                          type="button"
                          className="bmm-btn bmm-btn-danger bmm-btn-sm"
                          onClick={() => removeActionItem(i)}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Next Follow-up sync & Completion checkbox */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                    <div className="bmm-form-group">
                      <label className="bmm-form-label">Link Follow-up Date (Auto-sync to CRM)</label>
                      <input
                        type="datetime-local"
                        className="bmm-form-input"
                        value={outcomeForm.nextFollowUpDate}
                        onChange={(e) => setOutcomeForm({ ...outcomeForm, nextFollowUpDate: e.target.value })}
                      />
                    </div>

                    <div className="bmm-form-group" style={{ justifyContent: 'center' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.825rem', marginTop: '1.2rem' }}>
                        <input
                          type="checkbox"
                          checked={outcomeForm.markCompleted}
                          onChange={(e) => setOutcomeForm({ ...outcomeForm, markCompleted: e.target.checked })}
                        />
                        <strong>Mark Status as Completed</strong>
                      </label>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <button type="button" className="bmm-btn bmm-btn-secondary" onClick={() => setManageTab('overview')}>
                      Cancel
                    </button>
                    <button type="submit" className="bmm-btn bmm-btn-success" disabled={submitting}>
                      {submitting ? 'Saving Outcome...' : 'Save Outcome & Sync Activity'}
                    </button>
                  </div>
                </form>
              )}

              {/* OPERATION TAB E: MARK NO-SHOW / MISSED */}
              {manageTab === 'noshow' && (
                <form onSubmit={handleNoShowSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '0.75rem 1rem', borderRadius: '8px', color: '#991b1b', fontSize: '0.825rem' }}>
                    ⚠️ Marking as No-show keeps the record distinct from cancellation and records an audit log in CRM. You can reschedule this meeting at any time.
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Missed / No-show Reason *</label>
                    <textarea
                      rows={3}
                      className="bmm-form-textarea"
                      placeholder="e.g. Client attendee did not answer the Google Meet call or phone"
                      value={noShowReason}
                      onChange={(e) => setNoShowReason(e.target.value)}
                      required
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="bmm-btn bmm-btn-secondary" onClick={() => setManageTab('overview')}>
                      Back
                    </button>
                    <button type="submit" className="bmm-btn bmm-btn-danger-solid" disabled={submitting}>
                      {submitting ? 'Recording No-show...' : 'Confirm No-show'}
                    </button>
                  </div>
                </form>
              )}

              {/* OPERATION TAB F: CANCEL MEETING */}
              {manageTab === 'cancel' && (
                <form onSubmit={handleCancelSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '0.75rem 1rem', borderRadius: '8px', color: '#b91c1c', fontSize: '0.825rem' }}>
                    ⚠️ Cancelling updates the meeting status to Cancelled and preserves the audit trail in CRM. It will not silently delete the record.
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Cancellation Reason *</label>
                    <textarea
                      rows={3}
                      className="bmm-form-textarea"
                      placeholder="e.g. Prospect indefinitely delayed requirement discovery"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      required
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="bmm-btn bmm-btn-secondary" onClick={() => setManageTab('overview')}>
                      Back
                    </button>
                    <button type="submit" className="bmm-btn bmm-btn-danger-solid" disabled={submitting}>
                      {submitting ? 'Cancelling...' : 'Confirm Cancellation'}
                    </button>
                  </div>
                </form>
              )}

              {/* OPERATION TAB G: REASSIGN HOST */}
              {manageTab === 'assign' && (
                <form onSubmit={handleAssignSubmit} className="bmm-form-grid">
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Meeting Host / Owner *</label>
                    <select
                      className="bmm-form-select"
                      value={assignForm.assignedTo}
                      onChange={(e) => setAssignForm({ ...assignForm, assignedTo: e.target.value })}
                      required
                    >
                      <option value="">Select Host...</option>
                      {employeesList.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName || ''} ({emp.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="bmm-form-group col-span-2" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <button type="button" className="bmm-btn bmm-btn-secondary" onClick={() => setManageTab('overview')}>
                      Cancel
                    </button>
                    <button type="submit" className="bmm-btn bmm-btn-primary" disabled={submitting}>
                      {submitting ? 'Updating...' : 'Update Host Assignment'}
                    </button>
                  </div>
                </form>
              )}

              {/* OPERATION TAB H: ADD FOLLOW-UP */}
              {manageTab === 'followup' && (
                <form onSubmit={handleFollowUpSubmit} className="bmm-form-grid">
                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Follow-up Activity Title *</label>
                    <input
                      type="text"
                      className="bmm-form-input"
                      value={followUpForm.title}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, title: e.target.value })}
                      required
                    />
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Follow-up Date & Time *</label>
                    <input
                      type="datetime-local"
                      className="bmm-form-input"
                      value={followUpForm.followUpDate}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, followUpDate: e.target.value })}
                      required
                    />
                  </div>

                  <div className="bmm-form-group">
                    <label className="bmm-form-label">Priority</label>
                    <select
                      className="bmm-form-select"
                      value={followUpForm.priority}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, priority: e.target.value })}
                    >
                      <option value="Normal">Normal</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>

                  <div className="bmm-form-group col-span-2">
                    <label className="bmm-form-label">Follow-up Instructions</label>
                    <textarea
                      rows={2}
                      className="bmm-form-textarea"
                      placeholder="Notes on what to follow up with the client..."
                      value={followUpForm.notes}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, notes: e.target.value })}
                    />
                  </div>

                  <div className="bmm-form-group col-span-2" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <button type="button" className="bmm-btn bmm-btn-secondary" onClick={() => setManageTab('overview')}>
                      Cancel
                    </button>
                    <button type="submit" className="bmm-btn bmm-btn-primary" disabled={submitting}>
                      {submitting ? 'Creating...' : 'Create CRM Follow-up'}
                    </button>
                  </div>
                </form>
              )}

              {/* OPERATION TAB I: DELETE / ARCHIVE MEETING */}
              {manageTab === 'delete' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '1rem', borderRadius: '8px', color: '#b91c1c' }}>
                    <h4 style={{ margin: '0 0 0.4rem 0', fontSize: '0.95rem' }}>Delete Meeting Record</h4>
                    <p style={{ margin: 0, fontSize: '0.825rem', lineHeight: 1.4 }}>
                      Are you sure you want to delete <strong>{manageMeeting.title}</strong>?
                      Archiving keeps an audit record in MongoDB Atlas, while permanent delete wipes it. Linked Clients, Leads, and Deals will NOT be deleted.
                    </p>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
                    <button type="button" className="bmm-btn bmm-btn-secondary" onClick={() => setManageTab('overview')}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="bmm-btn bmm-btn-danger"
                      onClick={() => handleDeleteSubmit(false)}
                      disabled={submitting}
                    >
                      Archive Meeting
                    </button>
                    <button
                      type="button"
                      className="bmm-btn bmm-btn-danger-solid"
                      onClick={() => handleDeleteSubmit(true)}
                      disabled={submitting}
                    >
                      Permanently Delete
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Foot */}
            <div className="bmm-modal-foot">
              <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                Atlas Meeting ID: {manageMeeting._id}
              </span>
              <button
                type="button"
                className="bmm-btn bmm-btn-secondary"
                onClick={() => setManageMeeting(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
