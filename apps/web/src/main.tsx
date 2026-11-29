import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import App from './App';
import { staticDemoMode } from './config/env';
import { initAnalytics } from './lib/analytics';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root container missing');

initAnalytics();

// Hash routing keeps deep links working on any static host (no rewrite rules).
const Router = staticDemoMode ? HashRouter : BrowserRouter;

createRoot(container).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>,
);
