import { useCallback, useEffect, useRef, useState } from 'react';

export interface PincodeLookupResult {
  city: string;
  state: string;
}

export type PincodeLookupStatus = 'idle' | 'loading' | 'success' | 'not_found' | 'error';

export function sanitizePincode(raw: string): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 6);
}

interface PostalPostOffice {
  District?: string;
  Block?: string;
  Name?: string;
  State?: string;
}

interface PostalApiEntry {
  Status?: string;
  PostOffice?: PostalPostOffice[] | null;
}

export async function lookupIndianPincode(
  pincode: string,
  signal?: AbortSignal,
  timeoutMs = 6000
): Promise<{ status: 'success'; result: PincodeLookupResult } | { status: 'not_found' } | { status: 'error' }> {
  const clean = sanitizePincode(pincode);
  if (clean.length !== 6) {
    return { status: 'not_found' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      return { status: 'error' };
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${encodeURIComponent(clean)}`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { status: 'error' };
    }
    const json = (await res.json()) as PostalApiEntry[] | unknown;
    const entry = Array.isArray(json) ? (json[0] as PostalApiEntry | undefined) : undefined;
    if (entry?.Status === 'Success' && Array.isArray(entry.PostOffice) && entry.PostOffice.length > 0) {
      const first = entry.PostOffice[0];
      const city = String(first?.District || first?.Block || first?.Name || '').trim();
      const state = String(first?.State || '').trim();
      if (city || state) {
        return { status: 'success', result: { city, state } };
      }
    }
    return { status: 'not_found' };
  } catch {
    return { status: 'error' };
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function usePincodeLookup(onResolved?: (result: PincodeLookupResult) => void) {
  const [status, setStatus] = useState<PincodeLookupStatus>('idle');
  const [resolvedLabel, setResolvedLabel] = useState('');
  const lastQueriedRef = useRef<string>('');
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const onResolvedRef = useRef(onResolved);

  useEffect(() => {
    onResolvedRef.current = onResolved;
  }, [onResolved]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    lastQueriedRef.current = '';
    setStatus('idle');
    setResolvedLabel('');
  }, []);

  const triggerLookup = useCallback(async (rawPincode: string) => {
    const clean = sanitizePincode(rawPincode);
    if (clean.length < 6) {
      requestIdRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      lastQueriedRef.current = '';
      setStatus('idle');
      setResolvedLabel('');
      return;
    }

    if (lastQueriedRef.current === clean) {
      return;
    }

    requestIdRef.current += 1;
    const reqId = requestIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastQueriedRef.current = clean;

    setStatus('loading');
    setResolvedLabel('');

    const outcome = await lookupIndianPincode(clean, controller.signal, 6000);
    if (reqId !== requestIdRef.current || controller.signal.aborted) {
      return;
    }

    if (outcome.status === 'success') {
      const label = [outcome.result.city, outcome.result.state].filter(Boolean).join(', ');
      setStatus('success');
      setResolvedLabel(label);
      onResolvedRef.current?.(outcome.result);
    } else if (outcome.status === 'not_found') {
      setStatus('not_found');
      setResolvedLabel('');
    } else {
      // Allow retrying the same pincode later if network failed
      lastQueriedRef.current = '';
      setStatus('error');
      setResolvedLabel('');
    }
  }, []);

  return {
    status,
    loading: status === 'loading',
    resolvedLabel,
    triggerLookup,
    reset,
  };
}
