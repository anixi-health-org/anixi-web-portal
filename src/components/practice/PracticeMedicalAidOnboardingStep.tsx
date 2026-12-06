import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Practice } from '../../types';
import { djangoPutPracticeAcceptedSchemes } from '../../services/djangoApiService';
import { updatePractice } from '../../services/practiceSettingsService';
import { OnboardingStepActions } from '../onboarding/OnboardingShell';
import { AcceptedMedicalSchemesEditor } from './AcceptedMedicalSchemesEditor';

type Props = {
  practice: Practice;
  onContinue: () => void;
  onRefreshPractice?: () => Promise<void>;
  /** Schemes the owner told Ayah about; ticked for them to check before saving. */
  suggestedSchemeSlugs?: string[];
};

export const PracticeMedicalAidOnboardingStep: React.FC<Props> = ({
  practice,
  onContinue,
  onRefreshPractice,
  suggestedSchemeSlugs,
}) => {
  const [acceptsMedicalAid, setAcceptsMedicalAid] = useState(
    practice.publicListing?.acceptsMedicalAid ?? true,
  );
  const [schemeSlugs, setSchemeSlugs] = useState<string[]>(
    (practice.acceptedSchemes ?? []).map((row) => row.slug),
  );
  const [planSlugs, setPlanSlugs] = useState<string[]>(
    (practice.acceptedPlans ?? []).map((row) => row.slug),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editorKey, setEditorKey] = useState(0);
  const [ayahTicked, setAyahTicked] = useState(0);

  // Reset only when the saved selection changes. The practice object is rebuilt on every
  // session refresh, so depending on its arrays wiped the admin's ticks immediately.
  const savedSchemesKey = (practice.acceptedSchemes ?? []).map((row) => row.slug).join('|');
  const savedPlansKey = (practice.acceptedPlans ?? []).map((row) => row.slug).join('|');
  useEffect(() => {
    setAcceptsMedicalAid(practice.publicListing?.acceptsMedicalAid ?? true);
    setSchemeSlugs(savedSchemesKey ? savedSchemesKey.split('|') : []);
    setPlanSlugs(savedPlansKey ? savedPlansKey.split('|') : []);
  }, [practice.id, practice.publicListing?.acceptsMedicalAid, savedSchemesKey, savedPlansKey]);

  // Ayah's suggestions are added to the ticks (never saved here): the owner checks and saves.
  const suggestedKey = (suggestedSchemeSlugs ?? []).join('|');
  useEffect(() => {
    if (!suggestedKey) return;
    const suggested = suggestedKey.split('|');
    setAcceptsMedicalAid(true);
    setSchemeSlugs((current) => Array.from(new Set([...current, ...suggested])));
    setAyahTicked(suggested.length);
    setEditorKey((key) => key + 1);
  }, [suggestedKey]);

  const handleContinue = async () => {
    setError('');
    if (acceptsMedicalAid && schemeSlugs.length === 0) {
      setError('Select at least one medical scheme your clinic accepts.');
      return;
    }

    setSaving(true);
    try {
      await updatePractice(practice.id, {
        publicListing: {
          ...(practice.publicListing ?? {}),
          published: practice.publicListing?.published ?? false,
          slug: practice.publicListing?.slug || practice.id,
          acceptsMedicalAid,
        },
      });

      if (acceptsMedicalAid) {
        await djangoPutPracticeAcceptedSchemes(practice.id, schemeSlugs, planSlugs);
      } else {
        await djangoPutPracticeAcceptedSchemes(practice.id, [], []);
      }

      await onRefreshPractice?.();
      onContinue();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save medical aid settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-4">
      <div className="overflow-hidden rounded-2xl border border-[#e1e7ef] bg-white shadow-sm">
        <div className="border-b border-[#eef2f6] bg-[#fafcfb] px-5 py-4 sm:px-6">
          <p className="text-sm font-semibold text-[#344256]">Medical aid schemes</p>
          <p className="mt-1 text-xs text-[#65758b]">
            Patients and doctors at your clinic use this list for booking and claims. Individual
            doctors inherit these schemes automatically.
          </p>
        </div>
        <div className="space-y-4 p-5 sm:p-6">
          <label className="flex items-center gap-2 text-sm text-[#344256]">
            <input
              type="checkbox"
              checked={acceptsMedicalAid}
              onChange={(e) => setAcceptsMedicalAid(e.target.checked)}
            />
            This clinic accepts medical aid
          </label>

          <AcceptedMedicalSchemesEditor
            key={editorKey}
            practiceId={practice.id}
            acceptsMedicalAid={acceptsMedicalAid}
            initialSlugs={schemeSlugs}
            initialPlanSlugs={planSlugs}
            showSaveButton={false}
            onSelectionChange={(slugs, plans) => {
              setSchemeSlugs(slugs);
              setPlanSlugs(plans);
            }}
          />
        </div>
      </div>

      {ayahTicked > 0 ? (
        <p className="rounded-xl bg-[#eef4f1] px-4 py-3 text-sm text-[#344256]">
          Ayah ticked {ayahTicked} scheme{ayahTicked === 1 ? '' : 's'} from your chat. Check them, then save.
        </p>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <OnboardingStepActions>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleContinue()}
          className="flex items-center justify-center gap-2 rounded-full bg-anixi-green px-8 py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Saving…
            </>
          ) : (
            'Save & invite doctors'
          )}
        </button>
      </OnboardingStepActions>
    </div>
  );
};
