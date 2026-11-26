import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/utils/format';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
  iconOnly?: boolean;
  block?: boolean;
  tooltip?: string;
  tooltipPos?: 'top' | 'bottom' | 'right';
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading,
    icon,
    iconOnly,
    block,
    tooltip,
    tooltipPos,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'btn-pl',
        `btn-pl--${variant}`,
        size !== 'md' && `btn-pl--${size}`,
        iconOnly && 'btn-pl--icon',
        block && 'btn-pl--block',
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-tooltip={tooltip}
      data-tooltip-pos={tooltipPos}
      aria-label={iconOnly ? (rest['aria-label'] ?? tooltip) : rest['aria-label']}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden /> : icon}
      {!iconOnly && children}
    </button>
  );
});
