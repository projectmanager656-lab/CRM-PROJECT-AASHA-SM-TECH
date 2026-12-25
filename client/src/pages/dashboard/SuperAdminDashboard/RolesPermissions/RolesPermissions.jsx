import { useState, useEffect, useMemo, useCallback } from 'react';
import apiClient from '../../../../services/apiClient';
import SuperAdminLayout from '../components/SuperAdminLayout';
import './RolesPermissions.css';

const RBAC_ACTIONS = ['view', 'read', 'create', 'edit', 'delete', 'export', 'import', 'approve', 'assign', 'manage'];

export default function RolesPermissions() {
  // ─── Main Page State ───
  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // all | system | custom
  const [statusFilter, setStatusFilter] = useState('all'); // all | Active | Inactive
  const [assignedFilter, setAssignedFilter] = useState('all'); // all | assigned | unassigned
  const [sortBy, setSortBy] = useState('recent'); // recent | name_asc | name_desc | users_desc | users_asc

  // ─── Manage Modal State ───
  const [manageRole, setManageRole] = useState(null); // The role currently opened in Large Manage Modal
  const [activeTab, setActiveTab] = useState('overview'); // overview | permissions | users | activity
  const [rolePermissions, setRolePermissions] = useState([]); // Array of modules with resourcePermissions
  const [originalPermissions, setOriginalPermissions] = useState([]); // Baseline for diff & change tracking
  const [assignedUsers, setAssignedUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userDeptFilter, setUserDeptFilter] = useState('all');
  const [activityLogs, setActivityLogs] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  // Permission Matrix Filter & Expand State
  const [permSearch, setPermSearch] = useState('');
  const [permModuleFilter, setPermModuleFilter] = useState('all'); // all | enabled | disabled
  const [expandedModules, setExpandedModules] = useState({});
  const [savingPermissions, setSavingPermissions] = useState(false);
  const [showDiffModal, setShowDiffModal] = useState(false);

  // ─── Dialog Modals (Create, Edit, Duplicate) ───
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', description: '' });
  const [creating, setCreating] = useState(false);

  const [showEditModal, setShowEditModal] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', description: '' });
  const [updating, setUpdating] = useState(false);

  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [duplicatingRole, setDuplicatingRole] = useState(null);
  const [duplicateForm, setDuplicateForm] = useState({ name: '', description: '' });
  const [duplicating, setDuplicating] = useState(false);

  // ─── Data Loading ───
  const fetchRolesAndModules = useCallback(async () => {
    setLoading(true);
    try {
      const [rolesRes, modulesRes] = await Promise.all([
        apiClient.get('/rbac/roles'),
        apiClient.get('/rbac/modules').catch(() => ({ data: { data: [] } })),
      ]);
      setRoles(rolesRes.data?.data || []);
      setModules(modulesRes.data?.data || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load roles and modules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRolesAndModules();
  }, [fetchRolesAndModules]);

  // Flash message helper
  const showToast = (msg, isErr = false) => {
    if (isErr) {
      setError(msg);
      setTimeout(() => setError(''), 5000);
    } else {
      setSuccessMsg(msg);
      setTimeout(() => setSuccessMsg(''), 4000);
    }
  };

  // ─── Open Large Manage Modal ───
  const handleOpenManageModal = async (role, initialTab = 'overview') => {
    try {
      const res = await apiClient.get(`/rbac/roles/${role._id}`);
      const fullRole = res.data?.data || role;
      setManageRole(fullRole);
      setActiveTab(initialTab);

      // Deep copy permissions
      const perms = JSON.parse(JSON.stringify(fullRole.permissions || []));
      setRolePermissions(perms);
      setOriginalPermissions(JSON.parse(JSON.stringify(perms)));

      // Expand all modules by default
      const initialExpanded = {};
      perms.forEach((m) => {
        initialExpanded[m.moduleId] = true;
      });
      setExpandedModules(initialExpanded);

      // Pre-fetch users & activity in background
      fetchRoleUsers(role._id);
      fetchRoleActivity(role._id);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load role details.', true);
    }
  };

  const handleCloseManageModal = () => {
    setManageRole(null);
    setRolePermissions([]);
    setOriginalPermissions([]);
    setAssignedUsers([]);
    setActivityLogs([]);
  };

  // Fetch Users for Tab 3
  const fetchRoleUsers = async (roleId) => {
    setLoadingUsers(true);
    try {
      const res = await apiClient.get(`/rbac/roles/${roleId}/users`);
      setAssignedUsers(res.data?.data || []);
    } catch {
      setAssignedUsers([]);
    } finally {
      setLoadingUsers(false);
    }
  };

  // Fetch Activity for Tab 4
  const fetchRoleActivity = async (roleId) => {
    setLoadingActivity(true);
    try {
      const res = await apiClient.get(`/rbac/roles/${roleId}/activity`);
      setActivityLogs(res.data?.data || []);
    } catch {
      setActivityLogs([]);
    } finally {
      setLoadingActivity(false);
    }
  };

  // ─── Permission Matrix Handlers ───
  const handleToggleModule = (moduleId) => {
    if (manageRole?.isProtected) return;
    setRolePermissions((prev) =>
      prev.map((m) =>
        m.moduleId === moduleId ? { ...m, moduleEnabled: !m.moduleEnabled } : m
      )
    );
  };

  const handleToggleAction = (moduleId, resourceKey, action) => {
    if (manageRole?.isProtected) return;
    setRolePermissions((prev) =>
      prev.map((m) => {
        if (m.moduleId !== moduleId) return m;
        return {
          ...m,
          resourcePermissions: m.resourcePermissions.map((r) => {
            if (r.resourceKey !== resourceKey) return r;
            const currentVal = Boolean(r.actions?.[action]);
            return {
              ...r,
              actions: {
                ...r.actions,
                [action]: !currentVal,
              },
            };
          }),
        };
      })
    );
  };

  const handleSelectAllInModule = (moduleId, state = true) => {
    if (manageRole?.isProtected) return;
    setRolePermissions((prev) =>
      prev.map((m) => {
        if (m.moduleId !== moduleId) return m;
        return {
          ...m,
          moduleEnabled: state ? true : m.moduleEnabled,
          resourcePermissions: m.resourcePermissions.map((r) => {
            const updatedActions = {};
            RBAC_ACTIONS.forEach((act) => {
              updatedActions[act] = state;
            });
            return { ...r, actions: updatedActions };
          }),
        };
      })
    );
  };

  const handleToggleExpandModule = (moduleId) => {
    setExpandedModules((prev) => ({
      ...prev,
      [moduleId]: !prev[moduleId],
    }));
  };

  const handleExpandAll = (expand = true) => {
    const updated = {};
    rolePermissions.forEach((m) => {
      updated[m.moduleId] = expand;
    });
    setExpandedModules(updated);
  };

  const handleResetPermissions = () => {
    setRolePermissions(JSON.parse(JSON.stringify(originalPermissions)));
  };

  // Compute Diff between original and modified permissions
  const permissionDiffs = useMemo(() => {
    const diffs = [];
    if (!originalPermissions.length || !rolePermissions.length) return diffs;

    rolePermissions.forEach((m) => {
      const origM = originalPermissions.find((x) => x.moduleId === m.moduleId);
      if (!origM) return;

      if (origM.moduleEnabled !== m.moduleEnabled) {
        diffs.push({
          module: m.moduleKey,
          target: 'Module Status',
          change: m.moduleEnabled ? 'Enabled' : 'Disabled',
          type: m.moduleEnabled ? 'add' : 'remove',
        });
      }

      m.resourcePermissions.forEach((r) => {
        const origR = origM.resourcePermissions.find((x) => x.resourceKey === r.resourceKey);
        if (!origR) return;

        RBAC_ACTIONS.forEach((act) => {
          const was = Boolean(origR.actions?.[act]);
          const isNow = Boolean(r.actions?.[act]);
          if (was !== isNow) {
            diffs.push({
              module: m.moduleKey,
              target: `${r.resourceName || r.resourceKey} → ${act.toUpperCase()}`,
              change: isNow ? 'Granted' : 'Revoked',
              type: isNow ? 'add' : 'remove',
            });
          }
        });
      });
    });

    return diffs;
  }, [originalPermissions, rolePermissions]);

  const hasUnsavedPermissions = permissionDiffs.length > 0;

  // Save Permissions to Backend
  const handleSavePermissions = async () => {
    if (manageRole?.isProtected) return;
    setSavingPermissions(true);
    try {
      await apiClient.put(`/rbac/roles/${manageRole._id}/permissions`, {
        permissions: rolePermissions,
      });

      // Update baseline
      setOriginalPermissions(JSON.parse(JSON.stringify(rolePermissions)));
      setShowDiffModal(false);
      showToast(`Permissions for "${manageRole.name}" updated successfully.`);

      // Refresh role list to update module/permission counts
      fetchRolesAndModules();
      fetchRoleActivity(manageRole._id);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save permissions.', true);
    } finally {
      setSavingPermissions(false);
    }
  };

  // ─── Role Lifecycle: Create Role ───
  const handleCreateRole = async (e) => {
    e.preventDefault();
    if (!createForm.name.trim()) return;
    setCreating(true);
    try {
      const res = await apiClient.post('/rbac/roles', {
        name: createForm.name.trim(),
        description: createForm.description.trim(),
      });
      setShowCreateModal(false);
      setCreateForm({ name: '', description: '' });
      showToast(`Role "${res.data?.data?.name}" created successfully.`);
      await fetchRolesAndModules();

      // Open manage modal for the new role immediately
      if (res.data?.data?._id) {
        handleOpenManageModal(res.data.data, 'permissions');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create role.', true);
    } finally {
      setCreating(false);
    }
  };

  // ─── Role Lifecycle: Edit Role ───
  const handleOpenEditModal = (role) => {
    setEditingRole(role);
    setEditForm({ name: role.name || '', description: role.description || '' });
    setShowEditModal(true);
  };

  const handleUpdateRole = async (e) => {
    e.preventDefault();
    if (!editingRole) return;
    setUpdating(true);
    try {
      const res = await apiClient.patch(`/rbac/roles/${editingRole._id}`, {
        name: editForm.name.trim(),
        description: editForm.description.trim(),
      });
      setShowEditModal(false);
      showToast(`Role "${res.data?.data?.name}" updated successfully.`);
      fetchRolesAndModules();
      if (manageRole?._id === editingRole._id) {
        setManageRole((prev) => ({ ...prev, ...res.data?.data }));
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update role.', true);
    } finally {
      setUpdating(false);
    }
  };

  // ─── Role Lifecycle: Duplicate Role ───
  const handleOpenDuplicateModal = (role) => {
    setDuplicatingRole(role);
    setDuplicateForm({
      name: `${role.name} (Copy)`,
      description: `Cloned from ${role.name}. ${role.description || ''}`.trim(),
    });
    setShowDuplicateModal(true);
  };

  const handleDuplicateRole = async (e) => {
    e.preventDefault();
    if (!duplicatingRole) return;
    setDuplicating(true);
    try {
      const res = await apiClient.post(`/rbac/roles/${duplicatingRole._id}/duplicate`, {
        name: duplicateForm.name.trim(),
        description: duplicateForm.description.trim(),
      });
      setShowDuplicateModal(false);
      showToast(`Role duplicated as "${res.data?.data?.name}".`);
      await fetchRolesAndModules();
      if (res.data?.data?._id) {
        handleOpenManageModal(res.data.data, 'permissions');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to duplicate role.', true);
    } finally {
      setDuplicating(false);
    }
  };

  // ─── Role Lifecycle: Toggle Active / Inactive Status ───
  const handleToggleRoleStatus = async (role) => {
    if (role.isProtected) {
      showToast('Protected system roles cannot be deactivated.', true);
      return;
    }
    const newStatus = role.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await apiClient.patch(`/rbac/roles/${role._id}/status`, { status: newStatus });
      showToast(`Role "${role.name}" is now ${newStatus}.`);
      setRoles((prev) =>
        prev.map((r) => (r._id === role._id ? { ...r, status: newStatus } : r))
      );
      if (manageRole?._id === role._id) {
        setManageRole((prev) => ({ ...prev, status: newStatus }));
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update role status.', true);
    }
  };

  // ─── Dynamic Statistics (KPIs) ───
  const stats = useMemo(() => {
    const totalRoles = roles.length;
    const activeRoles = roles.filter((r) => r.status === 'Active').length;
    const customRoles = roles.filter((r) => r.type === 'custom').length;
    const assignedUsersCount = roles.reduce((sum, r) => sum + (r.usersCount || 0), 0);
    const systemModulesCount = modules.length || 10;
    return { totalRoles, activeRoles, customRoles, assignedUsersCount, systemModulesCount };
  }, [roles, modules]);

  // ─── Filtered & Sorted Roles Directory ───
  const filteredRoles = useMemo(() => {
    const list = roles.filter((role) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        role.name.toLowerCase().includes(q) ||
        role.key.toLowerCase().includes(q) ||
        (role.description && role.description.toLowerCase().includes(q));

      const matchType =
        typeFilter === 'all' ||
        (typeFilter === 'system' && role.type !== 'custom') ||
        (typeFilter === 'custom' && role.type === 'custom');

      const matchStatus = statusFilter === 'all' || role.status === statusFilter;

      const userCount = Number(role.usersCount) || 0;
      const matchAssigned =
        assignedFilter === 'all' ||
        (assignedFilter === 'assigned' && userCount > 0) ||
        (assignedFilter === 'unassigned' && userCount === 0);

      return matchQuery && matchType && matchStatus && matchAssigned;
    });

    return list.sort((a, b) => {
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'name_desc') {
        return b.name.localeCompare(a.name);
      }
      if (sortBy === 'users_desc') {
        return (Number(b.usersCount) || 0) - (Number(a.usersCount) || 0);
      }
      if (sortBy === 'users_asc') {
        return (Number(a.usersCount) || 0) - (Number(b.usersCount) || 0);
      }
      const dateA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const dateB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return dateB - dateA;
    });
  }, [roles, searchQuery, typeFilter, statusFilter, assignedFilter, sortBy]);

  // ─── Filtered Modules for Permissions Tab ───
  const visiblePermissions = useMemo(() => {
    return rolePermissions.filter((m) => {
      const q = permSearch.toLowerCase().trim();
      const matchQ =
        !q ||
        m.moduleKey.toLowerCase().includes(q) ||
        m.resourcePermissions.some(
          (r) =>
            r.resourceKey.toLowerCase().includes(q) ||
            (r.resourceName && r.resourceName.toLowerCase().includes(q))
        );

      const matchStatus =
        permModuleFilter === 'all' ||
        (permModuleFilter === 'enabled' && m.moduleEnabled) ||
        (permModuleFilter === 'disabled' && !m.moduleEnabled);

      return matchQ && matchStatus;
    });
  }, [rolePermissions, permSearch, permModuleFilter]);

  // ─── Filtered Assigned Users for Tab 3 ───
  const filteredAssignedUsers = useMemo(() => {
    return assignedUsers.filter((u) => {
      const q = userSearchQuery.toLowerCase().trim();
      const matchQ =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.designation && u.designation.toLowerCase().includes(q));

      const matchDept = userDeptFilter === 'all' || u.department === userDeptFilter;
      return matchQ && matchDept;
    });
  }, [assignedUsers, userSearchQuery, userDeptFilter]);

  // User Department list for Tab 3 filter dropdown
  const userDepartments = useMemo(() => {
    const set = new Set();
    assignedUsers.forEach((u) => {
      if (u.department) set.add(u.department);
    });
    return Array.from(set).sort();
  }, [assignedUsers]);

  return (
    <SuperAdminLayout pageTitle="Roles & Permissions">
      <div className="sa-roles-container">
        {/* Subheader & Top Action (Single Clean Description, No Repeated H1 Title) */}
        <div className="sa-roles-header">
          <div className="sa-roles-header-left">
            <p className="sa-roles-subtitle">
              Configure system roles, access policies, module permissions, and governance controls.
            </p>
          </div>
          <div className="sa-roles-header-actions">
            <button
              type="button"
              className="sa-btn-primary"
              onClick={() => setShowCreateModal(true)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="15" height="15">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Create Role
            </button>
          </div>
        </div>

        {/* Global Notifications / Errors */}
        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '0.65rem 0.9rem', borderRadius: '8px', marginBottom: '0.85rem', fontSize: '0.83rem' }}>
            ⚠️ {error}
          </div>
        )}
        {successMsg && (
          <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', padding: '0.65rem 0.9rem', borderRadius: '8px', marginBottom: '0.85rem', fontSize: '0.83rem' }}>
            ✓ {successMsg}
          </div>
        )}

        {/* 5 Dynamic KPI Cards */}
        <div className="sa-roles-kpi-grid">
          <div className="sa-roles-kpi-card">
            <div className="sa-roles-kpi-icon orange">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>
            <div className="sa-roles-kpi-content">
              <span className="sa-roles-kpi-label">Total Roles</span>
              <span className="sa-roles-kpi-val">{stats.totalRoles}</span>
              <span className="sa-roles-kpi-sub">System & Custom definitions</span>
            </div>
          </div>

          <div className="sa-roles-kpi-card">
            <div className="sa-roles-kpi-icon emerald">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M8 12l2.5 2.5L16 9" />
              </svg>
            </div>
            <div className="sa-roles-kpi-content">
              <span className="sa-roles-kpi-label">Active Roles</span>
              <span className="sa-roles-kpi-val">{stats.activeRoles}</span>
              <span className="sa-roles-kpi-sub">Enforced in access check</span>
            </div>
          </div>

          <div className="sa-roles-kpi-card">
            <div className="sa-roles-kpi-icon purple">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </div>
            <div className="sa-roles-kpi-content">
              <span className="sa-roles-kpi-label">Custom Roles</span>
              <span className="sa-roles-kpi-val">{stats.customRoles}</span>
              <span className="sa-roles-kpi-sub">User-created role profiles</span>
            </div>
          </div>

          <div className="sa-roles-kpi-card">
            <div className="sa-roles-kpi-icon blue">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <div className="sa-roles-kpi-content">
              <span className="sa-roles-kpi-label">Assigned Users</span>
              <span className="sa-roles-kpi-val">{stats.assignedUsersCount}</span>
              <span className="sa-roles-kpi-sub">Across all departments</span>
            </div>
          </div>

          <div className="sa-roles-kpi-card">
            <div className="sa-roles-kpi-icon amber">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="7" height="7" />
                <rect x="14" y="3" width="7" height="7" />
                <rect x="14" y="14" width="7" height="7" />
                <rect x="3" y="14" width="7" height="7" />
              </svg>
            </div>
            <div className="sa-roles-kpi-content">
              <span className="sa-roles-kpi-label">System Modules</span>
              <span className="sa-roles-kpi-val">{stats.systemModulesCount}</span>
              <span className="sa-roles-kpi-sub">Catalog modules protected</span>
            </div>
          </div>
        </div>

        {/* Search & Filter Toolbar Card (Utilizing Horizontal Space with Dedicated Controls) */}
        <div className="sa-roles-toolbar-card">
          <div className="sa-roles-toolbar-row">
            {/* Search Input */}
            <div className="sa-roles-search-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                placeholder="Search roles by title, key, or description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="sa-roles-search-clear"
                  onClick={() => setSearchQuery('')}
                  title="Clear search"
                >
                  &times;
                </button>
              )}
            </div>

            {/* Filter Group: Assigned Users, Role Type, Status, Sort By */}
            <div className="sa-roles-filters-group">
              {/* Assigned Users Filter */}
              <select
                className="sa-roles-select"
                value={assignedFilter}
                onChange={(e) => setAssignedFilter(e.target.value)}
                aria-label="Filter by assigned users"
                title="Filter by assigned user status"
              >
                <option value="all">All Roles</option>
                <option value="assigned">
                  Assigned Roles ({roles.filter((r) => (r.usersCount || 0) > 0).length})
                </option>
                <option value="unassigned">
                  Unassigned Roles ({roles.filter((r) => !(r.usersCount || 0)).length})
                </option>
              </select>

              {/* Role Type Filter */}
              <select
                className="sa-roles-select"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter by role type"
                title="Filter by system or custom classification"
              >
                <option value="all">All Role Types</option>
                <option value="system">System Roles</option>
                <option value="custom">Custom Roles</option>
              </select>

              {/* Status Filter */}
              <select
                className="sa-roles-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                title="Filter by active or inactive status"
              >
                <option value="all">All Statuses</option>
                <option value="Active">Active Status</option>
                <option value="Inactive">Inactive Status</option>
              </select>

              {/* Sort By Dropdown */}
              <select
                className="sa-roles-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort roles"
                title="Sort directory records"
              >
                <option value="recent">Recently Updated</option>
                <option value="name_asc">Role Name (A–Z)</option>
                <option value="name_desc">Role Name (Z–A)</option>
                <option value="users_desc">Most Assigned Users</option>
                <option value="users_asc">Least Assigned Users</option>
              </select>
            </div>
          </div>

          {/* Secondary Summary & Active Filter Tags Strip */}
          <div className="sa-roles-toolbar-summary">
            <div className="sa-toolbar-summary-left">
              <span className="sa-toolbar-count">
                Showing <strong>{filteredRoles.length}</strong> of <strong>{roles.length}</strong> Roles
              </span>

              {searchQuery && (
                <span className="sa-filter-tag">
                  Search: &ldquo;{searchQuery}&rdquo;
                  <button type="button" className="sa-filter-tag-remove" onClick={() => setSearchQuery('')}>&times;</button>
                </span>
              )}
              {assignedFilter !== 'all' && (
                <span className="sa-filter-tag">
                  Users: {assignedFilter === 'assigned' ? 'Assigned' : 'Unassigned'}
                  <button type="button" className="sa-filter-tag-remove" onClick={() => setAssignedFilter('all')}>&times;</button>
                </span>
              )}
              {typeFilter !== 'all' && (
                <span className="sa-filter-tag">
                  Type: {typeFilter === 'system' ? 'System' : 'Custom'}
                  <button type="button" className="sa-filter-tag-remove" onClick={() => setTypeFilter('all')}>&times;</button>
                </span>
              )}
              {statusFilter !== 'all' && (
                <span className="sa-filter-tag">
                  Status: {statusFilter}
                  <button type="button" className="sa-filter-tag-remove" onClick={() => setStatusFilter('all')}>&times;</button>
                </span>
              )}
              {sortBy !== 'recent' && (
                <span className="sa-filter-tag">
                  Sorted: {sortBy === 'name_asc' ? 'Name (A–Z)' : sortBy === 'name_desc' ? 'Name (Z–A)' : sortBy === 'users_desc' ? 'Most Users' : 'Least Users'}
                  <button type="button" className="sa-filter-tag-remove" onClick={() => setSortBy('recent')}>&times;</button>
                </span>
              )}

              {(searchQuery || typeFilter !== 'all' || statusFilter !== 'all' || assignedFilter !== 'all' || sortBy !== 'recent') && (
                <button
                  type="button"
                  className="sa-toolbar-clear-btn"
                  onClick={() => {
                    setSearchQuery('');
                    setTypeFilter('all');
                    setStatusFilter('all');
                    setAssignedFilter('all');
                    setSortBy('recent');
                  }}
                >
                  Clear All Filters
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Roles Directory Table */}
        <div className="sa-roles-table-card">
          <div className="sa-roles-table-wrap">
            <table className="sa-roles-table">
              <colgroup>
                <col style={{ width: '205px' }} />
                <col style={{ width: '260px' }} />
                <col style={{ width: '115px' }} />
                <col style={{ width: '125px' }} />
                <col style={{ width: '130px' }} />
                <col style={{ width: '120px' }} />
                <col style={{ width: '110px' }} />
                <col style={{ width: '190px' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Role Name & Code</th>
                  <th>Description</th>
                  <th>Role Type</th>
                  <th style={{ textAlign: 'center' }}>Assigned Users</th>
                  <th style={{ textAlign: 'center' }}>Enabled Modules</th>
                  <th style={{ textAlign: 'center' }}>Permissions</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                      Loading enterprise roles catalog...
                    </td>
                  </tr>
                ) : filteredRoles.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                      No roles match the selected criteria.
                    </td>
                  </tr>
                ) : (
                  filteredRoles.map((role) => (
                    <tr key={role._id}>
                      {/* Name & Key */}
                      <td>
                        <div className="sa-role-name-cell">
                          <div className="sa-role-name-row">
                            <span className="sa-role-title" title={role.name}>{role.name}</span>
                            {role.isProtected && <span className="sa-badge protected">Protected</span>}
                          </div>
                          <span className="sa-role-key-pill" title={role.key}>{role.key}</span>
                        </div>
                      </td>

                      {/* Description */}
                      <td>
                        <span className="sa-role-desc" title={role.description || 'No description provided.'}>
                          {role.description || 'No description provided.'}
                        </span>
                      </td>

                      {/* Role Type */}
                      <td>
                        <span className={`sa-badge ${role.type === 'custom' ? 'custom' : 'system'}`}>
                          {role.type === 'custom' ? 'Custom' : 'System'}
                        </span>
                      </td>

                      {/* Assigned Users */}
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="sa-metric-pill"
                          style={{ cursor: 'pointer', border: '1px solid #e2e8f0' }}
                          onClick={() => handleOpenManageModal(role, 'users')}
                          title="View assigned users"
                        >
                          👥 {role.usersCount || 0}
                        </button>
                      </td>

                      {/* Enabled Modules */}
                      <td style={{ textAlign: 'center' }}>
                        <span className="sa-metric-pill" title={`${role.modulesCount || 0} of ${stats.systemModulesCount} modules enabled`}>
                          📦 {role.modulesCount || 0} / {stats.systemModulesCount}
                        </span>
                      </td>

                      {/* Permissions */}
                      <td style={{ textAlign: 'center' }}>
                        <span className="sa-metric-pill" title={`${role.permissionsCount || 0} actions granted`}>
                          🔑 {role.permissionsCount || 0}
                        </span>
                      </td>

                      {/* Status */}
                      <td style={{ textAlign: 'center' }}>
                        <span className={`sa-badge ${role.status === 'Active' ? 'active' : 'inactive'}`}>
                          {role.status === 'Active' ? '● Active' : '○ Inactive'}
                        </span>
                      </td>

                      {/* Actions: STRICTLY HORIZONTAL BUTTON ROW */}
                      <td style={{ textAlign: 'center' }}>
                        <div className="sa-roles-actions-row">
                          {/* Manage Button -> Opens Large Modal */}
                          <button
                            type="button"
                            className="sa-btn-table-manage"
                            onClick={() => handleOpenManageModal(role, 'overview')}
                            title="Open Role Management Modal"
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="13" height="13">
                              <circle cx="12" cy="12" r="3" />
                              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                            </svg>
                            Manage
                          </button>

                          {/* Edit Details Button */}
                          <button
                            type="button"
                            className="sa-btn-table-icon"
                            onClick={() => handleOpenEditModal(role)}
                            disabled={role.isProtected}
                            title={role.isProtected ? 'Protected system role cannot be edited' : 'Edit role details'}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>

                          {/* Duplicate Role Button */}
                          <button
                            type="button"
                            className="sa-btn-table-icon"
                            onClick={() => handleOpenDuplicateModal(role)}
                            title="Duplicate role with permissions"
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                            </svg>
                          </button>

                          {/* Activate / Deactivate Toggle Button */}
                          <button
                            type="button"
                            className="sa-btn-table-icon"
                            onClick={() => handleToggleRoleStatus(role)}
                            disabled={role.isProtected}
                            title={
                              role.isProtected
                                ? 'Protected system role cannot be deactivated'
                                : role.status === 'Active'
                                ? 'Deactivate role'
                                : 'Activate role'
                            }
                          >
                            {role.status === 'Active' ? (
                              <svg viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="2">
                                <circle cx="12" cy="12" r="10" />
                                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                              </svg>
                            ) : (
                              <svg viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2">
                                <circle cx="12" cy="12" r="10" />
                                <path d="M8 12l2.5 2.5L16 9" />
                              </svg>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════════════════
           THE LARGE MANAGE MODAL (~92% WIDTH, POPUP-BASED MANAGEMENT)
           ═══════════════════════════════════════════════════════════════════ */}
        {manageRole && (
          <div className="sa-role-modal-backdrop" onClick={handleCloseManageModal}>
            <div
              className="sa-role-modal-card"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="sa-role-modal-header">
                <div className="sa-role-modal-header-info">
                  <h2 className="sa-role-modal-title">{manageRole.name}</h2>
                  <span className="sa-role-key-pill">{manageRole.key}</span>
                  <span className={`sa-badge ${manageRole.type === 'custom' ? 'custom' : 'system'}`}>
                    {manageRole.type === 'custom' ? 'Custom Role' : 'System Role'}
                  </span>
                  {manageRole.isProtected && <span className="sa-badge protected">Protected System Role</span>}
                  <span className={`sa-badge ${manageRole.status === 'Active' ? 'active' : 'inactive'}`}>
                    {manageRole.status === 'Active' ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <button
                  type="button"
                  className="sa-role-modal-close-btn"
                  onClick={handleCloseManageModal}
                  title="Close modal"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>

              {/* Internal Modal Tabs Bar */}
              <div className="sa-role-modal-tabs">
                <button
                  type="button"
                  className={`sa-role-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setActiveTab('overview')}
                >
                  📊 Overview
                </button>
                <button
                  type="button"
                  className={`sa-role-tab-btn ${activeTab === 'permissions' ? 'active' : ''}`}
                  onClick={() => setActiveTab('permissions')}
                >
                  🔐 Permissions Matrix
                  {hasUnsavedPermissions && (
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ea580c' }} />
                  )}
                </button>
                <button
                  type="button"
                  className={`sa-role-tab-btn ${activeTab === 'users' ? 'active' : ''}`}
                  onClick={() => setActiveTab('users')}
                >
                  👥 Assigned Users
                  <span className="sa-role-tab-count">{assignedUsers.length}</span>
                </button>
                <button
                  type="button"
                  className={`sa-role-tab-btn ${activeTab === 'activity' ? 'active' : ''}`}
                  onClick={() => setActiveTab('activity')}
                >
                  📜 Activity History
                  <span className="sa-role-tab-count">{activityLogs.length}</span>
                </button>
              </div>

              {/* Modal Body */}
              <div className="sa-role-modal-body">
                {/* ─── TAB 1: OVERVIEW ─── */}
                {activeTab === 'overview' && (
                  <div>
                    {manageRole.isProtected && (
                      <div className="sa-protected-banner">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                        <div>
                          <strong>Protected System Role:</strong> Super Admin is permanently protected to guarantee system safety and continuous platform access. Core permissions and status cannot be restricted.
                        </div>
                      </div>
                    )}

                    <div className="sa-overview-grid">
                      <div className="sa-overview-card">
                        <h3>Role Specifications</h3>
                        <div className="sa-detail-list">
                          <div className="sa-detail-item">
                            <span className="sa-detail-label">Display Name</span>
                            <span className="sa-detail-value">{manageRole.name}</span>
                          </div>
                          <div className="sa-detail-item">
                            <span className="sa-detail-label">System Key</span>
                            <span className="sa-detail-value font-mono">{manageRole.key}</span>
                          </div>
                          <div className="sa-detail-item">
                            <span className="sa-detail-label">Role Classification</span>
                            <span className="sa-detail-value">
                              {manageRole.type === 'custom' ? 'Custom Enterprise Role' : 'Core System Role'}
                            </span>
                          </div>
                          <div className="sa-detail-item">
                            <span className="sa-detail-label">Status</span>
                            <span className="sa-detail-value">{manageRole.status}</span>
                          </div>
                          <div className="sa-detail-item" style={{ gridColumn: 'span 2' }}>
                            <span className="sa-detail-label">Description</span>
                            <span className="sa-detail-value">
                              {manageRole.description || 'No formal description attached to this role.'}
                            </span>
                          </div>
                          <div className="sa-detail-item">
                            <span className="sa-detail-label">Created At</span>
                            <span className="sa-detail-value">
                              {manageRole.createdAt ? new Date(manageRole.createdAt).toLocaleDateString() : '—'}
                            </span>
                          </div>
                          <div className="sa-detail-item">
                            <span className="sa-detail-label">Last Modified</span>
                            <span className="sa-detail-value">
                              {manageRole.updatedAt ? new Date(manageRole.updatedAt).toLocaleDateString() : '—'}
                            </span>
                          </div>
                        </div>

                        <div style={{ marginTop: '1.5rem', display: 'flex', gap: '0.65rem' }}>
                          <button
                            type="button"
                            className="sa-btn-secondary"
                            onClick={() => handleOpenDuplicateModal(manageRole)}
                          >
                            Duplicate This Role
                          </button>
                          {!manageRole.isProtected && (
                            <button
                              type="button"
                              className="sa-btn-secondary"
                              onClick={() => handleOpenEditModal(manageRole)}
                            >
                              Edit Metadata
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="sa-overview-card">
                        <h3>Privilege Overview</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                          <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>
                              Assigned Accounts
                            </div>
                            <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a' }}>
                              {assignedUsers.length}
                            </div>
                            <button
                              type="button"
                              style={{ background: 'none', border: 'none', color: '#ea580c', fontSize: '0.76rem', fontWeight: 600, padding: 0, cursor: 'pointer', marginTop: 4 }}
                              onClick={() => setActiveTab('users')}
                            >
                              View Roster →
                            </button>
                          </div>

                          <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>
                              Enabled Modules
                            </div>
                            <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a' }}>
                              {rolePermissions.filter((m) => m.moduleEnabled).length} / {rolePermissions.length}
                            </div>
                            <button
                              type="button"
                              style={{ background: 'none', border: 'none', color: '#ea580c', fontSize: '0.76rem', fontWeight: 600, padding: 0, cursor: 'pointer', marginTop: 4 }}
                              onClick={() => setActiveTab('permissions')}
                            >
                              Configure Permissions →
                            </button>
                          </div>

                          <div style={{ padding: '0.85rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>
                              Total Granted Actions
                            </div>
                            <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a' }}>
                              {rolePermissions.reduce(
                                (tot, m) =>
                                  tot +
                                  m.resourcePermissions.reduce(
                                    (sum, r) => sum + Object.values(r.actions || {}).filter(Boolean).length,
                                    0
                                  ),
                                0
                              )}
                            </div>
                            <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Across all system submodules</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ─── TAB 2: PERMISSIONS MATRIX ─── */}
                {activeTab === 'permissions' && (
                  <div>
                    {/* Matrix Toolbar */}
                    <div className="sa-perm-toolbar">
                      <div className="sa-perm-search">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="15" height="15">
                          <circle cx="11" cy="11" r="8" />
                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                        <input
                          type="text"
                          placeholder="Filter modules or features by keyword..."
                          value={permSearch}
                          onChange={(e) => setPermSearch(e.target.value)}
                        />
                      </div>

                      <div className="sa-perm-quick-actions">
                        <select
                          className="sa-roles-select"
                          value={permModuleFilter}
                          onChange={(e) => setPermModuleFilter(e.target.value)}
                          style={{ padding: '0.35rem 0.65rem' }}
                        >
                          <option value="all">All Modules</option>
                          <option value="enabled">Only Enabled</option>
                          <option value="disabled">Only Disabled</option>
                        </select>

                        <button
                          type="button"
                          className="sa-perm-btn-sm"
                          onClick={() => handleExpandAll(true)}
                        >
                          Expand All
                        </button>
                        <button
                          type="button"
                          className="sa-perm-btn-sm"
                          onClick={() => handleExpandAll(false)}
                        >
                          Collapse All
                        </button>
                      </div>
                    </div>

                    {/* Permissions Accordion / Modules */}
                    {visiblePermissions.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                        No modules match your search filter.
                      </div>
                    ) : (
                      visiblePermissions.map((mod) => {
                        const isExpanded = Boolean(expandedModules[mod.moduleId]);
                        const grantedInModule = mod.resourcePermissions.reduce(
                          (acc, r) => acc + Object.values(r.actions || {}).filter(Boolean).length,
                          0
                        );

                        return (
                          <div
                            key={mod.moduleId}
                            className={`sa-perm-module-card ${isExpanded ? 'expanded' : ''}`}
                          >
                            <div
                              className="sa-perm-module-header"
                              onClick={() => handleToggleExpandModule(mod.moduleId)}
                            >
                              <div className="sa-perm-module-title-wrap">
                                <label
                                  className="sa-perm-action-checkbox-label"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="checkbox"
                                    className="sa-perm-action-checkbox"
                                    checked={mod.moduleEnabled}
                                    disabled={manageRole.isProtected}
                                    onChange={() => handleToggleModule(mod.moduleId)}
                                    title="Toggle entire module access"
                                  />
                                </label>
                                <span className="sa-perm-module-title">
                                  {mod.moduleKey.replace(/_/g, ' ')}
                                </span>
                                <span className="sa-perm-module-key">{mod.moduleKey}</span>
                                <span className={`sa-badge ${mod.moduleEnabled ? 'active' : 'inactive'}`}>
                                  {mod.moduleEnabled ? 'Enabled' : 'Disabled'}
                                </span>
                              </div>

                              <div className="sa-perm-module-actions" onClick={(e) => e.stopPropagation()}>
                                <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                                  {grantedInModule} granted
                                </span>

                                {!manageRole.isProtected && (
                                  <>
                                    <button
                                      type="button"
                                      className="sa-perm-btn-sm"
                                      onClick={() => handleSelectAllInModule(mod.moduleId, true)}
                                    >
                                      Select All
                                    </button>
                                    <button
                                      type="button"
                                      className="sa-perm-btn-sm"
                                      onClick={() => handleSelectAllInModule(mod.moduleId, false)}
                                    >
                                      Clear
                                    </button>
                                  </>
                                )}

                                <span
                                  className={`sa-perm-chevron ${isExpanded ? 'open' : ''}`}
                                  onClick={() => handleToggleExpandModule(mod.moduleId)}
                                >
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <polyline points="6 9 12 15 18 9" />
                                  </svg>
                                </span>
                              </div>
                            </div>

                            {/* Resource Table Matrix */}
                            {isExpanded && (
                              <div className="sa-perm-matrix-table-wrap">
                                <table className="sa-perm-matrix-table">
                                  <thead>
                                    <tr>
                                      <th style={{ width: '22%' }}>Feature / Resource</th>
                                      {RBAC_ACTIONS.map((action) => (
                                        <th key={action} style={{ textAlign: 'center' }}>
                                          {action}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {mod.resourcePermissions.map((res) => (
                                      <tr key={res.resourceKey}>
                                        <td>
                                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                                            <strong style={{ color: '#0f172a' }}>
                                              {res.resourceName || res.resourceKey}
                                            </strong>
                                            <small style={{ color: '#94a3b8', fontFamily: 'monospace' }}>
                                              {res.resourceKey}
                                            </small>
                                          </div>
                                        </td>

                                        {RBAC_ACTIONS.map((action) => {
                                          const checked = Boolean(res.actions?.[action]);
                                          return (
                                            <td key={action} style={{ textAlign: 'center' }}>
                                              <label className="sa-perm-action-checkbox-label">
                                                <input
                                                  type="checkbox"
                                                  className="sa-perm-action-checkbox"
                                                  checked={checked}
                                                  disabled={manageRole.isProtected || !mod.moduleEnabled}
                                                  onChange={() =>
                                                    handleToggleAction(mod.moduleId, res.resourceKey, action)
                                                  }
                                                  title={`${res.resourceName || res.resourceKey} → ${action}`}
                                                />
                                              </label>
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* ─── TAB 3: ASSIGNED USERS ─── */}
                {activeTab === 'users' && (
                  <div>
                    <div className="sa-perm-toolbar">
                      <div className="sa-perm-search">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="15" height="15">
                          <circle cx="11" cy="11" r="8" />
                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                        <input
                          type="text"
                          placeholder="Search assigned employees by name or email..."
                          value={userSearchQuery}
                          onChange={(e) => setUserSearchQuery(e.target.value)}
                        />
                      </div>

                      <select
                        className="sa-roles-select"
                        value={userDeptFilter}
                        onChange={(e) => setUserDeptFilter(e.target.value)}
                      >
                        <option value="all">All Departments</option>
                        {userDepartments.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </div>

                    {loadingUsers ? (
                      <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                        Loading accounts mapped to this role...
                      </div>
                    ) : filteredAssignedUsers.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                        No users currently assigned to this role matching filters.
                      </div>
                    ) : (
                      <table className="sa-assigned-users-table">
                        <thead>
                          <tr>
                            <th>Account Name</th>
                            <th>Email</th>
                            <th>Department</th>
                            <th>Designation</th>
                            <th>Type</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAssignedUsers.map((u) => (
                            <tr key={u._id}>
                              <td>
                                <strong style={{ color: '#0f172a' }}>{u.name}</strong>
                              </td>
                              <td style={{ color: '#475569' }}>{u.email}</td>
                              <td>{u.department}</td>
                              <td>{u.designation}</td>
                              <td>
                                <span className={`sa-badge ${u.accountType === 'employee' ? 'system' : 'custom'}`}>
                                  {u.accountType}
                                </span>
                              </td>
                              <td>
                                <span className={`sa-badge ${u.status === 'Active' ? 'active' : 'inactive'}`}>
                                  {u.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {/* ─── TAB 4: ACTIVITY HISTORY ─── */}
                {activeTab === 'activity' && (
                  <div>
                    {loadingActivity ? (
                      <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                        Loading audit trail logs...
                      </div>
                    ) : activityLogs.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                        No governance activity logs recorded for this role yet.
                      </div>
                    ) : (
                      <div className="sa-audit-list">
                        {activityLogs.map((log) => (
                          <div key={log._id} className="sa-audit-item">
                            <div className="sa-audit-main">
                              <span className="sa-audit-action">{log.action || 'Role Operation'}</span>
                              <span className="sa-audit-desc">{log.reason || 'Governance change logged'}</span>
                              <small style={{ color: '#94a3b8' }}>
                                Performed by: <strong>{log.performedByName || 'System Administrator'}</strong>
                              </small>
                            </div>
                            <span className="sa-audit-meta">
                              {log.date ? new Date(log.date).toLocaleString() : '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Sticky Footer (Only shown or actionable on Permissions tab) */}
              {activeTab === 'permissions' && (
                <div className="sa-role-modal-footer">
                  <div className="sa-role-modal-footer-status">
                    {hasUnsavedPermissions ? (
                      <span style={{ color: '#ea580c', fontWeight: 600 }}>
                        ⚠️ You have {permissionDiffs.length} unsaved permission change(s)
                      </span>
                    ) : (
                      <span style={{ color: '#059669', fontWeight: 500 }}>
                        ✓ All permissions are synced with backend policy
                      </span>
                    )}
                  </div>

                  <div className="sa-role-modal-footer-buttons">
                    <button
                      type="button"
                      className="sa-btn-secondary"
                      onClick={handleCloseManageModal}
                    >
                      Close
                    </button>

                    {hasUnsavedPermissions && !manageRole.isProtected && (
                      <button
                        type="button"
                        className="sa-btn-secondary"
                        onClick={handleResetPermissions}
                      >
                        Reset Changes
                      </button>
                    )}

                    {hasUnsavedPermissions && !manageRole.isProtected && (
                      <button
                        type="button"
                        className="sa-btn-secondary"
                        onClick={() => setShowDiffModal(true)}
                      >
                        Preview Changes ({permissionDiffs.length})
                      </button>
                    )}

                    {!manageRole.isProtected && (
                      <button
                        type="button"
                        className="sa-btn-primary"
                        disabled={savingPermissions || !hasUnsavedPermissions}
                        onClick={handleSavePermissions}
                      >
                        {savingPermissions ? 'Saving...' : 'Save Permissions'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── CREATE ROLE MODAL ─── */}
        {showCreateModal && (
          <div className="sa-dialog-backdrop" onClick={() => setShowCreateModal(false)}>
            <div className="sa-dialog-card" onClick={(e) => e.stopPropagation()}>
              <div className="sa-dialog-header">
                <h3>Create New Role</h3>
                <button
                  type="button"
                  className="sa-role-modal-close-btn"
                  onClick={() => setShowCreateModal(false)}
                >
                  &times;
                </button>
              </div>
              <form onSubmit={handleCreateRole}>
                <div className="sa-dialog-body">
                  <div className="sa-form-group">
                    <label className="sa-form-label">Role Name *</label>
                    <input
                      type="text"
                      className="sa-form-input"
                      placeholder="e.g., Senior QA Specialist"
                      required
                      value={createForm.name}
                      onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    />
                  </div>
                  <div className="sa-form-group">
                    <label className="sa-form-label">Description</label>
                    <textarea
                      className="sa-form-textarea"
                      rows="3"
                      placeholder="Brief summary of duties and privilege boundaries..."
                      value={createForm.description}
                      onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                    />
                  </div>
                </div>
                <div className="sa-dialog-footer">
                  <button
                    type="button"
                    className="sa-btn-secondary"
                    onClick={() => setShowCreateModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="sa-btn-primary"
                    disabled={creating || !createForm.name.trim()}
                  >
                    {creating ? 'Creating...' : 'Create Role'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── EDIT ROLE MODAL ─── */}
        {showEditModal && editingRole && (
          <div className="sa-dialog-backdrop" onClick={() => setShowEditModal(false)}>
            <div className="sa-dialog-card" onClick={(e) => e.stopPropagation()}>
              <div className="sa-dialog-header">
                <h3>Edit Role: {editingRole.name}</h3>
                <button
                  type="button"
                  className="sa-role-modal-close-btn"
                  onClick={() => setShowEditModal(false)}
                >
                  &times;
                </button>
              </div>
              <form onSubmit={handleUpdateRole}>
                <div className="sa-dialog-body">
                  <div className="sa-form-group">
                    <label className="sa-form-label">Role Name *</label>
                    <input
                      type="text"
                      className="sa-form-input"
                      required
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    />
                  </div>
                  <div className="sa-form-group">
                    <label className="sa-form-label">Description</label>
                    <textarea
                      className="sa-form-textarea"
                      rows="3"
                      value={editForm.description}
                      onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                    />
                  </div>
                </div>
                <div className="sa-dialog-footer">
                  <button
                    type="button"
                    className="sa-btn-secondary"
                    onClick={() => setShowEditModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="sa-btn-primary"
                    disabled={updating || !editForm.name.trim()}
                  >
                    {updating ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── DUPLICATE ROLE MODAL ─── */}
        {showDuplicateModal && duplicatingRole && (
          <div className="sa-dialog-backdrop" onClick={() => setShowDuplicateModal(false)}>
            <div className="sa-dialog-card" onClick={(e) => e.stopPropagation()}>
              <div className="sa-dialog-header">
                <h3>Duplicate Role: {duplicatingRole.name}</h3>
                <button
                  type="button"
                  className="sa-role-modal-close-btn"
                  onClick={() => setShowDuplicateModal(false)}
                >
                  &times;
                </button>
              </div>
              <form onSubmit={handleDuplicateRole}>
                <div className="sa-dialog-body">
                  <p style={{ fontSize: '0.82rem', color: '#64748b', marginTop: 0 }}>
                    This will clone all module configurations and granular action privileges from{' '}
                    <strong>{duplicatingRole.name}</strong> into a new independent role.
                  </p>
                  <div className="sa-form-group">
                    <label className="sa-form-label">New Role Name *</label>
                    <input
                      type="text"
                      className="sa-form-input"
                      required
                      value={duplicateForm.name}
                      onChange={(e) => setDuplicateForm({ ...duplicateForm, name: e.target.value })}
                    />
                  </div>
                  <div className="sa-form-group">
                    <label className="sa-form-label">Description</label>
                    <textarea
                      className="sa-form-textarea"
                      rows="3"
                      value={duplicateForm.description}
                      onChange={(e) => setDuplicateForm({ ...duplicateForm, description: e.target.value })}
                    />
                  </div>
                </div>
                <div className="sa-dialog-footer">
                  <button
                    type="button"
                    className="sa-btn-secondary"
                    onClick={() => setShowDuplicateModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="sa-btn-primary"
                    disabled={duplicating || !duplicateForm.name.trim()}
                  >
                    {duplicating ? 'Duplicating...' : 'Duplicate Role'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ─── DIFF / PREVIEW CHANGES MODAL ─── */}
        {showDiffModal && (
          <div className="sa-dialog-backdrop" onClick={() => setShowDiffModal(false)}>
            <div className="sa-dialog-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
              <div className="sa-dialog-header">
                <h3>Preview Permission Changes ({permissionDiffs.length})</h3>
                <button
                  type="button"
                  className="sa-role-modal-close-btn"
                  onClick={() => setShowDiffModal(false)}
                >
                  &times;
                </button>
              </div>
              <div className="sa-dialog-body" style={{ maxHeight: '420px', overflowY: 'auto' }}>
                <table className="sa-diff-table">
                  <thead>
                    <tr>
                      <th>Module</th>
                      <th>Feature / Action</th>
                      <th>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {permissionDiffs.map((d, idx) => (
                      <tr key={idx}>
                        <td>
                          <strong>{d.module}</strong>
                        </td>
                        <td>{d.target}</td>
                        <td className={d.type === 'add' ? 'sa-diff-add' : 'sa-diff-remove'}>
                          {d.type === 'add' ? '+ ' : '- '}
                          {d.change}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="sa-dialog-footer">
                <button
                  type="button"
                  className="sa-btn-secondary"
                  onClick={() => setShowDiffModal(false)}
                >
                  Back to Editing
                </button>
                <button
                  type="button"
                  className="sa-btn-primary"
                  disabled={savingPermissions}
                  onClick={handleSavePermissions}
                >
                  {savingPermissions ? 'Saving...' : 'Confirm & Save'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </SuperAdminLayout>
  );
}
