import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import Modal from './Modal';

const DialogContext = createContext(null);

/**
 * In-app replacements for window.confirm and window.alert.
 * confirm(message | { title, message, confirmLabel, danger }) resolves to true or false;
 * alert(message | { title, message }) resolves once the user closes it.
 */
export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);

  const open = useCallback((kind, options) => new Promise((resolve) => {
    const settings = typeof options === 'string' ? { message: options } : options;
    setDialog({ kind, resolve, ...settings });
  }), []);

  const close = (result) => {
    dialog.resolve(result);
    setDialog(null);
  };

  const value = useMemo(() => ({
    confirm: (options) => open('confirm', options),
    alert: (options) => open('alert', options),
  }), [open]);

  const isConfirm = dialog?.kind === 'confirm';
  const title = dialog?.title || (isConfirm ? 'ยืนยัน' : 'แจ้งเตือน');

  return (
    <DialogContext.Provider value={value}>
      {children}
      <Modal isOpen={Boolean(dialog)} title={title} onClose={() => close(isConfirm ? false : undefined)}>
        {dialog && (
          <div className="space-y-4 text-sm">
            <p className="whitespace-pre-line text-slate-700">{dialog.message}</p>
            <div className="flex justify-end gap-2">
              {isConfirm && (
                <button type="button" onClick={() => close(false)} className="border px-5 font-medium hover:bg-slate-50 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised">
                  ยกเลิก
                </button>
              )}
              <button
                type="button"
                autoFocus
                onClick={() => close(isConfirm ? true : undefined)}
                className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 font-semibold shadow-raised hover:brightness-110 ${isConfirm && dialog.danger !== false ? 'bg-low text-surface' : 'bg-primary text-on-primary'}`}
              >
                {isConfirm ? dialog.confirmLabel || 'ยืนยัน' : 'ตกลง'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DialogContext.Provider>
  );
}

export const useDialog = () => useContext(DialogContext);
