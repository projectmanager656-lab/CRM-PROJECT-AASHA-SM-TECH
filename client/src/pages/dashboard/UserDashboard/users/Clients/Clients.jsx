import React, { useState, useEffect, useMemo, useRef, useContext } from 'react';
import { useSearchParams, useNavigate, useParams } from 'react-router-dom';
import { AppContext } from '../../../../../context/AppContext';
import apiClient from '../../../../../services/apiClient';
import UserLayout from '../components/UserLayout';
import ClientWorkspace from './ClientWorkspace';
import ClientDetailDrawer from './ClientDetailDrawer';
import ClientFormModal from './ClientFormModal';
import FollowUpWorkspace from './FollowUpWorkspace';
import ClientErrorBoundary from './ClientErrorBoundary';
import ClientOpportunitiesWorkspace from './ClientOpportunitiesWorkspace';
import ClientActivitiesWorkspace from './ClientActivitiesWorkspace';
import './Clients.css';

const isValidMongoId = (id) =>
  Boolean(id && typeof id === 'string' && id !== 'new' && id !== 'edit' && id !== 'undefined' && id !== 'null' && /^[0-9a-fA-F]{24}$/.test(id));

// Professional SVG Action Icons (No Emojis)
const PlusIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const ImportIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const ExportIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const SearchIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const TableViewIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18M3 15h18M9 3v18" />
  </svg>
);

const CardsViewIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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

const AlertCircleIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const CheckSquareIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 11 12 14 22 4" />
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </svg>
);

const RefreshCwIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 4 23 10 17 10" />
    <polyline points="1 20 1 14 7 14" />
    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
  </svg>
);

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

const formatDateTime = (val) =>
  val
    ? new Date(val).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
    : '—';

export default function Clients({
  isEmbedded = false,
  initialClientTab = '',
  defaultOwnerFilter = 'all',
  hideHeaderTitle = false,
} = {}) {
  const { user, can } = useContext(AppContext) || {};
  const isPrivilegedRole = ['admin', 'super_admin'].includes(String(user?.role || '').toLowerCase());
  const canClientAction = (action) => !isPrivilegedRole || !can || can('crm', 'clients', action);
  const { id: routeClientId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  // Internal Navigation Tab within Client Module
  // Functional tabs: 'dashboard' | 'clients' | 'followups' | 'activities' | 'opportunities' | 'reports'
  const VALID_CLIENT_TABS = ['dashboard', 'clients', 'followups', 'activities', 'opportunities', 'reports'];
  const rawTab = searchParams.get('clientTab') || initialClientTab || 'dashboard';
  const initialTab = VALID_CLIENT_TABS.includes(rawTab) ? rawTab : 'dashboard';
  const [internalTab, setInternalTab] = useState(initialTab);

  useEffect(() => {
    const qTab = searchParams.get('clientTab');
    if (qTab && VALID_CLIENT_TABS.includes(qTab) && qTab !== internalTab) {
      setInternalTab(qTab);
    }
  }, [searchParams, internalTab]);

  useEffect(() => {
    if (initialClientTab && VALID_CLIENT_TABS.includes(initialClientTab) && initialClientTab !== internalTab) {
      setInternalTab(initialClientTab);
    }
  }, [initialClientTab, internalTab]);

  // View Mode: 'table' or 'cards'
  const [viewMode, setViewMode] = useState('table');

  // Active Client Workspace Selection (When "Manage Client" is clicked or direct route)
  const resolveTargetClientId = () => {
    if (routeClientId && routeClientId !== 'new' && routeClientId !== 'edit') {
      return routeClientId;
    }
    const qId = searchParams.get('manageClientId');
    if (qId && qId !== 'undefined' && qId !== 'null') {
      return qId;
    }
    return null;
  };

  const [manageClientId, setManageClientId] = useState(resolveTargetClientId);

  // Sync route param with manageClientId (handles browser Back, Forward and direct links)
  useEffect(() => {
    setManageClientId(resolveTargetClientId());
  }, [routeClientId, searchParams]);

  // Drawer Glance (When "View Client" is clicked)
  const [drawerClientId, setDrawerClientId] = useState(null);

  // Add / Edit Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [clientToEdit, setClientToEdit] = useState(null);

  // Core Data
  const [clients, setClients] = useState([]);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dashLoading, setDashLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters & Search
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState(defaultOwnerFilter || 'all');
  const [industryFilter, setIndustryFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [selectedClientIds, setSelectedClientIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkHealth, setBulkHealth] = useState('');
  const [bulkOwner, setBulkOwner] = useState('');

  // Sorting & Pagination
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Attention Section active sub-category on Dashboard
  const [attentionCategory, setAttentionCategory] = useState('noContact');

  // Follow-ups Tab state
  const [allFollowUps, setAllFollowUps] = useState([]);
  const [followUpQueueTab, setFollowUpQueueTab] = useState('today');
  const [followUpLoading, setFollowUpLoading] = useState(false);

  // Follow-up Action Modals
  const [selectedFollowUpForComplete, setSelectedFollowUpForComplete] = useState(null);
  const [completeForm, setCompleteForm] = useState({ outcome: 'Connected', notes: '', nextFollowUpDate: '' });
  const [selectedFollowUpForReschedule, setSelectedFollowUpForReschedule] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({ rescheduledToDate: '', rescheduledToTime: '10:00 AM', notes: '' });

  // Opportunities Tab state
  const [allOpportunities, setAllOpportunities] = useState([]);
  const [oppLoading, setOppLoading] = useState(false);
  const [oppStageFilter, setOppStageFilter] = useState('all');

  // Activities Tab state
  const [allActivities, setAllActivities] = useState([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityTypeFilter, setActivityTypeFilter] = useState('all');



  useEffect(() => {
    if (defaultOwnerFilter) setOwnerFilter(defaultOwnerFilter);
  }, [defaultOwnerFilter]);

  const handleBulkClientAction = async (payload) => {
    if (selectedClientIds.length === 0) return;
    try {
      await apiClient.patch('/bd/clients/bulk', { ids: selectedClientIds, ...payload });
      showToast(`Updated ${selectedClientIds.length} client(s).`);
      setSelectedClientIds([]);
      setBulkStatus('');
      setBulkHealth('');
      setBulkOwner('');
      refreshAllData();
    } catch (err) {
      alert(err.response?.data?.message || 'Bulk client update failed.');
    }
  };

  // Header Action Modals
  const [showImportModal, setShowImportModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showWonLeadsModal, setShowWonLeadsModal] = useState(false);
  const [wonLeadsList, setWonLeadsList] = useState([]);
  const [wonLeadsLoading, setWonLeadsLoading] = useState(false);
  const [convertingLeadId, setConvertingLeadId] = useState(null);

  // Import State
  const [importFile, setImportFile] = useState(null);
  const [importPreview, setImportPreview] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');

  // Toast
  const [toastMessage, setToastMessage] = useState('');
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4500);
  };

  const loadWonLeads = async () => {
    setWonLeadsLoading(true);
    try {
      const res = await apiClient.get('/bd/clients/won-leads');
      if (res.data?.success) {
        setWonLeadsList(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load won leads:', err);
    } finally {
      setWonLeadsLoading(false);
    }
  };

  const handleConvertLead = async (leadId) => {
    setConvertingLeadId(leadId);
    try {
      const res = await apiClient.post(`/bd/clients/convert-lead/${leadId}`);
      if (res.data?.success) {
        showToast(`Lead converted to Client ${res.data.data?.client?.clientCode || ''}!`);
        setShowWonLeadsModal(false);
        refreshAllData();
      } else {
        alert(res.data?.message || 'Failed to convert lead.');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error converting lead.');
    } finally {
      setConvertingLeadId(null);
    }
  };

  // Open Add Client modal via ?action=create
  useEffect(() => {
    const qp = new URLSearchParams(window.location.search);
    if (qp.get('action') === 'create') {
      setShowAddModal(true);
    }
  }, []);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load Initial Data
  useEffect(() => {
    fetchDashboardSummary();
    fetchEmployees();
  }, []);

  // Fetch Clients when filters change
  useEffect(() => {
    fetchClients();
  }, [debouncedSearch, statusFilter, healthFilter, ownerFilter, industryFilter, priorityFilter, sourceFilter, sortBy, sortOrder]);

  // Load auxiliary data when changing internal tabs
  useEffect(() => {
    if (internalTab === 'followups') loadAllFollowUps();
    if (internalTab === 'activities') loadAllActivities();
    if (internalTab === 'opportunities') loadAllOpportunities();
    if (internalTab === 'dashboard' || internalTab === 'reports') fetchDashboardSummary();
  }, [internalTab]);

  // Sync internalTab with URL query param
  const switchInternalTab = (tabKey) => {
    setInternalTab(tabKey);
    const newParams = new URLSearchParams(searchParams);
    newParams.set('clientTab', tabKey);
    setSearchParams(newParams);
  };

  const openManageWorkspace = (target) => {
    const rawId = typeof target === 'string'
      ? target
      : target?._id || target?.id || target?.client?._id || target?.client?.id || target?.client || null;

    if (!isValidMongoId(rawId)) {
      console.warn('openManageWorkspace called without a valid client ID:', target);
      showToast('Unable to open client workspace: Invalid client reference.');
      return;
    }

    setManageClientId(rawId);
    if (!isEmbedded) {
      navigate(`/user/clients/${rawId}`);
    } else {
      const newParams = new URLSearchParams(searchParams);
      newParams.set('manageClientId', rawId);
      setSearchParams(newParams);
    }
  };

  const closeManageWorkspace = () => {
    setManageClientId(null);
    if (!isEmbedded) {
      navigate('/user/clients');
    } else {
      const newParams = new URLSearchParams(searchParams);
      newParams.delete('manageClientId');
      setSearchParams(newParams);
    }
    refreshAllData();
  };

  const refreshAllData = () => {
    fetchClients();
    fetchDashboardSummary();
    if (internalTab === 'followups') loadAllFollowUps();
    if (internalTab === 'activities') loadAllActivities();
    if (internalTab === 'opportunities') loadAllOpportunities();
  };

  const fetchEmployees = async () => {
    try {
      const res = await apiClient.get('/bd/employees');
      if (res.data?.success) setEmployees(res.data.data || []);
    } catch (e) {
      // Ignore
    }
  };

  const fetchDashboardSummary = async () => {
    setDashLoading(true);
    try {
      const res = await apiClient.get('/bd/clients/dashboard-summary');
      if (res.data?.success) {
        setDashboardSummary(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load client dashboard summary:', err);
    } finally {
      setDashLoading(false);
    }
  };

  const fetchClients = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        search: debouncedSearch,
        status: statusFilter,
        health: healthFilter,
        owner: ownerFilter,
        industry: industryFilter,
        source: sourceFilter,
        sortBy,
        sortOrder,
      };

      const res = await apiClient.get('/bd/clients', { params });
      if (res.data?.success) {
        const payload = res.data.data;
        const list = Array.isArray(payload) ? payload : payload.clients || [];
        setClients(list);
      } else {
        setError(res.data?.message || 'Failed to fetch clients from database.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error communicating with database.');
    } finally {
      setLoading(false);
    }
  };

  const loadAllFollowUps = async () => {
    setFollowUpLoading(true);
    try {
      const res = await apiClient.get('/bd/clients/follow-ups', {
        params: { range: followUpQueueTab },
      });
      if (res.data?.success) {
        setAllFollowUps(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load follow-ups:', err);
    } finally {
      setFollowUpLoading(false);
    }
  };

  useEffect(() => {
    if (internalTab === 'followups') {
      loadAllFollowUps();
    }
  }, [followUpQueueTab]);

  const loadAllActivities = async () => {
    setActivityLoading(true);
    try {
      const res = await apiClient.get('/bd/activities');
      if (res.data?.success) {
        setAllActivities(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load activities:', err);
    } finally {
      setActivityLoading(false);
    }
  };

  const loadAllOpportunities = async () => {
    setOppLoading(true);
    try {
      const res = await apiClient.get('/bd/deals');
      if (res.data?.success) {
        setAllOpportunities(res.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load opportunities:', err);
    } finally {
      setOppLoading(false);
    }
  };



  // Complete Follow-up
  const handleExecuteCompleteFollowUp = async (e) => {
    e.preventDefault();
    if (!selectedFollowUpForComplete) return;
    try {
      await apiClient.patch(`/bd/clients/follow-ups/${selectedFollowUpForComplete._id}/complete`, completeForm);
      showToast('Follow-up marked completed.');
      setSelectedFollowUpForComplete(null);
      refreshAllData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to complete follow-up.');
    }
  };

  // Reschedule Follow-up
  const handleExecuteRescheduleFollowUp = async (e) => {
    e.preventDefault();
    if (!selectedFollowUpForReschedule) return;
    try {
      await apiClient.patch(`/bd/clients/follow-ups/${selectedFollowUpForReschedule._id}/reschedule`, rescheduleForm);
      showToast('Follow-up rescheduled.');
      setSelectedFollowUpForReschedule(null);
      refreshAllData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reschedule follow-up.');
    }
  };

  // Filter clients by priority
  const processedClients = useMemo(() => {
    return clients.filter((c) => {
      if (priorityFilter !== 'all' && (c.priority || 'Medium') !== priorityFilter) return false;
      return true;
    });
  }, [clients, priorityFilter]);

  // Paginated Clients
  const paginatedClients = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return processedClients.slice(start, start + pageSize);
  }, [processedClients, currentPage, pageSize]);

  const totalPages = Math.ceil(processedClients.length / pageSize) || 1;

  // ─────────────────────────────────────────────────────────────
  // 6 AUTHORITATIVE DYNAMIC KPIS & OPERATIONAL SUMMARY (From Database)
  // ─────────────────────────────────────────────────────────────
  const kpis = {
    totalClients: dashboardSummary?.kpis?.totalClients ?? clients.length,
    activeAccounts: dashboardSummary?.kpis?.activeAccounts ?? clients.filter((c) => c.status === 'Active').length,
    onboardingClients: dashboardSummary?.kpis?.onboardingClients ?? clients.filter((c) => c.status === 'Onboarding' || c.status === 'New').length,
    atRiskClients: dashboardSummary?.kpis?.atRiskClients ?? clients.filter((c) => c.health === 'At Risk' || c.status === 'At Risk').length,
    totalContractValue: dashboardSummary?.kpis?.totalContractValue ?? clients.reduce((acc, c) => acc + (c.dealValue || 0), 0),
    outstandingPayments: dashboardSummary?.kpis?.outstandingPayments ?? 0,
  };

  const operationalSummary = dashboardSummary?.operationalSummary || {
    upcomingMeetings: 0,
    overdueFollowUps: dashboardSummary?.kpis?.overdueFollowUps || 0,
    pendingTasks: 0,
    contractsDueForRenewal: 0,
  };

  const followUpsDueToday = dashboardSummary?.followUpsDueToday || [];
  const recentActivities = dashboardSummary?.recentActivities || [];
  const requiringAttention = dashboardSummary?.requiringAttention || {
    noContact: [],
    overdueFollowUp: [],
    pendingQuotation: [],
    pendingProposal: [],
    pendingNegotiation: [],
    atRisk: [],
  };

  // Reports Computations (Derived from live MongoDB Atlas records)
  const reportsData = useMemo(() => {
    // 1. Industry Breakdown
    const industryMap = {};
    clients.forEach((c) => {
      const ind = c.industry || 'Other';
      if (!industryMap[ind]) industryMap[ind] = { count: 0, totalValue: 0 };
      industryMap[ind].count += 1;
      industryMap[ind].totalValue += c.dealValue || 0;
    });
    const industryList = Object.entries(industryMap)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.totalValue - a.totalValue);

    // 2. Health Breakdown
    const healthyCount = clients.filter((c) => (c.health || 'Healthy') === 'Healthy').length;
    const attentionCount = clients.filter((c) => c.health === 'Needs Attention' || c.health === 'Attention').length;
    const atRiskCount = clients.filter((c) => c.health === 'At Risk').length;

    // 3. Status Breakdown
    const statusMap = {};
    clients.forEach((c) => {
      const s = c.status || 'Active';
      statusMap[s] = (statusMap[s] || 0) + 1;
    });

    // 4. Owner Portfolio
    const ownerMap = {};
    clients.forEach((c) => {
      const oName = c.owner ? `${c.owner.firstName} ${c.owner.lastName || ''}`.trim() : 'Unassigned';
      if (!ownerMap[oName]) ownerMap[oName] = { count: 0, totalValue: 0 };
      ownerMap[oName].count += 1;
      ownerMap[oName].totalValue += c.dealValue || 0;
    });
    const ownerList = Object.entries(ownerMap)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.count - a.count);

    const avgAccountValue = clients.length > 0 ? Math.round(kpis.totalContractValue / clients.length) : 0;
    const healthRate = clients.length > 0 ? Math.round((healthyCount / clients.length) * 100) : 100;

    return {
      industryList,
      healthyCount,
      attentionCount,
      atRiskCount,
      statusMap,
      ownerList,
      avgAccountValue,
      healthRate,
    };
  }, [clients, kpis]);

  // Sorting Handler
  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
  };

  // CSV Export
  const handleExportClients = (all = true) => {
    const listToExport = all ? clients : processedClients;
    if (listToExport.length === 0) {
      alert('No client records to export.');
      return;
    }

    const headers = [
      'Client ID',
      'Company Name',
      'Primary Contact',
      'Designation',
      'Phone',
      'Email',
      'Industry',
      'Account Owner',
      'Relationship Status',
      'Client Health',
      'Contract Value',
      'Outstanding Balance',
      'Last Interaction',
      'Next Follow-up',
    ];

    const rows = listToExport.map((c) => [
      `"${c.clientCode || ''}"`,
      `"${(c.company || c.name || '').replace(/"/g, '""')}"`,
      `"${(c.contactPerson || c.name || '').replace(/"/g, '""')}"`,
      `"${(c.designation || '').replace(/"/g, '""')}"`,
      `"${c.phone || ''}"`,
      `"${c.email || ''}"`,
      `"${c.industry || ''}"`,
      `"${c.owner ? `${c.owner.firstName} ${c.owner.lastName || ''}` : 'Team'}"`,
      `"${c.status || ''}"`,
      `"${c.health || 'Healthy'}"`,
      c.dealValue || c.contractValue || 0,
      c.outstandingBalance || 0,
      `"${c.lastContact ? new Date(c.lastContact).toISOString().split('T')[0] : ''}"`,
      `"${c.nextFollowUp ? new Date(c.nextFollowUp).toISOString().split('T')[0] : ''}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `CRM_Clients_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    showToast(`Exported ${listToExport.length} clients to CSV.`);
  };

  // CSV Import File Processing
  const handleImportFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFile(file);
    setImportError('');
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result;
      if (!text) return;

      const lines = text.split(/\r\n|\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        setImportError('CSV file must contain a header row and at least 1 data row.');
        return;
      }

      const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, '').toLowerCase());
      const required = ['company', 'email'];
      const missing = required.filter((r) => !headers.includes(r) && !headers.includes('name'));

      if (missing.length > 0) {
        setImportError(`Missing required column headers: ${missing.join(', ')}`);
        return;
      }

      const parsedRows = [];
      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
        const rowObj = {};
        headers.forEach((h, idx) => {
          rowObj[h] = values[idx] || '';
        });
        parsedRows.push(rowObj);
      }

      setImportPreview(parsedRows.slice(0, 50));
    };
    reader.readAsText(file);
  };

  const handleExecuteImport = async () => {
    if (importPreview.length === 0) return;
    setImporting(true);
    setImportError('');
    try {
      const res = await apiClient.post('/bd/clients/import', { clients: importPreview });
      if (res.data?.success) {
        setImportResult(res.data.data);
        showToast(`Successfully imported ${res.data.data.importedCount} clients.`);
        refreshAllData();
      } else {
        setImportError(res.data?.message || 'Import failed.');
      }
    } catch (err) {
      setImportError(err.response?.data?.message || 'Failed to import clients.');
    } finally {
      setImporting(false);
    }
  };



  const content = (
    <div className="bd-clients-container">
      {/* Toast Feedback */}
      {toastMessage && <div className="client-floating-toast">✓ {toastMessage}</div>}

      {/* ── SECTION 2.A: PAGE HEADER ── */}
      <div className="bd-clients-header">
        {!hideHeaderTitle && (
          <div className="bd-clients-title">
            <h2>Client Relationship Management</h2>
            <p>Manage client accounts, relationships, contracts, delivery and growth.</p>
          </div>
        )}
        <div className="bd-clients-actions" style={hideHeaderTitle ? { marginLeft: 'auto' } : undefined}>
          {canClientAction('create') && (
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="client-btn client-btn-secondary"
              title="Import clients from CSV spreadsheet"
            >
              <ImportIcon /> Import Clients
            </button>
          )}
          {canClientAction('export') && (
            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              className="client-btn client-btn-secondary"
              title="Export clients to CSV format"
            >
              <ExportIcon /> Export CSV
            </button>
          )}
          {canClientAction('create') && (
            <button
              type="button"
              onClick={() => {
                setClientToEdit(null);
                setShowAddModal(true);
              }}
              className="client-btn client-btn-primary"
              title="Add a new client account"
            >
              <PlusIcon /> Add Client
            </button>
          )}
        </div>
      </div>

      {/* ── SECTION 2.B: 6 DYNAMIC KPI CARDS ── */}
      <div className="client-kpis-grid">
        {/* 1. Total Clients */}
        <div
          className="client-kpi-card"
          onClick={() => {
            setStatusFilter('all');
            setHealthFilter('all');
            setOwnerFilter('all');
            setIndustryFilter('all');
            setSourceFilter('all');
            setSearch('');
            setCurrentPage(1);
            switchInternalTab('clients');
          }}
          style={{ cursor: 'pointer' }}
          title="Filter: All valid client accounts"
        >
          <div className="client-kpi-header">
            <span className="client-kpi-title">Total Clients</span>
            <span className="client-kpi-icon-pill" style={{ background: '#eff6ff', color: '#1d4ed8' }}>All</span>
          </div>
          <div className="client-kpi-value">{kpis.totalClients}</div>
          <span className="client-kpi-sub">Total database accounts</span>
        </div>

        {/* 2. Active Accounts */}
        <div
          className="client-kpi-card kpi-card-green"
          onClick={() => {
            setStatusFilter('Active');
            setHealthFilter('all');
            setCurrentPage(1);
            switchInternalTab('clients');
          }}
          style={{ cursor: 'pointer' }}
          title="Filter: Active relationships"
        >
          <div className="client-kpi-header">
            <span className="client-kpi-title">Active Accounts</span>
            <span className="client-kpi-icon-pill" style={{ background: '#dcfce7', color: '#15803d' }}>Active</span>
          </div>
          <div className="client-kpi-value" style={{ color: '#16a34a' }}>{kpis.activeAccounts}</div>
          <span className="client-kpi-sub">In active engagement</span>
        </div>

        {/* 3. Onboarding */}
        <div
          className="client-kpi-card"
          onClick={() => {
            setStatusFilter('Onboarding');
            setHealthFilter('all');
            setCurrentPage(1);
            switchInternalTab('clients');
          }}
          style={{ cursor: 'pointer' }}
          title="Filter: Currently onboarding"
        >
          <div className="client-kpi-header">
            <span className="client-kpi-title">Onboarding</span>
            <span className="client-kpi-icon-pill" style={{ background: '#e0f2fe', color: '#0369a1' }}>Onboarding</span>
          </div>
          <div className="client-kpi-value" style={{ color: '#0284c7' }}>{kpis.onboardingClients}</div>
          <span className="client-kpi-sub">Under setup & handover</span>
        </div>

        {/* 4. At-Risk Clients */}
        <div
          className="client-kpi-card kpi-card-red"
          onClick={() => {
            setHealthFilter('At Risk');
            setStatusFilter('all');
            setCurrentPage(1);
            switchInternalTab('clients');
          }}
          style={{ cursor: 'pointer' }}
          title="Filter: Risk criteria flagged"
        >
          <div className="client-kpi-header">
            <span className="client-kpi-title">At-Risk Clients</span>
            <span className="client-kpi-icon-pill" style={{ background: '#fee2e2', color: '#b91c1c' }}>Risk</span>
          </div>
          <div className="client-kpi-value" style={{ color: '#dc2626' }}>{kpis.atRiskClients}</div>
          <span className="client-kpi-sub">Requires BD escalation</span>
        </div>

        {/* 5. Total Contract Value */}
        <div
          className="client-kpi-card"
          onClick={() => {
            setSortBy('dealValue');
            setSortOrder('desc');
            switchInternalTab('clients');
          }}
          style={{ cursor: 'pointer' }}
          title="View accounts sorted by contract value"
        >
          <div className="client-kpi-header">
            <span className="client-kpi-title">Total Contract Value</span>
            <span className="client-kpi-icon-pill" style={{ background: '#dcfce7', color: '#15803d' }}>Revenue</span>
          </div>
          <div className="client-kpi-value" style={{ color: '#059669', fontSize: '1.35rem' }}>
            {formatINR(kpis.totalContractValue)}
          </div>
          <span className="client-kpi-sub">Linked contract book</span>
        </div>

        {/* 6. Outstanding Payments */}
        <div
          className="client-kpi-card"
          onClick={() => switchInternalTab('reports')}
          style={{ cursor: 'pointer' }}
          title="View financial report & outstanding balance breakdown"
        >
          <div className="client-kpi-header">
            <span className="client-kpi-title">Outstanding Payments</span>
            <span className="client-kpi-icon-pill" style={{ background: '#fef3c7', color: '#b45309' }}>Finance</span>
          </div>
          <div className="client-kpi-value" style={{ color: kpis.outstandingPayments > 0 ? '#d97706' : '#64748b', fontSize: '1.35rem' }}>
            {formatINR(kpis.outstandingPayments)}
          </div>
          <span className="client-kpi-sub">Authoritative invoice balance</span>
        </div>
      </div>

      {/* ── OPERATIONAL SUMMARY BAR (Section 2.B) ── */}
      <div className="client-operational-summary-bar">
        <div
          className="client-operational-item"
          onClick={() => switchInternalTab('activities')}
          title="View client meetings"
        >
          <div className="client-operational-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
            <CalendarIcon />
          </div>
          <div className="client-operational-details">
            <span className="client-operational-title">Upcoming Meetings</span>
            <span className="client-operational-count">{operationalSummary.upcomingMeetings}</span>
          </div>
        </div>

        <div
          className="client-operational-item"
          onClick={() => {
            setFollowUpQueueTab('overdue');
            switchInternalTab('followups');
          }}
          title="View overdue follow-ups queue"
        >
          <div className="client-operational-icon" style={{ background: '#fee2e2', color: '#dc2626' }}>
            <AlertCircleIcon />
          </div>
          <div className="client-operational-details">
            <span className="client-operational-title">Overdue Follow-ups</span>
            <span className="client-operational-count" style={{ color: operationalSummary.overdueFollowUps > 0 ? '#dc2626' : '#0f172a' }}>
              {operationalSummary.overdueFollowUps}
            </span>
          </div>
        </div>

        <div
          className="client-operational-item"
          onClick={() => {
            setFollowUpQueueTab('today');
            switchInternalTab('followups');
          }}
          title="View today's client tasks"
        >
          <div className="client-operational-icon" style={{ background: '#fef3c7', color: '#d97706' }}>
            <CheckSquareIcon />
          </div>
          <div className="client-operational-details">
            <span className="client-operational-title">Pending Client Tasks</span>
            <span className="client-operational-count">{operationalSummary.pendingTasks}</span>
          </div>
        </div>

        <div
          className="client-operational-item"
          onClick={() => switchInternalTab('opportunities')}
          title="View commercial contracts & opportunities pipeline"
        >
          <div className="client-operational-icon" style={{ background: '#f3e8ff', color: '#7c3aed' }}>
            <RefreshCwIcon />
          </div>
          <div className="client-operational-details">
            <span className="client-operational-title">Contracts Due Renewal</span>
            <span className="client-operational-count">{operationalSummary.contractsDueForRenewal}</span>
          </div>
        </div>
      </div>

      {/* ── SECTION 2.C: WORKSPACE NAVIGATION TABS ── */}
      <div className="client-module-nav-bar">
        {[
          { id: 'dashboard', label: 'Client Dashboard' },
          { id: 'clients', label: `All Clients (${clients.length})` },
          { id: 'followups', label: 'Follow-ups' },
          { id: 'activities', label: 'Client Activities' },
          { id: 'opportunities', label: 'Opportunities' },
          { id: 'reports', label: 'Client Reports' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`client-module-nav-btn ${internalTab === tab.id ? 'active' : ''}`}
            onClick={() => switchInternalTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ========================================================
          TAB 1: CLIENT DASHBOARD
          ======================================================== */}
      {internalTab === 'dashboard' && (
        <div className="client-dashboard-layout">
          {/* Row 1: Follow-ups Due Today (Left) & Open Opportunities (Right) */}
          <div className="client-dashboard-grid-2">
            {/* Follow-ups Due Today */}
            <div className="client-dashboard-section">
              <div className="client-section-header">
                <div>
                  <h3 className="client-section-title">Follow-ups Due Today</h3>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Scheduled commitments requiring outreach today.
                  </p>
                </div>
                <button
                  type="button"
                  className="client-btn-sm"
                  onClick={() => {
                    setFollowUpQueueTab('today');
                    switchInternalTab('followups');
                  }}
                >
                  View Queue →
                </button>
              </div>

              {followUpsDueToday.length === 0 ? (
                <div className="client-empty-mini">
                  <span>✓ No follow-ups due today. All scheduled tasks are clear.</span>
                </div>
              ) : (
                <div className="client-table-responsive">
                  <table className="client-table">
                    <thead>
                      <tr>
                        <th>Client</th>
                        <th>Objective</th>
                        <th>Due</th>
                        <th>Priority</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {followUpsDueToday.slice(0, 5).map((item) => (
                        <tr key={item._id}>
                          <td>
                            <strong style={{ color: '#0f172a' }}>
                              {item.client?.company || item.client?.name || 'Client Account'}
                            </strong>
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>
                              {item.client?.clientCode}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontSize: '0.825rem', color: '#1e293b', fontWeight: 600 }}>{item.title}</span>
                          </td>
                          <td>
                            <span style={{ color: '#2563eb', fontWeight: 600, fontSize: '0.8rem' }}>
                              Today {item.followUpTime || '10:00 AM'}
                            </span>
                          </td>
                          <td>
                            <span className={`client-priority-tag priority-${(item.priority || 'Medium').toLowerCase()}`}>
                              {item.priority || 'Medium'}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '0.3rem' }}>
                              {(item.client?._id || item.client) && (
                                <button
                                  type="button"
                                  className="client-btn-manage-primary"
                                  style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
                                  onClick={() => openManageWorkspace(item.client?._id || item.client)}
                                >
                                  Manage Client
                                </button>
                              )}
                              <button
                                type="button"
                                className="client-tbl-btn"
                                onClick={() => {
                                  setSelectedFollowUpForComplete(item);
                                  setCompleteForm({ outcome: 'Connected', notes: '', nextFollowUpDate: '' });
                                }}
                              >
                                Done
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Open Opportunities */}
            <div className="client-dashboard-section">
              <div className="client-section-header">
                <div>
                  <h3 className="client-section-title">Open Opportunities</h3>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Active client deals across discussion, proposal, and negotiation.
                  </p>
                </div>
                <button
                  type="button"
                  className="client-btn-sm"
                  onClick={() => switchInternalTab('opportunities')}
                >
                  View Pipeline →
                </button>
              </div>

              {(!dashboardSummary?.openOpportunities || dashboardSummary.openOpportunities.length === 0) ? (
                <div className="client-empty-mini">
                  <span>✓ No open commercial opportunities currently.</span>
                </div>
              ) : (
                <div className="client-table-responsive">
                  <table className="client-table">
                    <thead>
                      <tr>
                        <th>Client</th>
                        <th>Opportunity</th>
                        <th>Stage</th>
                        <th>Value</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboardSummary.openOpportunities.slice(0, 5).map((opp) => (
                        <tr key={opp._id}>
                          <td>
                            <strong style={{ color: '#0f172a' }}>
                              {opp.client?.company || opp.company || 'Client'}
                            </strong>
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>
                              {opp.service || 'Service'}
                            </span>
                          </td>
                          <td>
                            <strong style={{ fontSize: '0.825rem', color: '#1e293b' }}>{opp.title}</strong>
                          </td>
                          <td>
                            <span className={`client-opp-stage-badge stage-${(opp.stage || 'Identified').toLowerCase()}`}>
                              {opp.stage}
                            </span>
                          </td>
                          <td>
                            <strong style={{ color: '#059669', fontSize: '0.85rem' }}>
                              {formatINR(opp.finalValue)}
                            </strong>
                          </td>
                          <td>
                            {(opp.client?._id || opp.client) ? (
                              <button
                                type="button"
                                className="client-btn-manage-primary"
                                style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
                                onClick={() => openManageWorkspace(opp.client?._id || opp.client)}
                              >
                                Manage Client
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Recent Activities (Left) & Clients Requiring Attention (Right) */}
          <div className="client-dashboard-grid-2">
            {/* Recent Client Activities */}
            <div className="client-dashboard-section">
              <div className="client-section-header">
                <div>
                  <h3 className="client-section-title">Recent Client Activities</h3>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Live database audit feed of calls, meetings, follow-ups, and notes.
                  </p>
                </div>
                <button
                  type="button"
                  className="client-btn-sm"
                  onClick={() => switchInternalTab('activities')}
                >
                  View All →
                </button>
              </div>

              {recentActivities.length === 0 ? (
                <div className="client-empty-mini">No recent client activities found.</div>
              ) : (
                <div className="client-activity-feed-list">
                  {recentActivities.slice(0, 6).map((act) => (
                    <div key={act._id} className="client-feed-item">
                      <div className="feed-item-badge">{act.type}</div>
                      <div className="feed-item-body">
                        <div className="feed-item-line1">
                          <strong>{act.client?.company || act.client?.name || 'Client Account'}</strong>
                          <span>{formatDateTime(act.createdAt)}</span>
                        </div>
                        <p className="feed-item-desc">{act.title || act.notes || act.outcome || 'Activity logged'}</p>
                        <span className="feed-item-user">
                          User: {act.user ? `${act.user.firstName} ${act.user.lastName || ''}` : act.userName || 'BD'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Clients Requiring Attention */}
            <div className="client-dashboard-section">
              <div className="client-section-header">
                <div>
                  <h3 className="client-section-title">Clients Requiring Attention</h3>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Identified risk criteria, overdue touchpoints, and stalled accounts.
                  </p>
                </div>
              </div>

              {/* Attention Category Tabs */}
              <div className="client-attention-tabs">
                {[
                  { id: 'noContact', label: `No Contact (${requiringAttention.noContact?.length || 0})` },
                  { id: 'overdueFollowUp', label: `Overdue (${requiringAttention.overdueFollowUp?.length || 0})` },
                  { id: 'atRisk', label: `At Risk (${requiringAttention.atRisk?.length || 0})` },
                ].map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    className={`attention-tab-btn ${attentionCategory === att.id ? 'active' : ''}`}
                    onClick={() => setAttentionCategory(att.id)}
                  >
                    {att.label}
                  </button>
                ))}
              </div>

              {(() => {
                const currentList = requiringAttention[attentionCategory] || [];
                if (currentList.length === 0) {
                  return (
                    <div className="client-empty-mini">
                      <span>✓ No accounts requiring attention in this category.</span>
                    </div>
                  );
                }

                return (
                  <div className="client-attention-list">
                    {currentList.slice(0, 5).map((item, idx) => {
                      const c = item.client || item;
                      const cid = c._id;
                      return (
                        <div key={item._id || idx} className="client-attention-row">
                          <div style={{ flex: 1 }}>
                            <strong style={{ color: '#0f172a', display: 'block', fontSize: '0.85rem' }}>
                              {c.company || c.name || 'Account'}
                            </strong>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {c.clientCode} • {c.contactPerson || c.name} • {c.phone || c.email}
                            </span>
                          </div>
                          {cid && (
                            <button
                              type="button"
                              className="client-btn-manage-primary"
                              style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
                              onClick={() => openManageWorkspace(cid)}
                            >
                              Manage Client
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 2: ALL CLIENTS (Table & Cards Directory)
          ======================================================== */}
      {internalTab === 'clients' && (
        <div className="client-all-clients-layout">
          {/* Header Bar: Directory Title, Count, View Mode Toggle */}
          <div className="client-all-clients-header">
            <div className="client-all-clients-title-group">
              <h3 className="client-all-clients-title">ALL CLIENTS</h3>
              <span className="client-all-clients-subtitle">Managed CRM client accounts &amp; relationship directory</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div className="client-all-clients-count">
                {processedClients.length} {processedClients.length === 1 ? 'CLIENT' : 'CLIENTS'}
              </div>
              <div className="client-view-toggle">
                <button
                  type="button"
                  className={`client-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setViewMode('table')}
                  title="Table View"
                >
                  <TableViewIcon /> Table
                </button>
                <button
                  type="button"
                  className={`client-toggle-btn ${viewMode === 'cards' ? 'active' : ''}`}
                  onClick={() => setViewMode('cards')}
                  title="Cards View"
                >
                  <CardsViewIcon /> Cards
                </button>
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="client-toolbar">
            <div className="client-search-wrap">
              <SearchIcon />
              <input
                type="text"
                className="client-search-inp"
                placeholder="Search by Company, Client ID, Contact, Email, Phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8' }}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Filter Dropdowns */}
            <div className="client-filters-scroll">
              {/* Status */}
              <select
                className="client-filter-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="all">All Statuses</option>
                <option value="New">New</option>
                <option value="Onboarding">Onboarding</option>
                <option value="Active">Active</option>
                <option value="Follow-up Required">Follow-up Required</option>
                <option value="At Risk">At Risk</option>
                <option value="Completed">Completed</option>
                <option value="Inactive">Inactive</option>
              </select>

              {/* Health */}
              <select
                className="client-filter-select"
                value={healthFilter}
                onChange={(e) => {
                  setHealthFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="all">All Health</option>
                <option value="Healthy">Healthy</option>
                <option value="Needs Attention">Needs Attention</option>
                <option value="At Risk">At Risk</option>
              </select>

              {/* Account Owner */}
              <select
                className="client-filter-select"
                value={ownerFilter}
                onChange={(e) => {
                  setOwnerFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="all">All Account Owners</option>
                <option value="unassigned">Unassigned (Admin Queue)</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.firstName} {emp.lastName}
                  </option>
                ))}
              </select>

              {/* Industry */}
              <select
                className="client-filter-select"
                value={industryFilter}
                onChange={(e) => {
                  setIndustryFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="all">All Industries</option>
                <option value="Technology & IT">Technology &amp; IT</option>
                <option value="Healthcare & Life Sciences">Healthcare</option>
                <option value="Real Estate & Construction">Real Estate</option>
                <option value="Retail & E-commerce">E-commerce</option>
                <option value="Banking & Financial Services">Finance</option>
                <option value="Manufacturing & Industrial">Manufacturing</option>
                <option value="Hospitality & Tourism">Hospitality</option>
                <option value="Education & EdTech">Education</option>
              </select>

              {/* Source */}
              <select
                className="client-filter-select"
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value);
                  setCurrentPage(1);
                }}
              >
                <option value="all">All Sources</option>
                <option value="Direct">Direct</option>
                <option value="Website">Website</option>
                <option value="Referral">Referral</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="Inbound Lead">Inbound Lead</option>
              </select>

              {/* Reset Filters */}
              {(statusFilter !== 'all' || healthFilter !== 'all' || ownerFilter !== 'all' || industryFilter !== 'all' || sourceFilter !== 'all' || search) && (
                <button
                  type="button"
                  className="client-btn-sm"
                  onClick={() => {
                    setStatusFilter('all');
                    setHealthFilter('all');
                    setOwnerFilter('all');
                    setIndustryFilter('all');
                    setSourceFilter('all');
                    setSearch('');
                    setCurrentPage(1);
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {/* Directory Content: Loading / Error / Empty / Records */}
          {loading ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <div className="client-spinner" style={{ margin: '0 auto 1rem auto' }} />
              <span style={{ fontSize: '0.9rem', color: '#64748b' }}>Retrieving client records from MongoDB Atlas...</span>
            </div>
          ) : error ? (
            <div style={{ padding: '3rem', textAlign: 'center', background: '#ffffff', borderRadius: '12px', border: '1px solid #fee2e2' }}>
              <div style={{ color: '#dc2626', fontWeight: 700, marginBottom: '0.5rem' }}>Failed to load clients</div>
              <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: '1rem' }}>{error}</p>
              <button type="button" className="client-btn client-btn-primary" onClick={fetchClients}>
                Retry Loading
              </button>
            </div>
          ) : processedClients.length === 0 ? (
            <div className="client-empty-state">
              <div className="client-empty-state-icon" style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🏢</div>
              {clients.length === 0 ? (
                <>
                  <h3 style={{ margin: '0 0 0.4rem 0', color: '#0f172a', fontSize: '1.2rem', fontWeight: 700 }}>
                    No client relationships found
                  </h3>
                  <p style={{ margin: '0 0 1.25rem 0', color: '#64748b', fontSize: '0.85rem', maxWidth: '440px', lineHeight: 1.5 }}>
                    Get started by adding your first enterprise client or converting a Won Lead directly into an active client relationship.
                  </p>
                  <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
                    <button
                      type="button"
                      className="client-btn client-btn-primary"
                      onClick={() => setShowAddModal(true)}
                    >
                      <PlusIcon /> Add Client
                    </button>
                    <button
                      type="button"
                      className="client-btn client-btn-secondary"
                      onClick={() => {
                        loadWonLeads();
                        setShowWonLeadsModal(true);
                      }}
                    >
                      Convert Won Lead
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h3 style={{ margin: '0 0 0.4rem 0', color: '#0f172a', fontSize: '1.1rem', fontWeight: 700 }}>
                    No matching client records
                  </h3>
                  <p style={{ margin: '0 0 1.25rem 0', color: '#64748b', fontSize: '0.85rem' }}>
                    None of the client records match your current search and filter settings.
                  </p>
                  <button
                    type="button"
                    className="client-btn client-btn-secondary"
                    onClick={() => {
                      setStatusFilter('all');
                      setHealthFilter('all');
                      setOwnerFilter('all');
                      setIndustryFilter('all');
                      setSourceFilter('all');
                      setSearch('');
                      setCurrentPage(1);
                    }}
                  >
                    Clear All Filters
                  </button>
                </>
              )}
            </div>
          ) : viewMode === 'table' ? (
            /* ── VIEW A: TABLE VIEW (All 13 Requested Columns + Bulk Actions) ── */
            <div className="client-table-container">
              {selectedClientIds.length > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', padding: '0.7rem 1rem', background: '#0f172a', color: '#ffffff', borderRadius: '10px 10px 0 0', fontSize: '0.8rem' }}>
                  <span><strong>{selectedClientIds.length}</strong> client(s) selected</span>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} style={{ padding: '0.32rem 0.5rem', borderRadius: '6px' }}>
                      <option value="">Set Status...</option>
                      {['Active', 'Prospect', 'Onboarding', 'Inactive', 'On Hold', 'Completed', 'Archived'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <button type="button" className="client-btn-sm" disabled={!bulkStatus} onClick={() => handleBulkClientAction({ action: 'status', status: bulkStatus })}>
                      Apply
                    </button>

                    <select value={bulkHealth} onChange={(e) => setBulkHealth(e.target.value)} style={{ padding: '0.32rem 0.5rem', borderRadius: '6px' }}>
                      <option value="">Set Health...</option>
                      <option value="Healthy">Healthy</option>
                      <option value="Attention">Needs Attention</option>
                      <option value="At Risk">At Risk</option>
                    </select>
                    <button type="button" className="client-btn-sm" disabled={!bulkHealth} onClick={() => handleBulkClientAction({ action: 'health', health: bulkHealth })}>
                      Apply
                    </button>

                    {canClientAction('assign') && (
                      <>
                        <select value={bulkOwner} onChange={(e) => setBulkOwner(e.target.value)} style={{ padding: '0.32rem 0.5rem', borderRadius: '6px' }}>
                          <option value="">Assign / Unassign...</option>
                          <option value="__unassign__">Move to Unassigned Queue</option>
                          {employees.map((emp) => (
                            <option key={emp._id} value={emp._id}>{emp.firstName} {emp.lastName}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="client-btn-sm"
                          disabled={!bulkOwner}
                          onClick={() =>
                            handleBulkClientAction(
                              bulkOwner === '__unassign__'
                                ? { action: 'unassign', reason: 'Bulk moved to Unassigned Admin Queue' }
                                : { action: 'assign', ownerId: bulkOwner, reason: 'Bulk owner assignment' }
                            )
                          }
                        >
                          Assign
                        </button>
                      </>
                    )}

                    {canClientAction('delete') && (
                      <button
                        type="button"
                        className="client-btn-sm"
                        style={{ background: '#dc2626', color: '#ffffff', borderColor: '#dc2626' }}
                        onClick={() => {
                          if (window.confirm(`Archive ${selectedClientIds.length} selected client(s)?`)) {
                            handleBulkClientAction({ action: 'archive' });
                          }
                        }}
                      >
                        Archive Selected
                      </button>
                    )}
                    <button type="button" className="client-btn-sm" onClick={() => setSelectedClientIds([])}>Clear</button>
                  </div>
                </div>
              )}
              <div className="client-table-scroll-wrapper">
                <table className="client-master-table">
                  <thead>
                    <tr>
                      <th style={{ width: '32px' }}>
                        <input
                          type="checkbox"
                          checked={paginatedClients.length > 0 && paginatedClients.every((c) => selectedClientIds.includes(c._id))}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedClientIds(paginatedClients.map((c) => c._id));
                            } else {
                              setSelectedClientIds([]);
                            }
                          }}
                        />
                      </th>
                      <th onClick={() => handleSort('clientCode')} style={{ cursor: 'pointer' }}>
                        Client ID {sortBy === 'clientCode' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleSort('company')} style={{ cursor: 'pointer' }}>
                        Company / Client Name {sortBy === 'company' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th>Primary Contact</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th onClick={() => handleSort('industry')} style={{ cursor: 'pointer' }}>
                        Industry {sortBy === 'industry' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th>Account Owner</th>
                      <th onClick={() => handleSort('status')} style={{ cursor: 'pointer' }}>
                        Relationship Status {sortBy === 'status' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleSort('health')} style={{ cursor: 'pointer' }}>
                        Client Health {sortBy === 'health' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleSort('dealValue')} style={{ cursor: 'pointer' }}>
                        Contract Value {sortBy === 'dealValue' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th>Outstanding Balance</th>
                      <th onClick={() => handleSort('lastContact')} style={{ cursor: 'pointer' }}>
                        Last Interaction {sortBy === 'lastContact' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleSort('nextFollowUp')} style={{ cursor: 'pointer' }}>
                        Next Follow-up {sortBy === 'nextFollowUp' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th style={{ minWidth: '150px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedClients.map((c) => (
                      <tr key={c._id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedClientIds.includes(c._id)}
                            onChange={() =>
                              setSelectedClientIds((prev) =>
                                prev.includes(c._id) ? prev.filter((id) => id !== c._id) : [...prev, c._id]
                              )
                            }
                          />
                        </td>
                        {/* 1. Client ID */}
                        <td>
                          <span className="client-code-tag">{c.clientCode || 'CL-NEW'}</span>
                        </td>

                        {/* 2. Company / Client Name */}
                        <td>
                          <strong style={{ color: '#0f172a', fontSize: '0.875rem' }}>
                            {c.company || c.name || 'Account'}
                          </strong>
                          {c.companyType && (
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>
                              {c.companyType}
                            </span>
                          )}
                        </td>

                        {/* 3. Primary Contact */}
                        <td>
                          <strong style={{ fontSize: '0.825rem', color: '#1e293b' }}>
                            {c.contactPerson || c.name || 'Primary Contact'}
                          </strong>
                          {c.designation && (
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>
                              {c.designation}
                            </span>
                          )}
                        </td>

                        {/* 4. Email */}
                        <td>
                          {c.email ? (
                            <a href={`mailto:${c.email}`} style={{ color: '#2563eb', fontSize: '0.8rem' }}>
                              {c.email}
                            </a>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>—</span>
                          )}
                        </td>

                        {/* 5. Phone */}
                        <td>
                          {c.phone ? (
                            <a href={`tel:${c.phone}`} style={{ color: '#2563eb', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                              {c.phone}
                            </a>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>—</span>
                          )}
                        </td>

                        {/* 6. Industry */}
                        <td>
                          <span style={{ fontSize: '0.8rem', color: '#334155' }}>{c.industry || 'IT & Services'}</span>
                        </td>

                        {/* 7. Account Owner */}
                        <td>
                          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: c.owner ? '#1e293b' : '#ea580c' }}>
                            {c.owner ? `${c.owner.firstName} ${c.owner.lastName || ''}` : 'Unassigned'}
                          </span>
                        </td>

                        {/* 8. Relationship Status */}
                        <td>
                          <span className={`client-status-badge ${(c.status || 'Active').toLowerCase().replace(/\s+/g, '-')}`}>
                            {c.status || 'Active'}
                          </span>
                        </td>

                        {/* 9. Client Health */}
                        <td>
                          <span className={`client-health-badge health-${(c.health || 'Healthy').toLowerCase().replace(/\s+/g, '-')}`}>
                            {c.health || 'Healthy'}
                          </span>
                        </td>

                        {/* 10. Contract Value */}
                        <td>
                          <strong style={{ color: '#059669', fontSize: '0.85rem' }}>
                            {formatINR(c.dealValue || c.contractValue || 0)}
                          </strong>
                        </td>

                        {/* 11. Outstanding Balance */}
                        <td>
                          <strong style={{ color: (c.outstandingBalance || 0) > 0 ? '#dc2626' : '#64748b', fontSize: '0.85rem' }}>
                            {formatINR(c.outstandingBalance || 0)}
                          </strong>
                        </td>

                        {/* 12. Last Interaction */}
                        <td>
                          <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                            {formatDate(c.lastContact || c.updatedAt)}
                          </span>
                        </td>

                        {/* 13. Next Follow-up */}
                        <td>
                          <span
                            style={{
                              fontSize: '0.8rem',
                              fontWeight: c.nextFollowUp ? 600 : 400,
                              color: c.nextFollowUp ? '#2563eb' : '#64748b',
                            }}
                          >
                            {formatDate(c.nextFollowUp)}
                          </span>
                        </td>

                        {/* 14. Actions (Prominent "Manage Client" button, No Three-Dot Menu) */}
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                            <button
                              type="button"
                              className="client-btn-manage-primary"
                              onClick={() => openManageWorkspace(c._id)}
                              title="Open full client relationship workspace"
                            >
                              Manage Client
                            </button>
                            <button
                              type="button"
                              className="client-tbl-btn"
                              onClick={() => setDrawerClientId(c._id)}
                              title="Quick glance summary drawer"
                            >
                              View
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Bar */}
              <div className="client-pagination-bar">
                <span className="client-pagination-info">
                  Showing {(currentPage - 1) * pageSize + 1}–
                  {Math.min(currentPage * pageSize, processedClients.length)} of {processedClients.length} clients
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#64748b' }}>
                    <span>Rows:</span>
                    <select
                      className="client-page-select"
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </div>

                  <div className="client-pagination-controls">
                    <button
                      type="button"
                      className="client-page-nav-btn"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </button>
                    <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 600 }}>
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      className="client-page-nav-btn"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ── VIEW B: CARDS VIEW ── */
            <>
              <div className="client-cards-grid">
                {paginatedClients.map((c) => (
                  <div key={c._id} className="client-crm-card" onClick={() => openManageWorkspace(c._id)}>
                    <div className="client-crm-card-top">
                      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minWidth: 0 }}>
                        <div className="client-avatar-badge">
                          {(c.company || c.name || 'C').charAt(0).toUpperCase()}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <h4 className="client-crm-card-title">{c.company || c.name}</h4>
                          <span className="client-crm-card-industry">{c.industry || 'Technology & IT'}</span>
                        </div>
                      </div>
                      <span className="client-code-tag">{c.clientCode || 'CL-NEW'}</span>
                    </div>

                    <div className="client-crm-card-body">
                      <div className="client-crm-info-row">
                        <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Contact:</span>
                        <strong style={{ color: '#1e293b' }}>{c.contactPerson || c.name || 'Primary Contact'}</strong>
                        {c.designation && <span style={{ color: '#94a3b8', fontSize: '0.72rem' }}>({c.designation})</span>}
                      </div>
                      <div className="client-crm-info-row">
                        <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Email:</span>
                        <span>{c.email || '—'}</span>
                      </div>
                      <div className="client-crm-info-row">
                        <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Phone:</span>
                        <span>{c.phone || '—'}</span>
                      </div>
                      <div className="client-crm-info-row">
                        <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Owner:</span>
                        <span style={{ fontWeight: 600, color: '#1e293b' }}>
                          {c.owner ? `${c.owner.firstName} ${c.owner.lastName || ''}` : 'Team'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem', alignItems: 'center' }}>
                        <span className={`client-status-badge ${(c.status || 'Active').toLowerCase().replace(/\s+/g, '-')}`}>
                          {c.status || 'Active'}
                        </span>
                        <span className={`client-health-badge health-${(c.health || 'Healthy').toLowerCase().replace(/\s+/g, '-')}`}>
                          {c.health || 'Healthy'}
                        </span>
                      </div>

                      <div className="client-crm-card-stats">
                        <div>
                          <span className="crm-stat-lbl">Contract</span>
                          <span className="crm-stat-val" style={{ color: '#059669' }}>
                            {formatINR(c.dealValue || c.contractValue || 0)}
                          </span>
                        </div>
                        <div>
                          <span className="crm-stat-lbl">Outstanding</span>
                          <span className="crm-stat-val" style={{ color: (c.outstandingBalance || 0) > 0 ? '#dc2626' : '#64748b' }}>
                            {formatINR(c.outstandingBalance || 0)}
                          </span>
                        </div>
                        <div>
                          <span className="crm-stat-lbl">Next Follow</span>
                          <span className="crm-stat-val">
                            {c.nextFollowUp ? formatDate(c.nextFollowUp) : 'None'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="client-crm-card-foot" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="client-btn-manage-primary"
                        style={{ width: '100%', justifyContent: 'center' }}
                        onClick={() => openManageWorkspace(c._id)}
                      >
                        Manage Client
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination Bar */}
              <div className="client-pagination-bar" style={{ borderRadius: '12px', marginTop: '1rem' }}>
                <span className="client-pagination-info">
                  Showing {(currentPage - 1) * pageSize + 1}–
                  {Math.min(currentPage * pageSize, processedClients.length)} of {processedClients.length} clients
                </span>

                <div className="client-pagination-controls">
                  <button
                    type="button"
                    className="client-page-nav-btn"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                  >
                    Previous
                  </button>
                  <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 600 }}>
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    className="client-page-nav-btn"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================
          TAB 3: FOLLOW-UPS MANAGEMENT SYSTEM
          ======================================================== */}
      {internalTab === 'followups' && (
        <FollowUpWorkspace
          clients={clients}
          employees={employees}
          user={user}
          openManageWorkspace={openManageWorkspace}
          showToast={showToast}
          refreshClientsData={refreshAllData}
        />
      )}

      {/* ========================================================
          TAB 4: CLIENT ACTIVITIES TAB
          ======================================================== */}
      {internalTab === 'activities' && (
        <ClientErrorBoundary onBack={() => switchInternalTab('dashboard')}>
          <ClientActivitiesWorkspace
            clients={clients}
            employees={employees}
            user={user}
            onOpenManageWorkspace={openManageWorkspace}
            showToast={showToast}
            onActivityMutated={refreshAllData}
          />
        </ClientErrorBoundary>
      )}

      {/* ========================================================
          TAB 5: OPPORTUNITIES WORKSPACE (Complete Sales Pipeline)
          ======================================================== */}
      {internalTab === 'opportunities' && (
        <ClientErrorBoundary onBack={() => switchInternalTab('dashboard')}>
          <ClientOpportunitiesWorkspace
            clients={clients}
            employees={employees}
            user={user}
            onOpenManageWorkspace={openManageWorkspace}
            onOpportunityMutated={refreshAllData}
          />
        </ClientErrorBoundary>
      )}

      {/* ========================================================
          TAB 6: CLIENT REPORTS TAB (Authoritative Real Analytics)
          ======================================================== */}
      {internalTab === 'reports' && (
        <div className="client-reports-container">
          <div className="client-reports-header">
            <div>
              <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a', fontWeight: 700 }}>
                Client Portfolio &amp; Performance Reports
              </h3>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.825rem', color: '#64748b' }}>
                Executive intelligence across contract value, relationship health, revenue by industry, and BD portfolios.
              </p>
            </div>
            <button
              type="button"
              className="client-btn client-btn-secondary"
              onClick={() => handleExportClients(true)}
            >
              <ExportIcon /> Export Full Report CSV
            </button>
          </div>

          {/* Top Key Metrics Row */}
          <div className="client-reports-metrics-row">
            <div className="client-report-stat-card">
              <span className="stat-label">Total Contract Value</span>
              <strong className="stat-value" style={{ color: '#059669' }}>
                {formatINR(kpis.totalContractValue)}
              </strong>
              <span className="stat-desc">Authoritative won contracts book</span>
            </div>

            <div className="client-report-stat-card">
              <span className="stat-label">Outstanding Invoiced Balance</span>
              <strong className="stat-value" style={{ color: kpis.outstandingPayments > 0 ? '#dc2626' : '#64748b' }}>
                {formatINR(kpis.outstandingPayments)}
              </strong>
              <span className="stat-desc">Verified from Finance invoicing records</span>
            </div>

            <div className="client-report-stat-card">
              <span className="stat-label">Average Account Value</span>
              <strong className="stat-value" style={{ color: '#2563eb' }}>
                {formatINR(reportsData.avgAccountValue)}
              </strong>
              <span className="stat-desc">Per active client account</span>
            </div>

            <div className="client-report-stat-card">
              <span className="stat-label">Healthy Relationship Ratio</span>
              <strong className="stat-value" style={{ color: '#16a34a' }}>
                {reportsData.healthRate}%
              </strong>
              <span className="stat-desc">{reportsData.healthyCount} of {clients.length} accounts healthy</span>
            </div>
          </div>

          {/* Visual Breakdown Grid */}
          <div className="client-reports-grid-2">
            {/* 1. Revenue by Industry */}
            <div className="client-report-card">
              <div className="client-report-card-head">
                <h4 className="client-report-card-title">Contract Value by Industry</h4>
                <span className="client-report-card-sub">{reportsData.industryList.length} Industries Served</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {reportsData.industryList.map((ind) => {
                  const pct = kpis.totalContractValue > 0 ? Math.round((ind.totalValue / kpis.totalContractValue) * 100) : 0;
                  return (
                    <div key={ind.name} className="client-report-bar-row">
                      <div className="client-report-bar-header">
                        <span>
                          <strong>{ind.name}</strong> ({ind.count} {ind.count === 1 ? 'account' : 'accounts'})
                        </span>
                        <span style={{ color: '#059669', fontWeight: 700 }}>
                          {formatINR(ind.totalValue)} ({pct}%)
                        </span>
                      </div>
                      <div className="client-report-bar-track">
                        <div
                          className="client-report-bar-fill"
                          style={{ width: `${Math.max(4, pct)}%`, background: '#2563eb' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. Relationship Health Distribution */}
            <div className="client-report-card">
              <div className="client-report-card-head">
                <h4 className="client-report-card-title">Relationship Health Distribution</h4>
                <span className="client-report-card-sub">Rule-Based Assessment</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                  <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '0.85rem', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: '#166534', fontWeight: 700 }}>HEALTHY</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#15803d' }}>{reportsData.healthyCount}</div>
                    <span style={{ fontSize: '0.7rem', color: '#15803d' }}>Stable engagement</span>
                  </div>
                  <div style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: '0.85rem', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: '#92400e', fontWeight: 700 }}>NEEDS ATTENTION</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#b45309' }}>{reportsData.attentionCount}</div>
                    <span style={{ fontSize: '0.7rem', color: '#b45309' }}>Follow-up due soon</span>
                  </div>
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '0.85rem', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: '#991b1b', fontWeight: 700 }}>AT RISK</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#dc2626' }}>{reportsData.atRiskCount}</div>
                    <span style={{ fontSize: '0.7rem', color: '#dc2626' }}>Overdue touchpoints</span>
                  </div>
                </div>

                <div style={{ fontSize: '0.78rem', color: '#64748b', background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', lineHeight: 1.5 }}>
                  <strong style={{ color: '#1e293b' }}>Health Scoring Criteria:</strong>
                  <br />• <strong>At Risk:</strong> Overdue follow-up &gt; 3 days, overdue unpaid invoices, or zero activity in 60+ days.
                  <br />• <strong>Needs Attention:</strong> Scheduled check-in approaching within 48h or 30+ days without touchpoint.
                  <br />• <strong>Healthy:</strong> Active engagement and completed follow-ups within the last 30 days.
                </div>
              </div>
            </div>

            {/* 3. Account Owner Portfolios */}
            <div className="client-report-card">
              <div className="client-report-card-head">
                <h4 className="client-report-card-title">Account Owner Portfolios</h4>
                <span className="client-report-card-sub">{reportsData.ownerList.length} BD Staff</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {reportsData.ownerList.map((owner) => (
                  <div key={owner.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.55rem 0.75rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <div>
                      <strong style={{ color: '#0f172a', fontSize: '0.85rem' }}>{owner.name}</strong>
                      <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>
                        {owner.count} {owner.count === 1 ? 'account managed' : 'accounts managed'}
                      </span>
                    </div>
                    <strong style={{ color: '#059669', fontSize: '0.9rem' }}>
                      {formatINR(owner.totalValue)}
                    </strong>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Relationship Status Breakdown */}
            <div className="client-report-card">
              <div className="client-report-card-head">
                <h4 className="client-report-card-title">Relationship Status Lifecycle</h4>
                <span className="client-report-card-sub">Active CRM Lifecycle Stages</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {Object.entries(reportsData.statusMap).map(([status, count]) => {
                  const pct = clients.length > 0 ? Math.round((count / clients.length) * 100) : 0;
                  return (
                    <div key={status} className="client-report-bar-row">
                      <div className="client-report-bar-header">
                        <span><strong>{status}</strong></span>
                        <span>{count} ({pct}%)</span>
                      </div>
                      <div className="client-report-bar-track">
                        <div
                          className="client-report-bar-fill"
                          style={{
                            width: `${Math.max(5, pct)}%`,
                            background: status === 'Active' ? '#16a34a' : status === 'Onboarding' ? '#0284c7' : '#64748b',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODALS & DRAWERS ── */}

      {/* Modal: Import Clients via CSV */}
      {showImportModal && (
        <div className="bd-modal-overlay" onClick={() => setShowImportModal(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '680px' }}>
            <div className="bd-modal-head">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a' }}>Bulk Import Clients via CSV</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Upload CSV records with automated validation against MongoDB Atlas.
                </p>
              </div>
              <button type="button" onClick={() => setShowImportModal(false)} className="client-btn-close">✕</button>
            </div>
            <div className="bd-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong style={{ fontSize: '0.85rem', color: '#1e293b' }}>Need the CSV Template?</strong>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>Download sample format with all required columns.</p>
                </div>
                <button
                  type="button"
                  className="client-btn client-btn-secondary"
                  style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}
                  onClick={() => {
                    const headers = 'company,email,phone,contactPerson,industry,website,companyType,address,city,dealValue,notes';
                    const row = 'Atlas Global Tech,contact@atlasglobal.test,+91 9988776655,Vikram Seth,Technology & IT,https://atlasglobal.test,Private Limited,Tech Park,Bangalore,500000,Bulk import sample';
                    const blob = new Blob([`${headers}\n${row}`], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'client_import_template.csv';
                    a.click();
                  }}
                >
                  Download Sample CSV
                </button>
              </div>

              <div style={{ border: '2px dashed #cbd5e1', borderRadius: '10px', padding: '1.75rem', textAlign: 'center', background: '#fafafa' }}>
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleImportFileChange}
                  style={{ display: 'none' }}
                  id="client-csv-upload-inp-modal"
                />
                <label htmlFor="client-csv-upload-inp-modal" className="client-btn client-btn-primary" style={{ cursor: 'pointer', display: 'inline-block' }}>
                  Select CSV File
                </label>
                {importFile && (
                  <p style={{ margin: '0.75rem 0 0 0', fontSize: '0.85rem', color: '#15803d', fontWeight: 600 }}>
                    Selected: {importFile.name} ({importPreview.length} records ready)
                  </p>
                )}
              </div>

              {importError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '0.75rem 1rem', borderRadius: '8px', fontSize: '0.85rem' }}>
                  ⚠️ {importError}
                </div>
              )}

              {importResult && (
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '0.85rem 1rem', borderRadius: '8px', fontSize: '0.85rem' }}>
                  <strong>Import Complete:</strong> {importResult.importedCount} imported, {importResult.duplicateCount} duplicates skipped, {importResult.errorCount} errors.
                </div>
              )}
            </div>
            <div className="bd-modal-foot">
              <button type="button" onClick={() => setShowImportModal(false)} className="client-btn client-btn-secondary">
                Close
              </button>
              {importPreview.length > 0 && !importResult && (
                <button
                  type="button"
                  className="client-btn client-btn-primary"
                  onClick={handleExecuteImport}
                  disabled={importing}
                >
                  {importing ? 'Importing...' : `Import ${importPreview.length} Clients`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Export Clients via CSV */}
      {showExportModal && (
        <div className="bd-modal-overlay" onClick={() => setShowExportModal(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
            <div className="bd-modal-head">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a' }}>Export Client CRM Records</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Generate CSV spreadsheets of your CRM database records.
                </p>
              </div>
              <button type="button" onClick={() => setShowExportModal(false)} className="client-btn-close">✕</button>
            </div>
            <div className="bd-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ margin: 0, color: '#0f172a', fontSize: '0.95rem' }}>Export Current Filtered List</h4>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Exports currently matched search/filters ({processedClients.length} clients).
                  </p>
                </div>
                <button
                  type="button"
                  className="client-btn client-btn-primary"
                  onClick={() => {
                    handleExportClients(false);
                    setShowExportModal(false);
                  }}
                >
                  Export ({processedClients.length})
                </button>
              </div>

              <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ margin: 0, color: '#0f172a', fontSize: '0.95rem' }}>Export All Database Clients</h4>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                    Exports all accessible clients in your CRM database ({clients.length} clients).
                  </p>
                </div>
                <button
                  type="button"
                  className="client-btn client-btn-secondary"
                  onClick={() => {
                    handleExportClients(true);
                    setShowExportModal(false);
                  }}
                >
                  Export All ({clients.length})
                </button>
              </div>
            </div>
            <div className="bd-modal-foot">
              <button type="button" onClick={() => setShowExportModal(false)} className="client-btn client-btn-secondary">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Convert Won Leads to Clients */}
      {showWonLeadsModal && (
        <div className="bd-modal-overlay" onClick={() => setShowWonLeadsModal(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '820px' }}>
            <div className="bd-modal-head">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a' }}>Convert Won Leads to Clients</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  1-click onboard won business deals with automatic carryover of contact and commercial value.
                </p>
              </div>
              <button type="button" onClick={() => setShowWonLeadsModal(false)} className="client-btn-close">✕</button>
            </div>
            <div className="bd-modal-body">
              {wonLeadsLoading ? (
                <div style={{ padding: '3rem', textAlign: 'center' }}>
                  <div className="client-spinner" style={{ margin: '0 auto 1rem auto' }} />
                  <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Fetching won leads from MongoDB...</span>
                </div>
              ) : wonLeadsList.length === 0 ? (
                <div className="client-empty-mini" style={{ padding: '2rem' }}>
                  <span>✓ All won leads have already been converted to client accounts!</span>
                </div>
              ) : (
                <div className="client-table-responsive" style={{ maxHeight: '380px' }}>
                  <table className="client-table">
                    <thead>
                      <tr>
                        <th>Lead / Company</th>
                        <th>Contact Person</th>
                        <th>Deal Value</th>
                        <th>Requirement</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wonLeadsList.map((lead) => (
                        <tr key={lead._id}>
                          <td>
                            <strong style={{ color: '#0f172a' }}>{lead.company || lead.name}</strong>
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>
                              {lead.leadCode}
                            </span>
                          </td>
                          <td>
                            <strong style={{ fontSize: '0.825rem', color: '#1e293b' }}>{lead.contactPerson || lead.name}</strong>
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b' }}>{lead.phone || lead.email}</span>
                          </td>
                          <td>
                            <strong style={{ color: '#059669', fontSize: '0.85rem' }}>
                              {formatINR(lead.dealValue || lead.estimatedValue)}
                            </strong>
                          </td>
                          <td>
                            <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                              {lead.requirement ? lead.requirement.slice(0, 45) + (lead.requirement.length > 45 ? '…' : '') : lead.interestedService || '—'}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="client-btn-manage-primary"
                              disabled={convertingLeadId === lead._id}
                              onClick={() => handleConvertLead(lead._id)}
                            >
                              {convertingLeadId === lead._id ? 'Converting...' : 'Convert to Client'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="bd-modal-foot">
              <button type="button" onClick={() => setShowWonLeadsModal(false)} className="client-btn client-btn-secondary">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer: Quick Glance (Section 9 "View Client") */}
      {drawerClientId && (
        <ClientDetailDrawer
          clientId={drawerClientId}
          onClose={() => setDrawerClientId(null)}
          onClientUpdated={refreshAllData}
        />
      )}

      {/* Modal: Add / Edit Client */}
      {showAddModal && (
        <ClientFormModal
          clientToEdit={clientToEdit}
          onClose={() => {
            setShowAddModal(false);
            setClientToEdit(null);
          }}
          onCreated={() => {
            showToast('Client onboarded successfully.');
            refreshAllData();
          }}
          onUpdated={() => {
            showToast('Client updated successfully.');
            refreshAllData();
          }}
        />
      )}

      {/* Modal: Complete Follow-up */}
      {selectedFollowUpForComplete && (
        <div className="bd-modal-overlay" onClick={() => setSelectedFollowUpForComplete(null)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="bd-modal-head">
              <h3 style={{ margin: 0 }}>Complete Follow-up</h3>
              <button type="button" onClick={() => setSelectedFollowUpForComplete(null)} className="client-btn-close">✕</button>
            </div>
            <form onSubmit={handleExecuteCompleteFollowUp}>
              <div className="bd-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#475569' }}>
                  Completing: <strong>{selectedFollowUpForComplete.title}</strong>
                </p>
                <div className="client-field-group">
                  <label className="client-field-label">Follow-up Outcome *</label>
                  <select
                    className="client-field-input"
                    value={completeForm.outcome}
                    onChange={(e) => setCompleteForm({ ...completeForm, outcome: e.target.value })}
                  >
                    <option value="Connected">Connected &amp; Done</option>
                    <option value="Scheduled Next Call">Scheduled Next Call</option>
                    <option value="Proposal Requested">Proposal Requested</option>
                    <option value="Deal Advanced">Deal Advanced</option>
                    <option value="No Answer">No Answer / Left Message</option>
                  </select>
                </div>
                <div className="client-field-group">
                  <label className="client-field-label">Completion Notes</label>
                  <textarea
                    className="client-field-input"
                    rows={2}
                    placeholder="Discussion points, agreed next steps..."
                    value={completeForm.notes}
                    onChange={(e) => setCompleteForm({ ...completeForm, notes: e.target.value })}
                  />
                </div>
                <div className="client-field-group">
                  <label className="client-field-label">Next Follow-up Date (Optional)</label>
                  <input
                    type="date"
                    className="client-field-input"
                    value={completeForm.nextFollowUpDate}
                    onChange={(e) => setCompleteForm({ ...completeForm, nextFollowUpDate: e.target.value })}
                  />
                </div>
              </div>
              <div className="bd-modal-foot">
                <button type="button" onClick={() => setSelectedFollowUpForComplete(null)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="client-btn client-btn-primary">
                  Mark Completed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reschedule Follow-up */}
      {selectedFollowUpForReschedule && (
        <div className="bd-modal-overlay" onClick={() => setSelectedFollowUpForReschedule(null)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="bd-modal-head">
              <h3 style={{ margin: 0 }}>Reschedule Follow-up</h3>
              <button type="button" onClick={() => setSelectedFollowUpForReschedule(null)} className="client-btn-close">✕</button>
            </div>
            <form onSubmit={handleExecuteRescheduleFollowUp}>
              <div className="bd-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
                  <div className="client-field-group">
                    <label className="client-field-label">New Follow-up Date *</label>
                    <input
                      type="date"
                      className="client-field-input"
                      value={rescheduleForm.rescheduledToDate}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, rescheduledToDate: e.target.value })}
                      required
                    />
                  </div>
                  <div className="client-field-group">
                    <label className="client-field-label">Time</label>
                    <input
                      type="text"
                      className="client-field-input"
                      value={rescheduleForm.rescheduledToTime}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, rescheduledToTime: e.target.value })}
                    />
                  </div>
                </div>
                <div className="client-field-group">
                  <label className="client-field-label">Reason for Rescheduling</label>
                  <input
                    type="text"
                    className="client-field-input"
                    placeholder="e.g. Stakeholder out of office"
                    value={rescheduleForm.notes}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, notes: e.target.value })}
                  />
                </div>
              </div>
              <div className="bd-modal-foot">
                <button type="button" onClick={() => setSelectedFollowUpForReschedule(null)} className="client-btn client-btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="client-btn client-btn-primary">
                  Reschedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  if (manageClientId) {
    const workspaceContent = (
      <ClientErrorBoundary onBack={closeManageWorkspace} clientId={manageClientId}>
        <ClientWorkspace
          key={manageClientId}
          clientId={manageClientId}
          onBack={closeManageWorkspace}
          onClientUpdated={refreshAllData}
        />
      </ClientErrorBoundary>
    );
    return isEmbedded ? workspaceContent : <UserLayout pageTitle="Client Relationship Management">{workspaceContent}</UserLayout>;
  }

  return isEmbedded ? content : <UserLayout pageTitle="Client Relationship Management">{content}</UserLayout>;
}
