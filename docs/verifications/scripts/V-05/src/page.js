// V-05 test page. Driven by Playwright through window.__v05.
// The app writes its own (fake) cookie and localStorage entry first, so the inspection can
// tell them apart from anything Sentry would add.
import { initSentry } from './sentry-config.js';

const FAKE_USER_ID = '3f6c2a9e-8d1b-4c6f-9a2e-7b5d4c3a2f10';
const FAKE_EMAIL = 'fake.user@example.test';

function appOwnStorage() {
  document.cookie = 'theme=dark; path=/; SameSite=Lax';
  localStorage.setItem('torii-guest-list', JSON.stringify([{ work: 'Frieren', status: 'watching' }]));
}

async function scenario() {
  // Console output that a careless app could produce.
  console.log(`guest list loaded for ${FAKE_EMAIL}: Frieren (watching)`);
  // Fetches to URLs with an id and query parameters, one with a body.
  await fetch(`/api/users/${FAKE_USER_ID}/lists?token=fake-secret-token&email=${encodeURIComponent(FAKE_EMAIL)}`);
  await fetch(`/api/users/${FAKE_USER_ID}/lists?token=fake-secret-token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer fake-bearer-token' },
    body: JSON.stringify({ entries: [{ work: 'Frieren', score: 9 }] }),
  });
  // A click on a button and typing in an input (dom breadcrumbs).
  document.querySelector('#search').value = 'my private search';
  document.querySelector('#save').click();
  // Client-side navigation to a URL with an id and a query parameter.
  history.pushState({}, '', '/works/12345?q=private-search&token=nav-secret');
  // 1. Uncaught exception whose message embeds a URL with the id and a parameter.
  setTimeout(() => {
    throw new Error(`Load failed for /api/users/${FAKE_USER_ID}/lists?token=fake-secret-token`);
  }, 0);
  // 2. Unhandled rejection whose message embeds an e-mail address.
  setTimeout(() => {
    Promise.reject(new Error(`Sync failed for ${FAKE_EMAIL}`));
  }, 50);
}

window.__v05 = {
  appOwnStorage,
  start(variant) {
    const { dsn, release } = window.__V05_CONFIG;
    window.__sentry = initSentry(variant, dsn, release);
    return true;
  },
  scenario,
  flush: () => window.__sentry.flush(5000),
};
