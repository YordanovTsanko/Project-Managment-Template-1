import { AlertCircle } from 'lucide-react';
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/utils/format';

interface FieldProps {
  label?: ReactNode;
  error?: string;
  hint?: ReactNode;
  htmlFor?: string;
  className?: string;
  labelAside?: ReactNode;
  children: ReactNode;
}

export function Field({ label, error, hint, htmlFor, className, labelAside, children }: FieldProps) {
  return (
    <div className={cn('field', className)}>
      {label && (
        <div className="field__label">
          <label htmlFor={htmlFor}>{label}</label>
          {labelAside}
        </div>
      )}
      {children}
      {error ? (
        <div className="field__error" id={htmlFor ? `${htmlFor}-error` : undefined} role="alert">
          <AlertCircle size={12} aria-hidden /> {error}
        </div>
      ) : (
        hint && <div className="field__hint">{hint}</div>
      )}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  error?: string;
  hint?: ReactNode;
  labelAside?: ReactNode;
  icon?: ReactNode;
  wrapperClassName?: string;
}

/** Input with label, error and hint. Only invalid inputs receive the red border (aria-invalid). */
export const TextInput = forwardRef<HTMLInputElement, InputProps>(function TextInput(
  { label, error, hint, labelAside, icon, id, className, wrapperClassName, ...rest },
  ref,
) {
  const auto = useId();
  const inputId = id ?? auto;
  const input = (
    <input
      ref={ref}
      id={inputId}
      className={cn('input-pl', error && 'is-invalid', className)}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${inputId}-error` : undefined}
      {...rest}
    />
  );
  return (
    <Field label={label} error={error} hint={hint} htmlFor={inputId} labelAside={labelAside} className={wrapperClassName}>
      {icon ? (
        <div className="input-group-pl">
          <span className="input-group-pl__icon">{icon}</span>
          {input}
        </div>
      ) : (
        input
      )}
    </Field>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  error?: string;
  hint?: ReactNode;
  wrapperClassName?: string;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaProps>(function TextArea(
  { label, error, hint, id, className, wrapperClassName, ...rest },
  ref,
) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={inputId} className={wrapperClassName}>
      <textarea
        ref={ref}
        id={inputId}
        className={cn('input-pl input-pl--textarea', error && 'is-invalid', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        {...rest}
      />
    </Field>
  );
});

/** Dedicated error summary rendered below a form. */
export function FormErrorSummary({ errors, serverError }: { errors: Array<string | undefined>; serverError?: string | null }) {
  const list = errors.filter(Boolean) as string[];
  if (!list.length && !serverError) return null;
  return (
    <div className="form-summary" role="alert" aria-live="assertive">
      <strong>{serverError ?? 'Please fix the following:'}</strong>
      {list.length > 0 && (
        <ul>
          {list.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
