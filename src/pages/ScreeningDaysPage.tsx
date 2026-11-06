import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDaysIcon, MapPinIcon } from '@heroicons/react/24/outline';
import { useAuth } from '../hooks/useAuth';
import { PageHeader, PageShell } from '../components/page-layout';
import { ListRowsSkeleton } from '../components/ui';
import { formatDateTime } from '../lib/prevention';
import { listPracticeScreenings, type ScreeningEvent } from '../services/preventionService';

type Props = { embedded?: boolean };

/** Screening days a corporate partner booked with this clinic. Open one to record results. */
const ScreeningDaysPage: React.FC<Props> = ({ embedded = false }) => {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const [events, setEvents] = useState<ScreeningEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!practiceId) return;
    setLoading(true);
    setLoadError(null);
    try {
      setEvents(await listPracticeScreenings(practiceId));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Screening days did not load.');
    } finally {
      setLoading(false);
    }
  }, [practiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const { upcoming, past } = useMemo(() => {
    const now = Date.now();
    const sorted = [...events].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    const isPast = (event: ScreeningEvent) => Date.parse(event.endsAt || event.startsAt) < now - 12 * 3600 * 1000;
    return {
      upcoming: sorted.filter((event) => !isPast(event)),
      past: sorted.filter(isPast).reverse(),
    };
  }, [events]);

  const missingPractice = (
    <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      Your practice did not load. Refresh the page or ask your clinic admin to check your membership.
    </p>
  );

  if (!practiceId) {
    if (embedded) return missingPractice;
    return (
      <PageShell>
        <PageHeader title="Screening days" />
        {missingPractice}
      </PageShell>
    );
  }

  const body = (
    <>
      {!embedded ? (
        <PageHeader
          title="Screening days"
          description="Corporate screening days booked with your clinic. Manage rosters and record results for Warriors who accepted their invitation."
        />
      ) : null}

      {loadError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Try again
          </button>
        </div>
      ) : loading ? (
        <ListRowsSkeleton rows={3} />
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#c5ced9] bg-white px-6 py-10 text-center text-sm text-[#65758b]">
          No screening days yet. When a corporate partner books a screening day with your clinic and sends the
          invitations, it appears here.
        </div>
      ) : (
        <div className="space-y-8">
          <EventSection title="Upcoming and today" events={upcoming} empty="No upcoming screening days." />
          {past.length > 0 ? <EventSection title="Past" events={past} /> : null}
        </div>
      )}
    </>
  );

  if (embedded) return body;
  return <PageShell>{body}</PageShell>;
};

const EventSection: React.FC<{ title: string; events: ScreeningEvent[]; empty?: string }> = ({
  title,
  events,
  empty,
}) => (
  <section aria-label={title}>
    <h3 className="mb-3 text-sm font-semibold text-[#344256]">{title}</h3>
    {events.length === 0 ? (
      <p className="text-sm text-[#65758b]">{empty}</p>
    ) : (
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {events.map((event) => (
          <li key={event.id}>
            <Link
              to={`/clinic/screenings/${event.id}`}
              className="block h-full rounded-xl border border-[#e1e7ef] bg-white px-4 py-4 shadow-sm transition hover:border-anixi-green hover:shadow-md sm:px-5"
            >
              <p className="text-[15px] font-semibold text-[#0E2340]">{event.name}</p>
              <p className="mt-0.5 text-sm text-[#65758b]">For {event.organizationName}</p>
              <p className="mt-3 flex items-center gap-2 text-sm text-[#344256]">
                <CalendarDaysIcon className="h-4 w-4 shrink-0 text-anixi-green" aria-hidden="true" />
                {formatDateTime(event.startsAt)}
              </p>
              <p className="mt-1 flex items-center gap-2 text-sm text-[#344256]">
                <MapPinIcon className="h-4 w-4 shrink-0 text-anixi-green" aria-hidden="true" />
                {event.location}
              </p>
              <p className="mt-3 text-xs text-[#65758b]">
                Tests: {event.testLabels.join(', ')}
                {event.capacity ? ` · Up to ${event.capacity} people` : ''}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    )}
  </section>
);

export default ScreeningDaysPage;
