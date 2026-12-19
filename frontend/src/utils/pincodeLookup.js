import { useCallback, useEffect, useRef, useState } from 'react';

export function sanitizePincode(raw) {
  return String(raw || '').replace(/\D/g, '').slice(0, 6);
}

export async function lookupIndianPincode(pincode, signal, timeoutMs = 6000) {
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
    const json = await res.json();
    const entry = Array.isArray(json) ? json[0] : undefined;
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

export function usePincodeLookup(onResolved) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'not_found' | 'error'
  const [resolvedLabel, setResolvedLabel] = useState('');
  const lastQueriedRef = useRef('');
  const abortRef = useRef(null);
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

  const triggerLookup = useCallback(async (rawPincode) => {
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
      if (onResolvedRef.current) onResolvedRef.current(outcome.result);
    } else if (outcome.status === 'not_found') {
      setStatus('not_found');
      setResolvedLabel('');
    } else {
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
