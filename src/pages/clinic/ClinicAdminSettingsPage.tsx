import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { usePracticeSettings } from '../../hooks/usePracticeSettings';
import { BookableBlocksEditor } from '../../components/practice/BookableBlocksEditor';
import { SoftBlocksEditor } from '../../components/practice/SoftBlocksEditor';
import { BookingPoliciesForm } from '../../components/practice/BookingPoliciesForm';
import { PracticeLogoUploader } from '../../components/practice/PracticeLogoUploader';
import { LetterheadSetupBanner } from '../../components/invoices/LetterheadSetupBanner';
import { Toast, SettingsPageSkeleton } from '../../components/ui';
import { TabBar, TabPill } from '../../components/ui/TabPill';
import { PageShell } from '../../components/page-layout';
import { STANDARD_CLINICAL_HOURS_LABEL } from '../../lib/defaultClinicalHours';
import {
  ensureDefaultClinicalHours,
  listPracticeClinicians,
  updatePractice,
} from '../../services/practiceSettingsService';
import { djangoRotateClinicCode } from '../../services/djangoApiService';
import { ClinicMedicalAidPanel } from '../../components/clinic/ClinicMedicalAidPanel';
import { ClinicPublicListingPanel } from '../../components/clinic/ClinicPublicListingPanel';
import { memberDisplayLabel } from '../../services/practiceMemberService';
import { normalizeBillingProfile } from '../../lib/practiceBillingProfile';
import { timezoneSelectOptions } from '../../lib/timezones';
import type { Doctor, PracticeBillingProfile, PracticeLocation, PracticeMember } from '../../types';

type Tab =
  | 'profile'
  | 'listing'
  | 'medical-aid'
  | 'booking'
  | 'schedules';

const TAB_CONFIG: { id: Tab; label: string }[] = [
  { id: 'profile', label: 'Clinic profile' },
  { id: 'listing', label: 'Marketplace' },
  { id: 'medical-aid', label: 'Medical aid' },
  { id: 'booking', label: 'Booking rules' },
  { id: 'schedules', label: 'Doctor schedules' },
];

const isValidTab = (value: string | null): value is Tab =>
  TAB_CONFIG.some((tab) => tab.id === value);

export const ClinicAdminSettingsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, practiceSession, refreshPracticeSession, isLoading: authLoading } = useAuth();
  const doctor = user?.role === 'doctor' ? (user as Doctor) : null;
  const { can } = usePermissions();
  const { bookableBlocks, softBlocks, bookingPolicy, isLoading, error, reload } =
    usePracticeSettings();

  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<Tab>(
    isValidTab(tabParam) ? tabParam : 'profile'
  );
  const [clinicians, setClinicians] = useState<PracticeMember[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [newLocName, setNewLocName] = useState('');
  const [newLocType, setNewLocType] = useState<PracticeLocation['type']>('clinic');
  const [newLocAddress, setNewLocAddress] = useState('');
  const [savingLoc, setSavingLoc] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    name: '',
    timezone: '',
    tradingName: '',
    bhfPracticeNumber: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [billingDraft, setBillingDraft] = useState<PracticeBillingProfile>({});
  const [savingBilling, setSavingBilling] = useState(false);
  const [clinicCode, setClinicCode] = useState('');
  const [rotatingCode, setRotatingCode] = useState(false);
  const [applyingStandardHours, setApplyingStandardHours] = useState(false);
  const schedulesDedupedRef = useRef(false);
  const [toast, setToast] = useState<{ visible: boolean; message: string; type: 'success' | 'error' }>({
    visible: false,
    message: '',
    type: 'success',
  });

  const practice = practiceSession?.practice;
  const telemedicineOn = (practice?.enabledModules ?? []).includes('telehealth');
  const locations = practice?.locations ?? [];
  const canEditProfile = can('manageMembers') || can('editBookingPolicies');
  const canEditBooking = can('editBookingPolicies');
  const canManageSchedules = can('manageAppointments');
  const canManageSoftBlocks = can('manageSoftBlocks');

  const visibleTabs = TAB_CONFIG.filter((tab) => {
    if (tab.id === 'profile' || tab.id === 'listing' || tab.id === 'medical-aid') return true;
    if (tab.id === 'booking') return canEditBooking;
    if (tab.id === 'schedules') return canManageSchedules;
    return true;
  });

  useEffect(() => {
    if (practice) {
      setClinicCode(practice.clinicCode || '');
      setProfileDraft({
        name: practice.name || '',
        timezone: practice.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
        tradingName: practice.tradingName || '',
        bhfPracticeNumber: practice.bhfPracticeNumber || '',
      });
      setBillingDraft(normalizeBillingProfile(practice.billingProfile));
    }
  }, [practice]);

  useEffect(() => {
    if (isValidTab(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [tabParam, activeTab]);

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab('profile');
    }
  }, [visibleTabs, activeTab]);

  useEffect(() => {
    if (!practice?.id) return;
    void listPracticeClinicians(practice.id)
      .then((list) => {
        setClinicians(list);
        setSelectedDoctorId((prev) => prev || list[0]?.uid || '');
      })
      .catch(() => setClinicians([]));
  }, [practice?.id]);

  useEffect(() => {
    if (activeTab !== 'schedules') {
      schedulesDedupedRef.current = false;
      return;
    }
    if (!practice?.id || !canManageSchedules || schedulesDedupedRef.current) return;
    schedulesDedupedRef.current = true;
    void ensureDefaultClinicalHours(practice.id)
      .then(() => reload())
      .catch(() => undefined);
  }, [activeTab, canManageSchedules, practice?.id, reload]);

  useEffect(() => {
    if (!toast.visible) return;
    const timer = setTimeout(() => {
      setToast({ visible: false, message: '', type: 'success' });
    }, 4500);
    return () => clearTimeout(timer);
  }, [toast.visible]);

  const selectTab = (tab: Tab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'profile' ? {} : { tab }, { replace: true });
  };

  const doctorBlocks = useMemo(
    () =>
      selectedDoctorId
        ? bookableBlocks.filter((b) => b.doctorId === selectedDoctorId)
        : [],
    [bookableBlocks, selectedDoctorId]
  );

  const doctorSoftBlocks = useMemo(
    () =>
      selectedDoctorId
        ? softBlocks.filter((b) => b.doctorId === selectedDoctorId)
        : [],
    [softBlocks, selectedDoctorId]
  );

  const handleAddLocation = async () => {
    if (!practice || !newLocName.trim() || !canEditProfile) return;
    setSavingLoc(true);
    try {
      const newLoc: PracticeLocation = {
        id: crypto.randomUUID(),
        name: newLocName.trim(),
        type: newLocType,
        ...(newLocAddress.trim() ? { address: newLocAddress.trim() } : {}),
      };
      await updatePractice(practice.id, { locations: [...(practice.locations ?? []), newLoc] });
      await refreshPracticeSession();
      setNewLocName('');
      setNewLocType('clinic');
      setNewLocAddress('');
      setToast({ visible: true, message: 'Location added.', type: 'success' });
    } catch (e: unknown) {
      setToast({
        visible: true,
        message: e instanceof Error ? e.message : 'Failed to add location.',
        type: 'error',
      });
    } finally {
      setSavingLoc(false);
    }
  };

  const handleRemoveLocation = async (locId: string) => {
    if (!practice || !canEditProfile) return;
    try {
      await updatePractice(practice.id, {
        locations: (practice.locations ?? []).filter((l) => l.id !== locId),
      });
      await refreshPracticeSession();
      setToast({ visible: true, message: 'Location removed.', type: 'success' });
    } catch (e: unknown) {
      setToast({
        visible: true,
        message: e instanceof Error ? e.message : 'Failed to remove location.',
        type: 'error',
      });
    }
  };

  const handleSaveBilling = async () => {
    if (!practice || !canEditProfile) return;
    setSavingBilling(true);
    try {
      await updatePractice(practice.id, { billingProfile: normalizeBillingProfile(billingDraft) });
      await refreshPracticeSession();
      setToast({ visible: true, message: 'Billing & document details saved.', type: 'success' });
    } catch (e: unknown) {
      setToast({
        visible: true,
        message: e instanceof Error ? e.message : 'Failed to save billing details.',
        type: 'error',
      });
    } finally {
      setSavingBilling(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!practice || !profileDraft.name.trim() || !canEditProfile) return;
    setSavingProfile(true);
    try {
      await updatePractice(practice.id, {
        name: profileDraft.name.trim(),
        timezone: profileDraft.timezone.trim() || practice.timezone,
        tradingName: profileDraft.tradingName.trim() || undefined,
        bhfPracticeNumber: profileDraft.bhfPracticeNumber.trim() || undefined,
      });
      await refreshPracticeSession();
      setToast({ visible: true, message: 'Clinic profile updated.', type: 'success' });
    } catch (e: unknown) {
      setToast({
        visible: true,
        message: e instanceof Error ? e.message : 'Failed to update profile.',
        type: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCopyClinicCode = async () => {
    if (!clinicCode) return;
    try {
      await navigator.clipboard.writeText(clinicCode);
      setToast({ visible: true, message: 'Clinic code copied.', type: 'success' });
    } catch {
      setToast({ visible: true, message: 'Could not copy clinic code.', type: 'error' });
    }
  };

  const handleRotateClinicCode = async () => {
    if (!practice || !canEditProfile) return;
    const confirmed = window.confirm(
      'Rotate the clinic code? The current code will stop working for new activations.',
    );
    if (!confirmed) return;
    setRotatingCode(true);
    try {
      const result = await djangoRotateClinicCode(practice.id);
      setClinicCode(result.clinicCode);
      await refreshPracticeSession();
      setToast({ visible: true, message: 'Clinic code rotated.', type: 'success' });
    } catch (e: unknown) {
      setToast({
        visible: true,
        message: e instanceof Error ? e.message : 'Failed to rotate clinic code.',
        type: 'error',
      });
    } finally {
      setRotatingCode(false);
    }
  };

  if (authLoading || !practice) {
    return (
      <PageShell maxWidth="full" className="py-6 sm:py-8">
        <SettingsPageSkeleton />
      </PageShell>
    );
  }

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      {toast.visible && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ visible: false, message: '', type: 'success' })}
        />
      )}

      <TabBar>
        {visibleTabs.map((tab) => (
          <TabPill
            key={tab.id}
            active={activeTab === tab.id}
            onClick={() => selectTab(tab.id)}
            className="min-w-0 flex-1 justify-center"
          >
            {tab.label}
          </TabPill>
        ))}
      </TabBar>

      {error && (
        <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {isLoading && activeTab !== 'profile' && activeTab !== 'listing' && activeTab !== 'medical-aid' ? (
        <SettingsPageSkeleton />
      ) : (
        <div className="mt-6">
          {activeTab === 'profile' && (
            <div className="space-y-6 pb-2">
              <LetterheadSetupBanner doctor={doctor} practice={practice} className="rounded-2xl" />
              <section className="clinic-panel-pad p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
                  Letterhead & logo
                </p>
                <p className="mt-2 text-sm text-[#65758b]">
                  Used on invoices, prescriptions, and patient communications for the whole clinic. Employed doctors do not set their own letterhead.
                </p>
                {canEditProfile ? (
                  <div className="mt-4">
                    <PracticeLogoUploader
                      practiceId={practice?.id}
                      logoUrl={practice?.logoUrl}
                      embedded
                      onUploaded={() => void refreshPracticeSession()}
                    />
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-[#65758b]">
                    Contact your clinic administrator to update branding.
                  </p>
                )}
              </section>
              <section className="clinic-panel-pad p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
                  Clinic identity
                </p>
                {canEditProfile ? (
                  <>
                    <div className="mt-4 grid gap-x-4 gap-y-5 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-[#65758b]">Clinic name</label>
                        <input
                          value={profileDraft.name}
                          onChange={(e) =>
                            setProfileDraft((d) => ({ ...d, name: e.target.value }))
                          }
                          className="w-full rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-[#65758b]">Timezone</label>
                        <select
                          value={profileDraft.timezone}
                          onChange={(e) =>
                            setProfileDraft((d) => ({ ...d, timezone: e.target.value }))
                          }
                          className="w-full rounded-lg border border-[#e1e7ef] bg-white px-3 py-2 text-sm"
                        >
                          {timezoneSelectOptions(profileDraft.timezone).map((tz) => (
                            <option key={tz.value} value={tz.value}>
                              {tz.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-[#65758b]">Trading name</label>
                        <input
                          value={profileDraft.tradingName}
                          onChange={(e) =>
                            setProfileDraft((d) => ({ ...d, tradingName: e.target.value }))
                          }
                          placeholder="As shown on invoices"
                          className="w-full rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-[#65758b]">
                          BHF practice number
                        </label>
                        <input
                          value={profileDraft.bhfPracticeNumber}
                          onChange={(e) =>
                            setProfileDraft((d) => ({ ...d, bhfPracticeNumber: e.target.value }))
                          }
                          className="w-full rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div className="mt-6 flex flex-col gap-3 border-t border-[#eef2f6] pt-5 sm:flex-row sm:items-center sm:justify-end">
                      <button
                        type="button"
                        disabled={savingProfile || !profileDraft.name.trim()}
                        onClick={() => void handleSaveProfile()}
                        className="inline-flex shrink-0 items-center justify-center rounded-full bg-anixi-green px-8 py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {savingProfile ? 'Saving…' : 'Save profile'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-medium text-[#65758b]">Clinic name</p>
                      <p className="mt-1 text-sm font-semibold text-[#344256]">{practice.name}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#65758b]">Timezone</p>
                      <p className="mt-1 text-sm font-semibold text-[#344256]">
                        {practice.timezone || 'Not set'}
                      </p>
                    </div>
                  </div>
                )}
              </section>

              <section className="clinic-panel-pad p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
                  Billing & documents
                </p>
                <p className="mt-2 text-sm text-[#65758b]">
                  Contact details, VAT and banking details print on clinic invoices. Prescriptions use the same letterhead.
                </p>
                {canEditProfile ? (
                  <>
                    <div className="mt-4 grid gap-x-4 gap-y-5 sm:grid-cols-2">
                      {(
                        [
                          ['phone', 'Letterhead phone'],
                          ['email', 'Letterhead email'],
                          ['website', 'Website'],
                          ['documentFooter', 'Footer line on invoices and prescriptions'],
                          ['vatNumber', 'VAT registration number'],
                          ['bankName', 'Bank name'],
                          ['accountHolder', 'Account holder'],
                          ['accountNumber', 'Account number'],
                          ['accountType', 'Account type'],
                          ['branchName', 'Branch name'],
                          ['swiftCode', 'SWIFT / BIC'],
                          ['branchCode', 'Branch code'],
                        ] as const
                      ).map(([key, label]) => (
                        <div key={key} className="space-y-1.5">
                          <label className="text-xs font-medium text-[#65758b]">{label}</label>
                          <input
                            value={billingDraft[key] ?? ''}
                            onChange={(e) =>
                              setBillingDraft((d) => ({ ...d, [key]: e.target.value }))
                            }
                            className="w-full rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="mt-6 flex flex-col gap-3 border-t border-[#eef2f6] pt-5 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs text-[#65758b]">
                        Used on clinic invoices, prescriptions, and patient-facing documents.
                      </p>
                      <button
                        type="button"
                        disabled={savingBilling}
                        onClick={() => void handleSaveBilling()}
                        className="inline-flex shrink-0 items-center justify-center rounded-full bg-anixi-green px-8 py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {savingBilling ? 'Saving…' : 'Save billing details'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-[#65758b]">
                    Contact your clinic administrator to update invoice banking details.
                  </p>
                )}
              </section>

              <section className="clinic-panel-pad p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
                  Patient activation
                </p>
                <p className="mt-2 text-sm text-[#65758b]">
                  Patients enter this single clinic code in the Anixi app, then verify their identity against your roster.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="rounded-lg bg-[#f4f7f6] px-4 py-2 font-mono text-xl font-bold tracking-widest text-[#1e3a5f]">
                    {clinicCode || 'Not set'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyClinicCode()}
                    disabled={!clinicCode}
                    className="rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm font-medium text-[#344256] hover:bg-[#f8faf9] disabled:opacity-50"
                  >
                    Copy code
                  </button>
                  {canEditProfile && (
                    <button
                      type="button"
                      onClick={() => void handleRotateClinicCode()}
                      disabled={rotatingCode}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 disabled:opacity-50"
                    >
                      {rotatingCode ? 'Rotating…' : 'Rotate code'}
                    </button>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-dashed border-[#c5d4ce] bg-[#fafcfb] p-5">
                <p className="text-sm font-medium text-[#344256]">Patient marketplace</p>
                <p className="mt-1 text-[13px] text-[#65758b]">
                  Marketplace listing and medical aid each have their own tab:{' '}
                  <button
                    type="button"
                    onClick={() => selectTab('listing')}
                    className="font-semibold text-anixi-green underline-offset-2 hover:underline"
                  >
                    Marketplace
                  </button>
                  {' · '}
                  <button
                    type="button"
                    onClick={() => selectTab('medical-aid')}
                    className="font-semibold text-anixi-green underline-offset-2 hover:underline"
                  >
                    Medical aid
                  </button>
                  .
                </p>
              </section>

              <section className="clinic-panel-pad p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
                  Locations
                </p>
                <ul className="mt-4 divide-y divide-[#eef2f6]">
                  {locations.map((loc) => (
                    <li key={loc.id} className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-medium text-[#344256]">{loc.name}</p>
                        {loc.address && (
                          <p className="text-sm text-[#65758b]">{loc.address}</p>
                        )}
                      </div>
                      {canEditProfile && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveLocation(loc.id)}
                          className="text-sm font-medium text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                  {locations.length === 0 && (
                    <li className="py-3 text-sm text-[#65758b]">No locations added yet.</li>
                  )}
                </ul>
                {canEditProfile && (
                  <div className="mt-6 space-y-4 border-t border-[#eef2f6] pt-5">
                    <p className="text-xs font-medium text-[#65758b]">Add a location</p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <input
                        value={newLocName}
                        onChange={(e) => setNewLocName(e.target.value)}
                        placeholder="Location name"
                        className="rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm"
                      />
                      <select
                        value={newLocType}
                        onChange={(e) =>
                          setNewLocType(e.target.value as PracticeLocation['type'])
                        }
                        className="rounded-lg border border-[#e1e7ef] bg-white px-3 py-2 text-sm"
                      >
                        <option value="clinic">Clinic</option>
                        <option value="hospital">Hospital</option>
                        {telemedicineOn ? <option value="virtual">Video consultation</option> : null}
                      </select>
                      <input
                        value={newLocAddress}
                        onChange={(e) => setNewLocAddress(e.target.value)}
                        placeholder="Address (optional)"
                        className="rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingLoc || !newLocName.trim()}
                        onClick={() => void handleAddLocation()}
                        className="inline-flex shrink-0 items-center justify-center rounded-full bg-anixi-green px-8 py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {savingLoc ? 'Adding…' : 'Add location'}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'listing' && (
            <ClinicPublicListingPanel
              practice={practice}
              canEdit={canEditProfile}
              onSaved={() => refreshPracticeSession()}
              onToast={(message, type) => setToast({ visible: true, message, type })}
              onOpenMedicalAid={() => selectTab('medical-aid')}
            />
          )}

          {activeTab === 'medical-aid' && (
            <ClinicMedicalAidPanel
              practice={practice}
              canEdit={canEditProfile}
              onSaved={() => refreshPracticeSession()}
              onToast={(message, type) => setToast({ visible: true, message, type })}
            />
          )}

          {activeTab === 'booking' && bookingPolicy && (
            <BookingPoliciesForm
              practiceId={practice.id}
              policy={bookingPolicy}
              onSaved={reload}
              readOnly={!canEditBooking}
            />
          )}

          {activeTab === 'schedules' && (
            <div className="space-y-6 pb-2">
              <div className="rounded-2xl border border-[#dfe6e1] bg-[#f8faf8] p-5">
                <p className="text-sm font-semibold text-[#1a4d4d]">Standard clinic hours</p>
                <p className="mt-1 text-sm text-[#65758b]">
                  Default for every bookable clinician:{' '}
                  <span className="font-medium text-[#344256]">{STANDARD_CLINICAL_HOURS_LABEL}</span>
                  . New clinicians receive this automatically; missing weekdays are filled without
                  overwriting days you already set.
                </p>
                {canManageSchedules && clinicians.length > 0 ? (
                  <button
                    type="button"
                    disabled={applyingStandardHours || !practice?.id}
                    onClick={() => {
                      if (!practice?.id) return;
                      void (async () => {
                        setApplyingStandardHours(true);
                        try {
                          const result = await ensureDefaultClinicalHours(practice.id);
                          await reload();
                          setToast({
                            visible: true,
                            type: 'success',
                            message:
                              result.createdBlocks > 0
                                ? `Applied standard hours (${result.createdBlocks} block${result.createdBlocks === 1 ? '' : 's'} added).`
                                : 'All clinicians already have standard hours for every weekday.',
                          });
                        } catch (err) {
                          setToast({
                            visible: true,
                            type: 'error',
                            message:
                              err instanceof Error ? err.message : 'Could not apply standard hours.',
                          });
                        } finally {
                          setApplyingStandardHours(false);
                        }
                      })();
                    }}
                    className="mt-4 rounded-lg border border-anixi-green bg-white px-4 py-2 text-sm font-semibold text-anixi-green hover:bg-[#eef4f1] disabled:opacity-50"
                  >
                    {applyingStandardHours ? 'Applying…' : 'Apply standard hours to all clinicians'}
                  </button>
                ) : null}
              </div>

              <div className="clinic-panel-pad p-5">
                <label className="mb-2 block text-sm font-medium text-[#344256]">
                  Select doctor
                </label>
                {clinicians.length === 0 ? (
                  <p className="text-sm text-amber-700">
                    No doctors on the team yet. Invite doctors from Team & doctors, then set their
                    clinic hours here.
                  </p>
                ) : (
                  <select
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    className="w-full max-w-md rounded-lg border border-[#e1e7ef] px-3 py-2 text-sm"
                  >
                    {clinicians.map((c) => (
                      <option key={c.uid} value={c.uid}>
                        {memberDisplayLabel(c, practice.ownerId)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {selectedDoctorId && canManageSchedules && (
                <BookableBlocksEditor
                  practiceId={practice.id}
                  blocks={doctorBlocks}
                  locations={locations}
                  timezone={practice.timezone}
                  practiceConsultTypes={practice.consultTypes}
                  onChanged={reload}
                  onPracticeUpdated={() => void refreshPracticeSession()}
                  doctorId={selectedDoctorId}
                />
              )}

              {selectedDoctorId && canManageSoftBlocks && (
                <div className="clinic-panel-pad">
                  <SoftBlocksEditor
                    practiceId={practice.id}
                    softBlocks={doctorSoftBlocks}
                    onChanged={reload}
                    doctorId={selectedDoctorId}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </PageShell>
  );
};

export default ClinicAdminSettingsPage;
