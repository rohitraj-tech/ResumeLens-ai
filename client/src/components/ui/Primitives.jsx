import { useEffect, useId, useRef } from 'react';

export function Card({ children, className = '' }) {
  return <div className={`panel ${className}`}>{children}</div>;
}
export function Table({ children, label }) {
  return (
    <div className="table-wrap">
      <table aria-label={label}>{children}</table>
    </div>
  );
}
export function Field({ label, id, error, 'aria-describedby': describedBy, ...props }) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const description =
    [describedBy, error ? `${fieldId}-error` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      <input id={fieldId} aria-invalid={Boolean(error)} aria-describedby={description} {...props} />
      {error && (
        <span id={`${fieldId}-error`} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
export function Skeleton({ label = 'Loading' }) {
  return <div className="skeleton" role="status" aria-label={label} />;
}
export function EmptyState({ title, children }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}
export function ErrorState({ children }) {
  return (
    <div className="error-state" role="alert">
      {children}
    </div>
  );
}
export function Toast({ children }) {
  return (
    <div className="toast" role="status">
      {children}
    </div>
  );
}
export function Dialog({ open, onClose, title, children }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={() => {
        if (open) onClose();
      }}
      aria-labelledby={titleId}
    >
      <div className="dialog-content">
        <h2 id={titleId}>{title}</h2>
        {children}
        <button type="button" className="button secondary" onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
