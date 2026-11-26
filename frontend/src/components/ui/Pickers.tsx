import { ImageUp, Trash2, X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { useUploadsEnabled } from '@/hooks/useUploadsEnabled';
import { COLORS } from '@/utils/constants';
import { Button } from './Button';

export function ColorPicker({ value, onChange, label = 'Color' }: { value: string; onChange: (c: string) => void; label?: string }) {
  return (
    <div className="color-swatches" role="group" aria-label={label}>
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          style={{ ['--c' as string]: c }}
          aria-pressed={value === c}
          aria-label={`Color ${c}`}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  );
}

/**
 * File picker that is honest about configuration: when Cloudinary is not
 * configured on the server the control is disabled and explains why.
 */
export function ImageUploadButton({
  onFile,
  onRemove,
  hasImage,
  loading,
  label = 'Upload image',
  accept = 'image/png,image/jpeg,image/webp,image/gif',
  maxMb = 2,
}: {
  onFile: (f: File) => void;
  onRemove?: () => void;
  hasImage?: boolean;
  loading?: boolean;
  label?: string;
  accept?: string;
  maxMb?: number;
}) {
  const enabled = useUploadsEnabled();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <div className="d-flex flex-wrap gap-2 align-items-center">
        <span data-tooltip={enabled ? undefined : 'Uploads are disabled: Cloudinary is not configured on the server'}>
          <Button icon={<ImageUp size={15} />} onClick={() => input.current?.click()} disabled={!enabled} loading={loading}>
            {label}
          </Button>
        </span>
        {hasImage && onRemove && (
          <Button variant="danger-ghost" icon={<Trash2 size={15} />} onClick={onRemove} disabled={loading}>
            Remove
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          if (f.size > maxMb * 1024 * 1024) return setError(`File is too large (max ${maxMb} MB)`);
          setError(null);
          onFile(f);
        }}
      />
      {error && <div className="field__error">{error}</div>}
      {!enabled && <div className="field__hint">Uploads are unavailable until Cloudinary credentials are configured on the server.</div>}
    </div>
  );
}

/** Free-form label entry: Enter or comma adds, Backspace removes the last label. */
export function LabelInput({
  value,
  onChange,
  id,
  invalid,
  max = 10,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  id?: string;
  invalid?: boolean;
  max?: number;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim().toLowerCase().slice(0, 30);
    if (v && !value.includes(v) && value.length < max) onChange([...value, v]);
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add();
    } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
  };
  return (
    <div
      className={`input-pl d-flex flex-wrap gap-1 align-items-center ${invalid ? 'is-invalid' : ''}`}
      style={{ minHeight: 36, paddingBlock: 4 }}
    >
      {value.map((l) => (
        <span key={l} className="label-chip">
          {l}
          <button type="button" aria-label={`Remove label ${l}`} onClick={() => onChange(value.filter((x) => x !== l))}>
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        id={id}
        className="border-0 bg-transparent flex-grow-1"
        style={{ minWidth: 100, outline: 'none', color: 'inherit' }}
        placeholder={value.length ? '' : 'Type a label and press Enter'}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={add}
        aria-label="Add label"
        disabled={value.length >= max}
      />
    </div>
  );
}
