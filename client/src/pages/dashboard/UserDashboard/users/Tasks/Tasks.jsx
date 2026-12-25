import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import apiClient from '../../../../../services/apiClient';
import UserLayout from '../components/UserLayout';
import './Tasks.css';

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
  Calendar: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>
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
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>
  ),
  Check: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  ),
  Clock: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
    </svg>
  ),
  AlertCircle: () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line>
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

export default function Tasks({
  isEmbedded = false,
  Layout = UserLayout,
  pageTitle = 'Task Management & Allocation',
  pageSubtitle = 'Manage assignments, department/employee allocation, execution, reviews, escalations, and workload analytics.',
} = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: routeTaskId } = useParams();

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
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ── 11 CANONICAL METRICS ─────────────────────────────────────────────────
  const [metrics, setMetrics] = useState({
    totalTasks: 0,
    myTasks: 0,
    assignedByMe: 0,
    teamTasks: 0,
    departmentTasks: 0,
    toDo: 0,
    inProgress: 0,
    inReview: 0,
    completed: 0,
    overdue: 0,
    blocked: 0,
    escalated: 0,
  });

  // ── WORKLOAD & PRODUCTIVITY ANALYTICS STATE ─────────────────────────────
  const [workloadData, setWorkloadData] = useState(null);
  const [workloadLoading, setWorkloadLoading] = useState(false);

  // ── VIEW & FILTER CONTROLS ──────────────────────────────────────────────
  const [activeView, setActiveView] = useState('table'); // 'table' | 'board' | 'calendar'
  const [activeQuickFilter, setActiveQuickFilter] = useState(''); // matches metric keys
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [assignmentTypeFilter, setAssignmentTypeFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [assigneeFilter, setAssigneeFilter] = useState('All');
  const [projectFilter, setProjectFilter] = useState('All');
  const [sortField, setSortField] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // ── CALENDAR VIEW STATE ─────────────────────────────────────────────────
  const [calDate, setCalDate] = useState(new Date());

  // ── SELECTION & BULK ACTIONS ────────────────────────────────────────────
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatusModal, setBulkStatusModal] = useState({ open: false, status: 'In Progress' });
  const [bulkPriorityModal, setBulkPriorityModal] = useState({ open: false, priority: 'High' });
  const [bulkReassignModal, setBulkReassignModal] = useState({ open: false, assigneeId: '' });

  // ── REFERENCE DATA ──────────────────────────────────────────────────────
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);

  // ── CREATE / EDIT TASK MODAL ────────────────────────────────────────────
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' | 'edit'
  const [createFormTab, setCreateFormTab] = useState('basic'); // 'basic' | 'assignment' | 'planning' | 'workflow' | 'subtasks'
  const [editingTaskId, setEditingTaskId] = useState(null);

  const initialFormData = {
    title: '',
    description: '',
    category: 'General',
    type: 'Feature',
    instructions: '',
    deliverables: [],
    assignmentType: 'Individual',
    assignedTo: [],
    teamName: '',
    teamLead: '',
    department: '',
    departmentCoordinator: '',
    memberResponsibilities: [],
    projectId: '',
    milestoneTitle: '',
    startDate: '',
    dueDate: '',
    estimatedEffort: 0,
    reminder: 'None',
    recurrence: 'None',
    priority: 'Medium',
    status: 'To Do',
    blockedReason: '',
    progress: 0,
    progressMode: 'calculated',
    subtasks: [],
    checklist: [],
  };
  const [formData, setFormData] = useState(initialFormData);

  // ── TASK DETAILS WORKSPACE DRAWER / MODAL ───────────────────────────────
  const [selectedTask, setSelectedTask] = useState(null);
  const [workspaceTab, setWorkspaceTab] = useState('overview'); // overview, assignees, subtasks, dependencies, comments, deliverables, time, history, actions

  // ── SUB-MODALS FOR ACTIONS ──────────────────────────────────────────────
  const [statusModal, setStatusModal] = useState({ open: false, task: null, targetStatus: '', notes: '', blockedReason: '' });
  const [progressModal, setProgressModal] = useState({ open: false, task: null, progress: 0 });
  const [reviewSubmitModal, setReviewSubmitModal] = useState({ open: false, task: null, notes: '' });
  const [reviewDecisionModal, setReviewDecisionModal] = useState({ open: false, task: null, decision: 'Approved', notes: '' });
  const [timeLogModal, setTimeLogModal] = useState({ open: false, task: null, durationHours: '', workDate: new Date().toISOString().split('T')[0], description: '' });
  const [subtaskModal, setSubtaskModal] = useState({ open: false, task: null, title: '', assignedTo: '', dueDate: '', weight: 1 });
  const [checklistModal, setChecklistModal] = useState({ open: false, task: null, text: '' });
  const [commentText, setCommentText] = useState('');
  const [commentInternal, setCommentInternal] = useState(false);
  const [escalateModal, setEscalateModal] = useState({ open: false, task: null, level: 'L1', escalatedTo: '', reason: '' });
  const [depForm, setDepForm] = useState({ dependsOnTaskId: '', dependencyType: 'Blocks' });
  const [quickAssign, setQuickAssign] = useState({ assignmentType: 'Individual', department: '', assignedToId: '' });
  const [deleteConfirmModal, setDeleteConfirmModal] = useState({ open: false, task: null, hard: false });
  const [submitting, setSubmitting] = useState(false);

  // ── FETCH METRICS (11 Real Database KPIs) ────────────────────────────────
  const fetchMetrics = useCallback(async () => {
    try {
      const res = await apiClient.get('/tasks/metrics');
      if (res.data?.data) {
        setMetrics(res.data.data);
      }
    } catch {
      // Gracefully maintain last metrics
    }
  }, []);

  // ── FETCH TASKS (Search, Filters, Sorting, Pagination) ───────────────────
  const fetchTasks = useCallback(async () => {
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
      if (statusFilter !== 'All') params.status = statusFilter;
      if (priorityFilter !== 'All') params.priority = priorityFilter;
      if (assignmentTypeFilter !== 'All') params.assignmentType = assignmentTypeFilter;
      if (deptFilter !== 'All') params.department = deptFilter;
      if (assigneeFilter !== 'All') params.assignedTo = assigneeFilter;
      if (projectFilter !== 'All') params.projectId = projectFilter;

      const res = await apiClient.get('/tasks', { params });
      if (res.data?.data) {
        setTasks(res.data.data.tasks || []);
        setTotalCount(res.data.data.total || 0);
        setTotalPages(res.data.data.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to fetch tasks from database');
    } finally {
      setLoading(false);
    }
  }, [page, limit, sortField, sortOrder, search, activeQuickFilter, statusFilter, priorityFilter, assignmentTypeFilter, deptFilter, assigneeFilter, projectFilter]);

  // ── FETCH REFERENCE DATA (Users, Projects) ──────────────────────────────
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
        setProjects(Array.isArray(pList) ? pList : []);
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
    fetchTasks();
  }, [fetchTasks]);

  const fetchWorkloadAnalytics = useCallback(async () => {
    setWorkloadLoading(true);
    try {
      const params = {};
      if (deptFilter !== 'All') params.department = deptFilter;
      const res = await apiClient.get('/tasks/analytics/workload', { params });
      if (res.data?.data) {
        setWorkloadData(res.data.data);
      }
    } catch {
      // Keep last analytics snapshot
    } finally {
      setWorkloadLoading(false);
    }
  }, [deptFilter]);

  useEffect(() => {
    if (activeView === 'workload') {
      fetchWorkloadAnalytics();
    }
  }, [activeView, fetchWorkloadAnalytics]);

  useEffect(() => {
    if (selectedTask) {
      const firstAssignee = Array.isArray(selectedTask.assignedTo) && selectedTask.assignedTo[0]
        ? (selectedTask.assignedTo[0]._id || selectedTask.assignedTo[0])
        : '';
      setQuickAssign({
        assignmentType: selectedTask.assignmentType || 'Individual',
        department: selectedTask.department || '',
        assignedToId: firstAssignee,
      });
    }
  }, [selectedTask]);

  // Load task into workspace if route ID given
  useEffect(() => {
    if (routeTaskId && routeTaskId !== 'new') {
      loadTaskWorkspace(routeTaskId);
    }
  }, [routeTaskId]);

  const loadTaskWorkspace = async (id) => {
    try {
      const res = await apiClient.get(`/tasks/${id}`);
      if (res.data?.data) {
        setSelectedTask(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load task details');
    }
  };

  const reloadSelectedTask = async () => {
    if (selectedTask?._id) {
      await loadTaskWorkspace(selectedTask._id);
      fetchMetrics();
      fetchTasks();
    }
  };

  // ── UNIQUE DEPARTMENTS FROM USERS ────────────────────────────────────────
  const departmentsList = useMemo(() => {
    const set = new Set();
    users.forEach((u) => {
      if (u.department) set.add(u.department);
    });
    return Array.from(set).sort();
  }, [users]);

  // ── QUICK FILTER CLICK (Applies filter from metric cards) ────────────────
  const handleMetricClick = (key) => {
    if (activeQuickFilter === key) {
      setActiveQuickFilter('');
    } else {
      setActiveQuickFilter(key);
      setPage(1);
    }
  };

  const handleClearAllFilters = () => {
    setActiveQuickFilter('');
    setSearch('');
    setStatusFilter('All');
    setPriorityFilter('All');
    setAssignmentTypeFilter('All');
    setDeptFilter('All');
    setAssigneeFilter('All');
    setProjectFilter('All');
    setPage(1);
  };

  // ── SELECTION LOGIC ─────────────────────────────────────────────────────
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(tasks.map((t) => t._id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  // ── CSV EXPORT (Real database data) ──────────────────────────────────────
  const handleExportCSV = () => {
    const listToExport = selectedIds.length > 0 ? tasks.filter((t) => selectedIds.includes(t._id)) : tasks;
    if (listToExport.length === 0) {
      setError('No tasks to export');
      return;
    }

    const headers = [
      'Task ID',
      'Title',
      'Project',
      'Assignment Type',
      'Assignee/Team',
      'Priority',
      'Status',
      'Progress %',
      'Start Date',
      'Due Date',
      'Time Logged (hrs)',
      'Created Date',
    ];

    const rows = listToExport.map((t) => [
      `"${t.taskId || ''}"`,
      `"${(t.title || '').replace(/"/g, '""')}"`,
      `"${t.projectName || t.projectId?.name || ''}"`,
      `"${t.assignmentType || 'Individual'}"`,
      `"${(t.assignedToName || t.teamName || t.department || '').replace(/"/g, '""')}"`,
      `"${t.priority || 'Medium'}"`,
      `"${t.status || 'To Do'}"`,
      `"${t.progress || 0}"`,
      `"${t.startDate ? new Date(t.startDate).toLocaleDateString() : ''}"`,
      `"${t.dueDate ? new Date(t.dueDate).toLocaleDateString() : ''}"`,
      `"${t.totalLoggedHours || 0}"`,
      `"${t.createdAt ? new Date(t.createdAt).toLocaleDateString() : ''}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `tasks_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setSuccess(`Exported ${listToExport.length} tasks successfully`);
    setTimeout(() => setSuccess(''), 3500);
  };

  // ── OPEN CREATE / EDIT MODAL ─────────────────────────────────────────────
  const openCreateModal = () => {
    setModalMode('create');
    setFormData(initialFormData);
    setCreateFormTab('basic');
    setEditingTaskId(null);
    setShowCreateModal(true);
  };

  const openEditModal = (task) => {
    setModalMode('edit');
    setEditingTaskId(task._id);
    setCreateFormTab('basic');
    setFormData({
      title: task.title || '',
      description: task.description || '',
      category: task.category || 'General',
      type: task.type || 'Feature',
      instructions: task.instructions || '',
      deliverables: task.deliverables || [],
      assignmentType: task.assignmentType || 'Individual',
      assignedTo: Array.isArray(task.assignedTo) ? task.assignedTo.map((u) => u._id || u) : [],
      teamName: task.teamName || '',
      teamLead: task.teamLead?._id || task.teamLead || '',
      department: task.department || '',
      departmentCoordinator: task.departmentCoordinator?._id || task.departmentCoordinator || '',
      memberResponsibilities: task.memberResponsibilities || [],
      projectId: task.projectId?._id || task.projectId || '',
      milestoneTitle: task.milestoneTitle || '',
      startDate: task.startDate ? new Date(task.startDate).toISOString().slice(0, 10) : '',
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : '',
      estimatedEffort: task.estimatedEffort || 0,
      reminder: task.reminder || 'None',
      recurrence: task.recurrence || 'None',
      priority: task.priority || 'Medium',
      status: task.status || 'To Do',
      blockedReason: task.blockedReason || '',
      progress: task.progress || 0,
      progressMode: task.progressMode || 'calculated',
      subtasks: task.subtasks || [],
      checklist: task.checklist || [],
    });
    setShowCreateModal(true);
  };

  // ── SAVE CREATE / EDIT TASK ──────────────────────────────────────────────
  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (!formData.title?.trim()) {
      setError('Task Title is required');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (modalMode === 'create') {
        const res = await apiClient.post('/tasks', formData);
        setSuccess('Task created successfully');
        setShowCreateModal(false);
        fetchMetrics();
        fetchTasks();
        if (res.data?.data?._id) {
          loadTaskWorkspace(res.data.data._id);
        }
      } else {
        await apiClient.put(`/tasks/${editingTaskId}`, formData);
        setSuccess('Task updated successfully');
        setShowCreateModal(false);
        fetchMetrics();
        fetchTasks();
        if (selectedTask?._id === editingTaskId) {
          loadTaskWorkspace(editingTaskId);
        }
      }
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save task');
    } finally {
      setSubmitting(false);
    }
  };

  // ── BULK ACTIONS HANDLERS ────────────────────────────────────────────────
  const handleBulkStatus = async () => {
    if (!bulkStatusModal.status || selectedIds.length === 0) return;
    try {
      await apiClient.post('/tasks/bulk', {
        action: 'update_status',
        taskIds: selectedIds,
        status: bulkStatusModal.status,
      });
      setSuccess(`Updated status for ${selectedIds.length} tasks`);
      setBulkStatusModal({ open: false, status: 'In Progress' });
      setSelectedIds([]);
      fetchMetrics();
      fetchTasks();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed bulk status update');
    }
  };

  const handleBulkPriority = async () => {
    if (!bulkPriorityModal.priority || selectedIds.length === 0) return;
    try {
      await apiClient.post('/tasks/bulk', {
        action: 'update_priority',
        taskIds: selectedIds,
        priority: bulkPriorityModal.priority,
      });
      setSuccess(`Updated priority for ${selectedIds.length} tasks`);
      setBulkPriorityModal({ open: false, priority: 'High' });
      setSelectedIds([]);
      fetchMetrics();
      fetchTasks();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed bulk priority update');
    }
  };

  const handleBulkReassign = async () => {
    if (!bulkReassignModal.assigneeId || selectedIds.length === 0) return;
    try {
      await apiClient.post('/tasks/bulk', {
        action: 'reassign',
        taskIds: selectedIds,
        assigneeId: bulkReassignModal.assigneeId,
      });
      setSuccess(`Reassigned ${selectedIds.length} tasks`);
      setBulkReassignModal({ open: false, assigneeId: '' });
      setSelectedIds([]);
      fetchMetrics();
      fetchTasks();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed bulk reassignment');
    }
  };

  const handleBulkArchive = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Archive ${selectedIds.length} selected tasks?`)) return;
    try {
      await apiClient.post('/tasks/bulk', {
        action: 'archive',
        taskIds: selectedIds,
      });
      setSuccess(`Archived ${selectedIds.length} tasks`);
      setSelectedIds([]);
      fetchMetrics();
      fetchTasks();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed bulk archive');
    }
  };

  // ── SINGLE TASK WORKFLOW ACTIONS ─────────────────────────────────────────
  const handleUpdateStatusConfirm = async () => {
    const { task, targetStatus, notes, blockedReason } = statusModal;
    if (!task || !targetStatus) return;
    try {
      await apiClient.patch(`/tasks/${task._id}/status`, {
        status: targetStatus,
        notes,
        blockedReason,
      });
      setSuccess(`Task moved to ${targetStatus}`);
      setStatusModal({ open: false, task: null, targetStatus: '', notes: '', blockedReason: '' });
      fetchMetrics();
      fetchTasks();
      if (selectedTask?._id === task._id) reloadSelectedTask();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update task status');
    }
  };

  const handleUpdateProgressConfirm = async () => {
    const { task, progress } = progressModal;
    if (!task) return;
    try {
      await apiClient.patch(`/tasks/${task._id}/progress`, { progress });
      setSuccess(`Progress updated to ${progress}%`);
      setProgressModal({ open: false, task: null, progress: 0 });
      fetchMetrics();
      fetchTasks();
      if (selectedTask?._id === task._id) reloadSelectedTask();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update progress');
    }
  };

  const handleSubmitForReview = async () => {
    const { task, notes } = reviewSubmitModal;
    if (!task) return;
    try {
      await apiClient.post(`/tasks/${task._id}/review/submit`, { notes });
      setSuccess('Task submitted for review');
      setReviewSubmitModal({ open: false, task: null, notes: '' });
      fetchMetrics();
      fetchTasks();
      if (selectedTask?._id === task._id) reloadSelectedTask();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit task for review');
    }
  };

  const handleReviewDecision = async () => {
    const { task, decision, notes } = reviewDecisionModal;
    if (!task || !decision) return;
    try {
      await apiClient.post(`/tasks/${task._id}/review/decision`, { decision, notes });
      setSuccess(`Review decision "${decision}" recorded`);
      setReviewDecisionModal({ open: false, task: null, decision: 'Approved', notes: '' });
      fetchMetrics();
      fetchTasks();
      if (selectedTask?._id === task._id) reloadSelectedTask();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record review decision');
    }
  };

  const handleLogWorkConfirm = async () => {
    const { task, durationHours, workDate, description } = timeLogModal;
    if (!task || !durationHours || Number(durationHours) <= 0) {
      setError('Please enter a valid work duration');
      return;
    }
    try {
      await apiClient.post(`/tasks/${task._id}/time-logs`, {
        durationHours: Number(durationHours),
        workDate,
        description,
      });
      setSuccess(`Logged ${durationHours} hour(s) of work`);
      setTimeLogModal({ open: false, task: null, durationHours: '', workDate: new Date().toISOString().split('T')[0], description: '' });
      if (selectedTask?._id === task._id) reloadSelectedTask();
      fetchTasks();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log work time');
    }
  };

  const handleDeleteTimeLog = async (logId) => {
    if (!selectedTask?._id) return;
    try {
      await apiClient.delete(`/tasks/${selectedTask._id}/time-logs/${logId}`);
      setSuccess('Time log removed');
      reloadSelectedTask();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete time log');
    }
  };

  const handleAddSubtask = async () => {
    const { task, title, assignedTo, dueDate, weight } = subtaskModal;
    if (!task || !title?.trim()) {
      setError('Subtask title is required');
      return;
    }
    try {
      await apiClient.post(`/tasks/${task._id}/subtasks`, {
        title: title.trim(),
        assignedTo: assignedTo || null,
        dueDate: dueDate || null,
        weight: Number(weight) || 1,
      });
      setSuccess('Subtask added');
      setSubtaskModal({ open: false, task: null, title: '', assignedTo: '', dueDate: '', weight: 1 });
      if (selectedTask?._id === task._id) reloadSelectedTask();
      fetchTasks();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add subtask');
    }
  };

  const handleToggleSubtask = async (subtaskId, currentStatus) => {
    if (!selectedTask?._id) return;
    const newStatus = currentStatus === 'Completed' ? 'To Do' : 'Completed';
    try {
      await apiClient.put(`/tasks/${selectedTask._id}/subtasks/${subtaskId}`, { status: newStatus });
      reloadSelectedTask();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update subtask');
    }
  };

  const handleDeleteSubtask = async (subtaskId) => {
    if (!selectedTask?._id) return;
    try {
      await apiClient.delete(`/tasks/${selectedTask._id}/subtasks/${subtaskId}`);
      reloadSelectedTask();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete subtask');
    }
  };

  const handleAddChecklistItem = async () => {
    const { task, text } = checklistModal;
    if (!task || !text?.trim()) return;
    try {
      await apiClient.post(`/tasks/${task._id}/checklist`, { text: text.trim() });
      setSuccess('Checklist item added');
      setChecklistModal({ open: false, task: null, text: '' });
      if (selectedTask?._id === task._id) reloadSelectedTask();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add checklist item');
    }
  };

  const handleToggleChecklist = async (itemId) => {
    if (!selectedTask?._id) return;
    try {
      await apiClient.patch(`/tasks/${selectedTask._id}/checklist/${itemId}/toggle`);
      reloadSelectedTask();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update checklist item');
    }
  };

  const handleDeleteChecklistItem = async (itemId) => {
    if (!selectedTask?._id) return;
    try {
      await apiClient.delete(`/tasks/${selectedTask._id}/checklist/${itemId}`);
      reloadSelectedTask();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete checklist item');
    }
  };

  const handleMemberProgressChange = async (memberUserId, status, progress) => {
    if (!selectedTask?._id) return;
    try {
      await apiClient.patch(`/tasks/${selectedTask._id}/member-progress`, {
        memberUserId,
        status,
        progress: Number(progress),
      });
      reloadSelectedTask();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update member progress');
    }
  };

  const handleAddComment = async () => {
    if (!selectedTask?._id || !commentText.trim()) return;
    try {
      await apiClient.post(`/tasks/${selectedTask._id}/comments`, {
        content: commentText.trim(),
        isInternal: commentInternal,
      });
      setCommentText('');
      setCommentInternal(false);
      reloadSelectedTask();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to post comment');
    }
  };

  const handleDuplicateTask = async (task) => {
    try {
      const res = await apiClient.post(`/tasks/${task._id}/duplicate`);
      setSuccess(`Task duplicated as ${res.data?.data?.taskId || 'new task'}`);
      fetchMetrics();
      fetchTasks();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to duplicate task');
    }
  };

  const handleArchiveTask = async (task) => {
    if (!window.confirm(`Move task "${task.title}" to archive?`)) return;
    try {
      await apiClient.patch(`/tasks/${task._id}/archive`);
      setSuccess('Task archived successfully');
      fetchMetrics();
      fetchTasks();
      if (selectedTask?._id === task._id) setSelectedTask(null);
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to archive task');
    }
  };

  const handleEscalateSubmit = async () => {
    if (!escalateModal.task?._id || !escalateModal.reason.trim()) {
      setError('Escalation reason is required');
      return;
    }
    try {
      const res = await apiClient.post(`/tasks/${escalateModal.task._id}/escalate`, {
        level: escalateModal.level,
        escalatedTo: escalateModal.escalatedTo || null,
        reason: escalateModal.reason.trim(),
      });
      setEscalateModal({ open: false, task: null, level: 'L1', escalatedTo: '', reason: '' });
      setSuccess('Task escalated successfully');
      if (selectedTask?._id === res.data?.data?._id) setSelectedTask(res.data.data);
      fetchMetrics();
      fetchTasks();
      if (activeView === 'workload') fetchWorkloadAnalytics();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to escalate task');
    }
  };

  const handleResolveEscalation = async (task) => {
    if (!task?._id) return;
    const notes = window.prompt('Enter escalation resolution notes:', 'Blocker cleared and resolved');
    if (notes === null) return;
    try {
      const res = await apiClient.patch(`/tasks/${task._id}/escalation/resolve`, { resolutionNotes: notes });
      setSuccess('Escalation resolved');
      if (selectedTask?._id === task._id) setSelectedTask(res.data?.data || selectedTask);
      fetchMetrics();
      fetchTasks();
      if (activeView === 'workload') fetchWorkloadAnalytics();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resolve escalation');
    }
  };

  const handleAddDependency = async () => {
    if (!selectedTask?._id || !depForm.dependsOnTaskId) return;
    try {
      const res = await apiClient.post(`/tasks/${selectedTask._id}/dependencies`, depForm);
      setSelectedTask(res.data?.data || selectedTask);
      setDepForm({ dependsOnTaskId: '', dependencyType: 'Blocks' });
      setSuccess('Task dependency linked');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add dependency');
    }
  };

  const handleRemoveDependency = async (dependsOnTaskId) => {
    if (!selectedTask?._id || !dependsOnTaskId) return;
    try {
      const res = await apiClient.delete(`/tasks/${selectedTask._id}/dependencies/${dependsOnTaskId}`);
      setSelectedTask(res.data?.data || selectedTask);
      setSuccess('Task dependency removed');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove dependency');
    }
  };

  const handleQuickReassign = async () => {
    if (!selectedTask?._id) return;
    try {
      const payload = {
        assignmentType: quickAssign.assignmentType,
        department: quickAssign.department,
        assignedTo: quickAssign.assignedToId ? [quickAssign.assignedToId] : [],
      };
      const res = await apiClient.put(`/tasks/${selectedTask._id}`, payload);
      setSelectedTask(res.data?.data || selectedTask);
      setSuccess('Task allocation updated');
      fetchMetrics();
      fetchTasks();
      if (activeView === 'workload') fetchWorkloadAnalytics();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update task allocation');
    }
  };

  const handleDeleteTaskConfirm = async () => {
    const { task, hard } = deleteConfirmModal;
    if (!task) return;
    try {
      await apiClient.delete(`/tasks/${task._id}${hard ? '?hard=true' : ''}`);
      setSuccess('Task deleted successfully');
      setDeleteConfirmModal({ open: false, task: null, hard: false });
      fetchMetrics();
      fetchTasks();
      if (selectedTask?._id === task._id) setSelectedTask(null);
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete task');
    }
  };

  // ── CALENDAR VIEW COMPUTATION ───────────────────────────────────────────
  const calendarDays = useMemo(() => {
    const year = calDate.getFullYear();
    const month = calDate.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const days = [];
    // Previous month filler days
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      days.push({
        date: new Date(year, month - 1, prevMonthDays - i),
        isCurrentMonth: false,
      });
    }
    // Current month days
    for (let i = 1; i <= totalDays; i++) {
      days.push({
        date: new Date(year, month, i),
        isCurrentMonth: true,
      });
    }
    // Next month filler days to complete grid (multiples of 7)
    const remaining = 7 - (days.length % 7);
    if (remaining < 7) {
      for (let i = 1; i <= remaining; i++) {
        days.push({
          date: new Date(year, month + 1, i),
          isCurrentMonth: false,
        });
      }
    }
    return days;
  }, [calDate]);

  // Tasks grouped for each day in calendar
  const getTasksForDay = (date) => {
    const targetStr = date.toISOString().slice(0, 10);
    return tasks.filter((t) => {
      const dueStr = t.dueDate ? new Date(t.dueDate).toISOString().slice(0, 10) : null;
      const startStr = t.startDate ? new Date(t.startDate).toISOString().slice(0, 10) : null;
      return dueStr === targetStr || startStr === targetStr;
    });
  };

  // ── HELPER STYLES FOR STATUS & PRIORITY ──────────────────────────────────
  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'In Progress': return 'tsk-status-inprogress';
      case 'In Review': return 'tsk-status-inreview';
      case 'Completed': return 'tsk-status-completed';
      case 'Blocked': return 'tsk-status-blocked';
      case 'Cancelled': return 'tsk-status-cancelled';
      default: return 'tsk-status-todo';
    }
  };

  const getPriorityBadgeClass = (priority) => {
    switch (priority) {
      case 'Critical': return 'tsk-prio-critical';
      case 'Urgent': return 'tsk-prio-urgent';
      case 'High': return 'tsk-prio-high';
      case 'Low': return 'tsk-prio-low';
      default: return 'tsk-prio-medium';
    }
  };

  // ── MAIN RENDER CONTENT ─────────────────────────────────────────────────
  const content = (
    <div className="tsk-container">
      {/* ── ALERTS (ERROR & SUCCESS) ── */}
      {error && (
        <div className="tsk-alert tsk-alert-error">
          <span>{error}</span>
          <button className="tsk-btn tsk-btn-icon" onClick={() => setError('')} style={{ border: 'none', background: 'transparent' }}>
            <Icons.Close />
          </button>
        </div>
      )}
      {success && (
        <div className="tsk-alert tsk-alert-success">
          <span>{success}</span>
          <button className="tsk-btn tsk-btn-icon" onClick={() => setSuccess('')} style={{ border: 'none', background: 'transparent' }}>
            <Icons.Close />
          </button>
        </div>
      )}

      {/* ── HEADER ── */}
      <div className="tsk-header">
        <div className="tsk-header-info">
          <h1>{pageTitle}</h1>
          <p>{pageSubtitle}</p>
        </div>
        <div className="tsk-header-actions">
          <button className="tsk-btn tsk-btn-primary" onClick={openCreateModal}>
            <Icons.Plus /> Create Task
          </button>
          <button
            className={`tsk-btn tsk-btn-secondary ${activeQuickFilter === 'myTasks' ? 'tsk-btn-active' : ''}`}
            onClick={() => handleMetricClick('myTasks')}
          >
            My Assigned Tasks
          </button>
          <button
            className={`tsk-btn tsk-btn-secondary ${activeQuickFilter === 'assignedByMe' ? 'tsk-btn-active' : ''}`}
            onClick={() => handleMetricClick('assignedByMe')}
          >
            Tasks Assigned by Me
          </button>
          <button
            className={`tsk-btn tsk-btn-secondary ${activeQuickFilter === 'teamTasks' ? 'tsk-btn-active' : ''}`}
            onClick={() => handleMetricClick('teamTasks')}
          >
            Team Tasks
          </button>
          <button
            className={`tsk-btn tsk-btn-secondary ${activeQuickFilter === 'departmentTasks' ? 'tsk-btn-active' : ''}`}
            onClick={() => handleMetricClick('departmentTasks')}
          >
            Department Tasks
          </button>
          <button className="tsk-btn tsk-btn-secondary" onClick={handleExportCSV}>
            <Icons.Download /> Export Tasks
          </button>
          <button className="tsk-btn tsk-btn-icon" title="Refresh Tasks" onClick={() => { fetchMetrics(); fetchTasks(); }}>
            <Icons.Refresh />
          </button>
        </div>
      </div>

      {/* ── 11 CANONICAL METRICS GRID (Calculated from real DB records) ── */}
      <div className="tsk-metrics-grid">
        <div className={`tsk-metric-card ${activeQuickFilter === '' ? 'active' : ''}`} onClick={() => setActiveQuickFilter('')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">Total Tasks</span>
            <span className="tsk-metric-indicator" style={{ background: '#2563eb' }}></span>
          </div>
          <span className="tsk-metric-value">{metrics.totalTasks}</span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'myTasks' ? 'active' : ''}`} onClick={() => handleMetricClick('myTasks')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">My Tasks</span>
            <span className="tsk-metric-indicator" style={{ background: '#3b82f6' }}></span>
          </div>
          <span className="tsk-metric-value">{metrics.myTasks}</span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'assignedByMe' ? 'active' : ''}`} onClick={() => handleMetricClick('assignedByMe')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">Assigned By Me</span>
            <span className="tsk-metric-indicator" style={{ background: '#8b5cf6' }}></span>
          </div>
          <span className="tsk-metric-value">{metrics.assignedByMe}</span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'teamTasks' ? 'active' : ''}`} onClick={() => handleMetricClick('teamTasks')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">Team Tasks</span>
            <span className="tsk-metric-indicator" style={{ background: '#06b6d4' }}></span>
          </div>
          <span className="tsk-metric-value">{metrics.teamTasks}</span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'departmentTasks' ? 'active' : ''}`} onClick={() => handleMetricClick('departmentTasks')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">Dept Tasks</span>
            <span className="tsk-metric-indicator" style={{ background: '#0ea5e9' }}></span>
          </div>
          <span className="tsk-metric-value">{metrics.departmentTasks}</span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'toDo' ? 'active' : ''}`} onClick={() => handleMetricClick('toDo')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">To Do</span>
            <span className="tsk-metric-indicator" style={{ background: '#64748b' }}></span>
          </div>
          <span className="tsk-metric-value">{metrics.toDo}</span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'inProgress' ? 'active' : ''}`} onClick={() => handleMetricClick('inProgress')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">In Progress</span>
            <span className="tsk-metric-indicator" style={{ background: '#2563eb' }}></span>
          </div>
          <span className="tsk-metric-value">{metrics.inProgress}</span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'inReview' ? 'active' : ''}`} onClick={() => handleMetricClick('inReview')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">In Review</span>
            <span className="tsk-metric-indicator" style={{ background: '#f59e0b' }}></span>
          </div>
          <span className="tsk-metric-value">{metrics.inReview}</span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'completed' ? 'active' : ''}`} onClick={() => handleMetricClick('completed')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">Completed</span>
            <span className="tsk-metric-indicator" style={{ background: '#10b981' }}></span>
          </div>
          <span className="tsk-metric-value">{metrics.completed}</span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'overdue' ? 'active' : ''}`} onClick={() => handleMetricClick('overdue')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">Overdue</span>
            <span className="tsk-metric-indicator" style={{ background: '#ef4444' }}></span>
          </div>
          <span className="tsk-metric-value" style={{ color: metrics.overdue > 0 ? '#ef4444' : undefined }}>
            {metrics.overdue}
          </span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'blocked' ? 'active' : ''}`} onClick={() => handleMetricClick('blocked')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">Blocked</span>
            <span className="tsk-metric-indicator" style={{ background: '#b91c1c' }}></span>
          </div>
          <span className="tsk-metric-value" style={{ color: metrics.blocked > 0 ? '#b91c1c' : undefined }}>
            {metrics.blocked}
          </span>
        </div>

        <div className={`tsk-metric-card ${activeQuickFilter === 'escalated' ? 'active' : ''}`} onClick={() => handleMetricClick('escalated')}>
          <div className="tsk-metric-top">
            <span className="tsk-metric-label">Escalated</span>
            <span className="tsk-metric-indicator" style={{ background: '#dc2626' }}></span>
          </div>
          <span className="tsk-metric-value" style={{ color: metrics.escalated > 0 ? '#dc2626' : undefined }}>
            {metrics.escalated || 0}
          </span>
        </div>
      </div>

      {/* ── TOOLBAR & CONTROLS ── */}
      <div className="tsk-toolbar">
        <div className="tsk-toolbar-top">
          {/* View Switcher: Table | Board | Calendar | Workload */}
          <div className="tsk-view-switcher">
            <button
              className={`tsk-view-btn ${activeView === 'table' ? 'active' : ''}`}
              onClick={() => setActiveView('table')}
            >
              <Icons.Table /> Table
            </button>
            <button
              className={`tsk-view-btn ${activeView === 'board' ? 'active' : ''}`}
              onClick={() => setActiveView('board')}
            >
              <Icons.Board /> Board
            </button>
            <button
              className={`tsk-view-btn ${activeView === 'calendar' ? 'active' : ''}`}
              onClick={() => setActiveView('calendar')}
            >
              <Icons.Calendar /> Calendar
            </button>
            <button
              className={`tsk-view-btn ${activeView === 'workload' ? 'active' : ''}`}
              onClick={() => setActiveView('workload')}
            >
              Workload & Analytics
            </button>
          </div>

          {/* Search Box */}
          <div className="tsk-search-box">
            <span className="tsk-search-icon"><Icons.Search /></span>
            <input
              type="text"
              placeholder="Search by ID, title, description, assignee..."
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
        <div className="tsk-filters-row">
          <select className="tsk-select" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="All">All Statuses</option>
            <option value="To Do">To Do</option>
            <option value="In Progress">In Progress</option>
            <option value="In Review">In Review</option>
            <option value="Completed">Completed</option>
            <option value="Blocked">Blocked</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select className="tsk-select" value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}>
            <option value="All">All Priorities</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Critical">Critical</option>
            <option value="Urgent">Urgent</option>
          </select>

          <select className="tsk-select" value={assignmentTypeFilter} onChange={(e) => { setAssignmentTypeFilter(e.target.value); setPage(1); }}>
            <option value="All">All Assignment Types</option>
            <option value="Individual">Individual</option>
            <option value="Team">Team / Group</option>
            <option value="Department">Department</option>
          </select>

          <select className="tsk-select" value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}>
            <option value="All">All Departments</option>
            {departmentsList.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select className="tsk-select" value={assigneeFilter} onChange={(e) => { setAssigneeFilter(e.target.value); setPage(1); }}>
            <option value="All">All Assignees</option>
            {users.map((u) => (
              <option key={u._id} value={u._id}>
                {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name || u.email}
              </option>
            ))}
          </select>

          <select className="tsk-select" value={projectFilter} onChange={(e) => { setProjectFilter(e.target.value); setPage(1); }}>
            <option value="All">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>

          {/* Quick Filter Chips */}
          <button
            className={`tsk-chip ${activeQuickFilter === 'overdue' ? 'active' : ''}`}
            onClick={() => handleMetricClick('overdue')}
          >
            Overdue
          </button>
          <button
            className={`tsk-chip ${activeQuickFilter === 'blocked' ? 'active' : ''}`}
            onClick={() => handleMetricClick('blocked')}
          >
            Blocked
          </button>
          <button
            className={`tsk-chip ${activeQuickFilter === 'dueSoon' ? 'active' : ''}`}
            onClick={() => handleMetricClick('dueSoon')}
          >
            Due Soon (7d)
          </button>
          <button
            className={`tsk-chip ${activeQuickFilter === 'unassigned' ? 'active' : ''}`}
            onClick={() => handleMetricClick('unassigned')}
          >
            Unassigned
          </button>

          {(search || activeQuickFilter || statusFilter !== 'All' || priorityFilter !== 'All' || assignmentTypeFilter !== 'All' || deptFilter !== 'All' || assigneeFilter !== 'All' || projectFilter !== 'All') && (
            <button className="tsk-btn tsk-btn-sm tsk-btn-secondary" onClick={handleClearAllFilters}>
              Clear All Filters
            </button>
          )}
        </div>
      </div>

      {/* ── BULK SELECTION ACTIONS BAR ── */}
      {selectedIds.length > 0 && (
        <div className="tsk-bulk-bar">
          <div className="tsk-bulk-info">
            <span>{selectedIds.length} tasks selected</span>
            <button
              className="tsk-btn tsk-btn-sm tsk-btn-secondary"
              onClick={() => setSelectedIds([])}
              style={{ background: 'transparent', color: '#cbd5e1', borderColor: '#475569' }}
            >
              Clear Selection
            </button>
          </div>
          <div className="tsk-bulk-actions">
            <button className="tsk-btn tsk-btn-sm tsk-btn-secondary" onClick={() => setBulkStatusModal({ open: true, status: 'In Progress' })}>
              Update Status
            </button>
            <button className="tsk-btn tsk-btn-sm tsk-btn-secondary" onClick={() => setBulkPriorityModal({ open: true, priority: 'High' })}>
              Update Priority
            </button>
            <button className="tsk-btn tsk-btn-sm tsk-btn-secondary" onClick={() => setBulkReassignModal({ open: true, assigneeId: users[0]?._id || '' })}>
              Reassign
            </button>
            <button className="tsk-btn tsk-btn-sm tsk-btn-secondary" onClick={handleBulkArchive}>
              Archive
            </button>
            <button className="tsk-btn tsk-btn-sm tsk-btn-secondary" onClick={handleExportCSV}>
              Export Selected
            </button>
          </div>
        </div>
      )}

      {/* ── VIEW 1: TABLE VIEW ── */}
      {activeView === 'table' && (
        <div className="tsk-table-wrap">
          <table className="tsk-table">
            <thead>
              <tr>
                <th style={{ width: '32px' }}>
                  <input
                    type="checkbox"
                    checked={tasks.length > 0 && selectedIds.length === tasks.length}
                    onChange={handleSelectAll}
                  />
                </th>
                <th className="sortable" onClick={() => { setSortField('taskId'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                  Task ID
                </th>
                <th className="sortable" onClick={() => { setSortField('title'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                  Task Title
                </th>
                <th>Linked Project</th>
                <th>Assignment</th>
                <th>Assignee / Team / Dept</th>
                <th>Created By</th>
                <th className="sortable" onClick={() => { setSortField('priority'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                  Priority
                </th>
                <th className="sortable" onClick={() => { setSortField('status'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                  Status
                </th>
                <th className="sortable" onClick={() => { setSortField('progress'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                  Progress
                </th>
                <th>Start Date</th>
                <th className="sortable" onClick={() => { setSortField('dueDate'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                  Deadline
                </th>
                <th>Time Logged</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="14" style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
                    Loading tasks from database...
                  </td>
                </tr>
              ) : tasks.length === 0 ? (
                <tr>
                  <td colSpan="14" style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                      <span style={{ fontSize: '1.8rem' }}>📋</span>
                      <strong style={{ color: '#0f172a' }}>No tasks found</strong>
                      <span style={{ fontSize: '0.8rem' }}>
                        {search || activeQuickFilter ? 'Try clearing your filters or search terms.' : 'Create your first task to get started.'}
                      </span>
                      <button className="tsk-btn tsk-btn-primary" onClick={openCreateModal} style={{ marginTop: '0.5rem' }}>
                        <Icons.Plus /> Create Task
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                tasks.map((task) => (
                  <tr key={task._id} className={selectedIds.includes(task._id) ? 'selected' : ''}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(task._id)}
                        onChange={() => handleToggleSelect(task._id)}
                      />
                    </td>
                    <td>
                      <span className="tsk-id-badge" onClick={() => loadTaskWorkspace(task._id)}>
                        {task.taskId || `TSK-${String(task._id).slice(-4)}`}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', maxWidth: '240px' }}>
                        <strong
                          style={{ color: '#0f172a', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                          onClick={() => loadTaskWorkspace(task._id)}
                        >
                          {task.title}
                        </strong>
                        {task.description && (
                          <span style={{ fontSize: '0.72rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {task.description}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      {task.projectName || task.projectId?.name ? (
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#2563eb' }}>
                          📁 {task.projectName || task.projectId?.name}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>—</span>
                      )}
                    </td>
                    <td>
                      <span className="tsk-type-pill">{task.assignmentType || 'Individual'}</span>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600, color: '#334155' }}>
                        {task.assignmentType === 'Team'
                          ? task.teamName || 'Team'
                          : task.assignmentType === 'Department'
                          ? task.department || 'Department'
                          : task.assignedToName || 'Unassigned'}
                      </span>
                    </td>
                    <td>
                      <span style={{ color: '#64748b' }}>
                        {task.createdByName || (task.createdBy ? `${task.createdBy.firstName || ''} ${task.createdBy.lastName || ''}`.trim() : 'System')}
                      </span>
                    </td>
                    <td>
                      <span className={`tsk-badge ${getPriorityBadgeClass(task.priority)}`}>
                        {task.priority || 'Medium'}
                      </span>
                    </td>
                    <td>
                      <span className={`tsk-badge ${getStatusBadgeClass(task.status)}`}>
                        {task.status || 'To Do'}
                      </span>
                    </td>
                    <td>
                      <div className="tsk-progress-cell">
                        <div className="tsk-progress-bg">
                          <div className="tsk-progress-fill" style={{ width: `${task.progress || 0}%` }}></div>
                        </div>
                        <span className="tsk-progress-txt">{task.progress || 0}%</span>
                      </div>
                    </td>
                    <td>
                      <span style={{ whiteSpace: 'nowrap' }}>{formatDate(task.startDate)}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', whiteSpace: 'nowrap' }}>
                        <span>{formatDate(task.dueDate)}</span>
                        {task.isOverdue && <span className="tsk-overdue-tag">OVERDUE</span>}
                        {task.escalation?.isEscalated && (
                          <span className="tsk-escalated-pill">Escalated {task.escalation.level}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600, color: '#334155', whiteSpace: 'nowrap' }}>
                        {task.totalLoggedHours || 0} hrs
                      </span>
                    </td>
                    <td>
                      {/* One clearly aligned Actions column with readable text buttons */}
                      <div className="tsk-actions-row">
                        <button className="tsk-action-btn primary" onClick={() => loadTaskWorkspace(task._id)}>
                          Manage Task
                        </button>
                        <button className="tsk-action-btn" onClick={() => openEditModal(task)}>
                          Edit Task
                        </button>
                        <button
                          className="tsk-action-btn"
                          onClick={() => setStatusModal({ open: true, task, targetStatus: task.status === 'In Progress' ? 'In Review' : 'In Progress', notes: '', blockedReason: '' })}
                        >
                          Update Status
                        </button>
                        <button
                          className="tsk-action-btn"
                          onClick={() => { loadTaskWorkspace(task._id); setWorkspaceTab('subtasks'); }}
                        >
                          Subtasks
                        </button>
                        <button
                          className="tsk-action-btn"
                          onClick={() => { loadTaskWorkspace(task._id); setWorkspaceTab('comments'); }}
                        >
                          Add Comment
                        </button>
                        <button
                          className="tsk-action-btn"
                          onClick={() => setTimeLogModal({ open: true, task, durationHours: '', workDate: new Date().toISOString().split('T')[0], description: '' })}
                        >
                          Log Work
                        </button>
                        <button className="tsk-action-btn" onClick={() => handleArchiveTask(task)}>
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
      )}

      {/* ── VIEW 2: BOARD VIEW (KANBAN) ── */}
      {activeView === 'board' && (
        <div className="tsk-board-container">
          {['To Do', 'In Progress', 'In Review', 'Completed', 'Blocked'].map((colStatus) => {
            const colTasks = tasks.filter((t) => {
              if (colStatus === 'To Do') return t.status === 'To Do' || t.status === 'Pending';
              return t.status === colStatus;
            });

            return (
              <div key={colStatus} className="tsk-board-col">
                <div className="tsk-col-header">
                  <div className="tsk-col-title">
                    <span className={`tsk-metric-indicator`} style={{
                      background: colStatus === 'Completed' ? '#10b981' : colStatus === 'In Progress' ? '#2563eb' : colStatus === 'In Review' ? '#f59e0b' : colStatus === 'Blocked' ? '#ef4444' : '#64748b'
                    }}></span>
                    {colStatus}
                  </div>
                  <span className="tsk-col-count">{colTasks.length}</span>
                </div>
                <div className="tsk-col-body">
                  {colTasks.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem 1rem', color: '#94a3b8', fontSize: '0.75rem' }}>
                      No tasks
                    </div>
                  ) : (
                    colTasks.map((task) => (
                      <div key={task._id} className="tsk-kanban-card" onClick={() => loadTaskWorkspace(task._id)}>
                        <div className="tsk-kanban-top">
                          <span className="tsk-id-badge">{task.taskId || `TSK-${String(task._id).slice(-4)}`}</span>
                          <span className={`tsk-badge ${getPriorityBadgeClass(task.priority)}`}>
                            {task.priority || 'Medium'}
                          </span>
                        </div>
                        <h4 className="tsk-kanban-title">{task.title}</h4>
                        {task.projectName && (
                          <span style={{ fontSize: '0.72rem', color: '#2563eb', fontWeight: 600 }}>
                            📁 {task.projectName}
                          </span>
                        )}
                        <div className="tsk-progress-cell" style={{ width: '100%' }}>
                          <div className="tsk-progress-bg">
                            <div className="tsk-progress-fill" style={{ width: `${task.progress || 0}%` }}></div>
                          </div>
                          <span className="tsk-progress-txt">{task.progress || 0}% complete</span>
                        </div>
                        <div className="tsk-kanban-meta">
                          <span>👤 {task.assignedToName || task.teamName || 'Unassigned'}</span>
                          <span style={{ color: task.isOverdue ? '#ef4444' : undefined, fontWeight: task.isOverdue ? 700 : undefined }}>
                            📅 {formatDate(task.dueDate)}
                          </span>
                        </div>
                        <div className="tsk-kanban-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            className="tsk-action-btn primary"
                            onClick={() => loadTaskWorkspace(task._id)}
                          >
                            Manage Task
                          </button>
                          {colStatus !== 'In Progress' && (
                            <button
                              className="tsk-action-btn"
                              onClick={() => setStatusModal({ open: true, task, targetStatus: 'In Progress', notes: '', blockedReason: '' })}
                            >
                              Move In Progress
                            </button>
                          )}
                          {colStatus !== 'In Review' && (
                            <button
                              className="tsk-action-btn"
                              onClick={() => setReviewSubmitModal({ open: true, task, notes: '' })}
                            >
                              Submit Review
                            </button>
                          )}
                          {colStatus !== 'Completed' && (
                            <button
                              className="tsk-action-btn primary"
                              onClick={() => setStatusModal({ open: true, task, targetStatus: 'Completed', notes: '', blockedReason: '' })}
                            >
                              Complete
                            </button>
                          )}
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

      {/* ── VIEW 3: CALENDAR VIEW ── */}
      {activeView === 'calendar' && (
        <div className="tsk-calendar-wrap">
          <div className="tsk-calendar-nav">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <button
                className="tsk-btn tsk-btn-secondary tsk-btn-sm"
                onClick={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth() - 1, 1))}
              >
                ◀ Prev Month
              </button>
              <strong style={{ fontSize: '1rem', color: '#0f172a' }}>
                {calDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
              </strong>
              <button
                className="tsk-btn tsk-btn-secondary tsk-btn-sm"
                onClick={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth() + 1, 1))}
              >
                Next Month ▶
              </button>
            </div>
            <button className="tsk-btn tsk-btn-secondary tsk-btn-sm" onClick={() => setCalDate(new Date())}>
              Today
            </button>
          </div>

          <div className="tsk-calendar-grid">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="tsk-cal-header-cell">{d}</div>
            ))}
            {calendarDays.map((dayObj, idx) => {
              const dayTasks = getTasksForDay(dayObj.date);
              const isToday = new Date().toDateString() === dayObj.date.toDateString();

              return (
                <div
                  key={idx}
                  className={`tsk-cal-day-cell ${!dayObj.isCurrentMonth ? 'other-month' : ''} ${isToday ? 'today' : ''}`}
                >
                  <span className="tsk-cal-day-num">{dayObj.date.getDate()}</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', overflowY: 'auto', maxHeight: '70px' }}>
                    {dayTasks.map((t) => (
                      <div
                        key={t._id}
                        className={`tsk-cal-chip ${getStatusBadgeClass(t.status)}`}
                        onClick={() => loadTaskWorkspace(t._id)}
                        title={`${t.taskId}: ${t.title}`}
                      >
                        {t.title}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── VIEW 4: DEPARTMENT & EMPLOYEE WORKLOAD ANALYTICS ── */}
      {activeView === 'workload' && (
        <div className="tsk-workload-wrap">
          {workloadLoading || !workloadData ? (
            <div className="tsk-detail-card" style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
              Loading live department & employee workload analytics from MongoDB...
            </div>
          ) : (
            <>
              <div className="tsk-workload-summary">
                <div className="tsk-workload-stat">
                  <span>Active Tasks</span>
                  <strong>{workloadData.summary?.totalActive || 0}</strong>
                </div>
                <div className="tsk-workload-stat">
                  <span>Completion Rate</span>
                  <strong style={{ color: '#059669' }}>{workloadData.summary?.avgCompletionRate || 0}%</strong>
                </div>
                <div className="tsk-workload-stat">
                  <span>Overdue / Blocked</span>
                  <strong style={{ color: '#dc2626' }}>
                    {workloadData.summary?.overdueCount || 0} / {workloadData.summary?.blockedCount || 0}
                  </strong>
                </div>
                <div className="tsk-workload-stat">
                  <span>Active Escalations</span>
                  <strong style={{ color: '#b91c1c' }}>{workloadData.summary?.escalatedCount || 0}</strong>
                </div>
                <div className="tsk-workload-stat">
                  <span>Logged / Estimated Hrs</span>
                  <strong>
                    {workloadData.summary?.totalLoggedHours || 0} / {workloadData.summary?.totalEstimatedHours || 0}h
                  </strong>
                </div>
              </div>

              {/* Department-Wise Task Allocation */}
              <div className="tsk-detail-card">
                <div className="tsk-detail-card-title">
                  <span>Department-Wise Task Allocation</span>
                  <button className="tsk-btn tsk-btn-sm tsk-btn-secondary" onClick={fetchWorkloadAnalytics}>
                    Refresh Analytics
                  </button>
                </div>
                <div className="tsk-dept-grid">
                  {(workloadData.departmentSummary || []).map((dept) => (
                    <div key={dept.department} className="tsk-dept-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '0.92rem', color: '#0f172a' }}>{dept.department}</strong>
                        <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#2563eb' }}>
                          {dept.completionRate}% done
                        </span>
                      </div>
                      <div className="tsk-progress-bg">
                        <div className="tsk-progress-fill" style={{ width: `${dept.completionRate}%` }}></div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#475569' }}>
                        <span>Active: <strong>{dept.active}</strong> / Total: <strong>{dept.total}</strong></span>
                        <span>Overdue: <strong style={{ color: dept.overdue > 0 ? '#dc2626' : undefined }}>{dept.overdue}</strong></span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.2rem' }}>
                        <button
                          className="tsk-action-btn"
                          onClick={() => {
                            setDeptFilter(dept.department);
                            setActiveView('table');
                            setPage(1);
                          }}
                        >
                          View Dept Tasks
                        </button>
                        <button
                          className="tsk-action-btn primary"
                          onClick={() => {
                            openCreateModal();
                            setFormData((prev) => ({
                              ...prev,
                              assignmentType: 'Department',
                              department: dept.department,
                            }));
                          }}
                        >
                          + Allocate
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Employee-Wise Workload & Productivity */}
              <div className="tsk-detail-card">
                <h3 className="tsk-detail-card-title">Employee Workload & Productivity</h3>
                <div className="tsk-table-container" style={{ marginTop: '0.5rem' }}>
                  <table className="tsk-table">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Department</th>
                        <th>Active</th>
                        <th>In Review</th>
                        <th>Completed</th>
                        <th>Overdue</th>
                        <th>Logged Hrs</th>
                        <th>Completion %</th>
                        <th>Capacity</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(workloadData.employeeWorkload || []).map((emp) => (
                        <tr key={emp.userId}>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <strong>{emp.name}</strong>
                              <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{emp.designation}</span>
                            </div>
                          </td>
                          <td>{emp.department}</td>
                          <td><strong>{emp.active}</strong></td>
                          <td>{emp.inReview}</td>
                          <td>{emp.completed}</td>
                          <td style={{ color: emp.overdue > 0 ? '#dc2626' : undefined, fontWeight: emp.overdue > 0 ? 700 : undefined }}>
                            {emp.overdue}
                          </td>
                          <td>{emp.loggedHours}h</td>
                          <td>{emp.completionRate}%</td>
                          <td>
                            <span className={`tsk-util-badge ${emp.utilizationStatus.toLowerCase()}`}>
                              {emp.utilizationStatus}
                            </span>
                          </td>
                          <td>
                            <div className="tsk-actions-row">
                              <button
                                className="tsk-action-btn"
                                onClick={() => {
                                  setAssigneeFilter(emp.userId);
                                  setActiveView('table');
                                  setPage(1);
                                }}
                              >
                                Tasks
                              </button>
                              <button
                                className="tsk-action-btn primary"
                                onClick={() => {
                                  openCreateModal();
                                  setFormData((prev) => ({
                                    ...prev,
                                    assignmentType: 'Individual',
                                    department: emp.department,
                                    assignedTo: [emp.userId],
                                  }));
                                }}
                              >
                                Allocate
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Active Escalations */}
              {(workloadData.escalatedTasks || []).length > 0 && (
                <div className="tsk-detail-card">
                  <h3 className="tsk-detail-card-title" style={{ color: '#b91c1c' }}>
                    Active Escalated Tasks ({workloadData.escalatedTasks.length})
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                    {workloadData.escalatedTasks.map((et) => (
                      <div key={et._id} className="tsk-escalation-banner">
                        <div>
                          <strong>{et.taskId}: {et.title}</strong>
                          <div style={{ fontSize: '0.76rem' }}>
                            Level: <strong>{et.escalation?.level}</strong> • Assignee: {et.assignedToName} • Reason: {et.escalation?.reason}
                          </div>
                        </div>
                        <button className="tsk-action-btn primary" onClick={() => loadTaskWorkspace(et._id)}>
                          Manage Task
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ── PAGINATION (Table View) ── */}
      {activeView === 'table' && (
        <div className="tsk-pagination">
          <div>
            Showing <strong>{tasks.length > 0 ? (page - 1) * limit + 1 : 0}</strong> to{' '}
            <strong>{Math.min(page * limit, totalCount)}</strong> of <strong>{totalCount}</strong> tasks
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span>Show</span>
              <select className="tsk-select" value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}>
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
            <div className="tsk-page-controls">
              <button className="tsk-page-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ◀ Prev
              </button>
              <span style={{ padding: '0 0.4rem', fontWeight: 600 }}>
                {page} / {totalPages}
              </span>
              <button className="tsk-page-btn" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next ▶
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODALS (Rendered in Portal above Topbar/Sidebar stacking context) ── */}
      {typeof document !== 'undefined' && createPortal(
        <>
      {/* ── CREATE / EDIT TASK MODAL ── */}
      {showCreateModal && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '820px' }}>
            <div className="tsk-modal-header">
              <h2>{modalMode === 'create' ? 'Create New Task' : 'Edit Task'}</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setShowCreateModal(false)}>
                <Icons.Close />
              </button>
            </div>

            {/* Modal Navigation Tabs */}
            <div className="tsk-workspace-tabs">
              <button className={`tsk-workspace-tab-btn ${createFormTab === 'basic' ? 'active' : ''}`} onClick={() => setCreateFormTab('basic')}>
                1. Basic Info
              </button>
              <button className={`tsk-workspace-tab-btn ${createFormTab === 'assignment' ? 'active' : ''}`} onClick={() => setCreateFormTab('assignment')}>
                2. Assignment
              </button>
              <button className={`tsk-workspace-tab-btn ${createFormTab === 'planning' ? 'active' : ''}`} onClick={() => setCreateFormTab('planning')}>
                3. Project & Planning
              </button>
              <button className={`tsk-workspace-tab-btn ${createFormTab === 'workflow' ? 'active' : ''}`} onClick={() => setCreateFormTab('workflow')}>
                4. Priority & Status
              </button>
              <button className={`tsk-workspace-tab-btn ${createFormTab === 'subtasks' ? 'active' : ''}`} onClick={() => setCreateFormTab('subtasks')}>
                5. Execution & Checklist
              </button>
            </div>

            <form onSubmit={handleSaveTask} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              <div className="tsk-modal-body">
                {/* TAB 1: BASIC INFO */}
                {createFormTab === 'basic' && (
                  <>
                    <div className="tsk-form-group">
                      <label>Task Title <span className="req">*</span></label>
                      <input
                        type="text"
                        className="tsk-input"
                        placeholder="e.g. Implement user authentication workflow"
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        required
                      />
                    </div>

                    <div className="tsk-form-row">
                      <div className="tsk-form-group">
                        <label>Task Category</label>
                        <select
                          className="tsk-select"
                          value={formData.category}
                          onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                        >
                          <option value="General">General</option>
                          <option value="Development">Development</option>
                          <option value="Design">Design</option>
                          <option value="Quality Assurance">Quality Assurance</option>
                          <option value="DevOps">DevOps</option>
                          <option value="Marketing">Marketing</option>
                          <option value="Sales">Sales</option>
                          <option value="Human Resources">Human Resources</option>
                          <option value="Operations">Operations</option>
                        </select>
                      </div>

                      <div className="tsk-form-group">
                        <label>Task Type</label>
                        <select
                          className="tsk-select"
                          value={formData.type}
                          onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                        >
                          <option value="Feature">Feature</option>
                          <option value="Bug Fix">Bug Fix</option>
                          <option value="Improvement">Improvement</option>
                          <option value="Documentation">Documentation</option>
                          <option value="Research">Research</option>
                          <option value="Maintenance">Maintenance</option>
                        </select>
                      </div>
                    </div>

                    <div className="tsk-form-group">
                      <label>Description</label>
                      <textarea
                        className="tsk-textarea"
                        placeholder="Detailed overview of what needs to be achieved..."
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      />
                    </div>

                    <div className="tsk-form-group">
                      <label>Instructions & Expected Outcome</label>
                      <textarea
                        className="tsk-textarea"
                        placeholder="Step-by-step guidance and specific technical requirements..."
                        value={formData.instructions}
                        onChange={(e) => setFormData({ ...formData, instructions: e.target.value })}
                      />
                    </div>
                  </>
                )}

                {/* TAB 2: ASSIGNMENT */}
                {createFormTab === 'assignment' && (
                  <>
                    <div className="tsk-form-group">
                      <label>Assignment Type</label>
                      <div style={{ display: 'flex', gap: '0.8rem' }}>
                        {['Individual', 'Team', 'Department'].map((type) => (
                          <label key={type} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.82rem' }}>
                            <input
                              type="radio"
                              name="assignmentType"
                              value={type}
                              checked={formData.assignmentType === type}
                              onChange={(e) => setFormData({ ...formData, assignmentType: e.target.value })}
                            />
                            {type}
                          </label>
                        ))}
                      </div>
                    </div>

                    {formData.assignmentType === 'Individual' && (
                      <div className="tsk-form-group">
                        <label>Select Assignee (Employee)</label>
                        <select
                          className="tsk-select"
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

                    {formData.assignmentType === 'Team' && (
                      <>
                        <div className="tsk-form-row">
                          <div className="tsk-form-group">
                            <label>Team Name</label>
                            <input
                              type="text"
                              className="tsk-input"
                              placeholder="e.g. Core Engineering Team"
                              value={formData.teamName}
                              onChange={(e) => setFormData({ ...formData, teamName: e.target.value })}
                            />
                          </div>
                          <div className="tsk-form-group">
                            <label>Team Lead</label>
                            <select
                              className="tsk-select"
                              value={formData.teamLead}
                              onChange={(e) => setFormData({ ...formData, teamLead: e.target.value })}
                            >
                              <option value="">-- Choose Team Lead --</option>
                              {users.map((u) => (
                                <option key={u._id} value={u._id}>
                                  {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name} ({u.designation || u.role})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Member Responsibilities */}
                        <div className="tsk-form-group">
                          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Team Member Responsibilities</span>
                            <button
                              type="button"
                              className="tsk-btn tsk-btn-sm tsk-btn-secondary"
                              onClick={() => {
                                const newResp = [...formData.memberResponsibilities, { user: '', role: 'Member', responsibility: '', status: 'To Do', progress: 0 }];
                                setFormData({ ...formData, memberResponsibilities: newResp });
                              }}
                            >
                              + Add Member
                            </button>
                          </label>

                          {formData.memberResponsibilities.map((mr, idx) => (
                            <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.4rem' }}>
                              <select
                                className="tsk-select"
                                style={{ flex: 1 }}
                                value={mr.user}
                                onChange={(e) => {
                                  const updated = [...formData.memberResponsibilities];
                                  updated[idx].user = e.target.value;
                                  setFormData({ ...formData, memberResponsibilities: updated });
                                }}
                              >
                                <option value="">-- Select Member --</option>
                                {users.map((u) => (
                                  <option key={u._id} value={u._id}>
                                    {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                className="tsk-input"
                                style={{ flex: 1 }}
                                placeholder="Specific Responsibility / Task"
                                value={mr.responsibility}
                                onChange={(e) => {
                                  const updated = [...formData.memberResponsibilities];
                                  updated[idx].responsibility = e.target.value;
                                  setFormData({ ...formData, memberResponsibilities: updated });
                                }}
                              />
                              <button
                                type="button"
                                className="tsk-btn tsk-btn-sm tsk-btn-danger"
                                onClick={() => {
                                  const updated = formData.memberResponsibilities.filter((_, i) => i !== idx);
                                  setFormData({ ...formData, memberResponsibilities: updated });
                                }}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {formData.assignmentType === 'Department' && (
                      <>
                        <div className="tsk-form-row">
                          <div className="tsk-form-group">
                            <label>Select Department</label>
                            <select
                              className="tsk-select"
                              value={formData.department}
                              onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                            >
                              <option value="">-- Choose Department --</option>
                              {departmentsList.map((d) => (
                                <option key={d} value={d}>{d}</option>
                              ))}
                            </select>
                          </div>

                          <div className="tsk-form-group">
                            <label>Department Coordinator</label>
                            <select
                              className="tsk-select"
                              value={formData.departmentCoordinator}
                              onChange={(e) => setFormData({ ...formData, departmentCoordinator: e.target.value })}
                            >
                              <option value="">-- Choose Coordinator --</option>
                              {users.map((u) => (
                                <option key={u._id} value={u._id}>
                                  {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name} ({u.designation || u.department})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}

                {/* TAB 3: PROJECT & PLANNING */}
                {createFormTab === 'planning' && (
                  <>
                    <div className="tsk-form-row">
                      <div className="tsk-form-group">
                        <label>Linked Project (From My Projects)</label>
                        <select
                          className="tsk-select"
                          value={formData.projectId}
                          onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
                        >
                          <option value="">-- Optional: Link to Project --</option>
                          {projects.map((p) => (
                            <option key={p._id} value={p._id}>{p.name} ({p.status || 'Active'})</option>
                          ))}
                        </select>
                      </div>

                      <div className="tsk-form-group">
                        <label>Milestone Title</label>
                        <input
                          type="text"
                          className="tsk-input"
                          placeholder="e.g. Sprint 1 / Alpha Release"
                          value={formData.milestoneTitle}
                          onChange={(e) => setFormData({ ...formData, milestoneTitle: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="tsk-form-row">
                      <div className="tsk-form-group">
                        <label>Start Date</label>
                        <input
                          type="date"
                          className="tsk-input"
                          value={formData.startDate}
                          onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                        />
                      </div>

                      <div className="tsk-form-group">
                        <label>Due Date (Deadline)</label>
                        <input
                          type="date"
                          className="tsk-input"
                          value={formData.dueDate}
                          onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="tsk-form-row">
                      <div className="tsk-form-group">
                        <label>Estimated Effort (Hours)</label>
                        <input
                          type="number"
                          className="tsk-input"
                          min="0"
                          step="0.5"
                          value={formData.estimatedEffort}
                          onChange={(e) => setFormData({ ...formData, estimatedEffort: Number(e.target.value) })}
                        />
                      </div>

                      <div className="tsk-form-group">
                        <label>Recurrence</label>
                        <select
                          className="tsk-select"
                          value={formData.recurrence}
                          onChange={(e) => setFormData({ ...formData, recurrence: e.target.value })}
                        >
                          <option value="None">None</option>
                          <option value="Daily">Daily</option>
                          <option value="Weekly">Weekly</option>
                          <option value="Monthly">Monthly</option>
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {/* TAB 4: PRIORITY & WORKFLOW */}
                {createFormTab === 'workflow' && (
                  <>
                    <div className="tsk-form-row">
                      <div className="tsk-form-group">
                        <label>Priority</label>
                        <select
                          className="tsk-select"
                          value={formData.priority}
                          onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Critical">Critical</option>
                          <option value="Urgent">Urgent</option>
                        </select>
                      </div>

                      <div className="tsk-form-group">
                        <label>Status</label>
                        <select
                          className="tsk-select"
                          value={formData.status}
                          onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                        >
                          <option value="To Do">To Do</option>
                          <option value="In Progress">In Progress</option>
                          <option value="In Review">In Review</option>
                          <option value="Completed">Completed</option>
                          <option value="Blocked">Blocked</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </div>
                    </div>

                    {formData.status === 'Blocked' && (
                      <div className="tsk-form-group">
                        <label>Reason for Block</label>
                        <input
                          type="text"
                          className="tsk-input"
                          placeholder="Explain what is blocking task execution..."
                          value={formData.blockedReason}
                          onChange={(e) => setFormData({ ...formData, blockedReason: e.target.value })}
                        />
                      </div>
                    )}
                  </>
                )}

                {/* TAB 5: SUBTASKS & CHECKLIST */}
                {createFormTab === 'subtasks' && (
                  <>
                    <div className="tsk-form-group">
                      <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Checklist Items</span>
                        <button
                          type="button"
                          className="tsk-btn tsk-btn-sm tsk-btn-secondary"
                          onClick={() => {
                            const newChk = [...formData.checklist, { itemId: `chk-${Date.now()}`, text: '', completed: false }];
                            setFormData({ ...formData, checklist: newChk });
                          }}
                        >
                          + Add Item
                        </button>
                      </label>
                      {formData.checklist.map((item, idx) => (
                        <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.35rem' }}>
                          <input
                            type="checkbox"
                            checked={item.completed}
                            onChange={(e) => {
                              const updated = [...formData.checklist];
                              updated[idx].completed = e.target.checked;
                              setFormData({ ...formData, checklist: updated });
                            }}
                          />
                          <input
                            type="text"
                            className="tsk-input"
                            style={{ flex: 1 }}
                            placeholder="Checklist step / requirement"
                            value={item.text}
                            onChange={(e) => {
                              const updated = [...formData.checklist];
                              updated[idx].text = e.target.value;
                              setFormData({ ...formData, checklist: updated });
                            }}
                          />
                          <button
                            type="button"
                            className="tsk-btn tsk-btn-sm tsk-btn-danger"
                            onClick={() => {
                              const updated = formData.checklist.filter((_, i) => i !== idx);
                              setFormData({ ...formData, checklist: updated });
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="tsk-modal-footer">
                <button type="button" className="tsk-btn tsk-btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="tsk-btn tsk-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : modalMode === 'create' ? 'Create Task' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── TASK DETAILS WORKSPACE (DRAWER / FULL WORKSPACE MODAL) ── */}
      {selectedTask && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal tsk-workspace-modal">
            {/* Header with Title & Quick State Actions */}
            <div className="tsk-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <span className="tsk-id-badge" style={{ fontSize: '0.85rem' }}>
                  {selectedTask.taskId || `TSK-${String(selectedTask._id).slice(-4)}`}
                </span>
                <h2 style={{ fontSize: '1.15rem' }}>{selectedTask.title}</h2>
                <span className={`tsk-badge ${getStatusBadgeClass(selectedTask.status)}`}>
                  {selectedTask.status}
                </span>
                <span className={`tsk-badge ${getPriorityBadgeClass(selectedTask.priority)}`}>
                  {selectedTask.priority}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button className="tsk-btn tsk-btn-sm tsk-btn-secondary" onClick={() => openEditModal(selectedTask)}>
                  Edit
                </button>
                <button className="tsk-btn tsk-btn-icon" onClick={() => setSelectedTask(null)}>
                  <Icons.Close />
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="tsk-workspace-tabs">
              <button className={`tsk-workspace-tab-btn ${workspaceTab === 'overview' ? 'active' : ''}`} onClick={() => setWorkspaceTab('overview')}>
                Overview
              </button>
              <button className={`tsk-workspace-tab-btn ${workspaceTab === 'assignees' ? 'active' : ''}`} onClick={() => setWorkspaceTab('assignees')}>
                Assignees & Responsibilities
              </button>
              <button className={`tsk-workspace-tab-btn ${workspaceTab === 'subtasks' ? 'active' : ''}`} onClick={() => setWorkspaceTab('subtasks')}>
                Subtasks & Checklist ({selectedTask.subtasks?.length || 0})
              </button>
              <button className={`tsk-workspace-tab-btn ${workspaceTab === 'dependencies' ? 'active' : ''}`} onClick={() => setWorkspaceTab('dependencies')}>
                Project & Milestones
              </button>
              <button className={`tsk-workspace-tab-btn ${workspaceTab === 'comments' ? 'active' : ''}`} onClick={() => setWorkspaceTab('comments')}>
                Comments ({selectedTask.comments?.length || 0})
              </button>
              <button className={`tsk-workspace-tab-btn ${workspaceTab === 'deliverables' ? 'active' : ''}`} onClick={() => setWorkspaceTab('deliverables')}>
                Deliverables & Files
              </button>
              <button className={`tsk-workspace-tab-btn ${workspaceTab === 'time' ? 'active' : ''}`} onClick={() => setWorkspaceTab('time')}>
                Time Tracking ({selectedTask.totalLoggedHours || 0} hrs)
              </button>
              <button className={`tsk-workspace-tab-btn ${workspaceTab === 'history' ? 'active' : ''}`} onClick={() => setWorkspaceTab('history')}>
                Activity History
              </button>
              <button className={`tsk-workspace-tab-btn ${workspaceTab === 'actions' ? 'active' : ''}`} onClick={() => setWorkspaceTab('actions')}>
                Task Actions
              </button>
            </div>

            {/* Workspace Content Body */}
            <div className="tsk-modal-body">
              {/* TAB 1: OVERVIEW */}
              {workspaceTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {selectedTask.escalation?.isEscalated && (
                    <div className="tsk-escalation-banner">
                      <div>
                        <strong>ESCALATED ({selectedTask.escalation.level})</strong>
                        <div style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>
                          Reason: {selectedTask.escalation.reason}
                          {selectedTask.escalation.escalatedToName ? ` • Escalated to: ${selectedTask.escalation.escalatedToName}` : ''}
                        </div>
                      </div>
                      <button className="tsk-btn tsk-btn-sm tsk-btn-primary" onClick={() => handleResolveEscalation(selectedTask)}>
                        Resolve Escalation
                      </button>
                    </div>
                  )}
                  <div className="tsk-detail-card">
                    <h3 className="tsk-detail-card-title">Key Information</h3>
                    <div className="tsk-info-grid">
                      <div className="tsk-info-item">
                        <span className="tsk-info-label">Assignment Type</span>
                        <span className="tsk-info-val">{selectedTask.assignmentType || 'Individual'}</span>
                      </div>
                      <div className="tsk-info-item">
                        <span className="tsk-info-label">Assignee / Group</span>
                        <span className="tsk-info-val">
                          {selectedTask.assignmentType === 'Team'
                            ? selectedTask.teamName
                            : selectedTask.assignmentType === 'Department'
                            ? selectedTask.department
                            : selectedTask.assignedToName || 'Unassigned'}
                        </span>
                      </div>
                      <div className="tsk-info-item">
                        <span className="tsk-info-label">Linked Project</span>
                        <span className="tsk-info-val">
                          {selectedTask.projectName || selectedTask.projectId?.name || 'None'}
                        </span>
                      </div>
                      <div className="tsk-info-item">
                        <span className="tsk-info-label">Milestone</span>
                        <span className="tsk-info-val">{selectedTask.milestoneTitle || 'None'}</span>
                      </div>
                      <div className="tsk-info-item">
                        <span className="tsk-info-label">Start Date</span>
                        <span className="tsk-info-val">{formatDate(selectedTask.startDate)}</span>
                      </div>
                      <div className="tsk-info-item">
                        <span className="tsk-info-label">Deadline</span>
                        <span className="tsk-info-val" style={{ color: selectedTask.isOverdue ? '#ef4444' : undefined }}>
                          {formatDate(selectedTask.dueDate)} {selectedTask.isOverdue && '(OVERDUE)'}
                        </span>
                      </div>
                      <div className="tsk-info-item">
                        <span className="tsk-info-label">Estimated Effort</span>
                        <span className="tsk-info-val">{selectedTask.estimatedEffort || 0} hours</span>
                      </div>
                      <div className="tsk-info-item">
                        <span className="tsk-info-label">Time Logged</span>
                        <span className="tsk-info-val">{selectedTask.totalLoggedHours || 0} hours</span>
                      </div>
                    </div>
                  </div>

                  {/* Progress Card */}
                  <div className="tsk-detail-card">
                    <div className="tsk-detail-card-title">
                      <span>Task Progress: {selectedTask.progress || 0}%</span>
                      <button
                        className="tsk-btn tsk-btn-sm tsk-btn-secondary"
                        onClick={() => setProgressModal({ open: true, task: selectedTask, progress: selectedTask.progress || 0 })}
                      >
                        Update Progress
                      </button>
                    </div>
                    <div className="tsk-progress-bg" style={{ height: '8px' }}>
                      <div className="tsk-progress-fill" style={{ width: `${selectedTask.progress || 0}%` }}></div>
                    </div>
                    <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                      Progress calculation mode: <strong>{selectedTask.progressMode || 'calculated'}</strong> (
                      {selectedTask.progressMode === 'calculated'
                        ? 'calculated automatically from subtasks & checklist'
                        : 'manually specified'}
                      )
                    </span>
                  </div>

                  {/* Description & Instructions */}
                  <div className="tsk-detail-card">
                    <h3 className="tsk-detail-card-title">Description & Scope</h3>
                    <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: '1.5', color: '#334155' }}>
                      {selectedTask.description || 'No description provided.'}
                    </p>
                    {selectedTask.instructions && (
                      <div style={{ marginTop: '0.6rem', padding: '0.75rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                        <strong style={{ fontSize: '0.76rem', color: '#0f172a' }}>Execution Instructions:</strong>
                        <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: '#475569', lineHeight: '1.4' }}>
                          {selectedTask.instructions}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: ASSIGNEES & RESPONSIBILITIES */}
              {workspaceTab === 'assignees' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tsk-detail-card">
                    <h3 className="tsk-detail-card-title">Quick Reassign / Department Allocation</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem', marginTop: '0.5rem' }}>
                      <select
                        className="tsk-select"
                        value={quickAssign.assignmentType}
                        onChange={(e) => setQuickAssign({ ...quickAssign, assignmentType: e.target.value })}
                      >
                        <option value="Individual">Individual</option>
                        <option value="Team">Team / Group</option>
                        <option value="Department">Department</option>
                      </select>
                      <select
                        className="tsk-select"
                        value={quickAssign.department}
                        onChange={(e) => setQuickAssign({ ...quickAssign, department: e.target.value })}
                      >
                        <option value="">-- Select Department --</option>
                        {departmentsList.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                      <select
                        className="tsk-select"
                        value={quickAssign.assignedToId}
                        onChange={(e) => setQuickAssign({ ...quickAssign, assignedToId: e.target.value })}
                      >
                        <option value="">-- Select Employee --</option>
                        {users.map((u) => (
                          <option key={u._id} value={u._id}>
                            {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name || u.email}
                          </option>
                        ))}
                      </select>
                      <button className="tsk-btn tsk-btn-sm tsk-btn-primary" onClick={handleQuickReassign}>
                        Save Allocation
                      </button>
                    </div>
                  </div>
                  {selectedTask.assignmentType === 'Individual' ? (
                    <div className="tsk-detail-card">
                      <h3 className="tsk-detail-card-title">Assigned Employee</h3>
                      {selectedTask.assignedTo && selectedTask.assignedTo.length > 0 ? (
                        selectedTask.assignedTo.map((u) => (
                          <div key={u._id} style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                            <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#2563eb', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
                              {u.firstName?.[0] || 'U'}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <strong style={{ color: '#0f172a' }}>{`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name}</strong>
                              <span style={{ fontSize: '0.76rem', color: '#64748b' }}>{u.email} • {u.department} • {u.designation}</span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No individual employee assigned yet.</p>
                      )}
                    </div>
                  ) : (
                    <div className="tsk-detail-card">
                      <div className="tsk-detail-card-title">
                        <span>{selectedTask.assignmentType === 'Team' ? `Team: ${selectedTask.teamName}` : `Department: ${selectedTask.department}`}</span>
                        {selectedTask.teamLead && (
                          <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                            Lead: <strong>{`${selectedTask.teamLead.firstName || ''} ${selectedTask.teamLead.lastName || ''}`}</strong>
                          </span>
                        )}
                      </div>

                      <h4 style={{ margin: '0.5rem 0 0', fontSize: '0.82rem', color: '#0f172a' }}>Member Responsibilities & Progress</h4>
                      {selectedTask.memberResponsibilities && selectedTask.memberResponsibilities.length > 0 ? (
                        <table className="tsk-table" style={{ marginTop: '0.5rem' }}>
                          <thead>
                            <tr>
                              <th>Member</th>
                              <th>Role</th>
                              <th>Responsibility</th>
                              <th>Status</th>
                              <th>Progress (%)</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedTask.memberResponsibilities.map((m, idx) => (
                              <tr key={idx}>
                                <td><strong>{m.name || m.user?.name || 'Member'}</strong></td>
                                <td>{m.role || 'Member'}</td>
                                <td>{m.responsibility || 'General'}</td>
                                <td>
                                  <select
                                    className="tsk-select"
                                    value={m.status || 'To Do'}
                                    onChange={(e) => handleMemberProgressChange(m.user?._id || m.user, e.target.value, m.progress || 0)}
                                  >
                                    <option value="To Do">To Do</option>
                                    <option value="In Progress">In Progress</option>
                                    <option value="Completed">Completed</option>
                                  </select>
                                </td>
                                <td>
                                  <input
                                    type="number"
                                    className="tsk-input"
                                    style={{ width: '65px' }}
                                    min="0"
                                    max="100"
                                    value={m.progress || 0}
                                    onChange={(e) => handleMemberProgressChange(m.user?._id || m.user, m.status, e.target.value)}
                                  />
                                </td>
                                <td>
                                  <span style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 600 }}>
                                    {m.progress === 100 ? 'Completed' : 'Tracking'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <p style={{ margin: '0.5rem 0 0', color: '#64748b', fontSize: '0.8rem' }}>
                          No individual responsibilities defined yet. Edit task to add team members.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: SUBTASKS & CHECKLIST */}
              {workspaceTab === 'subtasks' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {/* Subtasks Section */}
                  <div className="tsk-detail-card">
                    <div className="tsk-detail-card-title">
                      <span>Subtasks ({selectedTask.subtasks?.length || 0})</span>
                      <button
                        className="tsk-btn tsk-btn-sm tsk-btn-primary"
                        onClick={() => setSubtaskModal({ open: true, task: selectedTask, title: '', assignedTo: '', dueDate: '', weight: 1 })}
                      >
                        + Add Subtask
                      </button>
                    </div>

                    {selectedTask.subtasks && selectedTask.subtasks.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        {selectedTask.subtasks.map((st) => (
                          <div key={st.subtaskId} className={`tsk-list-item ${st.status === 'Completed' ? 'completed' : ''}`}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                              <input
                                type="checkbox"
                                checked={st.status === 'Completed'}
                                onChange={() => handleToggleSubtask(st.subtaskId, st.status)}
                              />
                              <span className="item-text" style={{ fontWeight: 600 }}>{st.title}</span>
                              {st.assignedToName && (
                                <span style={{ fontSize: '0.72rem', color: '#64748b' }}>👤 {st.assignedToName}</span>
                              )}
                              {st.dueDate && (
                                <span style={{ fontSize: '0.72rem', color: '#64748b' }}>📅 {formatDate(st.dueDate)}</span>
                              )}
                            </div>
                            <button
                              className="tsk-action-btn danger"
                              onClick={() => handleDeleteSubtask(st.subtaskId)}
                            >
                              Delete
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No subtasks created yet.</p>
                    )}
                  </div>

                  {/* Checklist Section */}
                  <div className="tsk-detail-card">
                    <div className="tsk-detail-card-title">
                      <span>Checklist ({selectedTask.checklist?.length || 0})</span>
                      <button
                        className="tsk-btn tsk-btn-sm tsk-btn-secondary"
                        onClick={() => setChecklistModal({ open: true, task: selectedTask, text: '' })}
                      >
                        + Add Checklist Item
                      </button>
                    </div>

                    {selectedTask.checklist && selectedTask.checklist.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        {selectedTask.checklist.map((item) => (
                          <div key={item.itemId} className={`tsk-list-item ${item.completed ? 'completed' : ''}`}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                              <input
                                type="checkbox"
                                checked={item.completed}
                                onChange={() => handleToggleChecklist(item.itemId)}
                              />
                              <span className="item-text">{item.text}</span>
                            </div>
                            <button
                              className="tsk-action-btn danger"
                              onClick={() => handleDeleteChecklistItem(item.itemId)}
                            >
                              Delete
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No checklist items yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: PROJECT & MILESTONES */}
              {workspaceTab === 'dependencies' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tsk-detail-card">
                    <h3 className="tsk-detail-card-title">Linked Project Integration</h3>
                    {selectedTask.projectId ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <strong style={{ fontSize: '1rem', color: '#2563eb' }}>
                            {selectedTask.projectId.name || selectedTask.projectName}
                          </strong>
                          <button
                            className="tsk-btn tsk-btn-sm tsk-btn-secondary"
                            onClick={() => navigate(`/user/projects/${selectedTask.projectId._id || selectedTask.projectId}`)}
                          >
                            Open Project
                          </button>
                        </div>
                        <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                          Status: <strong>{selectedTask.projectId.status || 'Active'}</strong> • Category: <strong>{selectedTask.projectId.category || 'General'}</strong>
                        </span>
                      </div>
                    ) : (
                      <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>
                        This task is not linked to any project. You can link it by clicking "Edit Task".
                      </p>
                    )}
                  </div>

                  {/* Task Dependencies */}
                  <div className="tsk-detail-card">
                    <h3 className="tsk-detail-card-title">Task Dependencies ({selectedTask.dependencies?.length || 0})</h3>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
                      <select
                        className="tsk-select"
                        value={depForm.dependencyType}
                        onChange={(e) => setDepForm({ ...depForm, dependencyType: e.target.value })}
                      >
                        <option value="Blocks">Blocks</option>
                        <option value="Blocked By">Blocked By</option>
                        <option value="Related">Related</option>
                      </select>
                      <select
                        className="tsk-select"
                        style={{ flex: 1, minWidth: '200px' }}
                        value={depForm.dependsOnTaskId}
                        onChange={(e) => setDepForm({ ...depForm, dependsOnTaskId: e.target.value })}
                      >
                        <option value="">-- Select Linked Task --</option>
                        {tasks
                          .filter((t) => String(t._id) !== String(selectedTask._id))
                          .map((t) => (
                            <option key={t._id} value={t._id}>
                              {t.taskId || ''}: {t.title} ({t.status})
                            </option>
                          ))}
                      </select>
                      <button
                        className="tsk-btn tsk-btn-sm tsk-btn-primary"
                        disabled={!depForm.dependsOnTaskId}
                        onClick={handleAddDependency}
                      >
                        + Add Dependency
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.75rem' }}>
                      {selectedTask.dependencies && selectedTask.dependencies.length > 0 ? (
                        selectedTask.dependencies.map((dep, idx) => {
                          const depId = dep.dependsOnTaskId?._id || dep.dependsOnTaskId;
                          return (
                            <div key={idx} className="tsk-dep-row">
                              <div>
                                <span className="tsk-type-pill" style={{ marginRight: '0.5rem' }}>{dep.dependencyType}</span>
                                <strong>{dep.dependsOnTaskId?.title || dep.taskTitle || 'Linked Task'}</strong>
                                <span style={{ marginLeft: '0.5rem', fontSize: '0.74rem', color: '#64748b' }}>
                                  ({dep.dependsOnTaskId?.status || dep.status || 'Active'})
                                </span>
                              </div>
                              <button className="tsk-action-btn danger" onClick={() => handleRemoveDependency(depId)}>
                                Remove
                              </button>
                            </div>
                          );
                        })
                      ) : (
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No task dependencies defined yet.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: COMMENTS & COLLABORATION */}
              {workspaceTab === 'comments' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tsk-detail-card">
                    <h3 className="tsk-detail-card-title">Discussion & Comments</h3>
                    {/* Add Comment Input */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <textarea
                        className="tsk-textarea"
                        placeholder="Write a comment or status update..."
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', color: '#64748b', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={commentInternal}
                            onChange={(e) => setCommentInternal(e.target.checked)}
                          />
                          Internal note (visible only to managers)
                        </label>
                        <button
                          className="tsk-btn tsk-btn-sm tsk-btn-primary"
                          disabled={!commentText.trim()}
                          onClick={handleAddComment}
                        >
                          Post Comment
                        </button>
                      </div>
                    </div>

                    {/* Comments List */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.8rem' }}>
                      {selectedTask.comments && selectedTask.comments.length > 0 ? (
                        selectedTask.comments.slice().reverse().map((c) => (
                          <div key={c.commentId} style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                              <strong style={{ fontSize: '0.8rem', color: '#0f172a' }}>{c.userName || 'User'}</strong>
                              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{formatDate(c.createdAt)}</span>
                            </div>
                            <p style={{ margin: 0, fontSize: '0.8rem', color: '#334155', lineHeight: '1.4' }}>
                              {c.content}
                            </p>
                            {c.isInternal && (
                              <span style={{ display: 'inline-block', marginTop: '0.3rem', fontSize: '0.68rem', background: '#fee2e2', color: '#b91c1c', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 700 }}>
                                INTERNAL NOTE
                              </span>
                            )}
                          </div>
                        ))
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>No comments yet. Be the first to comment.</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: DELIVERABLES & FILES */}
              {workspaceTab === 'deliverables' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tsk-detail-card">
                    <h3 className="tsk-detail-card-title">Required Deliverables</h3>
                    {selectedTask.deliverables && selectedTask.deliverables.length > 0 ? (
                      selectedTask.deliverables.map((deliv, idx) => (
                        <div key={idx} style={{ padding: '0.65rem', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <strong style={{ fontSize: '0.82rem', color: '#0f172a' }}>{deliv.title}</strong>
                            <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>{deliv.description}</p>
                          </div>
                          <span className={`tsk-badge ${deliv.status === 'Approved' ? 'tsk-status-completed' : 'tsk-status-todo'}`}>
                            {deliv.status || 'Pending'}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No specific deliverables specified.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 7: TIME TRACKING */}
              {workspaceTab === 'time' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tsk-detail-card">
                    <div className="tsk-detail-card-title">
                      <span>Logged Work: {selectedTask.totalLoggedHours || 0} hrs / {selectedTask.estimatedEffort || 0} hrs estimated</span>
                      <button
                        className="tsk-btn tsk-btn-sm tsk-btn-primary"
                        onClick={() => setTimeLogModal({ open: true, task: selectedTask, durationHours: '', workDate: new Date().toISOString().split('T')[0], description: '' })}
                      >
                        + Log Work
                      </button>
                    </div>

                    {/* Time Logs Table */}
                    {selectedTask.timeLogs && selectedTask.timeLogs.length > 0 ? (
                      <table className="tsk-table" style={{ marginTop: '0.5rem' }}>
                        <thead>
                          <tr>
                            <th>User</th>
                            <th>Date</th>
                            <th>Hours</th>
                            <th>Description</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedTask.timeLogs.map((l) => (
                            <tr key={l.logId}>
                              <td><strong>{l.userName || 'User'}</strong></td>
                              <td>{formatDate(l.workDate)}</td>
                              <td><strong>{l.durationHours} hrs</strong></td>
                              <td>{l.description || '—'}</td>
                              <td>
                                <button className="tsk-action-btn danger" onClick={() => handleDeleteTimeLog(l.logId)}>
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p style={{ margin: '0.5rem 0 0', color: '#64748b', fontSize: '0.8rem' }}>No work time logged yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 8: ACTIVITY HISTORY */}
              {workspaceTab === 'history' && (
                <div className="tsk-detail-card">
                  <h3 className="tsk-detail-card-title">Audit History</h3>
                  <div className="tsk-timeline" style={{ marginTop: '0.8rem' }}>
                    {selectedTask.history && selectedTask.history.length > 0 ? (
                      selectedTask.history.slice().reverse().map((h, idx) => (
                        <div key={idx} className="tsk-timeline-entry">
                          <span className="tsk-timeline-dot"></span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <strong style={{ color: '#0f172a' }}>{h.action}</strong>
                            <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{formatDate(h.timestamp)}</span>
                          </div>
                          <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                            By <strong>{h.performedByName || 'User'}</strong> • {h.note || 'No notes'}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>No history recorded yet.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 9: TASK ACTIONS */}
              {workspaceTab === 'actions' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="tsk-detail-card">
                    <h3 className="tsk-detail-card-title">Workflow State Transitions</h3>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
                      <button
                        className="tsk-action-btn primary"
                        onClick={() => setStatusModal({ open: true, task: selectedTask, targetStatus: 'In Progress', notes: '', blockedReason: '' })}
                      >
                        Start Task (In Progress)
                      </button>
                      <button
                        className="tsk-action-btn"
                        onClick={() => setReviewSubmitModal({ open: true, task: selectedTask, notes: '' })}
                      >
                        Submit for Review
                      </button>
                      <button
                        className="tsk-action-btn"
                        onClick={() => setReviewDecisionModal({ open: true, task: selectedTask, decision: 'Approved', notes: '' })}
                      >
                        Approve Task (Review)
                      </button>
                      <button
                        className="tsk-action-btn"
                        onClick={() => setReviewDecisionModal({ open: true, task: selectedTask, decision: 'Changes Requested', notes: '' })}
                      >
                        Request Changes
                      </button>
                      <button
                        className="tsk-action-btn danger"
                        onClick={() => setReviewDecisionModal({ open: true, task: selectedTask, decision: 'Rejected', notes: '' })}
                      >
                        Reject Task
                      </button>
                      <button
                        className="tsk-action-btn danger"
                        onClick={() => setEscalateModal({ open: true, task: selectedTask, level: 'L1', escalatedTo: '', reason: '' })}
                      >
                        Escalate Task
                      </button>
                      <button
                        className="tsk-action-btn primary"
                        onClick={() => setStatusModal({ open: true, task: selectedTask, targetStatus: 'Completed', notes: '', blockedReason: '' })}
                      >
                        Mark Completed
                      </button>
                      <button
                        className="tsk-action-btn"
                        onClick={() => setStatusModal({ open: true, task: selectedTask, targetStatus: 'Blocked', notes: '', blockedReason: 'Execution blocked' })}
                      >
                        Block Task
                      </button>
                      <button
                        className="tsk-action-btn"
                        onClick={() => setStatusModal({ open: true, task: selectedTask, targetStatus: 'To Do', notes: 'Reopened', blockedReason: '' })}
                      >
                        Reopen Task
                      </button>
                    </div>
                  </div>

                  <div className="tsk-detail-card">
                    <h3 className="tsk-detail-card-title">Management Operations</h3>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
                      <button className="tsk-action-btn" onClick={() => handleDuplicateTask(selectedTask)}>
                        Duplicate Task
                      </button>
                      <button className="tsk-action-btn" onClick={() => handleArchiveTask(selectedTask)}>
                        Archive Task
                      </button>
                      <button className="tsk-action-btn danger" onClick={() => setDeleteConfirmModal({ open: true, task: selectedTask, hard: false })}>
                        Delete Task
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setSelectedTask(null)}>
                Close Workspace
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: UPDATE STATUS ── */}
      {statusModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '440px' }}>
            <div className="tsk-modal-header">
              <h2>Update Task Status</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setStatusModal({ open: false, task: null, targetStatus: '', notes: '', blockedReason: '' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                Change status of <strong>{statusModal.task?.title}</strong> to:
              </p>
              <select
                className="tsk-select"
                value={statusModal.targetStatus}
                onChange={(e) => setStatusModal({ ...statusModal, targetStatus: e.target.value })}
                style={{ width: '100%' }}
              >
                <option value="To Do">To Do</option>
                <option value="In Progress">In Progress</option>
                <option value="In Review">In Review</option>
                <option value="Completed">Completed</option>
                <option value="Blocked">Blocked</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              {statusModal.targetStatus === 'Blocked' && (
                <div className="tsk-form-group">
                  <label>Blocked Reason</label>
                  <input
                    type="text"
                    className="tsk-input"
                    placeholder="Why is this task blocked?"
                    value={statusModal.blockedReason}
                    onChange={(e) => setStatusModal({ ...statusModal, blockedReason: e.target.value })}
                  />
                </div>
              )}

              <div className="tsk-form-group">
                <label>Notes (Optional)</label>
                <input
                  type="text"
                  className="tsk-input"
                  placeholder="Additional context for this status change..."
                  value={statusModal.notes}
                  onChange={(e) => setStatusModal({ ...statusModal, notes: e.target.value })}
                />
              </div>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setStatusModal({ open: false, task: null, targetStatus: '', notes: '', blockedReason: '' })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-primary" onClick={handleUpdateStatusConfirm}>
                Confirm Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: LOG WORK TIME ── */}
      {timeLogModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '440px' }}>
            <div className="tsk-modal-header">
              <h2>Log Work Duration</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setTimeLogModal({ open: false, task: null, durationHours: '', workDate: '', description: '' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <div className="tsk-form-group">
                <label>Duration in Hours <span className="req">*</span></label>
                <input
                  type="number"
                  className="tsk-input"
                  min="0.25"
                  step="0.25"
                  placeholder="e.g. 2.5"
                  value={timeLogModal.durationHours}
                  onChange={(e) => setTimeLogModal({ ...timeLogModal, durationHours: e.target.value })}
                />
              </div>
              <div className="tsk-form-group">
                <label>Work Date</label>
                <input
                  type="date"
                  className="tsk-input"
                  value={timeLogModal.workDate}
                  onChange={(e) => setTimeLogModal({ ...timeLogModal, workDate: e.target.value })}
                />
              </div>
              <div className="tsk-form-group">
                <label>Work Description</label>
                <input
                  type="text"
                  className="tsk-input"
                  placeholder="What was completed during this time?"
                  value={timeLogModal.description}
                  onChange={(e) => setTimeLogModal({ ...timeLogModal, description: e.target.value })}
                />
              </div>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setTimeLogModal({ open: false, task: null, durationHours: '', workDate: '', description: '' })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-primary" onClick={handleLogWorkConfirm}>
                Save Log
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: ADD SUBTASK ── */}
      {subtaskModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '460px' }}>
            <div className="tsk-modal-header">
              <h2>Add Subtask</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setSubtaskModal({ open: false, task: null, title: '', assignedTo: '', dueDate: '', weight: 1 })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <div className="tsk-form-group">
                <label>Subtask Title <span className="req">*</span></label>
                <input
                  type="text"
                  className="tsk-input"
                  placeholder="Specific sub-action"
                  value={subtaskModal.title}
                  onChange={(e) => setSubtaskModal({ ...subtaskModal, title: e.target.value })}
                />
              </div>
              <div className="tsk-form-group">
                <label>Assign To (Optional)</label>
                <select
                  className="tsk-select"
                  value={subtaskModal.assignedTo}
                  onChange={(e) => setSubtaskModal({ ...subtaskModal, assignedTo: e.target.value })}
                >
                  <option value="">-- Choose Member --</option>
                  {users.map((u) => (
                    <option key={u._id} value={u._id}>
                      {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="tsk-form-group">
                <label>Due Date</label>
                <input
                  type="date"
                  className="tsk-input"
                  value={subtaskModal.dueDate}
                  onChange={(e) => setSubtaskModal({ ...subtaskModal, dueDate: e.target.value })}
                />
              </div>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setSubtaskModal({ open: false, task: null, title: '', assignedTo: '', dueDate: '', weight: 1 })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-primary" onClick={handleAddSubtask}>
                Add Subtask
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: ADD CHECKLIST ITEM ── */}
      {checklistModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '420px' }}>
            <div className="tsk-modal-header">
              <h2>Add Checklist Item</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setChecklistModal({ open: false, task: null, text: '' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <div className="tsk-form-group">
                <label>Checklist Requirement <span className="req">*</span></label>
                <input
                  type="text"
                  className="tsk-input"
                  placeholder="e.g. Verify API payload format"
                  value={checklistModal.text}
                  onChange={(e) => setChecklistModal({ ...checklistModal, text: e.target.value })}
                />
              </div>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setChecklistModal({ open: false, task: null, text: '' })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-primary" onClick={handleAddChecklistItem}>
                Add Item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: SUBMIT FOR REVIEW ── */}
      {reviewSubmitModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '420px' }}>
            <div className="tsk-modal-header">
              <h2>Submit Task for Review</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setReviewSubmitModal({ open: false, task: null, notes: '' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                Submit <strong>{reviewSubmitModal.task?.title}</strong> for manager/reviewer approval.
              </p>
              <div className="tsk-form-group">
                <label>Submission Notes / Pull Request Links</label>
                <textarea
                  className="tsk-textarea"
                  placeholder="Provide context or instructions for the reviewer..."
                  value={reviewSubmitModal.notes}
                  onChange={(e) => setReviewSubmitModal({ ...reviewSubmitModal, notes: e.target.value })}
                />
              </div>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setReviewSubmitModal({ open: false, task: null, notes: '' })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-primary" onClick={handleSubmitForReview}>
                Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: REVIEW DECISION ── */}
      {reviewDecisionModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '420px' }}>
            <div className="tsk-modal-header">
              <h2>Review Decision</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setReviewDecisionModal({ open: false, task: null, decision: 'Approved', notes: '' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <div className="tsk-form-group">
                <label>Decision</label>
                <select
                  className="tsk-select"
                  value={reviewDecisionModal.decision}
                  onChange={(e) => setReviewDecisionModal({ ...reviewDecisionModal, decision: e.target.value })}
                >
                  <option value="Approved">Approve (Mark Completed)</option>
                  <option value="Changes Requested">Request Changes (Reopen to In Progress)</option>
                  <option value="Rejected">Reject Task (Mark Blocked)</option>
                </select>
              </div>
              <div className="tsk-form-group">
                <label>Review Notes & Feedback</label>
                <textarea
                  className="tsk-textarea"
                  placeholder="Enter feedback or change requirements..."
                  value={reviewDecisionModal.notes}
                  onChange={(e) => setReviewDecisionModal({ ...reviewDecisionModal, notes: e.target.value })}
                />
              </div>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setReviewDecisionModal({ open: false, task: null, decision: 'Approved', notes: '' })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-primary" onClick={handleReviewDecision}>
                Record Decision
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: BULK STATUS UPDATE ── */}
      {bulkStatusModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '400px' }}>
            <div className="tsk-modal-header">
              <h2>Bulk Status Update</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setBulkStatusModal({ open: false, status: 'In Progress' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                Set status for <strong>{selectedIds.length}</strong> selected tasks:
              </p>
              <select
                className="tsk-select"
                value={bulkStatusModal.status}
                onChange={(e) => setBulkStatusModal({ ...bulkStatusModal, status: e.target.value })}
                style={{ width: '100%' }}
              >
                <option value="To Do">To Do</option>
                <option value="In Progress">In Progress</option>
                <option value="In Review">In Review</option>
                <option value="Completed">Completed</option>
                <option value="Blocked">Blocked</option>
              </select>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setBulkStatusModal({ open: false, status: 'In Progress' })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-primary" onClick={handleBulkStatus}>
                Apply to All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: BULK PRIORITY UPDATE ── */}
      {bulkPriorityModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '400px' }}>
            <div className="tsk-modal-header">
              <h2>Bulk Priority Update</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setBulkPriorityModal({ open: false, priority: 'High' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                Set priority for <strong>{selectedIds.length}</strong> selected tasks:
              </p>
              <select
                className="tsk-select"
                value={bulkPriorityModal.priority}
                onChange={(e) => setBulkPriorityModal({ ...bulkPriorityModal, priority: e.target.value })}
                style={{ width: '100%' }}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setBulkPriorityModal({ open: false, priority: 'High' })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-primary" onClick={handleBulkPriority}>
                Apply to All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: BULK REASSIGN ── */}
      {bulkReassignModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '420px' }}>
            <div className="tsk-modal-header">
              <h2>Bulk Reassign Tasks</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setBulkReassignModal({ open: false, assigneeId: '' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                Reassign <strong>{selectedIds.length}</strong> selected tasks to:
              </p>
              <select
                className="tsk-select"
                value={bulkReassignModal.assigneeId}
                onChange={(e) => setBulkReassignModal({ ...bulkReassignModal, assigneeId: e.target.value })}
                style={{ width: '100%' }}
              >
                <option value="">-- Choose Employee --</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>
                    {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name} ({u.department || 'Employee'})
                  </option>
                ))}
              </select>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setBulkReassignModal({ open: false, assigneeId: '' })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-primary" onClick={handleBulkReassign}>
                Reassign All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: ESCALATE TASK ── */}
      {escalateModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '440px' }}>
            <div className="tsk-modal-header">
              <h2>Escalate Task</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setEscalateModal({ open: false, task: null, level: 'L1', escalatedTo: '', reason: '' })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <div className="tsk-form-group">
                <label>Escalation Level</label>
                <select
                  className="tsk-select"
                  value={escalateModal.level}
                  onChange={(e) => setEscalateModal({ ...escalateModal, level: e.target.value })}
                >
                  <option value="L1">L1 — Team Lead / Supervisor</option>
                  <option value="L2">L2 — Department Head / HR</option>
                  <option value="L3">L3 — Executive / Admin Escalation</option>
                </select>
              </div>
              <div className="tsk-form-group">
                <label>Escalate To (Manager / Admin)</label>
                <select
                  className="tsk-select"
                  value={escalateModal.escalatedTo}
                  onChange={(e) => setEscalateModal({ ...escalateModal, escalatedTo: e.target.value })}
                >
                  <option value="">-- Optional Recipient --</option>
                  {users.map((u) => (
                    <option key={u._id} value={u._id}>
                      {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.name || u.email} ({u.department || 'Staff'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="tsk-form-group">
                <label>Escalation Reason <span className="req">*</span></label>
                <textarea
                  className="tsk-textarea"
                  placeholder="Describe blocker, SLA breach, or urgent escalation context..."
                  value={escalateModal.reason}
                  onChange={(e) => setEscalateModal({ ...escalateModal, reason: e.target.value })}
                />
              </div>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setEscalateModal({ open: false, task: null, level: 'L1', escalatedTo: '', reason: '' })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-danger" onClick={handleEscalateSubmit}>
                Confirm Escalation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-MODAL: DELETE CONFIRMATION ── */}
      {deleteConfirmModal.open && (
        <div className="tsk-modal-overlay">
          <div className="tsk-modal" style={{ maxWidth: '400px' }}>
            <div className="tsk-modal-header">
              <h2>Delete Task</h2>
              <button className="tsk-btn tsk-btn-icon" onClick={() => setDeleteConfirmModal({ open: false, task: null, hard: false })}>
                <Icons.Close />
              </button>
            </div>
            <div className="tsk-modal-body">
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                Are you sure you want to permanently delete <strong>{deleteConfirmModal.task?.title}</strong>? This action cannot be undone.
              </p>
            </div>
            <div className="tsk-modal-footer">
              <button className="tsk-btn tsk-btn-secondary" onClick={() => setDeleteConfirmModal({ open: false, task: null, hard: false })}>
                Cancel
              </button>
              <button className="tsk-btn tsk-btn-danger" onClick={handleDeleteTaskConfirm}>
                Confirm Delete
              </button>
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
