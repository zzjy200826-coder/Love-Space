import { useId, useRef, type ComponentType, type InputHTMLAttributes, type ReactNode } from "react";
import { useBodyScrollLock, useDialogFocusTrap } from "../hooks/useDialogFocusTrap";

type IconType = ComponentType<{ size?: number; strokeWidth?: number }>;

export function IconButton({
  label,
  icon: Icon,
  active = false,
  onClick
}: {
  label: string;
  icon: IconType;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button className={active ? "icon-button is-active" : "icon-button"} type="button" onClick={onClick}>
      <Icon size={18} />
      <span>{label}</span>
    </button>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  children
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="section-header">
      {eyebrow && <span>{eyebrow}</span>}
      <h2>{title}</h2>
      {children ? <p>{children}</p> : null}
    </header>
  );
}

export function StatTile({ value, label }: { value: string | number; label: string }) {
  return (
    <article className="stat-tile">
      <strong>{value}</strong>
      <span>{label}</span>
    </article>
  );
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="tag">{children}</span>;
}

export function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  id,
  name,
  autoComplete,
  inputMode,
  "aria-describedby": ariaDescribedBy
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: InputHTMLAttributes<HTMLInputElement>["type"];
  placeholder?: string;
  id?: string;
  name?: string;
  autoComplete?: string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
  "aria-describedby"?: string;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <label className="field" htmlFor={fieldId}>
      <span>{label}</span>
      <input
        id={fieldId}
        name={name}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-describedby={ariaDescribedBy}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  placeholder
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="field field--wide">
      <span>{label}</span>
      <textarea value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

export function SelectField({
  label,
  value,
  options,
  onChange
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Modal({
  title,
  onClose,
  children
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useDialogFocusTrap(dialogRef, { onEscape: onClose });
  useBodyScrollLock();

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <section className="modal-panel" ref={dialogRef} tabIndex={-1}>
        <header>
          <h2 id={titleId}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
