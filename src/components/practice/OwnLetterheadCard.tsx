import React from 'react';
import { ACCEPTED_IMAGE_INPUT } from '../../lib/imageUpload';

type Props = {
  clinicName: string;
  logoPreview: string;
  busy: boolean;
  onSelect: (file: File) => void;
  onRemove: () => void;
};

/**
 * Clinic and hospital doctors may brand their own invoices and prescriptions. Without a
 * logo of their own, their documents carry the clinic's letterhead.
 */
export const OwnLetterheadCard: React.FC<Props> = ({ clinicName, logoPreview, busy, onSelect, onRemove }) => {
  const hasOwn = Boolean(logoPreview);
  return (
    <section className="mb-5 rounded-[12px] border border-[#e1e7ef] bg-white p-4 shadow-sm sm:p-5">
      <h3 className="text-sm font-semibold text-[#0E2340]">Your letterhead</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-[#65758b]">
        {hasOwn
          ? `Your invoices and prescriptions use your own logo. Details you have not filled in, such as the address, come from ${clinicName}. ${clinicName}'s BHF and VAT numbers stay on invoices.`
          : `Your invoices and prescriptions use ${clinicName}'s letterhead. Upload your own logo to use your own letterhead instead.`}
      </p>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-[#e1e7ef] bg-[#f8fafc]">
          {hasOwn ? (
            <img src={logoPreview} alt="Your letterhead logo" className="h-full w-full object-contain" />
          ) : (
            <span className="px-2 text-center text-[11px] text-[#94a3b8]">Clinic letterhead</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <label
            className={`inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#e1e7ef] bg-white px-3 text-xs font-semibold text-[#427160] transition hover:border-[#427160] ${
              busy ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            {busy ? 'Saving…' : hasOwn ? 'Change my logo' : 'Upload my logo'}
            <input
              type="file"
              accept={ACCEPTED_IMAGE_INPUT}
              className="hidden"
              aria-label="Upload your letterhead logo"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                event.target.value = '';
                if (file) onSelect(file);
              }}
            />
          </label>
          {hasOwn ? (
            <button
              type="button"
              onClick={onRemove}
              disabled={busy}
              className="inline-flex h-9 items-center rounded-lg border border-[#e1e7ef] bg-white px-3 text-xs font-semibold text-[#65758b] transition hover:border-[#c5ced9] disabled:opacity-50"
            >
              Use {clinicName}'s letterhead
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
};
