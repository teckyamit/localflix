import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

console.log('==================================================');
console.log('[RENDERER STARTUP DIAGNOSTICS]');
console.log('  navigator.userAgent :', navigator.userAgent);
console.log('  window.location.href:', window.location.href);
console.log('  window.api          :', typeof window.api !== 'undefined' ? window.api : 'undefined');
console.log('  Object.keys(window) :', Object.keys(window));
console.log('  Object.keys(window.api || {}):', Object.keys(window.api || {}));
console.log('==================================================');

if (typeof window.api === 'undefined') {
  console.error('[RENDERER STARTUP] ERROR: window.api is UNDEFINED!');
  if (!navigator.userAgent.includes('Electron')) {
    console.warn('[RENDERER STARTUP] REASON: App is running in standard web browser, not inside Electron!');
  } else {
    console.warn('[RENDERER STARTUP] REASON: App is inside Electron, but preload.js failed or path is wrong.');
  }
} else {
  console.log('[RENDERER STARTUP] SUCCESS: window.api bridge is active with', Object.keys(window.api).length, 'methods.');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
