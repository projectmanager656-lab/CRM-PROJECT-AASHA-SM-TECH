import React, { useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppContext } from '../../../../context/AppContext';
import apiClient from '../../../../services/apiClient';
import UserLayout from '../users/components/UserLayout';
import './BusinessDevelopment.css';

// Master components for all 14 BD workspace items
import Leads from '../users/Leads/Leads';
import Clients from '../users/Clients/Clients';
import BDActivitiesMaster from './BDActivitiesMaster';
import BDMeetingsMaster from './BDMeetingsMaster';
import BDCommercialDocumentsMaster from './BDCommercialDocumentsMaster';
import BDDealsMaster from './BDDealsMaster';
import BDHandoverMaster from './BDHandoverMaster';
import Projects from '../users/Projects/Projects';
import Tasks from '../users/Tasks/Tasks';
import Targets from '../users/Targets/Targets';
import BDPricingMatrixMaster from './BDPricingMatrixMaster';
import BDReportsAnalyticsMaster from './BDReportsAnalyticsMaster';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const formatShortINR = (val) => {
  if (val === null || val === undefined || isNaN(val)) return '₹ 0';
  const num = Number(val);
  if (num >= 10000000) return `₹ ${(num / 10000000).toFixed(1)}Cr`;
  if (num >= 100000) return `₹ ${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹ ${(num / 1000).toFixed(1)}K`;
  return `₹ ${num}`;
};

const formatDate = (val) =>
  val
    ? new Date(val).toLocaleDateString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    : 'N/A';

function TypewriterGreeting({ userName, ready = true, initialDone = false, onComplete }) {
  const fullText = userName ? `Welcome back, ${userName}! 👋` : '';
  const chars = React.useMemo(() => Array.from(fullText), [fullText]);
  const [visibleCount, setVisibleCount] = useState(initialDone ? chars.length : 0);
  const [done, setDone] = useState(Boolean(initialDone));
  const completedRef = React.useRef(Boolean(initialDone));
  const onCompleteRef = React.useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (initialDone) {
      completedRef.current = true;
      setVisibleCount(chars.length);
      setDone(true);
      return;
    }
    if (!ready || !fullText || completedRef.current) return;

    setVisibleCount(0);
    setDone(false);
    let idx = 0;
    let stepTimer = null;

    const scheduleNext = (delay) => {
      stepTimer = setTimeout(() => {
        idx += 1;
        setVisibleCount(idx);
        if (idx >= chars.length) {
          completedRef.current = true;
          setDone(true);
          onCompleteRef.current?.();
        } else {
          scheduleNext(70);
        }
      }, delay);
    };

    // Pause briefly with cleared text + blinking cursor so typing start is clearly visible
    scheduleNext(180);

    return () => {
      if (stepTimer) clearTimeout(stepTimer);
    };
  }, [ready, fullText, chars]);

  return (
    <span className="bd-typewriter-text" aria-label={fullText || 'Welcome back'}>
      {chars.slice(0, visibleCount).join('')}
      <span className={`bd-typewriter-cursor ${done ? 'is-idle' : ''}`} aria-hidden="true" />
    </span>
  );
}

function CountUpMetric({ value = 0, formatter }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const prevTargetRef = React.useRef(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplay(target);
      prevTargetRef.current = target;
      return;
    }

    const startVal = prevTargetRef.current;
    prevTargetRef.current = target;
    const duration = 520;
    let rafId = null;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(startVal + (target - startVal) * eased);
      setDisplay(current);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target]);

  return <>{formatter ? formatter(display) : display}</>;
}

export default function BusinessDevelopmentDashboard() {
  const { user } = useContext(AppContext) || {};
  const navigate = useNavigate();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const activeTab = queryParams.get('tab') || 'dashboard';

  const [metrics, setMetrics] = useState(null);
  const [teamOverview, setTeamOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [error, setError] = useState('');
  const hasCompletedTypingRef = React.useRef(false);

  const userDisplayName = React.useMemo(() => {
    const full = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
    return full || user?.name || (user?.email ? user.email.split('@')[0] : '');
  }, [user?.firstName, user?.lastName, user?.name, user?.email]);

  const handleTypingComplete = React.useCallback(() => {
    hasCompletedTypingRef.current = true;
  }, []);

  // Date period filtering state
  const [selectedPeriod, setSelectedPeriod] = useState('this_month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [lastRefreshedAt, setLastRefreshedAt] = useState(new Date());
  const [showAllKpis, setShowAllKpis] = useState(false);

  // Follow-ups queue state
  const [followUpTab, setFollowUpTab] = useState('today');
  const [followUpsList, setFollowUpsList] = useState([]);
  const [followUpsLoading, setFollowUpsLoading] = useState(false);

  // Follow-up actions modal state
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [selectedFollowUpForComplete, setSelectedFollowUpForComplete] = useState(null);
  const [completeForm, setCompleteForm] = useState({ outcome: 'Connected', notes: '' });

  const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);
  const [selectedFollowUpForReschedule, setSelectedFollowUpForReschedule] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    rescheduledToDate: '',
    rescheduledToTime: '',
    notes: '',
  });

  // Toast feedback
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('success');

  const showToast = (msg, type = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(''), 4500);
  };

  // Modals state
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [isTargetModalOpen, setIsTargetModalOpen] = useState(false);
  const [isServicesModalOpen, setIsServicesModalOpen] = useState(false);

  // Form states
  const [leadForm, setLeadForm] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    source: 'Website',
    priority: 'Medium',
    estimatedValue: '',
    requirement: '',
    notes: '',
  });
  const [meetingForm, setMeetingForm] = useState({
    title: '',
    startAt: '',
    location: 'Google Meet',
    meetingLink: '',
    requirementsDiscussed: '',
    lead: '',
  });
  const [activityForm, setActivityForm] = useState({
    type: 'Call',
    title: '',
    notes: '',
    outcome: 'Connected',
    nextAction: '',
    nextFollowUpDate: '',
    lead: '',
  });
  const [targetForm, setTargetForm] = useState({
    leadTarget: 0,
    meetingTarget: 0,
    proposalTarget: 0,
    wonDealTarget: 0,
    revenueTarget: 0,
  });

  const [servicesList, setServicesList] = useState([]);
  const [leadsList, setLeadsList] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Navigation within the Leads & Sales Hub
  const goToTab = (tab, extra = '') => {
    navigate(`/dashboard/business-development?tab=${tab}${extra ? `&${extra}` : ''}`);
  };

  // Fetch follow-ups for specific queue
  const loadFollowUps = async (queueKey) => {
    setFollowUpsLoading(true);
    try {
      const res = await apiClient.get('/bd/follow-ups', {
        params: { range: queueKey },
      });
      setFollowUpsList(res.data.data || []);
    } catch (err) {
      console.error('Failed to load follow-ups queue:', err);
    } finally {
      setFollowUpsLoading(false);
    }
  };

  const loadData = async (period = selectedPeriod, start = customStartDate, end = customEndDate) => {
    setLoading(true);
    setError('');
    try {
      const params = { period };
      if (period === 'custom' && start && end) {
        params.startDate = start;
        params.endDate = end;
      }

      const [resMetrics, resLeads, resServices, resTeam] = await Promise.all([
        apiClient.get('/bd/dashboard/metrics', { params }),
        apiClient.get('/bd/leads'),
        apiClient.get('/bd/services'),
        apiClient.get('/bd/team/overview', { params: { period } }).catch(() => null),
      ]);

      setMetrics(resMetrics.data.data);
      setLeadsList(resLeads.data.data || []);
      setServicesList(resServices.data.data || []);
      setTeamOverview(resTeam?.data?.data || null);
      setLastRefreshedAt(new Date());

      if (resMetrics.data.data?.targets) {
        setTargetForm((prev) => ({
          ...prev,
          leadTarget: resMetrics.data.data.targets.leadTarget ?? 0,
          meetingTarget: resMetrics.data.data.targets.meetingTarget ?? 0,
          revenueTarget: resMetrics.data.data.targets.revenueTarget ?? 0,
          wonDealTarget: resMetrics.data.data.targets.wonDealTarget ?? 0,
          proposalTarget: resMetrics.data.data.targets.proposalTarget ?? 0,
        }));
      }

      // Also refresh the follow-up list
      await loadFollowUps(followUpTab);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load BD dashboard metrics');
    } finally {
      setLoading(false);
      setInitialLoaded(true);
    }
  };

  useEffect(() => {
    loadData(selectedPeriod, customStartDate, customEndDate);
  }, []);

  useEffect(() => {
    if (activeTab === 'dashboard') {
      loadFollowUps(followUpTab);
    }
  }, [followUpTab, activeTab]);

  const handlePeriodChange = (newPeriod) => {
    setSelectedPeriod(newPeriod);
    if (newPeriod !== 'custom') {
      loadData(newPeriod);
    }
  };

  const handleApplyCustomDateRange = (e) => {
    e.preventDefault();
    if (!customStartDate || !customEndDate) {
      alert('Please select both start and end dates');
      return;
    }
    loadData('custom', customStartDate, customEndDate);
  };

  const handleCreateLead = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/bd/leads', leadForm);
      setIsLeadModalOpen(false);
      setLeadForm({
        name: '',
        company: '',
        email: '',
        phone: '',
        source: 'Website',
        priority: 'Medium',
        estimatedValue: '',
        requirement: '',
        notes: '',
      });
      showToast('New lead added to pipeline successfully');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create lead');
    } finally {
      setSubmitting(false);
    }
  };

  const handleScheduleMeeting = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/bd/meetings', meetingForm);
      setIsMeetingModalOpen(false);
      setMeetingForm({
        title: '',
        startAt: '',
        location: 'Google Meet',
        meetingLink: '',
        requirementsDiscussed: '',
        lead: '',
      });
      showToast('Meeting scheduled and synced with calendar');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to schedule meeting');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogActivity = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/bd/activities', activityForm);
      setIsActivityModalOpen(false);
      setActivityForm({
        type: 'Call',
        title: '',
        notes: '',
        outcome: 'Connected',
        nextAction: '',
        nextFollowUpDate: '',
        lead: '',
      });
      showToast('Activity logged successfully');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to log activity');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveTargets = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post('/bd/targets', targetForm);
      setIsTargetModalOpen(false);
      showToast('BD monthly targets saved successfully to Atlas');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save targets');
    } finally {
      setSubmitting(false);
    }
  };

  // Follow-up actions
  const handleOpenCompleteFollowUp = (item) => {
    setSelectedFollowUpForComplete(item);
    setCompleteForm({ outcome: 'Connected', notes: '' });
    setIsCompleteModalOpen(true);
  };

  const handleSubmitCompleteFollowUp = async (e) => {
    e.preventDefault();
    if (!selectedFollowUpForComplete) return;
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/follow-ups/${selectedFollowUpForComplete._id}`, {
        status: 'Completed',
        outcome: completeForm.outcome,
        notes: completeForm.notes,
      });
      setIsCompleteModalOpen(false);
      setSelectedFollowUpForComplete(null);
      showToast('Follow-up marked as Completed');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to complete follow-up');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenRescheduleFollowUp = (item) => {
    setSelectedFollowUpForReschedule(item);
    setRescheduleForm({
      rescheduledToDate: '',
      rescheduledToTime: item.rawItem?.followUpTime && item.rawItem.followUpTime !== 'Time not set' ? item.rawItem.followUpTime : '',
      notes: '',
    });
    setIsRescheduleModalOpen(true);
  };

  const handleSubmitRescheduleFollowUp = async (e) => {
    e.preventDefault();
    if (!selectedFollowUpForReschedule) return;
    if (!rescheduleForm.rescheduledToDate) {
      alert('Please select a new date');
      return;
    }
    setSubmitting(true);
    try {
      const scheduledIso = rescheduleForm.rescheduledToTime
        ? `${rescheduleForm.rescheduledToDate}T${rescheduleForm.rescheduledToTime}:00`
        : rescheduleForm.rescheduledToDate;
      await apiClient.patch(`/bd/follow-ups/${selectedFollowUpForReschedule._id}`, {
        status: 'Rescheduled',
        rescheduledTo: scheduledIso,
        notes: rescheduleForm.notes ? `Rescheduled: ${rescheduleForm.notes}` : 'Rescheduled from Follow-Up Action Desk',
      });
      setIsRescheduleModalOpen(false);
      setSelectedFollowUpForReschedule(null);
      showToast('Follow-up successfully rescheduled');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reschedule follow-up');
    } finally {
      setSubmitting(false);
    }
  };

  const kpis = metrics?.kpis || {};
  const funnel = metrics?.funnel || {};
  const funnelValues = metrics?.funnelValues || {};
  const targets = metrics?.targets || {};
  const recentLeads = metrics?.recentLeads || [];
  const recentDeals = metrics?.recentDeals || [];
  const recentActivities = metrics?.recentActivities || [];
  const sources = metrics?.sources || {};
  const lostReasons = metrics?.lostReasons || {};
  const periodSummary = metrics?.periodSummary || {};
  const trends = metrics?.trends || {};
  const conversionStats = metrics?.conversionStats || {};
  const todayFollowUpsList = metrics?.todayFollowUpsList || [];
  const overdueFollowUpsList = metrics?.overdueFollowUpsList || [];
  const quotationSummary = metrics?.quotationSummary || {};
  const topOpportunities = metrics?.topOpportunities || [];
  const activeLeads = metrics?.activeLeads || [];
  const monthlyTrend = metrics?.monthlyTrend || [];

  const getPageTitle = () => {
    switch (activeTab) {
      case 'leads': return 'Leads & Sales Management';
      case 'clients': return 'Client Relationship Management';
      case 'recommendations':
      case 'assistant': return 'Business Recommendations & AI Assistant';
      case 'activities': return 'Activities & Follow-ups';
      case 'meetings': return 'Client Meetings & Discussions';
      case 'commercial-documents':
      case 'proposals':
      case 'quotations': return 'Commercial Documents (Proposals & Quotations)';
      case 'deals': return 'Deals & Opportunities Pipeline';
      case 'handover': return 'Commercial Handover Management';
      case 'projects': return 'My Commercial Projects';
      case 'tasks': return 'My Business Development Tasks';
      case 'targets': return 'Sales Targets & Attainment';
      case 'pricing': return 'Pricing Matrix & Service Catalog';
      case 'reports': return 'Reports & Commercial Analytics';
      case 'dashboard':
      default: return 'Leads & Sales Dashboard';
    }
  };

  // Data helpers for genuine database records
  const displayedTodayFollowUps = (todayFollowUpsList.length > 0 ? todayFollowUpsList : followUpsList)
    .slice(0, 4)
    .map((act, idx) => ({
      id: act._id || String(idx + 1),
      leadName: act.lead?.company || act.lead?.name || act.client?.name || act.client?.company || 'Unnamed Lead',
      note: act.title || act.notes || act.purpose || 'Follow-up discussion',
      type: act.type || 'Call',
      time: act.followUpTime || 'Time not set',
      status: act.followUpStatus === 'Pending' ? 'Pending' : (act.followUpStatus || (act.status === 'Completed' ? 'Completed' : 'Pending')),
      phone: act.lead?.phone || act.client?.phone || '',
      email: act.lead?.email || act.client?.email || '',
      rawItem: act,
    }));

  let calculatedSourceItems = [];
  const sourceKeys = Object.keys(sources || {});
  if (sourceKeys.length > 0) {
    const totalSourceCount = sourceKeys.reduce((acc, k) => acc + (sources[k] || 0), 0);
    if (totalSourceCount > 0) {
      calculatedSourceItems = sourceKeys.slice(0, 6).map((k, idx) => {
        const count = sources[k] || 0;
        const pct = Math.round((count / totalSourceCount) * 100);
        const color = ['#3b82f6', '#06b6d4', '#8b5cf6', '#ec4899', '#f59e0b', '#94a3b8'][idx % 6];
        return { label: k, pct, count, color };
      });
    }
  }

  const totalLeadsCount = kpis.totalLeads || 0;
  const getClampedPct = (stageCount, total) => {
    if (!total || total <= 0 || !stageCount || stageCount <= 0) return 0;
    const pct = Math.round((stageCount / total) * 100);
    return Math.min(100, Math.max(0, pct));
  };

  const funnelTiers = [
    { name: 'Total Leads', count: totalLeadsCount, color: '#2563eb', width: `${totalLeadsCount > 0 ? 100 : 0}%` },
    { name: 'Contacted', count: funnel.contacted || 0, color: '#0284c7', width: `${getClampedPct(funnel.contacted, totalLeadsCount)}%` },
    { name: 'Qualified', count: funnel.qualified || 0, color: '#0d9488', width: `${getClampedPct(funnel.qualified, totalLeadsCount)}%` },
    { name: 'Proposal', count: funnel.proposal || 0, color: '#f59e0b', width: `${getClampedPct(funnel.proposal, totalLeadsCount)}%` },
    { name: 'Negotiation', count: funnel.negotiation || 0, color: '#ea580c', width: `${getClampedPct(funnel.negotiation, totalLeadsCount)}%` },
    { name: 'Won', count: funnel.won ?? kpis.wonDeals ?? 0, color: '#16a34a', width: `${getClampedPct(funnel.won ?? kpis.wonDeals, totalLeadsCount)}%` },
  ];

  const quotationStatuses = [
    { label: 'Draft', count: quotationSummary.Draft || 0, dot: '#1e40af' },
    { label: 'Sent', count: quotationSummary.Sent || 0, dot: '#0284c7' },
    { label: 'Viewed', count: quotationSummary.Viewed || 0, dot: '#3b82f6' },
    { label: 'Negotiation', count: quotationSummary.Negotiation || 0, dot: '#8b5cf6' },
    { label: 'Accepted', count: quotationSummary.Accepted || 0, dot: '#f59e0b' },
    { label: 'Rejected', count: quotationSummary.Rejected || 0, dot: '#ef4444' },
    { label: 'Expired', count: quotationSummary.Expired || 0, dot: '#94a3b8' },
  ];

  const displayedOpportunities = topOpportunities.length > 0
    ? topOpportunities.slice(0, 5).map((opp, idx) => {
      const stageVal = opp.status || opp.stage || 'Unspecified Stage';
      return {
        id: opp._id || String(idx + 1),
        name: opp.company || opp.name || opp.title || 'Untitled Opportunity',
        stage: stageVal,
        val: opp.estimatedValue || opp.value || opp.finalValue || 0,
        rankColor: '#ea580c',
        rankBg: '#ffedd5',
        stageBg: stageVal === 'Won' ? '#dcfce7' : stageVal === 'Negotiation' ? '#fff7ed' : '#fffbeb',
        stageColor: stageVal === 'Won' ? '#16a34a' : stageVal === 'Negotiation' ? '#ea580c' : '#d97706',
      };
    })
    : [];

  const displayedActiveLeads = activeLeads.length > 0
    ? activeLeads.slice(0, 5).map((ld, idx) => {
      let followUpStr = 'None';
      if (ld.nextFollowUp) {
        const d = new Date(ld.nextFollowUp);
        const isToday = d.toDateString() === new Date().toDateString();
        followUpStr = isToday ? (ld.nextFollowUpTime ? `Today, ${ld.nextFollowUpTime}` : 'Today (Time not set)') : formatDate(ld.nextFollowUp);
      }
      return {
        id: ld._id || String(idx + 1),
        name: ld.name || ld.company || 'Unnamed Lead',
        company: ld.company || ld.name || 'Unspecified Company',
        stage: ld.status || 'Unspecified',
        nextFollowUp: followUpStr,
        estValue: ld.estimatedValue || 0,
        priority: ld.priority || 'Unassigned',
      };
    })
    : (recentLeads.length > 0
      ? recentLeads.slice(0, 5).map((ld, idx) => ({
        id: ld._id || String(idx + 1),
        name: ld.name || ld.company || 'Unnamed Lead',
        company: ld.company || ld.name || 'Unspecified Company',
        stage: ld.status || 'Unspecified',
        nextFollowUp: ld.nextFollowUp ? formatDate(ld.nextFollowUp) : 'None',
        estValue: ld.estimatedValue || 0,
        priority: ld.priority || 'Unassigned',
      }))
      : []);

  const displayedOverdueItems = overdueFollowUpsList.length > 0
    ? overdueFollowUpsList.slice(0, 3).map((item, idx) => {
      let overdueText = 'Overdue';
      if (typeof item.daysOverdue === 'number' && item.daysOverdue > 0) {
        overdueText = `${item.daysOverdue} day${item.daysOverdue > 1 ? 's' : ''} overdue`;
      } else {
        const rawDate = item.followUpDate;
        if (rawDate) {
          const due = new Date(rawDate);
          if (!isNaN(due.getTime())) {
            const diffMs = Date.now() - due.getTime();
            const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
            if (diffDays > 0) {
              overdueText = `${diffDays} day${diffDays > 1 ? 's' : ''} overdue`;
            } else {
              overdueText = 'Due today';
            }
          }
        }
      }
      return {
        id: item._id || String(idx + 1),
        name: item.lead?.company || item.lead?.name || item.client?.name || item.client?.company || item.title || 'N/A',
        overdueText,
        phone: item.lead?.phone || item.client?.phone || '',
        rawItem: item,
      };
    })
    : [];
  const overdueCount = metrics?.followUps?.overdue ?? displayedOverdueItems.length;

  const displayedActivities = recentActivities.length > 0
    ? recentActivities.slice(0, 5).map((act, idx) => {
      let timeStr = 'Today';
      let dotColor = '#0284c7';
      if (act.createdAt) {
        const d = new Date(act.createdAt);
        const isToday = d.toDateString() === new Date().toDateString();
        timeStr = isToday ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : formatDate(act.createdAt);
        dotColor = isToday ? '#0284c7' : '#94a3b8';
      }
      const targetEntity = act.lead?.company || act.lead?.name || act.client?.name || act.client?.company;
      const desc = act.notes || act.title || (targetEntity ? `${act.type || 'Activity'} recorded for ${targetEntity}` : `${act.type || 'Activity'} recorded`);
      return {
        id: act._id || String(idx + 1),
        time: timeStr,
        dotColor,
        desc,
      };
    })
    : [];

  const renderDashboardOverview = () => (
    <div className="bd-dashboard-page">
      {/* ── Top Header: Preserved Typewriter Greeting ── */}
      <div className="bd-top-header-row">
        <div className="bd-top-header-left">
          <p className="bd-typewriter-row">
            <TypewriterGreeting
              userName={userDisplayName}
              ready={initialLoaded && Boolean(userDisplayName)}
              initialDone={hasCompletedTypingRef.current}
              onComplete={handleTypingComplete}
            />
          </p>
        </div>
      </div>

      {/* ── Toast notification banner ── */}
      {toastMessage && (
        <div
          style={{
            background: toastType === 'error' ? '#fef2f2' : '#ecfdf5',
            color: toastType === 'error' ? '#dc2626' : '#059669',
            border: `1px solid ${toastType === 'error' ? '#fecaca' : '#a7f3d0'}`,
            padding: '0.75rem 1.25rem',
            borderRadius: '10px',
            fontSize: '0.85rem',
            fontWeight: '600',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>✓ {toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage('')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}
          >
            &times;
          </button>
        </div>
      )}

      {/* ── B. Premium Segmented Period Filters & Aligned Meta Controls ── */}
      <section className="bd-filter-toolbar">
        <div className="bd-filter-left-cluster">
          <div className="bd-segmented-control" role="tablist" aria-label="Dashboard reporting period">
            {[
              { key: 'today', label: 'Today' },
              { key: 'this_week', label: 'This Week' },
              { key: 'this_month', label: 'This Month' },
              { key: 'this_quarter', label: 'This Quarter' },
              { key: 'this_year', label: 'This Year' },
              { key: 'all', label: 'All Time' },
              { key: 'custom', label: 'Custom' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={selectedPeriod === item.key}
                className={`bd-segment-btn ${selectedPeriod === item.key ? 'active' : ''}`}
                onClick={() => handlePeriodChange(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {selectedPeriod === 'custom' && (
            <form onSubmit={handleApplyCustomDateRange} className="bd-custom-date-inputs">
              <input
                type="date"
                required
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                title="Start Date"
              />
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>to</span>
              <input
                type="date"
                required
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                title="End Date"
              />
              <button type="submit" className="bd-btn-sm bd-custom-apply-btn">
                Apply
              </button>
            </form>
          )}
        </div>

        <div className="bd-toolbar-meta">
          <span className="bd-atlas-live-badge" title="Live connection to MongoDB Atlas">
            <span className="bd-atlas-dot" /> MongoDB Atlas Connected
          </span>
          <button
            type="button"
            className="bd-refresh-btn"
            onClick={() => loadData(selectedPeriod)}
            disabled={loading}
            title="Refresh live records from MongoDB Atlas"
          >
            <svg
              className={loading ? 'bd-spin-icon' : ''}
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </section>

      {/* ── C. Filtered Scope Summary Banner ── */}
      {selectedPeriod !== 'all' && (
        <section className="bd-period-banner">
          <div className="bd-period-stat-item">
            <span>Filtered Scope:</span>
            <strong>{metrics?.periodLabel || 'Active Filter'}</strong>
          </div>
          <div className="bd-period-stat-item">
            <span>Leads Created:</span>
            <strong><CountUpMetric value={periodSummary.newLeads ?? kpis.totalLeads ?? 0} /></strong>
          </div>
          <div className="bd-period-stat-item">
            <span>Won Deals:</span>
            <strong><CountUpMetric value={periodSummary.wonDeals ?? 0} /></strong>
          </div>
          <div className="bd-period-stat-item">
            <span>Won Revenue:</span>
            <strong><CountUpMetric value={periodSummary.wonRevenue ?? 0} formatter={formatINR} /></strong>
          </div>
          <div className="bd-period-stat-item">
            <span>Last Refreshed:</span>
            <strong style={{ fontSize: '0.85rem', color: '#ea580c' }}>
              {lastRefreshedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </strong>
          </div>
        </section>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '3.5rem', color: '#64748b' }}>
          <div style={{ fontSize: '1.8rem', marginBottom: '0.5rem' }}>⚡</div>
          <strong style={{ display: 'block', color: '#0f172a' }}>Querying live records from MongoDB Atlas…</strong>
          <span style={{ fontSize: '0.85rem' }}>Reconciling pipeline, deals, proposals, and follow-ups.</span>
        </div>
      ) : error ? (
        <div style={{ background: '#fef2f2', color: '#dc2626', padding: '1.25rem', borderRadius: '12px', border: '1px solid #fecaca', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <strong>Unable to load BD metrics:</strong> {error}
          </div>
          <button
            type="button"
            className="bd-btn bd-btn-sm"
            onClick={() => loadData(selectedPeriod)}
            style={{ background: '#dc2626', color: '#ffffff' }}
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* ── D. Row 1: KPI Cards Grid (Matching Reference Image 1) ── */}
          <section className="bd-kpi-row-exact">
            {/* 1. Total Leads */}
            <article className="bd-kpi-card-exact" onClick={() => goToTab('leads')}>
              <div className="bd-kpi-circle-icon" style={{ background: '#ede9fe' }}>
                <svg className="bd-icon-svg" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
              <div>
                <span className="bd-kpi-label">Total Leads</span>
                <strong className="bd-kpi-val-number"><CountUpMetric value={kpis.totalLeads || 0} /></strong>
                <span className="bd-kpi-trend-pill">{trends?.totalLeads || '0 this month'}</span>
              </div>
            </article>

            {/* 2. New Leads */}
            <article className="bd-kpi-card-exact" onClick={() => goToTab('leads', 'status=New')}>
              <div className="bd-kpi-circle-icon" style={{ background: '#dcfce7' }}>
                <svg className="bd-icon-svg" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="8.5" cy="7" r="4" />
                  <line x1="20" y1="8" x2="20" y2="14" />
                  <line x1="23" y1="11" x2="17" y2="11" />
                </svg>
              </div>
              <div>
                <span className="bd-kpi-label">New Leads</span>
                <strong className="bd-kpi-val-number"><CountUpMetric value={kpis.newLeads || 0} /></strong>
                <span className="bd-kpi-trend-pill">{trends?.newLeads || '0 this month'}</span>
              </div>
            </article>

            {/* 3. Follow-ups Due */}
            <article className="bd-kpi-card-exact" onClick={() => goToTab('activities')}>
              <div className="bd-kpi-circle-icon" style={{ background: '#ffedd5' }}>
                <svg className="bd-icon-svg" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </div>
              <div>
                <span className="bd-kpi-label">Follow-ups Due</span>
                <strong className="bd-kpi-val-number">
                  <CountUpMetric value={metrics?.followUps?.today ?? (displayedTodayFollowUps.length || 0)} />
                </strong>
                <span className={`bd-kpi-trend-pill ${overdueCount > 0 ? 'danger' : ''}`}>
                  {overdueCount > 0 ? `${overdueCount} Overdue` : 'All Caught Up'}
                </span>
              </div>
            </article>

            {/* 4. Qualified Leads */}
            <article className="bd-kpi-card-exact" onClick={() => goToTab('leads', 'status=Qualified')}>
              <div className="bd-kpi-circle-icon" style={{ background: '#e0f2fe' }}>
                <svg className="bd-icon-svg" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <circle cx="12" cy="12" r="6" />
                  <circle cx="12" cy="12" r="2" />
                </svg>
              </div>
              <div>
                <span className="bd-kpi-label">Qualified Leads</span>
                <strong className="bd-kpi-val-number"><CountUpMetric value={kpis.qualifiedLeads || 0} /></strong>
                <span className="bd-kpi-trend-pill">{trends?.qualifiedLeads || '0 this month'}</span>
              </div>
            </article>

            {/* 5. Active Proposals */}
            <article className="bd-kpi-card-exact" onClick={() => goToTab('proposals')}>
              <div className="bd-kpi-circle-icon" style={{ background: '#fef3c7' }}>
                <svg className="bd-icon-svg" viewBox="0 0 24 24" fill="none" stroke="#d97706" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                </svg>
              </div>
              <div>
                <span className="bd-kpi-label">Active Proposals</span>
                <strong className="bd-kpi-val-number"><CountUpMetric value={kpis.openProposals || 0} /></strong>
                <span className="bd-kpi-trend-pill">{trends?.openProposals || '0 active'}</span>
              </div>
            </article>

            {/* 6. Negotiations */}
            <article className="bd-kpi-card-exact" onClick={() => goToTab('leads', 'status=Negotiation')}>
              <div className="bd-kpi-circle-icon" style={{ background: '#f3e8ff' }}>
                <svg className="bd-icon-svg" viewBox="0 0 24 24" fill="none" stroke="#9333ea" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <div>
                <span className="bd-kpi-label">Negotiations</span>
                <strong className="bd-kpi-val-number"><CountUpMetric value={kpis.negotiations ?? funnel.negotiation ?? 0} /></strong>
                <span className="bd-kpi-trend-pill">{trends?.negotiations || '0 active'}</span>
              </div>
            </article>

            {/* 7. Won Deals */}
            <article className="bd-kpi-card-exact" onClick={() => goToTab('deals')}>
              <div className="bd-kpi-circle-icon" style={{ background: '#d1fae5' }}>
                <svg className="bd-icon-svg" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                  <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                  <path d="M4 22h16" />
                  <path d="M10 14.66V17c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-2.34" />
                  <path d="M14 14.66V17c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-2.34" />
                  <path d="M18 2H6v7a6 6 0 0 0 12 0V2z" />
                </svg>
              </div>
              <div>
                <span className="bd-kpi-label">Won Deals</span>
                <strong className="bd-kpi-val-number"><CountUpMetric value={kpis.wonDeals || 0} /></strong>
                <span className="bd-kpi-trend-pill">{trends?.wonDeals || '0 this month'}</span>
              </div>
            </article>

            {/* 8. Pipeline Value */}
            <article className="bd-kpi-card-exact" onClick={() => goToTab('leads')}>
              <div className="bd-kpi-circle-icon" style={{ background: '#ffedd5' }}>
                <svg className="bd-icon-svg" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="1" x2="12" y2="23" />
                  <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                </svg>
              </div>
              <div>
                <span className="bd-kpi-label">Pipeline Value</span>
                <strong className="bd-kpi-val-number"><CountUpMetric value={kpis.pipelineValue || 0} formatter={formatShortINR} /></strong>
                <span className="bd-kpi-trend-pill">{trends?.pipelineValue || '₹0 added this month'}</span>
              </div>
            </article>
          </section>

          {/* Secondary KPI Toggle Strip */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-0.35rem' }}>
            <button
              type="button"
              onClick={() => setShowAllKpis(!showAllKpis)}
              style={{
                background: 'none',
                border: 'none',
                color: '#64748b',
                fontSize: '0.76rem',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              {showAllKpis ? '▲ Hide Secondary Enterprise Metrics' : '▼ View All 14 Reconciled Enterprise Metrics'}
            </button>
          </div>

          {showAllKpis && (
            <div className="bd-secondary-kpi-strip">
              <div className="bd-sec-kpi-item">
                <span>Active Pipeline Value</span>
                <strong>{formatINR(kpis.pipelineValue || 0)}</strong>
              </div>
              <div className="bd-sec-kpi-item">
                <span>Won Revenue</span>
                <strong style={{ color: '#059669' }}>{formatINR(kpis.wonRevenue || 0)}</strong>
              </div>
              <div className="bd-sec-kpi-item">
                <span>Contacted Leads</span>
                <strong>{kpis.contactedLeads || 0}</strong>
              </div>
              <div className="bd-sec-kpi-item">
                <span>Active Opportunities</span>
                <strong>{kpis.opportunities || 0}</strong>
              </div>
              <div className="bd-sec-kpi-item">
                <span>Open Quotations</span>
                <strong>{kpis.openQuotations ?? quotationSummary.Draft ?? 0}</strong>
              </div>
              <div className="bd-sec-kpi-item">
                <span>Lost Deals</span>
                <strong style={{ color: '#dc2626' }}>{kpis.lostDeals || 0}</strong>
              </div>
              <div className="bd-sec-kpi-item">
                <span>Total Clients</span>
                <strong>{kpis.totalClients || 0}</strong>
              </div>
              <div className="bd-sec-kpi-item">
                <span>Win / Conversion Rate</span>
                <strong>{kpis.conversionRate || 0}%</strong>
              </div>
            </div>
          )}

          {/* ── E & F. Row 2: Sales Pipeline (60%) + Today's Follow-ups (40%) ── */}
          <section className="bd-grid-pipeline-followups">
            {/* Sales Pipeline */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">Sales Pipeline</h3>
                <select
                  className="bd-dash-select-pill"
                  value={selectedPeriod}
                  onChange={(e) => handlePeriodChange(e.target.value)}
                  aria-label="Filter pipeline period"
                >
                  <option value="this_month">This Month</option>
                  <option value="today">Today</option>
                  <option value="this_week">This Week</option>
                  <option value="this_quarter">This Quarter</option>
                  <option value="this_year">This Year</option>
                  <option value="all">All Time</option>
                </select>
              </div>

              {/* Chevrons Strip (7 stages) */}
              <div className="bd-chevron-strip">
                {[
                  { key: 'New', count: funnel.new || 0, val: funnelValues.new || 0, bg: '#3b82f6' },
                  { key: 'Contacted', count: funnel.contacted || 0, val: funnelValues.contacted || 0, bg: '#06b6d4' },
                  { key: 'Qualified', count: funnel.qualified || 0, val: funnelValues.qualified || 0, bg: '#14b8a6' },
                  { key: 'Proposal', count: funnel.proposal || 0, val: funnelValues.proposal || 0, bg: '#fb923c' },
                  { key: 'Negotiation', count: funnel.negotiation || 0, val: funnelValues.negotiation || 0, bg: '#f97316' },
                  { key: 'Won', count: funnel.won ?? kpis.wonDeals ?? 0, val: funnelValues.won ?? 0, bg: '#22c55e' },
                  { key: 'Lost', count: funnel.lost ?? kpis.lostDeals ?? 0, val: funnelValues.lost ?? 0, bg: '#f87171' },
                ].map((st) => (
                  <div
                    key={st.key}
                    className="bd-chevron-box"
                    onClick={() => goToTab('leads', `status=${st.key}`)}
                    title={`View ${st.key} Leads`}
                  >
                    <span className="bd-chevron-badge" style={{ backgroundColor: st.bg }}>
                      {st.key}
                    </span>
                    <strong className="bd-chevron-count">{st.count}</strong>
                    <span className="bd-chevron-val">{formatShortINR(st.val)}</span>
                  </div>
                ))}
              </div>

              {/* Conversion Metrics Sub-row */}
              <div className="bd-conversion-stats-strip">
                <div className="bd-conversion-stat-item">
                  <span className="bd-conv-label">Lead → Won Conversion</span>
                  <strong className="bd-conv-val">{conversionStats.leadToWonRate || 0}%</strong>
                </div>
                <div className="bd-conversion-stat-item">
                  <span className="bd-conv-label">Avg. Conversion Time</span>
                  <strong className="bd-conv-val">{conversionStats.avgConversionDays || 0} Days</strong>
                </div>
                <div className="bd-conversion-stat-item">
                  <span className="bd-conv-label">Win Rate</span>
                  <strong className="bd-conv-val">{conversionStats.winRate || 0}%</strong>
                </div>
                <div className="bd-conversion-stat-item">
                  <span className="bd-conv-label">Avg. Deal Size</span>
                  <strong className="bd-conv-val">{formatShortINR(conversionStats.avgDealSize || 0)}</strong>
                </div>
              </div>
            </article>

            {/* Today's Follow-ups */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">Today's Follow-ups</h3>
                <button
                  type="button"
                  className="bd-view-all-link"
                  onClick={() => goToTab('activities')}
                >
                  View All &rarr;
                </button>
              </div>

              <div className="bd-table-responsive">
                <table className="bd-clean-table">
                  <thead>
                    <tr>
                      <th>Lead / Client</th>
                      <th>Follow-up</th>
                      <th style={{ textAlign: 'center' }}>Type</th>
                      <th>Time</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedTodayFollowUps.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                          No follow-ups scheduled for today.
                        </td>
                      </tr>
                    ) : (
                      displayedTodayFollowUps.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <strong style={{ color: '#0f172a', display: 'block' }}>{item.leadName}</strong>
                          </td>
                          <td style={{ color: '#475569' }}>{item.note}</td>
                          <td style={{ textAlign: 'center', fontSize: '0.9rem' }}>
                            {item.type === 'Meeting' ? '👥' : item.type === 'Email' ? '✉️' : item.type === 'WhatsApp' ? '💬' : '📞'}
                          </td>
                          <td style={{ color: '#64748b', whiteSpace: 'nowrap' }}>{item.time}</td>
                          <td>
                            <span
                              className={
                                item.status === 'Due'
                                  ? 'bd-status-pill-due'
                                  : item.status === 'Completed'
                                    ? 'bd-status-pill-completed'
                                    : 'bd-status-pill-pending'
                              }
                            >
                              {item.status}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div className="bd-actions-cell-group" style={{ justifyContent: 'center' }}>
                              {item.phone && (
                                <a
                                  href={`tel:${item.phone}`}
                                  className="bd-action-circle-btn"
                                  title={`Call ${item.phone}`}
                                >
                                  📞
                                </a>
                              )}
                              {item.phone && (
                                <a
                                  href={`https://wa.me/${item.phone.replace(/[^0-9]/g, '')}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="bd-action-circle-btn"
                                  title="WhatsApp"
                                >
                                  💬
                                </a>
                              )}
                              {item.email && (
                                <a
                                  href={`mailto:${item.email}`}
                                  className="bd-action-circle-btn"
                                  title="Email"
                                >
                                  ✉
                                </a>
                              )}
                              <button
                                type="button"
                                className="bd-action-circle-btn"
                                title="Reschedule Follow-up"
                                onClick={() => handleOpenRescheduleFollowUp(item.rawItem || item)}
                              >
                                📅
                              </button>
                              <button
                                type="button"
                                className="bd-action-circle-btn"
                                title="Mark Completed"
                                onClick={() => handleOpenCompleteFollowUp(item.rawItem || item)}
                              >
                                ✓
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </article>
          </section>

          {/* ── E2. Row 2B: Revenue & Sales Analytics + Target vs Achievement ── */}
          <section className="bd-grid-analytics-targets">
            {/* Revenue & Sales 6-Month Analytics */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <div>
                  <h3 className="bd-dash-card-title">Revenue &amp; Sales Analytics (6-Month Trend)</h3>
                  <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                    Won Revenue: <strong style={{ color: '#0f172a' }}>{formatINR(kpis.wonRevenue || 0)}</strong> &bull; Avg Deal: <strong style={{ color: '#ea580c' }}>{formatShortINR(conversionStats.avgDealSize || 0)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  className="bd-view-all-link"
                  onClick={() => goToTab('reports')}
                >
                  Full Reports &rarr;
                </button>
              </div>

              {monthlyTrend.length === 0 ? (
                <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  No monthly trend data recorded yet.
                </div>
              ) : (
                (() => {
                  const maxRev = Math.max(1, ...monthlyTrend.map((m) => Number(m.revenue) || 0));
                  const maxLeads = Math.max(1, ...monthlyTrend.map((m) => Number(m.leads) || 0));
                  return (
                    <div className="bd-trend-chart-wrap">
                      <div className="bd-trend-bars-grid">
                        {monthlyTrend.map((m) => {
                          const revH = m.revenue > 0 ? Math.max(10, Math.round((m.revenue / maxRev) * 100)) : 4;
                          const leadH = m.leads > 0 ? Math.max(10, Math.round((m.leads / maxLeads) * 100)) : 4;
                          return (
                            <div key={`${m.label}-${m.year}`} className="bd-trend-col">
                              <div className="bd-trend-col-vals">
                                <span>{formatShortINR(m.revenue)}</span>
                              </div>
                              <div className="bd-trend-dual-bars">
                                <div
                                  className="bd-trend-bar-rev"
                                  style={{ height: `${revH}%` }}
                                  title={`${m.label} ${m.year}: ${formatINR(m.revenue)} (${m.wonDeals} won deals)`}
                                />
                                <div
                                  className="bd-trend-bar-leads"
                                  style={{ height: `${leadH}%` }}
                                  title={`${m.label} ${m.year}: ${m.leads} new leads`}
                                />
                              </div>
                              <div className="bd-trend-col-label">{m.label}</div>
                              <div className="bd-trend-col-sub">{m.leads}L / {m.wonDeals}W</div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="bd-trend-legend">
                        <span><i style={{ background: '#f97316' }} /> Won Revenue</span>
                        <span><i style={{ background: '#0f172a' }} /> New Leads Volume (L = Leads, W = Won Deals)</span>
                      </div>
                    </div>
                  );
                })()
              )}
            </article>

            {/* Target vs Achievement */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">Monthly Target vs Achievement</h3>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="bd-dash-select-pill"
                    onClick={() => setIsTargetModalOpen(true)}
                  >
                    ✏️ Set Targets
                  </button>
                  <button
                    type="button"
                    className="bd-view-all-link"
                    onClick={() => goToTab('targets')}
                  >
                    Targets Engine &rarr;
                  </button>
                </div>
              </div>

              <div className="bd-target-progress-list">
                {[
                  {
                    label: 'Revenue Target',
                    actual: formatINR(targets.revenueActual || 0),
                    goal: formatINR(targets.revenueTarget || 0),
                    pct: targets.revenueAchievementPct || 0,
                    color: '#f97316',
                  },
                  {
                    label: 'Leads Target',
                    actual: targets.leadActual || 0,
                    goal: targets.leadTarget || 0,
                    pct: targets.leadAchievementPct || 0,
                    color: '#0f172a',
                  },
                  {
                    label: 'Won Deals Target',
                    actual: targets.wonDealActual || 0,
                    goal: targets.wonDealTarget || 0,
                    pct: targets.wonDealAchievementPct || 0,
                    color: '#10b981',
                  },
                  {
                    label: 'Proposals Target',
                    actual: targets.proposalActual || 0,
                    goal: targets.proposalTarget || 0,
                    pct: targets.proposalAchievementPct || 0,
                    color: '#3b82f6',
                  },
                  {
                    label: 'Meetings Target',
                    actual: targets.meetingActual || 0,
                    goal: targets.meetingTarget || 0,
                    pct: targets.meetingAchievementPct || 0,
                    color: '#8b5cf6',
                  },
                ].map((row) => (
                  <div key={row.label} className="bd-target-progress-row">
                    <div className="bd-target-progress-meta">
                      <span>{row.label}</span>
                      <strong>
                        {row.actual} / {row.goal} ({row.pct}%)
                      </strong>
                    </div>
                    <div className="bd-target-bar-track">
                      <div
                        className="bd-target-bar-fill"
                        style={{ width: `${Math.min(100, row.pct)}%`, backgroundColor: row.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>

          {/* ── G & H. Row 3: 4-Card Grid (Lead Sources, Funnel, Quotation Summary, Top Opps) ── */}
          <section className="bd-grid-4-cards">
            {/* Card 1: Lead Sources */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">Lead Sources</h3>
                <select
                  className="bd-dash-select-pill"
                  value={selectedPeriod}
                  onChange={(e) => handlePeriodChange(e.target.value)}
                  aria-label="Filter lead sources period"
                >
                  <option value="this_month">This Month</option>
                  <option value="all">All Time</option>
                </select>
              </div>

              {calculatedSourceItems.length === 0 ? (
                <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  No lead source data recorded yet.
                </div>
              ) : (
                <div className="bd-donut-flex">
                  <svg width="125" height="125" viewBox="0 0 120 120" className="bd-donut-wrap">
                    <circle
                      cx="60"
                      cy="60"
                      r="45"
                      fill="transparent"
                      stroke="#f1f5f9"
                      strokeWidth="16"
                    />
                    {(() => {
                      const circumference = 2 * Math.PI * 45;
                      let accumulated = 0;
                      return calculatedSourceItems.map((item, idx) => {
                        const strokeDasharray = `${(item.pct / 100) * circumference} ${circumference}`;
                        const strokeDashoffset = -((accumulated / 100) * circumference);
                        accumulated += item.pct;
                        return (
                          <circle
                            key={item.label || idx}
                            cx="60"
                            cy="60"
                            r="45"
                            fill="transparent"
                            stroke={item.color}
                            strokeWidth="16"
                            strokeDasharray={strokeDasharray}
                            strokeDashoffset={strokeDashoffset}
                            transform="rotate(-90 60 60)"
                            strokeLinecap="butt"
                          />
                        );
                      });
                    })()}
                    <text x="60" y="56" textAnchor="middle" className="bd-donut-center-num">
                      {kpis.totalLeads || 0}
                    </text>
                    <text x="60" y="72" textAnchor="middle" className="bd-donut-center-sub">
                      Total Leads
                    </text>
                  </svg>

                  <div className="bd-donut-legend-col">
                    {calculatedSourceItems.map((s) => (
                      <div key={s.label} className="bd-legend-item-row">
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          <span className="bd-legend-color-dot" style={{ backgroundColor: s.color }} />
                          <span>{s.label}</span>
                        </div>
                        <strong style={{ color: '#0f172a' }}>{s.pct}%</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>

            {/* Card 2: Lead Conversion Funnel */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">Lead Conversion Funnel</h3>
                <select
                  className="bd-dash-select-pill"
                  value={selectedPeriod}
                  onChange={(e) => handlePeriodChange(e.target.value)}
                  aria-label="Filter conversion funnel period"
                >
                  <option value="this_month">This Month</option>
                  <option value="all">All Time</option>
                </select>
              </div>

              {funnelTiers.every((t) => t.count === 0) ? (
                <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  No conversion funnel data recorded yet.
                </div>
              ) : (
                <div className="bd-funnel-col">
                  {funnelTiers.map((tier) => (
                    <div key={tier.name} className="bd-funnel-tier">
                      <div
                        className="bd-funnel-trapezoid"
                        style={{
                          width: tier.width,
                          backgroundColor: tier.color,
                        }}
                      />
                      <div className="bd-funnel-meta-text">
                        <span>{tier.name}</span>
                        <strong>{tier.count}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>

            {/* Card 3: Quotation Summary */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">Quotation Summary</h3>
                <select
                  className="bd-dash-select-pill"
                  value={selectedPeriod}
                  onChange={(e) => handlePeriodChange(e.target.value)}
                  aria-label="Filter quotation summary period"
                >
                  <option value="this_month">This Month</option>
                  <option value="all">All Time</option>
                </select>
              </div>

              <div className="bd-quotation-summary-list">
                {quotationStatuses.every((st) => st.count === 0) ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                    No quotations created for this period.
                  </div>
                ) : (
                  quotationStatuses.map((st) => (
                    <div
                      key={st.label}
                      className="bd-quotation-summary-row clickable"
                      style={{ cursor: 'pointer' }}
                      onClick={() => goToTab('commercial-documents')}
                      title={`View ${st.label} Commercial Documents`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            backgroundColor: st.dot,
                            display: 'inline-block',
                          }}
                        />
                        <span>{st.label}</span>
                      </div>
                      <strong>{st.count}</strong>
                    </div>
                  ))
                )}
              </div>
            </article>

            {/* Card 4: Top Opportunities */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">Top Opportunities</h3>
                <button
                  type="button"
                  className="bd-view-all-link"
                  onClick={() => goToTab('deals')}
                >
                  View All &rarr;
                </button>
              </div>

              <div className="bd-top-opps-list">
                {displayedOpportunities.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                    No opportunities recorded for this period.
                  </div>
                ) : (
                  displayedOpportunities.map((opp, idx) => (
                    <div
                      key={opp.id}
                      className="bd-top-opp-row"
                      onClick={() => goToTab('deals', `id=${opp.id}`)}
                      title={`View ${opp.name}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span
                          className="bd-opp-num-circle"
                          style={{ backgroundColor: opp.rankBg, color: opp.rankColor }}
                        >
                          {idx + 1}
                        </span>
                        <strong className="bd-opp-name-text">{opp.name}</strong>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span
                          className="bd-opp-stage-pill"
                          style={{ backgroundColor: opp.stageBg, color: opp.stageColor }}
                        >
                          {opp.stage}
                        </span>
                        <strong className="bd-opp-val-text">{formatINR(opp.val)}</strong>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </article>
          </section>

          {/* ── I. Row 4: 3-Column Bottom Layout (My Active Leads, Overdue Follow-ups, Recent Activity) ── */}
          <section className="bd-grid-3-bottom">
            {/* 1. My Active Leads */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">My Active Leads</h3>
                <button
                  type="button"
                  className="bd-view-all-link"
                  onClick={() => goToTab('leads')}
                >
                  View All &rarr;
                </button>
              </div>

              <div className="bd-table-responsive">
                <table className="bd-clean-table">
                  <thead>
                    <tr>
                      <th>Lead Name</th>
                      <th>Company</th>
                      <th>Stage</th>
                      <th>Next Follow-up</th>
                      <th>Est. Value</th>
                      <th style={{ textAlign: 'center' }}>Priority</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedActiveLeads.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                          No active leads in pipeline.
                        </td>
                      </tr>
                    ) : (
                      displayedActiveLeads.map((ld) => (
                        <tr
                          key={ld.id}
                          style={{ cursor: 'pointer' }}
                          onClick={() => goToTab('leads', `id=${ld.id}`)}
                        >
                          <td>
                            <strong style={{ color: '#0f172a' }}>{ld.name}</strong>
                          </td>
                          <td style={{ color: '#64748b' }}>{ld.company}</td>
                          <td>
                            <span
                              className="bd-opp-stage-pill"
                              style={{
                                backgroundColor:
                                  ld.stage === 'Negotiation'
                                    ? '#fff7ed'
                                    : ld.stage === 'Proposal'
                                      ? '#fffbeb'
                                      : ld.stage === 'Qualified'
                                        ? '#eff6ff'
                                        : '#f0fdf4',
                                color:
                                  ld.stage === 'Negotiation'
                                    ? '#ea580c'
                                    : ld.stage === 'Proposal'
                                      ? '#d97706'
                                      : ld.stage === 'Qualified'
                                        ? '#2563eb'
                                        : '#16a34a',
                              }}
                            >
                              {ld.stage}
                            </span>
                          </td>
                          <td style={{ color: '#64748b', whiteSpace: 'nowrap' }}>{ld.nextFollowUp}</td>
                          <td style={{ fontWeight: '600', color: '#059669', whiteSpace: 'nowrap' }}>
                            {formatINR(ld.estValue)}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span
                              className={
                                ld.priority === 'High'
                                  ? 'bd-priority-pill-high'
                                  : ld.priority === 'Low'
                                    ? 'bd-priority-pill-low'
                                    : ld.priority === 'Medium'
                                      ? 'bd-priority-pill-medium'
                                      : 'bd-priority-pill-unassigned'
                              }
                              style={ld.priority === 'Unassigned' ? { background: '#f1f5f9', color: '#64748b', border: '1px solid #cbd5e1' } : undefined}
                            >
                              {ld.priority}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            {/* 2. Overdue Follow-ups */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">Overdue Follow-ups</h3>
                <button
                  type="button"
                  className="bd-view-all-link"
                  onClick={() => goToTab('activities')}
                >
                  View All &rarr;
                </button>
              </div>

              <div className="bd-overdue-banner-stat">
                <span>{overdueCount} Overdue</span>
              </div>

              <div className="bd-overdue-items-col">
                {displayedOverdueItems.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: '#10b981', fontSize: '0.85rem' }}>
                    ✓ No overdue action items.
                  </div>
                ) : (
                  displayedOverdueItems.map((item) => (
                    <div key={item.id} className="bd-overdue-item-row">
                      <div className="bd-overdue-name-sub">
                        <strong>{item.name}</strong>
                        <span>{item.overdueText}</span>
                      </div>
                      {item.phone ? (
                        <a
                          href={`tel:${item.phone}`}
                          className="bd-phone-icon-btn"
                          title={`Call ${item.phone}`}
                        >
                          📞
                        </a>
                      ) : (
                        <button
                          type="button"
                          className="bd-phone-icon-btn"
                          onClick={() => handleOpenCompleteFollowUp(item.rawItem || item)}
                          title="Follow up"
                        >
                          📞
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </article>

            {/* 3. Recent Activity */}
            <article className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <h3 className="bd-dash-card-title">Recent Activity</h3>
                <button
                  type="button"
                  className="bd-view-all-link"
                  onClick={() => goToTab('activities')}
                >
                  View All &rarr;
                </button>
              </div>

              <div className="bd-recent-timeline-col">
                {displayedActivities.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                    No recent activity logged for this period.
                  </div>
                ) : (
                  displayedActivities.map((act) => (
                    <div key={act.id} className="bd-activity-timeline-node">
                      <span
                        className={`bd-activity-dot-indicator ${act.dotColor === '#94a3b8' ? 'gray' : ''}`}
                      />
                      <span className="bd-activity-time-stamp">{act.time}</span>
                      <span className="bd-activity-desc-line">{act.desc}</span>
                    </div>
                  ))
                )}
              </div>
            </article>
          </section>

          {/* ── J. Row 4B: Sales Team Performance Snapshot (Read-Only Metrics in Overview) ── */}
          {teamOverview?.members?.length > 0 && (
            <section className="bd-dash-card-clean">
              <div className="bd-dash-card-header">
                <div>
                  <h3 className="bd-dash-card-title">Sales Team Performance Snapshot</h3>
                  <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                    {teamOverview.canManageTeam
                      ? `Live department performance across ${teamOverview.summary?.totalMembers || teamOverview.members.length} BD team members`
                      : 'Your personal sales performance metrics in Business Development'}
                  </span>
                </div>
                <button
                  type="button"
                  className="bd-view-all-link"
                  onClick={() => goToTab('reports')}
                >
                  Performance Reports &rarr;
                </button>
              </div>

              <div className="bd-table-responsive">
                <table className="bd-clean-table">
                  <thead>
                    <tr>
                      <th>Sales Representative</th>
                      <th>Role</th>
                      <th>Active Leads</th>
                      <th>Pipeline Value</th>
                      <th>Won Deals</th>
                      <th>Won Revenue</th>
                      <th>Target Attainment</th>
                      <th>Overdue Follow-ups</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamOverview.members
                      .filter((m) => m.metrics !== null)
                      .map((member) => (
                        <tr
                          key={member._id}
                          className="bd-row-clickable"
                          style={{ cursor: 'pointer' }}
                          onClick={() => goToTab('leads')}
                          title={`Open Leads pipeline`}
                        >
                          <td>
                            <strong style={{ color: '#0f172a' }}>
                              {member.name}
                              {member.isSelf && (
                                <span style={{ marginLeft: '0.4rem', fontSize: '0.72rem', color: '#ea580c' }}>(You)</span>
                              )}
                            </strong>
                          </td>
                          <td style={{ color: '#64748b', fontSize: '0.78rem' }}>{member.designation}</td>
                          <td>
                            <strong>{member.metrics.activeLeads}</strong> / {member.metrics.totalLeads}
                          </td>
                          <td style={{ fontWeight: 600 }}>{formatShortINR(member.metrics.pipelineValue)}</td>
                          <td><strong>{member.metrics.wonDeals}</strong></td>
                          <td style={{ fontWeight: 700, color: '#059669' }}>{formatINR(member.metrics.wonRevenue)}</td>
                          <td>
                            <span className="bd-opp-stage-pill" style={{ background: '#fff7ed', color: '#c2410c' }}>
                              {member.metrics.achievementPct}%
                            </span>
                          </td>
                          <td>
                            <span style={{ color: member.metrics.overdueFollowUps > 0 ? '#dc2626' : '#059669', fontWeight: 600 }}>
                              {member.metrics.overdueFollowUps}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {/* ── Complete Follow-up Modal ── */}
      {isCompleteModalOpen && selectedFollowUpForComplete && (
        <div className="bd-modal-overlay" onClick={() => setIsCompleteModalOpen(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-header">
              <h3>✓ Complete Follow-Up</h3>
              <button
                type="button"
                className="bd-modal-close"
                onClick={() => setIsCompleteModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleSubmitCompleteFollowUp}>
              <div className="bd-modal-body">
                <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
                  Recording completion for:{' '}
                  <strong>
                    {selectedFollowUpForComplete.lead?.company || selectedFollowUpForComplete.lead?.name || selectedFollowUpForComplete.client?.name || selectedFollowUpForComplete.client?.company || 'Unnamed Lead'}
                  </strong>
                </p>
                <div className="bd-form-grid">
                  <div className="bd-form-group bd-form-full">
                    <label>Call / Discussion Outcome *</label>
                    <select
                      value={completeForm.outcome}
                      onChange={(e) => setCompleteForm({ ...completeForm, outcome: e.target.value })}
                    >
                      <option value="Connected">Connected &amp; Interested</option>
                      <option value="Proposal Required">Requested Proposal</option>
                      <option value="Quotation Required">Requested Quotation</option>
                      <option value="Meeting Scheduled">Meeting Scheduled</option>
                      <option value="Follow-up Required">Follow-up Required Again</option>
                      <option value="Not Interested">Not Interested</option>
                    </select>
                  </div>
                  <div className="bd-form-group bd-form-full">
                    <label>Completion Notes &amp; Next Steps</label>
                    <textarea
                      rows="3"
                      value={completeForm.notes}
                      onChange={(e) => setCompleteForm({ ...completeForm, notes: e.target.value })}
                      placeholder="Add summary of discussion, feedback, or commitments..."
                    />
                  </div>
                </div>
              </div>
              <div className="bd-modal-footer">
                <button
                  type="button"
                  className="bd-btn bd-btn-sm"
                  onClick={() => setIsCompleteModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bd-btn bd-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Mark as Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Reschedule Follow-up Modal ── */}
      {isRescheduleModalOpen && selectedFollowUpForReschedule && (
        <div className="bd-modal-overlay" onClick={() => setIsRescheduleModalOpen(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-header">
              <h3>📅 Reschedule Follow-Up</h3>
              <button
                type="button"
                className="bd-modal-close"
                onClick={() => setIsRescheduleModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleSubmitRescheduleFollowUp}>
              <div className="bd-modal-body">
                <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
                  Rescheduling follow-up for:{' '}
                  <strong>
                    {selectedFollowUpForReschedule.lead?.company || selectedFollowUpForReschedule.lead?.name || selectedFollowUpForReschedule.client?.name || selectedFollowUpForReschedule.client?.company || 'Unnamed Lead'}
                  </strong>
                </p>
                <div className="bd-form-grid">
                  <div className="bd-form-group">
                    <label>New Follow-Up Date *</label>
                    <input
                      type="date"
                      required
                      value={rescheduleForm.rescheduledToDate}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, rescheduledToDate: e.target.value })}
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Preferred Time</label>
                    <input
                      type="time"
                      value={rescheduleForm.rescheduledToTime}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, rescheduledToTime: e.target.value })}
                    />
                  </div>
                  <div className="bd-form-group bd-form-full">
                    <label>Reason for Rescheduling</label>
                    <textarea
                      rows="2"
                      value={rescheduleForm.notes}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, notes: e.target.value })}
                      placeholder="e.g. Client requested callback on Tuesday morning..."
                    />
                  </div>
                </div>
              </div>
              <div className="bd-modal-footer">
                <button
                  type="button"
                  className="bd-btn bd-btn-sm"
                  onClick={() => setIsRescheduleModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bd-btn bd-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Updating...' : 'Save New Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Quick Add Lead Modal ── */}
      {isLeadModalOpen && (
        <div className="bd-modal-overlay" onClick={() => setIsLeadModalOpen(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-header">
              <h3>+ Add New Lead to Pipeline</h3>
              <button
                type="button"
                className="bd-modal-close"
                onClick={() => setIsLeadModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleCreateLead}>
              <div className="bd-modal-body">
                <div className="bd-form-grid">
                  <div className="bd-form-group">
                    <label>Contact Person Name *</label>
                    <input
                      type="text"
                      required
                      value={leadForm.name}
                      onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                      placeholder="e.g. John Doe"
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Company / Organization *</label>
                    <input
                      type="text"
                      required
                      value={leadForm.company}
                      onChange={(e) => setLeadForm({ ...leadForm, company: e.target.value })}
                      placeholder="e.g. Acme Innovations"
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Email Address</label>
                    <input
                      type="email"
                      value={leadForm.email}
                      onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                      placeholder="e.g. john@acme.com"
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Phone Number *</label>
                    <input
                      type="text"
                      required
                      value={leadForm.phone}
                      onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                      placeholder="e.g. +91 9876543210"
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Lead Source</label>
                    <select
                      value={leadForm.source}
                      onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value })}
                    >
                      <option value="Website">Website Inbound</option>
                      <option value="Referral">Client Referral</option>
                      <option value="LinkedIn">LinkedIn Outreach</option>
                      <option value="Cold Call">Cold Outreach</option>
                      <option value="Google">Google / Organic Search</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="bd-form-group">
                    <label>Estimated Value (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={leadForm.estimatedValue}
                      onChange={(e) => setLeadForm({ ...leadForm, estimatedValue: e.target.value })}
                      placeholder="e.g. 75000"
                    />
                  </div>
                  <div className="bd-form-group bd-form-full">
                    <label>Core Requirement / Scope</label>
                    <textarea
                      rows="2"
                      value={leadForm.requirement}
                      onChange={(e) => setLeadForm({ ...leadForm, requirement: e.target.value })}
                      placeholder="Brief overview of what the client is looking for..."
                    />
                  </div>
                </div>
              </div>
              <div className="bd-modal-footer">
                <button
                  type="button"
                  className="bd-btn bd-btn-sm"
                  onClick={() => setIsLeadModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bd-btn bd-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Creating...' : 'Create Lead & Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Quick Schedule Meeting Modal ── */}
      {isMeetingModalOpen && (
        <div className="bd-modal-overlay" onClick={() => setIsMeetingModalOpen(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-header">
              <h3>📅 Schedule Client / Lead Meeting</h3>
              <button
                type="button"
                className="bd-modal-close"
                onClick={() => setIsMeetingModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleScheduleMeeting}>
              <div className="bd-modal-body">
                <div className="bd-form-grid">
                  <div className="bd-form-group bd-form-full">
                    <label>Meeting Title *</label>
                    <input
                      type="text"
                      required
                      value={meetingForm.title}
                      onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })}
                      placeholder="e.g. Architecture & Commercial Discussion"
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Related Lead</label>
                    <select
                      value={meetingForm.lead}
                      onChange={(e) => setMeetingForm({ ...meetingForm, lead: e.target.value })}
                    >
                      <option value="">-- Select Lead --</option>
                      {leadsList.map((l) => (
                        <option key={l._id} value={l._id}>
                          {l.leadCode} - {l.company || l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="bd-form-group">
                    <label>Date &amp; Time *</label>
                    <input
                      type="datetime-local"
                      required
                      value={meetingForm.startAt}
                      onChange={(e) => setMeetingForm({ ...meetingForm, startAt: e.target.value })}
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Location / Mode</label>
                    <select
                      value={meetingForm.location}
                      onChange={(e) => setMeetingForm({ ...meetingForm, location: e.target.value })}
                    >
                      <option value="Google Meet">Google Meet</option>
                      <option value="Zoom">Zoom</option>
                      <option value="Client Office">In-Person at Client Office</option>
                      <option value="Company Office">In-Person at Office</option>
                      <option value="Phone Call">Phone Call</option>
                    </select>
                  </div>
                  <div className="bd-form-group">
                    <label>Meeting Link / Address</label>
                    <input
                      type="text"
                      value={meetingForm.meetingLink}
                      onChange={(e) => setMeetingForm({ ...meetingForm, meetingLink: e.target.value })}
                      placeholder="https://meet.google.com/..."
                    />
                  </div>
                  <div className="bd-form-group bd-form-full">
                    <label>Requirements to Discuss</label>
                    <textarea
                      rows="2"
                      value={meetingForm.requirementsDiscussed}
                      onChange={(e) => setMeetingForm({ ...meetingForm, requirementsDiscussed: e.target.value })}
                      placeholder="Topics, scope clarifications, demo agenda..."
                    />
                  </div>
                </div>
              </div>
              <div className="bd-modal-footer">
                <button
                  type="button"
                  className="bd-btn bd-btn-sm"
                  onClick={() => setIsMeetingModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bd-btn bd-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Scheduling...' : 'Schedule & Sync Calendar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Quick Log Activity Modal ── */}
      {isActivityModalOpen && (
        <div className="bd-modal-overlay" onClick={() => setIsActivityModalOpen(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-header">
              <h3>📝 Log Communication / Activity</h3>
              <button
                type="button"
                className="bd-modal-close"
                onClick={() => setIsActivityModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleLogActivity}>
              <div className="bd-modal-body">
                <div className="bd-form-grid">
                  <div className="bd-form-group">
                    <label>Activity Type *</label>
                    <select
                      value={activityForm.type}
                      onChange={(e) => setActivityForm({ ...activityForm, type: e.target.value })}
                    >
                      <option value="Call">Phone Call</option>
                      <option value="Email">Email Communication</option>
                      <option value="Note">Internal Note</option>
                      <option value="Follow-up">Scheduled Follow-up</option>
                    </select>
                  </div>
                  <div className="bd-form-group">
                    <label>Related Lead *</label>
                    <select
                      required
                      value={activityForm.lead}
                      onChange={(e) => setActivityForm({ ...activityForm, lead: e.target.value })}
                    >
                      <option value="">-- Select Lead --</option>
                      {leadsList.map((l) => (
                        <option key={l._id} value={l._id}>
                          {l.leadCode} - {l.company || l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="bd-form-group bd-form-full">
                    <label>Activity Summary / Title *</label>
                    <input
                      type="text"
                      required
                      value={activityForm.title}
                      onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })}
                      placeholder="e.g. Discovery call with technical lead"
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Outcome</label>
                    <select
                      value={activityForm.outcome}
                      onChange={(e) => setActivityForm({ ...activityForm, outcome: e.target.value })}
                    >
                      <option value="Connected">Connected &amp; Interested</option>
                      <option value="Proposal Required">Proposal Required</option>
                      <option value="Quotation Required">Quotation Required</option>
                      <option value="Follow-up Required">Follow-up Required</option>
                      <option value="No Answer">No Answer / Left Voicemail</option>
                      <option value="Not Interested">Not Interested</option>
                    </select>
                  </div>
                  <div className="bd-form-group">
                    <label>Next Follow-Up Date</label>
                    <input
                      type="date"
                      value={activityForm.nextFollowUpDate}
                      onChange={(e) => setActivityForm({ ...activityForm, nextFollowUpDate: e.target.value })}
                    />
                  </div>
                  <div className="bd-form-group bd-form-full">
                    <label>Detailed Notes / Discussion</label>
                    <textarea
                      rows="3"
                      value={activityForm.notes}
                      onChange={(e) => setActivityForm({ ...activityForm, notes: e.target.value })}
                      placeholder="Summary of client questions, feedback, commercial points..."
                    />
                  </div>
                </div>
              </div>
              <div className="bd-modal-footer">
                <button
                  type="button"
                  className="bd-btn bd-btn-sm"
                  onClick={() => setIsActivityModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bd-btn bd-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Save Activity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Targets Modal ── */}
      {isTargetModalOpen && (
        <div className="bd-modal-overlay" onClick={() => setIsTargetModalOpen(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-header">
              <h3>🎯 Set BD Monthly Targets (MongoDB Atlas)</h3>
              <button
                type="button"
                className="bd-modal-close"
                onClick={() => setIsTargetModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleSaveTargets}>
              <div className="bd-modal-body">
                <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
                  Actual achievements are calculated dynamically from real MongoDB Atlas records.
                </p>
                <div className="bd-form-grid">
                  <div className="bd-form-group">
                    <label>Revenue Target (₹)</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={targetForm.revenueTarget}
                      onChange={(e) => setTargetForm({ ...targetForm, revenueTarget: e.target.value })}
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Lead Target (Count)</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={targetForm.leadTarget}
                      onChange={(e) => setTargetForm({ ...targetForm, leadTarget: e.target.value })}
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Won Deals Target</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={targetForm.wonDealTarget}
                      onChange={(e) => setTargetForm({ ...targetForm, wonDealTarget: e.target.value })}
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Proposal Target</label>
                    <input
                      type="number"
                      min="0"
                      value={targetForm.proposalTarget}
                      onChange={(e) => setTargetForm({ ...targetForm, proposalTarget: e.target.value })}
                    />
                  </div>
                  <div className="bd-form-group">
                    <label>Meeting Target</label>
                    <input
                      type="number"
                      min="0"
                      value={targetForm.meetingTarget}
                      onChange={(e) => setTargetForm({ ...targetForm, meetingTarget: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="bd-modal-footer">
                <button
                  type="button"
                  className="bd-btn bd-btn-sm"
                  onClick={() => setIsTargetModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bd-btn bd-btn-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Save Targets'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Services / Pricing Matrix Modal ── */}
      {isServicesModalOpen && (
        <div className="bd-modal-overlay" onClick={() => setIsServicesModalOpen(false)}>
          <div className="bd-modal-box" style={{ maxWidth: '800px' }} onClick={(e) => e.stopPropagation()}>
            <div className="bd-modal-header">
              <h3>💲 Official Service Catalog &amp; Pricing Matrix</h3>
              <button
                type="button"
                className="bd-modal-close"
                onClick={() => setIsServicesModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <div className="bd-modal-body">
              <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
                Standard commercial packages configured in database. Use these as base quotes during proposal generation.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                {servicesList.map((srv) => (
                  <div
                    key={srv._id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '1rem',
                      background: '#f8fafc',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        color: '#0284c7',
                        textTransform: 'uppercase',
                      }}
                    >
                      {srv.category} • {srv.tier}
                    </span>
                    <h4 style={{ margin: '0.3rem 0', fontSize: '0.95rem', color: '#0f172a' }}>
                      {srv.name}
                    </h4>
                    <strong style={{ fontSize: '1.2rem', color: '#059669', display: 'block', margin: '0.4rem 0' }}>
                      {formatINR(srv.basePrice)} <span style={{ fontSize: '0.75rem', color: '#64748b' }}>/ {srv.billingUnit}</span>
                    </strong>
                    <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '0 0 0.5rem 0' }}>
                      {srv.description}
                    </p>
                    {srv.features?.length > 0 && (
                      <ul style={{ paddingLeft: '1.1rem', margin: 0, fontSize: '0.75rem', color: '#475569' }}>
                        {srv.features.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="bd-modal-footer">
              <button
                type="button"
                className="bd-btn"
                onClick={() => {
                  setIsServicesModalOpen(false);
                  goToTab('pricing');
                }}
              >
                Open Full Pricing &amp; Catalog Matrix &rarr;
              </button>
              <button
                type="button"
                className="bd-btn bd-btn-primary"
                onClick={() => setIsServicesModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderTabContent = () => {
    switch (activeTab) {
      case 'leads':
        return <Leads isEmbedded={true} />;
      case 'clients':
        return <Clients isEmbedded={true} />;
      case 'recommendations':
      case 'assistant':
        return <Leads isEmbedded={true} initialOpenAI={true} />;
      case 'activities':
        return <BDActivitiesMaster />;
      case 'meetings':
        return <BDMeetingsMaster />;
      case 'commercial-documents':
        return <BDCommercialDocumentsMaster />;
      case 'proposals':
        return <BDCommercialDocumentsMaster initialTab="proposals" />;
      case 'quotations':
        return <BDCommercialDocumentsMaster initialTab="quotations" />;
      case 'deals':
        return <BDDealsMaster initialOpenAI={queryParams.get('ai') === '1'} />;
      case 'sales-ai':
        return <BDDealsMaster initialOpenAI={true} />;
      case 'handover':
        return <BDHandoverMaster />;
      case 'projects':
        return <Projects isEmbedded={true} />;
      case 'tasks':
        return <Tasks isEmbedded={true} />;
      case 'targets':
        return <Targets isEmbedded={true} />;
      case 'pricing':
        return <BDPricingMatrixMaster />;
      case 'reports':
        return <BDReportsAnalyticsMaster />;
      case 'dashboard':
      default:
        return renderDashboardOverview();
    }
  };

  return (
    <UserLayout pageTitle={getPageTitle()}>
      <div key={activeTab} className="bd-tab-transition-shell">
        {renderTabContent()}
      </div>
    </UserLayout>
  );
}
