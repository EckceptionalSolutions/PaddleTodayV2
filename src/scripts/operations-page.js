import { createTaskBoard } from './operations-task-board.js';
import { createDashboard } from './route-dashboard.ts';

const root = document.querySelector('[data-operations-root]');
if (!(root instanceof HTMLElement)) throw new Error('Missing operations root.');

const taskBoard = createTaskBoard(root);
let snapshotRequest;

const privatePanel = root.querySelector('[data-operations-private]');
const loginPanel = root.querySelector('[data-operations-login]');
const sessionPanel = root.querySelector('[data-operations-session]');
const loginForm = root.querySelector('[data-operations-login-form]');
const password = root.querySelector('[data-operations-password]');
const status = root.querySelector('[data-operations-login-status]');
const logout = root.querySelector('[data-operations-logout]');
const freshness = root.querySelector('[data-operations-freshness]');
const routeRequests = root.querySelector('[data-operations-route-requests]');
const unreplied = root.querySelector('[data-operations-unreplied]');
const contributions = root.querySelector('[data-operations-contributions]');
const githubStatus = root.querySelector('[data-operations-github-status]');
const openPrs = root.querySelector('[data-operations-open-prs]');
const githubFailures = root.querySelector('[data-operations-github-failures]');
const tabButtons = [...root.querySelectorAll('[data-operations-tab]')];
const tabPanels = [...root.querySelectorAll('[data-operations-panel]')];
const dashboard = createDashboard(root.querySelector('[data-operations-panel="routes"]'), () => showAuthenticated(false));

function selectOperationsTab(tabName) {
  const selected = tabName || 'overview';
  root.querySelector('[data-operations-totals]').hidden = selected === 'routes';
  tabButtons.forEach((button) => {
    const active = button.dataset.operationsTab === selected;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  });
  tabPanels.forEach((panel) => {
    panel.hidden = panel.dataset.operationsPanel !== selected;
  });
  if (!privatePanel.hidden && selected === 'routes') dashboard.load();
  try { sessionStorage.setItem('paddletoday-operations-tab', selected); } catch {}
}

function showAuthenticated(authenticated) {
  if (!authenticated) {
    snapshotRequest?.abort();
    taskBoard.clear();
    dashboard.clear();
  }
  if (privatePanel instanceof HTMLElement) privatePanel.hidden = !authenticated;
  if (loginPanel instanceof HTMLElement) loginPanel.hidden = authenticated;
  if (sessionPanel instanceof HTMLElement) sessionPanel.hidden = !authenticated;
  if (authenticated) dashboard.load();
}

async function checkSession() {
  const response = await fetch('/api/admin/session', { headers: { accept: 'application/json' } });
  const payload = await response.json().catch(() => ({}));
  if (response.ok && payload.authenticated === true) {
    showAuthenticated(true);
    await loadOperations();
  } else showAuthenticated(false);
}

async function loadOperations() {
  snapshotRequest?.abort();
  snapshotRequest = new AbortController();
  const { signal } = snapshotRequest;
  let payload;
  try {
    const response = await fetch('/api/admin/operations', { signal, headers: { accept: 'application/json' } });
    if (!signal.aborted && response.status === 401) return showAuthenticated(false);
    if (!response.ok) throw new Error('Operations snapshot unavailable.');
    payload = await response.json();
  } catch {
    if (signal.aborted) return;
    taskBoard.clear('Work queue unavailable. Refresh to retry.');
    if (freshness instanceof HTMLElement) freshness.textContent = 'Runtime demand unavailable';
    return;
  }
  if (signal.aborted) return;
  taskBoard.load(payload.snapshot?.tasks);
  const demand = payload.demand || {};
  const github = payload.github || {};
  if (routeRequests instanceof HTMLElement) routeRequests.textContent = String(demand.routeRequests ?? 0);
  if (unreplied instanceof HTMLElement) unreplied.textContent = String(demand.unrepliedRouteRequests ?? 0);
  if (contributions instanceof HTMLElement) contributions.textContent = String(demand.pendingContributions ?? 0);
  if (openPrs instanceof HTMLElement) openPrs.textContent = String(github.pullRequests?.length ?? 0);
  if (githubFailures instanceof HTMLElement) githubFailures.textContent = String(github.failureCount ?? 0);
  if (githubStatus instanceof HTMLElement) githubStatus.textContent = github.available === false ? 'GitHub telemetry unavailable' : `Updated ${new Date(github.fetchedAt || Date.now()).toLocaleTimeString()}`;
  if (freshness instanceof HTMLElement) freshness.textContent = `Updated ${new Date().toLocaleTimeString()}`;
}

loginForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!(password instanceof HTMLInputElement)) return;
  if (status instanceof HTMLElement) status.textContent = 'Signing in...';
  const response = await fetch('/api/admin/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ password: password.value }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.authenticated !== true) {
    if (status instanceof HTMLElement) status.textContent = payload.message || 'Could not sign in.';
    showAuthenticated(false);
    return;
  }
  password.value = '';
  if (status instanceof HTMLElement) status.textContent = '';
  showAuthenticated(true);
  await loadOperations();
});

logout?.addEventListener('click', async () => {
  showAuthenticated(false);
  try {
    const response = await fetch('/api/admin/logout', { method: 'POST', headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error();
  } catch {
    status.textContent = 'Sign out could not be confirmed. Close this browser session.';
  }
});

window.addEventListener('pagehide', () => showAuthenticated(false));
window.addEventListener('pageshow', event => {
  if (event.persisted) checkSession().catch(() => showAuthenticated(false));
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !privatePanel.hidden) checkSession().catch(() => showAuthenticated(false));
});

tabButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const tab = button.dataset.operationsTab;
    if (tab === 'routes' || location.hash === '#routes') {
      history.replaceState(null, '', location.pathname + location.search + (tab === 'routes' ? '#routes' : ''));
    }
    selectOperationsTab(tab);
  });
});

let savedTab = 'overview';
try { savedTab = sessionStorage.getItem('paddletoday-operations-tab') || 'overview'; } catch {}
selectOperationsTab(location.hash === '#routes' ? 'routes' : savedTab);

checkSession().catch(() => showAuthenticated(false));
