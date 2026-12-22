import React from 'react';
import ReactDOM from 'react-dom/client';
import '@/lib/i18n';
import App from './App.tsx';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import './style.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);

