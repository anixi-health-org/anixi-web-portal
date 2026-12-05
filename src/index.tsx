import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './styles/animations.css';
import App from './App';
import { AuthProvider } from './hooks/AuthContext';
import { registerServiceWorker } from './lib/registerServiceWorker';
import reportWebVitals from './reportWebVitals';
import * as Sentry from '@sentry/react';
import { initSentry } from './lib/sentry';
import { AppErrorFallback } from './components/AppErrorFallback';

initSentry();

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);
root.render(
  <React.StrictMode>
    <Sentry.ErrorBoundary fallback={<AppErrorFallback />}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </Sentry.ErrorBoundary>
  </React.StrictMode>
);
registerServiceWorker();
reportWebVitals();
