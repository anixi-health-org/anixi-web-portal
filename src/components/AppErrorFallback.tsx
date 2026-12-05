import React from 'react';

/** Root error screen. Deliberately shows no error message, which could contain patient details. */
export function AppErrorFallback() {
  return (
    <div className="mx-auto max-w-xl px-6 py-16 text-center">
      <h1 className="font-heading text-xl font-semibold text-[#1a4d4d]">This page hit a problem</h1>
      <p className="mt-2 text-sm text-[#65758b]">Something went wrong. Reload the page to try again.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-6 rounded-full bg-anixi-green px-5 py-2.5 text-sm font-semibold text-white"
      >
        Reload
      </button>
    </div>
  );
}
