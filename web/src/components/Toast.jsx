function Toast({ message, visible }) {
  if (!visible) return null;

  return (
    <div role="status" className="rise-in fixed right-6 bottom-6 z-[60] rounded-[18px] bg-insight px-4 py-3 text-sm font-medium text-insight-ink shadow-card">
      {message}
    </div>
  );
}

export default Toast;
