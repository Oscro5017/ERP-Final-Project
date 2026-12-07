import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

function Modal({ isOpen, title, onClose, children, wide = false }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Rendered on <body> so it covers the screen even when a parent is animating with a transform.
  return createPortal(
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6">
      <div role="dialog" aria-modal="true" aria-label={title} className={`modal-panel flex max-h-full w-full flex-col ${wide ? 'max-w-3xl' : 'max-w-lg'} rounded-card border border-line bg-surface text-ink shadow-nav`}>
        <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3 sm:px-6">
          <h3 className="m-0 font-display text-xl font-bold">{title}</h3>
          <button type="button" onClick={onClose} aria-label="ปิด" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-track hover:text-ink">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-5 sm:px-6 sm:pb-6">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default Modal;
