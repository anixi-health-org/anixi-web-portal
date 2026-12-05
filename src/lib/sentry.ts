import * as Sentry from '@sentry/react';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';

/**
 * Error tracking. Off unless REACT_APP_SENTRY_DSN is set.
 * This app handles patient health data (POPIA): nothing identifying may leave
 * the browser. No setUser, no replay, no feedback widget, no profiling, no tracing.
 */

const EXTENSION_URLS: Array<string | RegExp> = [
  /^chrome-extension:\/\//i,
  /^moz-extension:\/\//i,
  /^safari-(web-)?extension:\/\//i,
  /extensions\//i,
];

const IGNORED_ERRORS: Array<string | RegExp> = [
  'ResizeObserver loop limit exceeded',
  'ResizeObserver loop completed with undelivered notifications.',
  /^Non-Error promise rejection captured/i,
];

/** Remove the query string and fragment from a URL, relative or absolute. */
export function stripUrlQuery(url: string): string {
  return url.split('#')[0].split('?')[0];
}

/** Pure scrubber for outgoing events. Never keeps bodies, cookies, headers, query strings or user data. */
export function scrubEvent<T extends ErrorEvent>(event: T): T {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.query_string;
    if (typeof event.request.url === 'string') {
      event.request.url = stripUrlQuery(event.request.url);
    }
  }
  delete event.user;
  return event;
}

/** Pure breadcrumb filter. Drops console; keeps only method, status and a query-free URL for network and navigation. */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  const category = breadcrumb.category;
  if (category === 'console') return null;

  if (category === 'fetch' || category === 'xhr') {
    const data = (breadcrumb.data ?? {}) as Record<string, unknown>;
    const next: Record<string, unknown> = {};
    if (data.method !== undefined) next.method = data.method;
    if (data.status_code !== undefined) next.status_code = data.status_code;
    if (typeof data.url === 'string') next.url = stripUrlQuery(data.url);
    return { ...breadcrumb, data: next };
  }

  if (category === 'navigation') {
    const data = (breadcrumb.data ?? {}) as Record<string, unknown>;
    const next: Record<string, unknown> = {};
    if (typeof data.from === 'string') next.from = stripUrlQuery(data.from);
    if (typeof data.to === 'string') next.to = stripUrlQuery(data.to);
    return { ...breadcrumb, data: next };
  }

  return breadcrumb;
}

export function initSentry(): void {
  const dsn = process.env.REACT_APP_SENTRY_DSN;
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment: process.env.REACT_APP_SENTRY_ENVIRONMENT || 'production',
    release:
      process.env.REACT_APP_SENTRY_RELEASE ||
      process.env.REACT_APP_VERCEL_GIT_COMMIT_SHA ||
      undefined,
    // @sentry/react v11 replaced `sendDefaultPii` with `dataCollection`. Everything off:
    // equivalent to sendDefaultPii: false, and stricter (no headers, bodies, cookies or query params).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
    denyUrls: EXTENSION_URLS,
    ignoreErrors: IGNORED_ERRORS,
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  });
}
