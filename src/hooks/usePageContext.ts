import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { derivePageContext } from '../lib/pageContext';
import type { PageContext } from '../services/askAnixiService';

/** The screen that is open right now, sent to Ayah as `context.pageContext`. */
export function usePageContext(): PageContext {
  const { pathname, search } = useLocation();
  return useMemo(() => derivePageContext(pathname, search), [pathname, search]);
}
