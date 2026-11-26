import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useDismiss } from '@/hooks/useOutside';
import { cn } from '@/utils/format';

// ---------------------------------------------------------------------------
// Menu: a button that opens a list of actions (role="menu").
// ---------------------------------------------------------------------------

interface MenuProps {
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu'; 'aria-controls': string }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'start' | 'end';
  direction?: 'down' | 'up';
  wide?: boolean;
  className?: string;
  menuClassName?: string;
  label?: string;
}

export function Menu({ trigger, children, align = 'start', direction = 'down', wide, className, menuClassName, label }: MenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
  }, [open]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])];
    const idx = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div className={cn('dd', className)} ref={ref}>
      {trigger({ onClick: () => setOpen((o) => !o), 'aria-expanded': open, 'aria-haspopup': 'menu', 'aria-controls': id })}
      {open && (
        <div
          id={id}
          ref={menuRef}
          role="menu"
          aria-label={label}
          className={cn(
            'dd__menu',
            align === 'end' && 'dd__menu--end',
            direction === 'up' && 'dd__menu--up',
            wide && 'dd__menu--wide',
            menuClassName,
          )}
          onKeyDown={onKeyDown}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  onSelect: () => void;
  icon?: ReactNode;
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
}
export function MenuItem({ onSelect, icon, children, danger, disabled }: MenuItemProps) {
  return (
    <button type="button" role="menuitem" className={cn('dd__item', danger && 'dd__item--danger')} onClick={onSelect} disabled={disabled}>
      {icon && (
        <span aria-hidden className="d-inline-flex">
          {icon}
        </span>
      )}
      <span className="truncate">{children}</span>
    </button>
  );
}
export const MenuDivider = () => <div className="dd__divider" role="separator" />;

// ---------------------------------------------------------------------------
// Select: custom single/multi select with keyboard support (role="listbox").
// ---------------------------------------------------------------------------

export interface Option<V extends string = string> {
  value: V;
  label: string;
  icon?: ReactNode;
  hint?: string;
}

interface BaseSelectProps<V extends string> {
  options: Option<V>[];
  placeholder?: string;
  searchable?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  compact?: boolean;
  block?: boolean;
  id?: string;
  ariaLabel?: string;
  align?: 'start' | 'end';
  className?: string;
  /** Custom trigger content (e.g. filter chip). */
  renderTrigger?: (state: { open: boolean; selected: Option<V>[] }) => ReactNode;
  triggerClassName?: string;
  emptyText?: string;
}

interface SingleProps<V extends string> extends BaseSelectProps<V> {
  multiple?: false;
  value: V | null | undefined;
  onChange: (value: V | null) => void;
  clearable?: boolean;
}
interface MultiProps<V extends string> extends BaseSelectProps<V> {
  multiple: true;
  value: V[];
  onChange: (value: V[]) => void;
  clearable?: boolean;
}

export function Select<V extends string>(props: SingleProps<V> | MultiProps<V>) {
  const {
    options,
    placeholder = 'Select…',
    searchable,
    invalid,
    disabled,
    compact,
    block = true,
    id,
    ariaLabel,
    align,
    className,
    renderTrigger,
    triggerClassName,
    emptyText,
  } = props;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);
  useDismiss(ref, open, close);

  const selectedValues = props.multiple ? props.value : props.value ? [props.value] : [];
  const selected = options.filter((o) => selectedValues.includes(o.value));
  const filtered = useMemo(
    () => (query ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase())) : options),
    [options, query],
  );

  const openList = () => {
    const i = options.findIndex((o) => selectedValues.includes(o.value));
    setActive(i >= 0 ? i : 0);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    if (searchable) searchRef.current?.focus();
    else listRef.current?.focus();
  }, [open, searchable]);

  const choose = (opt: Option<V>) => {
    if (props.multiple) {
      const next = props.value.includes(opt.value) ? props.value.filter((v) => v !== opt.value) : [...props.value, opt.value];
      props.onChange(next);
    } else {
      props.onChange(opt.value);
      close();
      triggerRef.current?.focus();
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(filtered.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter' || (e.key === ' ' && !searchable)) {
      e.preventDefault();
      const opt = filtered[active];
      if (opt) choose(opt);
    } else if (e.key === 'Tab') {
      close();
    }
  };

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const clear = () => (props.multiple ? props.onChange([]) : props.onChange(null));

  return (
    <div className={cn('dd', block && 'dd--block', className)} ref={ref}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={
          renderTrigger ? triggerClassName : cn('dd__trigger', compact && 'dd__trigger--compact', invalid && 'is-invalid', triggerClassName)
        }
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            openList();
          }
        }}
      >
        {renderTrigger ? (
          renderTrigger({ open, selected })
        ) : (
          <>
            <span className="d-flex align-items-center gap-2 min-w-0">
              {selected.length === 0 ? (
                <span className="placeholder">{placeholder}</span>
              ) : props.multiple ? (
                <span className="truncate">{selected.map((s) => s.label).join(', ')}</span>
              ) : (
                <>
                  {selected[0]!.icon && (
                    <span aria-hidden className="d-inline-flex">
                      {selected[0]!.icon}
                    </span>
                  )}
                  <span className="truncate">{selected[0]!.label}</span>
                </>
              )}
            </span>
            <ChevronDown size={14} className="text-muted flex-shrink-0" aria-hidden />
          </>
        )}
      </button>
      {open && (
        <div className={cn('dd__menu', align === 'end' && 'dd__menu--end')} onKeyDown={onKeyDown}>
          {searchable && (
            <div className="dd__search">
              <div className="input-group-pl">
                <Search size={14} className="input-group-pl__icon" aria-hidden />
                <input
                  ref={searchRef}
                  className="input-pl"
                  style={{ minHeight: 30, paddingTop: 4, paddingBottom: 4 }}
                  placeholder="Search…"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  aria-label="Search options"
                  aria-controls={listId}
                />
              </div>
            </div>
          )}
          <div
            id={listId}
            ref={listRef}
            role="listbox"
            tabIndex={-1}
            aria-multiselectable={props.multiple || undefined}
            aria-activedescendant={filtered[active] ? `${listId}-${active}` : undefined}
            style={{ outline: 'none' }}
          >
            {filtered.length === 0 && <div className="dd__empty">{emptyText ?? 'No options'}</div>}
            {filtered.map((opt, i) => {
              const isSel = selectedValues.includes(opt.value);
              return (
                <div
                  key={opt.value}
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={isSel}
                  className={cn('dd__item', i === active && 'is-active')}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(opt)}
                >
                  {opt.icon && (
                    <span aria-hidden className="d-inline-flex">
                      {opt.icon}
                    </span>
                  )}
                  <span className="truncate">{opt.label}</span>
                  {opt.hint && (
                    <span className="text-faint fs-xs ms-1 truncate" aria-hidden>
                      {opt.hint}
                    </span>
                  )}
                  {isSel && <Check size={14} className="check" aria-hidden />}
                </div>
              );
            })}
          </div>
          {props.clearable && selected.length > 0 && (
            <>
              <div className="dd__divider" />
              <button type="button" className="dd__item" onClick={() => (clear(), close())}>
                <X size={14} aria-hidden /> Clear
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
