import { useEffect, useState, useMemo, useCallback } from 'react';
import apiClient from '../../../../services/apiClient';
import SuperAdminLayout from '../components/SuperAdminLayout';
import './Modules.css';

// SVG Icons (Clean inline SVGs for zero external dependencies)
const IconLayers = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
    <polygon points="12 2 2 7 12 12 22 7 12 2" />
    <polyline points="2 17 12 22 22 17" />
    <polyline points="2 12 12 17 22 12" />
  </svg>
);

const IconCheck = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const IconSearch = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const IconArrowLeft = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </svg>
);

const IconShield = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

const IconUsers = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const IconBuilding = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
    <path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
  </svg>
);

const IconSettings = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

export default function Modules() {
  // Main directory & stats state
  const [modules, setModules] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filtering & Sorting
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState('order-asc');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

  // Selected Module & Workspace State
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [workspaceData, setWorkspaceData] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  // Modals
  const [showImpactModal, setShowImpactModal] = useState(false);
  const [impactData, setImpactData] = useState(null);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [selectedModuleKeys, setSelectedModuleKeys] = useState(new Set());
  const [bulkAction, setBulkAction] = useState('activate');

  const [editingRolePerm, setEditingRolePerm] = useState(null);
  const [showRolePermModal, setShowRolePermModal] = useState(false);

  // 1. Fetch Module Directory & Stats
  const fetchModulesData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [dirRes, statsRes] = await Promise.all([
        apiClient.get('/rbac/modules/directory'),
        apiClient.get('/rbac/modules/overview-stats')
      ]);
      setModules(dirRes.data?.data || []);
      setStats(statsRes.data?.data || null);
    } catch (err) {
      console.error('Error fetching modules:', err);
      setError(err.response?.data?.message || 'Failed to load module catalog');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchModulesData();
  }, [fetchModulesData]);

  // 2. Fetch Workspace Data
  const fetchWorkspace = useCallback(async (id) => {
    try {
      setWorkspaceLoading(true);
      setError('');
      const res = await apiClient.get(`/rbac/modules/${id}/workspace`);
      setWorkspaceData(res.data?.data || null);
    } catch (err) {
      console.error('Error loading module workspace:', err);
      setError(err.response?.data?.message || 'Failed to load module management workspace');
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const handleOpenWorkspace = (mod) => {
    setSelectedModuleId(mod._id);
    setActiveTab('overview');
    fetchWorkspace(mod._id);
  };

  const handleBackToMain = () => {
    setSelectedModuleId(null);
    setWorkspaceData(null);
    fetchModulesData();
  };

  // 3. Filtered & Sorted Modules
  const filteredModules = useMemo(() => {
    return modules
      .filter((m) => {
        const matchesSearch =
          !search ||
          m.name?.toLowerCase().includes(search.toLowerCase()) ||
          m.key?.toLowerCase().includes(search.toLowerCase()) ||
          m.description?.toLowerCase().includes(search.toLowerCase());

        const matchesCategory = categoryFilter === 'All' || m.category === categoryFilter;
        const matchesStatus = statusFilter === 'All' || m.status === statusFilter;

        return matchesSearch && matchesCategory && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === 'order-asc') return (a.displayOrder || 0) - (b.displayOrder || 0);
        if (sortBy === 'name-asc') return (a.name || '').localeCompare(b.name || '');
        if (sortBy === 'submodules-desc') return (b.submoduleCount || 0) - (a.submoduleCount || 0);
        if (sortBy === 'features-desc') return (b.featureCount || 0) - (a.featureCount || 0);
        if (sortBy === 'users-desc') return (b.usersWithAccessCount || 0) - (a.usersWithAccessCount || 0);
        return 0;
      });
  }, [modules, search, categoryFilter, statusFilter, sortBy]);

  // Handle Quick Toggle Status
  const handleToggleStatus = async (mod) => {
    const nextStatus = mod.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await apiClient.put(`/rbac/modules/${mod._id}/status`, { status: nextStatus });
      setSuccess(`Module ${mod.name} is now ${nextStatus}!`);
      if (selectedModuleId) {
        fetchWorkspace(selectedModuleId);
      } else {
        fetchModulesData();
      }
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update module status');
    }
  };

  // Handle Feature Flag Toggle
  const handleToggleFeature = async (featureName, currentEnabled) => {
    if (!workspaceData?.module?._id) return;
    try {
      await apiClient.put(`/rbac/modules/${workspaceData.module._id}/features`, {
        featureName,
        isEnabled: !currentEnabled
      });
      setSuccess(`Feature "${featureName}" updated!`);
      fetchWorkspace(workspaceData.module._id);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update feature');
    }
  };

  // Handle Department Assignment Toggle
  const handleToggleDepartment = async (deptName) => {
    if (!workspaceData?.module?._id) return;
    const current = new Set(workspaceData.module.assignedDepartments || []);
    if (current.has(deptName)) {
      current.delete(deptName);
    } else {
      current.add(deptName);
    }
    const updated = Array.from(current);
    try {
      await apiClient.post(`/rbac/modules/${workspaceData.module._id}/departments`, {
        assignedDepartments: updated
      });
      setSuccess(`Department assignments updated for ${workspaceData.module.name}!`);
      fetchWorkspace(workspaceData.module._id);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update department assignments');
    }
  };

  // Handle Admin Access Toggle
  const handleToggleAdminAccess = async (adminId, currentAccess) => {
    if (!workspaceData?.module?._id) return;
    try {
      await apiClient.put(`/rbac/modules/${workspaceData.module._id}/admin-access/${adminId}`, {
        hasAccess: !currentAccess
      });
      setSuccess(`Admin module access updated!`);
      fetchWorkspace(workspaceData.module._id);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update admin access');
    }
  };

  // Pre-deactivation Impact Check
  const handleCheckImpact = async (moduleId) => {
    try {
      const res = await apiClient.get(`/rbac/modules/${moduleId}/impact`);
      setImpactData(res.data?.data || null);
      setShowImpactModal(true);
    } catch (err) {
      console.error(err);
    }
  };

  // Handle Bulk Action
  const handleExecuteBulkAction = async () => {
    if (!selectedModuleKeys.size) return;
    try {
      const ids = Array.from(selectedModuleKeys);
      await apiClient.post('/rbac/modules/bulk-action', {
        moduleIds: ids,
        action: bulkAction
      });
      setSuccess(`Bulk action "${bulkAction}" applied successfully!`);
      setShowBulkModal(false);
      setSelectedModuleKeys(new Set());
      fetchModulesData();
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to execute bulk action');
    }
  };

  return (
    <SuperAdminLayout pageTitle={selectedModuleId ? `Module Control Center · ${workspaceData?.module?.name || 'Loading...'}` : "Module Management & Control Center"}>
      <div className="mod-mgmt-container">
        {/* Global Notifications */}
        {error && (
          <div className="mod-alert mod-alert-error">
            <span>⚠️</span> {error}
            <button style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => setError('')}>✕</button>
          </div>
        )}
        {success && (
          <div className="mod-alert mod-alert-success">
            <span>✓</span> {success}
            <button style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => setSuccess('')}>✕</button>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            VIEW 1: MAIN MODULE DIRECTORY & DASHBOARD
            ═══════════════════════════════════════════════════════════════ */}
        {!selectedModuleId ? (
          <>
            {/* Page Header */}
            <div className="mod-mgmt-header">
              <div className="mod-mgmt-title-area">
                <h1>
                  <IconLayers /> Central Module Management & Control Center
                </h1>
                <p>Centrally control, configure, govern, and monitor every application module, submodule, feature, and access scope across the enterprise.</p>
              </div>
              <div className="mod-mgmt-header-actions">
                <button className="mod-btn-secondary" onClick={fetchModulesData} disabled={loading}>
                  Refresh Catalog
                </button>
                <button className="mod-btn-primary" onClick={() => setShowBulkModal(true)}>
                  Bulk Operations
                </button>
              </div>
            </div>

            {/* 9-Card Compact KPI Dashboard */}
            <div className="mod-kpi-grid">
              <div className="mod-kpi-card">
                <span className="mod-kpi-label">Total Modules</span>
                <div className="mod-kpi-val-row">
                  <span className="mod-kpi-value">{stats?.totalModules ?? modules.length}</span>
                  <span className="mod-kpi-icon">📦</span>
                </div>
                <span className="mod-kpi-sub">Registered units</span>
              </div>

              <div className="mod-kpi-card">
                <span className="mod-kpi-label">Active Modules</span>
                <div className="mod-kpi-val-row">
                  <span className="mod-kpi-value" style={{ color: '#059669' }}>
                    {stats?.activeModules ?? modules.filter(m => m.status === 'Active').length}
                  </span>
                  <span className="mod-kpi-icon">✓</span>
                </div>
                <span className="mod-kpi-sub">Operational</span>
              </div>

              <div className="mod-kpi-card">
                <span className="mod-kpi-label">Inactive</span>
                <div className="mod-kpi-val-row">
                  <span className="mod-kpi-value" style={{ color: stats?.inactiveModules > 0 ? '#dc2626' : '#64748b' }}>
                    {stats?.inactiveModules ?? modules.filter(m => m.status === 'Inactive').length}
                  </span>
                  <span className="mod-kpi-icon">⏸️</span>
                </div>
                <span className="mod-kpi-sub">Disabled units</span>
              </div>

              <div className="mod-kpi-card">
                <span className="mod-kpi-label">Submodules</span>
                <div className="mod-kpi-val-row">
                  <span className="mod-kpi-value">{stats?.totalSubmodules ?? '...'}</span>
                  <span className="mod-kpi-icon">📑</span>
                </div>
                <span className="mod-kpi-sub">Endpoints / Resources</span>
              </div>

              <div className="mod-kpi-card">
                <span className="mod-kpi-label">Total Features</span>
                <div className="mod-kpi-val-row">
                  <span className="mod-kpi-value">{stats?.totalFeatures ?? '...'}</span>
                  <span className="mod-kpi-icon">✨</span>
                </div>
                <span className="mod-kpi-sub">Toggable capabilities</span>
              </div>

              <div className="mod-kpi-card">
                <span className="mod-kpi-label">Depts Assigned</span>
                <div className="mod-kpi-val-row">
                  <span className="mod-kpi-value">{stats?.departmentAssignments ?? '...'}</span>
                  <span className="mod-kpi-icon">🏢</span>
                </div>
                <span className="mod-kpi-sub">Department scopes</span>
              </div>

              <div className="mod-kpi-card">
                <span className="mod-kpi-label">Role Grants</span>
                <div className="mod-kpi-val-row">
                  <span className="mod-kpi-value">{stats?.roleAssignments ?? '...'}</span>
                  <span className="mod-kpi-icon">🔑</span>
                </div>
                <span className="mod-kpi-sub">Active permissions</span>
              </div>

              <div className="mod-kpi-card">
                <span className="mod-kpi-label">Users Access</span>
                <div className="mod-kpi-val-row">
                  <span className="mod-kpi-value">{stats?.usersWithAccess ?? '...'}</span>
                  <span className="mod-kpi-icon">👥</span>
                </div>
                <span className="mod-kpi-sub">Authorized users</span>
              </div>

              <div className="mod-kpi-card" style={{ borderColor: stats?.configurationWarnings > 0 ? '#fed7aa' : '#e2e8f0' }}>
                <span className="mod-kpi-label">Config Warnings</span>
                <div className="mod-kpi-val-row">
                  <span className="mod-kpi-value" style={{ color: stats?.configurationWarnings > 0 ? '#ea580c' : '#059669' }}>
                    {stats?.configurationWarnings ?? 0}
                  </span>
                  <span className="mod-kpi-icon">⚠️</span>
                </div>
                <span className="mod-kpi-sub">{stats?.configurationWarnings > 0 ? 'Review required' : 'Optimal config'}</span>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="mod-filter-bar">
              <div className="mod-search-wrap">
                <span className="mod-search-icon"><IconSearch /></span>
                <input
                  type="text"
                  className="mod-search-input"
                  placeholder="Search module name, key, or capability..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="mod-select-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="All">All Categories</option>
                <option value="core">Core Platform</option>
                <option value="administration">Administration</option>
                <option value="crm">CRM & Clients</option>
                <option value="projects">Projects & Delivery</option>
                <option value="hrms">HRMS & Operations</option>
                <option value="finance">Finance & Payroll</option>
                <option value="business_development">Business Development</option>
                <option value="it">Information Technology</option>
                <option value="communications">Communications</option>
                <option value="system">System Controls</option>
              </select>

              <select
                className="mod-select-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>

              <select
                className="mod-select-filter"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="order-asc">Sort: System Order</option>
                <option value="name-asc">Sort: Name (A-Z)</option>
                <option value="submodules-desc">Sort: Most Submodules</option>
                <option value="features-desc">Sort: Most Features</option>
                <option value="users-desc">Sort: Most Users Access</option>
              </select>

              <div style={{ display: 'flex', gap: '0.25rem' }}>
                <button
                  className={`mod-btn-secondary ${viewMode === 'grid' ? 'active' : ''}`}
                  style={{ padding: '0.45rem 0.65rem' }}
                  onClick={() => setViewMode('grid')}
                  title="Grid view"
                >
                  ▦ Grid
                </button>
                <button
                  className={`mod-btn-secondary ${viewMode === 'table' ? 'active' : ''}`}
                  style={{ padding: '0.45rem 0.65rem' }}
                  onClick={() => setViewMode('table')}
                  title="Table view"
                >
                  ☰ Table
                </button>
              </div>

              {(search || categoryFilter !== 'All' || statusFilter !== 'All') && (
                <button
                  className="mod-btn-secondary"
                  onClick={() => { setSearch(''); setCategoryFilter('All'); setStatusFilter('All'); }}
                >
                  Reset
                </button>
              )}

              <span className="mod-filter-count">
                Showing {filteredModules.length} of {modules.length} modules
              </span>
            </div>

            {/* View Mode 1: Cards Grid */}
            {viewMode === 'grid' ? (
              <div className="mod-grid">
                {loading ? (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                    Loading module catalog from database...
                  </div>
                ) : filteredModules.length === 0 ? (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                    No modules match your current filters.
                  </div>
                ) : (
                  filteredModules.map((mod) => (
                    <div key={mod._id} className="mod-card">
                      <div className="mod-card-top">
                        <div className="mod-card-icon-title">
                          <div className="mod-card-icon-wrap">
                            {mod.key === 'it' ? '💻' : mod.key === 'business_development' ? '📈' : mod.key === 'hrms' ? '👥' : mod.key === 'finance' ? '💳' : mod.key === 'crm' ? '🤝' : mod.key === 'projects' ? '📋' : '⚙️'}
                          </div>
                          <div>
                            <h3 className="mod-card-title">{mod.name}</h3>
                            <div className="mod-card-badges">
                              <span className="mod-code-pill">{mod.key}</span>
                              <span className="mod-category-pill">{mod.category}</span>
                            </div>
                          </div>
                        </div>

                        <span className={`mod-status-badge ${mod.status === 'Active' ? 'mod-status-active' : 'mod-status-inactive'}`}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
                          {mod.status}
                        </span>
                      </div>

                      <p className="mod-card-desc">{mod.description || 'Enterprise system module providing operational management workflows.'}</p>

                      {/* Metrics */}
                      <div className="mod-card-metrics">
                        <div className="mod-metric-item">
                          <span className="mod-metric-val">{mod.submoduleCount || 0}</span>
                          <span className="mod-metric-label">Submodules</span>
                        </div>
                        <div className="mod-metric-item">
                          <span className="mod-metric-val">{mod.featureCount || 0}</span>
                          <span className="mod-metric-label">Features</span>
                        </div>
                        <div className="mod-metric-item">
                          <span className="mod-metric-val">{mod.assignedRolesCount || 0}</span>
                          <span className="mod-metric-label">Roles</span>
                        </div>
                        <div className="mod-metric-item">
                          <span className="mod-metric-val">{mod.usersWithAccessCount || 0}</span>
                          <span className="mod-metric-label">Users</span>
                        </div>
                      </div>

                      {/* Assigned Departments */}
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Depts:</span>
                        {mod.assignedDepartments && mod.assignedDepartments.length > 0 ? (
                          mod.assignedDepartments.slice(0, 3).map((dept, idx) => (
                            <span key={idx} className="mod-code-pill" style={{ fontSize: '0.68rem', background: '#fff7ed', color: '#ea580c', borderColor: '#fed7aa' }}>
                              {dept}
                            </span>
                          ))
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Unrestricted / Company-wide</span>
                        )}
                        {mod.assignedDepartments && mod.assignedDepartments.length > 3 && (
                          <span style={{ fontSize: '0.7rem', color: '#64748b' }}>+{mod.assignedDepartments.length - 3}</span>
                        )}
                      </div>

                      {/* Card Footer Actions */}
                      <div className="mod-card-footer">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <label className="mod-switch-toggle" title={`Toggle ${mod.name} Active/Inactive`}>
                            <input
                              type="checkbox"
                              checked={mod.status === 'Active'}
                              onChange={() => handleToggleStatus(mod)}
                            />
                            <span className="mod-switch-slider" />
                          </label>
                          <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                            {mod.status === 'Active' ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                          <button
                            className="mod-btn-secondary"
                            style={{ padding: '0.35rem 0.55rem', fontSize: '0.74rem' }}
                            onClick={() => handleCheckImpact(mod._id)}
                            title="Pre-check deactivation impact"
                          >
                            ℹ️
                          </button>
                          <button
                            className="mod-manage-btn"
                            onClick={() => handleOpenWorkspace(mod)}
                          >
                            Manage Module →
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              /* View Mode 2: Data Table */
              <div className="mod-table-container" style={{ marginBottom: '2rem' }}>
                <div className="mod-table-scroll">
                  <table className="mod-table">
                    <thead>
                      <tr>
                        <th>Module Name</th>
                        <th>Key / Slug</th>
                        <th>Category</th>
                        <th style={{ textAlign: 'center' }}>Submodules</th>
                        <th style={{ textAlign: 'center' }}>Features</th>
                        <th style={{ textAlign: 'center' }}>Roles</th>
                        <th style={{ textAlign: 'center' }}>Users</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredModules.map((mod) => (
                        <tr key={mod._id}>
                          <td style={{ fontWeight: 600, color: '#0f172a' }}>{mod.name}</td>
                          <td><span className="mod-code-pill">{mod.key}</span></td>
                          <td><span className="mod-category-pill">{mod.category}</span></td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>{mod.submoduleCount}</td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>{mod.featureCount}</td>
                          <td style={{ textAlign: 'center' }}>{mod.assignedRolesCount}</td>
                          <td style={{ textAlign: 'center', color: '#ea580c', fontWeight: 600 }}>{mod.usersWithAccessCount}</td>
                          <td>
                            <span className={`mod-status-badge ${mod.status === 'Active' ? 'mod-status-active' : 'mod-status-inactive'}`}>
                              {mod.status}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button className="mod-manage-btn" onClick={() => handleOpenWorkspace(mod)}>
                              Manage →
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        ) : (
          /* ═══════════════════════════════════════════════════════════════
             VIEW 2: DEDICATED FULL-WIDTH MODULE MANAGEMENT WORKSPACE
             ═══════════════════════════════════════════════════════════════ */
          <div className="mod-workspace-container">
            {/* Workspace Header Card */}
            <div className="mod-ws-header-card">
              <div className="mod-ws-header-top">
                <button className="mod-ws-back-btn" onClick={handleBackToMain}>
                  <IconArrowLeft /> Back to Modules Directory
                </button>
                <div className="mod-ws-header-meta">
                  <span className={`mod-status-badge ${workspaceData?.module?.status === 'Active' ? 'mod-status-active' : 'mod-status-inactive'}`}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
                    {workspaceData?.module?.status || 'Active'}
                  </span>
                  <button className="mod-btn-secondary" onClick={() => fetchWorkspace(selectedModuleId)} disabled={workspaceLoading}>
                    Refresh Workspace
                  </button>
                </div>
              </div>

              <div className="mod-ws-title-row">
                <span className="mod-code-pill" style={{ fontSize: '0.88rem', padding: '0.25rem 0.6rem' }}>
                  {workspaceData?.module?.key}
                </span>
                <span className="mod-category-pill" style={{ fontSize: '0.84rem' }}>
                  {workspaceData?.module?.category}
                </span>
                <h2 className="mod-ws-title">
                  {workspaceData?.module?.name}
                </h2>
              </div>
              <p className="mod-ws-desc">
                {workspaceData?.module?.description || 'Enterprise module specification and access governance workspace.'}
              </p>

              {/* Quick Details Chips */}
              <div className="mod-ws-quick-chips">
                <span className="mod-ws-chip">
                  Submodules: <strong>{workspaceData?.submodules?.length || 0}</strong>
                </span>
                <span className="mod-ws-chip">
                  Features: <strong>{workspaceData?.features?.length || 0}</strong>
                </span>
                <span className="mod-ws-chip">
                  Assigned Roles: <strong>{workspaceData?.roles?.filter(r => r.moduleEnabled).length || 0}</strong>
                </span>
                <span className="mod-ws-chip">
                  Users With Access: <strong>{workspaceData?.users?.length || 0}</strong>
                </span>
                <span className="mod-ws-chip">
                  Admin Panel Managers: <strong>{workspaceData?.admins?.filter(a => a.hasModuleAccess).length || 0}</strong>
                </span>
                <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
                  <button className="mod-btn-secondary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }} onClick={() => handleCheckImpact(workspaceData?.module?._id)}>
                    Impact Analysis
                  </button>
                  <button
                    className={`mod-btn-primary`}
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem', background: workspaceData?.module?.status === 'Active' ? '#dc2626' : '#ea580c', borderColor: 'transparent' }}
                    onClick={() => handleToggleStatus(workspaceData.module)}
                  >
                    {workspaceData?.module?.status === 'Active' ? 'Deactivate Module' : 'Activate Module'}
                  </button>
                </div>
              </div>
            </div>

            {/* Workspace 10-Tab Navigation Bar */}
            <div className="mod-ws-tabs-bar">
              {[
                { id: 'overview', label: 'Overview', icon: '📊' },
                { id: 'features', label: 'Submodules & Features', icon: '✨', badge: workspaceData?.submodules?.length },
                { id: 'departments', label: 'Department Assignment', icon: '🏢', badge: workspaceData?.departments?.filter(d => d.isAssigned).length },
                { id: 'roles', label: 'Roles & Permissions', icon: '🔑', badge: workspaceData?.roles?.filter(r => r.moduleEnabled).length },
                { id: 'users', label: 'User Access', icon: '👥', badge: workspaceData?.users?.length },
                { id: 'admins', label: 'Admin Panel Control', icon: '🛡️', badge: workspaceData?.admins?.filter(a => a.hasModuleAccess).length },
                { id: 'settings', label: 'Configuration', icon: '⚙️' },
                { id: 'dependencies', label: 'Dependencies', icon: '🔗', badge: workspaceData?.dependencies?.dependentModules?.length },
                { id: 'usage', label: 'Usage & Monitoring', icon: '📈' },
                { id: 'audit', label: 'Audit History', icon: '📜', badge: workspaceData?.auditHistory?.length }
              ].map((tab) => (
                <button
                  key={tab.id}
                  className={`mod-ws-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && <span className="mod-ws-tab-badge">{tab.badge}</span>}
                </button>
              ))}
            </div>

            {/* Workspace Panes */}
            {workspaceLoading ? (
              <div className="mod-ws-pane" style={{ textAlign: 'center', padding: '3.5rem', color: '#64748b' }}>
                Loading module management data from database...
              </div>
            ) : (
              <>
                {/* ── TAB 1: OVERVIEW ── */}
                {activeTab === 'overview' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Module Overview & Architectural Profile</h3>
                        <p>Core metadata, status, system dependencies, and real-time operational health.</p>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                        <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>System Metadata</h4>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.84rem' }}>
                          <div><span style={{ color: '#64748b' }}>Module Name:</span> <strong>{workspaceData?.module?.name}</strong></div>
                          <div><span style={{ color: '#64748b' }}>Key Identifier:</span> <span className="mod-code-pill">{workspaceData?.module?.key}</span></div>
                          <div><span style={{ color: '#64748b' }}>Slug:</span> <span className="mod-code-pill">{workspaceData?.module?.slug}</span></div>
                          <div><span style={{ color: '#64748b' }}>Category:</span> <span className="mod-category-pill">{workspaceData?.module?.category}</span></div>
                          <div><span style={{ color: '#64748b' }}>Sidebar Visibility:</span> <strong>{workspaceData?.module?.sidebarVisible !== false ? 'Visible' : 'Hidden'}</strong></div>
                          <div><span style={{ color: '#64748b' }}>Display Order:</span> <strong>{workspaceData?.module?.displayOrder || 0}</strong></div>
                          <div><span style={{ color: '#64748b' }}>Created At:</span> {new Date(workspaceData?.module?.createdAt).toLocaleString()}</div>
                        </div>
                      </div>

                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                        <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>Access Governance Summary</h4>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.84rem' }}>
                          <div><span style={{ color: '#64748b' }}>Assigned Departments:</span> <strong>{workspaceData?.module?.assignedDepartments?.length || 'Company-wide (All)'}</strong></div>
                          <div><span style={{ color: '#64748b' }}>Authorized Roles:</span> <strong>{workspaceData?.roles?.filter(r => r.moduleEnabled).length || 0} Roles</strong></div>
                          <div><span style={{ color: '#64748b' }}>Direct Users with Access:</span> <strong>{workspaceData?.users?.length || 0} Users</strong></div>
                          <div><span style={{ color: '#64748b' }}>Admin Panel Controllers:</span> <strong>{workspaceData?.admins?.filter(a => a.hasModuleAccess).length || 0} Admins</strong></div>
                          <div>
                            <span style={{ color: '#64748b' }}>Pre-deactivation Impact:</span>{' '}
                            <span className={`mod-status-badge ${workspaceData?.impact?.severity === 'HIGH' ? 'mod-status-inactive' : 'mod-status-active'}`}>
                              {workspaceData?.impact?.severity} Risk
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 2: SUBMODULES & FEATURES ── */}
                {activeTab === 'features' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Submodules & Feature Flags</h3>
                        <p>Control individual submodules, resources, and live feature toggles.</p>
                      </div>
                    </div>

                    <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Feature Flags ({workspaceData?.features?.length || 0})
                    </h4>
                    <div className="mod-feature-grid" style={{ marginBottom: '1.5rem' }}>
                      {workspaceData?.features?.map((feat, idx) => (
                        <div key={idx} className="mod-feature-card">
                          <div>
                            <span className="mod-feature-name">{feat.name}</span>
                            <div style={{ fontSize: '0.72rem', color: feat.isEnabled ? '#059669' : '#dc2626' }}>
                              {feat.isEnabled ? 'Active Capability' : 'Disabled'}
                            </div>
                          </div>
                          <label className="mod-switch-toggle">
                            <input
                              type="checkbox"
                              checked={feat.isEnabled}
                              onChange={() => handleToggleFeature(feat.name, feat.isEnabled)}
                            />
                            <span className="mod-switch-slider" />
                          </label>
                        </div>
                      ))}
                    </div>

                    <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Registered Submodules & Resources ({workspaceData?.submodules?.length || 0})
                    </h4>
                    <div className="mod-table-container">
                      <div className="mod-table-scroll">
                        <table className="mod-table">
                          <thead>
                            <tr>
                              <th>Resource Name</th>
                              <th>Key</th>
                              <th>Path</th>
                              <th>Supported Actions</th>
                              <th>Sidebar Visible</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.submodules?.map((sub, idx) => (
                              <tr key={idx}>
                                <td style={{ fontWeight: 600, color: '#0f172a' }}>{sub.name}</td>
                                <td><span className="mod-code-pill">{sub.key}</span></td>
                                <td style={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>{sub.path || 'N/A'}</td>
                                <td>
                                  <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                                    {sub.actions?.map((act, actIdx) => (
                                      <span key={actIdx} className="mod-code-pill" style={{ fontSize: '0.68rem' }}>{act}</span>
                                    ))}
                                  </div>
                                </td>
                                <td>
                                  <span className={`mod-status-badge ${sub.sidebarVisible !== false ? 'mod-status-active' : 'mod-status-inactive'}`}>
                                    {sub.sidebarVisible !== false ? 'Yes' : 'Hidden'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 3: DEPARTMENT ASSIGNMENT ── */}
                {activeTab === 'departments' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Department Assignment Matrix</h3>
                        <p>Configure which company departments are permitted to access {workspaceData?.module?.name}.</p>
                      </div>
                    </div>

                    <div className="mod-table-container">
                      <div className="mod-table-scroll">
                        <table className="mod-table">
                          <thead>
                            <tr>
                              <th>Department Name</th>
                              <th>Department Code</th>
                              <th>Assigned Staff</th>
                              <th>Status</th>
                              <th>Assignment Scope</th>
                              <th style={{ textAlign: 'right' }}>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.departments?.map((dept) => (
                              <tr key={dept._id}>
                                <td style={{ fontWeight: 600, color: '#0f172a' }}>{dept.name}</td>
                                <td><span className="mod-code-pill">{dept.code || 'DEPT'}</span></td>
                                <td>{dept.employeeCount} Members</td>
                                <td>
                                  <span className={`mod-status-badge ${dept.status === 'Active' ? 'mod-status-active' : 'mod-status-inactive'}`}>
                                    {dept.status}
                                  </span>
                                </td>
                                <td>
                                  <span className={`mod-status-badge ${dept.isAssigned ? 'mod-status-active' : 'mod-status-inactive'}`}>
                                    {dept.isAssigned ? '✓ Authorized' : '✕ Restricted'}
                                  </span>
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  <button
                                    className={`mod-btn-secondary ${dept.isAssigned ? '' : 'active'}`}
                                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}
                                    onClick={() => handleToggleDepartment(dept.name)}
                                  >
                                    {dept.isAssigned ? 'Revoke Access' : 'Assign Department'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 4: ROLES & PERMISSIONS ── */}
                {activeTab === 'roles' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Roles & Permission Matrix</h3>
                        <p>Role-based access permissions and actions granted for this module.</p>
                      </div>
                    </div>

                    <div className="mod-table-container">
                      <div className="mod-table-scroll">
                        <table className="mod-table">
                          <thead>
                            <tr>
                              <th>Role Name</th>
                              <th>Role Key</th>
                              <th>Module Status</th>
                              <th>Actions Granted</th>
                              <th style={{ textAlign: 'right' }}>Quick Toggle</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.roles?.map((r) => (
                              <tr key={r.roleId}>
                                <td style={{ fontWeight: 600, color: '#0f172a' }}>{r.roleName}</td>
                                <td><span className="mod-code-pill">{r.roleKey}</span></td>
                                <td>
                                  <span className={`mod-status-badge ${r.moduleEnabled ? 'mod-status-active' : 'mod-status-inactive'}`}>
                                    {r.moduleEnabled ? 'Enabled' : 'Disabled'}
                                  </span>
                                </td>
                                <td>
                                  <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                    {r.moduleEnabled ? 'Authorized for module resources' : 'No access granted'}
                                  </span>
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  <button
                                    className="mod-btn-secondary"
                                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.76rem' }}
                                    onClick={async () => {
                                      try {
                                        await apiClient.put(`/rbac/modules/${workspaceData.module._id}/roles/${r.roleId}`, {
                                          moduleEnabled: !r.moduleEnabled
                                        });
                                        setSuccess(`Role ${r.roleName} access updated!`);
                                        fetchWorkspace(workspaceData.module._id);
                                        setTimeout(() => setSuccess(''), 3000);
                                      } catch (err) {
                                        setError('Failed to update role permissions');
                                      }
                                    }}
                                  >
                                    {r.moduleEnabled ? 'Disable Role' : 'Enable Role'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 5: USER ACCESS MANAGEMENT ── */}
                {activeTab === 'users' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Authorized Users Directory</h3>
                        <p>List of employees who inherit access to this module through their assigned role.</p>
                      </div>
                    </div>

                    <div className="mod-table-container">
                      <div className="mod-table-scroll">
                        <table className="mod-table">
                          <thead>
                            <tr>
                              <th>User Name</th>
                              <th>Email</th>
                              <th>Department</th>
                              <th>Designation</th>
                              <th>Role</th>
                              <th>Status</th>
                              <th>Last Login</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.users?.length === 0 ? (
                              <tr>
                                <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                                  No users currently have access to this module.
                                </td>
                              </tr>
                            ) : (
                              workspaceData?.users?.slice(0, 25).map((u) => (
                                <tr key={u._id}>
                                  <td style={{ fontWeight: 600, color: '#0f172a' }}>
                                    {`${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email}
                                  </td>
                                  <td>{u.email}</td>
                                  <td><span className="mod-code-pill">{u.department || 'Unassigned'}</span></td>
                                  <td>{u.designation || 'Staff'}</td>
                                  <td><span className="mod-category-pill">{u.rbacRoleKey || u.role}</span></td>
                                  <td>
                                    <span className={`mod-status-badge ${u.isActive ? 'mod-status-active' : 'mod-status-inactive'}`}>
                                      {u.isActive ? 'Active' : 'Inactive'}
                                    </span>
                                  </td>
                                  <td style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                    {u.lastLogin ? new Date(u.lastLogin).toLocaleDateString() : 'Never'}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 6: ADMIN PANEL CONTROL ── */}
                {activeTab === 'admins' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Admin Panel Module Access Control</h3>
                        <p>Super Admin centrally manages which Admin accounts can view and operate this module inside the Admin panel.</p>
                      </div>
                    </div>

                    <div className="mod-table-container">
                      <div className="mod-table-scroll">
                        <table className="mod-table">
                          <thead>
                            <tr>
                              <th>Admin Name</th>
                              <th>Email</th>
                              <th>Assigned Department</th>
                              <th>Designation</th>
                              <th>Module Access in Admin Panel</th>
                              <th style={{ textAlign: 'right' }}>Access Control</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.admins?.map((adm) => (
                              <tr key={adm._id}>
                                <td style={{ fontWeight: 600, color: '#0f172a' }}>{adm.name}</td>
                                <td>{adm.email}</td>
                                <td><span className="mod-code-pill">{adm.department || 'All'}</span></td>
                                <td>{adm.designation}</td>
                                <td>
                                  <span className={`mod-status-badge ${adm.hasModuleAccess ? 'mod-status-active' : 'mod-status-inactive'}`}>
                                    {adm.hasModuleAccess ? '✓ Authorized' : '✕ Denied'}
                                  </span>
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  <button
                                    className={`mod-btn-secondary ${adm.hasModuleAccess ? '' : 'active'}`}
                                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}
                                    onClick={() => handleToggleAdminAccess(adm._id, adm.hasModuleAccess)}
                                  >
                                    {adm.hasModuleAccess ? 'Revoke Admin Access' : 'Grant Admin Access'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 7: MODULE CONFIGURATION ── */}
                {activeTab === 'settings' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Module Configuration & Display Settings</h3>
                        <p>Update module presentation, display order, and sidebar visibility.</p>
                      </div>
                    </div>

                    <div style={{ maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <div className="mod-form-group">
                        <label>Module Display Name</label>
                        <input type="text" className="mod-form-input" value={workspaceData?.module?.name || ''} readOnly />
                      </div>
                      <div className="mod-form-group">
                        <label>Key Identifier</label>
                        <input type="text" className="mod-form-input" value={workspaceData?.module?.key || ''} readOnly />
                      </div>
                      <div className="mod-form-group">
                        <label>Category</label>
                        <input type="text" className="mod-form-input" value={workspaceData?.module?.category || ''} readOnly />
                      </div>
                      <div className="mod-form-group">
                        <label>Description</label>
                        <textarea className="mod-form-textarea" rows="3" value={workspaceData?.module?.description || ''} readOnly />
                      </div>
                    </div>
                  </div>
                )}

                {/* ── TAB 8: DEPENDENCIES & INTEGRATIONS ── */}
                {activeTab === 'dependencies' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Module Dependencies & Connected Subsystems</h3>
                        <p>System modules and workflows that depend on {workspaceData?.module?.name}.</p>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.92rem', fontWeight: 700 }}>Required Dependencies</h4>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                          {workspaceData?.dependencies?.requiredModules?.length ? (
                            workspaceData.dependencies.requiredModules.map((dep, idx) => (
                              <span key={idx} className="mod-code-pill" style={{ background: '#eff6ff', color: '#2563eb' }}>{dep}</span>
                            ))
                          ) : (
                            <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>No external module dependencies required.</span>
                          )}
                        </div>
                      </div>

                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem' }}>
                        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.92rem', fontWeight: 700 }}>Dependent Subsystems</h4>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                          {workspaceData?.dependencies?.dependentModules?.length ? (
                            workspaceData.dependencies.dependentModules.map((dep, idx) => (
                              <span key={idx} className="mod-code-pill" style={{ background: '#fff7ed', color: '#ea580c' }}>{dep.name}</span>
                            ))
                          ) : (
                            <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>No modules depend on this module.</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Pre-deactivation Impact */}
                    <div style={{ padding: '1.25rem', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '10px' }}>
                      <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.95rem', color: '#9a3412', fontWeight: 700 }}>Pre-Deactivation Risk Assessment</h4>
                      <p style={{ margin: '0 0 1rem', fontSize: '0.82rem', color: '#7c2d12' }}>
                        Deactivating this module will immediately revoke access for {workspaceData?.impact?.affectedUsersCount || 0} active employees across {workspaceData?.impact?.affectedDepartmentsCount || 0} departments.
                      </p>
                      <button className="mod-btn-secondary" onClick={() => handleCheckImpact(workspaceData?.module?._id)}>
                        View Full Impact Report
                      </button>
                    </div>
                  </div>
                )}

                {/* ── TAB 9: USAGE & MONITORING ── */}
                {activeTab === 'usage' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Usage Distribution & Department Health</h3>
                        <p>Real-time access allocation and utilization indicators.</p>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
                      {workspaceData?.departments?.filter(d => d.isAssigned).map((dept) => (
                        <div key={dept._id} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <span style={{ fontWeight: 600, fontSize: '0.86rem' }}>{dept.name}</span>
                            <span className="mod-code-pill">{dept.employeeCount} Staff</span>
                          </div>
                          <div style={{ height: 6, background: '#e2e8f0', borderRadius: 3, overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, (dept.employeeCount / (workspaceData.users.length || 1)) * 100)}%`, height: '100%', background: '#ea580c' }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── TAB 10: AUDIT HISTORY ── */}
                {activeTab === 'audit' && (
                  <div className="mod-ws-pane">
                    <div className="mod-pane-title-row">
                      <div>
                        <h3>Module Administrative Audit Trail</h3>
                        <p>Complete historical log of configuration changes, role updates, and status transitions.</p>
                      </div>
                    </div>

                    <div className="mod-table-container">
                      <div className="mod-table-scroll">
                        <table className="mod-table">
                          <thead>
                            <tr>
                              <th>Timestamp</th>
                              <th>Actor</th>
                              <th>Action</th>
                              <th>Reason / Summary</th>
                              <th>Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspaceData?.auditHistory?.length === 0 ? (
                              <tr>
                                <td colSpan="5" style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                                  No audit events recorded for this module yet.
                                </td>
                              </tr>
                            ) : (
                              workspaceData?.auditHistory?.map((log) => (
                                <tr key={log._id}>
                                  <td style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                    {new Date(log.date || log.createdAt).toLocaleString()}
                                  </td>
                                  <td style={{ fontWeight: 600 }}>{log.performedByName || 'Super Admin'}</td>
                                  <td><span className="mod-code-pill">{log.action}</span></td>
                                  <td>{log.reason || 'Module configuration update'}</td>
                                  <td>
                                    <span className="mod-status-badge mod-status-active">
                                      {log.result || 'SUCCESS'}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════
            MODALS
            ═══════════════════════════════════════════════════════════════ */}

        {/* 1. Impact Assessment Modal */}
        {showImpactModal && (
          <div className="mod-modal-backdrop">
            <div className="mod-modal-box">
              <div className="mod-modal-header">
                <h3>Pre-Deactivation Impact Analysis · {impactData?.moduleName}</h3>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem' }} onClick={() => setShowImpactModal(false)}>✕</button>
              </div>
              <div className="mod-modal-body">
                <div className={`mod-alert ${impactData?.severity === 'HIGH' ? 'mod-alert-error' : 'mod-alert-success'}`}>
                  {impactData?.warningMessage}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
                  <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Affected Active Users</span>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a' }}>{impactData?.affectedUsersCount || 0}</div>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Dependent Modules</span>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a' }}>{impactData?.dependentModulesCount || 0}</div>
                  </div>
                </div>

                {impactData?.dependentModules?.length > 0 && (
                  <div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155' }}>Subsystems Relying on this Module:</span>
                    <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                      {impactData.dependentModules.map((dep, idx) => (
                        <span key={idx} className="mod-code-pill" style={{ background: '#fff1f2', color: '#dc2626' }}>{dep}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="mod-modal-footer">
                <button className="mod-btn-primary" onClick={() => setShowImpactModal(false)}>Close Assessment</button>
              </div>
            </div>
          </div>
        )}

        {/* 2. Bulk Module Operations Modal */}
        {showBulkModal && (
          <div className="mod-modal-backdrop">
            <div className="mod-modal-box">
              <div className="mod-modal-header">
                <h3>Bulk Module Operations</h3>
                <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.2rem' }} onClick={() => setShowBulkModal(false)}>✕</button>
              </div>
              <div className="mod-modal-body">
                <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
                  Select modules to perform bulk administrative state changes.
                </p>

                <div className="mod-form-group">
                  <label>Select Action</label>
                  <select
                    className="mod-form-select"
                    value={bulkAction}
                    onChange={(e) => setBulkAction(e.target.value)}
                  >
                    <option value="activate">Activate Selected Modules</option>
                    <option value="deactivate">Deactivate Selected Modules</option>
                  </select>
                </div>

                <div className="mod-form-group">
                  <label>Target Modules ({selectedModuleKeys.size} selected)</label>
                  <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.5rem' }}>
                    {modules.map((m) => {
                      const isSelected = selectedModuleKeys.has(m._id);
                      return (
                        <label key={m._id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.3rem 0', fontSize: '0.82rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              const next = new Set(selectedModuleKeys);
                              if (e.target.checked) next.add(m._id);
                              else next.delete(m._id);
                              setSelectedModuleKeys(next);
                            }}
                          />
                          <span>{m.name}</span>
                          <span className="mod-code-pill" style={{ marginLeft: 'auto' }}>{m.key}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="mod-modal-footer">
                <button className="mod-btn-secondary" onClick={() => setShowBulkModal(false)}>Cancel</button>
                <button className="mod-btn-primary" onClick={handleExecuteBulkAction} disabled={!selectedModuleKeys.size}>
                  Execute Bulk Action
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </SuperAdminLayout>
  );
}
