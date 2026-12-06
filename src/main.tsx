import React, { Component, ErrorInfo, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    (window as unknown as { __deferredPWAInstallPrompt?: Event }).__deferredPWAInstallPrompt = e;
  });

  if ('serviceWorker' in navigator) {
    registerSW({
      immediate: true,
      onRegisterError(err) {
        console.warn('PWA service worker registration error:', err);
      },
    });
  }
}

interface ErrorBoundaryProps {
  children?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;
  declare state: ErrorBoundaryState;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application runtime error caught by AppErrorBoundary:', error, info);
  }

  handleReload = () => {
    try {
      window.location.reload();
    } catch {
      window.location.href = '/';
    }
  };

  handleClearLocalSessionAndReload = () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const keysToReset = [
          'biz_suite_active_user',
          'biz_suite_original_admin',
          'biz_suite_support_chat_pos',
          'biz_suite_language',
          'biz_suite_acknowledged_customer_ids',
        ];
        keysToReset.forEach((k) => {
          try {
            window.localStorage.removeItem(k);
          } catch {}
        });
        // Also strip any malformed JSON values in biz_suite_* keys without wiping valid DB keys
        for (let i = window.localStorage.length - 1; i >= 0; i--) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith('biz_suite_') && k !== 'biz_suite_require_admin_approval') {
            try {
              const raw = window.localStorage.getItem(k);
              if (raw) JSON.parse(raw);
            } catch {
              try {
                window.localStorage.removeItem(k);
              } catch {}
            }
          }
        }
      }
    } catch {}
    this.handleReload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-slate-900 border border-rose-500/30 rounded-3xl p-7 shadow-2xl space-y-5 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-2xl">
              ⚠️
            </div>
            <div className="space-y-2">
              <h1 className="text-lg font-extrabold text-white">
                Screen Display Interrupted
              </h1>
              <p className="text-xs text-slate-300 leading-relaxed">
                ایپلیکیشن لوڈ ہوتے وقت عارضی مسئلہ پیش آیا۔ براہِ کرم نیچے موجود بٹن سے دوبارہ لوڈ کریں۔
              </p>
              {this.state.errorMessage && (
                <p className="text-[11px] font-mono text-rose-300 bg-rose-950/50 border border-rose-500/20 rounded-xl px-3 py-2 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition cursor-pointer"
              >
                🔄 Reload App
              </button>
              <button
                type="button"
                onClick={this.handleClearLocalSessionAndReload}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-white/10 transition cursor-pointer"
              >
                🧹 Repair Local Cache &amp; Reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </StrictMode>
  );
}
