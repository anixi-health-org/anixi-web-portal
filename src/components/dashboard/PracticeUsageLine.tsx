import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { djangoRequest } from '../../services/djangoApiService';

type Usage = {
  period: string;
  scribeMinutes: number;
  evidenceQuestions: number;
  whatsappSends: number;
};

/** This month's practice usage. There is no plan wall on clinic tools. */
export function PracticeUsageLine() {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const [usage, setUsage] = useState<Usage | null>(null);

  useEffect(() => {
    if (!practiceId) return;
    let cancelled = false;
    djangoRequest<{ usageThisMonth?: Usage }>(`/api/v1/subscriptions/practices/${practiceId}/commercial/`)
      .then((row) => {
        if (!cancelled) setUsage(row.usageThisMonth ?? null);
      })
      .catch(() => {
        if (!cancelled) setUsage(null);
      });
    return () => {
      cancelled = true;
    };
  }, [practiceId]);

  if (!usage) return null;
  return (
    <p className="mb-3 text-sm text-slate-600">
      This month: {usage.scribeMinutes} Scribe minutes, {usage.evidenceQuestions} Evidence questions,{' '}
      {usage.whatsappSends} WhatsApp sends.
    </p>
  );
}
