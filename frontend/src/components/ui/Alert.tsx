type Variant = "info" | "success" | "warning" | "error";

export default function Alert({
  variant = "info",
  title,
  children,
  onDismiss,
}: {
  variant?: Variant;
  title?: string;
  children: React.ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div className={`alert alert--${variant}`} role="alert">
      <div className="alert__content">
        {title && <strong className="alert__title">{title}</strong>}
        <div className="alert__body">{children}</div>
      </div>
      {onDismiss && (
        <button type="button" className="alert__dismiss" onClick={onDismiss} aria-label="Dismiss">
          ×
        </button>
      )}
    </div>
  );
}
