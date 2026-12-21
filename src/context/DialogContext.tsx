import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppDialogModal, type DialogConfig } from '../components/AppDialogModal';

interface DialogContextValue {
  showDialog: (config: DialogConfig) => void;
  hideDialog: () => void;
}

const DialogContext = createContext<DialogContextValue>({
  showDialog: () => {},
  hideDialog: () => {},
});

let globalShowDialogRef: ((config: DialogConfig) => void) | null = null;

/**
 * Imperative trigger so non-React modules or root providers (e.g. AuthContext 401 handler)
 * can display the branded AppDialogModal without using native Alert.alert.
 */
export function showGlobalDialog(config: DialogConfig) {
  if (globalShowDialogRef) {
    globalShowDialogRef(config);
  }
}

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [dialogConfig, setDialogConfig] = useState<DialogConfig | null>(null);
  const [visible, setVisible] = useState(false);

  const showDialog = useCallback((config: DialogConfig) => {
    setDialogConfig(config);
    setVisible(true);
  }, []);

  const hideDialog = useCallback(() => {
    setVisible(false);
  }, []);

  useEffect(() => {
    globalShowDialogRef = showDialog;
    return () => {
      if (globalShowDialogRef === showDialog) {
        globalShowDialogRef = null;
      }
    };
  }, [showDialog]);

  return (
    <DialogContext.Provider value={{ showDialog, hideDialog }}>
      {children}
      <AppDialogModal visible={visible} config={dialogConfig} onClose={hideDialog} />
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogContextValue {
  return useContext(DialogContext);
}
