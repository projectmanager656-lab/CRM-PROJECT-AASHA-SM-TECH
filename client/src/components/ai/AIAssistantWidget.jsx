import React, { useContext, useEffect, useRef, useState } from 'react';
import apiClient from '../../services/apiClient';
import { AppContext } from '../../context/AppContext';
import './AIAssistantWidget.css';

export default function AIAssistantWidget({ context = 'IT Department Workspace' }) {
  const { user } = useContext(AppContext);
  const [isOpen, setIsOpen] = useState(false);
  const [providerStatus, setProviderStatus] = useState({ isConfigured: false });
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: `👋 **Hello ${user?.firstName || 'there'}!** I'm your **Asha SM Technologies AI Assistant**.\n\nI can help you troubleshoot CRM errors, check the status of your tickets, find open requests, or draft new engineering demands. What can I help you with today?`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmingActionId, setConfirmingActionId] = useState(null);
  const messagesEndRef = useRef(null);

  // Suggested prompt chips
  const promptChips = [
    'My CRM login is not working',
    'Raise Website Maintenance Request',
    'What is the status of my ticket?',
    'Which requests need my attention?',
    'Help me report a software bug',
  ];

  // Load provider status
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const res = await apiClient.get('/ai/status');
        setProviderStatus(res.data?.data || { isConfigured: false });
      } catch (err) {
        setProviderStatus({ isConfigured: false });
      }
    };
    checkStatus();
  }, []);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSendMessage = async (customText = null) => {
    const textToSend = customText || input;
    if (!textToSend || !textToSend.trim() || loading) return;

    const userMsg = {
      role: 'user',
      text: textToSend.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await apiClient.post('/ai/chat', {
        message: textToSend.trim(),
        context,
        history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      });

      const data = res.data?.data;
      const assistantMsg = {
        role: 'assistant',
        text: data?.reply || 'I processed your request.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        suggestedActions: data?.suggestedActions || [],
        matches: data?.matches || [],
        actionProposal: data?.suggestedActions?.find((a) =>
          ['CREATE_TICKET_PROPOSAL', 'CREATE_REQUEST_PROPOSAL'].includes(a.intent)
        ),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errorMsg = {
        role: 'assistant',
        text: `⚠️ **Error**: ${err.response?.data?.message || 'Unable to communicate with AI Assistant. Please check server connection.'}`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmProposal = async (proposal, msgIndex) => {
    const actionType = proposal.intent === 'CREATE_TICKET_PROPOSAL' ? 'ticket' : 'request';
    setConfirmingActionId(msgIndex);

    try {
      const res = await apiClient.post('/ai/confirm-create', {
        type: actionType,
        data: proposal.data,
      });

      const created = res.data?.data;
      const confirmNotice = `✅ **Confirmed & Saved to MongoDB Atlas!**\n\n• **${created.type === 'ticket' ? 'Support Ticket' : 'Technical Request'} ID**: \`${created.id}\`\n• **Status**: \`${created.record?.status || 'Submitted'}\`\n• **Title**: ${proposal.data.title}\n\nThe IT Department team has been notified in their operational queue.`;

      setMessages((prev) => {
        const copy = [...prev];
        copy[msgIndex] = {
          ...copy[msgIndex],
          actionProposal: null, // Dismiss card after creation
          text: `${copy[msgIndex].text}\n\n---\n${confirmNotice}`,
        };
        return copy;
      });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to persist record in MongoDB Atlas.');
    } finally {
      setConfirmingActionId(null);
    }
  };

  const renderFormattedText = (text) => {
    // Simple light parser for markdown bold and linebreaks
    const lines = text.split('\n');
    return lines.map((line, idx) => {
      if (line.startsWith('### ')) {
        return <h3 key={idx}>{line.replace('### ', '')}</h3>;
      }
      if (line.startsWith('- ')) {
        return <li key={idx}>{line.replace('- ', '')}</li>;
      }
      if (line.trim() === '---') {
        return <hr key={idx} style={{ border: 'none', borderTop: '1px solid #cbd5e1', margin: '8px 0' }} />;
      }
      return <p key={idx} style={{ margin: '4px 0' }}>{line}</p>;
    });
  };

  return (
    <>
      {/* ── Floating AI Trigger Button ── */}
      <button
        type="button"
        className="ai-float-trigger"
        onClick={() => setIsOpen(true)}
        title="Open AI CRM Assistant & Helpdesk"
        id="btn-ai-assistant-trigger"
      >
        <span className="ai-pulse-dot" />
        <span>✨ AI Assistant &amp; Helpdesk</span>
      </button>

      {/* ── Slide-Out Drawer ── */}
      {isOpen && (
        <div className="ai-drawer-overlay" onClick={() => setIsOpen(false)}>
          <div className="ai-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            {/* Header */}
            <div className="ai-header">
              <div className="ai-header-info">
                <h3>
                  <span>✨</span> Asha SM Technologies AI Assistant
                </h3>
                <p>Operational Runbooks &bull; Technical Support Copilot</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="ai-model-badge">
                  {providerStatus.isConfigured ? 'Gemini 1.5 Flash' : 'CRM Runbook Engine'}
                </span>
                <button type="button" className="ai-close-btn" onClick={() => setIsOpen(false)} aria-label="Close">
                  ✕
                </button>
              </div>
            </div>

            {/* Context bar */}
            <div className="ai-context-bar">
              <span><strong>Active Context:</strong> {context}</span>
              <span>Atlas Connected 🟢</span>
            </div>

            {/* Notice if Gemini key not set */}
            {!providerStatus.isConfigured && (
              <div className="ai-config-note">
                <span>💡</span>
                <span>
                  <strong>Notice:</strong> GEMINI_API_KEY is not configured in <code>server/.env</code>. Running on internal CRM diagnostic engine.
                </span>
              </div>
            )}

            {/* Messages Scroll Area */}
            <div className="ai-messages-area">
              {messages.map((m, idx) => (
                <div key={idx} className={`ai-msg ${m.role === 'user' ? 'ai-msg-user' : 'ai-msg-assistant'}`}>
                  <div className="ai-bubble">
                    {renderFormattedText(m.text)}

                    {/* Operational Match Chips */}
                    {m.matches && m.matches.length > 0 && (
                      <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {m.matches.map((item, mIdx) => (
                          <div
                            key={mIdx}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              fontSize: '0.8rem',
                              color: '#0f172a',
                            }}
                          >
                            <strong>[{item.id}]</strong> {item.title} — <span style={{ color: '#059669', fontWeight: 600 }}>{item.status}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Interactive Action Proposal Card */}
                    {m.actionProposal && (
                      <div className="ai-proposal-card">
                        <div className="ai-proposal-header">
                          ⚡ Proposed {m.actionProposal.intent === 'CREATE_TICKET_PROPOSAL' ? 'Support Ticket' : 'Technical Request'}
                        </div>
                        <div className="ai-proposal-title">
                          {m.actionProposal.data.title}
                        </div>
                        <div className="ai-proposal-meta">
                          Category: <strong>{m.actionProposal.data.category}</strong> &bull; Priority: <strong>{m.actionProposal.data.priority}</strong>
                        </div>
                        <div className="ai-proposal-actions">
                          <button
                            type="button"
                            className="ai-btn-confirm"
                            onClick={() => handleConfirmProposal(m.actionProposal, idx)}
                            disabled={confirmingActionId === idx}
                          >
                            {confirmingActionId === idx ? 'Creating in Atlas...' : '✓ Confirm & Create in Atlas'}
                          </button>
                          <button
                            type="button"
                            className="ai-btn-dismiss"
                            onClick={() => {
                              setMessages((prev) => {
                                const copy = [...prev];
                                copy[idx] = { ...copy[idx], actionProposal: null };
                                return copy;
                              });
                            }}
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <span className="ai-msg-time">{m.time}</span>
                </div>
              ))}

              {loading && (
                <div className="ai-msg ai-msg-assistant">
                  <div className="ai-bubble" style={{ color: '#64748b' }}>
                    <span>✨ AI Assistant is analyzing your query...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick Prompt Chips */}
            <div className="ai-prompt-chips">
              {promptChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="ai-chip"
                  onClick={() => handleSendMessage(chip)}
                  disabled={loading}
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Input Form */}
            <form
              className="ai-input-area"
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
            >
              <input
                type="text"
                className="ai-input-box"
                placeholder="Ask a question or describe an issue..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading}
                id="ai-input-field"
              />
              <button
                type="submit"
                className="ai-send-btn"
                disabled={!input.trim() || loading}
                id="btn-ai-send"
              >
                ➤
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
