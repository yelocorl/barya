import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { AppErrorBoundary } from '@/components/layout/AppErrorBoundary';
import { isNativePlatform } from '@/engine/nativePlatform';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root mount element #root was not found.');
}

createRoot(rootEl).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);

// Register offline PWA service worker in production web browsers (not inside Capacitor native app)
if (
  import.meta.env.PROD &&
  !isNativePlatform() &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration is optional progressive enhancement
    });
  });
}
