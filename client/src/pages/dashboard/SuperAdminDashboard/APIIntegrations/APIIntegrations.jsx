import { useCallback, useEffect, useState } from 'react';
import apiClient from '../../../../services/apiClient';
import SuperAdminLayout from '../components/SuperAdminLayout';

const AVAILABLE_EVENTS = [
  'user.created',
  'user.updated',
  'leave.updated',
  'project.completed',
  'task.overdue',
  'invoice.paid',
];

export default function APIIntegrations() {
  const [config, setConfig] = useState({
    webhookUrl: '',
    webhookEvents: ['user.created', 'leave.updated', 'project.completed'],
    enableWebhooks: false,
    apiKeyPrefix: '',
    isKeyConfigured: false,
    apiKeyLastRotatedAt: null,
    rateLimitPerMin: 120,
    allowedOrigins: '',
    environment: 'development',
    databaseStatus: 'unknown',
    activeEndpoints: [],
  });
  const [newApiKey, setNewApiKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadConfig = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/super-admin/api-integrations');
      if (res.data?.data) {
        setConfig((prev) => ({ ...prev, ...res.data.data }));
      }
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load API & Integrations configuration.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const toggleEvent = (evt) => {
    setConfig((prev) => {
      const exists = prev.webhookEvents.includes(evt);
      return {
        ...prev,
        webhookEvents: exists ? prev.webhookEvents.filter((e) => e !== evt) : [...prev.webhookEvents, evt],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setMessage('');
      setError('');
      const res = await apiClient.put('/super-admin/api-integrations', {
        webhookUrl: config.webhookUrl,
        webhookEvents: config.webhookEvents,
        enableWebhooks: config.enableWebhooks,
        rateLimitPerMin: Number(config.rateLimitPerMin) || 120,
        allowedOrigins: config.allowedOrigins,
      });
      if (res.data?.data) {
        setConfig((prev) => ({ ...prev, ...res.data.data }));
      }
      setMessage('API & Integration settings saved to MongoDB.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update API settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleRotateKey = async () => {
    try {
      setRotating(true);
      setMessage('');
      setError('');
      const res = await apiClient.post('/super-admin/api-integrations/rotate-key');
      const data = res.data?.data || {};
      setNewApiKey(data.apiKey || '');
      setConfig((prev) => ({
        ...prev,
        apiKeyPrefix: data.apiKeyPrefix || prev.apiKeyPrefix,
        isKeyConfigured: true,
        apiKeyLastRotatedAt: data.apiKeyLastRotatedAt || new Date().toISOString(),
      }));
      setMessage('New integration API key generated. Save it securely — it will not be shown again.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to rotate API key.');
    } finally {
      setRotating(false);
    }
  };

  return (
    <SuperAdminLayout pageTitle="API & Integrations">
      <div className="page-card">
        <div className="page-header-row">
          <div>
            <div className="section-kicker">System Integrations</div>
            <h2>API &amp; Webhooks Control Center</h2>
            <p className="section-subtitle">
              Manage webhook delivery, API rate limits, key rotation, and active REST route groups.
            </p>
          </div>
          <span className="sac-kpi-pill pill-emerald">
            DB: {config.databaseStatus} • {config.environment}
          </span>
        </div>

        {error && <div className="resource-message error" style={{ marginTop: '1rem' }}>{error}</div>}
        {message && <div className="resource-message success" style={{ marginTop: '1rem' }}>{message}</div>}

        {loading ? (
          <div className="resource-empty">Loading integration settings...</div>
        ) : (
          <form onSubmit={handleSave} style={{ marginTop: '1.25rem', display: 'grid', gap: '1.25rem' }}>
            <div style={{ padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <strong style={{ display: 'block', color: '#0f172a' }}>Service API Key</strong>
                  <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                    {config.isKeyConfigured
                      ? `Active key: ${config.apiKeyPrefix} (Last rotated: ${config.apiKeyLastRotatedAt ? new Date(config.apiKeyLastRotatedAt).toLocaleString() : 'Unknown'})`
                      : 'No integration key generated yet.'}
                  </span>
                </div>
                <button type="button" className="secondary-btn" onClick={handleRotateKey} disabled={rotating}>
                  {rotating ? 'Generating...' : config.isKeyConfigured ? 'Rotate API Key' : 'Generate API Key'}
                </button>
              </div>
              {newApiKey && (
                <div style={{ marginTop: '0.75rem', padding: '0.65rem 0.85rem', borderRadius: '8px', background: '#0f172a', color: '#f8fafc', fontFamily: 'monospace', fontSize: '0.82rem', wordBreak: 'break-all' }}>
                  {newApiKey}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Webhook Endpoint URL</span>
                <input
                  type="url"
                  placeholder="https://example.com/webhooks/crm"
                  value={config.webhookUrl}
                  onChange={(e) => setConfig({ ...config, webhookUrl: e.target.value })}
                  style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Rate Limit (requests / min)</span>
                <input
                  type="number"
                  min={10}
                  max={5000}
                  value={config.rateLimitPerMin}
                  onChange={(e) => setConfig({ ...config, rateLimitPerMin: e.target.value })}
                  style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Allowed CORS Origins (comma separated)</span>
                <input
                  type="text"
                  placeholder="https://app.company.com"
                  value={config.allowedOrigins}
                  onChange={(e) => setConfig({ ...config, allowedOrigins: e.target.value })}
                  style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                />
              </label>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.enableWebhooks}
                onChange={(e) => setConfig({ ...config, enableWebhooks: e.target.checked })}
              />
              <span>Enable outgoing CRM webhook dispatches</span>
            </label>

            <div>
              <strong style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem' }}>Subscribed Events</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {AVAILABLE_EVENTS.map((evt) => {
                  const checked = config.webhookEvents.includes(evt);
                  return (
                    <button
                      key={evt}
                      type="button"
                      onClick={() => toggleEvent(evt)}
                      style={{
                        padding: '0.35rem 0.7rem',
                        borderRadius: '999px',
                        fontSize: '0.78rem',
                        border: checked ? '1px solid #2563eb' : '1px solid #cbd5e1',
                        background: checked ? '#eff6ff' : '#ffffff',
                        color: checked ? '#1d4ed8' : '#475569',
                        cursor: 'pointer',
                      }}
                    >
                      {checked ? '✓ ' : ''}{evt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <strong style={{ display: 'block', fontSize: '0.85rem', marginBottom: '0.5rem' }}>Active Mounted Backend Endpoints</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {(config.activeEndpoints || []).map((ep) => (
                  <code key={ep} style={{ padding: '0.25rem 0.55rem', background: '#f1f5f9', borderRadius: '6px', fontSize: '0.76rem' }}>
                    {ep}
                  </code>
                ))}
              </div>
            </div>

            <div>
              <button type="submit" className="primary-btn" disabled={saving}>
                {saving ? 'Saving...' : 'Save Integration Settings'}
              </button>
            </div>
          </form>
        )}
      </div>
    </SuperAdminLayout>
  );
}
