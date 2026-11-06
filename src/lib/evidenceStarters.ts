import { BeakerIcon, HeartIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import type React from 'react';

export type EvidenceStarter = {
  id: string;
  title: string;
  question: string;
  Icon: React.ComponentType<{ className?: string }>;
};

export const EVIDENCE_STARTERS: EvidenceStarter[] = [
  {
    id: 'htn-ckd',
    title: 'HTN with CKD',
    question: 'First-line hypertension treatment in a 58-year-old with CKD stage 3 (South African guidelines)',
    Icon: HeartIcon,
  },
  {
    id: 'metformin-egfr',
    title: 'Metformin & eGFR',
    question: 'Metformin dose adjustment when eGFR is 35 — what do SA and international guidelines recommend?',
    Icon: BeakerIcon,
  },
  {
    id: 'statin-t2dm',
    title: 'Statins in diabetes',
    question: 'When to start a statin in type 2 diabetes per South African Standard Treatment Guidelines',
    Icon: ShieldCheckIcon,
  },
];

export const EVIDENCE_COMPOSER_PHRASES = [
  'Ask about doses, guidelines, or interactions…',
  'First-line HTN with CKD stage 3…',
  'Metformin dose when eGFR is 35…',
  'When to start a statin in type 2 diabetes…',
];
