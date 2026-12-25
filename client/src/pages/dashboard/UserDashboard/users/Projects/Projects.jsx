import React, { useState, useEffect, useMemo, useCallback, useContext } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import apiClient from '../../../../../services/apiClient';
import { AppContext } from '../../../../../context/AppContext';
import UserLayout from '../components/UserLayout';
import './Projects.css';

// ── SVG ICONS ─────────────────────────────────────────────────────────────
const Icons = {
  Plus: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>
    </svg>
  ),
  Search: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
  ),
  Table: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18"></path>
    </svg>
  ),
  Board: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="5" height="18" rx="1"></rect>
      <rect x="11" y="3" width="5" height="12" rx="1"></rect>
      <rect x="19" y="3" width="5" height="15" rx="1"></rect>
    </svg>
  ),
  Timeline: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line>
      <circle cx="8" cy="6" r="2"></circle><circle cx="16" cy="12" r="2"></circle><circle cx="11" cy="18" r="2"></circle>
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
  Close: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>
  ),
  More: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="1"></circle><circle cx="19" cy="12" r="1"></circle><circle cx="5" cy="12" r="1"></circle>
    </svg>
  ),
  Calendar: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>
    </svg>
  ),
  AlertTriangle: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
      <line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line>
    </svg>
  ),
  CheckCircle: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>
    </svg>
  ),
  Folder: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
    </svg>
  ),
  Eye: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>
    </svg>
  ),
  Edit: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
    </svg>
  ),
  Settings: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"></circle>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
    </svg>
  ),
  Trash: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    </svg>
  ),
  FileText: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline>
    </svg>
  ),
  DollarSign: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
    </svg>
  ),
  Flag: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path><line x1="4" y1="22" x2="4" y2="15"></line>
    </svg>
  ),
  Users: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
    </svg>
  ),
  MessageSquare: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
    </svg>
  ),
  BarChart: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line>
    </svg>
  ),
  Clock: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
    </svg>
  ),
  GitBranch: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="6" y1="3" x2="6" y2="15"></line><circle cx="18" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><path d="M18 9a9 9 0 0 1-9 9"></path>
    </svg>
  ),
  Zap: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
    </svg>
  ),
  Pause: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>
    </svg>
  ),
  CheckSquare: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
    </svg>
  ),
  Clipboard: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect>
    </svg>
  ),
  Printer: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect>
    </svg>
  ),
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

const formatCurrency = (val, currency = 'INR') => {
  const num = Number(val) || 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: 0,
    }).format(num);
  } catch {
    return `₹${num.toLocaleString('en-IN')}`;
  }
};

const getInitials = (name, email) => {
  if (name && typeof name === 'string') {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    if (parts[0]) return parts[0].slice(0, 2).toUpperCase();
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return 'PM';
};

export default function Projects({ isEmbedded = false, Layout = UserLayout, pageTitle = 'Project Management & Allocation' } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: routeProjectId } = useParams();
  const { user, can } = useContext(AppContext);

  // ── STATE ───────────────────────────────────────────────────────────────
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Metrics
  const [metrics, setMetrics] = useState({
    totalProjects: 0,
    planningProjects: 0,
    activeProjects: 0,
    onHoldProjects: 0,
    completedProjects: 0,
    cancelledProjects: 0,
    overdueProjects: 0,
    projectsAtRisk: 0,
    upcomingDeadlines: 0,
  });

  // Views & Filters
  const [activeView, setActiveView] = useState('table'); // 'table' | 'board' | 'timeline'
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [healthFilter, setHealthFilter] = useState('All');
  const [clientFilter, setClientFilter] = useState('All');
  const [ownerFilter, setOwnerFilter] = useState('All');
  const [sortField, setSortField] = useState('-updatedAt');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Selection
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeDropdownId, setActiveDropdownId] = useState(null);

  // Reference Lists
  const [clients, setClients] = useState([]);
  const [users, setUsers] = useState([]);
  const [deals, setDeals] = useState([]);
  const [handovers, setHandovers] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);

  // Modals & Drawer
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editFormData, setEditFormData] = useState(null);
  const [selectedProject, setSelectedProject] = useState(null); // Full project for Details Workspace
  const [workspaceTab, setWorkspaceTab] = useState('overview');
  const [statusModal, setStatusModal] = useState({ open: false, project: null, targetStatus: '', note: '', closureNotes: '' });
  const [deleteModal, setDeleteModal] = useState({ open: false, project: null, hard: false });
  const [bulkStatusModal, setBulkStatusModal] = useState({ open: false, status: 'Active' });
  const [bulkOwnerModal, setBulkOwnerModal] = useState({ open: false, ownerId: '' });

  // Workspace Sub-modals
  const [milestoneModal, setMilestoneModal] = useState({ open: false, milestone: null });
  const [deliverableModal, setDeliverableModal] = useState({ open: false, milestoneId: null, deliverable: null });
  const [taskModal, setTaskModal] = useState({ open: false, task: null });
  const [teamModal, setTeamModal] = useState({ open: false });
  const [riskModal, setRiskModal] = useState({ open: false, risk: null });
  const [docModal, setDocModal] = useState({ open: false });
  const [changeReqModal, setChangeReqModal] = useState({ open: false });
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // ── DATA FETCHING ───────────────────────────────────────────────────────
  const fetchMetrics = useCallback(async () => {
    try {
      const res = await apiClient.get('/projects/metrics');
      if (res.data?.data?.summary) {
        setMetrics(res.data.data.summary);
      }
    } catch {
      // Gracefully fall back to local counts
    }
  }, []);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page,
        limit,
        sort: sortField,
      };
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'All') params.status = statusFilter;
      if (priorityFilter !== 'All') params.priority = priorityFilter;
      if (healthFilter !== 'All') params.health = healthFilter;
      if (clientFilter !== 'All') params.clientId = clientFilter;
      if (ownerFilter !== 'All') params.owner = ownerFilter;

      const res = await apiClient.get('/projects', { params });
      const data = res.data?.data;
      if (data) {
        setProjects(data.projects || []);
        setTotalPages(data.totalPages || 1);
        setTotalCount(data.total || 0);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load projects from server');
    } finally {
      setLoading(false);
    }
  }, [page, limit, sortField, search, statusFilter, priorityFilter, healthFilter, clientFilter, ownerFilter]);

  const fetchReferenceData = useCallback(async () => {
    if (!user) return;
    const role = String(user?.role || '').trim().toLowerCase();
    const dept = String(user?.department || user?.jobDetails?.department || '').trim().toUpperCase();
    const rbacKey = String(user?.rbacRoleKey || '').trim().toLowerCase();
    const canViewClients = typeof can === 'function' ? can('crm', 'clients', 'view') : false;
    const isBDOrAdmin =
      ['admin', 'super_admin'].includes(role) ||
      ['BUSINESS DEVELOPMENT', 'BD', 'SALES', 'BUSINESS', 'SALES & BD', 'BD DEPARTMENT'].includes(dept) ||
      rbacKey.includes('bd') ||
      rbacKey.includes('sales');

    try {
      const [uRes, cRes, dRes, hRes] = await Promise.allSettled([
        apiClient.get('/users'),
        canViewClients ? apiClient.get('/clients') : Promise.resolve({ data: { data: [] } }),
        isBDOrAdmin ? apiClient.get('/bd/deals') : Promise.resolve({ data: { data: [] } }),
        isBDOrAdmin ? apiClient.get('/bd/handovers') : Promise.resolve({ data: { data: [] } }),
      ]);

      if (uRes.status === 'fulfilled') {
        const uData = uRes.value.data?.data?.users || uRes.value.data?.data || [];
        setUsers(Array.isArray(uData) ? uData : []);
      }
      if (cRes.status === 'fulfilled') {
        const cData = cRes.value.data?.data?.clients || cRes.value.data?.data || [];
        setClients(Array.isArray(cData) ? cData : []);
      }
      if (dRes.status === 'fulfilled') {
        const dData = dRes.value.data?.data?.deals || dRes.value.data?.data || [];
        setDeals(Array.isArray(dData) ? dData : []);
      }
      if (hRes.status === 'fulfilled') {
        const hData = hRes.value.data?.data?.handovers || hRes.value.data?.data || [];
        setHandovers(Array.isArray(hData) ? hData : []);
      }
    } catch {
      // continue
    }
  }, [user, can]);

  const fetchAnalytics = useCallback(async () => {
    try {
      const res = await apiClient.get('/projects/analytics/overview');
      setAnalyticsData(res.data?.data || res.data || null);
    } catch {
      // silent fallback
    }
  }, []);

  useEffect(() => {
    fetchMetrics();
    fetchReferenceData();
    fetchAnalytics();
  }, [fetchMetrics, fetchReferenceData, fetchAnalytics]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  // If URL has route ID, load that project into workspace
  useEffect(() => {
    if (routeProjectId && routeProjectId !== 'new') {
      loadProjectWorkspace(routeProjectId);
    }
  }, [routeProjectId]);

  const loadProjectWorkspace = async (id) => {
    try {
      const res = await apiClient.get(`/projects/${id}`);
      if (res.data?.data) {
        setSelectedProject(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load project workspace');
    }
  };

  // ── CREATE PROJECT ──────────────────────────────────────────────────────
  const [createForm, setCreateForm] = useState({
    name: '',
    category: 'Tech',
    status: 'Planning',
    priority: 'Medium',
    description: '',
    scope: '',
    clientId: '',
    deal: '',
    handover: '',
    owner: '',
    startDate: '',
    dueDate: '',
    budget: '',
    currency: 'INR',
    budgetNotes: '',
    team: [],
  });

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createForm.name.trim()) {
      setError('Project Name is required');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const payload = { ...createForm };
      if (!payload.deal) delete payload.deal;
      if (!payload.handover) delete payload.handover;
      if (!payload.clientId) delete payload.clientId;
      if (!payload.owner) delete payload.owner;
      if (payload.budget) payload.budget = Number(payload.budget);

      await apiClient.post('/projects', payload);
      setSuccess('Project created successfully in MongoDB Atlas');
      setShowCreateModal(false);
      setCreateForm({
        name: '',
        category: 'Tech',
        status: 'Planning',
        priority: 'Medium',
        description: '',
        scope: '',
        clientId: '',
        deal: '',
        handover: '',
        owner: '',
        startDate: '',
        dueDate: '',
        budget: '',
        currency: 'INR',
        budgetNotes: '',
        team: [],
      });
      fetchProjects();
      fetchMetrics();
    } catch (err) {
      setError(err.response?.data?.message || 'Error creating project');
    } finally {
      setSubmitting(false);
    }
  };

  // ── EDIT PROJECT ────────────────────────────────────────────────────────
  const openEditModal = (prj) => {
    setEditFormData({
      _id: prj._id,
      name: prj.name,
      category: prj.category || 'Tech',
      priority: prj.priority || 'Medium',
      description: prj.description || '',
      scope: prj.scope || '',
      clientId: prj.clientId?._id || prj.clientId || '',
      owner: prj.owner?._id || prj.owner || '',
      startDate: prj.startDate ? prj.startDate.slice(0, 10) : '',
      dueDate: prj.dueDate ? prj.dueDate.slice(0, 10) : '',
      budget: prj.budget || 0,
      currency: prj.currency || 'INR',
      budgetNotes: prj.budgetNotes || '',
    });
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editFormData.name.trim()) return;
    setSubmitting(true);
    try {
      await apiClient.put(`/projects/${editFormData._id}`, editFormData);
      setSuccess('Project details updated successfully');
      setShowEditModal(false);
      fetchProjects();
      if (selectedProject?._id === editFormData._id) {
        loadProjectWorkspace(editFormData._id);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error updating project');
    } finally {
      setSubmitting(false);
    }
  };

  // ── STATUS TRANSITIONS ──────────────────────────────────────────────────
  const handleStatusSubmit = async () => {
    if (!statusModal.project || !statusModal.targetStatus) return;
    setSubmitting(true);
    try {
      await apiClient.patch(`/projects/${statusModal.project._id}/status`, {
        status: statusModal.targetStatus,
        note: statusModal.note,
        closureNotes: statusModal.closureNotes,
      });
      setSuccess(`Project transitioned to ${statusModal.targetStatus}`);
      setStatusModal({ open: false, project: null, targetStatus: '', note: '', closureNotes: '' });
      fetchProjects();
      fetchMetrics();
      if (selectedProject?._id === statusModal.project._id) {
        loadProjectWorkspace(selectedProject._id);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid status transition');
    } finally {
      setSubmitting(false);
    }
  };

  // ── ACTIONS: DUPLICATE, ARCHIVE, RESTORE, DELETE ────────────────────────
  const handleDuplicate = async (id) => {
    try {
      await apiClient.post(`/projects/${id}/duplicate`);
      setSuccess('Project duplicated as a new draft');
      fetchProjects();
      fetchMetrics();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to duplicate project');
    }
  };

  const handleArchive = async (id) => {
    try {
      await apiClient.patch(`/projects/${id}/archive`);
      setSuccess('Project archived successfully');
      fetchProjects();
      fetchMetrics();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to archive project');
    }
  };

  const handleRestore = async (id) => {
    try {
      await apiClient.patch(`/projects/${id}/restore`);
      setSuccess('Project restored from archive');
      fetchProjects();
      fetchMetrics();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to restore project');
    }
  };

  const handleDelete = async () => {
    if (!deleteModal.project) return;
    try {
      await apiClient.delete(`/projects/${deleteModal.project._id}?hard=${deleteModal.hard}`);
      setSuccess('Project deleted/archived successfully');
      setDeleteModal({ open: false, project: null, hard: false });
      if (selectedProject?._id === deleteModal.project._id) setSelectedProject(null);
      fetchProjects();
      fetchMetrics();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete project');
    }
  };

  // ── BULK OPERATIONS ─────────────────────────────────────────────────────
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(projects.map((p) => p._id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleBulkStatus = async () => {
    try {
      await apiClient.post('/projects/bulk', {
        action: 'update_status',
        projectIds: selectedIds,
        status: bulkStatusModal.status,
      });
      setSuccess(`Updated status for ${selectedIds.length} projects`);
      setBulkStatusModal({ open: false, status: 'Active' });
      setSelectedIds([]);
      fetchProjects();
      fetchMetrics();
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk status update failed');
    }
  };

  const handleBulkOwner = async () => {
    if (!bulkOwnerModal.ownerId) return;
    try {
      await apiClient.post('/projects/bulk', {
        action: 'assign_owner',
        projectIds: selectedIds,
        ownerId: bulkOwnerModal.ownerId,
      });
      setSuccess(`Reassigned owner for ${selectedIds.length} projects`);
      setBulkOwnerModal({ open: false, ownerId: '' });
      setSelectedIds([]);
      fetchProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk owner assignment failed');
    }
  };

  const handleBulkArchive = async () => {
    if (!window.confirm(`Archive ${selectedIds.length} selected projects?`)) return;
    try {
      await apiClient.post('/projects/bulk', {
        action: 'archive',
        projectIds: selectedIds,
      });
      setSuccess(`Archived ${selectedIds.length} projects`);
      setSelectedIds([]);
      fetchProjects();
      fetchMetrics();
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk archive failed');
    }
  };

  // ── CSV EXPORT ──────────────────────────────────────────────────────────
  const handleExportCSV = () => {
    if (projects.length === 0) {
      setError('No project records to export');
      return;
    }
    const headers = ['Project ID', 'Project Name', 'Client', 'Manager', 'Category', 'Priority', 'Status', 'Health', 'Progress %', 'Start Date', 'Deadline', 'Budget'];
    const rows = projects.map((p) => [
      `"${p.projectId || ''}"`,
      `"${(p.name || '').replace(/"/g, '""')}"`,
      `"${p.clientId?.company || p.clientId?.name || 'Internal'}"`,
      `"${p.ownerName || (p.owner ? `${p.owner.firstName} ${p.owner.lastName}` : 'Unassigned')}"`,
      `"${p.category || 'Tech'}"`,
      `"${p.priority || 'Medium'}"`,
      `"${p.status || 'Planning'}"`,
      `"${p.health || 'On Track'}"`,
      p.progress || 0,
      p.startDate ? p.startDate.slice(0, 10) : '',
      p.dueDate ? p.dueDate.slice(0, 10) : '',
      p.budget || 0,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Projects_Register_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setSuccess('Projects exported to CSV successfully');
  };

  // ── WORKSPACE ACTIONS ───────────────────────────────────────────────────
  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !selectedProject) return;
    try {
      await apiClient.post(`/projects/${selectedProject._id}/comments`, { content: commentText.trim() });
      setCommentText('');
      loadProjectWorkspace(selectedProject._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to post comment');
    }
  };

  const handleSaveMilestone = async (e) => {
    e.preventDefault();
    const form = e.target;
    const title = form.title.value.trim();
    if (!title) return;
    const payload = {
      title,
      description: form.description.value,
      status: form.status.value,
      weight: Number(form.weight.value) || 1,
      startDate: form.startDate.value || null,
      dueDate: form.dueDate.value || null,
      owner: form.owner.value || null,
      blockedReason: form.blockedReason.value || '',
    };
    try {
      if (milestoneModal.milestone) {
        await apiClient.put(`/projects/${selectedProject._id}/milestones/${milestoneModal.milestone.milestoneId}`, payload);
      } else {
        await apiClient.post(`/projects/${selectedProject._id}/milestones`, payload);
      }
      setMilestoneModal({ open: false, milestone: null });
      loadProjectWorkspace(selectedProject._id);
      fetchProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Error saving milestone');
    }
  };

  const handleDeleteMilestone = async (mId) => {
    if (!window.confirm('Delete this milestone?')) return;
    try {
      await apiClient.delete(`/projects/${selectedProject._id}/milestones/${mId}`);
      loadProjectWorkspace(selectedProject._id);
      fetchProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Error deleting milestone');
    }
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    const form = e.target;
    const title = form.title.value.trim();
    if (!title) return;
    const payload = {
      title,
      description: form.description.value,
      projectId: selectedProject._id,
      priority: form.priority.value,
      status: form.status.value,
      dueDate: form.dueDate.value || null,
      assignedTo: form.assignedTo.value ? [form.assignedTo.value] : [],
    };
    try {
      await apiClient.post('/tasks', payload);
      setTaskModal({ open: false, task: null });
      loadProjectWorkspace(selectedProject._id);
      setSuccess('Task created and linked to project successfully');
    } catch (err) {
      setError(err.response?.data?.message || 'Error creating task');
    }
  };

  const handleSaveRisk = async (e) => {
    e.preventDefault();
    const form = e.target;
    const title = form.title.value.trim();
    if (!title) return;
    const payload = {
      title,
      description: form.description.value,
      severity: form.severity.value,
      probability: form.probability.value,
      impact: form.impact.value,
      mitigationPlan: form.mitigationPlan.value,
      status: form.status.value,
      dueDate: form.dueDate.value || null,
      resolutionNotes: form.resolutionNotes.value || '',
    };
    try {
      if (riskModal.risk) {
        await apiClient.put(`/projects/${selectedProject._id}/risks/${riskModal.risk.riskId}`, payload);
      } else {
        await apiClient.post(`/projects/${selectedProject._id}/risks`, payload);
      }
      setRiskModal({ open: false, risk: null });
      loadProjectWorkspace(selectedProject._id);
      fetchProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Error saving risk');
    }
  };

  const handleDeleteRisk = async (rId) => {
    if (!window.confirm('Delete this risk?')) return;
    try {
      await apiClient.delete(`/projects/${selectedProject._id}/risks/${rId}`);
      loadProjectWorkspace(selectedProject._id);
      fetchProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Error deleting risk');
    }
  };

  const handleAddTeamMember = async (e) => {
    e.preventDefault();
    const form = e.target;
    const userId = form.userId.value;
    if (!userId) return;
    try {
      await apiClient.post(`/projects/${selectedProject._id}/team`, {
        user: userId,
        role: form.role.value || 'Member',
        responsibilities: form.responsibilities.value || '',
      });
      setTeamModal({ open: false });
      loadProjectWorkspace(selectedProject._id);
      fetchProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Error assigning team member');
    }
  };

  const handleRemoveTeamMember = async (userId) => {
    if (!window.confirm('Remove this team member?')) return;
    try {
      await apiClient.delete(`/projects/${selectedProject._id}/team/${userId}`);
      loadProjectWorkspace(selectedProject._id);
      fetchProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Error removing team member');
    }
  };

  const handleAddDependency = async (e) => {
    e.preventDefault();
    const form = e.target;
    const dependsOnProject = form.dependsOnProject.value;
    if (!dependsOnProject) return;
    try {
      await apiClient.post(`/projects/${selectedProject._id}/dependencies`, {
        dependsOnProject,
        type: form.type.value || 'Finish-to-Start',
        notes: form.notes.value || '',
      });
      form.reset();
      loadProjectWorkspace(selectedProject._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Error adding dependency');
    }
  };

  const handleDeleteDependency = async (dependencyId) => {
    try {
      await apiClient.delete(`/projects/${selectedProject._id}/dependencies/${dependencyId}`);
      loadProjectWorkspace(selectedProject._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Error removing dependency');
    }
  };

  const handleUpdateBudget = async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      await apiClient.put(`/projects/${selectedProject._id}/budget`, {
        approvedBudget: Number(form.approvedBudget.value || 0),
        currency: form.currency.value || 'INR',
        budgetNotes: form.budgetNotes.value || '',
      });
      loadProjectWorkspace(selectedProject._id);
      fetchAnalytics();
    } catch (err) {
      setError(err.response?.data?.message || 'Error updating budget');
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      await apiClient.post(`/projects/${selectedProject._id}/expenses`, {
        title: form.title.value,
        category: form.category.value,
        amount: Number(form.amount.value || 0),
        notes: form.notes.value || '',
      });
      form.reset();
      loadProjectWorkspace(selectedProject._id);
      fetchAnalytics();
    } catch (err) {
      setError(err.response?.data?.message || 'Error logging expense');
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    try {
      await apiClient.delete(`/projects/${selectedProject._id}/expenses/${expenseId}`);
      loadProjectWorkspace(selectedProject._id);
      fetchAnalytics();
    } catch (err) {
      setError(err.response?.data?.message || 'Error deleting expense');
    }
  };

  const handleAddIssue = async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      await apiClient.post(`/projects/${selectedProject._id}/issues`, {
        title: form.title.value,
        severity: form.severity.value || 'Medium',
        description: form.description.value || '',
      });
      form.reset();
      loadProjectWorkspace(selectedProject._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Error logging issue');
    }
  };

  const handleResolveIssue = async (issueId) => {
    try {
      await apiClient.patch(`/projects/${selectedProject._id}/issues/${issueId}`, {
        status: 'Resolved',
      });
      loadProjectWorkspace(selectedProject._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Error resolving issue');
    }
  };

  const handleRequestApproval = async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      await apiClient.post(`/projects/${selectedProject._id}/approvals/request`, {
        type: form.type.value || 'Project Completion',
        notes: form.notes.value || '',
      });
      form.reset();
      loadProjectWorkspace(selectedProject._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Error submitting approval request');
    }
  };

  const handleDecideApproval = async (approvalId, status) => {
    try {
      await apiClient.patch(`/projects/${selectedProject._id}/approvals/${approvalId}/decision`, {
        status,
      });
      loadProjectWorkspace(selectedProject._id);
      fetchProjects();
      fetchMetrics();
    } catch (err) {
      setError(err.response?.data?.message || 'Error updating approval');
    }
  };

  const handleAddDocument = async (e) => {
    e.preventDefault();
    const form = e.target;
    const name = form.name.value.trim();
    if (!name) return;
    try {
      await apiClient.post(`/projects/${selectedProject._id}/documents`, {
        name,
        type: form.type.value,
        url: form.url.value,
        size: Number(form.size.value) || 1024,
      });
      setDocModal({ open: false });
      loadProjectWorkspace(selectedProject._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Error attaching document');
    }
  };

  const handleDeleteDocument = async (docId) => {
    if (!window.confirm('Delete this document?')) return;
    try {
      await apiClient.delete(`/projects/${selectedProject._id}/documents/${docId}`);
      loadProjectWorkspace(selectedProject._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Error deleting document');
    }
  };

  const handleAddChangeRequest = async (e) => {
    e.preventDefault();
    const form = e.target;
    const title = form.title.value.trim();
    if (!title) return;
    try {
      await apiClient.post(`/projects/${selectedProject._id}/change-requests`, {
        title,
        type: form.type.value,
        description: form.description.value,
        impact: form.impact.value,
        proposedBudget: Number(form.proposedBudget.value) || 0,
        proposedDeadline: form.proposedDeadline.value || null,
      });
      setChangeReqModal({ open: false });
      loadProjectWorkspace(selectedProject._id);
      setSuccess('Change request submitted for review');
    } catch (err) {
      setError(err.response?.data?.message || 'Error submitting change request');
    }
  };

  const handleReviewChangeRequest = async (requestId, status) => {
    const notes = window.prompt(`Enter review notes for ${status}:`);
    if (notes === null) return;
    try {
      await apiClient.patch(`/projects/${selectedProject._id}/change-requests/${requestId}/review`, {
        status,
        decisionNotes: notes,
      });
      loadProjectWorkspace(selectedProject._id);
      fetchProjects();
      setSuccess(`Change request marked as ${status}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Error reviewing change request');
    }
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = () => setActiveDropdownId(null);
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, []);

  // ── RENDER COMPONENT ────────────────────────────────────────────────────
  const content = (
    <div className="prj-container">
      {/* ── NOTIFICATIONS BANNER ── */}
      {error && (
        <div className="prj-alert prj-alert-error">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Icons.AlertTriangle />
            <span>{error}</span>
          </div>
          <button className="prj-btn prj-btn-icon" onClick={() => setError('')} style={{ background: 'transparent', border: 'none', color: 'inherit' }}>
            <Icons.Close />
          </button>
        </div>
      )}
      {success && (
        <div className="prj-alert prj-alert-success">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Icons.CheckCircle />
            <span>{success}</span>
          </div>
          <button className="prj-btn prj-btn-icon" onClick={() => setSuccess('')} style={{ background: 'transparent', border: 'none', color: 'inherit' }}>
            <Icons.Close />
          </button>
        </div>
      )}

      {/* ── TOP HEADER ── */}
      <div className="prj-header">
        <div className="prj-header-info">
          <h1>{pageTitle}</h1>
          <p>Enterprise project management control center, tracking planning, execution, deliverables, and team allocations.</p>
        </div>

        <div className="prj-header-actions">
          {/* View Switcher */}
          <div className="prj-view-switch">
            <button className={`prj-view-tab ${activeView === 'table' ? 'active' : ''}`} onClick={() => setActiveView('table')}>
              <Icons.Table /> Table
            </button>
            <button className={`prj-view-tab ${activeView === 'board' ? 'active' : ''}`} onClick={() => setActiveView('board')}>
              <Icons.Board /> Board
            </button>
            <button className={`prj-view-tab ${activeView === 'timeline' ? 'active' : ''}`} onClick={() => setActiveView('timeline')}>
              <Icons.Timeline /> Timeline
            </button>
            <button className={`prj-view-tab ${activeView === 'analytics' ? 'active' : ''}`} onClick={() => { setActiveView('analytics'); fetchAnalytics(); }}>
              <Icons.BarChart /> Analytics
            </button>
          </div>

          <button className="prj-btn prj-btn-secondary" onClick={() => { fetchProjects(); fetchMetrics(); fetchAnalytics(); }} title="Refresh Projects">
            <Icons.Refresh /> Refresh
          </button>

          <button className="prj-btn prj-btn-secondary" onClick={handleExportCSV}>
            <Icons.Download /> Export CSV
          </button>

          <button className="prj-btn prj-btn-primary" onClick={() => setShowCreateModal(true)}>
            <Icons.Plus /> Create Project
          </button>
        </div>
      </div>

      {/* ── 8 DYNAMIC KPI DASHBOARD ── */}
      <div className="prj-kpi-grid">
        <div className="prj-kpi-card prj-kpi-total">
          <div className="prj-kpi-top">
            <span className="prj-kpi-label">Total Projects</span>
            <div className="prj-kpi-icon-wrap"><Icons.Folder /></div>
          </div>
          <div className="prj-kpi-value">{metrics.totalProjects || totalCount}</div>
        </div>

        <div className="prj-kpi-card prj-kpi-planning">
          <div className="prj-kpi-top">
            <span className="prj-kpi-label">Planning</span>
            <div className="prj-kpi-icon-wrap"><Icons.Clipboard /></div>
          </div>
          <div className="prj-kpi-value">{metrics.planningProjects || 0}</div>
        </div>

        <div className="prj-kpi-card prj-kpi-active">
          <div className="prj-kpi-top">
            <span className="prj-kpi-label">Active</span>
            <div className="prj-kpi-icon-wrap"><Icons.Zap /></div>
          </div>
          <div className="prj-kpi-value">{metrics.activeProjects || 0}</div>
        </div>

        <div className="prj-kpi-card prj-kpi-onhold">
          <div className="prj-kpi-top">
            <span className="prj-kpi-label">On Hold</span>
            <div className="prj-kpi-icon-wrap"><Icons.Pause /></div>
          </div>
          <div className="prj-kpi-value">{metrics.onHoldProjects || 0}</div>
        </div>

        <div className="prj-kpi-card prj-kpi-completed">
          <div className="prj-kpi-top">
            <span className="prj-kpi-label">Completed</span>
            <div className="prj-kpi-icon-wrap"><Icons.CheckCircle /></div>
          </div>
          <div className="prj-kpi-value">{metrics.completedProjects || 0}</div>
        </div>

        <div className="prj-kpi-card prj-kpi-overdue">
          <div className="prj-kpi-top">
            <span className="prj-kpi-label">Overdue</span>
            <div className="prj-kpi-icon-wrap"><Icons.Clock /></div>
          </div>
          <div className="prj-kpi-value">{metrics.overdueProjects || 0}</div>
        </div>

        <div className="prj-kpi-card prj-kpi-atrisk">
          <div className="prj-kpi-top">
            <span className="prj-kpi-label">At Risk</span>
            <div className="prj-kpi-icon-wrap"><Icons.AlertTriangle /></div>
          </div>
          <div className="prj-kpi-value">{metrics.projectsAtRisk || 0}</div>
        </div>

        <div className="prj-kpi-card prj-kpi-deadlines">
          <div className="prj-kpi-top">
            <span className="prj-kpi-label">Upcoming Due</span>
            <div className="prj-kpi-icon-wrap"><Icons.Calendar /></div>
          </div>
          <div className="prj-kpi-value">{metrics.upcomingDeadlines || 0}</div>
        </div>
      </div>

      {/* ── TOOLBAR: SEARCH & FILTERS ── */}
      <div className="prj-toolbar">
        <div className="prj-toolbar-row">
          <div className="prj-search-box">
            <Icons.Search />
            <input
              type="text"
              className="prj-search-input"
              placeholder="Search by project name, ID, or client..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="prj-filters-group">
            <select className="prj-select" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
              <option value="All">All Statuses</option>
              <option value="Planning">Planning</option>
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Archived">Archived</option>
            </select>

            <select className="prj-select" value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}>
              <option value="All">All Priorities</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>

            <select className="prj-select" value={healthFilter} onChange={(e) => { setHealthFilter(e.target.value); setPage(1); }}>
              <option value="All">All Health</option>
              <option value="On Track">On Track</option>
              <option value="At Risk">At Risk</option>
              <option value="Delayed">Delayed</option>
            </select>

            <select className="prj-select" value={clientFilter} onChange={(e) => { setClientFilter(e.target.value); setPage(1); }}>
              <option value="All">All Clients</option>
              {clients.map((c) => (
                <option key={c._id} value={c._id}>{c.company || c.name}</option>
              ))}
            </select>

            <select className="prj-select" value={ownerFilter} onChange={(e) => { setOwnerFilter(e.target.value); setPage(1); }}>
              <option value="All">All Project Managers</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>{u.firstName} {u.lastName}</option>
              ))}
            </select>

            <select className="prj-select" value={sortField} onChange={(e) => setSortField(e.target.value)}>
              <option value="-updatedAt">Recently Updated</option>
              <option value="name">Project Name (A-Z)</option>
              <option value="dueDate">Nearest Deadline</option>
              <option value="-progress">Highest Progress</option>
            </select>

            {(search || statusFilter !== 'All' || priorityFilter !== 'All' || healthFilter !== 'All' || clientFilter !== 'All' || ownerFilter !== 'All') && (
              <button
                className="prj-btn prj-btn-secondary prj-btn-sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('All');
                  setPriorityFilter('All');
                  setHealthFilter('All');
                  setClientFilter('All');
                  setOwnerFilter('All');
                  setPage(1);
                }}
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Bulk Action Bar (when rows selected) */}
        {selectedIds.length > 0 && (
          <div className="prj-bulk-bar">
            <div className="prj-bulk-left">
              <span className="prj-bulk-count">{selectedIds.length} Selected</span>
              <span>Bulk operations:</span>
            </div>
            <div className="prj-bulk-actions">
              <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setBulkStatusModal({ open: true, status: 'Active' })}>
                Change Status
              </button>
              <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setBulkOwnerModal({ open: true, ownerId: users[0]?._id || '' })}>
                Reassign Manager
              </button>
              <button className="prj-btn prj-btn-danger prj-btn-sm" onClick={handleBulkArchive}>
                Archive Selected
              </button>
              <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setSelectedIds([])}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── VIEWS ──────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="prj-empty-state">
          <div className="prj-spinner"></div>
          <p>Loading projects from MongoDB Atlas...</p>
        </div>
      ) : projects.length === 0 ? (
        <div className="prj-empty-state">
          <Icons.Folder />
          <h3 style={{ margin: 0, color: 'var(--prj-slate-800)' }}>No projects found</h3>
          <p style={{ margin: 0 }}>Create a new project or adjust your active filters to view records.</p>
          <button className="prj-btn prj-btn-primary" onClick={() => setShowCreateModal(true)} style={{ marginTop: '0.5rem' }}>
            <Icons.Plus /> Create First Project
          </button>
        </div>
      ) : activeView === 'table' ? (
        /* ── TABLE VIEW ── */
        <div className="prj-table-wrap">
          <table className="prj-table">
            <thead>
              <tr>
                <th style={{ width: '38px', textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.length > 0 && selectedIds.length === projects.length}
                    onChange={handleSelectAll}
                  />
                </th>
                <th>Project ID</th>
                <th>Project Name</th>
                <th>Client</th>
                <th>Project Manager</th>
                <th>Team</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Health</th>
                <th>Progress</th>
                <th>Start Date</th>
                <th>Deadline</th>
                <th>Last Updated</th>
                <th style={{ whiteSpace: 'nowrap' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((prj) => {
                const isSelected = selectedIds.includes(prj._id);
                const isOverdue = prj.dueDate && new Date(prj.dueDate) < new Date() && prj.status !== 'Completed' && prj.status !== 'Cancelled';
                const clientName = prj.clientId?.company || prj.clientId?.name || 'Internal';
                const ownerName = prj.ownerName || (prj.owner ? `${prj.owner.firstName || ''} ${prj.owner.lastName || ''}`.trim() : 'Unassigned');
                const healthClass = (prj.health || 'On Track').toLowerCase().replace(/\s+/g, '');
                const statusClass = (prj.status || 'Planning').toLowerCase().replace(/\s+/g, '');
                const prioClass = (prj.priority || 'Medium').toLowerCase();

                return (
                  <tr key={prj._id} className={isSelected ? 'selected' : ''}>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelect(prj._id)}
                      />
                    </td>
                    <td>
                      <span className="prj-id-badge" onClick={() => loadProjectWorkspace(prj._id)}>
                        {prj.projectId || 'PRJ'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                        <span
                          style={{ fontWeight: 600, color: 'var(--prj-slate-900)', cursor: 'pointer' }}
                          onClick={() => loadProjectWorkspace(prj._id)}
                        >
                          {prj.name}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--prj-slate-500)' }}>
                          {prj.category || 'Tech'} • {prj.department || 'Tech'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 500 }}>{clientName}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <div className="prj-avatar" title={ownerName}>
                          {getInitials(ownerName, prj.owner?.email)}
                        </div>
                        <span style={{ fontSize: '0.78rem' }}>{ownerName}</span>
                      </div>
                    </td>
                    <td>
                      <div className="prj-avatar-stack">
                        {(prj.team || []).slice(0, 3).map((m, idx) => (
                          <div key={idx} className="prj-avatar" title={`${m.name} (${m.role})`}>
                            {getInitials(m.name, m.email)}
                          </div>
                        ))}
                        {(prj.team?.length || 0) > 3 && (
                          <div className="prj-avatar prj-avatar-more">+{prj.team.length - 3}</div>
                        )}
                        {(!prj.team || prj.team.length === 0) && <span style={{ color: 'var(--prj-slate-400)', fontSize: '0.75rem' }}>—</span>}
                      </div>
                    </td>
                    <td>
                      <span className={`prj-badge prj-prio-${prioClass}`}>{prj.priority || 'Medium'}</span>
                    </td>
                    <td>
                      <span className={`prj-badge prj-status-${statusClass}`}>{prj.status || 'Planning'}</span>
                    </td>
                    <td>
                      <span className={`prj-health-pill prj-health-${healthClass}`}>
                        <span className="prj-health-dot"></span>
                        {prj.health || 'On Track'}
                      </span>
                    </td>
                    <td>
                      <div className="prj-progress-cell">
                        <div className="prj-progress-bar-bg">
                          <div className="prj-progress-bar-fill" style={{ width: `${prj.progress || 0}%` }}></div>
                        </div>
                        <span className="prj-progress-label">{prj.progress || 0}%</span>
                      </div>
                    </td>
                    <td>{formatDate(prj.startDate)}</td>
                    <td>
                      <span style={{ color: isOverdue ? 'var(--prj-danger)' : 'inherit', fontWeight: isOverdue ? 700 : 'normal' }}>
                        {formatDate(prj.dueDate)}
                        {isOverdue && ' ⚠️'}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.75rem', color: 'var(--prj-slate-500)' }}>{formatDate(prj.updatedAt)}</td>
                    <td style={{ verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                      <div className="prj-actions-row">
                        <button
                          type="button"
                          className="prj-action-btn"
                          onClick={() => {
                            loadProjectWorkspace(prj._id);
                            setWorkspaceTab('overview');
                          }}
                        >
                          <Icons.Eye /> View
                        </button>
                        <button
                          type="button"
                          className="prj-action-btn"
                          onClick={() => openEditModal(prj)}
                        >
                          <Icons.Edit /> Edit
                        </button>
                        <button
                          type="button"
                          className="prj-action-btn prj-action-btn-primary"
                          onClick={() => {
                            loadProjectWorkspace(prj._id);
                            setWorkspaceTab('overview');
                          }}
                        >
                          <Icons.Settings /> Manage Project
                        </button>
                        <button
                          type="button"
                          className="prj-action-btn"
                          onClick={() => handleDuplicate(prj._id)}
                        >
                          Duplicate
                        </button>
                        <button
                          type="button"
                          className="prj-action-btn"
                          onClick={() => (prj.isArchived ? handleRestore(prj._id) : handleArchive(prj._id))}
                        >
                          {prj.isArchived ? 'Restore' : 'Archive'}
                        </button>
                        <button
                          type="button"
                          className="prj-action-btn prj-action-btn-danger"
                          onClick={() => setDeleteModal({ open: true, project: prj, hard: false })}
                        >
                          <Icons.Trash /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : activeView === 'board' ? (
        /* ── BOARD VIEW (KANBAN) ── */
        <div className="prj-board">
          {['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'].map((colStatus) => {
            const colProjects = projects.filter((p) => p.status === colStatus);
            return (
              <div key={colStatus} className="prj-board-col">
                <div className="prj-board-col-header">
                  <span>{colStatus}</span>
                  <span className="prj-board-badge">{colProjects.length}</span>
                </div>
                <div className="prj-board-cards">
                  {colProjects.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--prj-slate-400)', fontSize: '0.78rem' }}>
                      No {colStatus.toLowerCase()} projects
                    </div>
                  ) : (
                    colProjects.map((p) => {
                      const clientName = p.clientId?.company || p.clientId?.name || 'Internal';
                      const isOverdue = p.dueDate && new Date(p.dueDate) < new Date() && p.status !== 'Completed' && p.status !== 'Cancelled';
                      return (
                        <div key={p._id} className="prj-board-card" onClick={() => loadProjectWorkspace(p._id)}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span className="prj-id-badge">{p.projectId}</span>
                            <span className={`prj-health-pill prj-health-${(p.health || 'On Track').toLowerCase().replace(/\s+/g, '')}`}>
                              <span className="prj-health-dot"></span>
                              {p.health || 'On Track'}
                            </span>
                          </div>

                          <h4 className="prj-board-card-title">{p.name}</h4>
                          <span style={{ fontSize: '0.75rem', color: 'var(--prj-slate-500)' }}>🏢 {clientName}</span>

                          <div className="prj-progress-cell" style={{ width: '100%' }}>
                            <div className="prj-progress-bar-bg">
                              <div className="prj-progress-bar-fill" style={{ width: `${p.progress || 0}%` }}></div>
                            </div>
                            <span className="prj-progress-label">{p.progress || 0}% Progress</span>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.35rem' }}>
                            <span style={{ fontSize: '0.72rem', color: isOverdue ? 'var(--prj-danger)' : 'var(--prj-slate-500)', fontWeight: isOverdue ? 700 : 500 }}>
                              📅 {formatDate(p.dueDate)}
                            </span>
                            <div className="prj-avatar-stack">
                              {(p.team || []).slice(0, 2).map((m, idx) => (
                                <div key={idx} className="prj-avatar" title={m.name}>
                                  {getInitials(m.name, m.email)}
                                </div>
                              ))}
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
      ) : activeView === 'timeline' ? (
        /* ── TIMELINE VIEW (GANTT) ── */
        <div className="prj-timeline-wrap">
          <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Project Schedule & Milestones</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--prj-slate-500)' }}>Showing planned date ranges</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {projects.map((p) => {
              const start = p.startDate ? new Date(p.startDate).getTime() : Date.now();
              const due = p.dueDate ? new Date(p.dueDate).getTime() : start + 30 * 24 * 60 * 60 * 1000;
              const durationDays = Math.max(1, Math.ceil((due - start) / (1000 * 60 * 60 * 24)));
              const healthBg = p.health === 'Delayed' ? 'var(--prj-danger)' : p.health === 'At Risk' ? 'var(--prj-warning)' : 'var(--prj-primary)';

              return (
                <div key={p._id} className="prj-timeline-row">
                  <div>
                    <span
                      style={{ fontWeight: 600, color: 'var(--prj-slate-900)', cursor: 'pointer', fontSize: '0.82rem' }}
                      onClick={() => loadProjectWorkspace(p._id)}
                    >
                      {p.name}
                    </span>
                    <div style={{ fontSize: '0.72rem', color: 'var(--prj-slate-500)' }}>
                      {formatDate(p.startDate)} → {formatDate(p.dueDate)} ({durationDays} days)
                    </div>
                  </div>

                  <div className="prj-timeline-bar-area" onClick={() => loadProjectWorkspace(p._id)} style={{ cursor: 'pointer' }}>
                    <div
                      className="prj-timeline-bar"
                      style={{
                        left: '5%',
                        width: '85%',
                        background: healthBg,
                      }}
                    >
                      <span>{p.progress || 0}% • {p.status}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* ====================================================================
          VIEW 4: PORTFOLIO ANALYTICS & WORKLOAD
          ==================================================================== */}
      {!loading && activeView === 'analytics' && (
        <div className="prj-analytics-wrap">
          <div className="prj-analytics-charts">
            <div className="prj-card-box">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}><Icons.BarChart /> Portfolio Status Distribution</h3>
              {(analyticsData?.statusBreakdown || []).length === 0 ? (
                <p style={{ color: 'var(--prj-slate-400)', fontSize: '0.82rem' }}>No project status analytics recorded yet.</p>
              ) : (
                (analyticsData.statusBreakdown || []).map((row) => {
                  const max = Math.max(...(analyticsData.statusBreakdown || []).map((x) => x.count), 1);
                  return (
                    <div key={row.status || 'Unknown'} className="prj-bar-row">
                      <div className="prj-bar-label">
                        <span>{row.status || 'Unknown'}</span>
                        <span>{row.count} projects</span>
                      </div>
                      <div className="prj-bar-track">
                        <div className="prj-bar-fill" style={{ width: `${Math.round((row.count / max) * 100)}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="prj-card-box">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}><Icons.DollarSign /> Budget vs Actual Cost & Department Load</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <div className="prj-card-box" style={{ background: 'var(--prj-slate-50)' }}>
                  <span className="prj-kpi-label">Total Approved Budget</span>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '0.25rem' }}>
                    {formatCurrency(analyticsData?.summary?.totalApprovedBudget || 0, 'INR')}
                  </div>
                </div>
                <div className="prj-card-box" style={{ background: 'var(--prj-slate-50)' }}>
                  <span className="prj-kpi-label">Total Incurred Cost</span>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '0.25rem' }}>
                    {formatCurrency(analyticsData?.summary?.totalActualCost || 0, 'INR')}
                  </div>
                </div>
              </div>
              {(analyticsData?.departmentWorkload || []).slice(0, 5).map((d) => (
                <div key={d.department || 'General'} className="prj-bar-row">
                  <div className="prj-bar-label">
                    <span>{d.department || 'General'} ({d.active} active / {d.total} total)</span>
                    <span>{d.delayed} delayed</span>
                  </div>
                  <div className="prj-bar-track">
                    <div className="prj-bar-fill" style={{ width: `${Math.min(100, d.total * 20)}%`, background: d.delayed > 0 ? 'var(--prj-warning)' : 'var(--prj-primary)' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="prj-card-box">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}><Icons.Users /> Resource & Allocation Workload</h3>
            {(analyticsData?.employeeUtilization || []).length === 0 ? (
              <p style={{ color: 'var(--prj-slate-400)', fontSize: '0.82rem' }}>No active resource allocations found.</p>
            ) : (
              <div className="prj-table-wrap" style={{ marginTop: '0.5rem' }}>
                <table className="prj-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Active Projects</th>
                      <th>Active Tasks</th>
                      <th>Allocation %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyticsData.employeeUtilization.map((w, idx) => (
                      <tr key={w.userId || idx}>
                        <td><strong>{w.name || 'Team Member'}</strong></td>
                        <td>{w.department || 'General'}</td>
                        <td>{w.projectCount}</td>
                        <td>{w.activeTasks}</td>
                        <td>{w.allocationPercent}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── PAGINATION ── */}
      {totalPages > 1 && (
        <div className="prj-pagination">
          <div>
            Showing {(page - 1) * limit + 1} to {Math.min(page * limit, totalCount)} of {totalCount} projects
          </div>

          <div className="prj-pagination-pages">
            <button className="prj-page-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
              <button
                key={pNum}
                className={`prj-page-btn ${pNum === page ? 'active' : ''}`}
                onClick={() => setPage(pNum)}
              >
                {pNum}
              </button>
            ))}
            <button className="prj-page-btn" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              Next
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODALS & DRAWERS (Portaled to body to prevent topbar/sidebar overlap)
          ==================================================================== */}
      {createPortal(
        <>
          {showCreateModal && (
            <div className="prj-modal-overlay">
              <div className="prj-modal prj-modal-lg">
                <div className="prj-modal-header">
                  <h2><Icons.Plus /> Create New Project</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setShowCreateModal(false)}>
                    <Icons.Close />
                  </button>
                </div>

                <form onSubmit={handleCreateSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                  <div className="prj-modal-body">
                    <div className="prj-form-grid">
                      {/* Basic Information */}
                      <div className="prj-form-section-title">1. Basic Information</div>

                      <div className="prj-form-group col-span-2">
                        <label className="prj-label">Project Name <span className="req">*</span></label>
                        <input
                          type="text"
                          className="prj-input"
                          required
                          placeholder="e.g. Enterprise Cloud ERP Modernization"
                          value={createForm.name}
                          onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                        />
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Category</label>
                        <select
                          className="prj-select"
                          value={createForm.category}
                          onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                        >
                          <option value="Tech">Tech</option>
                          <option value="Non-Tech">Non-Tech</option>
                        </select>
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Priority</label>
                        <select
                          className="prj-select"
                          value={createForm.priority}
                          onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Urgent">Urgent</option>
                        </select>
                      </div>

                      <div className="prj-form-group col-span-2">
                        <label className="prj-label">Project Description</label>
                        <textarea
                          rows={2}
                          className="prj-textarea"
                          placeholder="Overview of project objectives, scope, and deliverables..."
                          value={createForm.description}
                          onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                        />
                      </div>

                      {/* Commercial & Client Linkage */}
                      <div className="prj-form-section-title">2. Client & Commercial Records</div>

                      <div className="prj-form-group">
                        <label className="prj-label">Client</label>
                        <select
                          className="prj-select"
                          value={createForm.clientId}
                          onChange={(e) => setCreateForm({ ...createForm, clientId: e.target.value })}
                        >
                          <option value="">Select an existing Client</option>
                          {clients.map((c) => (
                            <option key={c._id} value={c._id}>{c.company || c.name} ({c.email || 'No email'})</option>
                          ))}
                        </select>
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Link Eligible Won Deal (Optional)</label>
                        <select
                          className="prj-select"
                          value={createForm.deal}
                          onChange={(e) => setCreateForm({ ...createForm, deal: e.target.value })}
                        >
                          <option value="">None / Standalone Project</option>
                          {deals.map((d) => (
                            <option key={d._id} value={d._id}>{d.title} ({formatCurrency(d.finalValue)})</option>
                          ))}
                        </select>
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Link Commercial Handover (Optional)</label>
                        <select
                          className="prj-select"
                          value={createForm.handover}
                          onChange={(e) => setCreateForm({ ...createForm, handover: e.target.value })}
                        >
                          <option value="">None</option>
                          {handovers.map((h) => (
                            <option key={h._id} value={h._id}>{h.projectName || h.handoverId} ({h.status})</option>
                          ))}
                        </select>
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Project Manager</label>
                        <select
                          className="prj-select"
                          value={createForm.owner}
                          onChange={(e) => setCreateForm({ ...createForm, owner: e.target.value })}
                        >
                          <option value="">Assign Project Manager</option>
                          {users.map((u) => (
                            <option key={u._id} value={u._id}>{u.firstName} {u.lastName} ({u.designation || 'Staff'})</option>
                          ))}
                        </select>
                      </div>

                      {/* Timeline & Budget */}
                      <div className="prj-form-section-title">3. Timeline & Financial Budget</div>

                      <div className="prj-form-group">
                        <label className="prj-label">Planned Start Date</label>
                        <input
                          type="date"
                          className="prj-input"
                          value={createForm.startDate}
                          onChange={(e) => setCreateForm({ ...createForm, startDate: e.target.value })}
                        />
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Planned Due Date / Deadline</label>
                        <input
                          type="date"
                          className="prj-input"
                          value={createForm.dueDate}
                          onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
                        />
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Approved Budget Amount</label>
                        <input
                          type="number"
                          className="prj-input"
                          placeholder="e.g. 500000"
                          value={createForm.budget}
                          onChange={(e) => setCreateForm({ ...createForm, budget: e.target.value })}
                        />
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Currency</label>
                        <select
                          className="prj-select"
                          value={createForm.currency}
                          onChange={(e) => setCreateForm({ ...createForm, currency: e.target.value })}
                        >
                          <option value="INR">INR (₹)</option>
                          <option value="USD">USD ($)</option>
                          <option value="EUR">EUR (€)</option>
                          <option value="GBP">GBP (£)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="prj-modal-footer">
                    <button type="button" className="prj-btn prj-btn-secondary" onClick={() => setShowCreateModal(false)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="prj-btn prj-btn-secondary"
                      onClick={(e) => {
                        setCreateForm({ ...createForm, status: 'Planning' });
                        handleCreateSubmit(e);
                      }}
                      disabled={submitting}
                    >
                      Save as Draft
                    </button>
                    <button type="submit" className="prj-btn prj-btn-primary" disabled={submitting}>
                      {submitting ? 'Creating...' : 'Create Project'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ====================================================================
          EDIT PROJECT MODAL
          ==================================================================== */}
          {showEditModal && editFormData && (
            <div className="prj-modal-overlay">
              <div className="prj-modal">
                <div className="prj-modal-header">
                  <h2>Edit Project Details</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setShowEditModal(false)}>
                    <Icons.Close />
                  </button>
                </div>

                <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                  <div className="prj-modal-body">
                    <div className="prj-form-grid">
                      <div className="prj-form-group col-span-2">
                        <label className="prj-label">Project Name <span className="req">*</span></label>
                        <input
                          type="text"
                          className="prj-input"
                          required
                          value={editFormData.name}
                          onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                        />
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Category</label>
                        <select
                          className="prj-select"
                          value={editFormData.category}
                          onChange={(e) => setEditFormData({ ...editFormData, category: e.target.value })}
                        >
                          <option value="Tech">Tech</option>
                          <option value="Non-Tech">Non-Tech</option>
                        </select>
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Priority</label>
                        <select
                          className="prj-select"
                          value={editFormData.priority}
                          onChange={(e) => setEditFormData({ ...editFormData, priority: e.target.value })}
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Urgent">Urgent</option>
                        </select>
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Start Date</label>
                        <input
                          type="date"
                          className="prj-input"
                          value={editFormData.startDate}
                          onChange={(e) => setEditFormData({ ...editFormData, startDate: e.target.value })}
                        />
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Due Date</label>
                        <input
                          type="date"
                          className="prj-input"
                          value={editFormData.dueDate}
                          onChange={(e) => setEditFormData({ ...editFormData, dueDate: e.target.value })}
                        />
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Approved Budget</label>
                        <input
                          type="number"
                          className="prj-input"
                          value={editFormData.budget}
                          onChange={(e) => setEditFormData({ ...editFormData, budget: e.target.value })}
                        />
                      </div>

                      <div className="prj-form-group">
                        <label className="prj-label">Project Manager</label>
                        <select
                          className="prj-select"
                          value={editFormData.owner}
                          onChange={(e) => setEditFormData({ ...editFormData, owner: e.target.value })}
                        >
                          <option value="">Select Manager</option>
                          {users.map((u) => (
                            <option key={u._id} value={u._id}>{u.firstName} {u.lastName}</option>
                          ))}
                        </select>
                      </div>

                      <div className="prj-form-group col-span-2">
                        <label className="prj-label">Description</label>
                        <textarea
                          rows={3}
                          className="prj-textarea"
                          value={editFormData.description}
                          onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="prj-modal-footer">
                    <button type="button" className="prj-btn prj-btn-secondary" onClick={() => setShowEditModal(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="prj-btn prj-btn-primary" disabled={submitting}>
                      {submitting ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ====================================================================
          STATUS TRANSITION MODAL (With Closure Checks)
          ==================================================================== */}
          {statusModal.open && statusModal.project && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '500px' }}>
                <div className="prj-modal-header">
                  <h2>Change Project Status</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setStatusModal({ open: false, project: null, targetStatus: '', note: '', closureNotes: '' })}>
                    <Icons.Close />
                  </button>
                </div>

                <div className="prj-modal-body">
                  <p style={{ margin: '0 0 1rem', fontSize: '0.85rem' }}>
                    Current Status: <strong>{statusModal.project.status}</strong> for <em>{statusModal.project.name}</em>
                  </p>

                  <div className="prj-form-group" style={{ marginBottom: '1rem' }}>
                    <label className="prj-label">Target Lifecycle Status</label>
                    <select
                      className="prj-select"
                      value={statusModal.targetStatus}
                      onChange={(e) => setStatusModal({ ...statusModal, targetStatus: e.target.value })}
                    >
                      <option value="Planning">Planning</option>
                      <option value="Active">Active</option>
                      <option value="On Hold">On Hold</option>
                      <option value="Completed">Completed</option>
                      <option value="Cancelled">Cancelled</option>
                      <option value="Archived">Archived</option>
                    </select>
                  </div>

                  {statusModal.targetStatus === 'Completed' && (
                    <div className="prj-alert prj-alert-warning" style={{ marginBottom: '1rem' }}>
                      <span>⚠️ Completion Check: All milestones should be finished and critical risks mitigated before closing this project.</span>
                    </div>
                  )}

                  {statusModal.targetStatus === 'Completed' ? (
                    <div className="prj-form-group">
                      <label className="prj-label">Project Closure & Post-Mortem Notes</label>
                      <textarea
                        rows={2}
                        className="prj-textarea"
                        placeholder="Enter project closure summary, acceptance sign-off, or lessons learned..."
                        value={statusModal.closureNotes}
                        onChange={(e) => setStatusModal({ ...statusModal, closureNotes: e.target.value })}
                      />
                    </div>
                  ) : (
                    <div className="prj-form-group">
                      <label className="prj-label">Reason / Transition Note</label>
                      <input
                        type="text"
                        className="prj-input"
                        placeholder="Reason for status change..."
                        value={statusModal.note}
                        onChange={(e) => setStatusModal({ ...statusModal, note: e.target.value })}
                      />
                    </div>
                  )}
                </div>

                <div className="prj-modal-footer">
                  <button className="prj-btn prj-btn-secondary" onClick={() => setStatusModal({ open: false, project: null, targetStatus: '', note: '', closureNotes: '' })}>
                    Cancel
                  </button>
                  <button className="prj-btn prj-btn-primary" onClick={handleStatusSubmit} disabled={submitting}>
                    {submitting ? 'Applying...' : 'Confirm Status Change'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ====================================================================
          DELETE / ARCHIVE CONFIRMATION MODAL
          ==================================================================== */}
          {deleteModal.open && deleteModal.project && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '480px' }}>
                <div className="prj-modal-header">
                  <h2>Confirm Project Action</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setDeleteModal({ open: false, project: null, hard: false })}>
                    <Icons.Close />
                  </button>
                </div>

                <div className="prj-modal-body">
                  <p style={{ margin: 0, fontSize: '0.85rem' }}>
                    Are you sure you want to remove <strong>{deleteModal.project.name}</strong> ({deleteModal.project.projectId})?
                  </p>

                  <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="deleteAction"
                        checked={!deleteModal.hard}
                        onChange={() => setDeleteModal({ ...deleteModal, hard: false })}
                      />
                      <span><strong>Archive Project</strong> (Recommended: Preserves history, milestones & documents)</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="deleteAction"
                        checked={deleteModal.hard}
                        onChange={() => setDeleteModal({ ...deleteModal, hard: true })}
                      />
                      <span style={{ color: 'var(--prj-danger)' }}><strong>Permanent Delete</strong> (Deletes project and tasks permanently from Atlas)</span>
                    </label>
                  </div>
                </div>

                <div className="prj-modal-footer">
                  <button className="prj-btn prj-btn-secondary" onClick={() => setDeleteModal({ open: false, project: null, hard: false })}>
                    Cancel
                  </button>
                  <button className="prj-btn prj-btn-danger" onClick={handleDelete}>
                    {deleteModal.hard ? 'Delete Permanently' : 'Archive Project'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ====================================================================
          PROJECT DETAILS WORKSPACE (FULL DRAWER / WORKSPACE MODAL)
          ==================================================================== */}
          {selectedProject && (
            <div className="prj-modal-overlay">
              <div className="prj-modal prj-modal-lg" style={{ height: '92vh', maxHeight: '92vh' }}>
                {/* Workspace Header */}
                <div className="prj-modal-header" style={{ background: '#ffffff', padding: '1rem 1.4rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <span className="prj-id-badge">{selectedProject.projectId}</span>
                    <h2 style={{ fontSize: '1.2rem', margin: 0 }}>{selectedProject.name}</h2>
                    <span className={`prj-badge prj-status-${(selectedProject.status || 'Planning').toLowerCase().replace(/\s+/g, '')}`}>
                      {selectedProject.status}
                    </span>
                    <span className={`prj-health-pill prj-health-${(selectedProject.health || 'On Track').toLowerCase().replace(/\s+/g, '')}`}>
                      <span className="prj-health-dot"></span>
                      {selectedProject.health}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      className="prj-btn prj-btn-secondary prj-btn-sm"
                      onClick={() => openEditModal(selectedProject)}
                    >
                      Edit Project
                    </button>
                    <button
                      className="prj-btn prj-btn-secondary prj-btn-sm"
                      onClick={() => setStatusModal({ open: true, project: selectedProject, targetStatus: selectedProject.status, note: '', closureNotes: '' })}
                    >
                      Change Status
                    </button>
                    <button className="prj-btn prj-btn-icon" onClick={() => setSelectedProject(null)}>
                      <Icons.Close />
                    </button>
                  </div>
                </div>

                {/* Workspace Navigation Tabs (10 Sections) */}
                <div className="prj-workspace-tabs">
                  <button className={`prj-tab-btn ${workspaceTab === 'overview' ? 'active' : ''}`} onClick={() => setWorkspaceTab('overview')}>
                    <Icons.BarChart /> Overview
                  </button>
                  <button className={`prj-tab-btn ${workspaceTab === 'milestones' ? 'active' : ''}`} onClick={() => setWorkspaceTab('milestones')}>
                    <Icons.Flag /> Milestones & Dependencies ({selectedProject.milestones?.length || 0})
                  </button>
                  <button className={`prj-tab-btn ${workspaceTab === 'tasks' ? 'active' : ''}`} onClick={() => setWorkspaceTab('tasks')}>
                    <Icons.CheckSquare /> Project Tasks ({selectedProject.tasks?.length || 0})
                  </button>
                  <button className={`prj-tab-btn ${workspaceTab === 'team' ? 'active' : ''}`} onClick={() => setWorkspaceTab('team')}>
                    <Icons.Users /> Team Allocation ({selectedProject.team?.length || 0})
                  </button>
                  <button className={`prj-tab-btn ${workspaceTab === 'documents' ? 'active' : ''}`} onClick={() => setWorkspaceTab('documents')}>
                    <Icons.FileText /> Documents ({selectedProject.documents?.length || 0})
                  </button>
                  <button className={`prj-tab-btn ${workspaceTab === 'budget' ? 'active' : ''}`} onClick={() => setWorkspaceTab('budget')}>
                    <Icons.DollarSign /> Budget & Expenses
                  </button>
                  <button className={`prj-tab-btn ${workspaceTab === 'risks' ? 'active' : ''}`} onClick={() => setWorkspaceTab('risks')}>
                    <Icons.AlertTriangle /> Risks & Issues ({(selectedProject.risks?.length || 0) + (selectedProject.issues?.length || 0)})
                  </button>
                  <button className={`prj-tab-btn ${workspaceTab === 'changes' ? 'active' : ''}`} onClick={() => setWorkspaceTab('changes')}>
                    <Icons.GitBranch /> Change Requests ({selectedProject.changeRequests?.length || 0})
                  </button>
                  <button className={`prj-tab-btn ${workspaceTab === 'activity' ? 'active' : ''}`} onClick={() => setWorkspaceTab('activity')}>
                    <Icons.MessageSquare /> Comments & History
                  </button>
                  <button className={`prj-tab-btn ${workspaceTab === 'reports' ? 'active' : ''}`} onClick={() => setWorkspaceTab('reports')}>
                    <Icons.Clipboard /> Approvals & Reports
                  </button>
                </div>

                {/* Workspace Body */}
                <div className="prj-modal-body" style={{ background: 'var(--prj-slate-50)' }}>
                  {/* TAB 1: OVERVIEW */}
                  {workspaceTab === 'overview' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {/* Quick stats banner */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.75rem' }}>
                        <div className="prj-card-box">
                          <span className="prj-kpi-label">Progress Rate</span>
                          <div className="prj-progress-cell" style={{ width: '100%', marginTop: '0.35rem' }}>
                            <div className="prj-progress-bar-bg">
                              <div className="prj-progress-bar-fill" style={{ width: `${selectedProject.progress || 0}%` }}></div>
                            </div>
                            <span className="prj-progress-label">{selectedProject.progress || 0}% Completed</span>
                          </div>
                        </div>

                        <div className="prj-card-box">
                          <span className="prj-kpi-label">Approved Budget</span>
                          <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.35rem', color: 'var(--prj-slate-900)' }}>
                            {formatCurrency(selectedProject.approvedBudget || selectedProject.budget, selectedProject.currency)}
                          </div>
                        </div>

                        <div className="prj-card-box">
                          <span className="prj-kpi-label">Milestones</span>
                          <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.35rem', color: 'var(--prj-slate-900)' }}>
                            {(selectedProject.milestones || []).filter((m) => m.status === 'Completed').length} / {selectedProject.milestones?.length || 0}
                          </div>
                        </div>

                        <div className="prj-card-box">
                          <span className="prj-kpi-label">Outstanding Tasks</span>
                          <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.35rem', color: 'var(--prj-slate-900)' }}>
                            {(selectedProject.tasks || []).filter((t) => t.status !== 'Completed').length} Pending
                          </div>
                        </div>
                      </div>

                      {/* 3 Overview Columns */}
                      <div className="prj-overview-grid">
                        {/* Column 1: Info & Dates */}
                        <div className="prj-card-box">
                          <h3>Project Schedule & Scope</h3>
                          <div className="prj-meta-list">
                            <div className="prj-meta-item">
                              <span className="lbl">Planned Start</span>
                              <strong className="val">{formatDate(selectedProject.startDate)}</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Planned Deadline</span>
                              <strong className="val" style={{ color: selectedProject.dueDate && new Date(selectedProject.dueDate) < new Date() ? 'var(--prj-danger)' : 'inherit' }}>
                                {formatDate(selectedProject.dueDate)}
                              </strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Actual Start</span>
                              <strong className="val">{formatDate(selectedProject.actualStartDate)}</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Category</span>
                              <strong className="val">{selectedProject.category}</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Department</span>
                              <strong className="val">{selectedProject.department}</strong>
                            </div>
                          </div>

                          <div style={{ marginTop: '0.85rem' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--prj-slate-500)', textTransform: 'uppercase' }}>Scope & Description</span>
                            <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: 'var(--prj-slate-700)', lineHeight: 1.5 }}>
                              {selectedProject.description || selectedProject.scope || 'No description provided.'}
                            </p>
                          </div>
                        </div>

                        {/* Column 2: Client & Commercial */}
                        <div className="prj-card-box">
                          <h3>Client & Commercial Record</h3>
                          <div className="prj-meta-list">
                            <div className="prj-meta-item">
                              <span className="lbl">Client Organization</span>
                              <strong className="val">{selectedProject.clientId?.company || selectedProject.clientId?.name || 'Internal'}</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Client Email</span>
                              <strong className="val">{selectedProject.clientId?.email || '—'}</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Client Phone</span>
                              <strong className="val">{selectedProject.clientId?.phone || '—'}</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Linked Deal</span>
                              <strong className="val">{selectedProject.deal?.title || (selectedProject.deal ? 'Linked Deal' : 'None')}</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Handover Status</span>
                              <strong className="val">{selectedProject.handover?.status || 'None'}</strong>
                            </div>
                          </div>

                          <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem' }}>
                            <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setWorkspaceTab('tasks')}>
                              + Add Linked Task
                            </button>
                            <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setWorkspaceTab('milestones')}>
                              + Add Milestone
                            </button>
                          </div>
                        </div>

                        {/* Column 3: Ownership & Governance */}
                        <div className="prj-card-box">
                          <h3>Ownership & Governance</h3>
                          <div className="prj-meta-list">
                            <div className="prj-meta-item">
                              <span className="lbl">Project Manager</span>
                              <strong className="val">{selectedProject.ownerName || 'Unassigned'}</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Manager Email</span>
                              <strong className="val">{selectedProject.owner?.email || '—'}</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Assigned Team Members</span>
                              <strong className="val">{selectedProject.team?.length || 0} Members</strong>
                            </div>
                            <div className="prj-meta-item">
                              <span className="lbl">Open Risks</span>
                              <strong className="val" style={{ color: (selectedProject.risks || []).some((r) => r.status === 'Open') ? 'var(--prj-danger)' : 'inherit' }}>
                                {(selectedProject.risks || []).filter((r) => r.status === 'Open').length} Open
                              </strong>
                            </div>
                          </div>

                          <div style={{ marginTop: '1rem' }}>
                            <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setWorkspaceTab('team')}>
                              Manage Team Members
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: MILESTONES & DELIVERABLES */}
                  {workspaceTab === 'milestones' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Project Milestones & Deliverables</h3>
                          <span style={{ fontSize: '0.78rem', color: 'var(--prj-slate-500)' }}>
                            Manage phase checkpoints, weights, status, and deliverables checklist.
                          </span>
                        </div>
                        <button className="prj-btn prj-btn-primary prj-btn-sm" onClick={() => setMilestoneModal({ open: true, milestone: null })}>
                          <Icons.Plus /> Add Milestone
                        </button>
                      </div>

                      {(!selectedProject.milestones || selectedProject.milestones.length === 0) ? (
                        <div className="prj-card-box" style={{ textAlign: 'center', padding: '2rem' }}>
                          <p style={{ margin: 0, color: 'var(--prj-slate-500)' }}>No milestones defined for this project yet.</p>
                          <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setMilestoneModal({ open: true, milestone: null })} style={{ marginTop: '0.5rem' }}>
                            Create First Milestone
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                          {selectedProject.milestones.map((m) => (
                            <div key={m.milestoneId} className="prj-card-box">
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <span className={`prj-badge prj-status-${m.status.toLowerCase().replace(/\s+/g, '')}`}>{m.status}</span>
                                    <strong style={{ fontSize: '0.92rem', color: 'var(--prj-slate-900)' }}>{m.title}</strong>
                                    <span style={{ fontSize: '0.72rem', color: 'var(--prj-slate-500)' }}>(Weight: {m.weight || 1})</span>
                                  </div>
                                  {m.description && <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--prj-slate-600)' }}>{m.description}</p>}
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                  <span style={{ fontSize: '0.78rem', color: 'var(--prj-slate-600)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <Icons.Calendar /> {formatDate(m.startDate)} → {formatDate(m.dueDate)}
                                  </span>
                                  <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setMilestoneModal({ open: true, milestone: m })}>
                                    Edit
                                  </button>
                                  <button className="prj-btn prj-btn-icon prj-btn-sm" onClick={() => handleDeleteMilestone(m.milestoneId)} title="Delete Milestone">
                                    <Icons.Trash />
                                  </button>
                                </div>
                              </div>

                              {/* Deliverables Checklist */}
                              <div style={{ marginTop: '0.75rem', borderTop: '1px solid var(--prj-slate-100)', paddingTop: '0.5rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--prj-slate-500)' }}>DELIVERABLES CHECKLIST</span>
                                  <button
                                    className="prj-btn prj-btn-secondary prj-btn-sm"
                                    style={{ padding: '0.15rem 0.45rem', fontSize: '0.7rem' }}
                                    onClick={() => {
                                      const title = window.prompt('Enter deliverable title:');
                                      if (title) {
                                        apiClient.post(`/projects/${selectedProject._id}/milestones/${m.milestoneId}/deliverables`, { title }).then(() => loadProjectWorkspace(selectedProject._id));
                                      }
                                    }}
                                  >
                                    + Add Deliverable
                                  </button>
                                </div>

                                {(!m.deliverables || m.deliverables.length === 0) ? (
                                  <span style={{ fontSize: '0.75rem', color: 'var(--prj-slate-400)' }}>No deliverables attached yet.</span>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    {m.deliverables.map((d) => (
                                      <div key={d.deliverableId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', background: 'var(--prj-slate-50)', padding: '0.3rem 0.6rem', borderRadius: '4px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                          <span style={{ color: d.status === 'Approved' ? 'var(--prj-success)' : 'var(--prj-warning)', display: 'inline-flex' }}>
                                            {d.status === 'Approved' ? <Icons.CheckCircle /> : <Icons.Clock />}
                                          </span>
                                          <span style={{ textDecoration: d.status === 'Approved' ? 'line-through' : 'none' }}>{d.title}</span>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                          <span className={`prj-badge prj-prio-${d.status === 'Approved' ? 'low' : 'medium'}`}>{d.status}</span>
                                          {d.status !== 'Approved' && (
                                            <button
                                              className="prj-btn prj-btn-secondary prj-btn-sm"
                                              style={{ padding: '0.1rem 0.4rem', fontSize: '0.68rem' }}
                                              onClick={() => {
                                                apiClient.put(`/projects/${selectedProject._id}/milestones/${m.milestoneId}/deliverables/${d.deliverableId}`, { status: 'Approved' }).then(() => loadProjectWorkspace(selectedProject._id));
                                              }}
                                            >
                                              Mark Approved
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: PROJECT TASKS */}
                  {workspaceTab === 'tasks' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Linked Project Tasks</h3>
                          <span style={{ fontSize: '0.78rem', color: 'var(--prj-slate-500)' }}>
                            Directly synchronized with the My Tasks module and MongoDB tasks collection.
                          </span>
                        </div>
                        <button className="prj-btn prj-btn-primary prj-btn-sm" onClick={() => setTaskModal({ open: true, task: null })}>
                          <Icons.Plus /> Create Project Task
                        </button>
                      </div>

                      {(!selectedProject.tasks || selectedProject.tasks.length === 0) ? (
                        <div className="prj-card-box" style={{ textAlign: 'center', padding: '2rem' }}>
                          <p style={{ margin: 0, color: 'var(--prj-slate-500)' }}>No tasks linked to this project yet.</p>
                          <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setTaskModal({ open: true, task: null })} style={{ marginTop: '0.5rem' }}>
                            Create First Task
                          </button>
                        </div>
                      ) : (
                        <div className="prj-table-wrap">
                          <table className="prj-table">
                            <thead>
                              <tr>
                                <th>Task Title</th>
                                <th>Priority</th>
                                <th>Status</th>
                                <th>Due Date</th>
                                <th>Assignees</th>
                                <th>Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedProject.tasks.map((t) => (
                                <tr key={t._id}>
                                  <td>
                                    <strong style={{ color: 'var(--prj-slate-900)' }}>{t.title}</strong>
                                    {t.description && <div style={{ fontSize: '0.72rem', color: 'var(--prj-slate-500)' }}>{t.description}</div>}
                                  </td>
                                  <td><span className={`prj-badge prj-prio-${(t.priority || 'medium').toLowerCase()}`}>{t.priority}</span></td>
                                  <td><span className={`prj-badge prj-status-${(t.status || 'pending').toLowerCase().replace(/\s+/g, '')}`}>{t.status}</span></td>
                                  <td>{formatDate(t.dueDate)}</td>
                                  <td>
                                    <div className="prj-avatar-stack">
                                      {(t.assignedTo || []).map((u, i) => (
                                        <div key={i} className="prj-avatar" title={u.firstName ? `${u.firstName} ${u.lastName}` : 'User'}>
                                          {getInitials(u.firstName ? `${u.firstName} ${u.lastName}` : '', u.email)}
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                  <td>
                                    {t.status !== 'Completed' ? (
                                      <button
                                        className="prj-btn prj-btn-secondary prj-btn-sm"
                                        onClick={() => {
                                          apiClient.patch(`/tasks/${t._id}/status`, { status: 'Completed' }).then(() => loadProjectWorkspace(selectedProject._id));
                                        }}
                                      >
                                        Mark Done
                                      </button>
                                    ) : (
                                      <span style={{ fontSize: '0.75rem', color: 'var(--prj-success)', fontWeight: 600 }}>Completed</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 4: TEAM MANAGEMENT */}
                  {workspaceTab === 'team' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Project Team Allocation</h3>
                          <span style={{ fontSize: '0.78rem', color: 'var(--prj-slate-500)' }}>
                            Manage roles, responsibilities, and access for team members.
                          </span>
                        </div>
                        <button className="prj-btn prj-btn-primary prj-btn-sm" onClick={() => setTeamModal({ open: true })}>
                          <Icons.Plus /> Assign Member
                        </button>
                      </div>

                      <div className="prj-card-box">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '0.75rem', borderBottom: '1px solid var(--prj-slate-100)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <div className="prj-avatar" style={{ width: '32px', height: '32px' }}>
                              {getInitials(selectedProject.ownerName, selectedProject.owner?.email)}
                            </div>
                            <div>
                              <strong>{selectedProject.ownerName || 'Unassigned'}</strong>
                              <div style={{ fontSize: '0.75rem', color: 'var(--prj-slate-500)' }}>Primary Project Manager</div>
                            </div>
                          </div>
                          <span className="prj-badge prj-prio-high">Project Manager</span>
                        </div>

                        <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {(!selectedProject.team || selectedProject.team.length === 0) ? (
                            <p style={{ margin: '0.5rem 0', color: 'var(--prj-slate-400)', fontSize: '0.8rem' }}>No additional team members assigned.</p>
                          ) : (
                            selectedProject.team.map((m, idx) => (
                              <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid var(--prj-slate-50)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                  <div className="prj-avatar">
                                    {getInitials(m.name, m.email)}
                                  </div>
                                  <div>
                                    <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>{m.name}</span>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--prj-slate-500)' }}>{m.email} • {m.responsibilities || 'General duties'}</div>
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <span className="prj-badge prj-prio-medium">{m.role || 'Member'}</span>
                                  <button
                                    className="prj-btn prj-btn-icon prj-btn-sm"
                                    onClick={() => handleRemoveTeamMember(m.user?._id || m.user)}
                                    title="Remove Member"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 5: DOCUMENTS */}
                  {workspaceTab === 'documents' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Project Documents & Assets</h3>
                          <span style={{ fontSize: '0.78rem', color: 'var(--prj-slate-500)' }}>
                            Manage specification documents, commercial contracts, architecture diagrams, and reports.
                          </span>
                        </div>
                        <button className="prj-btn prj-btn-primary prj-btn-sm" onClick={() => setDocModal({ open: true })}>
                          <Icons.Plus /> Attach Document
                        </button>
                      </div>

                      {(!selectedProject.documents || selectedProject.documents.length === 0) ? (
                        <div className="prj-card-box" style={{ textAlign: 'center', padding: '2rem' }}>
                          <p style={{ margin: 0, color: 'var(--prj-slate-500)' }}>No documents attached yet.</p>
                          <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setDocModal({ open: true })} style={{ marginTop: '0.5rem' }}>
                            Attach First Document
                          </button>
                        </div>
                      ) : (
                        <div className="prj-table-wrap">
                          <table className="prj-table">
                            <thead>
                              <tr>
                                <th>Document Name</th>
                                <th>Type / Category</th>
                                <th>Uploaded By</th>
                                <th>Date Attached</th>
                                <th>Size</th>
                                <th style={{ textAlign: 'right' }}>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedProject.documents.map((d) => (
                                <tr key={d.docId}>
                                  <td>
                                    <strong style={{ color: 'var(--prj-slate-900)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}><Icons.FileText /> {d.name}</strong>
                                  </td>
                                  <td><span className="prj-badge prj-prio-low">{d.type || 'File'}</span></td>
                                  <td>{d.uploadedByName || 'User'}</td>
                                  <td>{formatDate(d.uploadedAt)}</td>
                                  <td>{Math.round((d.size || 1024) / 1024)} KB</td>
                                  <td style={{ textAlign: 'right' }}>
                                    {d.url && (
                                      <a href={d.url} target="_blank" rel="noopener noreferrer" className="prj-btn prj-btn-secondary prj-btn-sm" style={{ marginRight: '0.35rem', textDecoration: 'none' }}>
                                        View / Download
                                      </a>
                                    )}
                                    <button className="prj-btn prj-btn-icon prj-btn-sm" onClick={() => handleDeleteDocument(d.docId)} title="Delete Document">
                                      <Icons.Trash />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 6: BUDGET & FINANCIALS */}
                  {workspaceTab === 'budget' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div className="prj-card-box">
                        <h3>Budget & Financial Summary</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '1rem', marginTop: '0.5rem' }}>
                          <div className="prj-card-box" style={{ background: 'var(--prj-slate-50)' }}>
                            <span className="prj-kpi-label">Approved Budget</span>
                            <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '0.3rem' }}>
                              {formatCurrency(selectedProject.approvedBudget || selectedProject.budget, selectedProject.currency)}
                            </div>
                          </div>

                          <div className="prj-card-box" style={{ background: 'var(--prj-slate-50)' }}>
                            <span className="prj-kpi-label">Actual Incurred Cost</span>
                            <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '0.3rem', color: selectedProject.actualCost > (selectedProject.approvedBudget || selectedProject.budget) ? 'var(--prj-danger)' : 'inherit' }}>
                              {formatCurrency(selectedProject.actualCost || 0, selectedProject.currency)}
                            </div>
                          </div>

                          <div className="prj-card-box" style={{ background: 'var(--prj-slate-50)' }}>
                            <span className="prj-kpi-label">Remaining Balance</span>
                            <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '0.3rem', color: 'var(--prj-success)' }}>
                              {formatCurrency((selectedProject.approvedBudget || selectedProject.budget) - (selectedProject.actualCost || 0), selectedProject.currency)}
                            </div>
                          </div>

                          <div className="prj-card-box" style={{ background: 'var(--prj-slate-50)' }}>
                            <span className="prj-kpi-label">Currency</span>
                            <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: '0.3rem' }}>
                              {selectedProject.currency || 'INR'}
                            </div>
                          </div>
                        </div>

                        {selectedProject.budgetNotes && (
                          <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'var(--prj-slate-50)', borderRadius: '6px' }}>
                            <strong style={{ fontSize: '0.8rem' }}>Budget Notes:</strong>
                            <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--prj-slate-600)' }}>
                              {selectedProject.budgetNotes}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="prj-card-box">
                        <h3>Update Approved Budget</h3>
                        <form onSubmit={handleUpdateBudget} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.65rem', alignItems: 'end', marginTop: '0.5rem' }}>
                          <div className="prj-form-group" style={{ marginBottom: 0 }}>
                            <label>Approved Budget</label>
                            <input name="approvedBudget" type="number" min="0" defaultValue={selectedProject.approvedBudget || selectedProject.budget || 0} className="prj-input" required />
                          </div>
                          <div className="prj-form-group" style={{ marginBottom: 0 }}>
                            <label>Currency</label>
                            <select name="currency" defaultValue={selectedProject.currency || 'INR'} className="prj-select">
                              <option value="INR">INR</option>
                              <option value="USD">USD</option>
                              <option value="EUR">EUR</option>
                            </select>
                          </div>
                          <div className="prj-form-group" style={{ marginBottom: 0 }}>
                            <label>Notes</label>
                            <input name="budgetNotes" defaultValue={selectedProject.budgetNotes || ''} className="prj-input" placeholder="Budget notes" />
                          </div>
                          <button type="submit" className="prj-btn prj-btn-primary">Save Budget</button>
                        </form>
                      </div>

                      <div className="prj-card-box">
                        <h3>Project Expenses Ledger ({selectedProject.expenses?.length || 0})</h3>
                        <form onSubmit={handleAddExpense} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 2fr auto', gap: '0.6rem', margin: '0.75rem 0' }}>
                          <input name="title" className="prj-input" placeholder="Expense description" required />
                          <select name="category" className="prj-select" defaultValue="Software">
                            <option value="Labor">Labor</option>
                            <option value="Software">Software</option>
                            <option value="Infrastructure">Infrastructure</option>
                            <option value="Vendor">Vendor</option>
                            <option value="Other">Other</option>
                          </select>
                          <input name="amount" type="number" min="0" step="0.01" className="prj-input" placeholder="Amount" required />
                          <input name="notes" className="prj-input" placeholder="Reference / Notes" />
                          <button type="submit" className="prj-btn prj-btn-primary">Log Expense</button>
                        </form>
                        {(selectedProject.expenses || []).length > 0 && (
                          <div className="prj-table-wrap">
                            <table className="prj-table">
                              <thead>
                                <tr><th>Description</th><th>Category</th><th>Amount</th><th>Date</th><th style={{ textAlign: 'right' }}>Action</th></tr>
                              </thead>
                              <tbody>
                                {selectedProject.expenses.map((exp) => (
                                  <tr key={exp._id}>
                                    <td><strong>{exp.title}</strong></td>
                                    <td><span className="prj-badge prj-prio-low">{exp.category}</span></td>
                                    <td>{formatCurrency(exp.amount, exp.currency || selectedProject.currency)}</td>
                                    <td>{formatDate(exp.expenseDate || exp.createdAt)}</td>
                                    <td style={{ textAlign: 'right' }}>
                                      <button className="prj-btn prj-btn-icon prj-btn-sm" onClick={() => handleDeleteExpense(exp._id)} title="Delete Expense"><Icons.Trash /></button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 7: RISKS & ISSUES */}
                  {workspaceTab === 'risks' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Project Risks & Blocker Registry</h3>
                          <span style={{ fontSize: '0.78rem', color: 'var(--prj-slate-500)' }}>
                            Log potential threats, severity rating, and mitigation contingency plans.
                          </span>
                        </div>
                        <button className="prj-btn prj-btn-primary prj-btn-sm" onClick={() => setRiskModal({ open: true, risk: null })}>
                          <Icons.Plus /> Log Risk
                        </button>
                      </div>

                      {(!selectedProject.risks || selectedProject.risks.length === 0) ? (
                        <div className="prj-card-box" style={{ textAlign: 'center', padding: '2rem' }}>
                          <p style={{ margin: 0, color: 'var(--prj-slate-500)' }}>No risks currently recorded.</p>
                          <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setRiskModal({ open: true, risk: null })} style={{ marginTop: '0.5rem' }}>
                            Log Initial Risk
                          </button>
                        </div>
                      ) : (
                        <div className="prj-table-wrap">
                          <table className="prj-table">
                            <thead>
                              <tr>
                                <th>Risk Title</th>
                                <th>Severity</th>
                                <th>Probability</th>
                                <th>Status</th>
                                <th>Mitigation Plan</th>
                                <th style={{ textAlign: 'right' }}>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedProject.risks.map((r) => (
                                <tr key={r.riskId}>
                                  <td>
                                    <strong style={{ color: 'var(--prj-slate-900)' }}>{r.title}</strong>
                                    {r.description && <div style={{ fontSize: '0.72rem', color: 'var(--prj-slate-500)' }}>{r.description}</div>}
                                  </td>
                                  <td><span className={`prj-badge prj-prio-${r.severity.toLowerCase()}`}>{r.severity}</span></td>
                                  <td>{r.probability}</td>
                                  <td><span className={`prj-badge prj-status-${r.status === 'Resolved' ? 'completed' : 'onhold'}`}>{r.status}</span></td>
                                  <td style={{ fontSize: '0.75rem', maxWidth: '240px' }}>{r.mitigationPlan || '—'}</td>
                                  <td style={{ textAlign: 'right' }}>
                                    {r.status !== 'Resolved' && (
                                      <button
                                        className="prj-btn prj-btn-secondary prj-btn-sm"
                                        style={{ marginRight: '0.35rem' }}
                                        onClick={() => {
                                          apiClient.patch(`/projects/${selectedProject._id}/risks/${r.riskId}/resolve`, { resolutionNotes: 'Resolved' }).then(() => loadProjectWorkspace(selectedProject._id));
                                        }}
                                      >
                                        Resolve
                                      </button>
                                    )}
                                    <button className="prj-btn prj-btn-icon prj-btn-sm" onClick={() => handleDeleteRisk(r.riskId)} title="Delete Risk">
                                      <Icons.Trash />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      <div className="prj-card-box">
                        <h3>Issues & Escalations ({selectedProject.issues?.length || 0})</h3>
                        <form onSubmit={handleAddIssue} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 2fr auto', gap: '0.6rem', margin: '0.75rem 0' }}>
                          <input name="title" className="prj-input" placeholder="Issue or escalation title" required />
                          <select name="severity" className="prj-select" defaultValue="Medium">
                            <option value="Low">Low</option>
                            <option value="Medium">Medium</option>
                            <option value="High">High</option>
                            <option value="Critical">Critical</option>
                          </select>
                          <input name="description" className="prj-input" placeholder="Details / Impact" />
                          <button type="submit" className="prj-btn prj-btn-primary">Log Issue</button>
                        </form>
                        {(selectedProject.issues || []).length > 0 && (
                          <div className="prj-table-wrap">
                            <table className="prj-table">
                              <thead>
                                <tr><th>Issue</th><th>Severity</th><th>Status</th><th style={{ textAlign: 'right' }}>Action</th></tr>
                              </thead>
                              <tbody>
                                {selectedProject.issues.map((iss) => (
                                  <tr key={iss._id}>
                                    <td><strong>{iss.title}</strong></td>
                                    <td><span className={`prj-badge prj-prio-${(iss.severity || 'medium').toLowerCase()}`}>{iss.severity}</span></td>
                                    <td><span className={`prj-badge prj-status-${iss.status === 'Resolved' ? 'completed' : 'onhold'}`}>{iss.status}</span></td>
                                    <td style={{ textAlign: 'right' }}>
                                      {iss.status !== 'Resolved' && (
                                        <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => handleResolveIssue(iss._id)}>Resolve</button>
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
                  )}

                  {/* TAB 8: CHANGE REQUESTS & APPROVALS */}
                  {workspaceTab === 'changes' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Change Requests & Approvals</h3>
                          <span style={{ fontSize: '0.78rem', color: 'var(--prj-slate-500)' }}>
                            Scope changes, budget revisions, and timeline extension requests.
                          </span>
                        </div>
                        <button className="prj-btn prj-btn-primary prj-btn-sm" onClick={() => setChangeReqModal({ open: true })}>
                          <Icons.Plus /> Request Change
                        </button>
                      </div>

                      {(!selectedProject.changeRequests || selectedProject.changeRequests.length === 0) ? (
                        <div className="prj-card-box" style={{ textAlign: 'center', padding: '2rem' }}>
                          <p style={{ margin: 0, color: 'var(--prj-slate-500)' }}>No change requests submitted.</p>
                          <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => setChangeReqModal({ open: true })} style={{ marginTop: '0.5rem' }}>
                            Submit Change Request
                          </button>
                        </div>
                      ) : (
                        <div className="prj-table-wrap">
                          <table className="prj-table">
                            <thead>
                              <tr>
                                <th>Title & Type</th>
                                <th>Description & Impact</th>
                                <th>Proposed Adjustments</th>
                                <th>Requested By</th>
                                <th>Status</th>
                                <th style={{ textAlign: 'right' }}>Decision</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedProject.changeRequests.map((cr) => (
                                <tr key={cr.requestId}>
                                  <td>
                                    <strong style={{ color: 'var(--prj-slate-900)' }}>{cr.title}</strong>
                                    <div><span className="prj-badge prj-prio-medium">{cr.type} Change</span></div>
                                  </td>
                                  <td style={{ fontSize: '0.78rem', maxWidth: '240px' }}>
                                    <div>{cr.description}</div>
                                    {cr.impact && <div style={{ color: 'var(--prj-slate-500)', fontSize: '0.72rem' }}>Impact: {cr.impact}</div>}
                                  </td>
                                  <td style={{ fontSize: '0.75rem' }}>
                                    {cr.proposedBudget > 0 && <div>Budget: {formatCurrency(cr.proposedBudget)}</div>}
                                    {cr.proposedDeadline && <div>Deadline: {formatDate(cr.proposedDeadline)}</div>}
                                  </td>
                                  <td style={{ fontSize: '0.78rem' }}>{cr.requestedByName || 'User'}</td>
                                  <td><span className={`prj-badge prj-status-${cr.status === 'Approved' ? 'completed' : cr.status === 'Rejected' ? 'cancelled' : 'planning'}`}>{cr.status}</span></td>
                                  <td style={{ textAlign: 'right' }}>
                                    {cr.status === 'Pending' ? (
                                      <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                                        <button
                                          className="prj-btn prj-btn-primary prj-btn-sm"
                                          onClick={() => handleReviewChangeRequest(cr.requestId, 'Approved')}
                                        >
                                          Approve
                                        </button>
                                        <button
                                          className="prj-btn prj-btn-danger prj-btn-sm"
                                          onClick={() => handleReviewChangeRequest(cr.requestId, 'Rejected')}
                                        >
                                          Reject
                                        </button>
                                      </div>
                                    ) : (
                                      <span style={{ fontSize: '0.75rem', color: 'var(--prj-slate-500)' }}>Reviewed by {cr.reviewedByName || 'Manager'}</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 9: ACTIVITY & COMMENTS */}
                  {workspaceTab === 'activity' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      {/* Left: Audit History */}
                      <div className="prj-card-box">
                        <h3>Project Audit Log</h3>
                        <div className="prj-activity-stream" style={{ maxHeight: '420px', overflowY: 'auto' }}>
                          {(!selectedProject.history || selectedProject.history.length === 0) ? (
                            <p style={{ fontSize: '0.8rem', color: 'var(--prj-slate-400)' }}>No audit events recorded.</p>
                          ) : (
                            [...selectedProject.history].reverse().map((h, i) => (
                              <div key={i} className="prj-activity-item">
                                <span className="prj-activity-dot"></span>
                                <div>
                                  <strong style={{ fontSize: '0.8rem', color: 'var(--prj-slate-900)' }}>{h.action}</strong>
                                  <p style={{ margin: '0.15rem 0', fontSize: '0.75rem', color: 'var(--prj-slate-600)' }}>{h.note}</p>
                                  <span style={{ fontSize: '0.7rem', color: 'var(--prj-slate-400)' }}>
                                    {h.performedByName || 'System'} • {new Date(h.timestamp).toLocaleString()}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Right: Real-time Comments */}
                      <div className="prj-card-box" style={{ display: 'flex', flexDirection: 'column' }}>
                        <h3>Team Collaboration & Comments</h3>
                        <div style={{ flex: 1, maxHeight: '340px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1rem' }}>
                          {(!selectedProject.comments || selectedProject.comments.length === 0) ? (
                            <p style={{ fontSize: '0.8rem', color: 'var(--prj-slate-400)' }}>No comments yet. Start the conversation!</p>
                          ) : (
                            selectedProject.comments.map((c, i) => (
                              <div key={i} style={{ background: 'var(--prj-slate-50)', padding: '0.65rem', borderRadius: '6px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                  <strong style={{ fontSize: '0.78rem' }}>{c.userName || 'Member'}</strong>
                                  <span style={{ fontSize: '0.7rem', color: 'var(--prj-slate-400)' }}>{new Date(c.createdAt).toLocaleTimeString()}</span>
                                </div>
                                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--prj-slate-800)' }}>{c.content}</p>
                              </div>
                            ))
                          )}
                        </div>

                        <form onSubmit={handleAddComment} style={{ display: 'flex', gap: '0.5rem' }}>
                          <input
                            type="text"
                            className="prj-input"
                            placeholder="Write a comment or project update..."
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                          />
                          <button type="submit" className="prj-btn prj-btn-primary prj-btn-sm">
                            Post
                          </button>
                        </form>
                      </div>
                    </div>
                  )}

                  {/* TAB 10: REPORT SUMMARY */}
                  {workspaceTab === 'reports' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div className="prj-card-box">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <h3>Executive Project Status Report</h3>
                          <button className="prj-btn prj-btn-secondary prj-btn-sm" onClick={() => window.print()}>
                            <Icons.Printer /> Print / Save PDF
                          </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginTop: '1rem' }}>
                          <div className="prj-card-box" style={{ background: 'var(--prj-slate-50)' }}>
                            <span className="prj-kpi-label">Project Health</span>
                            <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.25rem' }}>{selectedProject.health}</div>
                          </div>
                          <div className="prj-card-box" style={{ background: 'var(--prj-slate-50)' }}>
                            <span className="prj-kpi-label">Milestone Completion</span>
                            <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.25rem' }}>
                              {selectedProject.milestones?.length ? Math.round(((selectedProject.milestones.filter(m => m.status === 'Completed').length) / selectedProject.milestones.length) * 100) : 0}%
                            </div>
                          </div>
                          <div className="prj-card-box" style={{ background: 'var(--prj-slate-50)' }}>
                            <span className="prj-kpi-label">Task Completion</span>
                            <div style={{ fontSize: '1.2rem', fontWeight: 700, marginTop: '0.25rem' }}>
                              {selectedProject.tasks?.length ? Math.round(((selectedProject.tasks.filter(t => t.status === 'Completed').length) / selectedProject.tasks.length) * 100) : 0}%
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="prj-card-box">
                        <h3>Project & Milestone Approvals ({selectedProject.approvals?.length || 0})</h3>
                        <form onSubmit={handleRequestApproval} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr auto', gap: '0.6rem', margin: '0.75rem 0' }}>
                          <select name="type" className="prj-select" defaultValue="Project Completion">
                            <option value="Project Completion">Project Completion</option>
                            <option value="Milestone">Milestone</option>
                            <option value="Budget">Budget</option>
                            <option value="Scope Change">Scope Change</option>
                          </select>
                          <input name="notes" className="prj-input" placeholder="Approval request notes" />
                          <button type="submit" className="prj-btn prj-btn-primary">Request Approval</button>
                        </form>
                        {(selectedProject.approvals || []).length > 0 && (
                          <div className="prj-table-wrap">
                            <table className="prj-table">
                              <thead>
                                <tr><th>Type</th><th>Status</th><th>Requested By</th><th>Notes</th><th style={{ textAlign: 'right' }}>Decision</th></tr>
                              </thead>
                              <tbody>
                                {selectedProject.approvals.map((app) => (
                                  <tr key={app._id}>
                                    <td><strong>{app.type}</strong></td>
                                    <td><span className={`prj-badge prj-status-${app.status === 'Approved' ? 'completed' : app.status === 'Rejected' ? 'overdue' : 'planning'}`}>{app.status}</span></td>
                                    <td>{app.requestedByName || 'User'}</td>
                                    <td>{app.notes || '—'}</td>
                                    <td style={{ textAlign: 'right' }}>
                                      {app.status === 'Pending' && (
                                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                                          <button className="prj-btn prj-btn-primary prj-btn-sm" onClick={() => handleDecideApproval(app._id, 'Approved')}>Approve</button>
                                          <button className="prj-btn prj-btn-danger prj-btn-sm" onClick={() => handleDecideApproval(app._id, 'Rejected')}>Reject</button>
                                        </div>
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
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ====================================================================
          SUB-MODALS: MILESTONE, TASK, TEAM, RISK, DOC, CHANGE REQUEST
          ==================================================================== */}
          {/* Milestone Modal */}
          {milestoneModal.open && selectedProject && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '520px' }}>
                <div className="prj-modal-header">
                  <h2>{milestoneModal.milestone ? 'Edit Milestone' : 'Add New Milestone'}</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setMilestoneModal({ open: false, milestone: null })}>
                    <Icons.Close />
                  </button>
                </div>
                <form onSubmit={handleSaveMilestone}>
                  <div className="prj-modal-body">
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Milestone Title <span className="req">*</span></label>
                      <input type="text" name="title" className="prj-input" required defaultValue={milestoneModal.milestone?.title || ''} />
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Description</label>
                      <textarea name="description" rows={2} className="prj-textarea" defaultValue={milestoneModal.milestone?.description || ''} />
                    </div>
                    <div className="prj-form-grid" style={{ marginBottom: '0.75rem' }}>
                      <div className="prj-form-group">
                        <label className="prj-label">Status</label>
                        <select name="status" className="prj-select" defaultValue={milestoneModal.milestone?.status || 'Not Started'}>
                          <option value="Not Started">Not Started</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Blocked">Blocked</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Weight (1-10)</label>
                        <input type="number" name="weight" className="prj-input" defaultValue={milestoneModal.milestone?.weight || 1} min={1} max={10} />
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Start Date</label>
                        <input type="date" name="startDate" className="prj-input" defaultValue={milestoneModal.milestone?.startDate ? milestoneModal.milestone.startDate.slice(0, 10) : ''} />
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Due Date</label>
                        <input type="date" name="dueDate" className="prj-input" defaultValue={milestoneModal.milestone?.dueDate ? milestoneModal.milestone.dueDate.slice(0, 10) : ''} />
                      </div>
                    </div>
                    <div className="prj-form-group">
                      <label className="prj-label">Milestone Owner</label>
                      <select name="owner" className="prj-select" defaultValue={milestoneModal.milestone?.owner || ''}>
                        <option value="">Unassigned</option>
                        {users.map(u => <option key={u._id} value={u._id}>{u.firstName} {u.lastName}</option>)}
                      </select>
                    </div>
                    <div className="prj-form-group" style={{ marginTop: '0.75rem' }}>
                      <label className="prj-label">Blocked Reason (if applicable)</label>
                      <input type="text" name="blockedReason" className="prj-input" defaultValue={milestoneModal.milestone?.blockedReason || ''} />
                    </div>
                  </div>
                  <div className="prj-modal-footer">
                    <button type="button" className="prj-btn prj-btn-secondary" onClick={() => setMilestoneModal({ open: false, milestone: null })}>Cancel</button>
                    <button type="submit" className="prj-btn prj-btn-primary">Save Milestone</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Task Modal */}
          {taskModal.open && selectedProject && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '520px' }}>
                <div className="prj-modal-header">
                  <h2>Create Task for {selectedProject.projectId}</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setTaskModal({ open: false, task: null })}>
                    <Icons.Close />
                  </button>
                </div>
                <form onSubmit={handleSaveTask}>
                  <div className="prj-modal-body">
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Task Title <span className="req">*</span></label>
                      <input type="text" name="title" className="prj-input" required placeholder="e.g. Implement payment gateway webhook" />
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Task Description</label>
                      <textarea name="description" rows={2} className="prj-textarea" />
                    </div>
                    <div className="prj-form-grid">
                      <div className="prj-form-group">
                        <label className="prj-label">Priority</label>
                        <select name="priority" className="prj-select" defaultValue="Medium">
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Urgent">Urgent</option>
                        </select>
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Status</label>
                        <select name="status" className="prj-select" defaultValue="Pending">
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Due Date</label>
                        <input type="date" name="dueDate" className="prj-input" />
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Assignee</label>
                        <select name="assignedTo" className="prj-select">
                          <option value="">Unassigned</option>
                          {users.map(u => <option key={u._id} value={u._id}>{u.firstName} {u.lastName}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                  <div className="prj-modal-footer">
                    <button type="button" className="prj-btn prj-btn-secondary" onClick={() => setTaskModal({ open: false, task: null })}>Cancel</button>
                    <button type="submit" className="prj-btn prj-btn-primary">Create Task</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Team Modal */}
          {teamModal.open && selectedProject && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '460px' }}>
                <div className="prj-modal-header">
                  <h2>Assign Team Member</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setTeamModal({ open: false })}>
                    <Icons.Close />
                  </button>
                </div>
                <form onSubmit={handleAddTeamMember}>
                  <div className="prj-modal-body">
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Select Employee <span className="req">*</span></label>
                      <select name="userId" className="prj-select" required>
                        <option value="">Select User</option>
                        {users.map(u => <option key={u._id} value={u._id}>{u.firstName} {u.lastName} ({u.designation || 'Staff'})</option>)}
                      </select>
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Role in Project</label>
                      <select name="role" className="prj-select" defaultValue="Member">
                        <option value="Lead Developer">Lead Developer</option>
                        <option value="Frontend Engineer">Frontend Engineer</option>
                        <option value="Backend Engineer">Backend Engineer</option>
                        <option value="QA Engineer">QA Engineer</option>
                        <option value="UI/UX Designer">UI/UX Designer</option>
                        <option value="DevOps Specialist">DevOps Specialist</option>
                        <option value="Member">General Member</option>
                      </select>
                    </div>
                    <div className="prj-form-group">
                      <label className="prj-label">Key Responsibilities</label>
                      <input type="text" name="responsibilities" className="prj-input" placeholder="e.g. Database schema & API integration" />
                    </div>
                  </div>
                  <div className="prj-modal-footer">
                    <button type="button" className="prj-btn prj-btn-secondary" onClick={() => setTeamModal({ open: false })}>Cancel</button>
                    <button type="submit" className="prj-btn prj-btn-primary">Assign Member</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Risk Modal */}
          {riskModal.open && selectedProject && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '520px' }}>
                <div className="prj-modal-header">
                  <h2>{riskModal.risk ? 'Edit Risk' : 'Log Project Risk'}</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setRiskModal({ open: false, risk: null })}>
                    <Icons.Close />
                  </button>
                </div>
                <form onSubmit={handleSaveRisk}>
                  <div className="prj-modal-body">
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Risk Title <span className="req">*</span></label>
                      <input type="text" name="title" className="prj-input" required placeholder="e.g. Third-party API rate limit bottlenecks" defaultValue={riskModal.risk?.title || ''} />
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Description & Potential Impact</label>
                      <textarea name="description" rows={2} className="prj-textarea" defaultValue={riskModal.risk?.description || ''} />
                    </div>
                    <div className="prj-form-grid" style={{ marginBottom: '0.75rem' }}>
                      <div className="prj-form-group">
                        <label className="prj-label">Severity</label>
                        <select name="severity" className="prj-select" defaultValue={riskModal.risk?.severity || 'Medium'}>
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Critical">Critical</option>
                        </select>
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Probability</label>
                        <select name="probability" className="prj-select" defaultValue={riskModal.risk?.probability || 'Medium'}>
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Status</label>
                        <select name="status" className="prj-select" defaultValue={riskModal.risk?.status || 'Open'}>
                          <option value="Open">Open</option>
                          <option value="Mitigated">Mitigated</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Due Date</label>
                        <input type="date" name="dueDate" className="prj-input" defaultValue={riskModal.risk?.dueDate ? riskModal.risk.dueDate.slice(0, 10) : ''} />
                      </div>
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Mitigation Action Plan</label>
                      <textarea name="mitigationPlan" rows={2} className="prj-textarea" placeholder="Steps to reduce risk probability or impact..." defaultValue={riskModal.risk?.mitigationPlan || ''} />
                    </div>
                    <div className="prj-form-group">
                      <label className="prj-label">Resolution Notes</label>
                      <input type="text" name="resolutionNotes" className="prj-input" defaultValue={riskModal.risk?.resolutionNotes || ''} />
                    </div>
                  </div>
                  <div className="prj-modal-footer">
                    <button type="button" className="prj-btn prj-btn-secondary" onClick={() => setRiskModal({ open: false, risk: null })}>Cancel</button>
                    <button type="submit" className="prj-btn prj-btn-primary">Save Risk</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Document Modal */}
          {docModal.open && selectedProject && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '460px' }}>
                <div className="prj-modal-header">
                  <h2>Attach Project Document</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setDocModal({ open: false })}>
                    <Icons.Close />
                  </button>
                </div>
                <form onSubmit={handleAddDocument}>
                  <div className="prj-modal-body">
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Document Title / Name <span className="req">*</span></label>
                      <input type="text" name="name" className="prj-input" required placeholder="e.g. Architecture Specification v1.0" />
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Category</label>
                      <select name="type" className="prj-select" defaultValue="Specification">
                        <option value="Specification">Technical Specification</option>
                        <option value="Contract">Client Contract / NDA</option>
                        <option value="Architecture">System Architecture</option>
                        <option value="Report">Status Report</option>
                        <option value="File">General File</option>
                      </select>
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Document Link / URL</label>
                      <input type="url" name="url" className="prj-input" placeholder="https://docs.google.com/... or cloud file url" />
                    </div>
                    <div className="prj-form-group">
                      <label className="prj-label">Approximate Size (bytes)</label>
                      <input type="number" name="size" className="prj-input" defaultValue={10240} />
                    </div>
                  </div>
                  <div className="prj-modal-footer">
                    <button type="button" className="prj-btn prj-btn-secondary" onClick={() => setDocModal({ open: false })}>Cancel</button>
                    <button type="submit" className="prj-btn prj-btn-primary">Attach Document</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Change Request Modal */}
          {changeReqModal.open && selectedProject && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '520px' }}>
                <div className="prj-modal-header">
                  <h2>Submit Formal Change Request</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setChangeReqModal({ open: false })}>
                    <Icons.Close />
                  </button>
                </div>
                <form onSubmit={handleAddChangeRequest}>
                  <div className="prj-modal-body">
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Change Request Title <span className="req">*</span></label>
                      <input type="text" name="title" className="prj-input" required placeholder="e.g. Additional payment gateway integration" />
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Change Type</label>
                      <select name="type" className="prj-select" defaultValue="Scope">
                        <option value="Scope">Scope Expansion</option>
                        <option value="Timeline">Timeline / Deadline Extension</option>
                        <option value="Budget">Budget Revision</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Description of Change</label>
                      <textarea name="description" rows={2} className="prj-textarea" placeholder="Detail the requested changes..." />
                    </div>
                    <div className="prj-form-group" style={{ marginBottom: '0.75rem' }}>
                      <label className="prj-label">Impact Assessment</label>
                      <input type="text" name="impact" className="prj-input" placeholder="e.g. +2 sprints development effort" />
                    </div>
                    <div className="prj-form-grid">
                      <div className="prj-form-group">
                        <label className="prj-label">Proposed Budget (if altered)</label>
                        <input type="number" name="proposedBudget" className="prj-input" defaultValue={selectedProject.approvedBudget || selectedProject.budget} />
                      </div>
                      <div className="prj-form-group">
                        <label className="prj-label">Proposed Deadline (if altered)</label>
                        <input type="date" name="proposedDeadline" className="prj-input" />
                      </div>
                    </div>
                  </div>
                  <div className="prj-modal-footer">
                    <button type="button" className="prj-btn prj-btn-secondary" onClick={() => setChangeReqModal({ open: false })}>Cancel</button>
                    <button type="submit" className="prj-btn prj-btn-primary">Submit Request</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Bulk Status Modal */}
          {bulkStatusModal.open && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '420px' }}>
                <div className="prj-modal-header">
                  <h2>Bulk Status Update</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setBulkStatusModal({ open: false, status: 'Active' })}>
                    <Icons.Close />
                  </button>
                </div>
                <div className="prj-modal-body">
                  <p style={{ margin: '0 0 1rem', fontSize: '0.85rem' }}>
                    Update status for <strong>{selectedIds.length}</strong> selected projects:
                  </p>
                  <select className="prj-select" value={bulkStatusModal.status} onChange={(e) => setBulkStatusModal({ ...bulkStatusModal, status: e.target.value })} style={{ width: '100%' }}>
                    <option value="Planning">Planning</option>
                    <option value="Active">Active</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
                <div className="prj-modal-footer">
                  <button className="prj-btn prj-btn-secondary" onClick={() => setBulkStatusModal({ open: false, status: 'Active' })}>Cancel</button>
                  <button className="prj-btn prj-btn-primary" onClick={handleBulkStatus}>Apply to All</button>
                </div>
              </div>
            </div>
          )}

          {/* Bulk Owner Modal */}
          {bulkOwnerModal.open && (
            <div className="prj-modal-overlay">
              <div className="prj-modal" style={{ maxWidth: '420px' }}>
                <div className="prj-modal-header">
                  <h2>Bulk Reassign Project Manager</h2>
                  <button className="prj-btn prj-btn-icon" onClick={() => setBulkOwnerModal({ open: false, ownerId: '' })}>
                    <Icons.Close />
                  </button>
                </div>
                <div className="prj-modal-body">
                  <p style={{ margin: '0 0 1rem', fontSize: '0.85rem' }}>
                    Reassign <strong>{selectedIds.length}</strong> selected projects to:
                  </p>
                  <select className="prj-select" value={bulkOwnerModal.ownerId} onChange={(e) => setBulkOwnerModal({ ...bulkOwnerModal, ownerId: e.target.value })} style={{ width: '100%' }}>
                    {users.map(u => <option key={u._id} value={u._id}>{u.firstName} {u.lastName}</option>)}
                  </select>
                </div>
                <div className="prj-modal-footer">
                  <button className="prj-btn prj-btn-secondary" onClick={() => setBulkOwnerModal({ open: false, ownerId: '' })}>Cancel</button>
                  <button className="prj-btn prj-btn-primary" onClick={handleBulkOwner}>Reassign</button>
                </div>
              </div>
            </div>
          )}
        </>,
        document.body
      )}
    </div>
  );

  return isEmbedded ? content : <Layout pageTitle={pageTitle}>{content}</Layout>;
}
