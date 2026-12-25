import React, { useEffect, useState, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import apiClient from '../../../../services/apiClient';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

export default function ITTasksMaster({ isEmbedded = false, onNavigateTab }) {
  const location = useLocation();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(() => {
    return new URLSearchParams(window.location.search).get('action') === 'new';
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'new') {
      setIsCreateOpen(true);
    }
  }, [location.search]);
  const [selectedTask, setSelectedTask] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isTimeLogOpen, setIsTimeLogOpen] = useState(false);
  const [timeLogForm, setTimeLogForm] = useState({ durationHours: '1', description: '' });
  const [submitting, setSubmitting] = useState(false);

  // Timer state
  const [activeTimerTaskId, setActiveTimerTaskId] = useState(null);
  const [timerSeconds, setTimerSeconds] = useState(0);

  // Form
  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'Medium',
    status: 'To Do',
    dueDate: '',
    estimatedHours: 8,
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadTasks = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (priorityFilter !== 'all') params.priority = priorityFilter;
      if (search.trim()) params.search = search.trim();

      const res = await apiClient.get('/it/tasks', { params });
      setTasks(res.data?.data?.tasks || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load IT Tasks from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [statusFilter, priorityFilter]);

  // Timer interval
  useEffect(() => {
    let interval = null;
    if (activeTimerTaskId) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      setTimerSeconds(0);
    }
    return () => clearInterval(interval);
  }, [activeTimerTaskId]);

  const formatTimer = (totalSec) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadTasks();
  };

  const handleResetFilters = () => {
    setStatusFilter('all');
    setPriorityFilter('all');
    setSearch('');
    setTimeout(loadTasks, 10);
  };

  // KPIs
  const kpis = useMemo(() => {
    const total = tasks.length;
    const inProgress = tasks.filter((t) => t.status === 'In Progress').length;
    const completed = tasks.filter((t) => t.status === 'Completed').length;
    const now = new Date();
    const overdue = tasks.filter((t) => t.dueDate && new Date(t.dueDate) < now && t.status !== 'Completed').length;
    const totalHours = tasks.reduce((sum, t) => sum + (Number(t.totalLoggedHours) || 0), 0);
    return { total, inProgress, completed, overdue, totalHours };
  }, [tasks]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      alert('Please enter a task title');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post('/it/tasks', form);
      setIsCreateOpen(false);
      setForm({
        title: '',
        description: '',
        priority: 'Medium',
        status: 'To Do',
        dueDate: '',
        estimatedHours: 8,
      });
      showToast('IT Task created and saved in Atlas');
      loadTasks();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create task');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogTimeSubmit = async (e) => {
    e.preventDefault();
    const hours = parseFloat(timeLogForm.durationHours);
    if (isNaN(hours) || hours <= 0) {
      alert('Please enter valid logged hours');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post(`/it/tasks/${selectedTask._id}/time-logs`, {
        hours,
        description: timeLogForm.description || 'Sprint task work',
      });
      setIsTimeLogOpen(false);
      setTimeLogForm({ durationHours: '1', description: '' });
      showToast('Work time logged and project progress updated');
      loadTasks();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to log time');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteTask = async (taskId) => {
    setSubmitting(true);
    try {
      await apiClient.patch(`/it/tasks/${taskId}/status`, { status: 'Completed' });
      showToast('Task marked as Completed! Project progress recalculated.');
      if (activeTimerTaskId === taskId) setActiveTimerTaskId(null);
      loadTasks();
      if (isDetailOpen) setIsDetailOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to complete task');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusPillClass = (status) => {
    switch (status) {
      case 'Completed': return 'it-pill-green';
      case 'In Progress': return 'it-pill-blue';
      case 'In Review': return 'it-pill-purple';
      case 'Blocked': return 'it-pill-red';
      default: return 'it-pill-gray';
    }
  };

  const getPriorityPillClass = (priority) => {
    switch (priority) {
      case 'Urgent': return 'it-pill-red';
      case 'High': return 'it-pill-amber';
      case 'Low': return 'it-pill-gray';
      default: return 'it-pill-blue';
    }
  };

  return (
    <div className="it-module-container" data-testid="it-tasks-master">
      {/* ── Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title it-title">IT Tasks &amp; Time Tracking</h2>
          <p className="it-module-desc">
            Organize engineering sprints, log billable/productive work hours, and update milestone delivery progress in real time.
          </p>
        </div>
        <div className="it-header-quick-actions">
          <button
            type="button"
            className="it-btn it-btn-primary"
            onClick={() => setIsCreateOpen(true)}
            id="btn-create-task"
            data-testid="create-task-btn"
          >
            <span>+</span> New IT Task
          </button>
          <button
            type="button"
            className="it-btn it-btn-secondary"
            onClick={loadTasks}
            disabled={loading}
          >
            <span>↻</span> Refresh
          </button>
        </div>
      </div>

      {/* ── KPI Strip ── */}
      <div className="it-kpi-grid">
        <div className="it-kpi-card kpi-blue">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Total Tasks</span>
          </div>
          <div className="it-kpi-value">{loading ? '...' : kpis.total}</div>
        </div>

        <div className="it-kpi-card kpi-blue">
          <div className="it-kpi-header">
            <span className="it-kpi-label">In Progress</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.inProgress}
          </div>
        </div>

        <div className="it-kpi-card kpi-red">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Overdue</span>
          </div>
          <div className={`it-kpi-value ${kpis.overdue > 0 ? 'status-danger' : ''}`}>
            {loading ? '...' : kpis.overdue}
          </div>
        </div>

        <div className="it-kpi-card kpi-green">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Completed</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.completed}
          </div>
        </div>

        <div className="it-kpi-card kpi-orange">
          <div className="it-kpi-header">
            <span className="it-kpi-label">Logged Hours</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : `${kpis.totalHours}h`}
          </div>
        </div>
      </div>

      {/* ── Active Live Work Timer Bar ── */}
      {activeTimerTaskId && (
        <div className="it-timer-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <span style={{ fontSize: '1.4rem' }}>⏱️</span>
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>Active Time Recording</div>
              <div style={{ fontSize: '0.74rem', opacity: 0.85 }}>
                Task: {tasks.find((t) => t._id === activeTimerTaskId)?.title || 'Selected Task'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div className="it-timer-digits">{formatTimer(timerSeconds)}</div>
            <button
              type="button"
              className="it-btn it-btn-sm it-btn-primary"
              onClick={() => {
                const hrs = Math.max(0.1, Number((timerSeconds / 3600).toFixed(2)));
                setSelectedTask(tasks.find((t) => t._id === activeTimerTaskId));
                setTimeLogForm({ durationHours: String(hrs), description: 'Recorded via live timer' });
                setActiveTimerTaskId(null);
                setIsTimeLogOpen(true);
              }}
            >
              Stop &amp; Log Hours
            </button>
            <button
              type="button"
              className="it-btn it-btn-sm it-btn-secondary"
              onClick={() => setActiveTimerTaskId(null)}
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* ── Filter Toolbar ── */}
      <div className="it-filter-toolbar">
        <div className="it-filter-group">
          <select
            className="it-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            data-testid="task-status-filter"
            aria-label="Filter by Status"
          >
            <option value="all">All Statuses</option>
            <option value="To Do">To Do</option>
            <option value="In Progress">In Progress</option>
            <option value="In Review">In Review</option>
            <option value="Completed">Completed</option>
            <option value="Blocked">Blocked</option>
          </select>

          <select
            className="it-select"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by Priority"
          >
            <option value="all">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          {(statusFilter !== 'all' || priorityFilter !== 'all' || search) && (
            <button
              type="button"
              className="it-btn it-btn-ghost it-btn-sm"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          )}
        </div>

        <form onSubmit={handleSearchSubmit} className="it-search-form">
          <input
            type="text"
            className="it-input it-search-input"
            placeholder="Search task ID or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="task-search-input"
          />
          <button type="submit" className="it-btn it-btn-sm it-btn-secondary">
            Search
          </button>
        </form>
      </div>

      {toast && (
        <div className="it-alert-banner it-alert-success">
          <span>✓ {toast}</span>
        </div>
      )}

      {error && (
        <div className="it-alert-banner it-alert-error">
          <span>⚠️ {error}</span>
          <button type="button" className="it-btn it-btn-sm it-btn-secondary" onClick={loadTasks}>
            Retry
          </button>
        </div>
      )}

      {/* ── Table View ── */}
      <div className="it-table-container">
        {loading ? (
          <div className="it-state-box">
            <div className="it-skeleton-row" style={{ width: '80%' }} />
            <div className="it-skeleton-row" style={{ width: '60%' }} />
            <div className="it-skeleton-row" style={{ width: '70%' }} />
            <p className="it-state-desc" style={{ marginTop: '8px' }}>
              Loading Tasks from MongoDB Atlas...
            </p>
          </div>
        ) : tasks.length === 0 ? (
          <div className="it-state-box">
            <span className="it-state-icon">⏱️</span>
            <h3 className="it-state-title">No Tasks Found</h3>
            <p className="it-state-desc">
              No tasks matched your criteria. Create a new task to schedule developer work.
            </p>
            <button
              type="button"
              className="it-btn it-btn-primary"
              onClick={() => setIsCreateOpen(true)}
            >
              + Create IT Task
            </button>
          </div>
        ) : (
          <table className="it-mgmt-table" data-testid="it-tasks-table">
            <thead>
              <tr>
                <th>Task ID</th>
                <th>Title &amp; Project</th>
                <th>Assignee</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Logged / Est</th>
                <th>Due Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <tr key={task._id} data-testid={`task-row-${task.taskId}`}>
                  <td>
                    <button
                      type="button"
                      className="it-id-link"
                      style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                      onClick={() => {
                        setSelectedTask(task);
                        setIsDetailOpen(true);
                      }}
                    >
                      {task.taskId}
                    </button>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--it-slate-900)' }}>{task.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--it-slate-500)' }}>
                      {task.projectId?.name ? `Project: ${task.projectId.name}` : 'General IT Task'}
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.82rem', color: 'var(--it-slate-700)' }}>
                      {task.assignedTo?.name || 'Asha Developer'}
                    </span>
                  </td>
                  <td>
                    <span className={`it-pill ${getPriorityPillClass(task.priority)}`}>
                      {task.priority}
                    </span>
                  </td>
                  <td>
                    <span className={`it-pill ${getStatusPillClass(task.status)}`}>
                      {task.status}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--it-slate-800)' }}>
                      {task.totalLoggedHours || 0}h / {task.estimatedHours || 8}h
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--it-slate-600)' }}>
                      {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'Flexible'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="it-btn it-btn-sm it-btn-secondary"
                        onClick={() => {
                          setSelectedTask(task);
                          setIsDetailOpen(true);
                        }}
                      >
                        Details
                      </button>

                      {task.status !== 'Completed' && (
                        <>
                          <button
                            type="button"
                            className="it-btn it-btn-sm it-btn-secondary"
                            onClick={() => {
                              setSelectedTask(task);
                              setIsTimeLogOpen(true);
                            }}
                            title="Log Work Hours"
                          >
                            Log Time
                          </button>

                          <button
                            type="button"
                            className="it-btn it-btn-sm it-btn-success-sm"
                            onClick={() => handleCompleteTask(task._id)}
                            disabled={submitting}
                            title="Complete Task"
                          >
                            ✓
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── CREATE TASK MODAL ── */}
      {isCreateOpen && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Create IT Task</h3>
              <button type="button" className="it-modal-close it-close-btn" onClick={() => setIsCreateOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="it-modal-body">
                <div className="it-form-group">
                  <label>Task Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Implement OAuth2 Refresh Token Rotation"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    data-testid="task-title-input"
                  />
                </div>
                <div className="it-form-grid">
                  <div className="it-form-group">
                    <label>Priority</label>
                    <select
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                  <div className="it-form-group">
                    <label>Estimated Hours</label>
                    <input
                      type="number"
                      min="1"
                      value={form.estimatedHours}
                      onChange={(e) => setForm({ ...form, estimatedHours: Number(e.target.value) })}
                    />
                  </div>
                </div>
                <div className="it-form-group">
                  <label>Target Due Date</label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  />
                </div>
                <div className="it-form-group">
                  <label>Description &amp; Acceptance Criteria</label>
                  <textarea
                    rows={3}
                    placeholder="Provide specific implementation guidance..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Creating in Atlas...' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── TIME LOG MODAL ── */}
      {isTimeLogOpen && selectedTask && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Log Work Hours for {selectedTask.taskId}</h3>
              <button type="button" className="it-modal-close" onClick={() => setIsTimeLogOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleLogTimeSubmit}>
              <div className="it-modal-body">
                <div style={{ fontSize: '0.84rem', color: 'var(--it-slate-700)', marginBottom: '8px' }}>
                  <strong>Task:</strong> {selectedTask.title}
                </div>
                <div className="it-form-group">
                  <label>Hours Spent *</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0.25"
                    required
                    value={timeLogForm.durationHours}
                    onChange={(e) => setTimeLogForm({ ...timeLogForm, durationHours: e.target.value })}
                  />
                </div>
                <div className="it-form-group">
                  <label>Work Description</label>
                  <textarea
                    rows={3}
                    placeholder="Details of code written, PR created, or debugging completed..."
                    value={timeLogForm.description}
                    onChange={(e) => setTimeLogForm({ ...timeLogForm, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsTimeLogOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Persisting to Atlas...' : 'Save Time Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DETAIL DRAWER ── */}
      {isDetailOpen && selectedTask && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box it-modal-box-lg">
            <div className="it-modal-header">
              <div>
                <span className="it-pill it-pill-blue" style={{ marginBottom: '4px' }}>
                  {selectedTask.taskId}
                </span>
                <h3>{selectedTask.title}</h3>
              </div>
              <button type="button" className="it-modal-close" onClick={() => setIsDetailOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="it-modal-body">
              <div className="it-detail-card">
                <div className="it-kv-grid">
                  <div className="it-kv-item">
                    <span className="it-kv-label">Status</span>
                    <span className={`it-pill ${getStatusPillClass(selectedTask.status)}`}>
                      {selectedTask.status}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Priority</span>
                    <span className={`it-pill ${getPriorityPillClass(selectedTask.priority)}`}>
                      {selectedTask.priority}
                    </span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Logged vs Est</span>
                    <span className="it-kv-val">{selectedTask.totalLoggedHours || 0}h / {selectedTask.estimatedHours || 8}h</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Assignee</span>
                    <span className="it-kv-val">{selectedTask.assignedTo?.name || 'Asha Developer'}</span>
                  </div>
                  <div className="it-kv-item">
                    <span className="it-kv-label">Due Date</span>
                    <span className="it-kv-val">
                      {selectedTask.dueDate ? new Date(selectedTask.dueDate).toLocaleDateString() : 'Flexible'}
                    </span>
                  </div>
                </div>
              </div>

              {selectedTask.description && (
                <div className="it-detail-card">
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '0.88rem', color: 'var(--it-slate-800)' }}>
                    Task Specification
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--it-slate-600)', whiteSpace: 'pre-line' }}>
                    {selectedTask.description}
                  </p>
                </div>
              )}
            </div>
            <div className="it-modal-footer" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                {selectedTask.status !== 'Completed' && (
                  <>
                    <button
                      type="button"
                      className="it-btn it-btn-sm it-btn-primary"
                      onClick={() => {
                        setActiveTimerTaskId(selectedTask._id);
                        setIsDetailOpen(false);
                      }}
                    >
                      ▶ Start Timer
                    </button>
                    <button
                      type="button"
                      className="it-btn it-btn-sm it-btn-secondary"
                      onClick={() => {
                        setIsTimeLogOpen(true);
                      }}
                    >
                      Log Time
                    </button>
                    <button
                      type="button"
                      className="it-btn it-btn-sm it-btn-success-sm"
                      onClick={() => handleCompleteTask(selectedTask._id)}
                      disabled={submitting}
                    >
                      ✓ Mark Completed
                    </button>
                  </>
                )}
              </div>
              <button type="button" className="it-btn it-btn-secondary it-btn-sm" onClick={() => setIsDetailOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
