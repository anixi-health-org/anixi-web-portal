import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClinicPanelHeader } from './clinic/ClinicPanelHeader';
import { TabBar, TabPill } from '../components/ui/TabPill';
import { PageShell } from './page-layout/PageShell';
import { LogoCropModal } from './LogoCropModal';
import { OwnLetterheadCard } from './practice/OwnLetterheadCard';
import { useAuth } from '../hooks/useAuth';
import {
  getDoctorProfileFormData,
  saveDoctorProfileForm,
  uploadDoctorCredential,
  uploadDoctorProfilePhoto,
  removeOwnLetterheadLogo,
  uploadPracticeLogo,
} from '../services/doctorService';
import { djangoResolveMediaUrl } from '../services/djangoApiService';
import { updatePractice } from '../services/practiceSettingsService';
import {
  EMPTY_PROFILE_FORM,
  type ProfessionalProfileFormData,
} from '../types/doctorProfile';
import { Skeleton } from './ui/Skeleton';
import { isOnboardingFormComplete, inheritClinicPracticeFields } from '../lib/doctorAccess';
import { usePermissions } from '../hooks/usePermissions';
import {
  memberUsesDoctorHonorific,
  practiceMemberSubtitle,
} from '../lib/practiceMemberDisplay';
import { ClinicManagedNotice } from './practice/ClinicManagedNotice';
import { InheritedMedicalSchemesNotice } from './practice/InheritedMedicalSchemesNotice';
import { PracticeMedicalAidSoloSection } from './practice/PracticeMedicalAidSoloSection';
import { defaultPracticeTimezone, timezoneSelectOptions } from '../lib/timezones';
import { SA_PROVINCES, validateSouthAfricanId } from '../lib/southAfrica';
import {
  ACCEPTED_IMAGE_INPUT,
  describeImageUploadError,
  normalizeImageFile,
  shouldSkipCrop,
  validateImageFile,
} from '../lib/imageUpload';

type CredentialField = 'hpcsaCertificate' | 'practiceLicenceUrl';

const ProfileFormSkeleton: React.FC = () => (
  <div className="clinic-panel overflow-hidden p-4 sm:p-5">
    <Skeleton className="mb-4 h-14 w-full max-w-md rounded-xl" />
    <Skeleton className="mx-auto mb-4 h-12 w-full max-w-xl rounded-xl" />
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      ))}
    </div>
  </div>
);

const fieldClass =
  'glass-input h-11 w-full rounded-xl border px-3 text-sm text-[#344256] placeholder:text-[#94a3b8] shadow-none ring-0 focus:ring-0';
const labelClass = 'mb-1.5 block text-sm font-medium text-[#344256]';
const sectionTitleClass = 'text-lg font-semibold text-[#344256]';
const sectionHintClass = 'mt-1 text-sm text-[#65758b]';
const btnPrimaryClass =
  'inline-flex h-10 items-center justify-center rounded-[10px] bg-[#427160] px-4 text-sm font-medium text-white transition-colors hover:bg-[#365c4f] disabled:cursor-not-allowed disabled:opacity-50';
const btnSecondaryClass =
  'inline-flex h-10 items-center justify-center rounded-[10px] border border-[#e1e7ef] bg-white px-4 text-sm font-medium text-[#344256] transition-colors hover:border-[#427160]/40 hover:text-[#427160]';

interface ProfessionalProfileFormProps {
  mode?: 'settings' | 'onboarding';
  onSubmitted?: () => void | Promise<void>;
  /** Fires when the user moves between Personal / Professional / Practice tabs */
  onStepChange?: (step: number) => void;
}

const ProfessionalProfileForm: React.FC<ProfessionalProfileFormProps> = ({
  mode = 'settings',
  onSubmitted,
  onStepChange,
}) => {
  const isOnboarding = mode === 'onboarding';
  const { user, practiceSession, refreshPracticeSession, refreshUser } = useAuth();
  const { isClinicEmployedClinician: clinicEmployed, roles } = usePermissions();
  const practiceRoleLabel = practiceMemberSubtitle(roles);
  const usesDoctorTitle = memberUsesDoctorHonorific(roles);
  const lastStep = clinicEmployed ? 2 : 3;
  const [searchParams] = useSearchParams();
  const doctor = user?.role === 'doctor' ? user : null;
  const [currentStep, setCurrentStep] = useState(() =>
    searchParams.get('tab') === 'practice' && !clinicEmployed ? 3 : 1,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [logoUploading, setLogoUploading] = useState(false);
  const [credentialUploading, setCredentialUploading] = useState<CredentialField | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [cropKind, setCropKind] = useState<'logo' | 'photo'>('logo');
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [pendingOriginalFile, setPendingOriginalFile] = useState<File | null>(null);
  const [idOrPassportError, setIdOrPassportError] = useState('');

  const [formData, setFormData] = useState<ProfessionalProfileFormData>({
    ...EMPTY_PROFILE_FORM,
    fullName: doctor?.displayName || '',
    phoneNumber: doctor?.phoneNumber || '',
    emailAddress: doctor?.email || '',
    hpcsaRegistrationNumber: doctor?.licenseNumber || '',
    medicalSpecialty: doctor?.specialty || '',
    practiceName: doctor?.practiceName || '',
    timezone: practiceSession?.practice?.timezone || defaultPracticeTimezone(doctor?.country),
    practiceAddress: doctor?.officeAddress || '',
    logoUrl: doctor?.logoUrl || '',
    profileImageUrl: doctor?.profileImageUrl || '',
  });

  // Full load happens once per doctor. Session refreshes (e.g. after saving medical aid
  // schemes) used to reload the saved profile over unsaved edits and wipe the form.
  const loadedForDoctorRef = useRef<string | null>(null);
  const practiceRef = useRef(practiceSession?.practice);
  practiceRef.current = practiceSession?.practice;
  const practiceId = practiceSession?.practice?.id;

  useEffect(() => {
    if (!doctor?.id) {
      setIsProfileLoading(false);
      return;
    }

    if (loadedForDoctorRef.current === doctor.id) {
      const practice = practiceRef.current;
      if (clinicEmployed && practice) {
        setFormData((prev) => ({ ...prev, ...inheritClinicPracticeFields(practice) }));
      }
      return;
    }

    let cancelled = false;

    const loadProfile = async () => {
      setIsProfileLoading(true);
      try {
        const saved = await getDoctorProfileFormData(doctor.id);
        if (cancelled) return;

        if (saved) {
          const inherited =
            clinicEmployed && practiceRef.current
              ? inheritClinicPracticeFields(practiceRef.current)
              : {};
          setFormData((prev) => ({
            ...prev,
            ...saved,
            ...inherited,
            emailAddress: saved.emailAddress || doctor.email || prev.emailAddress,
            fullName: saved.fullName || doctor.displayName || prev.fullName,
            timezone:
              inherited.timezone ||
              saved.timezone ||
              practiceRef.current?.timezone ||
              defaultPracticeTimezone(doctor?.country),
          }));
          if (saved.logoUrl) {
            setLogoPreview(saved.logoUrl);
          }
          if (saved.profileImageUrl) {
            setPhotoPreview(saved.profileImageUrl);
          }
        } else {
          const inherited =
            clinicEmployed && practiceRef.current
              ? inheritClinicPracticeFields(practiceRef.current)
              : {};
          setFormData((prev) => ({
            ...prev,
            ...inherited,
            timezone:
              inherited.timezone ||
              prev.timezone ||
              practiceRef.current?.timezone ||
              defaultPracticeTimezone(doctor?.country),
          }));
        }
      } catch {
        if (!cancelled) {
          setMessage('Could not load your saved profile. You can still edit and save.');
        }
      } finally {
        if (!cancelled) {
          loadedForDoctorRef.current = doctor.id;
          setIsProfileLoading(false);
        }
      }
    };

    loadProfile();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- practice is read via ref; re-run only when its id changes
  }, [doctor?.id, doctor?.displayName, doctor?.email, doctor?.country, practiceId, clinicEmployed]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (name === 'idOrPassport' || name === 'nationality') {
      setIdOrPassportError('');
    }
  };

  const isSouthAfricanNationality = (nationality: string) =>
    nationality.trim().toLowerCase() === 'south african';

  const validateIdOrPassport = (
    value: string,
    nationality: string,
  ): string | null => {
    const trimmed = value.trim();
    if (!trimmed) return 'ID or passport is required';

    if (isSouthAfricanNationality(nationality)) {
      if (/^\d+$/.test(trimmed)) {
        if (trimmed.length !== 13) {
          return 'South African ID must be exactly 13 digits';
        }
        const result = validateSouthAfricanId(trimmed);
        if (!result.valid) return result.error ?? 'Invalid South African ID number';
        return null;
      }
      if (!/^[a-zA-Z0-9]+$/.test(trimmed)) {
        return 'Passport must contain only letters and numbers';
      }
      return null;
    }

    if (!/^[a-zA-Z0-9\s-]+$/.test(trimmed)) {
      return 'Passport or ID must contain only letters, numbers, spaces, or hyphens';
    }
    if (trimmed.replace(/[\s-]/g, '').length < 5) {
      return 'Passport or ID number is too short';
    }
    return null;
  };

  const handleIdOrPassportBlur = () => {
    const error = validateIdOrPassport(formData.idOrPassport, formData.nationality);
    setIdOrPassportError(error ?? '');
  };

  const uploadPhotoFile = async (file: File) => {
    if (!doctor?.id) return;
    if (photoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoUploading(true);
    setMessage('');
    try {
      const url = await uploadDoctorProfilePhoto(doctor.id, file);
      setFormData((prev) => ({ ...prev, profileImageUrl: url }));
      setPhotoPreview(url);
      setPhotoFile(null);
    } catch (err) {
      console.error('[ProfessionalProfileForm] photo upload failed:', err);
      setMessage(describeImageUploadError(err, 'photo'));
    } finally {
      setPhotoUploading(false);
    }
  };

  const uploadLogoFile = async (file: File) => {
    if (!doctor?.id) return;
    if (logoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreview);
    }
    setLogoUploading(true);
    setMessage('');
    try {
      const url = await uploadPracticeLogo(doctor.id, file);
      setFormData((prev) => ({ ...prev, logoUrl: url }));
      setLogoPreview(url);
      setLogoFile(null);
    } catch (err) {
      console.error('[ProfessionalProfileForm] logo upload failed:', err);
      setMessage(describeImageUploadError(err, 'logo'));
    } finally {
      setLogoUploading(false);
    }
  };

  const removeOwnLogo = async () => {
    setLogoUploading(true);
    setMessage('');
    try {
      await removeOwnLetterheadLogo();
      setFormData((prev) => ({ ...prev, logoUrl: '' }));
      setLogoPreview('');
      setLogoFile(null);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not remove your logo. Try again.');
    } finally {
      setLogoUploading(false);
    }
  };

  const handleImageFileSelected = async (file: File, kind: 'photo' | 'logo') => {
    const validationError = validateImageFile(file);
    if (validationError) {
      setMessage(validationError);
      return;
    }
    setMessage('');
    setCropKind(kind);
    setPendingOriginalFile(file);

    if (shouldSkipCrop(file)) {
      const prepared = await normalizeImageFile(
        file,
        kind === 'photo' ? 'profile.jpg' : 'practice-logo.jpg',
      );
      const previewUrl = URL.createObjectURL(prepared);
      if (kind === 'photo') {
        setPhotoPreview(previewUrl);
        await uploadPhotoFile(prepared);
      } else {
        setLogoPreview(previewUrl);
        await uploadLogoFile(prepared);
      }
      setPendingOriginalFile(null);
      return;
    }

    const src = URL.createObjectURL(file);
    setCropImageSrc(src);
    setCropModalOpen(true);
  };

  const handleCredentialSelected = async (field: CredentialField, file: File | undefined) => {
    if (!file) return;
    setMessage('');
    setCredentialUploading(field);
    try {
      const url = await uploadDoctorCredential(file);
      setFormData((prev) => ({ ...prev, [field]: url }));
    } catch (err) {
      console.error('[ProfessionalProfileForm] credential upload failed:', err);
      setMessage(err instanceof Error ? err.message : 'Upload failed. Try again.');
    } finally {
      setCredentialUploading(null);
    }
  };

  const openCredential = async (url: string) => {
    const resolved = (await djangoResolveMediaUrl(url)) ?? url;
    window.open(resolved, '_blank', 'noopener,noreferrer');
  };

  const renderCredentialUpload = (field: CredentialField, label: string) => {
    const value = formData[field];
    const uploading = credentialUploading === field;
    return (
      <div>
        <label className={labelClass}>
          {label} <span className="text-gray-500">(PDF, JPEG or PNG)</span>
        </label>
        <input
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          disabled={uploading}
          onChange={(e) => {
            void handleCredentialSelected(field, e.target.files?.[0]);
            e.target.value = '';
          }}
          className={fieldClass}
        />
        <p className="mt-1 text-xs text-gray-500">
          {uploading ? (
            'Uploading…'
          ) : value ? (
            <>
              Uploaded ·{' '}
              <button type="button" className="text-[#1f6feb] underline" onClick={() => void openCredential(value)}>
                View
              </button>
            </>
          ) : (
            'Only Anixi verification staff can see this file.'
          )}
        </p>
      </div>
    );
  };

  // Save a draft on every step so a closed tab or refresh doesn't lose the application.
  const handleContinue = async () => {
    setCurrentStep((step) => Math.min(lastStep, step + 1));
    if (!doctor?.id) return;
    try {
      await saveDoctorProfileForm(doctor.id, formData);
    } catch {
      // Draft save is best effort; the final submit still validates and saves everything.
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctor) return;

    setIsLoading(true);
    setMessage('');

    try {
      const idError = validateIdOrPassport(formData.idOrPassport, formData.nationality);
      if (idError) {
        setIdOrPassportError(idError);
        setMessage(idError);
        setIsLoading(false);
        return;
      }

      const inherited =
        clinicEmployed && practiceSession?.practice
          ? inheritClinicPracticeFields(practiceSession.practice)
          : {};
      const payload = { ...formData, ...inherited };

      if (isOnboarding && !isOnboardingFormComplete(payload, { inheritPracticeFromClinic: clinicEmployed })) {
        setMessage(
          clinicEmployed
            ? 'Please complete all required personal and professional fields before submitting for review.'
            : 'Please complete all required personal, professional, and practice fields before submitting for review.'
        );
        setIsLoading(false);
        return;
      }

      let logoUrl: string | undefined = formData.logoUrl || doctor?.logoUrl;
      let profileImageUrl: string | undefined =
        formData.profileImageUrl || doctor?.profileImageUrl;

      if (!clinicEmployed && logoFile && doctor?.id) {
        setLogoUploading(true);
        logoUrl = await uploadPracticeLogo(doctor.id, logoFile);
        setLogoUploading(false);
      }

      if (photoFile && doctor?.id) {
        setPhotoUploading(true);
        profileImageUrl = await uploadDoctorProfilePhoto(doctor.id, photoFile);
        setPhotoUploading(false);
      }

      await saveDoctorProfileForm(
        doctor.id,
        { ...payload, profileImageUrl: profileImageUrl || payload.profileImageUrl },
        clinicEmployed ? undefined : logoUrl,
        {
          submitForReview: isOnboarding,
        }
      );

      const reloaded = await getDoctorProfileFormData(doctor.id);
      if (reloaded) {
        const inherited =
          clinicEmployed && practiceSession?.practice
            ? inheritClinicPracticeFields(practiceSession.practice)
            : {};
        setFormData({
          ...reloaded,
          ...inherited,
          emailAddress: reloaded.emailAddress || payload.emailAddress,
          fullName: reloaded.fullName || payload.fullName,
          profileImageUrl: profileImageUrl || reloaded.profileImageUrl,
          logoUrl: logoUrl || reloaded.logoUrl,
        });
        if (reloaded.logoUrl || logoUrl) setLogoPreview(logoUrl || reloaded.logoUrl);
        if (reloaded.profileImageUrl || profileImageUrl) {
          setPhotoPreview(profileImageUrl || reloaded.profileImageUrl);
        }
      }

      const practiceId = practiceSession?.practice?.id;
      if (
        !clinicEmployed &&
        practiceId &&
        (payload.practiceName.trim() || payload.timezone.trim())
      ) {
        await updatePractice(practiceId, {
          ...(payload.practiceName.trim()
            ? { name: payload.practiceName.trim() }
            : {}),
          ...(payload.timezone.trim() ? { timezone: payload.timezone.trim() } : {}),
        });
        await refreshPracticeSession();
      }

      setLogoFile(null);
      setPhotoFile(null);
      setMessage(
        isOnboarding
          ? 'Application submitted for Anixi Admin review.'
          : 'Professional profile saved successfully.'
      );
      await refreshUser();
      if (isOnboarding) {
        await onSubmitted?.();
      }
    } catch (error) {
      console.error('[ProfessionalProfileForm] save failed:', error);
      setMessage('Failed to update profile. Please try again.');
    } finally {
      setIsLoading(false);
      setLogoUploading(false);
      setPhotoUploading(false);
    }
  };

  useEffect(() => {
    onStepChange?.(currentStep);
  }, [currentStep, onStepChange]);

  useEffect(() => {
    setCurrentStep((step) => Math.min(step, lastStep));
  }, [lastStep]);

  useEffect(() => {
    if (currentStep !== 3) return;
    const focusId =
      searchParams.get('tab') === 'practice'
        ? 'letterhead-practice-number'
        : null;
    if (!focusId) return;
    const timer = window.setTimeout(() => {
      document.getElementById(focusId)?.focus();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [currentStep, searchParams]);

  const renderTabNavigation = () => {
    const tabs = [
      { id: 1, name: 'Personal', label: 'Personal Information' },
      { id: 2, name: 'Professional', label: 'Professional Information' },
      ...(clinicEmployed ? [] : [{ id: 3, name: 'Practice', label: 'Practice Information' }]),
    ];

    return (
      <TabBar className="w-full max-w-xl gap-2.5 p-1.5">
        {tabs.map((tab) => (
          <TabPill
            key={tab.id}
            onClick={() => setCurrentStep(tab.id)}
            active={currentStep === tab.id}
            className="min-w-0 flex-1 px-4"
          >
            {tab.name}
          </TabPill>
        ))}
      </TabBar>
    );
  };

  const stepPanelTitle =
    currentStep === 1 ? 'Personal' : currentStep === 2 ? 'Professional' : 'Practice';

  const renderPersonalInformation = () => (
    <div className="space-y-6">
      {practiceRoleLabel ? (
        <p className="rounded-xl border border-[#e1e7ef] bg-[#f8fafc] px-4 py-3 text-sm text-[#344256]">
          <span className="font-semibold text-[#1a4d4d]">Practice role:</span> {practiceRoleLabel}
          {!usesDoctorTitle ? (
            <span className="mt-1 block text-[#65758b]">
              Your honorific (Mr/Ms/Dr) is separate from your clinic role, choose the title that matches how you
              introduce yourself.
            </span>
          ) : null}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-4 border-b border-[#eef2f6] pb-4">
        <div className="min-w-0">
          <h2 className={sectionTitleClass}>Personal Information</h2>
          <p className={sectionHintClass}>Tell us about yourself and your contact details.</p>
        </div>
        <label className="flex shrink-0 cursor-pointer flex-col items-center gap-1.5">
          <span className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-[#e1e7ef] bg-[#427160] text-2xl font-semibold text-white shadow-sm">
            {photoPreview ? (
              <img
                src={photoPreview}
                alt="Profile"
                className="h-full w-full object-cover"
              />
            ) : (
              (formData.fullName || 'D').charAt(0).toUpperCase()
            )}
          </span>
          <span className="text-[11px] font-medium text-[#427160]">
            {photoUploading ? 'Uploading…' : photoPreview ? 'Change' : 'Add photo'}
          </span>
          <input
            type="file"
            accept={ACCEPTED_IMAGE_INPUT}
            className="hidden"
            aria-label="Upload profile photo"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = '';
              if (file) void handleImageFileSelected(file, 'photo');
            }}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label className={labelClass}>
            Title <span className="text-red-500">*</span>
          </label>
          <select
            name="title"
            value={formData.title}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select Title</option>
            <option value="Dr">Dr</option>
            <option value="Prof">Prof</option>
            <option value="Mr">Mr</option>
            <option value="Mrs">Mrs</option>
            <option value="Ms">Ms</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>
            Full Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="fullName"
            value={formData.fullName}
            onChange={handleInputChange}
            className={fieldClass}
            required
          />
        </div>

        <div>
          <label className={labelClass}>
            Gender <span className="text-red-500">*</span>
          </label>
          <select
            name="gender"
            value={formData.gender}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select Gender</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
            <option value="Prefer not to say">Prefer not to say</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>
            ID or Passport <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="idOrPassport"
            value={formData.idOrPassport}
            onChange={handleInputChange}
            onBlur={handleIdOrPassportBlur}
            className={`${fieldClass}${idOrPassportError ? ' border-red-400 focus:border-red-400 focus:ring-red-400/15' : ''}`}
            required
          />
          {idOrPassportError && (
            <p className="mt-1 text-xs text-red-600">{idOrPassportError}</p>
          )}
          <p className="mt-1 text-xs text-[#65758b]">
            {isSouthAfricanNationality(formData.nationality)
              ? 'South African IDs must be 13 digits.'
              : 'Enter your passport or national ID number.'}
          </p>
        </div>

        <div>
          <label className={labelClass}>
            Phone Number <span className="text-red-500">*</span>
          </label>
          <input
            type="tel"
            name="phoneNumber"
            value={formData.phoneNumber}
            onChange={handleInputChange}
            className={fieldClass}
            required
          />
        </div>

        <div>
          <label className={labelClass}>
            Email Address <span className="text-red-500">*</span>
          </label>
          <input
            type="email"
            name="emailAddress"
            value={formData.emailAddress}
            onChange={handleInputChange}
            className={fieldClass}
            required
          />
        </div>

        <div>
          <label className={labelClass}>
            Preferred Contact Method <span className="text-red-500">*</span>
          </label>
          <select
            name="preferredContactMethod"
            value={formData.preferredContactMethod}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select Method</option>
            <option value="Phone">Phone</option>
            <option value="Email">Email</option>
            <option value="SMS">SMS</option>
            <option value="WhatsApp">WhatsApp</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>
            Website or Social Link <span className="text-gray-500">(optional)</span>
          </label>
          <input
            type="url"
            name="websiteOrSocialLink"
            value={formData.websiteOrSocialLink}
            onChange={handleInputChange}
            placeholder="https://example.com"
            className={fieldClass}
          />
        </div>

        <div className="md:col-span-2">
          <label className={labelClass}>
            Nationality <span className="text-red-500">*</span>
          </label>
          <select
            name="nationality"
            value={formData.nationality}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select Nationality</option>
            <option value="South African">South African</option>
            <option value="Zimbabwean">Zimbabwean</option>
            <option value="Botswana">Botswana</option>
            <option value="Namibian">Namibian</option>
            <option value="Mozambican">Mozambican</option>
            <option value="Swazi">Swazi</option>
            <option value="Lesotho">Lesotho</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>
    </div>
  );

  const renderProfessionalInformation = () => (
    <div className="space-y-6">
      {clinicEmployed && !isOnboarding ? (
        <OwnLetterheadCard
          clinicName={
            practiceSession?.practice?.tradingName || practiceSession?.practice?.name || 'your clinic'
          }
          logoPreview={logoPreview}
          busy={logoUploading}
          onSelect={(file) => void handleImageFileSelected(file, 'logo')}
          onRemove={() => void removeOwnLogo()}
        />
      ) : null}
      <div className="border-b border-[#eef2f6] pb-4">
        <h2 className={sectionTitleClass}>Professional Information</h2>
        <p className={sectionHintClass}>Your medical credentials and experience.</p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <label className={labelClass}>
            HPCSA Registration Number <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="hpcsaRegistrationNumber"
            value={formData.hpcsaRegistrationNumber}
            onChange={handleInputChange}
            className={fieldClass}
            required
          />
        </div>

        <div>
          <label className={labelClass}>
            Medical Specialty <span className="text-red-500">*</span>
          </label>
          <select
            name="medicalSpecialty"
            value={formData.medicalSpecialty}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select Specialty</option>
            <option value="General Practice">General Practice</option>
            <option value="Internal Medicine">Internal Medicine</option>
            <option value="Pediatrics">Pediatrics</option>
            <option value="Obstetrics & Gynecology">Obstetrics & Gynecology</option>
            <option value="Surgery">Surgery</option>
            <option value="Orthopedics">Orthopedics</option>
            <option value="Cardiology">Cardiology</option>
            <option value="Dermatology">Dermatology</option>
            <option value="Psychiatry">Psychiatry</option>
            <option value="Radiology">Radiology</option>
            <option value="Anesthesiology">Anesthesiology</option>
            <option value="Emergency Medicine">Emergency Medicine</option>
            <option value="Ophthalmology">Ophthalmology</option>
            <option value="ENT">ENT (Ear, Nose & Throat)</option>
            <option value="Urology">Urology</option>
            <option value="Neurology">Neurology</option>
            <option value="Oncology">Oncology</option>
            <option value="Other">Other</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>
            Years of Experience <span className="text-red-500">*</span>
          </label>
          <select
            name="yearsOfExperience"
            value={formData.yearsOfExperience}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select Experience</option>
            <option value="0-2">0-2 years</option>
            <option value="3-5">3-5 years</option>
            <option value="6-10">6-10 years</option>
            <option value="11-15">11-15 years</option>
            <option value="16-20">16-20 years</option>
            <option value="21-25">21-25 years</option>
            <option value="26+">26+ years</option>
          </select>
        </div>

        {renderCredentialUpload('hpcsaCertificate', 'HPCSA certificate')}

        <div className="md:col-span-2">{renderCredentialUpload('practiceLicenceUrl', 'Practice licence')}</div>
      </div>
    </div>
  );

  const renderPracticeInformation = () => (
    <div className="space-y-6">
      <div className="border-b border-[#eef2f6] pb-4">
        <h2 className={sectionTitleClass}>Practice Information</h2>
        <p className={sectionHintClass}>
          Details about your medical practice, including the name and timezone used for scheduling.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <label className={labelClass}>
            Practice Type <span className="text-red-500">*</span>
          </label>
          <select
            name="practiceType"
            value={formData.practiceType}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select Practice Type</option>
            <option value="Solo Practice">Solo Practice</option>
            <option value="Group Practice">Group Practice</option>
            <option value="Hospital-based">Hospital-based</option>
            <option value="Academic/Research">Academic/Research</option>
            <option value="Locum">Locum</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>
            Practice Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="practiceName"
            value={formData.practiceName}
            onChange={handleInputChange}
            className={fieldClass}
            required
          />
        </div>

        <div>
          <label className={labelClass}>
            Timezone <span className="text-red-500">*</span>
          </label>
          <select
            name="timezone"
            value={formData.timezone}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select timezone</option>
            {timezoneSelectOptions(formData.timezone).map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-[#65758b]">
            Used for clinic hours, calendar, and appointment times.
          </p>
        </div>

        <div>
          <label className={labelClass}>
            Practice Number (BHF) <span className="text-gray-500">(optional)</span>
          </label>
          <input
            id="letterhead-practice-number"
            type="text"
            name="practiceNumber"
            value={formData.practiceNumber}
            onChange={handleInputChange}
            className={fieldClass}
          />
        </div>

        <div>
          <label className={labelClass}>
            VAT Number <span className="text-gray-500">(optional)</span>
          </label>
          <input
            id="letterhead-vat-number"
            type="text"
            name="vatNumber"
            value={formData.vatNumber}
            onChange={handleInputChange}
            placeholder="e.g. 4123456789"
            className={fieldClass}
          />
        </div>

        <div>
          <label className={labelClass}>
            Practice Facility <span className="text-red-500">*</span>
          </label>
          <select
            name="practiceFacility"
            value={formData.practiceFacility}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select Practice Facility</option>
            <option value="Private Clinic">Private Clinic</option>
            <option value="Public Hospital">Public Hospital</option>
            <option value="Private Hospital">Private Hospital</option>
            <option value="Day Hospital">Day Hospital</option>
            <option value="Community Health Center">Community Health Center</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>
            Province <span className="text-red-500">*</span>
          </label>
          <select
            name="province"
            value={formData.province.toLowerCase()}
            onChange={handleInputChange}
            className={fieldClass}
            required
          >
            <option value="">Select province</option>
            {SA_PROVINCES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass}>
            City <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="city"
            value={formData.city}
            onChange={handleInputChange}
            className={fieldClass}
            required
          />
        </div>

        <div className="md:col-span-2">
          <label className={labelClass}>
            Practice Address <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="practiceAddress"
            value={formData.practiceAddress}
            onChange={handleInputChange}
            className={fieldClass}
            required
          />
        </div>

        {/* Practice Logo for Letterhead */}
        <div className="md:col-span-2">
          <label className={labelClass}>
            Practice Logo <span className="font-normal text-[#94a3b8]">(invoices & letterhead)</span>
          </label>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#e1e7ef] bg-[#f8fafc]">
              {logoPreview ? (
                <img
                  src={logoPreview}
                  alt="Practice logo preview"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="px-2 text-center text-[11px] text-[#94a3b8]">No logo</span>
              )}
            </div>
            <label className="cursor-pointer flex-1">
              <div className="flex h-20 w-full flex-col items-center justify-center rounded-[12px] border border-dashed border-[#c5ced9] bg-[#f8fafc] px-3 text-center transition hover:border-[#427160] hover:bg-[#eef4f1]">
                <span className="text-sm font-medium text-[#344256]">
                  {logoUploading
                    ? 'Uploading…'
                    : logoPreview
                      ? 'Change logo'
                      : 'Upload logo (PNG or JPG)'}
                </span>
                <span className="mt-1 text-xs text-[#94a3b8]">
                  PNG or JPG · Used on invoices & letterheads · Up to 5 MB
                </span>
              </div>
              <input
                type="file"
                accept={ACCEPTED_IMAGE_INPUT}
                className="hidden"
                aria-label="Upload practice logo"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  e.target.value = '';
                  if (file) void handleImageFileSelected(file, 'logo');
                }}
              />
            </label>
          </div>
        </div>

        {!clinicEmployed && isOnboarding && doctor ? (
          <PracticeMedicalAidSoloSection
            doctorId={doctor.id}
            practice={practiceSession?.practice ?? null}
            practiceNameFallback={formData.practiceName || doctor.displayName || 'My practice'}
            onPracticeReady={refreshPracticeSession}
          />
        ) : null}
      </div>
    </div>
  );

  const renderCurrentStep = () => {
    switch (currentStep) {
      case 1:
        return renderPersonalInformation();
      case 2:
        return renderProfessionalInformation();
      case 3:
        return renderPracticeInformation();
      default:
        return renderPersonalInformation();
    }
  };

  if (isProfileLoading) {
    if (isOnboarding) {
      return <ProfileFormSkeleton />;
    }
    return (
      <PageShell>
        <ProfileFormSkeleton />
      </PageShell>
    );
  }

  const profileFormBody = (
    <form onSubmit={handleSubmit} className="min-h-0">
      {clinicEmployed && isOnboarding ? (
        <>
          <ClinicManagedNotice
            practiceName={practiceSession?.practice?.tradingName || practiceSession?.practice?.name}
            surface="onboarding"
            className="mb-5"
          />
          <OwnLetterheadCard
            clinicName={
              practiceSession?.practice?.tradingName || practiceSession?.practice?.name || 'your clinic'
            }
            logoPreview={logoPreview}
            busy={logoUploading}
            onSelect={(file) => void handleImageFileSelected(file, 'logo')}
            onRemove={() => void removeOwnLogo()}
          />
          <InheritedMedicalSchemesNotice
            schemes={practiceSession?.practice?.acceptedSchemes}
            practiceName={practiceSession?.practice?.tradingName || practiceSession?.practice?.name}
            className="mb-5"
          />
        </>
      ) : null}
      {clinicEmployed && !isOnboarding ? (
        <ClinicManagedNotice
          practiceName={practiceSession?.practice?.tradingName || practiceSession?.practice?.name}
          surface="settings"
          className="mb-5"
        />
      ) : null}

      {renderCurrentStep()}

      {message ? (
        <div
          className={`mt-6 rounded-xl p-4 text-sm ${
            message.includes('successfully') || message.includes('submitted')
              ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
              : message.includes('Could not load') ||
                  message.includes('required') ||
                  message.includes('complete all required')
                ? 'border border-amber-200 bg-amber-50 text-amber-800'
                : 'border border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {message}
        </div>
      ) : null}

      <div className="mt-8 flex flex-col gap-3 border-t border-[var(--glass-edge)] pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => setCurrentStep((s) => Math.max(1, s - 1))}
              className={btnSecondaryClass}
            >
              Back
            </button>
          ) : null}
          {currentStep < lastStep ? (
            <button type="button" onClick={() => void handleContinue()} className={btnPrimaryClass}>
              Continue
            </button>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={isLoading || logoUploading || photoUploading}
          className={btnPrimaryClass}
        >
          {isLoading
            ? isOnboarding
              ? 'Submitting...'
              : 'Saving...'
            : isOnboarding
              ? 'Submit for review'
              : 'Save profile'}
        </button>
      </div>
    </form>
  );

  const formCard = (
    <>
      {isOnboarding ? (
        <>
          {renderTabNavigation()}
          <div className="clinic-panel mt-4 p-5 sm:p-8">{profileFormBody}</div>
        </>
      ) : (
        <div className="clinic-panel overflow-hidden">
          <ClinicPanelHeader
            eyebrow="Account"
            title={stepPanelTitle}
            description="Keep your personal, professional, and practice details up to date."
          />
          <div className="flex justify-center border-b border-[var(--glass-edge)] px-4 py-3 sm:px-5">
            {renderTabNavigation()}
          </div>
          <div className="p-4 sm:p-5">{profileFormBody}</div>
        </div>
      )}

      {cropImageSrc && (
        <LogoCropModal
          isOpen={cropModalOpen}
          imageSrc={cropImageSrc}
          title={cropKind === 'photo' ? 'Crop profile photo' : 'Crop practice logo'}
          description={
            cropKind === 'photo'
              ? 'Frame your face. Patients will see this on doctor listings.'
              : 'Drag to reposition. This logo is used on invoices and letterheads.'
          }
          cropShape={cropKind === 'photo' ? 'round' : 'rect'}
          onClose={() => {
            setCropModalOpen(false);
            URL.revokeObjectURL(cropImageSrc);
            setCropImageSrc(null);
            setPendingOriginalFile(null);
          }}
          onUseOriginal={
            pendingOriginalFile
              ? () => {
                  const original = pendingOriginalFile;
                  setCropModalOpen(false);
                  if (cropImageSrc) URL.revokeObjectURL(cropImageSrc);
                  setCropImageSrc(null);
                  setPendingOriginalFile(null);
                  void (async () => {
                    const prepared = await normalizeImageFile(
                      original,
                      cropKind === 'photo' ? 'profile.jpg' : 'practice-logo.jpg',
                    );
                    const previewUrl = URL.createObjectURL(prepared);
                    if (cropKind === 'photo') {
                      setPhotoPreview(previewUrl);
                      await uploadPhotoFile(prepared);
                    } else {
                      setLogoPreview(previewUrl);
                      await uploadLogoFile(prepared);
                    }
                  })();
                }
              : undefined
          }
          onCropComplete={(file, previewUrl) => {
            URL.revokeObjectURL(cropImageSrc);
            setCropImageSrc(null);
            setPendingOriginalFile(null);
            if (cropKind === 'photo') {
              setPhotoPreview(previewUrl);
              void uploadPhotoFile(file);
              return;
            }
            setLogoPreview(previewUrl);
            void uploadLogoFile(file);
          }}
        />
      )}
    </>
  );

  if (isOnboarding) {
    return formCard;
  }

  return <PageShell>{formCard}</PageShell>;
};

export default ProfessionalProfileForm;
export { ProfessionalProfileForm };
