// Scrubbing of the browser and server error reports of the front (specs 7.6, D-43, V-05 § 3).
// Keeps route templates only: no query, no fragment, no identifier, no e-mail, no IP.
import type { Breadcrumb, ErrorEvent } from '@sentry/nextjs';
import { redactIdSegments, scrubText } from '@torii/shared';

/** Path of a URL with identifiers replaced by `[id]`: no origin, query or fragment. */
export const toRouteTemplate = (raw: string): string => {
  const withoutOrigin = raw.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, '');
  const path = withoutOrigin.replace(/[?#].*$/s, '');
  return redactIdSegments(path === '' ? '/' : path);
};

/** Route template of a string field of a breadcrumb, undefined otherwise. */
const templateOf = (data: Readonly<Record<string, unknown>>, key: string): string | undefined => {
  const value = data[key];
  return typeof value === 'string' ? toRouteTemplate(value) : undefined;
};

export const scrubBreadcrumb = (crumb: Breadcrumb): Breadcrumb | null => {
  // Console messages can hold anything, DOM breadcrumbs carry selectors and typed text.
  if (crumb.category === 'console' || crumb.category?.startsWith('ui.') === true) return null;
  const data: Readonly<Record<string, unknown>> = crumb.data ?? {};
  if (crumb.category === 'fetch' || crumb.category === 'xhr') {
    return {
      ...crumb,
      data: {
        method: data['method'],
        status_code: data['status_code'],
        url: templateOf(data, 'url'),
      },
    };
  }
  if (crumb.category === 'navigation') {
    return {
      ...crumb,
      data: { from: templateOf(data, 'from'), to: templateOf(data, 'to') },
    };
  }
  return crumb.message === undefined ? crumb : { ...crumb, message: scrubText(crumb.message) };
};

const withoutQuery = (path: string): string => path.replace(/[?#].*$/s, '');

export const scrubEvent = (event: ErrorEvent): ErrorEvent => {
  const scrubbed: ErrorEvent = { ...event };
  // The page: its route template only (no header, cookie, query or body).
  scrubbed.request =
    event.request?.url === undefined ? {} : { url: toRouteTemplate(event.request.url) };
  delete scrubbed.user;
  delete scrubbed.extra;
  if (scrubbed.transaction !== undefined) {
    scrubbed.transaction = toRouteTemplate(scrubbed.transaction);
  }
  if (scrubbed.message !== undefined) scrubbed.message = scrubText(scrubbed.message);
  if (event.exception?.values !== undefined) {
    scrubbed.exception = {
      values: event.exception.values.map((value) => ({
        ...value,
        ...(value.value === undefined ? {} : { value: scrubText(value.value) }),
        ...(value.stacktrace?.frames === undefined
          ? {}
          : {
              stacktrace: {
                ...value.stacktrace,
                // Frames point to our bundles: keep the file, drop any query string.
                frames: value.stacktrace.frames.map((frame) => ({
                  ...frame,
                  ...(frame.filename === undefined
                    ? {}
                    : { filename: withoutQuery(frame.filename) }),
                  ...(frame.abs_path === undefined
                    ? {}
                    : { abs_path: withoutQuery(frame.abs_path) }),
                })),
              },
            }),
      })),
    };
  }
  if (event.breadcrumbs !== undefined) {
    scrubbed.breadcrumbs = event.breadcrumbs
      .map(scrubBreadcrumb)
      .filter((crumb): crumb is Breadcrumb => crumb !== null);
  }
  return scrubbed;
};
