import React, { useContext } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import LanguageContext from '../context/LanguageContext';

class ErrorBoundaryInner extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReset = async () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        } catch (_) {}
      }
      window.location.reload();
    }
  };

  render() {
    const t = this.props.t || ((_, fb) => fb);
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div style={{
          padding: '40px 20px',
          maxWidth: '650px',
          margin: '40px auto',
          textAlign: 'center',
          backgroundColor: 'var(--bg-surface, #ffffff)',
          border: '1px solid var(--border-light, #e2e8f0)',
          borderRadius: '16px',
          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.08)'
        }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: '#fee2e2',
            color: '#dc2626',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 20px'
          }}>
            <AlertTriangle size={32} />
          </div>

          <h2 style={{ fontSize: '1.4rem', fontWeight: '800', color: '#1e293b', marginBottom: '8px' }}>
            {this.props.title || t('errorBoundary.title', 'Something went wrong in this section')}
          </h2>

          <p style={{ fontSize: '0.92rem', color: '#64748b', marginBottom: '24px', lineHeight: 1.6 }}>
            {this.props.message || t('errorBoundary.message', 'An unexpected rendering issue occurred. Our system recorded this incident.')}
          </p>

          {this.state.error && (
            <pre style={{
              textAlign: 'left',
              padding: '10px 12px',
              backgroundColor: 'var(--bg-surface-alt, #f8fafc)',
              border: '1px solid var(--border-light, #cbd5e1)',
              borderRadius: '8px',
              fontSize: '0.75rem',
              color: '#dc2626',
              overflowX: 'auto',
              marginBottom: '20px',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word'
            }}>
              {this.state.error.message || this.state.error.toString()}
            </pre>
          )}

          <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={this.handleReset}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 20px',
                fontWeight: '700'
              }}
            >
              <RefreshCw size={16} />
              <span>{t('errorBoundary.reloadSection', 'Reload Section')}</span>
            </button>

            <a
              href="/"
              className="btn btn-outline"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 20px',
                fontWeight: '700',
                textDecoration: 'none'
              }}
            >
              <Home size={16} />
              <span>{t('errorBoundary.returnHome', 'Return Home')}</span>
            </a>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function ErrorBoundary(props) {
  const ctx = useContext(LanguageContext);
  return <ErrorBoundaryInner {...props} t={ctx?.t} />;
}
