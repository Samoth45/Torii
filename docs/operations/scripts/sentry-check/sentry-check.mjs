// T-110 acceptance check (specs 8.5, D-43, D-48): reads back, through the Sentry API (EU region),
// the organization settings and the latest event whose message contains the marker, and fails if
// Sentry stored an IP, a location, a cookie, a body, a real URL or a user agent.
// Usage (token with org:read and event:read, never committed):
//   SENTRY_CHECK_TOKEN=… node sentry-check.mjs <org-slug> <project-slug> [marker]
const [org, project, marker = 'T-110-check'] = process.argv.slice(2);
const token = process.env.SENTRY_CHECK_TOKEN;
if (!org || !project || !token) {
  console.error('Usage: SENTRY_CHECK_TOKEN=… node sentry-check.mjs <org> <project> [marker]');
  process.exit(2);
}
const API = 'https://de.sentry.io/api/0';
const get = async (path) => {
  const response = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`GET ${path}: HTTP ${response.status}`);
  return response.json();
};

const failures = [];
const check = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failures.push(label);
};

// 1. Organization settings (8.5).
const settings = await get(`/organizations/${org}/`);
check(settings.scrubIPAddresses === true, 'organization: IP addresses not stored');
check(settings.dataScrubber === true && settings.dataScrubberDefaults === true, 'organization: data scrubbing and default rules on');
check(/\$user\.geo\.\*\*/.test(String(settings.relayPiiConfig ?? '')), 'organization: rule [Remove] [Anything] from [$user.geo.**]');
check(settings.hideAiFeatures === true, 'organization: AI features hidden');

// 2. The latest event with the marker, as stored.
const events = await get(`/projects/${org}/${project}/events/?full=true&query=${encodeURIComponent(marker)}`);
const summary = events[0];
if (summary === undefined) {
  check(false, `event with "${marker}" found (send one first, see docs/operations/sentry.md)`);
} else {
  const event = await get(`/projects/${org}/${project}/events/${summary.eventID ?? summary.id}/`);
  const raw = JSON.stringify(event);
  const request = event.entries?.find((entry) => entry.type === 'request')?.data;
  check(event.user?.ip_address == null && !/"ip:/.test(raw), 'event: no IP');
  // The organization rule leaves an empty object (its fields are listed as removed in `_meta`).
  const geo = event.user?.geo;
  check(geo == null || Object.keys(geo).length === 0, 'event: no user.geo');
  check(request?.cookies == null || request.cookies.length === 0, 'event: no cookie');
  check(request?.data == null, 'event: no body');
  check(request?.query == null || request.query.length === 0, 'event: no query string');
  check(!/[?&][a-z_]+=/i.test(String(request?.url ?? '')), 'event: route template only');
  check(!/user[-_]agent|Mozilla\//i.test(raw), 'event: no user agent');
  check(!/\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(raw), 'event: no IPv4 anywhere');
}

process.exit(failures.length === 0 ? 0 : 1);
