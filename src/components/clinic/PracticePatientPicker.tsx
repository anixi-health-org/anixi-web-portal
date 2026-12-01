import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { patientSearchResultDetail } from '../../lib/patientSearchResult';
import {
  djangoSearchPatientPanel,
  type DjangoPatientSearchResult,
} from '../../services/djangoApiService';
import { listPracticePatientsPage } from '../../services/practicePatientService';
import type { Patient } from '../../types';

type Props = {
  practiceId: string;
  value: string;
  onChange: (patientId: string, patient?: Patient) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  /** `inline` keeps matches under the field; `portal` floats them (default). */
  resultsMode?: 'portal' | 'inline';
  /**
   * `panel` searches patients assigned to the signed-in clinician (Scribe, consults).
   * `practice` searches the clinic roster (admin / assignment flows).
   */
  source?: 'practice' | 'panel';
};

const PANEL_MIN_CHARS = 2;

function panelRowToPatient(row: DjangoPatientSearchResult, practiceId: string): Patient {
  return {
    id: row.patientId,
    email: row.email || '',
    displayName: (row.displayName || '').trim(),
    role: 'patient',
    practiceId,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export const PracticePatientPicker: React.FC<Props> = ({
  practiceId,
  value,
  onChange,
  required = false,
  disabled = false,
  placeholder = 'Search name, email, or phone',
  className = '',
  resultsMode = 'portal',
  source = 'practice',
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Patient[]>([]);
  const [panelRows, setPanelRows] = useState<DjangoPatientSearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Patient | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [menuBox, setMenuBox] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    if (!value) {
      setSelected(null);
      setQuery('');
    }
  }, [value]);

  useEffect(() => {
    if (source !== 'practice' || !practiceId) return undefined;
    let cancelled = false;
    setLoading(true);
    const handle = window.setTimeout(() => {
      void listPracticePatientsPage(practiceId, {
        q: query.trim(),
        page: 1,
        limit: 20,
      })
        .then((page) => {
          if (cancelled) return;
          setResults(page.patients);
          setTotal(page.total);
        })
        .catch(() => {
          if (cancelled) return;
          setResults([]);
          setTotal(0);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, query.trim() ? 80 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [practiceId, query, source]);

  useEffect(() => {
    if (source !== 'panel') return undefined;
    const trimmed = query.trim();
    if (trimmed.length < PANEL_MIN_CHARS) {
      setPanelRows([]);
      setResults([]);
      setTotal(0);
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    const handle = window.setTimeout(() => {
      void djangoSearchPatientPanel(trimmed, controller.signal)
        .then((rows) => {
          setPanelRows(rows);
          setResults(rows.map((row) => panelRowToPatient(row, practiceId)));
          setTotal(rows.length);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setPanelRows([]);
            setResults([]);
            setTotal(0);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 200);
    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [practiceId, query, source]);

  useEffect(() => {
    if (!open || resultsMode !== 'portal') return undefined;
    const place = () => {
      const node = rootRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      setMenuBox({ top: rect.bottom + 4, left: rect.left, width: rect.width });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, query, results.length, resultsMode]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const needle = query.trim().toLowerCase();
  const shown = useMemo(() => {
    if (source === 'panel') return results.slice(0, 8);
    if (!needle) return results.slice(0, 8);
    return results
      .filter((patient) => {
        const haystack = [patient.displayName, patient.email, patient.phoneNumber, patient.phoneE164]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(needle);
      })
      .slice(0, 8);
  }, [needle, results, source]);

  const displayValue = open || !selected ? query : selected.displayName || selected.email || '';

  const pick = (patient: Patient) => {
    setSelected(patient);
    setQuery(patient.displayName || patient.email || '');
    setOpen(false);
    onChange(patient.id, patient);
  };

  const showMenu =
    open &&
    (loading ||
      shown.length > 0 ||
      (source === 'panel' && needle.length > 0) ||
      (source === 'practice' && needle.length > 0));

  const emptyMessage = loading
    ? 'Searching…'
    : source === 'panel' && needle.length > 0 && needle.length < PANEL_MIN_CHARS
      ? `Type at least ${PANEL_MIN_CHARS} characters.`
      : needle
        ? 'No patients match that search.'
        : null;

  const detailFor = (patient: Patient) => {
    if (source === 'panel') {
      const row = panelRows.find((item) => item.patientId === patient.id);
      if (row) return patientSearchResultDetail(row) || 'On your panel';
    }
    return patient.email || patient.phoneNumber || 'On clinic roster';
  };

  const resultsList = showMenu ? (
    <ul
      ref={menuRef}
      className={
        resultsMode === 'inline'
          ? 'absolute left-0 right-0 z-20 mt-1 max-h-56 overflow-auto rounded-xl border border-[#e1e7ef] bg-white py-1 shadow-lg'
          : 'fixed z-[80] max-h-56 overflow-auto rounded-xl border border-[#e1e7ef] bg-white py-1 shadow-lg'
      }
      style={
        resultsMode === 'portal' && menuBox
          ? { top: menuBox.top, left: menuBox.left, width: menuBox.width }
          : undefined
      }
    >
      {shown.length === 0 ? (
        emptyMessage ? <li className="px-3 py-2 text-sm text-[#65758b]">{emptyMessage}</li> : null
      ) : (
        shown.map((patient) => (
          <li key={patient.id}>
            <button
              type="button"
              className="flex w-full flex-col px-3 py-2 text-left hover:bg-[#eef4f1]"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(patient)}
            >
              <span className="text-sm font-medium text-[#344256]">
                {patient.displayName || 'Unnamed patient'}
              </span>
              <span className="text-xs text-[#65758b]">{detailFor(patient)}</span>
            </button>
          </li>
        ))
      )}
      {source === 'practice' && !loading && needle && total > shown.length ? (
        <li className="border-t border-[#eef2f6] px-3 py-2 text-xs text-[#94a3b8]">
          Showing {shown.length} of {total}. Keep typing to narrow.
        </li>
      ) : null}
    </ul>
  ) : null;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {selected && !open ? (
        <div className="glass-input flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#344256]">
              {selected.displayName || 'Unnamed patient'}
            </p>
            <p className="truncate text-xs text-[#65758b]">
              {selected.email || selected.phoneNumber || (source === 'panel' ? 'On your panel' : 'On clinic roster')}
            </p>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setOpen(true);
              setQuery('');
            }}
            className="shrink-0 text-sm font-semibold text-anixi-green hover:underline"
          >
            Change
          </button>
        </div>
      ) : (
        <input
          type="search"
          value={displayValue}
          required={required && !value}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            if (selected) {
              setSelected(null);
              onChange('');
            }
          }}
          className="glass-input w-full rounded-xl border px-3 py-2.5 text-sm shadow-none ring-0 focus:ring-0"
        />
      )}
      {resultsMode === 'inline' ? resultsList : null}
      {resultsMode === 'portal' && resultsList && menuBox
        ? createPortal(resultsList, document.body)
        : null}
    </div>
  );
};
