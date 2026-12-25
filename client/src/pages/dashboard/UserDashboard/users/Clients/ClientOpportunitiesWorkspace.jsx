import React, { useState, useEffect, useMemo } from 'react';
import apiClient from '../../../../../services/apiClient';
import SalesAIAssistant from '../../departments/SalesAIAssistant';
import './ClientOpportunitiesWorkspace.css';

// Currency and Date Formatters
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

const getInitials = (userObj, fallbackName) => {
  if (userObj?.firstName) {
    return `${userObj.firstName[0]}${userObj.lastName ? userObj.lastName[0] : ''}`.toUpperCase();
  }
  if (fallbackName && typeof fallbackName === 'string') {
    const parts = fallbackName.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return fallbackName.slice(0, 2).toUpperCase();
  }
  return 'BD';
};

const getAvatarColor = (name) => {
  const colors = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#0284c7', '#4f46e5'];
  let hash = 0;
  for (let i = 0; i < (name || '').length; i++) hash += name.charCodeAt(i);
  return colors[Math.abs(hash) % colors.length];
};

// Crisp SVG Icons
const RefreshIcon = ({ spin = false }) => (
  <svg className={spin ? 'opp-spin-anim' : ''} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
  </svg>
);

const PlusIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const SearchIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const BoardIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="5" height="18" rx="1" />
    <rect x="10" y="3" width="5" height="12" rx="1" />
    <rect x="17" y="3" width="5" height="15" rx="1" />
  </svg>
);

const TableIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18M3 15h18M9 3v18" />
  </svg>
);

const TargetIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="2" />
  </svg>
);

const TrendingUpIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
    <polyline points="17 6 23 6 23 12" />
  </svg>
);

const ScaleIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
    <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
    <path d="M7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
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

const TrophyIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </svg>
);

const ClockIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const EditIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
  </svg>
);

const TrashIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const CheckIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const CloseIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const HandoverIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="16 16 12 12 8 16" />
    <line x1="12" y1="12" x2="12" y2="21" />
    <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
  </svg>
);

const SparkleIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2l2.4 7.2L21 12l-6.6 2.8L12 22l-2.4-7.2L3 12l6.6-2.8z" />
  </svg>
);

const EyeIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const StageIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="16 3 21 3 21 8" />
    <line x1="4" y1="20" x2="21" y2="3" />
    <polyline points="21 16 21 21 16 21" />
    <line x1="15" y1="15" x2="21" y2="21" />
    <line x1="4" y1="4" x2="9" y2="9" />
  </svg>
);

const ArchiveIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="21 8 21 21 3 21 3 8" />
    <rect x="1" y="3" width="22" height="5" />
    <line x1="10" y1="12" x2="14" y2="12" />
  </svg>
);

const BriefcaseIcon = () => (
  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
    <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
  </svg>
);

const BuildingIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
    <line x1="9" y1="22" x2="9" y2="2" />
    <line x1="8" y1="6" x2="8.01" y2="6" />
    <line x1="16" y1="6" x2="16.01" y2="6" />
    <line x1="16" y1="10" x2="16.01" y2="10" />
    <line x1="8" y1="10" x2="8.01" y2="10" />
    <line x1="16" y1="14" x2="16.01" y2="14" />
    <line x1="8" y1="14" x2="8.01" y2="14" />
    <line x1="16" y1="18" x2="16.01" y2="18" />
  </svg>
);

const FilterIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
  </svg>
);

const STAGES = ['Identified', 'Discussion', 'Proposal', 'Negotiation', 'Won', 'Lost'];

const STAGE_DOT_COLORS = {
  Identified: '#64748b',
  Discussion: '#0284c7',
  Proposal: '#d97706',
  Negotiation: '#ea580c',
  Won: '#059669',
  Lost: '#dc2626',
};

const normalizeStage = (st, status) => {
  if (!st || st === 'undefined') {
    if (status === 'Won' || status === 'Handover Accepted') return 'Won';
    if (status === 'Lost') return 'Lost';
    return 'Discussion';
  }
  if (st === 'Qualified' || st === 'Meeting' || st === 'Contacted') return 'Discussion';
  if (st === 'Quotation') return 'Proposal';
  if (st === 'Lead') return 'Identified';
  return st;
};

export default function ClientOpportunitiesWorkspace({
  clients = [],
  employees = [],
  user = {},
  initialOpenAI = false,
  onOpenManageWorkspace,
  onOpportunityMutated,
}) {
  // ── Core State ──
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // ── Supporting CRM Summary Data ──
  const [dashboardSummary, setDashboardSummary] = useState({
    kpis: null,
    pipelineByStage: [],
    closingSoon: [],
    recentlyUpdated: [],
    overdueFollowUps: [],
    upcomingFollowUps: [],
  });
  const [activeFollowUpTab, setActiveFollowUpTab] = useState('overdue');

  // ── View Mode: 'table' (Deals Register / Table View is default) | 'board' (Kanban) ──
  const [viewMode, setViewMode] = useState('table');
  const [showAIAssistant, setShowAIAssistant] = useState(Boolean(initialOpenAI));
  const [showArchiveConfirmModal, setShowArchiveConfirmModal] = useState(false);
  const [dealToArchive, setDealToArchive] = useState(null);
  const [competitorName, setCompetitorName] = useState('');

  // ── Filters & Search ──
  const [search, setSearch] = useState('');
  const [selectedStage, setSelectedStage] = useState('all');
  const [selectedClient, setSelectedClient] = useState('all');
  const [selectedOwner, setSelectedOwner] = useState('all');
  const [selectedCloseDate, setSelectedCloseDate] = useState('all'); // 'all' | 'this_month' | 'next_month' | 'overdue'
  const [selectedValue, setSelectedValue] = useState('all'); // 'all' | 'under_1l' | '1l_5l' | 'above_5l'
  const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'value_high' | 'value_low' | 'closing_soon' | 'prob_high'

  // ── Table Pagination ──
  const [tablePage, setTablePage] = useState(1);
  const [tableLimit, setTableLimit] = useState(8);

  // ── Modals & Drawers ──
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingDeal, setEditingDeal] = useState(null);
  const [selectedDealForDrawer, setSelectedDealForDrawer] = useState(null);
  const [drawerTab, setDrawerTab] = useState('overview'); // 'overview' | 'documents' | 'handover' | 'history'
  const [drawerDetails, setDrawerDetails] = useState({ activities: [], handovers: [], documents: [] });
  const [loadingDrawerDetails, setLoadingDrawerDetails] = useState(false);

  // ── Commercial Handover Modal ──
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [handoverDeal, setHandoverDeal] = useState(null);
  const [handoverForm, setHandoverForm] = useState({
    projectName: '',
    finalAmount: '',
    scopeOfWork: '',
    requirements: '',
    deliverables: '',
    timeline: '6-8 weeks',
    startDate: '',
    targetDeliveryDate: '',
    paymentTerms: '50% Advance, 50% on Final Delivery & Acceptance',
    specialCommitments: '',
    bdNotes: '',
  });

  // ── Stage Change Modal ──
  const [showStageModal, setShowStageModal] = useState(false);
  const [stageDeal, setStageDeal] = useState(null);
  const [targetStage, setTargetStage] = useState('Discussion');
  const [stageNote, setStageNote] = useState('');
  const [lostReason, setLostReason] = useState('Price');

  // ── Schedule Follow-up Modal ──
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [followUpDeal, setFollowUpDeal] = useState(null);
  const [followUpForm, setFollowUpForm] = useState({
    type: 'Call',
    title: '',
    date: '',
    time: '11:00 AM',
    notes: '',
  });

  // ── Form State for Add / Edit ──
  const [formState, setFormState] = useState({
    title: '',
    client: '',
    company: '',
    service: '',
    value: '',
    probability: 50,
    stage: 'Identified',
    expectedCloseDate: '',
    expectedStartDate: '',
    owner: '',
    notes: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // ── Fetch Deals from MongoDB Atlas ──
  const fetchDeals = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [dealsRes, summaryRes] = await Promise.all([
        apiClient.get('/bd/deals', { params: { includeClosed: 'true' } }),
        apiClient.get('/bd/deals/dashboard-summary', { params: { includeClosed: 'true' } }).catch(() => null),
      ]);
      if (dealsRes.data?.success) {
        const rawDeals = dealsRes.data.data;
        const list = Array.isArray(rawDeals)
          ? rawDeals
          : (Array.isArray(rawDeals?.deals) ? rawDeals.deals : []);
        setDeals(list);
        const qp = new URLSearchParams(window.location.search);
        const targetDealId = qp.get('dealId') || qp.get('id');
        if (targetDealId) {
          const matchedDeal = list.find((d) => String(d._id) === String(targetDealId));
          if (matchedDeal) handleViewDeal(matchedDeal);
        } else if (qp.get('action') === 'create') {
          handleOpenAddModal();
        }
      } else {
        setError(dealsRes.data?.message || 'Failed to load deals.');
      }
      if (summaryRes?.data?.success && summaryRes.data.data) {
        setDashboardSummary(summaryRes.data.data);
      }
      if (isManualRefresh) {
        showToast('Deals pipeline refreshed');
      }
    } catch (err) {
      console.error('Failed to fetch deals pipeline:', err);
      setError(err.response?.data?.message || 'Server error loading deals from database. Please retry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDeals();
  }, []);

  // ── Drag & Drop Kanban Handlers ──
  const handleDragStart = (e, dealId) => {
    e.dataTransfer.setData('text/plain', dealId);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e, targetStageName) => {
    e.preventDefault();
    const dealId = e.dataTransfer.getData('text/plain');
    if (!dealId) return;

    const deal = deals.find((d) => d._id === dealId);
    if (!deal || normalizeStage(deal.stage, deal.status) === targetStageName) return;

    // Optimistic local update
    setDeals((prev) =>
      prev.map((d) => (d._id === dealId ? { ...d, stage: targetStageName } : d))
    );

    try {
      const res = await apiClient.patch(`/bd/deals/${dealId}/stage`, {
        stage: targetStageName,
        note: `Moved to ${targetStageName} via pipeline board drag-and-drop`,
      });
      if (res.data?.success) {
        showToast(`Deal moved to ${targetStageName}`);
        await fetchDeals();
        if (targetStageName === 'Won') {
          setTimeout(() => handleOpenHandoverModal(deal), 300);
        }
      }
    } catch (err) {
      console.error('Failed to move stage:', err);
      showToast('Failed to update stage on server');
      fetchDeals();
    }
  };

  // ── Follow-up Actions (Complete & Reschedule) ──
  const handleCompleteFollowUp = async (activityId) => {
    try {
      const res = await apiClient.patch(`/bd/deals/follow-ups/${activityId}/complete`, {
        outcome: 'Completed via Deals workspace',
      });
      if (res.data?.success) {
        showToast('Follow-up marked as completed!');
        await fetchDeals();
      }
    } catch (err) {
      console.error('Failed to complete follow-up:', err);
      showToast(err.response?.data?.message || 'Failed to complete follow-up');
    }
  };

  const handleRescheduleFollowUp = async (act) => {
    const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10);
    const newDate = prompt(`Reschedule "${act.title || 'Follow-up'}" to (YYYY-MM-DD):`, nextWeek);
    if (!newDate) return;
    try {
      const res = await apiClient.patch(`/bd/deals/follow-ups/${act._id}/reschedule`, {
        rescheduledToDate: newDate,
        reason: 'Rescheduled from Deals Workspace',
      });
      if (res.data?.success) {
        showToast(`Follow-up rescheduled to ${newDate}`);
        await fetchDeals();
      }
    } catch (err) {
      console.error('Failed to reschedule:', err);
      showToast(err.response?.data?.message || 'Failed to reschedule follow-up');
    }
  };

  // ── Dynamic Real KPI Calculations ──
  const summary = useMemo(() => {
    const openDeals = deals.filter((d) => {
      const st = normalizeStage(d.stage, d.status);
      return st !== 'Won' && st !== 'Lost';
    });
    const wonDeals = deals.filter((d) => normalizeStage(d.stage, d.status) === 'Won');
    const lostDeals = deals.filter((d) => normalizeStage(d.stage, d.status) === 'Lost');

    const openValue = openDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
    const weightedValue = openDeals.reduce((sum, d) => {
      const prob = d.probability !== undefined ? d.probability : 50;
      return sum + (Number(d.finalValue) || 0) * (prob / 100);
    }, 0);

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const closingThisMonth = openDeals.filter((d) => {
      if (!d.expectedCloseDate) return false;
      const cDate = new Date(d.expectedCloseDate);
      return cDate.getFullYear() === currentYear && cDate.getMonth() === currentMonth;
    });

    const closingThisMonthValue = closingThisMonth.reduce(
      (sum, d) => sum + (Number(d.finalValue) || 0),
      0
    );

    const wonValue = wonDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
    const lostValue = lostDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
    const closedCount = wonDeals.length + lostDeals.length;
    const winRate = closedCount > 0 ? Math.round((wonDeals.length / closedCount) * 100) : 0;

    const overdueFollowUpsCount = dashboardSummary.kpis?.overdueFollowUpsCount !== undefined
      ? dashboardSummary.kpis.overdueFollowUpsCount
      : (dashboardSummary.overdueFollowUps?.length || 0);

    return {
      totalCount: deals.length,
      openCount: openDeals.length,
      openValue,
      weightedValue: Math.round(weightedValue),
      closingThisMonthCount: closingThisMonth.length,
      closingThisMonthValue,
      wonCount: wonDeals.length,
      wonValue,
      lostCount: lostDeals.length,
      lostValue,
      winRate,
      overdueFollowUpsCount,
    };
  }, [deals, dashboardSummary]);

  // ── Filtered & Sorted Deals ──
  const filteredDeals = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const nextMonth = (currentMonth + 1) % 12;
    const nextMonthYear = currentMonth === 11 ? currentYear + 1 : currentYear;

    return deals
      .filter((deal) => {
        const normStage = normalizeStage(deal.stage, deal.status);
        if (selectedStage !== 'all') {
          if (selectedStage === 'open') {
            if (normStage === 'Won' || normStage === 'Lost') return false;
          } else if (normStage !== selectedStage && deal.stage !== selectedStage) {
            return false;
          }
        }
        if (selectedClient !== 'all') {
          const cId = deal.client?._id || deal.client;
          if (String(cId) !== String(selectedClient)) return false;
        }
        if (selectedOwner !== 'all') {
          const oId = deal.owner?._id || deal.owner;
          if (String(oId) !== String(selectedOwner)) return false;
        }

        // Close Date Filter
        if (selectedCloseDate !== 'all') {
          if (!deal.expectedCloseDate) return false;
          const cDate = new Date(deal.expectedCloseDate);
          if (selectedCloseDate === 'this_month') {
            if (cDate.getFullYear() !== currentYear || cDate.getMonth() !== currentMonth) return false;
          } else if (selectedCloseDate === 'next_month') {
            if (cDate.getFullYear() !== nextMonthYear || cDate.getMonth() !== nextMonth) return false;
          } else if (selectedCloseDate === 'overdue') {
            if (cDate >= now || normStage === 'Won' || normStage === 'Lost') return false;
          }
        }

        // Deal Value Filter
        if (selectedValue !== 'all') {
          const val = Number(deal.finalValue) || 0;
          if (selectedValue === 'under_1l' && val >= 100000) return false;
          if (selectedValue === '1l_5l' && (val < 100000 || val > 500000)) return false;
          if (selectedValue === 'above_5l' && val <= 500000) return false;
        }

        // Search Filter
        if (search.trim()) {
          const q = search.toLowerCase();
          const title = (deal.title || '').toLowerCase();
          const company = (deal.client?.company || deal.client?.name || deal.company || '').toLowerCase();
          const service = (deal.service || '').toLowerCase();
          const dealId = (deal.dealId || '').toLowerCase();
          const contact = (deal.client?.contactPerson || deal.lead?.contactPerson || '').toLowerCase();
          if (!title.includes(q) && !company.includes(q) && !service.includes(q) && !dealId.includes(q) && !contact.includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'value_high') {
          return (Number(b.finalValue) || 0) - (Number(a.finalValue) || 0);
        }
        if (sortBy === 'value_low') {
          return (Number(a.finalValue) || 0) - (Number(b.finalValue) || 0);
        }
        if (sortBy === 'prob_high') {
          return (Number(b.probability) || 0) - (Number(a.probability) || 0);
        }
        if (sortBy === 'closing_soon') {
          if (!a.expectedCloseDate) return 1;
          if (!b.expectedCloseDate) return -1;
          return new Date(a.expectedCloseDate) - new Date(b.expectedCloseDate);
        }
        return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
      });
  }, [deals, selectedStage, selectedClient, selectedOwner, selectedCloseDate, selectedValue, search, sortBy]);

  // Active filters count
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedStage !== 'all') count++;
    if (selectedClient !== 'all') count++;
    if (selectedOwner !== 'all') count++;
    if (selectedCloseDate !== 'all') count++;
    if (selectedValue !== 'all') count++;
    if (search.trim()) count++;
    if (sortBy !== 'recent') count++;
    return count;
  }, [selectedStage, selectedClient, selectedOwner, selectedCloseDate, selectedValue, search, sortBy]);

  const handleResetFilters = () => {
    setSelectedStage('all');
    setSelectedClient('all');
    setSelectedOwner('all');
    setSelectedCloseDate('all');
    setSelectedValue('all');
    setSearch('');
    setSortBy('recent');
  };

  // Reset table page when filters change
  useEffect(() => {
    setTablePage(1);
  }, [selectedStage, selectedClient, selectedOwner, selectedCloseDate, selectedValue, search, sortBy]);

  // Paginated Deals for Table View
  const paginatedDeals = useMemo(() => {
    const start = (tablePage - 1) * tableLimit;
    return filteredDeals.slice(start, start + tableLimit);
  }, [filteredDeals, tablePage, tableLimit]);

  // ── Handlers: Open Drawer with Detailed Populate ──
  const handleOpenDealDrawer = async (deal) => {
    setSelectedDealForDrawer(deal);
    setDrawerTab('overview');
    setLoadingDrawerDetails(true);
    try {
      const res = await apiClient.get(`/bd/deals/${deal._id}`);
      if (res.data?.success && res.data.data) {
        setDrawerDetails({
          activities: res.data.data.activities || [],
          handovers: res.data.data.handovers || [],
          documents: res.data.data.documents || [],
        });
        if (res.data.data.deal) {
          setSelectedDealForDrawer(res.data.data.deal);
        }
      }
    } catch (err) {
      console.warn('Failed to load full deal details:', err);
    } finally {
      setLoadingDrawerDetails(false);
    }
  };

  // ── Handlers: Commercial Handover ──
  const handleOpenHandoverModal = (deal) => {
    if (deal.handover) {
      showToast('A commercial handover is already active for this deal.');
      return;
    }
    setHandoverDeal(deal);
    setHandoverForm({
      projectName: deal.title || `Project for ${deal.client?.company || deal.company || 'Client'}`,
      finalAmount: deal.finalValue || 0,
      scopeOfWork: deal.scopeOfWork || '',
      requirements: deal.requirements || '',
      deliverables: '',
      timeline: '6-8 weeks',
      startDate: new Date().toISOString().substring(0, 10),
      targetDeliveryDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10),
      paymentTerms: deal.paymentTerms || '50% Advance, 50% on Final Delivery & Acceptance',
      specialCommitments: deal.specialCommitments || '',
      bdNotes: deal.notes || '',
    });
    setShowHandoverModal(true);
  };

  const handleSubmitHandover = async (e) => {
    e.preventDefault();
    if (!handoverDeal) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post('/bd/handovers', {
        dealId: handoverDeal._id,
        isSubmit: true,
        status: 'Submitted',
        projectName: handoverForm.projectName,
        finalAmount: Number(handoverForm.finalAmount) || handoverDeal.finalValue,
        scopeOfWork: handoverForm.scopeOfWork,
        requirements: handoverForm.requirements,
        deliverables: handoverForm.deliverables,
        timeline: handoverForm.timeline,
        startDate: handoverForm.startDate || undefined,
        targetDeliveryDate: handoverForm.targetDeliveryDate || undefined,
        paymentTerms: handoverForm.paymentTerms,
        specialCommitments: handoverForm.specialCommitments,
        bdNotes: handoverForm.bdNotes,
      });

      if (res.data?.success) {
        showToast(`Commercial Handover (${res.data.data?.handoverId || 'HO'}) submitted to Delivery & PM!`);
        setShowHandoverModal(false);
        setHandoverDeal(null);
        await fetchDeals();
        if (onOpportunityMutated) onOpportunityMutated();
      }
    } catch (err) {
      console.error('Failed to create handover:', err);
      alert(err.response?.data?.message || 'Failed to create handover.');
    } finally {
      setSubmitting(false);
    }
  };

  // Group deals by stage for Kanban
  const stageGroups = useMemo(() => {
    const groups = {};
    STAGES.forEach((stage) => {
      groups[stage] = filteredDeals.filter((d) => normalizeStage(d.stage, d.status) === stage);
    });
    return groups;
  }, [filteredDeals]);

  // ── Handlers: Add / Edit Deal ──
  const handleOpenAddModal = (defaultClient = '') => {
    setEditingDeal(null);
    setFormState({
      title: '',
      client: defaultClient,
      company: '',
      service: '',
      value: '',
      probability: 50,
      stage: 'Identified',
      expectedCloseDate: '',
      expectedStartDate: new Date().toISOString().substring(0, 10),
      owner: user?.userId || '',
      notes: '',
    });
    setShowAddModal(true);
  };

  const handleOpenEditModal = (deal) => {
    setEditingDeal(deal);
    setFormState({
      title: deal.title || '',
      client: deal.client?._id || deal.client || '',
      company: deal.client?.company || deal.client?.name || deal.company || '',
      service: deal.service || '',
      value: deal.finalValue || '',
      probability: deal.probability !== undefined ? deal.probability : 50,
      stage: normalizeStage(deal.stage, deal.status) || 'Identified',
      expectedCloseDate: deal.expectedCloseDate ? deal.expectedCloseDate.substring(0, 10) : '',
      expectedStartDate: deal.expectedStartDate ? deal.expectedStartDate.substring(0, 10) : '',
      owner: deal.owner?._id || deal.owner || '',
      notes: deal.notes || '',
    });
    setShowEditModal(true);
  };

  const handleSubmitDealForm = async (e) => {
    e.preventDefault();
    if (!formState.title.trim()) {
      alert('Please enter a deal title.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        title: formState.title,
        client: formState.client || undefined,
        company: formState.company,
        service: formState.service,
        finalValue: Number(formState.value) || 0,
        value: Number(formState.value) || 0,
        probability: Number(formState.probability) || 50,
        stage: formState.stage,
        expectedCloseDate: formState.expectedCloseDate || undefined,
        expectedStartDate: formState.expectedStartDate || undefined,
        owner: formState.owner || user?.userId,
        notes: formState.notes,
      };

      if (editingDeal) {
        await apiClient.put(`/bd/deals/${editingDeal._id}`, payload);
        showToast('Deal updated successfully.');
        setShowEditModal(false);
      } else {
        await apiClient.post('/bd/deals', payload);
        showToast('New deal created successfully.');
        setShowAddModal(false);
      }

      await fetchDeals();
      if (onOpportunityMutated) onOpportunityMutated();
    } catch (err) {
      console.error('Failed to save deal:', err);
      alert(err.response?.data?.message || 'Failed to save deal.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Handler: Safe Archive Deal (Phase 7) ──
  const handleOpenArchiveModal = (deal) => {
    setDealToArchive(deal);
    setShowArchiveConfirmModal(true);
  };

  const handleExecuteArchiveDeal = async () => {
    if (!dealToArchive) return;
    setSubmitting(true);
    try {
      await apiClient.delete(`/bd/deals/${dealToArchive._id}`);
      showToast(`Opportunity "${dealToArchive.title}" archived successfully.`);
      setShowArchiveConfirmModal(false);
      if (selectedDealForDrawer?._id === dealToArchive._id) {
        setSelectedDealForDrawer(null);
      }
      setDealToArchive(null);
      await fetchDeals();
      if (onOpportunityMutated) onOpportunityMutated();
    } catch (err) {
      console.error('Failed to archive deal:', err);
      showToast(err.response?.data?.message || 'Failed to archive opportunity.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteDeal = handleOpenArchiveModal;

  // ── Handlers: Stage Transitions (Phase 8) ──
  const handleOpenStageModal = (deal, newStage = null) => {
    setStageDeal(deal);
    setTargetStage(newStage || deal.stage || 'Discussion');
    setStageNote('');
    setLostReason(deal.lostReason || 'Price');
    setCompetitorName(deal.competitor || '');
    setShowStageModal(true);
  };

  const handleSubmitStageChange = async (e) => {
    e.preventDefault();
    if (!stageDeal || !targetStage) return;
    setSubmitting(true);
    try {
      await apiClient.patch(`/bd/deals/${stageDeal._id}/stage`, {
        stage: targetStage,
        note: stageNote,
        lostReason: targetStage === 'Lost' ? lostReason : undefined,
        competitor: targetStage === 'Lost' ? competitorName : undefined,
      });

      showToast(`Deal stage updated to "${targetStage}".`);
      setShowStageModal(false);
      const wonDeal = stageDeal;
      setStageDeal(null);
      await fetchDeals();
      if (onOpportunityMutated) onOpportunityMutated();

      // If marked Won, prompt for Handover initiation
      if (targetStage === 'Won') {
        setTimeout(() => {
          handleOpenHandoverModal(wonDeal);
        }, 300);
      }
    } catch (err) {
      console.error('Failed to change stage:', err);
      showToast(err.response?.data?.message || 'Failed to change stage.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Handlers: Follow-up Scheduling ──
  const handleOpenFollowUpModal = (deal) => {
    setFollowUpDeal(deal);
    setFollowUpForm({
      type: 'Call',
      title: `Follow-up on ${deal.title}`,
      date: new Date().toISOString().substring(0, 10),
      time: '11:00 AM',
      notes: '',
    });
    setShowFollowUpModal(true);
  };

  const handleSubmitFollowUp = async (e) => {
    e.preventDefault();
    if (!followUpDeal) return;
    setSubmitting(true);
    try {
      await apiClient.post('/bd/activities', {
        type: followUpForm.type,
        title: followUpForm.title,
        notes: followUpForm.notes,
        followUpDate: followUpForm.date,
        followUpTime: followUpForm.time,
        isFollowUp: true,
        client: followUpDeal.client?._id || followUpDeal.client,
        deal: followUpDeal._id,
        status: 'Scheduled',
        priority: 'High',
      });

      showToast(`Follow-up scheduled for ${followUpForm.date}.`);
      setShowFollowUpModal(false);
      setFollowUpDeal(null);
      await fetchDeals();
    } catch (err) {
      console.error('Failed to schedule follow-up:', err);
      alert(err.response?.data?.message || 'Failed to schedule follow-up.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="opp-workspace-container">
      {/* ── Toast Notification ── */}
      {toastMessage && (
        <div className="opp-toast-alert">
          <span>✓ {toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage('')}
            className="opp-toast-close"
          >
            &times;
          </button>
        </div>
      )}

      {/* ── Deals Page Header (Phase 2.2) ── */}
      <div className="opp-header-bar">
        <div className="opp-header-info">
          <h2>Deals &amp; Opportunities</h2>
          <p>Manage your sales pipeline, track deal progress, and convert won opportunities into commercial handovers.</p>
        </div>
        <div className="opp-header-actions">
          <button
            type="button"
            className={`opp-btn opp-btn-ai ${showAIAssistant ? 'active' : ''}`}
            onClick={() => setShowAIAssistant((prev) => !prev)}
            title="Open Sales Pipeline Intelligence AI Assistant"
          >
            <SparkleIcon />
            <span>AI Assistant</span>
            <span className="opp-btn-ai-pill">Active</span>
          </button>
          <button
            type="button"
            className="opp-btn opp-btn-secondary"
            onClick={() => fetchDeals(true)}
            title="Refresh pipeline from database"
            disabled={refreshing}
          >
            <RefreshIcon spin={refreshing} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="opp-btn opp-btn-primary"
            onClick={() => handleOpenAddModal()}
          >
            <PlusIcon />
            <span>+ New Deal</span>
          </button>
        </div>
      </div>

      {/* ── Seven Responsive KPI Cards (Phase 2.3) ── */}
      <section className="opp-metrics-grid opp-metrics-grid-7">
        {/* 1. Total Deals */}
        <div
          className={`opp-metric-card opp-metric-clickable ${selectedStage === 'all' && selectedCloseDate === 'all' ? 'opp-metric-active' : ''}`}
          onClick={handleResetFilters}
          title="Click to view all opportunities"
        >
          <div className="opp-metric-card-top">
            <span className="opp-metric-label">Total Deals</span>
            <div className="opp-metric-icon-wrap" style={{ background: '#f1f5f9', color: '#475569' }}>
              <BriefcaseIcon />
            </div>
          </div>
          <strong className="opp-metric-val">{summary.totalCount}</strong>
          <span className="opp-metric-sub">Total recorded opportunities</span>
        </div>

        {/* 2. Open Deals */}
        <div
          className={`opp-metric-card opp-metric-clickable ${selectedStage === 'open' ? 'opp-metric-active' : ''}`}
          onClick={() => setSelectedStage('open')}
          title="Click to filter active open opportunities"
        >
          <div className="opp-metric-card-top">
            <span className="opp-metric-label">Open Deals</span>
            <div className="opp-metric-icon-wrap" style={{ background: '#eff6ff', color: '#2563eb' }}>
              <TargetIcon />
            </div>
          </div>
          <strong className="opp-metric-val">{summary.openCount}</strong>
          <span className="opp-metric-sub">Active in sales pipeline</span>
        </div>

        {/* 3. Pipeline Value */}
        <div
          className={`opp-metric-card opp-metric-clickable ${sortBy === 'value_high' ? 'opp-metric-active' : ''}`}
          onClick={() => setSortBy('value_high')}
          title="Click to sort by highest deal value"
        >
          <div className="opp-metric-card-top">
            <span className="opp-metric-label">Pipeline Value</span>
            <div className="opp-metric-icon-wrap" style={{ background: '#fffbeb', color: '#d97706' }}>
              <TrendingUpIcon />
            </div>
          </div>
          <strong className="opp-metric-val">{formatINR(summary.openValue)}</strong>
          <span className="opp-metric-sub">Total unweighted volume</span>
        </div>

        {/* 4. Weighted Forecast */}
        <div
          className={`opp-metric-card opp-metric-clickable ${sortBy === 'prob_high' ? 'opp-metric-active' : ''}`}
          onClick={() => setSortBy('prob_high')}
          title="Click to sort by highest probability"
        >
          <div className="opp-metric-card-top">
            <span className="opp-metric-label">Weighted Forecast</span>
            <div className="opp-metric-icon-wrap" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
              <ScaleIcon />
            </div>
          </div>
          <strong className="opp-metric-val">{formatINR(summary.weightedValue)}</strong>
          <span className="opp-metric-sub">Factored by probability</span>
        </div>

        {/* 5. Closing This Month */}
        <div
          className={`opp-metric-card opp-metric-clickable ${selectedCloseDate === 'this_month' ? 'opp-metric-active' : ''}`}
          onClick={() => setSelectedCloseDate('this_month')}
          title="Click to filter deals closing this month"
        >
          <div className="opp-metric-card-top">
            <span className="opp-metric-label">Closing This Month</span>
            <div className="opp-metric-icon-wrap" style={{ background: '#fff7ed', color: '#ea580c' }}>
              <CalendarIcon />
            </div>
          </div>
          <strong className="opp-metric-val">{summary.closingThisMonthCount}</strong>
          <span className="opp-metric-sub">{formatINR(summary.closingThisMonthValue)} targeted</span>
        </div>

        {/* 6. Won Deals */}
        <div
          className={`opp-metric-card opp-metric-clickable ${selectedStage === 'Won' ? 'opp-metric-active' : ''}`}
          onClick={() => setSelectedStage('Won')}
          title="Click to filter Won deals"
        >
          <div className="opp-metric-card-top">
            <span className="opp-metric-label">Won Deals</span>
            <div className="opp-metric-icon-wrap" style={{ background: '#ecfdf5', color: '#059669' }}>
              <TrophyIcon />
            </div>
          </div>
          <strong className="opp-metric-val" style={{ color: '#059669' }}>
            {summary.wonCount}
          </strong>
          <span className="opp-metric-sub">{formatINR(summary.wonValue)} ({summary.winRate}% win rate)</span>
        </div>

        {/* 7. Lost Deals */}
        <div
          className={`opp-metric-card opp-metric-clickable ${selectedStage === 'Lost' ? 'opp-metric-active' : ''}`}
          onClick={() => setSelectedStage('Lost')}
          title="Click to filter Lost deals"
        >
          <div className="opp-metric-card-top">
            <span className="opp-metric-label">Lost Deals</span>
            <div className="opp-metric-icon-wrap" style={{ background: '#fef2f2', color: '#dc2626' }}>
              <CloseIcon />
            </div>
          </div>
          <strong className="opp-metric-val" style={{ color: '#dc2626' }}>
            {summary.lostCount}
          </strong>
          <span className="opp-metric-sub">{formatINR(summary.lostValue)} volume</span>
        </div>
      </section>

      {/* ── Search & Filter Toolbar (1.3) ── */}
      <section className="opp-toolbar">
        <div className="opp-search-group">
          <span className="opp-search-icon"><SearchIcon /></span>
          <input
            type="text"
            className="opp-search-input"
            placeholder="Search deals, company, service..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="opp-clear-search"
              title="Clear search"
            >
              <CloseIcon />
            </button>
          )}
        </div>

        <div className="opp-filter-controls">
          {/* Stage Filter */}
          <select
            className="opp-select"
            value={selectedStage}
            onChange={(e) => setSelectedStage(e.target.value)}
            aria-label="Filter by stage"
          >
            <option value="all">All Stages ({deals.length})</option>
            <option value="open">Active Open Deals ({summary.openCount})</option>
            {STAGES.map((st) => {
              const count = deals.filter((d) => normalizeStage(d.stage, d.status) === st).length;
              return (
                <option key={st} value={st}>
                  {st} ({count})
                </option>
              );
            })}
          </select>

          {/* Client Filter */}
          <select
            className="opp-select"
            value={selectedClient}
            onChange={(e) => setSelectedClient(e.target.value)}
            aria-label="Filter by client"
          >
            <option value="all">All Clients ({clients.length})</option>
            {clients.map((c) => (
              <option key={c._id} value={c._id}>
                {c.company || c.name}
              </option>
            ))}
          </select>

          {/* Owner Filter */}
          <select
            className="opp-select"
            value={selectedOwner}
            onChange={(e) => setSelectedOwner(e.target.value)}
            aria-label="Filter by owner"
          >
            <option value="all">All Owners</option>
            {employees.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.firstName} {emp.lastName || ''}
              </option>
            ))}
          </select>

          {/* Closing Date Filter */}
          <select
            className="opp-select"
            value={selectedCloseDate}
            onChange={(e) => setSelectedCloseDate(e.target.value)}
            aria-label="Filter by closing date"
          >
            <option value="all">All Close Dates</option>
            <option value="this_month">Closing This Month</option>
            <option value="next_month">Closing Next Month</option>
            <option value="overdue">Overdue Deals</option>
          </select>

          {/* Deal Value Filter */}
          <select
            className="opp-select"
            value={selectedValue}
            onChange={(e) => setSelectedValue(e.target.value)}
            aria-label="Filter by deal value"
          >
            <option value="all">All Values</option>
            <option value="under_1l">&lt; ₹1 Lakh</option>
            <option value="1l_5l">₹1L – ₹5 Lakh</option>
            <option value="above_5l">&gt; ₹5 Lakh</option>
          </select>

          {/* Sort By */}
          <select
            className="opp-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort deals"
          >
            <option value="recent">Recently Updated</option>
            <option value="value_high">Value (High to Low)</option>
            <option value="value_low">Value (Low to High)</option>
            <option value="closing_soon">Closing Soonest</option>
            <option value="prob_high">Highest Probability</option>
          </select>

          {/* Active Filters & Reset */}
          {activeFiltersCount > 0 && (
            <div className="opp-active-filters-wrap">
              <span className="opp-active-badge">
                <FilterIcon />
                <span>{activeFiltersCount} active</span>
              </span>
              <button
                type="button"
                className="opp-btn-clear-filters"
                onClick={handleResetFilters}
                title="Clear all active filters"
              >
                Clear Filters
              </button>
            </div>
          )}

          {/* View Toggle */}
          <div className="opp-view-toggle">
            <button
              type="button"
              className={`opp-view-btn ${viewMode === 'board' ? 'active' : ''}`}
              onClick={() => setViewMode('board')}
              title="Kanban Pipeline Board"
            >
              <BoardIcon />
              <span>Board</span>
            </button>
            <button
              type="button"
              className={`opp-view-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
              title="Detailed Table View"
            >
              <TableIcon />
              <span>Table</span>
            </button>
          </div>
        </div>
      </section>

      {/* ── Main Workspace Body ── */}
      {loading ? (
        <div className="opp-loading-box">
          <div className="opp-loading-spinner" />
          <strong>Loading Deals Pipeline…</strong>
          <span>Connecting to MongoDB Atlas.</span>
        </div>
      ) : error ? (
        <div className="opp-error-box">
          <div>
            <strong>Unable to load deals:</strong> {error}
          </div>
          <button
            type="button"
            className="opp-btn opp-btn-sm"
            onClick={() => fetchDeals()}
            style={{ background: '#dc2626', color: '#ffffff' }}
          >
            Retry
          </button>
        </div>
      ) : filteredDeals.length === 0 ? (
        <div className="opp-empty-box">
          <div className="opp-empty-icon"><BriefcaseIcon /></div>
          <h4>No deals found</h4>
          <p>
            {deals.length === 0
              ? 'Start by creating your first deal to begin tracking revenue and milestones through the sales pipeline.'
              : 'No deals match your active filters. Try resetting filters to display all pipeline deals.'}
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
            <button
              type="button"
              className="opp-btn opp-btn-primary"
              onClick={() => handleOpenAddModal()}
            >
              <PlusIcon />
              <span>Create Deal</span>
            </button>
            {deals.length > 0 && (
              <button
                type="button"
                className="opp-btn opp-btn-secondary"
                onClick={handleResetFilters}
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'board' ? (
        /* ── KANBAN PIPELINE BOARD (1.4) ── */
        <div className="opp-board-scroll">
          <div className="opp-board-grid">
            {STAGES.map((stageName) => {
              const stageDeals = stageGroups[stageName] || [];
              const stageTotalVal = stageDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
              const dotColor = STAGE_DOT_COLORS[stageName] || '#2563eb';

              return (
                <div
                  key={stageName}
                  className="opp-board-col"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, stageName)}
                >
                  {/* Column Header */}
                  <div className="opp-col-head">
                    <div className="opp-col-title-group">
                      <span className="opp-col-dot" style={{ background: dotColor }} />
                      <span className="opp-col-name">{stageName}</span>
                      <span className="opp-col-count-pill">{stageDeals.length}</span>
                    </div>
                    <span className="opp-col-total-val">{formatINR(stageTotalVal)}</span>
                  </div>

                  {/* Cards List */}
                  <div className="opp-col-cards-list">
                    {stageDeals.length === 0 ? (
                      <div className="opp-col-empty">
                        No deals in {stageName}
                      </div>
                    ) : (
                      stageDeals.map((deal) => {
                        const prob = deal.probability !== undefined ? deal.probability : 50;
                        const clientName = deal.client?.company || deal.client?.name || deal.company || 'Direct Client';
                        const ownerName = deal.owner?.firstName
                          ? `${deal.owner.firstName} ${deal.owner.lastName || ''}`.trim()
                          : deal.ownerName || 'BD Team';
                        const initials = getInitials(deal.owner, ownerName);
                        const avatarBg = getAvatarColor(ownerName);
                        const isOverdue = deal.expectedCloseDate && new Date(deal.expectedCloseDate) < new Date() && stageName !== 'Won' && stageName !== 'Lost';

                        return (
                          <div
                            key={deal._id}
                            className="opp-deal-card"
                            draggable
                            onDragStart={(e) => handleDragStart(e, deal._id)}
                            onClick={() => handleOpenDealDrawer(deal)}
                          >
                            {/* Card Header: Title & Code */}
                            <div className="opp-card-head">
                              <h4 className="opp-card-title" title={deal.title}>{deal.title}</h4>
                              {deal.dealId && <span className="opp-card-code">{deal.dealId}</span>}
                            </div>

                            {/* Company / Client Meta */}
                            <div className="opp-card-client-meta">
                              <span className="opp-meta-icon"><BuildingIcon /></span>
                              <span className="opp-company-text" title={clientName}>{clientName}</span>
                              {deal.service && <span className="opp-service-tag">• {deal.service}</span>}
                            </div>

                            {/* Value and Probability */}
                            <div className="opp-card-val-row">
                              <span className="opp-card-val">{formatINR(deal.finalValue)}</span>
                              <span className="opp-card-prob-badge">{prob}% Prob</span>
                            </div>

                            {/* Thin Progress Indicator */}
                            <div className="opp-prob-bar-bg">
                              <div
                                className="opp-prob-bar-fill"
                                style={{ width: `${Math.min(100, Math.max(0, prob))}%` }}
                              />
                            </div>

                            {/* Close Date */}
                            <div className="opp-card-date-row">
                              <span className={`opp-card-date ${isOverdue ? 'overdue' : ''}`}>
                                <CalendarIcon />
                                <span>
                                  {deal.expectedCloseDate
                                    ? (isOverdue ? `Overdue: ${formatDate(deal.expectedCloseDate)}` : `Close: ${formatDate(deal.expectedCloseDate)}`)
                                    : 'No close date'}
                                </span>
                              </span>
                            </div>

                            {/* Owner Avatar & Status Badges */}
                            <div className="opp-card-owner-row">
                              <div className="opp-owner-info" title={`Owner: ${ownerName}`}>
                                <span className="opp-owner-avatar" style={{ background: avatarBg }}>
                                  {initials}
                                </span>
                                <span className="opp-owner-name">{ownerName}</span>
                              </div>

                              <div className="opp-badge-group">
                                {deal.priority && deal.priority !== 'Medium' && (
                                  <span className={`opp-prio-badge prio-${deal.priority.toLowerCase()}`}>
                                    {deal.priority}
                                  </span>
                                )}
                                {stageName === 'Won' && deal.handover && (
                                  <span className="opp-handover-pill" title="Commercial Handover Active">
                                    📋 Handover
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Footer Quick Actions */}
                            <div className="opp-card-footer" onClick={(e) => e.stopPropagation()}>
                              <div className="opp-card-actions">
                                <button
                                  type="button"
                                  className="opp-action-btn"
                                  onClick={() => handleOpenFollowUpModal(deal)}
                                  title="Schedule follow-up"
                                >
                                  <ClockIcon />
                                </button>
                                <button
                                  type="button"
                                  className="opp-action-btn"
                                  onClick={() => handleOpenEditModal(deal)}
                                  title="Edit deal"
                                >
                                  <EditIcon />
                                </button>
                                {stageName === 'Won' && !deal.handover && (
                                  <button
                                    type="button"
                                    className="opp-action-btn opp-btn-handover"
                                    onClick={() => handleOpenHandoverModal(deal)}
                                    title="Initiate Commercial Handover"
                                  >
                                    <HandoverIcon />
                                  </button>
                                )}
                                {stageName !== 'Won' && stageName !== 'Lost' && (
                                  <>
                                    <button
                                      type="button"
                                      className="opp-action-btn opp-btn-won"
                                      onClick={() => handleOpenStageModal(deal, 'Won')}
                                      title="Mark Won"
                                    >
                                      <CheckIcon />
                                    </button>
                                    <button
                                      type="button"
                                      className="opp-action-btn opp-btn-lost"
                                      onClick={() => handleOpenStageModal(deal, 'Lost')}
                                      title="Mark Lost"
                                    >
                                      <CloseIcon />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  className="opp-action-btn opp-btn-del"
                                  onClick={() => handleDeleteDeal(deal)}
                                  title="Delete deal"
                                >
                                  <TrashIcon />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ── TABLE VIEW (Phase 3: Deals Register Table) ── */
        <div className="opp-table-container">
          <table className="opp-table">
            <thead>
              <tr>
                <th style={{ minWidth: '180px' }}>Deal / Opportunity</th>
                <th style={{ minWidth: '120px', whiteSpace: 'nowrap' }}>Deal ID</th>
                <th style={{ minWidth: '130px' }}>Client</th>
                <th style={{ minWidth: '100px' }}>Contact</th>
                <th style={{ minWidth: '125px' }}>Deal Owner</th>
                <th style={{ minWidth: '85px' }}>Stage</th>
                <th style={{ minWidth: '95px' }}>Deal Value</th>
                <th style={{ minWidth: '85px' }}>Probability</th>
                <th style={{ minWidth: '95px', whiteSpace: 'nowrap' }}>Expected Close</th>
                <th style={{ minWidth: '90px', whiteSpace: 'nowrap' }}>Last Updated</th>
                <th style={{ minWidth: '320px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedDeals.map((deal) => {
                const prob = deal.probability !== undefined ? deal.probability : 50;
                const val = Number(deal.finalValue) || 0;
                const clientName = deal.client?.company || deal.client?.name || deal.company || '—';
                const contactPerson = deal.client?.contactPerson || deal.lead?.contactPerson || '—';
                const ownerName = deal.owner?.firstName
                  ? `${deal.owner.firstName} ${deal.owner.lastName || ''}`.trim()
                  : deal.ownerName || 'BD Team';
                const initials = getInitials(deal.owner, ownerName);
                const avatarBg = getAvatarColor(ownerName);
                const normStage = normalizeStage(deal.stage, deal.status);
                const isOverdue = deal.expectedCloseDate && new Date(deal.expectedCloseDate) < new Date() && normStage !== 'Won' && normStage !== 'Lost';

                return (
                  <tr
                    key={deal._id}
                    className="opp-table-row"
                    onClick={() => handleOpenDealDrawer(deal)}
                  >
                    <td>
                      <div className="opp-table-deal-cell">
                        <strong className="opp-table-deal-title" title={deal.title}>{deal.title}</strong>
                        {deal.service && <span className="opp-table-deal-service">{deal.service}</span>}
                      </div>
                    </td>
                    <td>
                      <code className="opp-deal-id-code">{deal.dealId || 'DEAL'}</code>
                    </td>
                    <td>
                      <span className="opp-table-client-name" title={clientName}>{clientName}</span>
                    </td>
                    <td>
                      <span className="opp-table-contact-name" title={contactPerson}>{contactPerson}</span>
                    </td>
                    <td>
                      <div className="opp-owner-info">
                        <span className="opp-owner-avatar" style={{ background: avatarBg }}>
                          {initials}
                        </span>
                        <span className="opp-owner-name">{ownerName}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`opp-stage-pill opp-stage-${normStage.toLowerCase()}`}>
                        {normStage}
                      </span>
                    </td>
                    <td>
                      <strong className="opp-table-val-cell">{formatINR(val)}</strong>
                    </td>
                    <td>
                      <div className="opp-table-prob-wrap">
                        <div className="opp-table-prob-bar">
                          <div className="opp-table-prob-fill" style={{ width: `${prob}%` }} />
                        </div>
                        <span className="opp-table-prob-text">{prob}%</span>
                      </div>
                    </td>
                    <td>
                      <span className={`opp-table-date-cell ${isOverdue ? 'opp-date-overdue' : ''}`}>
                        {formatDate(deal.expectedCloseDate)}
                        {isOverdue && <span className="opp-overdue-tag">Overdue</span>}
                      </span>
                    </td>
                    <td>
                      <span className="opp-table-date-cell">{formatDate(deal.updatedAt || deal.createdAt)}</span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                      <div className="opp-table-actions-group">
                        <button
                          type="button"
                          className="opp-action-text-btn opp-action-btn-view"
                          onClick={() => handleOpenDealDrawer(deal)}
                          title="View deal details, timeline & commercial docs"
                        >
                          <EyeIcon />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          className="opp-action-text-btn opp-action-btn-edit"
                          onClick={() => handleOpenEditModal(deal)}
                          title="Edit deal fields"
                        >
                          <EditIcon />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="opp-action-text-btn opp-action-btn-stage"
                          onClick={() => handleOpenStageModal(deal)}
                          title="Update opportunity stage"
                        >
                          <StageIcon />
                          <span>Update Stage</span>
                        </button>
                        {normStage === 'Won' && !deal.handover && (
                          <button
                            type="button"
                            className="opp-action-text-btn opp-action-btn-handover"
                            onClick={() => handleOpenHandoverModal(deal)}
                            title="Initiate Commercial Handover"
                          >
                            <HandoverIcon />
                            <span>Handover</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="opp-action-text-btn opp-action-btn-archive"
                          onClick={() => handleOpenArchiveModal(deal)}
                          title="Archive opportunity"
                        >
                          <ArchiveIcon />
                          <span>Archive</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Table Pagination */}
          <div className="opp-pagination">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <span>
                Showing <strong>{paginatedDeals.length}</strong> of <strong>{filteredDeals.length}</strong> deals
              </span>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: '#64748b' }}>
                <span>Per page:</span>
                <select
                  className="opp-select"
                  style={{ height: '28px', padding: '0.2rem 0.5rem', minWidth: '70px', fontSize: '0.8rem' }}
                  value={tableLimit}
                  onChange={(e) => {
                    setTableLimit(Number(e.target.value));
                    setTablePage(1);
                  }}
                >
                  <option value={5}>5</option>
                  <option value={8}>8 (Default)</option>
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </label>
            </div>
            <div className="opp-pagination-btns">
              <button
                type="button"
                className="opp-btn opp-btn-sm opp-btn-secondary"
                disabled={tablePage <= 1}
                onClick={() => setTablePage((p) => Math.max(1, p - 1))}
              >
                ◀ Previous
              </button>
              <span style={{ padding: '0 0.5rem', fontWeight: 600 }}>
                Page {tablePage} of {Math.ceil(filteredDeals.length / tableLimit) || 1}
              </span>
              <button
                type="button"
                className="opp-btn opp-btn-sm opp-btn-secondary"
                disabled={tablePage * tableLimit >= filteredDeals.length}
                onClick={() => setTablePage((p) => p + 1)}
              >
                Next ▶
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── LOWER DASHBOARD SECTIONS (2) ── */}
      <section className="opp-supporting-grid">
        {/* 2.1 Pipeline by Stage */}
        <div className="opp-supporting-card">
          <div className="opp-supporting-card-header">
            <div className="opp-supporting-title-group">
              <span className="opp-supporting-badge" style={{ background: '#eff6ff', color: '#2563eb' }}>Pipeline</span>
              <h4>Pipeline by Stage</h4>
            </div>
            <span className="opp-supporting-sub-metric">{formatINR(summary.openValue)} Active</span>
          </div>

          <div className="opp-stage-bars-list">
            {STAGES.map((st) => {
              const stageDeals = deals.filter((d) => normalizeStage(d.stage, d.status) === st);
              const totalVal = stageDeals.reduce((sum, d) => sum + (Number(d.finalValue) || 0), 0);
              const share = summary.openValue > 0 && st !== 'Won' && st !== 'Lost'
                ? Math.round((totalVal / summary.openValue) * 100)
                : 0;

              return (
                <div
                  key={st}
                  className="opp-stage-bar-row"
                  onClick={() => setSelectedStage(selectedStage === st ? 'all' : st)}
                  title={`Click to filter by ${st}`}
                >
                  <div className="opp-stage-bar-meta">
                    <span className="opp-stage-bar-label">
                      <span className={`opp-stage-pill opp-stage-${st.toLowerCase()}`}>
                        {st}
                      </span>
                    </span>
                    <div className="opp-stage-bar-counts">
                      <span className="opp-stage-count-tag">{stageDeals.length} deals</span>
                      <span className="opp-stage-value-tag">{formatINR(totalVal)}</span>
                      {st !== 'Won' && st !== 'Lost' && (
                        <span style={{ fontSize: '0.7rem', color: '#64748b', minWidth: '32px', textAlign: 'right' }}>
                          {share}%
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="opp-stage-bar-bg">
                    <div
                      className="opp-stage-bar-fill"
                      style={{
                        width: `${Math.min(100, st === 'Won' ? 100 : share)}%`,
                        background: STAGE_DOT_COLORS[st] || '#2563eb',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2.2 Deal Follow-ups & Actions (Overdue & Upcoming) */}
        <div className="opp-supporting-card">
          <div className="opp-supporting-card-header">
            <div className="opp-supporting-title-group">
              <span className="opp-supporting-badge" style={{ background: '#fef3c7', color: '#d97706' }}>Action</span>
              <h4>Deal Follow-ups &amp; Touchpoints</h4>
            </div>
            <div className="opp-followup-tabs">
              <button
                type="button"
                className={`opp-followup-tab-btn ${activeFollowUpTab === 'overdue' ? 'active' : ''}`}
                onClick={() => setActiveFollowUpTab('overdue')}
              >
                <span>Overdue</span>
                {dashboardSummary.overdueFollowUps?.length > 0 && (
                  <span style={{ background: '#dc2626', color: '#fff', padding: '0.05rem 0.35rem', borderRadius: '999px', fontSize: '0.68rem' }}>
                    {dashboardSummary.overdueFollowUps.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                className={`opp-followup-tab-btn ${activeFollowUpTab === 'upcoming' ? 'active' : ''}`}
                onClick={() => setActiveFollowUpTab('upcoming')}
              >
                <span>Upcoming</span>
                {dashboardSummary.upcomingFollowUps?.length > 0 && (
                  <span style={{ background: '#2563eb', color: '#fff', padding: '0.05rem 0.35rem', borderRadius: '999px', fontSize: '0.68rem' }}>
                    {dashboardSummary.upcomingFollowUps.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {activeFollowUpTab === 'overdue' ? (
            dashboardSummary.overdueFollowUps?.length > 0 ? (
              <div className="opp-followup-list">
                {dashboardSummary.overdueFollowUps.map((act) => (
                  <div key={act._id} className="opp-followup-item overdue">
                    <div className="opp-followup-info">
                      <strong className="opp-followup-title">{act.title || 'Deal Follow-up'}</strong>
                      <div className="opp-followup-meta">
                        <span>{act.deal?.dealId || 'DEAL'}</span>
                        <span>•</span>
                        <span>{act.client?.company || act.client?.name || 'N/A'}</span>
                        <span className="opp-followup-date-badge overdue">
                          Due: {formatDate(act.followUpDate)}
                        </span>
                      </div>
                    </div>
                    <div className="opp-followup-actions">
                      <button
                        type="button"
                        className="opp-btn opp-btn-sm"
                        style={{ background: '#059669', color: '#ffffff', padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                        onClick={() => handleCompleteFollowUp(act._id)}
                        title="Mark Completed"
                      >
                        ✓ Done
                      </button>
                      <button
                        type="button"
                        className="opp-btn opp-btn-sm opp-btn-secondary"
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                        onClick={() => handleRescheduleFollowUp(act)}
                        title="Reschedule Date"
                      >
                        Reschedule
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="opp-supporting-empty">
                No overdue follow-ups! All deal interactions are on track.
              </div>
            )
          ) : (
            dashboardSummary.upcomingFollowUps?.length > 0 ? (
              <div className="opp-followup-list">
                {dashboardSummary.upcomingFollowUps.map((act) => (
                  <div key={act._id} className="opp-followup-item upcoming">
                    <div className="opp-followup-info">
                      <strong className="opp-followup-title">{act.title || 'Follow-up'}</strong>
                      <div className="opp-followup-meta">
                        <span>{act.deal?.dealId || 'DEAL'}</span>
                        <span>•</span>
                        <span>{act.client?.company || act.client?.name || 'N/A'}</span>
                        <span className="opp-followup-date-badge upcoming">
                          {formatDate(act.followUpDate)}
                        </span>
                      </div>
                    </div>
                    <div className="opp-followup-actions">
                      <button
                        type="button"
                        className="opp-btn opp-btn-sm"
                        style={{ background: '#059669', color: '#ffffff', padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                        onClick={() => handleCompleteFollowUp(act._id)}
                        title="Mark Completed"
                      >
                        ✓ Done
                      </button>
                      <button
                        type="button"
                        className="opp-btn opp-btn-sm opp-btn-secondary"
                        style={{ padding: '0.2rem 0.5rem', fontSize: '0.72rem' }}
                        onClick={() => handleRescheduleFollowUp(act)}
                        title="Reschedule Date"
                      >
                        Reschedule
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="opp-supporting-empty">
                No upcoming follow-ups scheduled for the next 30 days.
              </div>
            )
          )}
        </div>

        {/* 2.3 Closing Soon */}
        <div className="opp-supporting-card">
          <div className="opp-supporting-card-header">
            <div className="opp-supporting-title-group">
              <span className="opp-supporting-badge" style={{ background: '#fff7ed', color: '#ea580c' }}>Timeline</span>
              <h4>Closing Soonest</h4>
            </div>
            <span className="opp-supporting-sub-metric">
              {dashboardSummary.closingSoon?.length || 0} Deals Targeted
            </span>
          </div>

          {dashboardSummary.closingSoon?.length > 0 ? (
            <div className="opp-mini-deal-list">
              {dashboardSummary.closingSoon.map((deal) => (
                <div
                  key={deal._id}
                  className="opp-mini-deal-item"
                  onClick={() => handleOpenDealDrawer(deal)}
                  title="Click to view full deal"
                >
                  <div className="opp-mini-deal-left">
                    <strong className="opp-mini-deal-title">{deal.title}</strong>
                    <span className="opp-mini-deal-client">
                      {deal.client?.company || deal.client?.name || deal.company || 'Client'} • {deal.dealId || 'DEAL'}
                    </span>
                  </div>
                  <div className="opp-mini-deal-right">
                    <span className="opp-mini-deal-val">{formatINR(deal.finalValue)}</span>
                    <span className="opp-mini-deal-sub">
                      Target: {formatDate(deal.expectedCloseDate)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="opp-supporting-empty">
              No active deals with upcoming target close dates.
            </div>
          )}
        </div>

        {/* 2.4 Recently Updated Deals */}
        <div className="opp-supporting-card">
          <div className="opp-supporting-card-header">
            <div className="opp-supporting-title-group">
              <span className="opp-supporting-badge" style={{ background: '#f5f3ff', color: '#7c3aed' }}>Audit</span>
              <h4>Recently Updated Deals</h4>
            </div>
            <span className="opp-supporting-sub-metric">Atlas Live Sync</span>
          </div>

          {dashboardSummary.recentlyUpdated?.length > 0 ? (
            <div className="opp-mini-deal-list">
              {dashboardSummary.recentlyUpdated.map((deal) => (
                <div
                  key={deal._id}
                  className="opp-mini-deal-item"
                  onClick={() => handleOpenDealDrawer(deal)}
                  title="Click to view full deal"
                >
                  <div className="opp-mini-deal-left">
                    <strong className="opp-mini-deal-title">{deal.title}</strong>
                    <span className="opp-mini-deal-client">
                      {deal.client?.company || deal.client?.name || deal.company || 'Client'} •{' '}
                      <span className={`opp-stage-pill opp-stage-${(deal.stage || 'Identified').toLowerCase()}`} style={{ padding: '0.05rem 0.35rem', fontSize: '0.68rem' }}>
                        {deal.stage || 'Identified'}
                      </span>
                    </span>
                  </div>
                  <div className="opp-mini-deal-right">
                    <span className="opp-mini-deal-val">{formatINR(deal.finalValue)}</span>
                    <span className="opp-mini-deal-sub">
                      Updated: {formatDate(deal.updatedAt || deal.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="opp-supporting-empty">
              No recent deal updates found.
            </div>
          )}
        </div>
      </section>

      {/* ── DETAIL DRAWER WITH TABS ── */}
      {selectedDealForDrawer && (
        <div className="opp-drawer-overlay" onClick={() => setSelectedDealForDrawer(null)}>
          <div className="opp-drawer-content" onClick={(e) => e.stopPropagation()}>
            <div className="opp-drawer-header">
              <div>
                <span className="opp-card-code">{selectedDealForDrawer.dealId || 'DEAL'}</span>
                <h3 style={{ margin: '0.35rem 0 0 0', fontSize: '1.25rem', color: '#0f172a' }}>
                  {selectedDealForDrawer.title}
                </h3>
              </div>
              <button
                type="button"
                className="opp-modal-close-btn"
                onClick={() => setSelectedDealForDrawer(null)}
              >
                <CloseIcon />
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="opp-drawer-tabs">
              <button
                type="button"
                className={`opp-drawer-tab-btn ${drawerTab === 'overview' ? 'active' : ''}`}
                onClick={() => setDrawerTab('overview')}
              >
                Overview
              </button>
              <button
                type="button"
                className={`opp-drawer-tab-btn ${drawerTab === 'documents' ? 'active' : ''}`}
                onClick={() => setDrawerTab('documents')}
              >
                Commercial Docs ({drawerDetails.documents?.length || 0})
              </button>
              <button
                type="button"
                className={`opp-drawer-tab-btn ${drawerTab === 'handover' ? 'active' : ''}`}
                onClick={() => setDrawerTab('handover')}
              >
                Handover {selectedDealForDrawer.handover ? '✓' : ''}
              </button>
              <button
                type="button"
                className={`opp-drawer-tab-btn ${drawerTab === 'history' ? 'active' : ''}`}
                onClick={() => setDrawerTab('history')}
              >
                Stage History ({selectedDealForDrawer.stageHistory?.length || 0})
              </button>
            </div>

            <div className="opp-drawer-body">
              {/* Stage & Value Highlight Card */}
              <div className="opp-drawer-value-highlight">
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', display: 'block', fontWeight: 600 }}>
                    Contract Deal Value
                  </span>
                  <strong style={{ fontSize: '1.45rem', color: '#059669' }}>
                    {formatINR(selectedDealForDrawer.finalValue)}
                  </strong>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span className={`opp-stage-pill opp-stage-${(selectedDealForDrawer.stage || 'Identified').toLowerCase()}`}>
                    {selectedDealForDrawer.stage}
                  </span>
                  <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b', marginTop: '0.3rem' }}>
                    {selectedDealForDrawer.probability || 50}% probability (Weighted: {formatINR(Math.round((selectedDealForDrawer.finalValue || 0) * ((selectedDealForDrawer.probability || 50) / 100)))})
                  </span>
                </div>
              </div>

              {/* TAB 1: OVERVIEW */}
              {drawerTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {/* Client Information */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', color: '#0f172a' }}>Client Details</h4>
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.85rem', fontSize: '0.825rem' }}>
                      <p style={{ margin: '0 0 0.35rem 0' }}>
                        <strong>Company:</strong>{' '}
                        {selectedDealForDrawer.client?.company || selectedDealForDrawer.company || '—'}
                      </p>
                      <p style={{ margin: '0 0 0.35rem 0' }}>
                        <strong>Contact Person:</strong>{' '}
                        {selectedDealForDrawer.client?.name || selectedDealForDrawer.client?.contactPerson || '—'}
                      </p>
                      {selectedDealForDrawer.client?.email && (
                        <p style={{ margin: '0 0 0.35rem 0' }}>
                          <strong>Email:</strong> {selectedDealForDrawer.client.email}
                        </p>
                      )}
                      {selectedDealForDrawer.client?._id && onOpenManageWorkspace && (
                        <button
                          type="button"
                          className="opp-btn opp-btn-sm opp-btn-secondary"
                          onClick={() => onOpenManageWorkspace(selectedDealForDrawer.client._id)}
                          style={{ marginTop: '0.4rem' }}
                        >
                          Open Client Workspace &rarr;
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Specifications */}
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', color: '#0f172a' }}>Deal Scope &amp; Terms</h4>
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.85rem', fontSize: '0.825rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      <div><strong>Service Offering:</strong> {selectedDealForDrawer.service || 'General Commercial'}</div>
                      <div><strong>Expected Close Date:</strong> {formatDate(selectedDealForDrawer.expectedCloseDate)}</div>
                      <div><strong>Expected Start Date:</strong> {formatDate(selectedDealForDrawer.expectedStartDate)}</div>
                      <div><strong>Payment Terms:</strong> {selectedDealForDrawer.paymentTerms || 'Standard Terms'}</div>
                      {selectedDealForDrawer.requirements && (
                        <div><strong>Requirements:</strong> {selectedDealForDrawer.requirements}</div>
                      )}
                      {selectedDealForDrawer.scopeOfWork && (
                        <div><strong>Scope of Work:</strong> {selectedDealForDrawer.scopeOfWork}</div>
                      )}
                      {selectedDealForDrawer.notes && (
                        <div style={{ marginTop: '0.4rem', padding: '0.5rem', background: '#f8fafc', borderRadius: '6px' }}>
                          <strong>Internal Notes:</strong> {selectedDealForDrawer.notes}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: COMMERCIAL DOCUMENTS */}
              {drawerTab === 'documents' && (
                <div>
                  <h4 style={{ margin: '0 0 0.65rem 0', fontSize: '0.85rem', color: '#0f172a' }}>Linked Commercial Documents</h4>
                  {loadingDrawerDetails ? (
                    <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>Loading linked documents...</div>
                  ) : drawerDetails.documents && drawerDetails.documents.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {drawerDetails.documents.map((doc) => (
                        <div
                          key={doc._id}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '8px',
                            padding: '0.75rem',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <span style={{ fontWeight: 700, fontFamily: 'monospace', color: '#2563eb' }}>{doc.proposalNumber || doc.proposalId}</span>
                            <div style={{ fontWeight: 600, fontSize: '0.825rem', color: '#0f172a' }}>{doc.title}</div>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              Valid until: {formatDate(doc.validUntil)}
                            </span>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <strong style={{ fontSize: '0.9rem', color: '#059669', display: 'block' }}>{formatINR(doc.total || doc.grandTotal)}</strong>
                            <span className="opp-stage-pill" style={{ fontSize: '0.7rem' }}>{doc.status}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '8px', padding: '1.5rem', textAlign: 'center' }}>
                      <p style={{ margin: '0 0 0.5rem 0', fontSize: '0.825rem', color: '#64748b' }}>
                        No commercial proposals or quotations are linked directly to this deal yet.
                      </p>
                      <a
                        href="/dashboard/business-development?tab=commercial-documents"
                        className="opp-btn opp-btn-sm opp-btn-primary"
                        style={{ display: 'inline-flex', textDecoration: 'none' }}
                      >
                        Create Commercial Document &rarr;
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: COMMERCIAL HANDOVER */}
              {drawerTab === 'handover' && (
                <div>
                  <h4 style={{ margin: '0 0 0.65rem 0', fontSize: '0.85rem', color: '#0f172a' }}>Project Delivery Handover</h4>
                  {selectedDealForDrawer.stage !== 'Won' ? (
                    <div style={{ background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '8px', padding: '1rem', color: '#92400e', fontSize: '0.825rem' }}>
                      Commercial Handover to Delivery is unlocked once this deal is marked as <strong>Won</strong>.
                    </div>
                  ) : selectedDealForDrawer.handover ? (
                    <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <span style={{ fontWeight: 700, fontFamily: 'monospace', color: '#065f46' }}>
                          {selectedDealForDrawer.handover?.handoverId || 'HANDOVER CREATED'}
                        </span>
                        <span className="opp-handover-pill">{selectedDealForDrawer.handover?.status || 'Active'}</span>
                      </div>
                      <p style={{ margin: '0 0 0.35rem 0', fontSize: '0.825rem', color: '#064e3b' }}>
                        <strong>Project:</strong> {selectedDealForDrawer.handover?.projectName || selectedDealForDrawer.title}
                      </p>
                      <p style={{ margin: '0 0 0.35rem 0', fontSize: '0.825rem', color: '#064e3b' }}>
                        <strong>Contracted Amount:</strong> {formatINR(selectedDealForDrawer.handover?.finalAmount || selectedDealForDrawer.finalValue)}
                      </p>
                      <a
                        href="/dashboard/business-development?tab=handover"
                        className="opp-btn opp-btn-sm opp-btn-secondary"
                        style={{ marginTop: '0.5rem', display: 'inline-flex', textDecoration: 'none' }}
                      >
                        View in Handover Module &rarr;
                      </a>
                    </div>
                  ) : (
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1.25rem', textAlign: 'center' }}>
                      <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.85rem', color: '#334155' }}>
                        This deal is won! You can now submit the commercial handover package to the delivery and engineering team.
                      </p>
                      <button
                        type="button"
                        className="opp-btn opp-btn-primary opp-btn-handover"
                        onClick={() => {
                          const deal = selectedDealForDrawer;
                          setSelectedDealForDrawer(null);
                          handleOpenHandoverModal(deal);
                        }}
                      >
                        <HandoverIcon />
                        <span>Initiate Commercial Handover</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: STAGE HISTORY */}
              {drawerTab === 'history' && (
                <div>
                  <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.85rem', color: '#0f172a' }}>Stage Progression Audit</h4>
                  {selectedDealForDrawer.stageHistory?.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {selectedDealForDrawer.stageHistory.map((sh, idx) => (
                        <div
                          key={idx}
                          style={{
                            fontSize: '0.78rem',
                            background: '#f8fafc',
                            padding: '0.5rem 0.75rem',
                            borderRadius: '6px',
                            borderLeft: '3px solid #2563eb',
                          }}
                        >
                          <strong>{sh.fromStage ? `${sh.fromStage} → ` : ''}{sh.toStage}</strong>
                          <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem' }}>
                            {formatDate(sh.date)} {sh.changedByName ? `by ${sh.changedByName}` : ''}
                          </span>
                          {sh.note && <span style={{ color: '#334155', display: 'block', marginTop: '0.2rem' }}>{sh.note}</span>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: '0.825rem', color: '#64748b' }}>No stage transitions logged yet.</p>
                  )}
                </div>
              )}
            </div>

            <div className="opp-drawer-footer">
              <button
                type="button"
                className="opp-btn opp-btn-secondary"
                onClick={() => handleOpenFollowUpModal(selectedDealForDrawer)}
              >
                <ClockIcon />
                <span>Schedule Follow-up</span>
              </button>
              <button
                type="button"
                className="opp-btn opp-btn-primary"
                onClick={() => {
                  const deal = selectedDealForDrawer;
                  setSelectedDealForDrawer(null);
                  handleOpenEditModal(deal);
                }}
              >
                <EditIcon />
                <span>Edit Deal</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CREATE / EDIT DEAL MODAL (6) ── */}
      {(showAddModal || showEditModal) && (
        <div className="opp-modal-overlay" onClick={() => { setShowAddModal(false); setShowEditModal(false); }}>
          <div className="opp-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="opp-modal-head">
              <h3>{showEditModal ? 'Edit Sales Deal' : 'Create New Deal'}</h3>
              <button
                type="button"
                className="opp-modal-close-btn"
                onClick={() => { setShowAddModal(false); setShowEditModal(false); }}
              >
                <CloseIcon />
              </button>
            </div>

            <form onSubmit={handleSubmitDealForm}>
              <div className="opp-modal-body">
                <div className="opp-field-group">
                  <label className="opp-field-label">Deal Title *</label>
                  <input
                    type="text"
                    required
                    className="opp-field-input"
                    placeholder="e.g. Enterprise Cloud ERP Modernization"
                    value={formState.title}
                    onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                  />
                </div>

                <div className="opp-form-grid-2">
                  <div className="opp-field-group">
                    <label className="opp-field-label">Linked Client Account</label>
                    <select
                      className="opp-field-input"
                      value={formState.client}
                      onChange={(e) => {
                        const cId = e.target.value;
                        const cObj = clients.find((c) => String(c._id) === String(cId));
                        setFormState({
                          ...formState,
                          client: cId,
                          company: cObj?.company || cObj?.name || formState.company,
                        });
                      }}
                    >
                      <option value="">Select Existing Account</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.company || c.name} {c.clientCode ? `(${c.clientCode})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="opp-field-group">
                    <label className="opp-field-label">Company / Client Name</label>
                    <input
                      type="text"
                      className="opp-field-input"
                      placeholder="e.g. Acme Innovations Pvt Ltd"
                      value={formState.company}
                      onChange={(e) => setFormState({ ...formState, company: e.target.value })}
                    />
                  </div>
                </div>

                <div className="opp-form-grid-3">
                  <div className="opp-field-group">
                    <label className="opp-field-label">Deal Value (₹) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      className="opp-field-input"
                      placeholder="e.g. 450000"
                      value={formState.value}
                      onChange={(e) => setFormState({ ...formState, value: e.target.value })}
                    />
                  </div>

                  <div className="opp-field-group">
                    <label className="opp-field-label">Probability (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      className="opp-field-input"
                      value={formState.probability}
                      onChange={(e) => setFormState({ ...formState, probability: e.target.value })}
                    />
                  </div>

                  <div className="opp-field-group">
                    <label className="opp-field-label">Pipeline Stage</label>
                    <select
                      className="opp-field-input"
                      value={formState.stage}
                      onChange={(e) => setFormState({ ...formState, stage: e.target.value })}
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="opp-form-grid-2">
                  <div className="opp-field-group">
                    <label className="opp-field-label">Service / Scope</label>
                    <input
                      type="text"
                      className="opp-field-input"
                      placeholder="e.g. Custom Web App &amp; Cloud Migration"
                      value={formState.service}
                      onChange={(e) => setFormState({ ...formState, service: e.target.value })}
                    />
                  </div>

                  <div className="opp-field-group">
                    <label className="opp-field-label">Deal Owner</label>
                    <select
                      className="opp-field-input"
                      value={formState.owner}
                      onChange={(e) => setFormState({ ...formState, owner: e.target.value })}
                    >
                      <option value="">Current User ({user?.firstName ? `${user.firstName} ${user.lastName || ''}` : user?.email || 'Self'})</option>
                      {employees.map((emp) => (
                        <option key={emp._id} value={emp._id}>
                          {emp.firstName} {emp.lastName || ''} ({emp.employeeId || 'Staff'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="opp-form-grid-2">
                  <div className="opp-field-group">
                    <label className="opp-field-label">Expected Close Date</label>
                    <input
                      type="date"
                      className="opp-field-input"
                      value={formState.expectedCloseDate}
                      onChange={(e) => setFormState({ ...formState, expectedCloseDate: e.target.value })}
                    />
                  </div>

                  <div className="opp-field-group">
                    <label className="opp-field-label">Expected Start Date</label>
                    <input
                      type="date"
                      className="opp-field-input"
                      value={formState.expectedStartDate}
                      onChange={(e) => setFormState({ ...formState, expectedStartDate: e.target.value })}
                    />
                  </div>
                </div>

                <div className="opp-field-group">
                  <label className="opp-field-label">Notes &amp; Strategy</label>
                  <textarea
                    rows={3}
                    className="opp-field-input"
                    placeholder="Key decision makers, deal scope, and commercial terms..."
                    value={formState.notes}
                    onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="opp-modal-foot">
                <button
                  type="button"
                  className="opp-btn opp-btn-secondary"
                  onClick={() => { setShowAddModal(false); setShowEditModal(false); }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="opp-btn opp-btn-primary"
                >
                  {submitting ? 'Saving...' : showEditModal ? 'Update Deal' : 'Create Deal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── ADVANCE STAGE MODAL ── */}
      {showStageModal && stageDeal && (
        <div className="opp-modal-overlay" onClick={() => setShowStageModal(false)}>
          <div className="opp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="opp-modal-head">
              <h3>Advance Deal Stage</h3>
              <button
                type="button"
                className="opp-modal-close-btn"
                onClick={() => setShowStageModal(false)}
              >
                <CloseIcon />
              </button>
            </div>

            <form onSubmit={handleSubmitStageChange}>
              <div className="opp-modal-body">
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#475569' }}>
                  Moving <strong>{stageDeal.title}</strong> to{' '}
                  <span className={`opp-stage-pill opp-stage-${targetStage.toLowerCase()}`}>
                    {targetStage}
                  </span>
                </p>

                <div className="opp-field-group">
                  <label className="opp-field-label">Target Stage *</label>
                  <select
                    className="opp-field-input"
                    value={targetStage}
                    onChange={(e) => setTargetStage(e.target.value)}
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                {targetStage === 'Won' && (
                  <div style={{
                    padding: '0.65rem 0.85rem',
                    borderRadius: '6px',
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    fontSize: '0.8rem',
                    color: '#065f46',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}>
                    <span>🎉</span>
                    <span>
                      Marking as <strong>Won</strong> records a successful closure and unlocks the <strong>Commercial Handover</strong> workflow to Project Delivery.
                    </span>
                  </div>
                )}

                {targetStage === 'Lost' && (
                  <>
                    <div className="opp-field-group">
                      <label className="opp-field-label">Loss Reason *</label>
                      <select
                        className="opp-field-input"
                        value={lostReason}
                        onChange={(e) => setLostReason(e.target.value)}
                      >
                        <option value="Price">Price / Budget Constraint</option>
                        <option value="Competitor">Lost to Competitor</option>
                        <option value="Timing">Project Postponed / Timing</option>
                        <option value="Scope">Requirements Mismatch</option>
                        <option value="Responsive">Unresponsive / Dropped Contact</option>
                        <option value="Other">Other Strategic Reason</option>
                      </select>
                    </div>

                    {lostReason === 'Competitor' && (
                      <div className="opp-field-group">
                        <label className="opp-field-label">Competitor Name</label>
                        <input
                          type="text"
                          className="opp-field-input"
                          placeholder="e.g. Acme Tech, Competitor X..."
                          value={competitorName}
                          onChange={(e) => setCompetitorName(e.target.value)}
                        />
                      </div>
                    )}
                  </>
                )}

                <div className="opp-field-group">
                  <label className="opp-field-label">Transition Note</label>
                  <textarea
                    rows={2}
                    className="opp-field-input"
                    placeholder="Optional details for stage transition..."
                    value={stageNote}
                    onChange={(e) => setStageNote(e.target.value)}
                  />
                </div>
              </div>

              <div className="opp-modal-foot">
                <button
                  type="button"
                  className="opp-btn opp-btn-secondary"
                  onClick={() => setShowStageModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="opp-btn opp-btn-primary"
                >
                  {submitting ? 'Updating...' : `Confirm Stage -> ${targetStage}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── ARCHIVE CONFIRMATION MODAL (Phase 7) ── */}
      {showArchiveConfirmModal && dealToArchive && (
        <div className="opp-modal-overlay" onClick={() => setShowArchiveConfirmModal(false)}>
          <div className="opp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="opp-modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '8px',
                  background: '#fef2f2', color: '#dc2626',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '1rem'
                }}>
                  <ArchiveIcon />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', color: '#0f172a' }}>Archive Opportunity</h3>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Safe retention &amp; audit preservation</span>
                </div>
              </div>
              <button
                type="button"
                className="opp-modal-close-btn"
                onClick={() => setShowArchiveConfirmModal(false)}
              >
                <CloseIcon />
              </button>
            </div>

            <div className="opp-modal-body">
              <p style={{ margin: 0, fontSize: '0.875rem', color: '#334155', lineHeight: '1.45' }}>
                Are you sure you want to archive <strong>"{dealToArchive.title}"</strong> (Deal ID: <code>{dealToArchive.dealId || 'DEAL'}</code>)?
              </p>
              <div style={{
                marginTop: '0.75rem',
                padding: '0.65rem 0.85rem',
                borderRadius: '6px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                fontSize: '0.8rem',
                color: '#64748b',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem'
              }}>
                <div>• Preserves historical records, client associations, and audit trail.</div>
                <div>• Excludes opportunity from active pipeline forecasting and KPI counts.</div>
                <div>• Complies with data-retention policies.</div>
              </div>
            </div>

            <div className="opp-modal-foot">
              <button
                type="button"
                className="opp-btn opp-btn-secondary"
                onClick={() => setShowArchiveConfirmModal(false)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="opp-btn opp-btn-archive-confirm"
                onClick={handleExecuteArchiveDeal}
                disabled={submitting}
              >
                {submitting ? 'Archiving...' : 'Confirm Archive'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SCHEDULE FOLLOW-UP MODAL ── */}
      {showFollowUpModal && followUpDeal && (
        <div className="opp-modal-overlay" onClick={() => setShowFollowUpModal(false)}>
          <div className="opp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="opp-modal-head">
              <h3>Schedule Deal Follow-up</h3>
              <button
                type="button"
                className="opp-modal-close-btn"
                onClick={() => setShowFollowUpModal(false)}
              >
                <CloseIcon />
              </button>
            </div>

            <form onSubmit={handleSubmitFollowUp}>
              <div className="opp-modal-body">
                <div className="opp-field-group">
                  <label className="opp-field-label">Subject / Action Title *</label>
                  <input
                    type="text"
                    required
                    className="opp-field-input"
                    value={followUpForm.title}
                    onChange={(e) => setFollowUpForm({ ...followUpForm, title: e.target.value })}
                  />
                </div>

                <div className="opp-form-grid-2">
                  <div className="opp-field-group">
                    <label className="opp-field-label">Follow-up Type</label>
                    <select
                      className="opp-field-input"
                      value={followUpForm.type}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, type: e.target.value })}
                    >
                      <option value="Call">Phone Call</option>
                      <option value="Meeting">Meeting / Demo</option>
                      <option value="Email">Email</option>
                      <option value="WhatsApp">WhatsApp</option>
                    </select>
                  </div>

                  <div className="opp-field-group">
                    <label className="opp-field-label">Scheduled Date *</label>
                    <input
                      type="date"
                      required
                      className="opp-field-input"
                      value={followUpForm.date}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, date: e.target.value })}
                    />
                  </div>
                </div>

                <div className="opp-field-group">
                  <label className="opp-field-label">Agenda / Talking Points</label>
                  <textarea
                    rows={2}
                    className="opp-field-input"
                    placeholder="Objectives, commercial points to review..."
                    value={followUpForm.notes}
                    onChange={(e) => setFollowUpForm({ ...followUpForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="opp-modal-foot">
                <button
                  type="button"
                  className="opp-btn opp-btn-secondary"
                  onClick={() => setShowFollowUpModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="opp-btn opp-btn-primary"
                >
                  {submitting ? 'Scheduling...' : 'Set Follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── COMMERCIAL HANDOVER MODAL (9) ── */}
      {showHandoverModal && handoverDeal && (
        <div className="opp-modal-overlay" onClick={() => setShowHandoverModal(false)}>
          <div className="opp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px' }}>
            <div className="opp-modal-head">
              <div>
                <span className="opp-card-code">COMMERCIAL HANDOVER</span>
                <h3 style={{ margin: '0.2rem 0 0 0' }}>Transfer Won Deal to Delivery</h3>
              </div>
              <button
                type="button"
                className="opp-modal-close-btn"
                onClick={() => setShowHandoverModal(false)}
              >
                <CloseIcon />
              </button>
            </div>

            <form onSubmit={handleSubmitHandover}>
              <div className="opp-modal-body">
                <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.825rem', color: '#475569' }}>
                  Handover contract for <strong>{handoverDeal.title}</strong> ({formatINR(handoverDeal.finalValue)}).
                  Transfers technical scope and deliverables to Project Delivery and Finance.
                </p>

                <div className="opp-field-group">
                  <label className="opp-field-label">Project / Contract Name *</label>
                  <input
                    type="text"
                    required
                    className="opp-field-input"
                    value={handoverForm.projectName}
                    onChange={(e) => setHandoverForm({ ...handoverForm, projectName: e.target.value })}
                  />
                </div>

                <div className="opp-form-grid-2">
                  <div className="opp-field-group">
                    <label className="opp-field-label">Final Contract Amount (INR) *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      className="opp-field-input"
                      value={handoverForm.finalAmount}
                      onChange={(e) => setHandoverForm({ ...handoverForm, finalAmount: e.target.value })}
                    />
                  </div>

                  <div className="opp-field-group">
                    <label className="opp-field-label">Delivery Timeline</label>
                    <input
                      type="text"
                      className="opp-field-input"
                      placeholder="e.g. 6-8 weeks"
                      value={handoverForm.timeline}
                      onChange={(e) => setHandoverForm({ ...handoverForm, timeline: e.target.value })}
                    />
                  </div>
                </div>

                <div className="opp-form-grid-2">
                  <div className="opp-field-group">
                    <label className="opp-field-label">Kickoff / Start Date</label>
                    <input
                      type="date"
                      className="opp-field-input"
                      value={handoverForm.startDate}
                      onChange={(e) => setHandoverForm({ ...handoverForm, startDate: e.target.value })}
                    />
                  </div>

                  <div className="opp-field-group">
                    <label className="opp-field-label">Target Delivery Date</label>
                    <input
                      type="date"
                      className="opp-field-input"
                      value={handoverForm.targetDeliveryDate}
                      onChange={(e) => setHandoverForm({ ...handoverForm, targetDeliveryDate: e.target.value })}
                    />
                  </div>
                </div>

                <div className="opp-field-group">
                  <label className="opp-field-label">Payment Milestones / Terms</label>
                  <input
                    type="text"
                    className="opp-field-input"
                    value={handoverForm.paymentTerms}
                    onChange={(e) => setHandoverForm({ ...handoverForm, paymentTerms: e.target.value })}
                  />
                </div>

                <div className="opp-field-group">
                  <label className="opp-field-label">Requirements &amp; Scope Overview</label>
                  <textarea
                    rows={2}
                    className="opp-field-input"
                    placeholder="Agreed scope, technical specs, modules..."
                    value={handoverForm.requirements}
                    onChange={(e) => setHandoverForm({ ...handoverForm, requirements: e.target.value })}
                  />
                </div>

                <div className="opp-field-group">
                  <label className="opp-field-label">Key Deliverables (comma separated)</label>
                  <input
                    type="text"
                    className="opp-field-input"
                    placeholder="Source Code, Documentation, Cloud Deployment..."
                    value={handoverForm.deliverables}
                    onChange={(e) => setHandoverForm({ ...handoverForm, deliverables: e.target.value })}
                  />
                </div>

                <div className="opp-field-group">
                  <label className="opp-field-label">Special Commitments / BD Notes</label>
                  <textarea
                    rows={2}
                    className="opp-field-input"
                    placeholder="Client promises, SLA clauses, team preferences..."
                    value={handoverForm.specialCommitments}
                    onChange={(e) => setHandoverForm({ ...handoverForm, specialCommitments: e.target.value })}
                  />
                </div>
              </div>

              <div className="opp-modal-foot">
                <button
                  type="button"
                  className="opp-btn opp-btn-secondary"
                  onClick={() => setShowHandoverModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="opp-btn opp-btn-primary opp-btn-handover"
                >
                  {submitting ? 'Submitting...' : 'Submit Handover to Delivery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── SALES AI ASSISTANT SLIDE-OVER DRAWER (Phase 9) ── */}
      {showAIAssistant && (
        <div className="opp-ai-drawer-overlay" onClick={() => setShowAIAssistant(false)}>
          <div className="opp-ai-drawer-panel" onClick={(e) => e.stopPropagation()}>
            <SalesAIAssistant
              deals={deals}
              onSelectDeal={(dealId) => {
                const d = deals.find((deal) => deal._id === dealId);
                if (d) handleOpenDealDrawer(d);
              }}
              onOpenNegotiation={(dealId) => {
                const d = deals.find((deal) => deal._id === dealId);
                if (d) handleOpenStageModal(d, 'Negotiation');
              }}
              onClose={() => setShowAIAssistant(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
