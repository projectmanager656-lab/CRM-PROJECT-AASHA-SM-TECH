import React, { useState, useEffect, useRef, useMemo } from 'react';
import apiClient from '../../../../../services/apiClient';
import './LeadsAIAssistant.css';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

// Simple safe markdown renderer for chat and insights
const renderSimpleMarkdown = (text) => {
  if (!text) return null;
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    if (line.startsWith('### ')) {
      return <h3 key={idx}>{line.replace('### ', '')}</h3>;
    }
    if (line.startsWith('#### ')) {
      return <h4 key={idx}>{line.replace('#### ', '')}</h4>;
    }
    if (line.startsWith('> ')) {
      return <blockquote key={idx}>{line.replace('> ', '')}</blockquote>;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      const content = line.substring(2);
      return (
        <li key={idx} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(content) }} />
      );
    }
    if (/^\d+\.\s/.test(line)) {
      const content = line.replace(/^\d+\.\s/, '');
      return (
        <li key={idx} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(content) }} />
      );
    }
    if (line.trim() === '') {
      return <div key={idx} style={{ height: '0.4rem' }} />;
    }
    return (
      <p key={idx} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(line) }} />
    );
  });
};

const formatInlineMarkdown = (str) => {
  if (!str) return '';
  return str
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.*?)`/g, '<code>$1</code>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>');
};

const PLAYBOOK_ACTIONS = [
  { id: 'conversion', label: '🎯 Conversion Strategy', tag: 'Fast-Track' },
  { id: 'next_action', label: '⚡ Next Best Action', tag: 'Stage Cadence' },
  { id: 'follow_up', label: '📞 Follow-up Script', tag: 'Call & WhatsApp' },
  { id: 'meeting_prep', label: '🤝 Discovery Agenda', tag: 'Consultative' },
  { id: 'service_pitch', label: '📦 IT Services Matrix', tag: 'Cross-Sell' },
];

export default function LeadsAIAssistant({
  leads = [],
  onSelectLead,
  onClose,
  initialOpenAI = false,
}) {
  const [activeTab, setActiveTab] = useState('recommendations'); // 'recommendations' | 'chat'
  const [categoryFilter, setCategoryFilter] = useState('attention'); // 'attention' | 'high_potential' | 'stalled' | 'followup' | 'single'

  // Overview Data from API
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Single Lead Deep-Dive State
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [playbookAction, setPlaybookAction] = useState('conversion');
  const [leadRec, setLeadRec] = useState(null);
  const [leadRecLoading, setLeadRecLoading] = useState(false);
  const [leadRecError, setLeadRecError] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  // Chat Panel State
  const [chatMessages, setChatMessages] = useState([
    {
      id: 'welcome',
      sender: 'assistant',
      text: "### 👋 Hello! I'm your **Leads AI Assistant**.\n\nI monitor all active opportunities and customer inquiries across the CRM.\n\nAsk me about lead prioritization, stalled accounts, follow-up scripts, or select any prompt below to get started!",
    },
  ]);
  const [inputQuery, setInputQuery] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatLeadContext, setChatLeadContext] = useState('');
  const chatScrollRef = useRef(null);

  // Load Overview Data
  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/bd/leads/recommendations/overview');
      if (res.data?.success && res.data.data) {
        setOverview(res.data.data);
        if (!selectedLeadId && res.data.data.leads?.length > 0) {
          setSelectedLeadId(res.data.data.leads[0]._id);
        }
      } else {
        setError('Unable to load AI leads recommendations.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'AI recommendation service unavailable. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  // Auto-scroll chat messages
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, chatLoading]);

  // Fetch single lead recommendation when selected
  useEffect(() => {
    if (categoryFilter === 'single' && selectedLeadId) {
      fetchLeadRecommendation(selectedLeadId, playbookAction);
    }
  }, [selectedLeadId, playbookAction, categoryFilter]);

  const fetchLeadRecommendation = async (leadId, action = playbookAction) => {
    if (!leadId) return;
    setLeadRecLoading(true);
    setLeadRecError('');
    try {
      const res = await apiClient.post(`/bd/leads/${leadId}/recommendations`, {
        actionType: action,
        action,
      });
      if (res.data?.success && res.data.data) {
        setLeadRec(res.data.data);
      } else {
        setLeadRecError('Could not generate recommendation.');
      }
    } catch (err) {
      setLeadRecError(err.response?.data?.message || 'Failed to fetch recommendation.');
    } finally {
      setLeadRecLoading(false);
    }
  };

  // Chat Submission Handler
  const handleSendChat = async (queryText = inputQuery) => {
    const text = String(queryText || '').trim();
    if (!text || chatLoading) return;

    const userMsg = {
      id: Date.now().toString(),
      sender: 'user',
      text,
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setInputQuery('');
    setChatLoading(true);

    try {
      const res = await apiClient.post('/bd/leads/ai/chat', {
        query: text,
        leadId: chatLeadContext || undefined,
      });

      if (res.data?.success && res.data.data?.reply) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            text: res.data.data.reply,
            leadId: res.data.data.leadId,
          },
        ]);
      } else {
        setChatMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            text: 'I could not process that request at this moment. Please try again.',
          },
        ]);
      }
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: `⚠️ Error: ${err.response?.data?.message || 'AI service temporarily unavailable. Please retry.'}`,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleCopyScript = (scriptText) => {
    if (!scriptText) return;
    navigator.clipboard.writeText(scriptText);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
  };

  const summary = overview?.summary || {};
  const currentLeadList = useMemo(() => {
    if (!overview) return [];
    switch (categoryFilter) {
      case 'attention':
        return overview.urgentAttention || [];
      case 'high_potential':
        return overview.highPotential || [];
      case 'stalled':
        return overview.stalledLeads || [];
      case 'followup':
        return overview.followUpRequired || [];
      default:
        return overview.leads || [];
    }
  }, [overview, categoryFilter]);

  const allAvailableLeads = overview?.leads?.length > 0 ? overview.leads : leads;

  return (
    <div className="leads-ai-panel">
      {/* ── Top Header ── */}
      <div className="leads-ai-header">
        <div className="leads-ai-title-wrap">
          <div className="leads-ai-icon-badge">✨</div>
          <div>
            <h3 className="leads-ai-title">
              Leads AI Assistant & Intelligence
              <span style={{ fontSize: '0.72rem', background: '#e0e7ff', color: '#4338ca', padding: '2px 8px', borderRadius: '12px' }}>
                Active
              </span>
            </h3>
            <p className="leads-ai-subtitle">
              Contextual prioritization, follow-up cadence, and data-backed closing playbooks for ASHA SM Technologies.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div className="leads-ai-nav-tabs">
            <button
              type="button"
              className={`leads-ai-tab-btn ${activeTab === 'recommendations' ? 'active' : ''}`}
              onClick={() => setActiveTab('recommendations')}
            >
              <span>📊 Recommendations</span>
              {summary.attentionCount > 0 && (
                <span className="leads-ai-tab-badge">{summary.attentionCount}</span>
              )}
            </button>
            <button
              type="button"
              className={`leads-ai-tab-btn ${activeTab === 'chat' ? 'active' : ''}`}
              onClick={() => setActiveTab('chat')}
            >
              <span>💬 AI Chat Panel</span>
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              className="leads-ai-close-btn"
              onClick={onClose}
              title="Close AI Assistant Panel"
              aria-label="Close"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="leads-ai-body">
        {/* ── Tab 1: Recommendations ── */}
        {activeTab === 'recommendations' && (
          <div>
            {/* KPI Glance Strip */}
            <div className="leads-ai-glance-strip">
              <div
                className={`leads-ai-glance-card ${categoryFilter === 'attention' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('attention')}
              >
                <span className="leads-ai-glance-label">
                  🚨 Attention Needed <span>{summary.attentionCount || 0}</span>
                </span>
                <span className="leads-ai-glance-value" style={{ color: '#dc2626' }}>
                  {summary.attentionCount || 0}
                </span>
                <span className="leads-ai-glance-hint">Overdue or uncontacted</span>
              </div>

              <div
                className={`leads-ai-glance-card ${categoryFilter === 'high_potential' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('high_potential')}
              >
                <span className="leads-ai-glance-label">
                  ⭐ High-Potential <span>{summary.highPotentialCount || 0}</span>
                </span>
                <span className="leads-ai-glance-value" style={{ color: '#4f46e5' }}>
                  {summary.highPotentialCount || 0}
                </span>
                <span className="leads-ai-glance-hint">Grade A & B qualified</span>
              </div>

              <div
                className={`leads-ai-glance-card ${categoryFilter === 'stalled' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('stalled')}
              >
                <span className="leads-ai-glance-label">
                  ⏱️ Stalled Leads <span>{summary.stalledCount || 0}</span>
                </span>
                <span className="leads-ai-glance-value" style={{ color: '#d97706' }}>
                  {summary.stalledCount || 0}
                </span>
                <span className="leads-ai-glance-hint">No touchpoint in 7+ days</span>
              </div>

              <div
                className={`leads-ai-glance-card ${categoryFilter === 'followup' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('followup')}
              >
                <span className="leads-ai-glance-label">
                  📞 Follow-up Today <span>{summary.followUpCount || 0}</span>
                </span>
                <span className="leads-ai-glance-value" style={{ color: '#059669' }}>
                  {summary.followUpCount || 0}
                </span>
                <span className="leads-ai-glance-hint">Scheduled outreach</span>
              </div>

              <div
                className={`leads-ai-glance-card ${categoryFilter === 'single' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('single')}
              >
                <span className="leads-ai-glance-label">
                  🎯 Deep-Dive Playbook
                </span>
                <span className="leads-ai-glance-value" style={{ color: '#2563eb' }}>
                  1-Click
                </span>
                <span className="leads-ai-glance-hint">Select individual lead</span>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="leads-ai-filter-pills">
              <button
                type="button"
                className={`leads-ai-pill-btn ${categoryFilter === 'attention' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('attention')}
              >
                🚨 Attention Needed ({summary.attentionCount || 0})
              </button>
              <button
                type="button"
                className={`leads-ai-pill-btn ${categoryFilter === 'high_potential' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('high_potential')}
              >
                ⭐ High Potential ({summary.highPotentialCount || 0})
              </button>
              <button
                type="button"
                className={`leads-ai-pill-btn ${categoryFilter === 'stalled' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('stalled')}
              >
                ⏱️ Stalled Opportunities ({summary.stalledCount || 0})
              </button>
              <button
                type="button"
                className={`leads-ai-pill-btn ${categoryFilter === 'followup' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('followup')}
              >
                📞 Due Today ({summary.followUpCount || 0})
              </button>
              <button
                type="button"
                className={`leads-ai-pill-btn ${categoryFilter === 'single' ? 'active' : ''}`}
                onClick={() => setCategoryFilter('single')}
              >
                🎯 Single Lead Playbook
              </button>
            </div>

            {loading ? (
              <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>⚡</span> Analyzing live CRM leads and calculating contextual scores...
              </div>
            ) : error ? (
              <div style={{ padding: '1.5rem', background: '#fee2e2', color: '#991b1b', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{error}</span>
                <button type="button" onClick={loadOverview} className="leads-ai-pill-btn" style={{ background: '#fff' }}>Retry</button>
              </div>
            ) : categoryFilter === 'single' ? (
              /* Single Lead Deep-Dive View */
              <div>
                <div className="leads-ai-single-controls">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1e1b4b' }}>
                      Target Lead:
                    </label>
                    <select
                      className="leads-ai-single-select"
                      value={selectedLeadId}
                      onChange={(e) => setSelectedLeadId(e.target.value)}
                    >
                      {allAvailableLeads.map((ld) => (
                        <option key={ld._id} value={ld._id}>
                          {ld.name} ({ld.company || 'Direct'}) — {ld.leadCode || 'LD'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedLeadId && onSelectLead && (
                    <button
                      type="button"
                      className="leads-ai-card-btn"
                      onClick={() => onSelectLead(selectedLeadId)}
                    >
                      Open Lead Drawer →
                    </button>
                  )}
                </div>

                {/* Playbook Action Tabs */}
                <div className="leads-ai-playbook-tabs">
                  {PLAYBOOK_ACTIONS.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      className={`leads-ai-playbook-tab ${playbookAction === act.id ? 'active' : ''}`}
                      onClick={() => setPlaybookAction(act.id)}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>

                {leadRecLoading ? (
                  <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                    Generating customized strategic playbook...
                  </div>
                ) : leadRecError ? (
                  <div style={{ padding: '1rem', background: '#fee2e2', color: '#b91c1c', borderRadius: '8px' }}>
                    {leadRecError}
                  </div>
                ) : leadRec ? (
                  <div className="leads-ai-detail-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                      <div>
                        <span className={`leads-ai-score-pill score-${leadRec.grade?.toLowerCase() || 'b'}`} style={{ marginRight: '0.5rem' }}>
                          Score: {leadRec.leadScore}/100 • Grade {leadRec.grade}
                        </span>
                        <h4 className="leads-ai-detail-title" style={{ display: 'inline' }}>
                          {leadRec.title}
                        </h4>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                          {leadRec.contextSummary}
                        </div>
                      </div>
                    </div>

                    <div className="leads-ai-rec-action-box" style={{ marginBottom: '0.85rem' }}>
                      <div className="leads-ai-rec-action-text">
                        ⚡ Recommended Action: {leadRec.recommendedAction}
                      </div>
                      <div className="leads-ai-rec-why-text">
                        💡 Rationale: {leadRec.why}
                      </div>
                    </div>

                    {leadRec.suggestedScriptOrAgenda && (
                      <div className="leads-ai-script-box">
                        <button
                          type="button"
                          className="leads-ai-copy-btn"
                          onClick={() => handleCopyScript(leadRec.suggestedScriptOrAgenda)}
                        >
                          {copiedScript ? '✓ Copied!' : 'Copy Script'}
                        </button>
                        <strong>Suggested Script / Discussion Agenda:</strong>
                        <div style={{ marginTop: '0.35rem', whiteSpace: 'pre-line' }}>
                          {leadRec.suggestedScriptOrAgenda}
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', fontSize: '0.8rem', color: '#334155', marginTop: '0.85rem', paddingTop: '0.65rem', borderTop: '1px solid #e2e8f0' }}>
                      <span>📦 <strong>Solution:</strong> {leadRec.potentialService || 'Full Stack IT'}</span>
                      <span>⏱️ <strong>Timing:</strong> {leadRec.recommendedFollowUp || 'Within 48h'}</span>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              /* Grid of Recommended Leads */
              <div>
                {currentLeadList.length === 0 ? (
                  <div style={{ padding: '2.5rem', textAlign: 'center', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px' }}>
                    <p style={{ color: '#64748b', margin: 0 }}>
                      No leads matching this category right now. Great job keeping your pipeline healthy!
                    </p>
                  </div>
                ) : (
                  <div className="leads-ai-cards-grid">
                    {currentLeadList.map((lead) => {
                      const gradeClass = `score-${(lead.grade || 'b').toLowerCase()}`;
                      const daysText = lead.daysSinceContact === 0 ? 'Today' : `${lead.daysSinceContact}d ago`;

                      return (
                        <div key={lead._id} className="leads-ai-rec-card">
                          <div className="leads-ai-card-top">
                            <div>
                              <h4 className="leads-ai-lead-name">{lead.name}</h4>
                              <span className="leads-ai-lead-company">
                                {lead.company || 'Individual'} • {lead.leadCode || 'LD'}
                              </span>
                            </div>
                            <span className={`leads-ai-score-pill ${gradeClass}`}>
                              {lead.leadScore || 50}/100
                            </span>
                          </div>

                          <div className="leads-ai-rec-action-box">
                            <div className="leads-ai-rec-action-text">
                              {lead.status === 'New'
                                ? 'Initiate First Call & Qualify Requirement'
                                : lead.status === 'Proposal'
                                ? 'Conduct Closing Call on Proposed Scope'
                                : lead.status === 'Negotiation'
                                ? 'Finalize Commercial Milestone Payment Terms'
                                : 'Schedule Discovery Demo & Confirm Timeline'}
                            </div>
                            <div className="leads-ai-rec-why-text">
                              Stage: <strong>{lead.status}</strong> • Priority: <strong>{lead.priority}</strong> • Last contact: <strong>{daysText}</strong>
                            </div>
                          </div>

                          <div className="leads-ai-card-footer">
                            <span className="leads-ai-value-tag">
                              {formatINR(lead.estimatedValue || 0)}
                            </span>
                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                              <button
                                type="button"
                                className="leads-ai-card-btn"
                                onClick={() => {
                                  setSelectedLeadId(lead._id);
                                  setCategoryFilter('single');
                                }}
                              >
                                Playbook
                              </button>
                              {onSelectLead && (
                                <button
                                  type="button"
                                  className="leads-ai-card-btn"
                                  style={{ background: '#eef2ff', color: '#4338ca', borderColor: '#c7d2fe' }}
                                  onClick={() => onSelectLead(lead._id)}
                                >
                                  View Lead
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Tab 2: AI Chat Panel ── */}
        {activeTab === 'chat' && (
          <div className="leads-ai-chat-container">
            {/* Chat Context Bar */}
            <div className="leads-ai-chat-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>🎯 <strong>Context:</strong></span>
                <select
                  style={{ border: '1px solid #cbd5e1', borderRadius: '5px', padding: '2px 6px', fontSize: '0.78rem', background: '#fff' }}
                  value={chatLeadContext}
                  onChange={(e) => setChatLeadContext(e.target.value)}
                >
                  <option value="">All CRM Leads ({overview?.leads?.length || leads.length})</option>
                  {allAvailableLeads.map((ld) => (
                    <option key={ld._id} value={ld._id}>
                      {ld.name} ({ld.company || 'Direct'})
                    </option>
                  ))}
                </select>
              </div>

              <span style={{ fontSize: '0.73rem', color: '#64748b' }}>
                Powered by Live MongoDB CRM Data
              </span>
            </div>

            {/* Quick Prompt Chips */}
            <div className="leads-ai-chat-chips">
              <button
                type="button"
                className="leads-ai-chip"
                onClick={() => handleSendChat("Which leads need immediate follow-up today?")}
              >
                ⚡ Today's Follow-ups
              </button>
              <button
                type="button"
                className="leads-ai-chip"
                onClick={() => handleSendChat("Which leads are stalled with no contact for over 7 days?")}
              >
                🚨 Stalled Leads (&gt;7d)
              </button>
              <button
                type="button"
                className="leads-ai-chip"
                onClick={() => handleSendChat("What are our highest priority and highest value leads?")}
              >
                ⭐ High-Value Opportunities
              </button>
              <button
                type="button"
                className="leads-ai-chip"
                onClick={() => handleSendChat("How can we improve conversion rate for leads in Proposal stage?")}
              >
                📈 Proposal Conversion Advice
              </button>
              <button
                type="button"
                className="leads-ai-chip"
                onClick={() => handleSendChat("Give me a live pipeline health summary and stage breakdown.")}
              >
                📊 Pipeline Funnel Stats
              </button>
            </div>

            {/* Messages Thread */}
            <div className="leads-ai-messages-scroll" ref={chatScrollRef}>
              {chatMessages.map((msg) => (
                <div key={msg.id} className={`leads-ai-msg ${msg.sender}`}>
                  <div>{renderSimpleMarkdown(msg.text)}</div>
                  {msg.leadId && onSelectLead && (
                    <button
                      type="button"
                      className="leads-ai-card-btn"
                      style={{ alignSelf: 'flex-start', marginTop: '0.6rem' }}
                      onClick={() => onSelectLead(msg.leadId)}
                    >
                      Open Associated Lead →
                    </button>
                  )}
                </div>
              ))}

              {chatLoading && (
                <div className="leads-ai-msg assistant" style={{ fontStyle: 'italic', color: '#64748b' }}>
                  <span>⚡ Analyzing lead metrics and generating recommendation...</span>
                </div>
              )}
            </div>

            {/* Input Bar */}
            <form
              className="leads-ai-chat-input-bar"
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
            >
              <input
                type="text"
                className="leads-ai-chat-input"
                placeholder="Ask anything about leads (e.g. 'Who should I call first today?', 'Conversion strategy for Lead X')..."
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                disabled={chatLoading}
              />
              <button
                type="submit"
                className="leads-ai-send-btn"
                disabled={!inputQuery.trim() || chatLoading}
              >
                <span>Send</span>
                <span>→</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
