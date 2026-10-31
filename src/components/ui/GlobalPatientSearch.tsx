import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MagnifyingGlassIcon, XMarkIcon, UserCircleIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import {
  djangoSearchPatientPanel,
  type DjangoPatientSearchResult,
} from '../../services/djangoApiService';
import { patientSearchResultDetail } from '../../lib/patientSearchResult';

const MIN_QUERY_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 250;

interface GlobalPatientSearchProps {
  variant?: 'compact' | 'expanded';
}

export const GlobalPatientSearch: React.FC<GlobalPatientSearchProps> = ({
  variant = 'compact',
}) => {
  const navigate = useNavigate();

  const [open, setOpen] = useState(variant === 'expanded');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DjangoPatientSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isExpanded = variant === 'expanded';
  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setLoading(false);
      setFailed(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      djangoSearchPatientPanel(trimmed, controller.signal)
        .then((rows) => {
          setResults(rows);
          setFailed(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResults([]);
            setFailed(true);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  useEffect(() => {
    if (open || isExpanded) setTimeout(() => inputRef.current?.focus(), 50);
  }, [open, isExpanded]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        if (!isExpanded) setOpen(false);
      }
    };
    if (open || isExpanded) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, isExpanded]);

  const handleSelect = (patient: DjangoPatientSearchResult) => {
    if (!isExpanded) setOpen(false);
    setQuery('');
    navigate(`/patient-profile/${patient.patientId}`);
  };

  const showResults = (open || isExpanded) && Boolean(trimmed);

  return (
    <div ref={containerRef} className={clsx('relative', isExpanded && 'w-full')}>
      {!open && !isExpanded && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 rounded-[10px] border border-[#e1e7ef] bg-[#f8fafc] px-3.5 py-2 text-sm text-[#65758b] transition-all hover:border-[#427160]/40 hover:bg-white hover:text-[#344256]"
          aria-label="Search patients"
        >
          <MagnifyingGlassIcon className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Search patients…</span>
        </button>
      )}

      {(open || isExpanded) && (
        <div
          className={clsx(
            'flex min-w-0 items-center gap-2 overflow-hidden rounded-[10px] border border-[#e1e7ef] bg-[#f8fafc] px-3 py-2',
            isExpanded ? 'h-10 w-full' : 'w-56 sm:w-72 shadow-sm'
          )}
        >
          <MagnifyingGlassIcon className="h-4 w-4 shrink-0 text-[#65758b]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, file no., ID or passport"
            aria-label="Search patients by name, file number, ID or passport"
            className="min-w-0 flex-1 truncate bg-transparent text-sm text-[#344256] placeholder-[#65758b] outline-none"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (!isExpanded) setOpen(false);
                setQuery('');
              }
            }}
          />
          {!isExpanded && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setQuery('');
              }}
              className="text-[#65758b] hover:text-[#344256]"
              aria-label="Close search"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {showResults && (
        <div
          className={clsx(
            'absolute top-full z-50 mt-2 overflow-hidden rounded-2xl border border-[#e1e7ef] bg-white shadow-xl',
            isExpanded ? 'left-0 right-0' : 'right-0 w-72 sm:w-80'
          )}
        >
          {trimmed.length < MIN_QUERY_LENGTH && (
            <p className="px-4 py-3 text-sm text-[#65758b]">Type at least 2 characters.</p>
          )}
          {trimmed.length >= MIN_QUERY_LENGTH && loading && (
            <p className="px-4 py-3 text-sm text-[#65758b]">Searching…</p>
          )}
          {!loading && failed && (
            <p className="px-4 py-3 text-sm text-[#b91c1c]">Search is unavailable. Try again.</p>
          )}
          {trimmed.length >= MIN_QUERY_LENGTH && !loading && !failed && results.length === 0 && (
            <p className="px-4 py-3 text-sm text-[#65758b]">No patients found for "{trimmed}"</p>
          )}
          {!loading && results.length > 0 && (
            <ul>
              {results.map((patient) => (
                <li key={patient.patientId}>
                  <button
                    type="button"
                    onClick={() => handleSelect(patient)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#f8fafc]"
                  >
                    <UserCircleIcon className="h-8 w-8 shrink-0 text-[#427160]/40" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#344256]">
                        {patient.displayName || 'Unnamed Patient'}
                      </p>
                      {patientSearchResultDetail(patient) && (
                        <p className="truncate text-xs text-[#65758b]">
                          {patientSearchResultDetail(patient)}
                        </p>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
