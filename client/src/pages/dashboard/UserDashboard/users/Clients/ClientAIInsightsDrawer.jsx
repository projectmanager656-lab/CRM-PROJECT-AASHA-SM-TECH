import React, { useState, useEffect, useRef } from 'react';
import apiClient from '../../../../../services/apiClient';
import './ClientAIInsightsDrawer.css';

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

export default function ClientAIInsightsDrawer({
  clientId,
  onClose,
  onOpenManageWorkspace,
  onClientUpdated,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('insights'); // 'insights' | 'chat'
  const [copiedId, setCopiedId] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  // ── Follow-up Scheduling Modal State ──
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    followUpDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    followUpTime: '11:00 AM',
    type: 'Call',
    title: '',
    purpose: 'Relationship Review',
    priority: 'High',
    notes: '',
  });

  // ── Ask AI Chat State ──
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState(null);
  const chatScrollRef = useRef(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const copyToClipboard = (text, id) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast('Copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Prevent stale data flashing when switching clients
  useEffect(() => {
    if (clientId) {
      setData(null);
      setError(null);
      setChatMessages([]);
      loadInsights();
    }
  }, [clientId]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, chatLoading]);

  // Close on ESC key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !showScheduleModal) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, showScheduleModal]);

  const loadInsights = async () => {
    if (!clientId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get(`/bd/clients/${clientId}/ai/insights`);
      if (res.data?.success && res.data?.data) {
        const insights = res.data.data;
        setData(insights);
        // Pre-fill schedule form title with client name
        setScheduleForm((prev) => ({
          ...prev,
          title: `Follow-up with ${insights.summary?.company || 'Client'}`,
        }));
        // Initialize chat with greeting for this client
        setChatMessages([
          {
            id: 'init-msg',
            sender: 'ai',
            text: `### 🤖 Hello! I'm your AI Analyst for **${insights.summary?.company || 'this client'}**.\n\nI have loaded live records including contract values, receivables, touchpoints, and commercial proposals for **${insights.summary?.clientCode}**.\n\nAsk me anything or click any of the prompt chips below to get started!`,
            timestamp: new Date(),
          },
        ]);
      } else {
        setError(res.data?.message || 'Failed to retrieve AI insights.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to connect to AI insights service.');
    } finally {
      setLoading(false);
    }
  };

  // ── Ask AI Chat Submission ──
  const handleSendChat = async (queryText = chatInput) => {
    const query = (queryText || '').trim();
    if (!query || chatLoading) return;

    setChatInput('');
    setChatError(null);

    const userMsg = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatLoading(true);

    try {
      const res = await apiClient.post(`/bd/clients/${clientId}/ai/chat`, { query });
      if (res.data?.success && res.data?.data) {
        const aiMsg = {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: res.data.data.response,
          sources: res.data.data.sources,
          timestamp: new Date(),
        };
        setChatMessages((prev) => [...prev, aiMsg]);
      } else {
        setChatError(res.data?.message || 'AI service could not process request.');
      }
    } catch (err) {
      setChatError(err.response?.data?.message || 'Failed to communicate with AI chat engine.');
    } finally {
      setChatLoading(false);
    }
  };

  // ── Follow-up Scheduling Submission ──
  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!scheduleForm.followUpDate || !scheduleForm.title) {
      alert('Follow-up date and title are required.');
      return;
    }
    setScheduleSubmitting(true);
    try {
      await apiClient.post(`/bd/clients/${clientId}/follow-ups`, {
        ...scheduleForm,
        client: clientId,
      });
      showToast('Follow-up scheduled successfully!');
      setShowScheduleModal(false);
      if (onClientUpdated) onClientUpdated();
      // Re-fetch insights to reflect new follow-up
      loadInsights();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to schedule follow-up.');
    } finally {
      setScheduleSubmitting(false);
    }
  };

  // Helper markdown renderer for AI chat output
  const renderSimpleMarkdown = (text) => {
    if (!text) return null;
    const lines = text.split('\n');
    return lines.map((line, idx) => {
      if (line.startsWith('### ')) {
        return <h3 key={idx} style={{ margin: '0.4rem 0 0.2rem', fontSize: '0.96rem', color: '#0f172a', fontWeight: 700 }}>{line.replace('### ', '')}</h3>;
      }
      if (line.startsWith('#### ')) {
        return <h4 key={idx} style={{ margin: '0.35rem 0 0.15rem', fontSize: '0.88rem', color: '#1e293b', fontWeight: 600 }}>{line.replace('#### ', '')}</h4>;
      }
      if (line.startsWith('- ')) {
        const content = line.replace('- ', '');
        return (
          <li key={idx} style={{ marginLeft: '1rem', marginBottom: '0.2rem' }} dangerouslySetInnerHTML={{
            __html: content.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>'),
          }} />
        );
      }
      if (!line.trim()) {
        return <div key={idx} style={{ height: '0.3rem' }} />;
      }
      return (
        <p key={idx} style={{ margin: '0.25rem 0' }} dangerouslySetInnerHTML={{
          __html: line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>'),
        }} />
      );
    });
  };

  const summary = data?.summary || {};
  const paymentInsights = data?.paymentInsights || {};
  const followUpInsights = data?.followUpInsights || {};
  const contractInsights = data?.contractInsights || {};
  const businessOpportunities = data?.businessOpportunities || [];
  const recommendedActions = data?.recommendedActions || [];

  return (
    <div className="client-ai-drawer-backdrop" onClick={onClose}>
      <div className="client-ai-drawer" onClick={(e) => e.stopPropagation()}>
        {/* Toast Feedback */}
        {toastMessage && (
          <div
            style={{
              position: 'absolute',
              top: '1rem',
              right: '2rem',
              zIndex: 1200,
              background: '#0f172a',
              color: '#ffffff',
              padding: '0.55rem 1.1rem',
              borderRadius: '8px',
              fontSize: '0.82rem',
              fontWeight: 600,
              boxShadow: '0 4px 14px rgba(0,0,0,0.25)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            ✓ {toastMessage}
          </div>
        )}

        {/* ── Top Header ── */}
        <div className="client-ai-header">
          <div className="client-ai-header-left">
            <div className="client-ai-meta-row">
              <span className="client-ai-code-pill">{summary.clientCode || 'CL-CRM'}</span>
              <span className="client-ai-sparkle-tag">✨ AI Insights</span>
              {summary.status && (
                <span
                  style={{
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.5rem',
                    borderRadius: 999,
                    background: summary.status === 'Active' ? '#dcfce7' : '#f1f5f9',
                    color: summary.status === 'Active' ? '#15803d' : '#475569',
                  }}
                >
                  {summary.status}
                </span>
              )}
              {summary.health && (
                <span
                  style={{
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.5rem',
                    borderRadius: 999,
                    background: summary.health === 'Healthy' ? '#ecfdf5' : summary.health === 'Attention' ? '#fef3c7' : '#fee2e2',
                    color: summary.health === 'Healthy' ? '#047857' : summary.health === 'Attention' ? '#b45309' : '#b91c1c',
                  }}
                >
                  {summary.health === 'Healthy' ? '🟢' : summary.health === 'Attention' ? '🟡' : '🔴'} {summary.health}
                </span>
              )}
            </div>

            <h2 className="client-ai-company-title" title={summary.company || summary.name}>
              {summary.company || summary.name || 'Client Account'}
            </h2>

            <p className="client-ai-subtitle">
              <span>👤 Owner: <strong>{summary.ownerName || 'Unassigned'}</strong></span>
              <span>•</span>
              <span>🏢 {summary.industry || 'IT & Digital Services'}</span>
              {summary.contactPerson && (
                <>
                  <span>•</span>
                  <span>Contact: {summary.contactPerson}</span>
                </>
              )}
            </p>
          </div>

          <div className="client-ai-header-actions">
            {onOpenManageWorkspace && (
              <button
                type="button"
                className="client-ai-btn-workspace"
                onClick={() => onOpenManageWorkspace(clientId)}
                title="Open full relationship workspace"
              >
                <span>↗</span> Manage Client
              </button>
            )}
            <button
              type="button"
              className="client-ai-btn-refresh"
              onClick={loadInsights}
              disabled={loading}
              title="Recalculate dynamic insights"
            >
              <span>🔄</span> Refresh
            </button>
            <button
              type="button"
              className="client-ai-btn-close"
              onClick={onClose}
              title="Close AI Insights Panel"
            >
              ✕
            </button>
          </div>
        </div>

        {/* ── Navigation Tabs ── */}
        <div className="client-ai-tabs-bar">
          <button
            type="button"
            className={`client-ai-tab-btn ${activeTab === 'insights' ? 'active' : ''}`}
            onClick={() => setActiveTab('insights')}
          >
            <span>📊</span> Strategic Insights &amp; Findings
          </button>
          <button
            type="button"
            className={`client-ai-tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
            onClick={() => setActiveTab('chat')}
          >
            <span>💬</span> Ask AI Assistant
          </button>
        </div>

        {/* ── Drawer Body ── */}
        <div className="client-ai-content">
          {loading ? (
            <div className="client-ai-loading-box">
              <div className="client-ai-spinner" />
              <p style={{ margin: 0, fontWeight: 600 }}>
                Synthesizing real-time client data from MongoDB Atlas…
              </p>
              <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                Auditing invoices, activities, contract milestones and relationship history
              </span>
            </div>
          ) : error ? (
            <div className="client-ai-error-box">
              <div>
                <strong>Unable to load client insights:</strong> {error}
              </div>
              <button
                type="button"
                className="client-ai-action-btn"
                onClick={loadInsights}
                style={{ background: '#b91c1c', color: '#fff', borderColor: '#b91c1c' }}
              >
                Retry
              </button>
            </div>
          ) : activeTab === 'insights' ? (
            <>
              {/* ────────────────────────────────────────────────────────
                  SECTION A: CLIENT SUMMARY
                 ──────────────────────────────────────────────────────── */}
              <div className="client-ai-section-card">
                <div className="client-ai-section-head">
                  <div>
                    <h3 className="client-ai-section-title">
                      <span>🏢</span> Executive Account Summary
                    </h3>
                    <p className="client-ai-section-sub">
                      Live reconciled operational and financial status for {summary.company}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="client-ai-action-btn"
                    onClick={() => copyToClipboard(`Client: ${summary.company} (${summary.clientCode})\nHealth: ${summary.health}\nContract Value: ${formatINR(summary.contractValue)}\nOutstanding Balance: ${formatINR(summary.outstandingBalance)}\nLast Interaction: ${summary.lastInteraction?.daysAgo}d ago`, 'summary')}
                  >
                    {copiedId === 'summary' ? '✓ Copied!' : '📋 Copy Summary'}
                  </button>
                </div>

                <div className="client-ai-kpi-grid">
                  <div className="client-ai-kpi-box">
                    <span className="client-ai-kpi-lbl">Contract Value</span>
                    <span className="client-ai-kpi-val" style={{ color: '#2563eb' }}>
                      {formatINR(summary.contractValue)}
                    </span>
                    <span className="client-ai-kpi-hint">Won deals &amp; signed value</span>
                  </div>

                  <div className="client-ai-kpi-box">
                    <span className="client-ai-kpi-lbl">Outstanding Balance</span>
                    <span
                      className="client-ai-kpi-val"
                      style={{ color: summary.overdueBalance > 0 ? '#dc2626' : summary.outstandingBalance > 0 ? '#d97706' : '#16a34a' }}
                    >
                      {formatINR(summary.outstandingBalance)}
                    </span>
                    <span className="client-ai-kpi-hint">
                      {summary.overdueBalance > 0 ? `⚠️ ${formatINR(summary.overdueBalance)} overdue` : 'Within terms'}
                    </span>
                  </div>

                  <div className="client-ai-kpi-box">
                    <span className="client-ai-kpi-lbl">Last Interaction</span>
                    <span className="client-ai-kpi-val" style={{ fontSize: '1.15rem' }}>
                      {summary.lastInteraction?.daysAgo !== undefined ? `${summary.lastInteraction.daysAgo}d ago` : '—'}
                    </span>
                    <span className="client-ai-kpi-hint">
                      {formatDate(summary.lastInteraction?.date)} • {summary.lastInteraction?.type || 'Outreach'}
                    </span>
                  </div>

                  <div className="client-ai-kpi-box">
                    <span className="client-ai-kpi-lbl">Next Follow-up</span>
                    <span
                      className="client-ai-kpi-val"
                      style={{ fontSize: '1.15rem', color: summary.nextFollowUp ? '#059669' : '#dc2626' }}
                    >
                      {summary.nextFollowUp ? formatDate(summary.nextFollowUp.date) : 'None'}
                    </span>
                    <span className="client-ai-kpi-hint">
                      {summary.nextFollowUp?.title || 'No scheduled task'}
                    </span>
                  </div>
                </div>

                {summary.healthReason && (
                  <div style={{ background: '#f8fafc', padding: '0.65rem 0.85rem', borderRadius: 8, fontSize: '0.8rem', color: '#475569', border: '1px solid #e2e8f0' }}>
                    <strong>Health Assessment:</strong> {summary.healthReason}
                  </div>
                )}
              </div>

              {/* ────────────────────────────────────────────────────────
                  SECTION B: PAYMENT INSIGHTS
                 ──────────────────────────────────────────────────────── */}
              <div className="client-ai-section-card">
                <div className="client-ai-section-head">
                  <div>
                    <h3 className="client-ai-section-title">
                      <span>💳</span> Payment Insights &amp; Receivables
                    </h3>
                    <p className="client-ai-section-sub">
                      Reconciled invoice records, payment cycle health and aging analysis
                    </p>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Terms: <strong>{summary.paymentTerms || 30} Days</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {(paymentInsights.findings || []).map((finding) => (
                    <div key={finding.id} className={`client-ai-finding-card ${finding.severity}`}>
                      <div className="client-ai-finding-top">
                        <h4 className="client-ai-finding-title">{finding.title}</h4>
                        <span className={`client-ai-severity-badge ${finding.severity}`}>
                          {finding.severity}
                        </span>
                      </div>
                      <div className="client-ai-finding-reason">{finding.reason}</div>
                      <div className="client-ai-action-box">
                        <span className="client-ai-action-text">⚡ {finding.recommendedAction}</span>
                        {onOpenManageWorkspace && (
                          <button
                            type="button"
                            className="client-ai-action-btn"
                            onClick={() => onOpenManageWorkspace(clientId)}
                          >
                            Open Finance Tab
                          </button>
                        )}
                      </div>

                      {/* Overdue invoices list if present */}
                      {finding.invoices && finding.invoices.length > 0 && (
                        <div style={{ marginTop: '0.4rem', borderTop: '1px dashed #e2e8f0', paddingTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569' }}>
                            Itemized Invoices:
                          </span>
                          {finding.invoices.map((inv) => (
                            <div
                              key={inv.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: '0.78rem',
                                background: '#ffffff',
                                padding: '0.3rem 0.5rem',
                                borderRadius: 6,
                                border: '1px solid #f1f5f9',
                              }}
                            >
                              <span><strong>{inv.invoiceNumber}</strong> (Due {formatDate(inv.dueDate)})</span>
                              <span style={{ fontWeight: 700, color: inv.daysOverdue ? '#dc2626' : '#2563eb' }}>
                                {formatINR(inv.balance)} {inv.daysOverdue ? `(${inv.daysOverdue}d overdue)` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* ────────────────────────────────────────────────────────
                  SECTION C: FOLLOW-UP INSIGHTS
                 ──────────────────────────────────────────────────────── */}
              <div className="client-ai-section-card">
                <div className="client-ai-section-head">
                  <div>
                    <h3 className="client-ai-section-title">
                      <span>📞</span> Follow-up &amp; Outreach Cadence
                    </h3>
                    <p className="client-ai-section-sub">
                      Interaction velocity, scheduled outreach tasks, and relationship maintenance
                    </p>
                  </div>
                  <button
                    type="button"
                    className="client-ai-btn-workspace"
                    style={{ background: '#10b981' }}
                    onClick={() => setShowScheduleModal(true)}
                  >
                    <span>+</span> Schedule Follow-up
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {(followUpInsights.findings || []).map((finding) => (
                    <div key={finding.id} className={`client-ai-finding-card ${finding.severity}`}>
                      <div className="client-ai-finding-top">
                        <h4 className="client-ai-finding-title">{finding.title}</h4>
                        <span className={`client-ai-severity-badge ${finding.severity}`}>
                          {finding.severity}
                        </span>
                      </div>
                      <div className="client-ai-finding-reason">{finding.reason}</div>
                      <div className="client-ai-action-box">
                        <span className="client-ai-action-text">⚡ {finding.recommendedAction}</span>
                        <button
                          type="button"
                          className="client-ai-action-btn"
                          onClick={() => setShowScheduleModal(true)}
                        >
                          Schedule Now
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* ────────────────────────────────────────────────────────
                  SECTION D: CONTRACT AND RENEWAL INSIGHTS
                 ──────────────────────────────────────────────────────── */}
              <div className="client-ai-section-card">
                <div className="client-ai-section-head">
                  <div>
                    <h3 className="client-ai-section-title">
                      <span>📄</span> Contracts, Retainers &amp; Renewals
                    </h3>
                    <p className="client-ai-section-sub">
                      Active subscriptions, term expirations, and renewal protection
                    </p>
                  </div>
                  {onOpenManageWorkspace && (
                    <button
                      type="button"
                      className="client-ai-action-btn"
                      onClick={() => onOpenManageWorkspace(clientId)}
                    >
                      View Subscriptions
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {(contractInsights.findings || []).map((finding) => (
                    <div key={finding.id} className={`client-ai-finding-card ${finding.severity}`}>
                      <div className="client-ai-finding-top">
                        <h4 className="client-ai-finding-title">{finding.title}</h4>
                        <span className={`client-ai-severity-badge ${finding.severity}`}>
                          {finding.severity}
                        </span>
                      </div>
                      <div className="client-ai-finding-reason">{finding.reason}</div>
                      <div className="client-ai-action-box">
                        <span className="client-ai-action-text">⚡ {finding.recommendedAction}</span>
                        {onOpenManageWorkspace && (
                          <button
                            type="button"
                            className="client-ai-action-btn"
                            onClick={() => onOpenManageWorkspace(clientId)}
                          >
                            Open Contract
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* ────────────────────────────────────────────────────────
                  SECTION E: BUSINESS OPPORTUNITIES
                 ──────────────────────────────────────────────────────── */}
              <div className="client-ai-section-card">
                <div className="client-ai-section-head">
                  <div>
                    <h3 className="client-ai-section-title">
                      <span>💡</span> Expansion &amp; Business Opportunities
                    </h3>
                    <p className="client-ai-section-sub">
                      Tailored cross-sell matrix based on {summary.industry} industry benchmarks
                    </p>
                  </div>
                </div>

                {businessOpportunities.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                    No immediate opportunity recommendations generated.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {businessOpportunities.map((bo) => (
                      <div
                        key={bo.id}
                        className="client-ai-finding-card"
                        style={{ borderLeft: '4px solid #6366f1' }}
                      >
                        <div className="client-ai-finding-top">
                          <h4 className="client-ai-finding-title">{bo.title}</h4>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              background: '#e0e7ff',
                              color: '#4338ca',
                              padding: '0.15rem 0.5rem',
                              borderRadius: 999,
                            }}
                          >
                            {bo.type === 'confirmed_pipeline' ? 'Active Pipeline' : 'Expansion Play'}
                          </span>
                        </div>
                        <div className="client-ai-finding-reason">
                          <strong>Rationale:</strong> {bo.dataBasis}
                        </div>
                        <div className="client-ai-action-box">
                          <span className="client-ai-action-text">🎯 Next Move: {bo.recommendedNextMove}</span>
                          <button
                            type="button"
                            className="client-ai-action-btn"
                            onClick={() => copyToClipboard(`Strategic Opportunity for ${summary.company}:\n${bo.title}\n${bo.dataBasis}\nRecommended Action: ${bo.recommendedNextMove}`, bo.id)}
                          >
                            {copiedId === bo.id ? '✓ Copied!' : '📋 Copy Pitch'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ────────────────────────────────────────────────────────
                  SECTION F: RECOMMENDED NEXT ACTIONS
                 ──────────────────────────────────────────────────────── */}
              <div className="client-ai-section-card" style={{ borderLeft: '4px solid #2563eb' }}>
                <div className="client-ai-section-head">
                  <div>
                    <h3 className="client-ai-section-title">
                      <span>⚡</span> Prioritized Action Playbook
                    </h3>
                    <p className="client-ai-section-sub">
                      Context-weighted recommendations derived directly from current client records
                    </p>
                  </div>
                </div>

                {recommendedActions.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                    All client workflows are current. No immediate actions required.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {recommendedActions.map((act) => (
                      <div
                        key={act.id}
                        style={{
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: 10,
                          padding: '0.85rem 1rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.45rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: '50%',
                                background: act.urgency === 'urgent' ? '#fee2e2' : act.urgency === 'high' ? '#fef3c7' : '#e0e7ff',
                                color: act.urgency === 'urgent' ? '#b91c1c' : act.urgency === 'high' ? '#b45309' : '#4338ca',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.72rem',
                                fontWeight: 800,
                              }}
                            >
                              {act.priority}
                            </span>
                            <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{act.title}</strong>
                          </div>
                          <span
                            className={`client-ai-severity-badge ${act.urgency || 'normal'}`}
                            style={{ fontSize: '0.66rem' }}
                          >
                            {act.urgency?.toUpperCase() || 'NORMAL'}
                          </span>
                        </div>

                        <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                          <strong>Reason:</strong> {act.reason}
                        </div>

                        {act.details && (
                          <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                            {act.details}
                          </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.3rem' }}>
                          {act.actionKey === 'schedule_followup' && (
                            <button
                              type="button"
                              className="client-ai-action-btn"
                              style={{ background: '#10b981', color: '#fff', borderColor: '#10b981' }}
                              onClick={() => setShowScheduleModal(true)}
                            >
                              📅 {act.actionLabel}
                            </button>
                          )}
                          {act.actionKey === 'manage_client' && onOpenManageWorkspace && (
                            <button
                              type="button"
                              className="client-ai-action-btn"
                              style={{ background: '#2563eb', color: '#fff', borderColor: '#2563eb' }}
                              onClick={() => onOpenManageWorkspace(clientId)}
                            >
                              ↗ {act.actionLabel}
                            </button>
                          )}
                          {act.actionKey === 'copy_script' && act.script && (
                            <button
                              type="button"
                              className="client-ai-action-btn"
                              onClick={() => copyToClipboard(act.script, act.id)}
                            >
                              {copiedId === act.id ? '✓ Copied!' : '📋 ' + act.actionLabel}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* ────────────────────────────────────────────────────────
                TAB 2: INTERACTIVE ASK AI CHAT
               ──────────────────────────────────────────────────────── */
            <div className="client-ai-chat-wrapper">
              <div className="client-ai-chat-header">
                <div>
                  <strong>Context:</strong> {summary.company} ({summary.clientCode})
                </div>
                <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  Live Data Grounded Assistant
                </span>
              </div>

              {/* Prompt Chips */}
              <div className="client-ai-prompt-chips">
                {[
                  'What should I follow up on with this client?',
                  'Why does this client need attention?',
                  'What payments are outstanding?',
                  'Are any contract renewals approaching?',
                  'Summarize this client recent activities',
                  'What cross-sell opportunities should we pitch?',
                ].map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="client-ai-prompt-chip"
                    onClick={() => handleSendChat(chip)}
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {/* Chat Thread */}
              <div className="client-ai-messages-scroll" ref={chatScrollRef}>
                {chatMessages.map((msg) => (
                  <div key={msg.id} className={`client-ai-msg ${msg.sender}`}>
                    <div className="client-ai-bubble">
                      {renderSimpleMarkdown(msg.text)}
                      {msg.sources && msg.sources.length > 0 && (
                        <div style={{ marginTop: '0.5rem', paddingTop: '0.4rem', borderTop: '1px solid #e2e8f0', fontSize: '0.7rem', color: '#64748b' }}>
                          <strong>Sources:</strong> {msg.sources.join(' • ')}
                        </div>
                      )}
                    </div>
                    <span className="client-ai-msg-meta">
                      {msg.sender === 'user' ? 'You' : 'AI Assistant'} • {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}

                {chatLoading && (
                  <div className="client-ai-msg ai">
                    <div className="client-ai-bubble" style={{ color: '#4f46e5', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="client-ai-spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                      Analyzing client records and generating response…
                    </div>
                  </div>
                )}

                {chatError && (
                  <div style={{ padding: '0.75rem', background: '#fee2e2', color: '#b91c1c', borderRadius: 8, fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{chatError}</span>
                    <button
                      type="button"
                      className="client-ai-action-btn"
                      onClick={() => handleSendChat("Summarize this client's recent activities")}
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>

              {/* Chat Input */}
              <form
                className="client-ai-chat-input-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
              >
                <input
                  type="text"
                  className="client-ai-chat-input"
                  placeholder={`Ask anything about ${summary.company || 'this client'}...`}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  disabled={chatLoading}
                />
                <button
                  type="submit"
                  className="client-ai-chat-send-btn"
                  disabled={!chatInput.trim() || chatLoading}
                >
                  Send
                </button>
              </form>
            </div>
          )}
        </div>

        {/* ── Modal: Schedule Follow-up ── */}
        {showScheduleModal && (
          <div className="client-ai-modal-overlay" onClick={() => setShowScheduleModal(false)}>
            <div className="client-ai-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="client-ai-modal-head">
                <h3>Schedule Client Follow-up</h3>
                <button
                  type="button"
                  className="client-ai-btn-close"
                  onClick={() => setShowScheduleModal(false)}
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleScheduleSubmit}>
                <div className="client-ai-modal-body">
                  <div className="client-ai-form-group">
                    <label className="client-ai-form-label">Client</label>
                    <input
                      type="text"
                      className="client-ai-form-input"
                      value={`${summary.company || summary.name} (${summary.clientCode})`}
                      disabled
                    />
                  </div>

                  <div className="client-ai-form-group">
                    <label className="client-ai-form-label">Follow-up Title / Agenda *</label>
                    <input
                      type="text"
                      className="client-ai-form-input"
                      placeholder="e.g. QBR Review & Retainer Discussion"
                      value={scheduleForm.title}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, title: e.target.value })}
                      required
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                    <div className="client-ai-form-group">
                      <label className="client-ai-form-label">Date *</label>
                      <input
                        type="date"
                        className="client-ai-form-input"
                        value={scheduleForm.followUpDate}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, followUpDate: e.target.value })}
                        required
                      />
                    </div>
                    <div className="client-ai-form-group">
                      <label className="client-ai-form-label">Time</label>
                      <input
                        type="text"
                        className="client-ai-form-input"
                        value={scheduleForm.followUpTime}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, followUpTime: e.target.value })}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                    <div className="client-ai-form-group">
                      <label className="client-ai-form-label">Channel</label>
                      <select
                        className="client-ai-form-select"
                        value={scheduleForm.type}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, type: e.target.value })}
                      >
                        <option value="Call">Phone Call</option>
                        <option value="Meeting">Meeting (Video/In-person)</option>
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="Email">Email</option>
                      </select>
                    </div>
                    <div className="client-ai-form-group">
                      <label className="client-ai-form-label">Priority</label>
                      <select
                        className="client-ai-form-select"
                        value={scheduleForm.priority}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, priority: e.target.value })}
                      >
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                        <option value="Urgent">Urgent</option>
                      </select>
                    </div>
                  </div>

                  <div className="client-ai-form-group">
                    <label className="client-ai-form-label">Discussion Notes / Preparation</label>
                    <textarea
                      className="client-ai-form-textarea"
                      rows={2}
                      placeholder="Key talking points or deliverables to review..."
                      value={scheduleForm.notes}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })}
                    />
                  </div>
                </div>

                <div className="client-ai-modal-foot">
                  <button
                    type="button"
                    className="client-ai-btn-refresh"
                    onClick={() => setShowScheduleModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="client-ai-btn-workspace"
                    style={{ background: '#10b981' }}
                    disabled={scheduleSubmitting}
                  >
                    {scheduleSubmitting ? 'Scheduling...' : 'Save Follow-up'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
