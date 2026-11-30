import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
  FaceSmileIcon,
  FolderOpenIcon,
  HeartIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import clsx from 'clsx';

interface QuickLink {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  onClick: () => void;
  accent: string;
  iconBg: string;
}

interface PatientCareQuickLinksProps {
  onMoodChecker: () => void;
  onAdherenceCalendar: () => void;
  onAdherenceLogs: () => void;
  onVitalsHistory: () => void;
  onMedicalVault?: () => void;
  onWearableData: () => void;
  /** Defaults to the standalone prescriptions page for the patient in the route. */
  onPrescriptions?: () => void;
  /** Defaults to the clinical forms page for the patient in the route. */
  onForms?: () => void;
  onScheduleFollowUp: () => void;
}

export const PatientCareQuickLinks: React.FC<PatientCareQuickLinksProps> = ({
  onMoodChecker,
  onAdherenceCalendar,
  onAdherenceLogs,
  onVitalsHistory,
  onMedicalVault,
  onWearableData,
  onPrescriptions,
  onForms,
  onScheduleFollowUp,
}) => {
  const navigate = useNavigate();
  const { patientId } = useParams<{ patientId: string }>();
  const openPrescriptions =
    onPrescriptions ?? (patientId ? () => navigate(`/patient-profile/${patientId}/prescriptions`) : undefined);
  const openForms =
    onForms ?? (patientId ? () => navigate(`/patient-profile/${patientId}/forms`) : undefined);
  const monitoringLinks: QuickLink[] = [
    {
      id: 'mood',
      title: 'Mood checker',
      description: 'Emotional well-being trends',
      icon: FaceSmileIcon,
      onClick: onMoodChecker,
      accent: 'hover:border-violet-200 hover:bg-violet-50/50',
      iconBg: 'bg-violet-50 text-violet-700',
    },
    {
      id: 'calendar',
      title: 'Adherence calendar',
      description: 'Medication by date',
      icon: CalendarDaysIcon,
      onClick: onAdherenceCalendar,
      accent: 'hover:border-sky-200 hover:bg-sky-50/50',
      iconBg: 'bg-sky-50 text-sky-700',
    },
    {
      id: 'logs',
      title: 'Adherence logs',
      description: 'Full medication history',
      icon: ClipboardDocumentListIcon,
      onClick: onAdherenceLogs,
      accent: 'hover:border-emerald-200 hover:bg-emerald-50/50',
      iconBg: 'bg-emerald-50 text-emerald-700',
    },
    {
      id: 'vitals',
      title: 'Vitals history',
      description: 'Heart rate, BP & more',
      icon: HeartIcon,
      onClick: onVitalsHistory,
      accent: 'hover:border-rose-200 hover:bg-rose-50/50',
      iconBg: 'bg-rose-50 text-rose-700',
    },
    {
      id: 'wearable',
      title: 'Wearable data',
      description: 'Steps, heart rate & device sync',
      icon: ChartBarIcon,
      onClick: onWearableData,
      accent: 'hover:border-teal-200 hover:bg-teal-50/50',
      iconBg: 'bg-teal-50 text-teal-700',
    },
    ...(onMedicalVault
      ? [
          {
            id: 'vault',
            title: 'Medical record vault',
            description: 'Documents uploaded by the patient',
            icon: FolderOpenIcon,
            onClick: onMedicalVault,
            accent: 'hover:border-amber-200 hover:bg-amber-50/50',
            iconBg: 'bg-amber-50 text-amber-800',
          } satisfies QuickLink,
        ]
      : []),
    ...(openPrescriptions
      ? [
          {
            id: 'prescriptions',
            title: 'Prescriptions',
            description: 'Write, issue and print scripts',
            icon: DocumentTextIcon,
            onClick: openPrescriptions,
            accent: 'hover:border-indigo-200 hover:bg-indigo-50/50',
            iconBg: 'bg-indigo-50 text-indigo-700',
          } satisfies QuickLink,
        ]
      : []),
    ...(patientId
      ? [
          {
            id: 'record',
            title: 'Sourced record',
            description: 'Conditions, allergies, labs and gaps, with sources',
            icon: ShieldCheckIcon,
            onClick: () => navigate(`/patient-profile/${patientId}/record`),
            accent: 'hover:border-teal-200 hover:bg-teal-50/50',
            iconBg: 'bg-teal-50 text-teal-700',
          } satisfies QuickLink,
        ]
      : []),
    ...(openForms
      ? [
          {
            id: 'forms',
            title: 'Forms',
            description: 'Fill in and print practice forms',
            icon: ClipboardDocumentCheckIcon,
            onClick: openForms,
            accent: 'hover:border-cyan-200 hover:bg-cyan-50/50',
            iconBg: 'bg-cyan-50 text-cyan-700',
          } satisfies QuickLink,
        ]
      : []),
  ];

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <ChartBarIcon className="h-5 w-5 text-anixi-green" />
        <h3 className="font-heading text-lg font-semibold text-gray-900">Care & monitoring</h3>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {monitoringLinks.map((link) => {
          const Icon = link.icon;
          return (
            <button
              key={link.id}
              type="button"
              onClick={link.onClick}
              className={clsx(
                'group flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 text-left shadow-sm transition-all hover:shadow-md',
                link.accent
              )}
            >
              <span
                className={clsx(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors group-hover:scale-105',
                  link.iconBg
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-gray-900">{link.title}</span>
                <span className="mt-0.5 block text-xs text-gray-500">{link.description}</span>
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onScheduleFollowUp}
        className="group mt-4 flex w-full items-center justify-between gap-4 rounded-xl border border-anixi-green/30 bg-gradient-to-r from-anixi-green to-anixi-green/90 p-4 text-left text-white shadow-md transition-all hover:shadow-lg hover:brightness-105"
      >
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <CalendarDaysIcon className="h-6 w-6 text-white" />
          </span>
          <span>
            <span className="block font-heading text-base font-semibold">Schedule follow-up</span>
            <span className="mt-0.5 block text-sm text-white/85">
              Book the patient&apos;s next visit in one step
            </span>
          </span>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 transition-transform group-hover:translate-x-0.5">
          <ArrowRightIcon className="h-5 w-5 text-white" />
        </span>
      </button>
    </div>
  );
};
