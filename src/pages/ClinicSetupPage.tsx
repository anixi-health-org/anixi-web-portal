import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { DoctorAgentDraft } from '../services/askAnixiService';
import { useNavigate, Link } from 'react-router-dom';
import {
  Building2,
  Check,
  CheckCircle2,
  Hospital,
  Loader2,
  MapPin,
  Rocket,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { PracticeMedicalAidOnboardingStep } from '../components/practice/PracticeMedicalAidOnboardingStep';
import { BulkDoctorInvitePanel } from '../components/onboarding/BulkDoctorInvitePanel';
import type { BulkDoctorRow } from '../services/bulkInviteService';
import { BulkPatientImportPanel } from '../components/onboarding/BulkPatientImportPanel';
import { clinicDetailsFromDraft } from '../components/onboarding/clinicOnboardingDraftPreview';
import {
  OnboardingShell,
  OnboardingStepActions,
} from '../components/onboarding/OnboardingShell';
import { getOnboardingStepMeta } from '../components/onboarding/OnboardingProgress';
import { useAyahPracticeDrafts } from '../hooks/useAyahPracticeDrafts';
import { AppShellSkeleton } from '../components/ui/Skeleton';
import { useAuth } from '../hooks/AuthContext';
import { defaultPracticeTimezone, PRACTICE_TIMEZONES } from '../lib/timezones';
import { suggestedModules, type ExplorerModule, type PracticeType } from '../lib/moduleExplorer';
import { notifyPendingInvitesClinicLive } from '../services/practiceInviteService';
import {
  djangoAccessToken,
  djangoPatchDoctorProfile,
  markClinicOnboardingComplete,
} from '../services/djangoApiService';
import {
  createPractice,
  ensureBookingPolicy,
  ensureOwnerMembership,
  updatePractice,
} from '../services/practiceSettingsService';
import type { Doctor, PracticeLocation } from '../types';

const fieldClass =
  'w-full rounded-xl border border-[#e1e7ef] bg-white px-3.5 py-2.5 text-sm text-[#344256] placeholder:text-[#94a3b8] transition focus:border-anixi-green focus:outline-none focus:ring-2 focus:ring-anixi-green/15';
const labelClass = 'mb-1.5 block text-sm font-medium text-[#344256]';

type ClinicStep = 1 | 2 | 3 | 4 | 5;
type OrgKind = PracticeType;

const ORG_OPTIONS: Record<
  OrgKind,
  { title: string; description: string; icon: LucideIcon }
> = {
  solo: {
    title: 'Solo practice',
    description: 'Front desk, labs, reports, e-prescribing, and video.',
    icon: UserRound,
  },
  clinic: {
    title: 'Clinic',
    description: 'The solo set, plus claims, chronic care, and Ayah for clinicians.',
    icon: Building2,
  },
  hospital: {
    title: 'Hospital',
    description: 'The clinic set, plus wards, theatre, emergency, and discharge.',
    icon: Hospital,
  },
};

const STEP_FROM_ID: Record<string, ClinicStep> = {
  clinic: 1,
  'medical-aid': 2,
  team: 3,
  patients: 4,
  launch: 5,
};

export const ClinicSetupPage: React.FC = () => {
  const {
    user,
    practiceSession,
    clinicOnboardingComplete,
    refreshPracticeSession,
    refreshUser,
  } = useAuth();
  const navigate = useNavigate();
  const doctor = user?.role === 'doctor' ? (user as Doctor) : null;
  const existingPractice =
    practiceSession?.practice && practiceSession.practice.ownerId === doctor?.id
      ? practiceSession.practice
      : null;

  const [name, setName] = useState('');
  const [tradingName, setTradingName] = useState('');
  const [timezone, setTimezone] = useState(() => defaultPracticeTimezone(doctor?.country));
  const [locationName, setLocationName] = useState('Main Clinic');
  const [locationAddress, setLocationAddress] = useState('');
  const [bhfPracticeNumber, setBhfPracticeNumber] = useState('');
  const [orgType, setOrgType] = useState<OrgKind>('clinic');
  const [catalogue, setCatalogue] = useState<ExplorerModule[] | null>(null);
  const [catalogueError, setCatalogueError] = useState(false);
  const [picksByType, setPicksByType] = useState<Partial<Record<OrgKind, string[]>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<ClinicStep>(1);
  const [hasInitialised, setHasInitialised] = useState(false);

  // Only dismissing used-up setup drafts goes through here; a failed dismissal changes nothing
  // for the owner (the saved form is what counts), so it is not surfaced.
  const { pendingDrafts, loadDrafts, resolveDraft } = useAyahPracticeDrafts(() => {});

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const base = (process.env.REACT_APP_ANIXI_API_URL || '').replace(/\/$/, '');
      if (!base) {
        if (!cancelled) setCatalogueError(true);
        return;
      }
      try {
        const token = await djangoAccessToken();
        const res = await fetch(`${base}/api/v1/modules/catalogue/`, {
          headers: { Authorization: `Bearer ${token}`, 'X-Client': 'doctor-web' },
        });
        const json = await res.json();
        if (cancelled) return;
        if (json.success && Array.isArray(json.data)) {
          setCatalogue(json.data as ExplorerModule[]);
          return;
        }
        setCatalogueError(true);
      } catch {
        if (!cancelled) setCatalogueError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const suggested = catalogue ? suggestedModules(catalogue, orgType) : [];
  const pickedModules = picksByType[orgType] ?? suggested.map((item) => item.key);

  const clinicOnboardingDrafts = useMemo(() => {
    const onboarding = pendingDrafts.filter((d) => d.type === 'clinic_onboarding');
    const latestByStep = new Map<string, DoctorAgentDraft>();
    for (const draft of onboarding) {
      const stepKey = String(draft.payload?.step ?? 'clinic_details');
      if (!latestByStep.has(stepKey)) {
        latestByStep.set(stepKey, draft);
      }
    }
    return Array.from(latestByStep.values());
  }, [pendingDrafts]);

  const clinicDetailsDraft = useMemo(
    () => clinicOnboardingDrafts.find((d) => d.payload?.step === 'clinic_details'),
    [clinicOnboardingDrafts],
  );

  const medicalAidDraft = useMemo(
    () => clinicOnboardingDrafts.find((d) => d.payload?.step === 'medical_aid'),
    [clinicOnboardingDrafts],
  );
  const inviteDraft = useMemo(
    () => clinicOnboardingDrafts.find((d) => d.payload?.step === 'invite_doctors'),
    [clinicOnboardingDrafts],
  );
  const suggestedSchemeSlugs = useMemo(() => {
    const slugs = medicalAidDraft?.payload?.schemeSlugs;
    return Array.isArray(slugs) ? slugs.map(String) : undefined;
  }, [medicalAidDraft]);
  const suggestedInviteRows = useMemo(() => {
    const invites = inviteDraft?.payload?.invites;
    if (!Array.isArray(invites)) return undefined;
    return invites
      .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
      .map((row) => ({
        email: String(row.email ?? ''),
        displayName: row.displayName ? String(row.displayName) : undefined,
        role: (String(row.role ?? 'doctor') as BulkDoctorRow['role']),
      }))
      .filter((row) => row.email);
  }, [inviteDraft]);
  // Once a step's form is saved, Ayah's suggestion for it is used up.
  const dismissDraft = async (draft: DoctorAgentDraft | undefined) => {
    if (!draft) return;
    await resolveDraft(draft, 'rejected');
    await loadDrafts();
  };

  const clinicDetailsDraftKey = clinicDetailsDraft
    ? `${clinicDetailsDraft.id}:${clinicDetailsDraft.preview ?? ''}`
    : '';

  const lastSyncedDraftKey = useRef('');

  useEffect(() => {
    if (step !== 1 || !clinicDetailsDraftKey) return;
    if (lastSyncedDraftKey.current === clinicDetailsDraftKey) return;
    lastSyncedDraftKey.current = clinicDetailsDraftKey;
    const slice = clinicDetailsFromDraft(clinicDetailsDraft);
    if (!slice) return;
    if (slice.name) setName(slice.name);
    if (slice.tradingName) setTradingName(slice.tradingName);
    if (slice.timezone) setTimezone(slice.timezone);
    if (slice.locationName) setLocationName(slice.locationName);
    if (slice.locationAddress) setLocationAddress(slice.locationAddress);
    if (slice.bhfPracticeNumber) setBhfPracticeNumber(slice.bhfPracticeNumber);
  }, [clinicDetailsDraft, clinicDetailsDraftKey, step]);

  const timezoneOptions = useMemo(() => {
    const values = new Set(PRACTICE_TIMEZONES.map((t) => t.value));
    if (!values.has(timezone)) {
      return [{ value: timezone, label: timezone }, ...PRACTICE_TIMEZONES];
    }
    return PRACTICE_TIMEZONES;
  }, [timezone]);

  useEffect(() => {
    if (hasInitialised || !doctor) return;
    if (existingPractice) {
      setName(existingPractice.name);
      setTradingName(existingPractice.tradingName || '');
      setTimezone(existingPractice.timezone);
      setBhfPracticeNumber(existingPractice.bhfPracticeNumber || '');
      const firstLocation = existingPractice.locations?.[0];
      if (firstLocation) {
        setLocationName(firstLocation.name);
        setLocationAddress(firstLocation.address || '');
      }
      if (!clinicOnboardingComplete) {
        setStep(2);
      } else {
        setStep(5);
      }
    }
    setHasInitialised(true);
  }, [existingPractice, doctor, hasInitialised, clinicOnboardingComplete]);

  useEffect(() => {
    if (!existingPractice) return;
    setName(existingPractice.name);
    setTradingName(existingPractice.tradingName || '');
    setTimezone(existingPractice.timezone);
    setBhfPracticeNumber(existingPractice.bhfPracticeNumber || '');
    const firstLocation = existingPractice.locations?.[0];
    if (firstLocation) {
      setLocationName(firstLocation.name);
      setLocationAddress(firstLocation.address || '');
    }
  }, [existingPractice]);

  const stepMeta = getOnboardingStepMeta('clinic', step);
  const isEditing = step === 1 && Boolean(existingPractice);
  const practiceId = existingPractice?.id;

  if (!doctor || !hasInitialised) {
    return <AppShellSkeleton />;
  }

  const goToStep = (target: ClinicStep) => {
    if (target > 1 && !practiceId) return;
    setStep(target);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Clinic name is required');
      return;
    }

    setSaving(true);
    try {
      const location: PracticeLocation = {
        id: existingPractice?.locations?.[0]?.id || `loc_${Date.now().toString(36)}`,
        name: locationName.trim() || 'Main Clinic',
        address: locationAddress.trim() || undefined,
        type: 'clinic',
      };

      if (existingPractice) {
        await updatePractice(existingPractice.id, {
          name: name.trim(),
          timezone,
          tradingName: tradingName.trim() || undefined,
          bhfPracticeNumber: bhfPracticeNumber.trim() || undefined,
          locations: [location, ...(existingPractice.locations?.slice(1) || [])],
        });
        await ensureOwnerMembership(existingPractice.id, doctor.id, {
          isClinician: false,
        });
        await djangoPatchDoctorProfile({ application_complete: false });
        await refreshPracticeSession();
        await dismissDraft(clinicDetailsDraft);
        setStep(2);
        return;
      }

      const newPracticeId = await createPractice(doctor.id, {
        name: name.trim(),
        timezone,
        orgType,
        tradingName: tradingName.trim() || undefined,
        bhfPracticeNumber: bhfPracticeNumber.trim() || undefined,
        locations: [location],
        consultTypes: ['initial', 'follow-up', 'urgent', 'teleconsult'],
        modules: catalogue && !catalogueError ? pickedModules : undefined,
      });

      await ensureOwnerMembership(newPracticeId, doctor.id, {
        isClinician: false,
      });
      await ensureBookingPolicy(newPracticeId);
      await djangoPatchDoctorProfile({ application_complete: false });

      await refreshPracticeSession();
      await refreshUser();
      await dismissDraft(clinicDetailsDraft);
      setStep(2);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save clinic details');
    } finally {
      setSaving(false);
    }
  };

  const handleLaunch = async () => {
    if (!doctor) return;
    setSaving(true);
    try {
      if (practiceId) {
        await notifyPendingInvitesClinicLive(
          practiceId,
          name || existingPractice?.name || 'Your clinic'
        );
      }
      await markClinicOnboardingComplete(doctor.id);
      await refreshUser();
      navigate('/clinic', { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not finish setup');
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingShell
      flow="clinic"
      currentStep={step}
      title={isEditing ? 'Edit clinic details' : stepMeta.title}
      subtitle={isEditing ? 'Update your clinic information.' : stepMeta.subtitle}
      maxWidth="full"
      backPlacement="footer"
      onBack={
        step > 1
          ? () => goToStep((step - 1) as ClinicStep)
          : undefined
      }
      backLabel={
        step === 2
          ? 'Back to clinic details'
          : step === 3
            ? 'Back to medical aid schemes'
            : step === 4
              ? 'Back to invite doctors'
              : step === 5
                ? 'Back to import patients'
                : 'Back'
      }
      onStepClick={(clickedStep, stepNumber) => {
        if (stepNumber < step) {
          const target = STEP_FROM_ID[clickedStep.id];
          if (target) goToStep(target);
        }
      }}
      practiceId={practiceId}
      onClinicSetupChanged={() => {
        void loadDrafts();
        void refreshPracticeSession();
        void refreshUser();
      }}
    >
      {step === 1 && (
        <form
          onSubmit={handleCreate}
          className="max-w-3xl overflow-hidden rounded-2xl border border-[#e1e7ef] bg-white shadow-sm"
        >
          <div className="border-b border-[#eef2f6] bg-[#fafcfb] px-5 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-anixi-green/10 text-anixi-green">
                <Building2 className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div>
                <p className="text-sm font-semibold text-[#344256]">Clinic identity</p>
                <p className="text-xs text-[#65758b]">Name, timezone, and first location</p>
              </div>
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            <fieldset>
              <legend className={labelClass}>What kind of practice is this?</legend>
              <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Practice type">
                {(Object.keys(ORG_OPTIONS) as OrgKind[]).map((kind) => {
                  const selected = orgType === kind;
                  const { title, description, icon: Icon } = ORG_OPTIONS[kind];
                  return (
                    <label
                      key={kind}
                      className={`group relative flex cursor-pointer flex-col gap-2.5 overflow-hidden rounded-2xl border-2 p-4 text-left transition duration-200 ease-out focus-within:outline-none focus-within:ring-2 focus-within:ring-anixi-green/25 ${
                        selected
                          ? 'border-anixi-green bg-gradient-to-b from-[#eef5ec] to-white shadow-sm'
                          : 'border-[#e1e7ef] bg-white hover:-translate-y-1 hover:border-anixi-green hover:shadow-lg hover:shadow-[#425950]/10'
                      }`}
                    >
                      <input
                        type="radio"
                        name="orgType"
                        className="sr-only"
                        checked={selected}
                        onChange={() => setOrgType(kind)}
                      />
                      {selected ? (
                        <span
                          className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-anixi-green text-white"
                          aria-hidden
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      ) : (
                        <span
                          className="absolute right-3 top-3 h-6 w-6 rounded-full border-2 border-[#d4dde8] bg-white"
                          aria-hidden
                        />
                      )}
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition duration-200 ${
                          selected
                            ? 'bg-anixi-green/15 text-anixi-green'
                            : 'bg-[#f1f5f3] text-[#65758b] group-hover:scale-110 group-hover:bg-anixi-green/15 group-hover:text-anixi-green'
                        }`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </span>
                      <span className="pr-6">
                        <span className="block text-sm font-semibold text-[#1a4d4d]">{title}</span>
                        <span className="mt-1 block text-xs leading-snug text-[#65758b]">{description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {existingPractice ? (
                <p className="mt-4 text-sm text-[#65758b]">
                  To add or remove modules, open the{' '}
                  <Link
                    to="/clinic/settings/modules"
                    className="font-semibold text-[#425950] underline-offset-2 hover:underline"
                  >
                    Modules page
                  </Link>
                  .
                </p>
              ) : catalogueError ? (
                <p className="mt-4 text-sm text-[#65758b]">
                  Suggested modules could not be loaded. Creating the clinic adds the usual modules for this practice type.
                </p>
              ) : catalogue === null ? (
                <p className="mt-4 text-sm text-[#65758b]">Loading suggested modules…</p>
              ) : (
                <>
                  <p className="mt-4 text-xs font-medium text-[#344256]">
                    Suggested modules for {ORG_OPTIONS[orgType].title.toLowerCase()}
                  </p>
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {suggestedModules(catalogue, orgType).map((item) => (
                      <li key={item.key}>
                        <label className="flex items-center gap-2 text-sm text-[#344256]">
                          <input
                            type="checkbox"
                            checked={pickedModules.includes(item.key)}
                            disabled={item.key === 'telehealth'}
                            onChange={() =>
                              setPicksByType((current) => {
                                const base = current[orgType] ?? suggested.map((row) => row.key);
                                const next = base.includes(item.key)
                                  ? base.filter((key) => key !== item.key)
                                  : [...base, item.key];
                                return { ...current, [orgType]: next };
                              })
                            }
                          />
                          {item.name}
                        </label>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </fieldset>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  Clinic name <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={fieldClass}
                  placeholder="e.g. Sandton Family Clinic"
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  Trading name{' '}
                  <span className="font-normal text-[#94a3b8]">(optional)</span>
                </label>
                <input
                  value={tradingName}
                  onChange={(e) => setTradingName(e.target.value)}
                  className={fieldClass}
                  placeholder="If different from clinic name"
                />
              </div>
              <div>
                <label className={labelClass}>Timezone</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className={fieldClass}
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>
                  BHF practice no.{' '}
                  <span className="font-normal text-[#94a3b8]">(optional)</span>
                </label>
                <input
                  value={bhfPracticeNumber}
                  onChange={(e) => setBhfPracticeNumber(e.target.value)}
                  className={fieldClass}
                  placeholder="Practice number"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#eef2f6] bg-[#fafcfb] p-4">
              <div className="mb-4 flex items-center gap-2.5">
                <MapPin className="h-4 w-4 text-anixi-green" strokeWidth={1.75} />
                <p className="text-sm font-semibold text-[#344256]">First location</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Location name</label>
                  <input
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    className={fieldClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>
                    Address{' '}
                    <span className="font-normal text-[#94a3b8]">(optional)</span>
                  </label>
                  <input
                    value={locationAddress}
                    onChange={(e) => setLocationAddress(e.target.value)}
                    className={fieldClass}
                    placeholder="Street, suburb, city"
                  />
                </div>
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>

          <div className="border-t border-[#eef2f6] bg-[#fafcfb] px-5 py-4 sm:px-6">
            <OnboardingStepActions>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center justify-center gap-2 rounded-full bg-anixi-green px-10 py-3.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    Saving…
                  </>
                ) : isEditing ? (
                  'Save & continue'
                ) : (
                  'Create clinic & continue'
                )}
              </button>
            </OnboardingStepActions>
          </div>
        </form>
      )}

      {step === 2 && practiceSession?.practice && (
        <PracticeMedicalAidOnboardingStep
          practice={practiceSession.practice}
          onRefreshPractice={() => refreshPracticeSession()}
          suggestedSchemeSlugs={suggestedSchemeSlugs}
          onContinue={() => {
            void dismissDraft(medicalAidDraft);
            setStep(3);
          }}
        />
      )}

      {step === 3 && practiceId && (
        <div className="max-w-3xl space-y-4">
          <BulkDoctorInvitePanel
            practiceId={practiceId}
            practiceName={name || existingPractice?.name || 'Your clinic'}
            invitedBy={doctor.id}
            invitedByName={doctor.displayName}
            suggestedRows={suggestedInviteRows}
            onComplete={() => void dismissDraft(inviteDraft)}
          />
          <OnboardingStepActions>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="rounded-full bg-anixi-green px-8 py-3 text-sm font-semibold text-white hover:opacity-90"
            >
              Continue to patients
            </button>
          </OnboardingStepActions>
        </div>
      )}

      {step === 4 && practiceId && (
        <div className="max-w-3xl space-y-3">
          <BulkPatientImportPanel
            doctorId={doctor.id}
            practiceId={practiceId}
            practiceName={name || existingPractice?.name}
            clinicCode={existingPractice?.clinicCode}
          />
          <OnboardingStepActions>
            <button
              type="button"
              onClick={() => setStep(5)}
              className="rounded-full border border-[#e1e7ef] px-6 py-3 text-sm font-semibold text-[#344256] hover:bg-white"
            >
              Skip for now
            </button>
            <button
              type="button"
              onClick={() => setStep(5)}
              className="rounded-full bg-anixi-green px-8 py-3 text-sm font-semibold text-white hover:opacity-90"
            >
              Continue
            </button>
          </OnboardingStepActions>
        </div>
      )}

      {step === 5 && (
        <div className="max-w-3xl space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/80 px-5 py-4">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" strokeWidth={1.75} />
            <div>
              <p className="font-semibold text-emerald-900">
                {name || existingPractice?.name || 'Your clinic'} is ready to go live
              </p>
              <p className="mt-1 text-sm text-emerald-800/90">
                Doctors you invited will create their own logins and complete their profiles.
                Share your clinic code with patients, or send app invites from Patients, so they can
                activate their accounts in the Anixi app.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#e1e7ef] bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-anixi-green/10 text-anixi-green">
                <Rocket className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div>
                <p className="font-semibold text-[#344256]">Open your clinic admin portal</p>
                <p className="text-sm text-[#65758b]">
                  Manage team, patients, and bookings from your clinic administration dashboard.
                </p>
              </div>
            </div>
            <div className="mt-5">
              <OnboardingStepActions>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleLaunch()}
                  className="flex items-center justify-center gap-2 rounded-full bg-anixi-green px-10 py-3.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Opening…
                    </>
                  ) : (
                    'Open clinic admin portal'
                  )}
                </button>
              </OnboardingStepActions>
            </div>
          </div>
        </div>
      )}
    </OnboardingShell>
  );
};

export default ClinicSetupPage;
