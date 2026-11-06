import React from 'react';
import {
  attentionReasonLabel,
  type PatientClinicalMetrics,
  type RosterClinicalMetrics,
} from '../../services/clinicalMetricsService';
import { portalStatGrid } from '../../lib/portalGlass';
import { ReportMetricCard } from '../reports/ReportMetricCard';
import { VitalSeverityBadge } from '../vitals/VitalSeverityBadge';

export const RosterClinicalMetricsGrid: React.FC<{
  metrics: RosterClinicalMetrics;
  variant?: 'default' | 'practice';
}> = ({ metrics, variant = 'default' }) => {
  const adherenceHint =
    metrics.patientsWithAdherenceData != null
      ? `${metrics.patientsWithAdherenceData.toLocaleString()} patients with dose logs`
      : undefined;
  const avgAdherenceValue =
    metrics.avgAdherence != null
      ? `${metrics.avgAdherence}%`
      : variant === 'practice'
        ? 'No data yet'
        : '—';

  return (
    <div className={portalStatGrid}>
      <ReportMetricCard
        label="Roster size"
        value={metrics.patientCount.toLocaleString()}
        hint="Imported clinic patients"
      />
      <ReportMetricCard
        label="Needs follow-up"
        value={metrics.needingAttention.toLocaleString()}
        hint="Low adherence in the last window"
        accent={metrics.needingAttention > 0 ? 'amber' : 'green'}
      />
      <ReportMetricCard label="Avg adherence" value={avgAdherenceValue} hint={adherenceHint} />
      {variant === 'practice' && metrics.vitalsReadings != null ? (
        <ReportMetricCard
          label="Vital sign logs"
          value={metrics.vitalsReadings.toLocaleString()}
          hint={`Last ${metrics.daysBack} days · all warriors`}
        />
      ) : (
        <ReportMetricCard
          label="Urgent vitals"
          value={metrics.vitalsUrgentPatients}
          hint={`${metrics.vitalsWarningPatients} with warnings`}
          accent={metrics.vitalsUrgentPatients > 0 ? 'amber' : 'green'}
        />
      )}
      <ReportMetricCard
        label="Visits (period)"
        value={metrics.appointments.total.toLocaleString()}
        hint={`${metrics.appointments.completionRate}% completed · ${metrics.daysBack}d`}
      />
      <ReportMetricCard
        label="Visits completed"
        value={metrics.appointments.completed.toLocaleString()}
        hint="Closed in the period"
      />
      <ReportMetricCard
        label="Visits pending"
        value={metrics.appointments.pending.toLocaleString()}
        hint="Awaiting confirmation"
      />
      <ReportMetricCard
        label="Cancelled / no-show"
        value={metrics.appointments.cancelled.toLocaleString()}
        hint="Missed or cancelled"
      />
      <ReportMetricCard
        label="Documents on file"
        value={metrics.labsDocuments.toLocaleString()}
        hint="Lab and clinical files"
      />
      <ReportMetricCard
        label="Symptom check-ins"
        value={metrics.symptomCheckIns.toLocaleString()}
        hint="Mood & symptom logs"
      />
      <ReportMetricCard
        label="Active treatments"
        value={metrics.activeTreatments.toLocaleString()}
        hint="Open treatment plans"
      />
      <ReportMetricCard
        label="Chronic care profiles"
        value={metrics.chronicPatients.toLocaleString()}
        hint="Long-term condition roster"
      />
    </div>
  );
};

export const PatientClinicalMetricsPanel: React.FC<{
  metrics: PatientClinicalMetrics;
}> = ({ metrics }) => (
  <div className="space-y-4">
    {metrics.needsAttention && (
      <div className="rounded-2xl border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-sm text-amber-900">
        <p className="font-semibold">Needs attention</p>
        <p className="mt-1 flex flex-wrap gap-2">
          {metrics.attentionReasons.map((r) => (
            <span
              key={r}
              className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-100"
            >
              {attentionReasonLabel(r)}
            </span>
          ))}
        </p>
      </div>
    )}
    <div className={portalStatGrid}>
      <ReportMetricCard
        label="Adherence"
        value={`${metrics.adherence.rate}%`}
        hint={`${metrics.adherence.band} · ${metrics.adherence.taken} taken`}
      />
      <div className="glass-stat relative rounded-2xl p-4 sm:p-5">
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] rounded-t-2xl bg-gradient-to-r from-anixi-green/55 via-anixi-green/18 to-transparent"
          aria-hidden
        />
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#65758b]">Vitals</p>
          <VitalSeverityBadge severity={metrics.vitals.worst} />
        </div>
        <p className="mt-2 font-heading text-2xl font-bold tabular-nums text-[#1a4d4d]">
          {metrics.vitals.readings}
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-[#65758b]">
          {metrics.vitals.urgent} urgent · {metrics.vitals.warning} warning
        </p>
      </div>
      <ReportMetricCard
        label="Appointments"
        value={metrics.appointments.total}
        hint={`${metrics.appointments.upcoming} upcoming · ${metrics.appointments.pending} pending`}
      />
      <ReportMetricCard label="Labs" value={metrics.labs.documentCount} hint="Lab-related files" />
      <ReportMetricCard label="Symptoms" value={metrics.symptoms.checkIns} hint="Mood / check-ins" />
      <ReportMetricCard
        label="Treatment"
        value={metrics.treatment.activeTreatments}
        hint={`${metrics.treatment.chronicConditions} conditions`}
      />
    </div>
  </div>
);
