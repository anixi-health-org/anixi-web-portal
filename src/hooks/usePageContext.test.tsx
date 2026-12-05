import { derivePageContext, describePageContext } from '../lib/pageContext';

// babel-jest hoists jest.mock above the import.
// Jest 27 cannot read react-router-dom's package exports; matchPath is the same function in react-router,
// which needs TextEncoder on the global that jsdom leaves out.
jest.mock('react-router-dom', () => {
  const { TextDecoder, TextEncoder } = jest.requireActual('util');
  Object.assign(globalThis, { TextDecoder, TextEncoder });
  return { matchPath: jest.requireActual('react-router').matchPath };
});

describe('derivePageContext', () => {
  it('maps a patient profile sub-page to the patient id', () => {
    expect(derivePageContext('/patient-profile/p-123/vitals-history')).toEqual({
      route: '/patient-profile/p-123/vitals-history',
      screen: 'Vitals history',
      ids: { patientId: 'p-123' },
    });
    expect(derivePageContext('/patient-profile/p-123').screen).toBe('Patient profile');
  });

  it('maps appointments, invoices and scribe sessions', () => {
    expect(derivePageContext('/appointments/a-1')).toMatchObject({
      screen: 'Appointment',
      ids: { appointmentId: 'a-1' },
    });
    expect(derivePageContext('/appointments/a-1/post-consult').screen).toBe('Post-consult');
    expect(derivePageContext('/invoices/inv-9')).toMatchObject({
      screen: 'Invoice',
      ids: { invoiceId: 'inv-9' },
    });
    expect(derivePageContext('/invoices/new/a-2')).toMatchObject({
      screen: 'New invoice',
      ids: { appointmentId: 'a-2' },
    });
    expect(derivePageContext('/scribe/templates')).toMatchObject({ screen: 'Scribe templates', ids: {} });
    expect(derivePageContext('/scribe/s-5')).toMatchObject({
      screen: 'Scribe session',
      ids: { sessionId: 's-5' },
    });
  });

  it('maps clinic portal records to their id keys', () => {
    expect(derivePageContext('/clinic/patients/p-7').ids).toEqual({ patientId: 'p-7' });
    expect(derivePageContext('/clinic/invoices/i-7').ids).toEqual({ invoiceId: 'i-7' });
    expect(derivePageContext('/clinic/team/m-7')).toMatchObject({ screen: 'Team member', ids: { memberId: 'm-7' } });
    expect(derivePageContext('/clinic/rooms/r-7').ids).toEqual({ roomId: 'r-7' });
    expect(derivePageContext('/clinic/screenings/e-7')).toMatchObject({
      screen: 'Screening day',
      ids: { screeningDayId: 'e-7' },
    });
    expect(derivePageContext('/clinic/').screen).toBe('Clinic dashboard');
  });

  it('title-cases unknown routes and reads known ids from the query string', () => {
    expect(derivePageContext('/share-anixi')).toEqual({ route: '/share-anixi', screen: 'Share Anixi', ids: {} });
    expect(derivePageContext('/messages', '?conversationId=c-1&other=x').ids).toEqual({ conversationId: 'c-1' });
    expect(derivePageContext('/').screen).toBe('Home');
  });

  it('drops ids the server would reject', () => {
    expect(derivePageContext(`/invoices/${'x'.repeat(65)}`).ids).toEqual({});
  });

  it('describes the page for the context chip', () => {
    expect(describePageContext(derivePageContext('/invoices/3f9a12c0-aaaa-bbbb'))).toBe('Invoice 3f9a12c0');
    expect(describePageContext(derivePageContext('/dashboard'))).toBe('Dashboard');
  });
});

describe('withPageIds', () => {
  const { withPageIds } = jest.requireActual('../lib/pageContext') as typeof import('../lib/pageContext');

  it('adds the selected record to the screen ids without changing the original', () => {
    const page = derivePageContext('/clinic/billing');
    const next = withPageIds(page, { invoiceId: 'inv-1', claimId: 'c-2' });
    expect(next).toEqual({ route: '/clinic/billing', screen: 'Billing', ids: { invoiceId: 'inv-1', claimId: 'c-2' } });
    expect(page.ids).toEqual({});
  });

  it('keeps only accepted, usable ids', () => {
    const page = derivePageContext('/clinic/nursing');
    const next = withPageIds(page, {
      shiftId: ' s-1 ',
      patientId: '',
      documentId: 'x'.repeat(65),
      labReportId: 'r1',
    } as never);
    expect(next.ids).toEqual({ shiftId: 's-1' });
  });

  it('returns the page unchanged when nothing is selected', () => {
    const page = derivePageContext('/labs');
    expect(withPageIds(page, undefined)).toBe(page);
  });
});
