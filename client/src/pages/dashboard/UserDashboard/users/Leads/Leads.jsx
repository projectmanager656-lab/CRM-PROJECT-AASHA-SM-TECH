import React, { useState, useEffect, useContext, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import apiClient from '../../../../../services/apiClient';
import { AppContext } from '../../../../../context/AppContext';
import UserLayout from '../components/UserLayout';
import LeadDetailDrawer from './LeadDetailDrawer';
import LeadFormModal from './LeadFormModal';
import LeadsAIAssistant from './LeadsAIAssistant';
import './Leads.css';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const formatDate = (val) =>
  val
    ? new Date(val).toLocaleDateString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    : '—';

const timeAgo = (date) => {
  if (!date) return '—';
  const seconds = Math.floor((new Date() - new Date(date)) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return formatDate(date);
};

const formatFollowUp = (val) => {
  if (!val) return 'None';
  return new Date(val).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const STAGES = [
  { key: 'New', label: 'NEW', color: '#0284c7' },
  { key: 'Contacted', label: 'CONTACTED', color: '#3b82f6' },
  { key: 'Qualified', label: 'QUALIFIED', color: '#8b5cf6' },
  { key: 'Meeting', label: 'MEETING', color: '#f59e0b' },
  { key: 'Proposal', label: 'PROPOSAL', color: '#6366f1' },
  { key: 'Negotiation', label: 'NEGOTIATION', color: '#ec4899' },
  { key: 'Won', label: 'WON', color: '#10b981' },
  { key: 'Lost', label: 'LOST', color: '#ef4444' },
];

export default function Leads({
  isEmbedded = false,
  initialOpenAI = false,
  initialViewMode = 'unified',
  defaultOwnerFilter = 'all',
  hideHeaderTitle = false,
  onNavigateTab = null,
} = {}) {
  const { user, can } = useContext(AppContext);
  const location = useLocation();
  const navigate = useNavigate();

  const isPrivilegedRole = ['admin', 'super_admin'].includes(String(user?.role || '').toLowerCase());
  const canLeadAction = (action) => {
    if (!isPrivilegedRole) return true;
    return !can || can('crm', 'leads', action);
  };

  const [leads, setLeads] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // View mode: 'unified' (Pipeline + Table below), 'kanban', or 'table'
  const [viewMode, setViewMode] = useState(initialViewMode || 'unified');

  // Filters & Search
  const queryParams = new URLSearchParams(location.search);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(queryParams.get('status') || 'all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState(defaultOwnerFilter || 'all');
  const [dateRangeFilter, setDateRangeFilter] = useState('all');

  // AI Assistant Toggle State
  const [showAIAssistant, setShowAIAssistant] = useState(
    Boolean(
      initialOpenAI ||
      queryParams.get('ai') === 'true' ||
      queryParams.get('tab') === 'recommendations' ||
      queryParams.get('tab') === 'assistant'
    )
  );

  // Selected Lead for Drawer
  const [selectedLeadId, setSelectedLeadId] = useState(queryParams.get('id') || queryParams.get('leadId') || null);

  useEffect(() => {
    const qp = new URLSearchParams(location.search);
    const targetLeadId = qp.get('id') || qp.get('leadId');
    if (targetLeadId) setSelectedLeadId(targetLeadId);
  }, [location.search]);
  const [drawerTab, setDrawerTab] = useState('overview');
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);

  // Active 3-dot dropdown menu
  const [openMenuLeadId, setOpenMenuLeadId] = useState(null);

  // Drag and Drop State
  const [draggedLeadId, setDraggedLeadId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);

  // Bulk Selection State
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStage, setBulkStage] = useState('');
  const [bulkPriority, setBulkPriority] = useState('');
  const [bulkOwner, setBulkOwner] = useState('');

  // Table Sorting & Pagination
  const [sortField, setSortField] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Import Modal State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // Load Employees for assignment & filter
  useEffect(() => {
    apiClient
      .get('/bd/employees')
      .then((res) => {
        if (res.data?.success) {
          setEmployees(Array.isArray(res.data.data) ? res.data.data : []);
        }
      })
      .catch(() => { });
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter && statusFilter !== 'all') params.status = statusFilter;
      if (priorityFilter && priorityFilter !== 'all') params.priority = priorityFilter;
      if (sourceFilter && sourceFilter !== 'all') params.source = sourceFilter;
      if (ownerFilter && ownerFilter !== 'all') params.owner = ownerFilter;
      if (dateRangeFilter && dateRangeFilter !== 'all') params.dateRange = dateRangeFilter;
      if (search) params.search = search;

      const [resLeads, resMetrics] = await Promise.all([
        apiClient.get('/bd/leads', { params }),
        apiClient.get('/bd/dashboard/metrics').catch(() => ({ data: { data: null } })),
      ]);

      const leadsList = Array.isArray(resLeads.data?.data) ? resLeads.data.data : [];
      setLeads(leadsList);
      if (resMetrics.data?.data) {
        setMetrics(resMetrics.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load leads from database');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (defaultOwnerFilter) setOwnerFilter(defaultOwnerFilter);
  }, [defaultOwnerFilter]);

  useEffect(() => {
    if (initialViewMode) setViewMode(initialViewMode);
  }, [initialViewMode]);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const s = query.get('status');
    const id = query.get('id');
    if (s) setStatusFilter(s);
    if (id) setSelectedLeadId(id);
  }, [location.search]);

  useEffect(() => {
    const timer = setTimeout(loadData, 200);
    return () => clearTimeout(timer);
  }, [search, statusFilter, priorityFilter, sourceFilter, ownerFilter, dateRangeFilter]);

  // Close card 3-dot menu on outside click
  useEffect(() => {
    const handleOutsideClick = () => setOpenMenuLeadId(null);
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, []);

  // Drag and drop handlers
  const handleDragStart = (e, leadId) => {
    e.dataTransfer.setData('text/plain', leadId);
    setDraggedLeadId(leadId);
  };

  const handleDragEnd = () => {
    setDraggedLeadId(null);
    setDragOverStage(null);
  };

  const handleDrop = async (e, targetStage) => {
    e.preventDefault();
    setDragOverStage(null);
    const leadId = e.dataTransfer.getData('text/plain') || draggedLeadId;
    if (!leadId) return;

    const currentLead = leads.find((l) => l._id === leadId);
    if (!currentLead || currentLead.status === targetStage) return;

    // Optimistic UI update
    const previousLeads = [...leads];
    setLeads((prev) =>
      prev.map((l) => (l._id === leadId ? { ...l, status: targetStage } : l))
    );

    try {
      await apiClient.put(`/bd/leads/${leadId}`, { status: targetStage });
    } catch (err) {
      // Revert if failed
      setLeads(previousLeads);
      alert(err.response?.data?.message || 'Failed to update pipeline stage');
    }
  };

  const handleEdit = (lead, e) => {
    if (e) e.stopPropagation();
    setEditingLead(lead);
    setIsFormModalOpen(true);
    setOpenMenuLeadId(null);
  };

  const handleMoveStage = async (leadId, newStage, e) => {
    if (e) e.stopPropagation();
    setOpenMenuLeadId(null);
    try {
      await apiClient.put(`/bd/leads/${leadId}`, { status: newStage });
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to move stage');
    }
  };

  const handleDelete = async (leadId, e) => {
    if (e) e.stopPropagation();
    setOpenMenuLeadId(null);
    if (!window.confirm('Are you sure you want to archive/delete this lead?')) return;
    try {
      await apiClient.delete(`/bd/leads/${leadId}`);
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete lead');
    }
  };

  // Export filtered leads to CSV
  const handleExportCSV = () => {
    if (!leads.length) return alert('No leads to export');

    const headers = [
      'Lead Code',
      'Company',
      'Contact Person',
      'Email',
      'Phone',
      'Stage',
      'Priority',
      'Value (INR)',
      'Source',
      'Owner',
      'Created Date',
    ];

    const rows = leads.map((l) => [
      `"${l.leadCode || ''}"`,
      `"${(l.company || l.name || '').replace(/"/g, '""')}"`,
      `"${(l.contactPerson || l.name || '').replace(/"/g, '""')}"`,
      `"${l.email || ''}"`,
      `"${l.phone || ''}"`,
      `"${l.status || ''}"`,
      `"${l.priority || ''}"`,
      `"${l.estimatedValue || 0}"`,
      `"${l.source || ''}"`,
      `"${l.owner ? `${l.owner.firstName || ''} ${l.owner.lastName || ''}`.trim() : ''}"`,
      `"${formatDate(l.createdAt)}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `leads_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Bulk Actions
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(leads.map((l) => l._id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (leadId) => {
    setSelectedIds((prev) =>
      prev.includes(leadId) ? prev.filter((id) => id !== leadId) : [...prev, leadId]
    );
  };

  const handleBulkStageChange = async () => {
    if (!bulkStage || !selectedIds.length) return;
    try {
      await apiClient.patch('/bd/leads/bulk', { ids: selectedIds, action: 'stage', status: bulkStage });
      setSelectedIds([]);
      setBulkStage('');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Error performing bulk stage update');
    }
  };

  const handleBulkPriorityChange = async () => {
    if (!bulkPriority || !selectedIds.length) return;
    try {
      await apiClient.patch('/bd/leads/bulk', { ids: selectedIds, action: 'priority', priority: bulkPriority });
      setSelectedIds([]);
      setBulkPriority('');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Error performing bulk priority update');
    }
  };

  const handleBulkOwnerChange = async () => {
    if (!bulkOwner || !selectedIds.length) return;
    try {
      if (bulkOwner === '__unassign__') {
        await apiClient.patch('/bd/leads/bulk', {
          ids: selectedIds,
          action: 'unassign',
          reason: 'Bulk moved to Unassigned Admin Queue',
        });
      } else {
        await apiClient.patch('/bd/leads/bulk', {
          ids: selectedIds,
          action: 'assign',
          assigneeId: bulkOwner,
          reason: 'Bulk re-assignment from pipeline workspace',
        });
      }
      setSelectedIds([]);
      setBulkOwner('');
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Error performing bulk owner assignment');
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Are you sure you want to archive/delete ${selectedIds.length} selected leads?`)) return;
    try {
      await apiClient.patch('/bd/leads/bulk', { ids: selectedIds, action: 'delete' });
      setSelectedIds([]);
      loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Error deleting selected leads');
    }
  };

  // CSV Import parser
  const handleImportCSV = async (e) => {
    e.preventDefault();
    if (!importFile) return alert('Please select a CSV file');

    setImporting(true);
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = async ({ target }) => {
      try {
        const text = target.result;
        const lines = text.split(/\r?\n/).filter(Boolean);
        if (lines.length <= 1) throw new Error('CSV is empty or missing data rows');

        const headerLine = lines[0].toLowerCase();
        const headers = headerLine.split(',').map((h) => h.trim().replace(/^"|"$/g, ''));

        let createdCount = 0;
        let skippedCount = 0;

        for (let i = 1; i < lines.length; i++) {
          const row = lines[i].split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
          if (!row.length || !row[0]) continue;

          const leadObj = {};
          headers.forEach((h, idx) => {
            if (h.includes('name') || h === 'contact') leadObj.name = row[idx];
            else if (h.includes('company')) leadObj.company = row[idx];
            else if (h.includes('email')) leadObj.email = row[idx];
            else if (h.includes('phone')) leadObj.phone = row[idx];
            else if (h.includes('value')) leadObj.estimatedValue = Number(row[idx]) || 0;
            else if (h.includes('source')) leadObj.source = row[idx];
            else if (h.includes('priority')) leadObj.priority = row[idx];
            else if (h.includes('requirement')) leadObj.requirement = row[idx];
          });

          if (leadObj.name || leadObj.company) {
            try {
              await apiClient.post('/bd/leads', leadObj);
              createdCount++;
            } catch (postErr) {
              skippedCount++;
            }
          }
        }

        setImportResult({ created: createdCount, skipped: skippedCount });
        loadData();
      } catch (err) {
        alert(err.message || 'Failed to parse CSV file');
      } finally {
        setImporting(false);
      }
    };
    reader.readAsText(importFile);
  };

  // Derived metrics for KPI cards
  const totalLeadsCount = metrics?.kpis?.totalLeads ?? leads.length;
  const newLeadsCount = metrics?.kpis?.newLeads ?? leads.filter((l) => l.status === 'New').length;
  const meetingsTodayCount = metrics?.kpis?.meetingsToday ?? 0;
  const pipelineValue = metrics?.kpis?.pipelineValue ?? leads
    .filter((l) => !['Lost', 'Won', 'Converted'].includes(l.status))
    .reduce((acc, l) => acc + (Number(l.estimatedValue) || 0), 0);
  const wonDealsCount = metrics?.kpis?.wonDeals ?? leads.filter((l) => l.status === 'Won').length;
  const conversionRate = metrics?.kpis?.conversionRate ?? (
    totalLeadsCount > 0 ? ((wonDealsCount / totalLeadsCount) * 100).toFixed(1) : 0
  );

  // Sorted and Paginated leads for Table
  const sortedLeads = useMemo(() => {
    return [...leads].sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'company') {
        aVal = a.company || a.name || '';
        bVal = b.company || b.name || '';
      } else if (sortField === 'value') {
        aVal = Number(a.estimatedValue) || 0;
        bVal = Number(b.estimatedValue) || 0;
      } else if (sortField === 'createdAt') {
        aVal = new Date(a.createdAt).getTime();
        bVal = new Date(b.createdAt).getTime();
      }

      if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });
  }, [leads, sortField, sortOrder]);

  const totalPages = Math.ceil(sortedLeads.length / pageSize) || 1;
  const paginatedLeads = sortedLeads.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const content = (
    <div className="leads-workspace">
      {/* ── HEADER ── */}
      <div className="leads-header-bar">
        {!hideHeaderTitle && (
          <div>
            <h1 className="leads-header-title">Leads &amp; Sales</h1>
            <p className="leads-header-sub">
              Manage your complete sales lifecycle from lead to client.
            </p>
          </div>
        )}
        <div className="leads-header-actions" style={hideHeaderTitle ? { marginLeft: 'auto' } : undefined}>
          {canLeadAction('create') && (
            <button
              type="button"
              className="leads-btn-action"
              onClick={() => {
                setImportResult(null);
                setIsImportModalOpen(true);
              }}
            >
              <span>📥</span> Import Leads
            </button>
          )}
          {canLeadAction('export') && (
            <button
              type="button"
              className="leads-btn-action"
              onClick={handleExportCSV}
            >
              <span>📤</span> Export CSV
            </button>
          )}
          <button
            type="button"
            className="leads-btn-action"
            style={{
              background: showAIAssistant ? '#eef2ff' : '#ffffff',
              color: showAIAssistant ? '#4338ca' : '#334155',
              borderColor: showAIAssistant ? '#818cf8' : '#cbd5e1',
              fontWeight: 700,
            }}
            onClick={() => setShowAIAssistant((prev) => !prev)}
            title="Toggle AI Lead Recommendations & Chat Panel"
          >
            <span>✨</span> {showAIAssistant ? 'Close AI Panel' : 'AI Assistant'}
          </button>
          {canLeadAction('create') && (
            <button
              type="button"
              className="leads-btn-primary"
              onClick={() => {
                setEditingLead(null);
                setIsFormModalOpen(true);
              }}
            >
              <span>+</span> New Lead
            </button>
          )}
        </div>
      </div>

      {/* ── KPI SUMMARY (Compact Single Row) ── */}
      <div className="leads-kpi-row">
        <div
          className={`leads-kpi-item ${statusFilter === 'all' ? 'active-kpi' : ''}`}
          onClick={() => {
            setStatusFilter('all');
            setPriorityFilter('all');
            setSourceFilter('all');
            setOwnerFilter('all');
            setDateRangeFilter('all');
            setSearch('');
          }}
          title="Click to view all leads"
        >
          <div className="leads-kpi-top">
            <span className="leads-kpi-label">Total Leads</span>
            <span className="leads-kpi-icon">👥</span>
          </div>
          <div className="leads-kpi-bottom">
            <span className="leads-kpi-number">{totalLeadsCount}</span>
            <span className="leads-kpi-hint">All records</span>
          </div>
        </div>

        <div
          className={`leads-kpi-item ${statusFilter === 'New' ? 'active-kpi' : ''}`}
          onClick={() => setStatusFilter('New')}
          title="Click to filter new inquiries"
        >
          <div className="leads-kpi-top">
            <span className="leads-kpi-label">New Leads</span>
            <span className="leads-kpi-icon">⚡</span>
          </div>
          <div className="leads-kpi-bottom">
            <span className="leads-kpi-number" style={{ color: '#0284c7' }}>{newLeadsCount}</span>
            <span className="leads-kpi-hint">Stage 1</span>
          </div>
        </div>

        <div
          className="leads-kpi-item"
          onClick={() => onNavigateTab ? onNavigateTab('follow-ups') : navigate('/dashboard/business-development?tab=meetings')}
          title="Click to view scheduled meetings & follow-ups"
        >
          <div className="leads-kpi-top">
            <span className="leads-kpi-label">Meetings Today</span>
            <span className="leads-kpi-icon">📅</span>
          </div>
          <div className="leads-kpi-bottom">
            <span className="leads-kpi-number" style={{ color: '#d97706' }}>{meetingsTodayCount}</span>
            <span className="leads-kpi-hint">Calendar</span>
          </div>
        </div>

        <div
          className="leads-kpi-item"
          onClick={() => {
            setStatusFilter('all');
            setViewMode('unified');
          }}
          title="Click to view active opportunities"
        >
          <div className="leads-kpi-top">
            <span className="leads-kpi-label">Open Pipeline</span>
            <span className="leads-kpi-icon">💰</span>
          </div>
          <div className="leads-kpi-bottom">
            <span className="leads-kpi-number" style={{ color: '#7c3aed' }}>{formatINR(pipelineValue)}</span>
            <span className="leads-kpi-hint">In progress</span>
          </div>
        </div>

        <div
          className={`leads-kpi-item ${statusFilter === 'Won' ? 'active-kpi' : ''}`}
          onClick={() => setStatusFilter('Won')}
          title="Click to filter closed won deals"
        >
          <div className="leads-kpi-top">
            <span className="leads-kpi-label">Won Deals</span>
            <span className="leads-kpi-icon">🏆</span>
          </div>
          <div className="leads-kpi-bottom">
            <span className="leads-kpi-number" style={{ color: '#059669' }}>{wonDealsCount}</span>
            <span className="leads-kpi-hint">Converted</span>
          </div>
        </div>

        <div
          className="leads-kpi-item"
          onClick={() => onNavigateTab ? onNavigateTab('reports') : navigate('/dashboard/business-development?tab=reports')}
          title="Click to view full conversion analytics"
        >
          <div className="leads-kpi-top">
            <span className="leads-kpi-label">Conversion Rate</span>
            <span className="leads-kpi-icon">📈</span>
          </div>
          <div className="leads-kpi-bottom">
            <span className="leads-kpi-number" style={{ color: '#0284c7' }}>{conversionRate}%</span>
            <span className="leads-kpi-hint">Won / Total</span>
          </div>
        </div>
      </div>

      {/* ── Contextual AI Assistant & Recommendations ── */}
      {showAIAssistant && (
        <LeadsAIAssistant
          leads={leads}
          onSelectLead={(id) => {
            setSelectedLeadId(id);
            setDrawerTab('overview');
          }}
          onClose={() => setShowAIAssistant(false)}
        />
      )}

      {/* ── GLOBAL FILTER TOOLBAR ── */}
      <div className="leads-toolbar">
        <div className="leads-toolbar-left">
          <div className="leads-search-box">
            <span className="leads-search-icon">🔍</span>
            <input
              type="text"
              className="leads-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, contact, phone, email, lead code..."
            />
          </div>

          <select
            className="leads-select-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Stage: All Stages</option>
            {STAGES.map((stg) => (
              <option key={stg.key} value={stg.key}>
                {stg.label}
              </option>
            ))}
          </select>

          <select
            className="leads-select-filter"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="all">Priority: All</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Urgent">Urgent</option>
          </select>

          <select
            className="leads-select-filter"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
          >
            <option value="all">Source: All</option>
            <option value="Website">Website</option>
            <option value="Referral">Referral</option>
            <option value="LinkedIn">LinkedIn</option>
            <option value="Cold Call">Cold Outreach</option>
            <option value="Google">Google Search</option>
            <option value="Direct">Direct Contact</option>
          </select>

          <select
            className="leads-select-filter"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
          >
            <option value="all">Owner: All</option>
            <option value="unassigned">Unassigned (Admin Queue)</option>
            {employees.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.firstName} {emp.lastName}
              </option>
            ))}
          </select>

          <select
            className="leads-select-filter"
            value={dateRangeFilter}
            onChange={(e) => setDateRangeFilter(e.target.value)}
          >
            <option value="all">Date Range: All Time</option>
            <option value="today">Today</option>
            <option value="this_week">This Week</option>
            <option value="this_month">This Month</option>
            <option value="this_quarter">This Quarter</option>
          </select>

          {(statusFilter !== 'all' || priorityFilter !== 'all' || sourceFilter !== 'all' || ownerFilter !== 'all' || dateRangeFilter !== 'all' || search) && (
            <button
              type="button"
              className="leads-clear-btn"
              onClick={() => {
                setStatusFilter('all');
                setPriorityFilter('all');
                setSourceFilter('all');
                setOwnerFilter('all');
                setDateRangeFilter('all');
                setSearch('');
              }}
            >
              Clear Filters
            </button>
          )}
        </div>

        <div className="leads-view-toggle">
          <button
            type="button"
            className={`leads-toggle-btn ${viewMode === 'unified' ? 'active' : ''}`}
            onClick={() => setViewMode('unified')}
            title="Display both Pipeline Board and Leads List Table"
          >
            <span>⚡</span> Unified
          </button>
          <button
            type="button"
            className={`leads-toggle-btn ${viewMode === 'kanban' ? 'active' : ''}`}
            onClick={() => setViewMode('kanban')}
            title="Pipeline Board Only"
          >
            <span>📊</span> Pipeline
          </button>
          <button
            type="button"
            className={`leads-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => setViewMode('table')}
            title="Leads List Table Only"
          >
            <span>📋</span> Table
          </button>
        </div>
      </div>

      {/* ── Bulk Actions Floating / Top Bar ── */}
      {selectedIds.length > 0 && (
        <div className="leads-bulk-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span style={{ fontWeight: 700, fontSize: '0.82rem' }}>
              ✓ {selectedIds.length} {selectedIds.length === 1 ? 'lead' : 'leads'} selected
            </span>
            <button
              type="button"
              className="leads-bulk-btn"
              onClick={() => setSelectedIds([])}
            >
              Deselect All
            </button>
          </div>

          <div className="leads-bulk-actions">
            <select
              className="leads-bulk-select"
              value={bulkStage}
              onChange={(e) => setBulkStage(e.target.value)}
            >
              <option value="">Move Stage...</option>
              {STAGES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="leads-bulk-btn"
              disabled={!bulkStage}
              onClick={handleBulkStageChange}
            >
              Apply Stage
            </button>

            <select
              className="leads-bulk-select"
              value={bulkPriority}
              onChange={(e) => setBulkPriority(e.target.value)}
            >
              <option value="">Set Priority...</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
            <button
              type="button"
              className="leads-bulk-btn"
              disabled={!bulkPriority}
              onClick={handleBulkPriorityChange}
            >
              Apply Priority
            </button>

            {canLeadAction('assign') && (
              <>
                <select
                  className="leads-bulk-select"
                  value={bulkOwner}
                  onChange={(e) => setBulkOwner(e.target.value)}
                >
                  <option value="">Assign / Unassign...</option>
                  <option value="__unassign__">Move to Unassigned Queue</option>
                  {employees.map((emp) => (
                    <option key={emp._id} value={emp._id}>
                      {emp.firstName} {emp.lastName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="leads-bulk-btn"
                  disabled={!bulkOwner}
                  onClick={handleBulkOwnerChange}
                >
                  Apply Owner
                </button>
              </>
            )}

            <button
              type="button"
              className="leads-bulk-btn danger"
              onClick={handleBulkDelete}
            >
              Archive / Delete
            </button>
          </div>
        </div>
      )}

      {error && (
        <div style={{ background: '#fef2f2', color: '#dc2626', padding: '0.75rem 1rem', borderRadius: '8px', fontSize: '0.85rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b', fontSize: '0.85rem' }}>
          Loading live CRM data from MongoDB Atlas…
        </div>
      ) : (
        <>
          {/* ── SALES PIPELINE (KANBAN) ── */}
          {(viewMode === 'unified' || viewMode === 'kanban') && (
            <div className="leads-pipeline-section">
              <div className="leads-section-header">
                <span className="leads-section-title">
                  <span>📊</span> Sales Pipeline ({leads.length} leads in active workflow)
                </span>
                <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                  Drag cards across stages to update status
                </span>
              </div>

              <div className="leads-pipeline-board">
                {STAGES.map((stg) => {
                  const colLeads = leads.filter((l) => {
                    if (stg.key === 'Proposal') {
                      return l.status === 'Proposal' || l.status === 'Quotation';
                    }
                    return l.status === stg.key;
                  });
                  const colValue = colLeads.reduce((acc, l) => acc + (Number(l.estimatedValue) || 0), 0);
                  const isColumnOver = dragOverStage === stg.key;

                  return (
                    <div
                      key={stg.key}
                      className={`leads-pipeline-col ${isColumnOver ? 'drag-over' : ''}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverStage !== stg.key) setDragOverStage(stg.key);
                      }}
                      onDragLeave={() => {
                        if (dragOverStage === stg.key) setDragOverStage(null);
                      }}
                      onDrop={(e) => handleDrop(e, stg.key)}
                    >
                      <div className="leads-pipeline-col-header">
                        <div className="leads-col-header-top">
                          <span className="leads-pipeline-col-title">
                            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: stg.color }} />
                            {stg.label}
                          </span>
                          <span className="leads-col-badge">{colLeads.length}</span>
                        </div>
                        <div className="leads-col-val">
                          {formatINR(colValue)}
                        </div>
                      </div>

                      <div className="leads-pipeline-cards">
                        {colLeads.length === 0 ? (
                          <div className="leads-empty-stage">
                            <span className="leads-empty-stage-text">No records</span>
                          </div>
                        ) : (
                          colLeads.map((lead) => {
                            const isMenuOpen = openMenuLeadId === lead._id;

                            return (
                              <div
                                key={lead._id}
                                className={`leads-card ${draggedLeadId === lead._id ? 'dragging' : ''}`}
                                draggable={true}
                                onDragStart={(e) => handleDragStart(e, lead._id)}
                                onDragEnd={handleDragEnd}
                                onClick={() => {
                                  setSelectedLeadId(lead._id);
                                  setDrawerTab('overview');
                                }}
                              >
                                <div className="leads-card-header">
                                  <div className="leads-card-title-wrap">
                                    <h4 className="leads-card-company" title={lead.company || lead.name}>
                                      {lead.company || lead.name}
                                    </h4>
                                    <div className="leads-card-subline">
                                      <span className="leads-card-person">
                                        {lead.contactPerson || lead.name}
                                      </span>
                                      {lead.source && (
                                        <span className="leads-card-source-badge">
                                          {lead.source}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    className="leads-card-menu-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenMenuLeadId(isMenuOpen ? null : lead._id);
                                    }}
                                    title="Quick Actions"
                                  >
                                    ⋮
                                  </button>

                                  {/* 3-Dot Action Dropdown Menu */}
                                  {isMenuOpen && (
                                    <div
                                      className="leads-card-dropdown"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        className="leads-dropdown-item"
                                        onClick={() => {
                                          setSelectedLeadId(lead._id);
                                          setDrawerTab('overview');
                                          setOpenMenuLeadId(null);
                                        }}
                                      >
                                        <span>👁️</span> View Details
                                      </button>
                                      <button
                                        type="button"
                                        className="leads-dropdown-item"
                                        onClick={(e) => handleEdit(lead, e)}
                                      >
                                        <span>✏️</span> Edit Lead
                                      </button>
                                      <button
                                        type="button"
                                        className="leads-dropdown-item"
                                        onClick={() => {
                                          setSelectedLeadId(lead._id);
                                          setDrawerTab('assignment');
                                          setOpenMenuLeadId(null);
                                        }}
                                      >
                                        <span>👤</span> Assign / Reassign
                                      </button>
                                      <div className="leads-dropdown-divider" />
                                      <div className="leads-dropdown-section-title">Move Stage &rarr;</div>
                                      <div className="leads-dropdown-stage-grid">
                                        {STAGES.filter((s) => s.key !== lead.status).map((stg) => (
                                          <button
                                            key={stg.key}
                                            type="button"
                                            className="leads-dropdown-stage-pill"
                                            onClick={(e) => handleMoveStage(lead._id, stg.key, e)}
                                          >
                                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: stg.color, display: 'inline-block', marginRight: '4px' }} />
                                            {stg.key}
                                          </button>
                                        ))}
                                      </div>
                                      <div className="leads-dropdown-divider" />
                                      <button
                                        type="button"
                                        className="leads-dropdown-item"
                                        onClick={() => {
                                          setSelectedLeadId(lead._id);
                                          setDrawerTab('activities');
                                          setOpenMenuLeadId(null);
                                        }}
                                      >
                                        <span>📞</span> Log Activity
                                      </button>
                                      <button
                                        type="button"
                                        className="leads-dropdown-item"
                                        onClick={() => {
                                          setSelectedLeadId(lead._id);
                                          setDrawerTab('meetings');
                                          setOpenMenuLeadId(null);
                                        }}
                                      >
                                        <span>📅</span> Schedule Meeting
                                      </button>
                                      <button
                                        type="button"
                                        className="leads-dropdown-item"
                                        onClick={() => {
                                          setSelectedLeadId(lead._id);
                                          setDrawerTab('activities');
                                          setOpenMenuLeadId(null);
                                        }}
                                      >
                                        <span>⏰</span> Add Follow-up
                                      </button>
                                      <div className="leads-dropdown-divider" />
                                      <button
                                        type="button"
                                        className="leads-dropdown-item"
                                        style={{ color: '#059669' }}
                                        onClick={() => {
                                          setSelectedLeadId(lead._id);
                                          setDrawerTab('won-lost');
                                          setOpenMenuLeadId(null);
                                        }}
                                      >
                                        <span>🏆</span> Convert / Won
                                      </button>
                                      <button
                                        type="button"
                                        className="leads-dropdown-item"
                                        style={{ color: '#dc2626' }}
                                        onClick={() => {
                                          setSelectedLeadId(lead._id);
                                          setDrawerTab('won-lost');
                                          setOpenMenuLeadId(null);
                                        }}
                                      >
                                        <span>❌</span> Mark Lost
                                      </button>
                                      <div className="leads-dropdown-divider" />
                                      <button
                                        type="button"
                                        className="leads-dropdown-item danger"
                                        onClick={(e) => handleDelete(lead._id, e)}
                                      >
                                        <span>🗑️</span> Archive / Delete
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="leads-card-meta-row">
                                  <span className="leads-card-req" title={lead.interestedService || lead.requirement || 'General Requirement'}>
                                    🛠️ {lead.interestedService || lead.requirement || 'General Requirement'}
                                  </span>
                                  <span className="leads-card-val">
                                    {lead.dealValue ? formatINR(lead.dealValue) : lead.estimatedValue ? formatINR(lead.estimatedValue) : '₹0'}
                                  </span>
                                </div>

                                <div className="leads-card-meta-row">
                                  <span className={`lead-priority-badge lead-priority-${lead.priority || 'Medium'}`}>
                                    {lead.priority || 'Medium'}
                                  </span>
                                  <span className="leads-card-owner" title={lead.owner ? `${lead.owner.firstName || ''} ${lead.owner.lastName || ''}`.trim() : 'Unassigned'}>
                                    👤 {lead.owner ? `${lead.owner.firstName || ''} ${lead.owner.lastName || ''}`.trim() : 'Unassigned'}
                                  </span>
                                </div>

                                <div className="leads-card-footer">
                                  <div className="leads-card-footer-item">
                                    <span className="leads-card-footer-label">Next follow-up:</span>
                                    <span className="leads-card-followup">
                                      {(lead.nextFollowUp || lead.nextFollowUpDate)
                                        ? formatFollowUp(lead.nextFollowUp || lead.nextFollowUpDate)
                                        : 'None'}
                                    </span>
                                  </div>
                                  <div className="leads-card-footer-item">
                                    <span className="leads-card-footer-label">Last activity:</span>
                                    <span className="leads-card-activity">
                                      {timeAgo(lead.lastContact || lead.lastActivityDate || lead.updatedAt || lead.createdAt)}
                                    </span>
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
          )}

          {/* ── LEADS LIST (DATA TABLE) ── */}
          {(viewMode === 'unified' || viewMode === 'table') && (
            <div className="leads-table-section">
              <div className="leads-section-header">
                <span className="leads-section-title">
                  <span>📋</span> Leads Management Table ({leads.length} records)
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.74rem', color: '#64748b' }}>
                  <span>Show</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '0.15rem 0.35rem', fontSize: '0.74rem' }}
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                  <span>per page</span>
                </div>
              </div>

              <div className="leads-table-container">
                {paginatedLeads.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2.5rem', color: '#94a3b8', fontSize: '0.85rem' }}>
                    No leads found matching your search and filter criteria.
                  </div>
                ) : (
                  <table className="leads-table">
                    <thead>
                      <tr>
                        <th style={{ width: '36px', textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={selectedIds.length === leads.length && leads.length > 0}
                            onChange={handleSelectAll}
                          />
                        </th>
                        <th onClick={() => toggleSort('leadCode')} style={{ cursor: 'pointer' }}>
                          Lead ID {sortField === 'leadCode' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}
                        </th>
                        <th onClick={() => toggleSort('company')} style={{ cursor: 'pointer' }}>
                          Lead / Company {sortField === 'company' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}
                        </th>
                        <th>Contact</th>
                        <th>Source</th>
                        <th onClick={() => toggleSort('status')} style={{ cursor: 'pointer' }}>
                          Stage {sortField === 'status' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}
                        </th>
                        <th onClick={() => toggleSort('priority')} style={{ cursor: 'pointer' }}>
                          Priority {sortField === 'priority' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}
                        </th>
                        <th onClick={() => toggleSort('value')} style={{ cursor: 'pointer' }}>
                          Value (₹) {sortField === 'value' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}
                        </th>
                        <th>Owner</th>
                        <th>Next Follow-up</th>
                        <th>Last Activity</th>
                        <th onClick={() => toggleSort('createdAt')} style={{ cursor: 'pointer' }}>
                          Created {sortField === 'createdAt' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}
                        </th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedLeads.map((l) => (
                        <tr
                          key={l._id}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedLeadId(l._id)}
                        >
                          <td
                            style={{ textAlign: 'center' }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(l._id)}
                              onChange={() => handleSelectOne(l._id)}
                            />
                          </td>
                          <td>
                            <span className="leads-code-tag">{l.leadCode}</span>
                          </td>
                          <td>
                            <strong style={{ color: '#0f172a' }}>{l.company || l.name}</strong>
                          </td>
                          <td>
                            <span>{l.contactPerson || l.name}</span>
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8' }}>
                              {l.phone || l.email}
                            </span>
                          </td>
                          <td>{l.source || 'Direct'}</td>
                          <td>
                            <span className={`lead-status-badge lead-status-${l.status}`}>
                              {l.status}
                            </span>
                          </td>
                          <td>
                            <span className={`lead-priority-badge lead-priority-${l.priority}`}>
                              {l.priority}
                            </span>
                          </td>
                          <td>
                            <strong style={{ color: '#059669' }}>
                              {l.estimatedValue ? formatINR(l.estimatedValue) : '—'}
                            </strong>
                          </td>
                          <td>
                            {l.owner ? `${l.owner.firstName || ''} ${l.owner.lastName || ''}`.trim() : 'Unassigned'}
                          </td>
                          <td>
                            {l.nextFollowUpDate ? formatDate(l.nextFollowUpDate) : '—'}
                          </td>
                          <td>
                            {l.lastActivityDate ? formatDate(l.lastActivityDate) : '—'}
                          </td>
                          <td>{formatDate(l.createdAt)}</td>
                          <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                              <button
                                type="button"
                                className="leads-page-btn"
                                onClick={() => setSelectedLeadId(l._id)}
                                title="Open Detail Workspace"
                              >
                                View &rarr;
                              </button>
                              <button
                                type="button"
                                className="leads-page-btn"
                                onClick={(e) => handleEdit(l, e)}
                                title="Edit Lead"
                              >
                                Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {/* Table Pagination Controls */}
                {sortedLeads.length > pageSize && (
                  <div className="leads-table-pagination">
                    <span>
                      Showing {(currentPage - 1) * pageSize + 1} to{' '}
                      {Math.min(currentPage * pageSize, sortedLeads.length)} of{' '}
                      {sortedLeads.length} leads
                    </span>
                    <div className="leads-pagination-controls">
                      <button
                        type="button"
                        className="leads-page-btn"
                        disabled={currentPage === 1}
                        onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                      >
                        &larr; Previous
                      </button>
                      <span style={{ padding: '0 0.5rem', fontWeight: 600 }}>
                        Page {currentPage} of {totalPages}
                      </span>
                      <button
                        type="button"
                        className="leads-page-btn"
                        disabled={currentPage === totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                      >
                        Next &rarr;
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Import CSV Modal ── */}
      {isImportModalOpen && (
        <div className="bd-modal-overlay" onClick={() => setIsImportModalOpen(false)}>
          <div className="bd-modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="bd-modal-header">
              <h3>Import Leads from CSV</h3>
              <button
                type="button"
                className="bd-modal-close"
                onClick={() => setIsImportModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleImportCSV}>
              <div className="bd-modal-body">
                <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '0.75rem' }}>
                  Upload a standard CSV file with headers: <code>name, company, email, phone, estimatedValue, requirement, source, priority</code>.
                </p>

                <div className="bd-form-group">
                  <label>Select CSV File</label>
                  <input
                    type="file"
                    accept=".csv"
                    required
                    onChange={(e) => setImportFile(e.target.files[0])}
                  />
                </div>

                <div style={{ marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="leads-page-btn"
                    onClick={() => {
                      const sample = 'name,company,email,phone,estimatedValue,requirement,source,priority\nJohn Doe,Acme Global,john@acme.com,+91 98765 12345,250000,Full stack web portal,Website,High\n';
                      const blob = new Blob([sample], { type: 'text/csv' });
                      const url = window.URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'leads_import_template.csv';
                      a.click();
                    }}
                  >
                    📄 Download Sample CSV Template
                  </button>
                </div>

                {importResult && (
                  <div style={{ marginTop: '0.75rem', padding: '0.65rem', background: '#ecfdf5', color: '#059669', borderRadius: '6px', fontSize: '0.8rem' }}>
                    ✓ Successfully imported {importResult.created} leads! (Skipped: {importResult.skipped})
                  </div>
                )}
              </div>
              <div className="bd-modal-footer">
                <button
                  type="button"
                  className="leads-page-btn"
                  onClick={() => setIsImportModalOpen(false)}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="leads-btn-primary"
                  disabled={importing || !importFile}
                >
                  {importing ? 'Importing…' : 'Start Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Lead Detail & Workflow Drawer ── */}
      {selectedLeadId && (
        <LeadDetailDrawer
          leadId={selectedLeadId}
          currentUser={user}
          initialTab={drawerTab}
          onClose={() => setSelectedLeadId(null)}
          onUpdated={loadData}
          onEdit={(ld) => {
            setEditingLead(ld);
            setIsFormModalOpen(true);
          }}
        />
      )}

      {/* ── Create / Edit Lead Modal ── */}
      <LeadFormModal
        isOpen={isFormModalOpen}
        initialData={editingLead}
        onClose={() => setIsFormModalOpen(false)}
        onSaved={loadData}
      />
    </div>
  );

  return isEmbedded ? content : <UserLayout pageTitle="Leads & Sales Management">{content}</UserLayout>;
}
