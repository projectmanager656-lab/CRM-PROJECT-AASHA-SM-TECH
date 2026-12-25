import React, { useEffect, useState, useMemo, useContext } from 'react';
import { AppContext } from '../../../../context/AppContext';
import apiClient from '../../../../services/apiClient';
import ITLucideIcon from './ITLucideIcon';
import './ITDepartment.css';

export default function ITPersonalDeskMaster({ isEmbedded = false, onNavigateTab }) {
  const { user } = useContext(AppContext) || {};
  const [deskData, setDeskData] = useState({
    tasks: [],
    bugs: [],
    tickets: [],
    projects: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [deskTab, setDeskTab] = useState('all'); // 'all', 'tasks', 'bugs', 'tickets', 'projects'

  // Active Timer state
  const [activeTimerTask, setActiveTimerTask] = useState(null);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Time Log Modal
  const [isLogOpen, setIsLogOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [logHours, setLogHours] = useState('1');
  const [logNotes, setLogNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const loadPersonalDesk = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/it/personal-desk');
      setDeskData(res.data?.data || { tasks: [], bugs: [], tickets: [], projects: [] });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to query personal workspace from MongoDB Atlas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPersonalDesk();
  }, []);

  // Timer ticker
  useEffect(() => {
    let interval = null;
    if (isTimerRunning) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  const formatTimer = (totalSec) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const startTimer = (task) => {
    setActiveTimerTask(task);
    setIsTimerRunning(true);
    setTimerSeconds(0);
    showToast(`Timer started for ${task.taskId}`);
  };

  const stopTimerAndLog = () => {
    setIsTimerRunning(false);
    const hours = Math.max(0.1, Number((timerSeconds / 3600).toFixed(2)));
    setSelectedTask(activeTimerTask);
    setLogHours(String(hours));
    setLogNotes('Recorded via personal timer');
    setIsLogOpen(true);
  };

  const handleLogTimeSubmit = async (e) => {
    e.preventDefault();
    const hours = parseFloat(logHours);
    if (isNaN(hours) || hours <= 0) {
      alert('Please enter a valid duration');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post(`/it/tasks/${selectedTask._id}/time-logs`, {
        hours,
        description: logNotes || 'Personal desk work',
      });
      setIsLogOpen(false);
      setActiveTimerTask(null);
      setTimerSeconds(0);
      showToast('Work time persisted to Atlas!');
      loadPersonalDesk();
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
      showToast('Task marked Completed! Project progress updated.');
      loadPersonalDesk();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to complete task');
    } finally {
      setSubmitting(false);
    }
  };

  const kpis = useMemo(() => {
    const myTasks = deskData.tasks?.length || 0;
    const myBugs = deskData.bugs?.length || 0;
    const myTickets = deskData.tickets?.length || 0;
    const myProjects = deskData.projects?.length || 0;
    const totalHours = (deskData.tasks || []).reduce((sum, t) => sum + (Number(t.totalLoggedHours) || 0), 0);
    return { myTasks, myBugs, myTickets, myProjects, totalHours };
  }, [deskData]);

  return (
    <div className="it-module-container" data-testid="it-personal-desk-master">
      {/* ── Header ── */}
      <div className="it-module-header">
        <div className="it-module-header-info">
          <h2 className="it-module-title it-title">My Personal Desk &amp; IT Work Queue</h2>
          <p className="it-module-desc">
            Personal workbench for {user?.firstName ? `${user.firstName} ${user.lastName || ''}` : 'Authorized Engineer'}: your assigned tasks, defects, tickets, and live work timer.
          </p>
        </div>
        <div className="it-header-quick-actions">
          <button
            type="button"
            className="it-btn it-btn-secondary"
            onClick={loadPersonalDesk}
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
            <span className="it-kpi-label">My Assigned Tasks</span>
          </div>
          <div className="it-kpi-value">{loading ? '...' : kpis.myTasks}</div>
        </div>

        <div className="it-kpi-card kpi-red">
          <div className="it-kpi-header">
            <span className="it-kpi-label">My Assigned Defects</span>
          </div>
          <div className={`it-kpi-value ${kpis.myBugs > 0 ? 'status-danger' : ''}`}>
            {loading ? '...' : kpis.myBugs}
          </div>
        </div>

        <div className="it-kpi-card kpi-purple">
          <div className="it-kpi-header">
            <span className="it-kpi-label">My Support Tickets</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.myTickets}
          </div>
        </div>

        <div className="it-kpi-card kpi-green">
          <div className="it-kpi-header">
            <span className="it-kpi-label">My Projects</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : kpis.myProjects}
          </div>
        </div>

        <div className="it-kpi-card kpi-orange">
          <div className="it-kpi-header">
            <span className="it-kpi-label">My Logged Hours</span>
          </div>
          <div className="it-kpi-value">
            {loading ? '...' : `${kpis.totalHours}h`}
          </div>
        </div>
      </div>

      {/* ── Active Work Timer Bar ── */}
      {activeTimerTask && (
        <div className="it-timer-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <span style={{ fontSize: '1.4rem' }}>⏱️</span>
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>Active Task Timer</div>
              <div style={{ fontSize: '0.74rem', opacity: 0.85 }}>{activeTimerTask.title}</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div className="it-timer-digits">{formatTimer(timerSeconds)}</div>
            <button
              type="button"
              className="it-btn it-btn-sm it-btn-primary"
              onClick={stopTimerAndLog}
            >
              Stop &amp; Log Hours
            </button>
            <button
              type="button"
              className="it-btn it-btn-sm it-btn-secondary"
              onClick={() => {
                setIsTimerRunning(false);
                setActiveTimerTask(null);
                setTimerSeconds(0);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ── Personal Desk Category Tabs ── */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--it-slate-200)', paddingBottom: '8px' }}>
        <button
          type="button"
          className={`it-btn it-btn-sm ${deskTab === 'all' ? 'it-btn-primary' : 'it-btn-secondary'}`}
          onClick={() => setDeskTab('all')}
        >
          🗂️ All Work Queues
        </button>
        <button
          type="button"
          className={`it-btn it-btn-sm ${deskTab === 'tasks' ? 'it-btn-primary' : 'it-btn-secondary'}`}
          onClick={() => setDeskTab('tasks')}
        >
          📝 My Tasks ({deskData.tasks?.length || 0})
        </button>
        <button
          type="button"
          className={`it-btn it-btn-sm ${deskTab === 'bugs' ? 'it-btn-primary' : 'it-btn-secondary'}`}
          onClick={() => setDeskTab('bugs')}
        >
          🐞 My Assigned Defects ({deskData.bugs?.length || 0})
        </button>
        <button
          type="button"
          className={`it-btn it-btn-sm ${deskTab === 'tickets' ? 'it-btn-primary' : 'it-btn-secondary'}`}
          onClick={() => setDeskTab('tickets')}
        >
          🎫 My Support Tickets ({deskData.tickets?.length || 0})
        </button>
        <button
          type="button"
          className={`it-btn it-btn-sm ${deskTab === 'projects' ? 'it-btn-primary' : 'it-btn-secondary'}`}
          onClick={() => setDeskTab('projects')}
        >
          🚀 My Projects ({deskData.projects?.length || 0})
        </button>
      </div>

      {toast && (
        <div className="it-alert-banner it-alert-success">
          <span>✓ {toast}</span>
        </div>
      )}

      {error && (
        <div className="it-alert-banner it-alert-error">
          <span>⚠️ {error}</span>
          <button type="button" className="it-btn it-btn-sm it-btn-secondary" onClick={loadPersonalDesk}>
            Retry
          </button>
        </div>
      )}

      {/* ── Desk Tab Views ── */}
      <div className="it-table-container">
        {loading ? (
          <div className="it-state-box">
            <div className="it-skeleton-row" style={{ width: '80%' }} />
            <div className="it-skeleton-row" style={{ width: '60%' }} />
            <p className="it-state-desc" style={{ marginTop: '8px' }}>
              Querying personal work queue from MongoDB Atlas...
            </p>
          </div>
        ) : (
          <>
            {/* 1. TASKS TAB */}
            {(deskTab === 'all' || deskTab === 'tasks') && (
              <div style={{ marginBottom: deskTab === 'all' ? '24px' : 0 }}>
                <div style={{ padding: '16px 16px 8px', borderBottom: '1px solid var(--it-slate-100)' }}>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--it-slate-800)', fontWeight: 600 }}>My Active Tasks</h3>
                </div>
                {deskData.tasks?.length === 0 ? (
                  <div className="it-state-box">
                    <span className="it-state-icon">📝</span>
                    <h4 className="it-state-title">No Tasks Assigned to You</h4>
                    <p className="it-state-desc">You currently have no open sprint tasks in your personal queue.</p>
                  </div>
                ) : (
                  <table className="it-mgmt-table" data-testid="desk-tasks-table">
                    <thead>
                      <tr>
                        <th>Task ID</th>
                        <th>Title &amp; Project</th>
                        <th>Priority</th>
                        <th>Logged Hours</th>
                        <th>Due Date</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deskData.tasks.map((task) => (
                        <tr key={task._id}>
                          <td><strong>{task.taskId}</strong></td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{task.title}</div>
                            {task.projectId?.name && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--it-slate-500)' }}>
                                Project: {task.projectId.name}
                              </div>
                            )}
                          </td>
                          <td><span className="it-pill it-pill-blue">{task.priority}</span></td>
                          <td><span style={{ fontWeight: 700 }}>{task.totalLoggedHours || 0}h</span> / {task.estimatedHours || 8}h</td>
                          <td>{task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'Flexible'}</td>
                          <td><span className="it-pill it-pill-green">{task.status}</span></td>
                          <td>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                className="it-btn it-btn-sm it-btn-primary"
                                onClick={() => startTimer(task)}
                                disabled={isTimerRunning}
                              >
                                ▶ Start Timer
                              </button>
                              <button
                                type="button"
                                className="it-btn it-btn-sm it-btn-secondary"
                                onClick={() => {
                                  setSelectedTask(task);
                                  setIsLogOpen(true);
                                }}
                              >
                                Log Time
                              </button>
                              {task.status !== 'Completed' && (
                                <button
                                  type="button"
                                  className="it-btn it-btn-sm it-btn-success-sm"
                                  onClick={() => handleCompleteTask(task._id)}
                                  disabled={submitting}
                                >
                                  ✓
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* 2. BUGS TAB */}
            {(deskTab === 'all' || deskTab === 'bugs') && (
              <div style={{ marginBottom: deskTab === 'all' ? '24px' : 0 }}>
                <div style={{ padding: '16px 16px 8px', borderBottom: '1px solid var(--it-slate-100)', marginTop: deskTab === 'all' ? '24px' : 0 }}>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--it-slate-800)', fontWeight: 600 }}>My Assigned Bugs</h3>
                </div>
                {deskData.bugs?.length === 0 ? (
                  <div className="it-state-box">
                    <span className="it-state-icon">🐞</span>
                    <h4 className="it-state-title">No Defects Assigned to You</h4>
                    <p className="it-state-desc">Your bug backlog is clean.</p>
                  </div>
                ) : (
                  <table className="it-mgmt-table" data-testid="desk-bugs-table">
                    <thead>
                      <tr>
                        <th>Bug ID</th>
                        <th>Summary</th>
                        <th>Severity</th>
                        <th>Environment</th>
                        <th>Status</th>
                        <th>Reported</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deskData.bugs.map((b) => (
                        <tr key={b._id}>
                          <td><strong>{b.bugId}</strong></td>
                          <td style={{ fontWeight: 600 }}>{b.title}</td>
                          <td><span className="it-pill it-pill-red">{b.severity}</span></td>
                          <td>{b.environment}</td>
                          <td><span className="it-pill it-pill-blue">{b.status}</span></td>
                          <td>{b.createdAt ? new Date(b.createdAt).toLocaleDateString() : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* 3. TICKETS TAB */}
            {(deskTab === 'all' || deskTab === 'tickets') && (
              <div style={{ marginBottom: deskTab === 'all' ? '24px' : 0 }}>
                <div style={{ padding: '16px 16px 8px', borderBottom: '1px solid var(--it-slate-100)', marginTop: deskTab === 'all' ? '24px' : 0 }}>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--it-slate-800)', fontWeight: 600 }}>My Support Inquiries</h3>
                </div>
                {deskData.tickets?.length === 0 ? (
                  <div className="it-state-box">
                    <span className="it-state-icon">🎫</span>
                    <h4 className="it-state-title">No Support Tickets Assigned</h4>
                    <p className="it-state-desc">No customer tickets are in your queue.</p>
                  </div>
                ) : (
                  <table className="it-mgmt-table" data-testid="desk-tickets-table">
                    <thead>
                      <tr>
                        <th>Ticket ID</th>
                        <th>Subject</th>
                        <th>Category</th>
                        <th>Priority</th>
                        <th>SLA Target</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deskData.tickets.map((t) => (
                        <tr key={t._id}>
                          <td><strong>{t.ticketId}</strong></td>
                          <td style={{ fontWeight: 600 }}>{t.title}</td>
                          <td>{t.category}</td>
                          <td><span className="it-pill it-pill-amber">{t.priority}</span></td>
                          <td>{t.resolutionSla ? new Date(t.resolutionSla).toLocaleString() : 'Standard'}</td>
                          <td><span className="it-pill it-pill-green">{t.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* 4. PROJECTS TAB */}
            {(deskTab === 'all' || deskTab === 'projects') && (
              <div style={{ marginBottom: deskTab === 'all' ? '24px' : 0 }}>
                <div style={{ padding: '16px 16px 8px', borderBottom: '1px solid var(--it-slate-100)', marginTop: deskTab === 'all' ? '24px' : 0 }}>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--it-slate-800)', fontWeight: 600 }}>My Assigned IT Projects</h3>
                </div>
                {deskData.projects?.length === 0 ? (
                  <div className="it-state-box">
                    <span className="it-state-icon">🚀</span>
                    <h4 className="it-state-title">No Projects Assigned</h4>
                    <p className="it-state-desc">You are not currently allocated as head or member of any projects.</p>
                  </div>
                ) : (
                  <table className="it-mgmt-table" data-testid="desk-projects-table">
                    <thead>
                      <tr>
                        <th>Project ID</th>
                        <th>Project Name</th>
                        <th>Progress</th>
                        <th>Status</th>
                        <th>Delivery Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deskData.projects.map((p) => (
                        <tr key={p._id}>
                          <td><strong>{p.projectId}</strong></td>
                          <td style={{ fontWeight: 600 }}>{p.name}</td>
                          <td>{p.progress || 0}%</td>
                          <td><span className="it-pill it-pill-green">{p.status}</span></td>
                          <td>{p.dueDate ? new Date(p.dueDate).toLocaleDateString() : 'Flexible'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* ── LOG TIME MODAL ── */}
      {isLogOpen && selectedTask && (
        <div className="it-modal-overlay" role="dialog" aria-modal="true">
          <div className="it-modal-box">
            <div className="it-modal-header">
              <h3>Log Work Hours: {selectedTask.taskId}</h3>
              <button type="button" className="it-modal-close it-close-btn" onClick={() => setIsLogOpen(false)}>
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
                    value={logHours}
                    onChange={(e) => setLogHours(e.target.value)}
                  />
                </div>
                <div className="it-form-group">
                  <label>Work Log Summary</label>
                  <textarea
                    rows={3}
                    placeholder="Describe code, bug fixing, or deployment completed..."
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                  />
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn it-btn-secondary" onClick={() => setIsLogOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="it-btn it-btn-primary" disabled={submitting}>
                  {submitting ? 'Persisting...' : 'Log Time to Atlas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
