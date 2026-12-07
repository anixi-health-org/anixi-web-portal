import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, HandHeart, Stethoscope, Store } from 'lucide-react';
import clsx from 'clsx';
import { AuthLayout } from '../components/auth/AuthLayout';
import { SignInPrompt } from '../components/auth/AuthLinks';
import { JoinPathSelectionHint } from '../components/auth/RegisterPathPreview';
import { getJoinPathConfig } from '../lib/joinPathConfig';
import type { JoinPath } from '../types/auth';

const PATHS: {
  path: JoinPath;
  label: string;
  Icon: typeof Stethoscope;
}[] = [
  { path: 'clinic', label: 'Clinic / group practice', Icon: Building2 },
  { path: 'solo_doctor', label: 'Private practitioner', Icon: Stethoscope },
  { path: 'market_partner', label: 'Market Partner', Icon: Store },
  { path: 'caregiver', label: 'Caregiver', Icon: HandHeart },
];

export const Join: React.FC = () => {
  const [selected, setSelected] = useState<JoinPath | null>(null);
  const navigate = useNavigate();

  const handleContinue = () => {
    if (!selected) return;
    if (selected === 'solo_doctor') {
      navigate('/register?role=doctor&path=solo_doctor');
      return;
    }
    if (selected === 'clinic') {
      navigate('/register?role=doctor&path=clinic');
      return;
    }
    if (selected === 'market_partner') {
      navigate('/register?role=staff&path=market_partner');
      return;
    }
    navigate('/register?role=caregiver&path=caregiver');
  };

  const heroSlides = selected ? getJoinPathConfig(selected).heroSlides : undefined;

  return (
    <AuthLayout title="Join Anixi Health" maxWidth="2xl" compact heroSlides={heroSlides}>
      <div className="glass-auth-panel animate-portal-rise px-5 py-5 sm:px-6 sm:py-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PATHS.map(({ path, label, Icon }) => {
            const isSelected = selected === path;
            return (
              <button
                key={path}
                type="button"
                onClick={() => setSelected(path)}
                aria-pressed={isSelected}
                className={clsx(
                  'group relative flex flex-col items-start gap-3 overflow-hidden rounded-2xl border-2 p-4 text-left',
                  'transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-anixi-green/40 focus-visible:ring-offset-2',
                  isSelected
                    ? 'border-anixi-green bg-gradient-to-b from-anixi-green/[0.09] via-white to-white shadow-[0_0_0_1px_rgba(66,113,96,0.4),0_0_32px_rgba(66,113,96,0.28),0_12px_28px_rgba(15,35,64,0.08)]'
                    : 'border-[#e1e7ef] bg-white hover:-translate-y-0.5 hover:border-anixi-green/45 hover:shadow-[0_0_0_1px_rgba(66,113,96,0.2),0_0_28px_rgba(66,113,96,0.22),0_10px_24px_rgba(15,35,64,0.06)]',
                )}
              >
                <span
                  aria-hidden
                  className={clsx(
                    'pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300',
                    'bg-[radial-gradient(ellipse_at_50%_0%,rgba(66,113,96,0.14),transparent_62%)]',
                    isSelected ? 'opacity-100' : 'group-hover:opacity-100',
                  )}
                />
                <div
                  className={clsx(
                    'relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-all duration-300',
                    isSelected
                      ? 'border-anixi-green/25 bg-gradient-to-br from-anixi-green to-[#2f5348] text-white shadow-[0_0_20px_rgba(66,113,96,0.45)]'
                      : 'border-[#e8eeec] bg-gradient-to-br from-[#f6faf8] to-white text-anixi-green group-hover:border-anixi-green/30 group-hover:shadow-[0_0_18px_rgba(66,113,96,0.28)]',
                  )}
                >
                  <Icon className="h-[22px] w-[22px]" strokeWidth={1.65} aria-hidden />
                </div>
                <span className="relative text-[15px] font-semibold leading-snug text-[#1a4d4d]">
                  {label}
                </span>
              </button>
            );
          })}
        </div>

        {selected ? <JoinPathSelectionHint joinPath={selected} /> : null}

        <button
          type="button"
          onClick={handleContinue}
          disabled={!selected}
          className="mt-5 w-full rounded-full py-3 text-[15px] font-semibold text-white transition-all duration-200 disabled:cursor-not-allowed disabled:bg-gray-300 enabled:bg-anixi-green enabled:hover:opacity-90 enabled:hover:shadow-[0_0_24px_rgba(66,113,96,0.35)]"
        >
          Continue
        </button>

        <div className="mt-4">
          <SignInPrompt />
        </div>
      </div>
    </AuthLayout>
  );
};