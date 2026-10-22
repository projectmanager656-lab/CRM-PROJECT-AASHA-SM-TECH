import React from 'react';

/**
 * ClientErrorBoundary
 * Catches rendering exceptions within ClientWorkspace or client details
 * and displays an actionable recovery card instead of a blank white screen.
 */
export default class ClientErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ClientErrorBoundary caught an uncaught render error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      const { onBack, clientId } = this.props;
      const errorMessage = this.state.error?.message || 'An unexpected rendering error occurred.';

      return (
        <div
          style={{
            padding: '2.5rem 1.5rem',
            maxWidth: '680px',
            margin: '3rem auto',
            background: '#ffffff',
            border: '1px solid #fecaca',
            borderRadius: '14px',
            boxShadow: '0 10px 25px -5px rgba(220, 38, 38, 0.08)',
            textAlign: 'center',
            fontFamily: 'inherit',
          }}
        >
          <div
            style={{
              width: '52px',
              height: '52px',
              margin: '0 auto 1.25rem auto',
              borderRadius: '50%',
              background: '#fee2e2',
              color: '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.65rem',
            }}
          >
            ⚠️
          </div>

          <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.25rem', color: '#0f172a', fontWeight: 800 }}>
            Unable to Display Client Workspace
          </h3>

          <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.875rem', color: '#64748b', lineHeight: 1.5 }}>
            A rendering exception was intercepted while loading account data for{' '}
            <strong style={{ color: '#0f172a' }}>{clientId ? `ID: ${clientId}` : 'this client'}</strong>.
            The rest of your CRM session remains safe and operational.
          </p>

          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              margin: '0 auto 1.5rem auto',
              textAlign: 'left',
              fontSize: '0.8rem',
              color: '#991b1b',
              fontFamily: 'monospace',
              maxHeight: '120px',
              overflowY: 'auto',
            }}
          >
            <strong>Error:</strong> {errorMessage}
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={this.handleRetry}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: '#2563eb',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.25rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              🔄 Try Reloading Workspace
            </button>

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: '#ffffff',
                  color: '#334155',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '0.55rem 1.25rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                ← Return to Client List
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
