import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/common/ErrorBoundary';
import './index.css';

if (typeof window.api === 'undefined') {
  console.error('[RENDERER STARTUP] ERROR: window.api is UNDEFINED!');
  if (!navigator.userAgent.includes('Electron')) {
    console.warn('[RENDERER STARTUP] REASON: App is running in standard web browser, not inside Electron!');
  } else {
    console.warn('[RENDERER STARTUP] REASON: App is inside Electron, but preload.js failed or path is wrong.');
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
