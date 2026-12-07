import { createPortal } from 'react-dom';

function Toast({ message, visible }) {
  if (!visible) return null;

  // On <body>, so a parent's transform cannot move it off the screen corner.
  return createPortal(
    <div role="status" className="rise-in fixed right-6 bottom-6 z-[60] rounded-[18px] bg-insight px-4 py-3 text-sm font-medium text-insight-ink shadow-card">
      {message}
    </div>,
    document.body,
  );
}

export default Toast;
