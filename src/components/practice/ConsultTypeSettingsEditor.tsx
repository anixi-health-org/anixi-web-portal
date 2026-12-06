import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Video } from 'lucide-react';
import { useAuth } from '../../hooks/AuthContext';
import { practiceModulesPath } from '../../lib/doctorAccess';
import type { ConsultType, ConsultTypeSetting } from '../../types';
import {
  getResolvedConsultTypeSettings,
  setConsultTypeEnabled,
  upsertConsultTypeSetting,
} from '../../services/practiceSettingsService';
import {
  CLINIC_CONSULT_TYPES,
  VIDEO_CONSULT_TYPE,
  clinicTimingUpdates,
  type ClinicTimingChange,
} from '../../lib/consultTypeSettings';

const DURATIONS = [15, 20, 30, 45, 60, 90];
const BUFFERS = [0, 5, 10, 15];

type VisitMode = 'clinic' | 'video';

interface Props {
  practiceId: string;
  onChanged?: () => void;
}

function Toggle({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
        checked ? 'bg-anixi-green' : 'bg-[#cbd5e1]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export const ConsultTypeSettingsEditor: React.FC<Props> = ({
  practiceId,
  onChanged,
}) => {
  const { practiceSession } = useAuth();
  const telemedicineOn = (practiceSession?.practice?.enabledModules ?? []).includes('telehealth');
  const modulesHref = practiceModulesPath(practiceSession);
  const [settings, setSettings] = useState<ConsultTypeSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingMode, setSavingMode] = useState<VisitMode | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await getResolvedConsultTypeSettings(practiceId);
      setSettings(next);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load appointment types.',
      );
    } finally {
      setLoading(false);
    }
  }, [practiceId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const clinicSettings = useMemo(
    () => settings.filter((s) => CLINIC_CONSULT_TYPES.includes(s.type)),
    [settings],
  );
  const videoSetting = settings.find((s) => s.type === VIDEO_CONSULT_TYPE);
  const clinicEnabled = clinicSettings.some((s) => s.enabled);
  const followUpDuration =
    clinicSettings.find((s) => s.type === 'follow-up')?.durationMinutes ??
    clinicSettings.find((s) => s.enabled)?.durationMinutes ??
    30;
  const newPatientDuration =
    clinicSettings.find((s) => s.type === 'initial')?.durationMinutes ?? followUpDuration;
  const clinicBuffer =
    clinicSettings.find((s) => s.type === 'follow-up')?.bufferMinutes ??
    clinicSettings.find((s) => s.enabled)?.bufferMinutes ??
    5;

  const persistClinicTiming = async (changes: ClinicTimingChange) => {
    setSavingMode('clinic');
    setError(null);
    try {
      for (const setting of clinicTimingUpdates(clinicSettings, changes)) {
        await upsertConsultTypeSetting(practiceId, setting);
      }
      await reload();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save clinic visits.');
    } finally {
      setSavingMode(null);
    }
  };

  const persistVideoTiming = async (durationMinutes: number, bufferMinutes: number) => {
    if (!videoSetting) return;
    setSavingMode('video');
    setError(null);
    try {
      await upsertConsultTypeSetting(practiceId, {
        ...videoSetting,
        enabled: true,
        durationMinutes,
        bufferMinutes,
      });
      await reload();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save video consultation.');
    } finally {
      setSavingMode(null);
    }
  };

  const toggleMode = async (mode: VisitMode) => {
    if (mode === 'video') return;
    const turningOffClinic = mode === 'clinic' && clinicEnabled;
    if (turningOffClinic && !telemedicineOn) {
      setError('Keep clinic visits on, or turn on Telemedicine under Modules.');
      return;
    }

    setSavingMode(mode);
    setError(null);
    try {
      if (mode === 'clinic') {
        const enable = !clinicEnabled;
        const typesToTouch: ConsultType[] = enable
          ? ['initial', 'follow-up']
          : CLINIC_CONSULT_TYPES;
        for (const type of typesToTouch) {
          await setConsultTypeEnabled(practiceId, type, enable);
        }
        if (enable) {
          for (const type of CLINIC_CONSULT_TYPES.filter(
            (t) => t !== 'initial' && t !== 'follow-up',
          )) {
            await setConsultTypeEnabled(practiceId, type, false);
          }
        }
      }
      await reload();
      onChanged?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update appointment type.',
      );
    } finally {
      setSavingMode(null);
    }
  };

  if (loading) {
    return <p className="text-[13px] text-[#94a3b8]">Loading appointment types…</p>;
  }

  const chipBase =
    'rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50';
  const chipOn = 'border-anixi-green bg-anixi-green text-white';
  const chipOff = 'border-[#e1e7ef] bg-white text-[#65758b] hover:border-anixi-green/40';

  const rows: {
    mode: VisitMode;
    title: string;
    description: string;
    icon: React.ElementType;
    enabled: boolean;
    durations: { label: string; value: number; onChange: (mins: number) => void }[];
    buffer: number;
    onBuffer: (mins: number) => void;
    switchable: boolean;
  }[] = [
    {
      mode: 'clinic',
      title: 'Clinic visits',
      description: 'In-person appointments at your practice.',
      icon: Building2,
      enabled: clinicEnabled,
      durations: [
        {
          label: 'New patient length',
          value: newPatientDuration,
          onChange: (mins) => void persistClinicTiming({ type: 'initial', durationMinutes: mins }),
        },
        {
          label: 'Follow-up length',
          value: followUpDuration,
          onChange: (mins) => void persistClinicTiming({ type: 'follow-up', durationMinutes: mins }),
        },
      ],
      buffer: clinicBuffer,
      onBuffer: (mins) => void persistClinicTiming({ bufferMinutes: mins }),
      switchable: true,
    },
  ];
  if (telemedicineOn) {
    rows.push({
      mode: 'video',
      title: 'Video consultation',
      description: 'Remote video appointments with patients.',
      icon: Video,
      enabled: true,
      durations: [
        {
          label: 'Appointment length',
          value: videoSetting?.durationMinutes ?? 20,
          onChange: (mins) =>
            void persistVideoTiming(mins, videoSetting?.bufferMinutes ?? 5),
        },
      ],
      buffer: videoSetting?.bufferMinutes ?? 5,
      onBuffer: (mins) =>
        void persistVideoTiming(videoSetting?.durationMinutes ?? 20, mins),
      switchable: false,
    });
  }

  return (
    <section className="space-y-3">
      <div>
        <h4 className="text-[13px] font-semibold text-[#344256]">What patients can book</h4>
        <p className="mt-1 text-[12px] leading-relaxed text-[#65758b]">
          Choose how long each visit takes. Your weekly hours above control{' '}
          <span className="font-medium text-[#344256]">when</span> patients can book.
          Video consultations are turned on under Modules.
        </p>
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
          {error}
        </p>
      )}

      <div className="space-y-3">
        {rows.map((row) => {
          const Icon = row.icon;
          const isSaving = savingMode === row.mode;

          return (
            <div
              key={row.mode}
              className={`rounded-xl border px-4 py-4 ${
                row.enabled ? 'border-[#e1e7ef] bg-white' : 'border-[#eef2f6] bg-[#f8fafc]'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={`mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-lg ${
                      row.enabled ? 'bg-[#eef4f1] text-anixi-green' : 'bg-white text-[#94a3b8]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#0E2340]">{row.title}</p>
                    <p className="mt-0.5 text-[12px] text-[#65758b]">{row.description}</p>
                  </div>
                </div>
                {row.switchable ? (
                  <Toggle
                    checked={row.enabled}
                    disabled={isSaving}
                    label={`${row.enabled ? 'Disable' : 'Enable'} ${row.title}`}
                    onChange={() => void toggleMode(row.mode)}
                  />
                ) : (
                  <Link
                    to={modulesHref}
                    className="shrink-0 text-[12px] font-semibold text-anixi-green hover:underline"
                  >
                    On in Modules
                  </Link>
                )}
              </div>

              {row.enabled ? (
                <div className="mt-4 space-y-3 border-t border-[#eef2f6] pt-4">
                  {row.durations.map((duration) => (
                    <div key={duration.label}>
                      <p className="mb-2 text-[12px] font-semibold text-[#344256]">
                        {duration.label}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {DURATIONS.map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            disabled={isSaving}
                            onClick={() => duration.onChange(mins)}
                            className={`${chipBase} ${
                              duration.value === mins ? chipOn : chipOff
                            }`}
                          >
                            {mins} min
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div>
                    <p className="mb-2 text-[12px] font-semibold text-[#344256]">
                      Break between patients
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {BUFFERS.map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          disabled={isSaving}
                          onClick={() => row.onBuffer(mins)}
                          className={`${chipBase} ${
                            row.buffer === mins ? chipOn : chipOff
                          }`}
                        >
                          {mins === 0 ? 'None' : `${mins} min`}
                        </button>
                      ))}
                    </div>
                  </div>
                  {isSaving && (
                    <p className="text-[11px] font-medium text-[#8FA0B6]">Saving…</p>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-[12px] text-[#94a3b8]">
                  Turn this on to let patients book {row.title.toLowerCase()}.
                </p>
              )}
            </div>
          );
        })}
        {!telemedicineOn ? (
          <p className="rounded-xl border border-[#eef2f6] bg-[#f8fafc] px-4 py-3 text-[12px] text-[#65758b]">
            Video consultations are off.{' '}
            <Link to={modulesHref} className="font-semibold text-anixi-green hover:underline">
              Turn on Telemedicine in Modules
            </Link>{' '}
            to let patients book them. Appointment length is set here after that.
          </p>
        ) : null}
      </div>
    </section>
  );
};
