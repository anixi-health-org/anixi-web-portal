import type { ErrorEvent } from '@sentry/react';
import { initSentry, scrubBreadcrumb, scrubEvent, stripUrlQuery } from './sentry';

describe('sentry scrubbing', () => {
  it('strips request body, cookies, headers, query and user from events', () => {
    const event = {
      type: undefined,
      user: { id: '1', email: 'a@b.c' },
      request: {
        url: 'https://portal.example.com/patients/12?name=Jane#top',
        data: { diagnosis: 'x' },
        cookies: { s: '1' },
        headers: { Authorization: 'Bearer t' },
        query_string: 'name=Jane',
      },
    } as unknown as ErrorEvent;
    const out = scrubEvent(event);
    expect(out.user).toBeUndefined();
    expect(out.request?.data).toBeUndefined();
    expect(out.request?.cookies).toBeUndefined();
    expect(out.request?.headers).toBeUndefined();
    expect(out.request?.query_string).toBeUndefined();
    expect(out.request?.url).toBe('https://portal.example.com/patients/12');
  });

  it('handles events without a request', () => {
    const event = { type: undefined } as unknown as ErrorEvent;
    expect(scrubEvent(event)).toBe(event);
  });

  it('drops console breadcrumbs', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'secret' })).toBeNull();
  });

  it('keeps only method, status and query-free url for fetch', () => {
    const out = scrubBreadcrumb({
      category: 'fetch',
      data: { method: 'GET', status_code: 200, url: '/api/x?patient=5#f', body: 'secret', request_body_size: 3 },
    });
    expect(out?.data).toEqual({ method: 'GET', status_code: 200, url: '/api/x' });
  });

  it('strips query from xhr and navigation breadcrumbs', () => {
    expect(scrubBreadcrumb({ category: 'xhr', data: { url: '/a?b=1', method: 'POST', status_code: 500 } })?.data).toEqual({
      url: '/a',
      method: 'POST',
      status_code: 500,
    });
    expect(scrubBreadcrumb({ category: 'navigation', data: { from: '/a?x=1', to: '/b?y=2#z' } })?.data).toEqual({
      from: '/a',
      to: '/b',
    });
  });

  it('stripUrlQuery removes query and fragment', () => {
    expect(stripUrlQuery('https://h/p?q=1#f')).toBe('https://h/p');
  });

  it('initSentry does nothing without a DSN', () => {
    delete process.env.REACT_APP_SENTRY_DSN;
    expect(() => initSentry()).not.toThrow();
  });
});
