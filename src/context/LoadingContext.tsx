import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { BrandedAuthLoader } from '../components/BrandedAuthLoader';

interface LoaderState {
  visible: boolean;
  title: string;
  subtitle?: string;
}

interface LoadingContextValue {
  isLoading: boolean;
  showLoader: (title: string, subtitle?: string) => void;
  hideLoader: () => void;
}

const LoadingContext = createContext<LoadingContextValue>({
  isLoading: false,
  showLoader: () => {},
  hideLoader: () => {},
});

export function LoadingProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LoaderState>({
    visible: false,
    title: 'Please wait',
    subtitle: undefined,
  });

  const showLoader = useCallback((title: string, subtitle?: string) => {
    setState({ visible: true, title, subtitle });
  }, []);

  const hideLoader = useCallback(() => {
    setState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }, []);

  const value = useMemo<LoadingContextValue>(
    () => ({
      isLoading: state.visible,
      showLoader,
      hideLoader,
    }),
    [hideLoader, showLoader, state.visible]
  );

  return (
    <LoadingContext.Provider value={value}>
      {children}
      <BrandedAuthLoader
        visible={state.visible}
        title={state.title}
        subtitle={state.subtitle}
      />
    </LoadingContext.Provider>
  );
}

export function useLoading(): LoadingContextValue {
  return useContext(LoadingContext);
}
