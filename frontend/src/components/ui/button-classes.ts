import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-fg hover:bg-primary-hover',
  secondary: 'border-2 border-border bg-surface text-fg hover:border-accent',
  ghost: 'text-fg hover:bg-surface-muted',
  danger: 'bg-danger text-white hover:opacity-90 dark:text-bg',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-11 rounded-full px-4 text-sm',
  md: 'h-12 rounded-full px-5 text-base',
  lg: 'h-14 rounded-full px-6 text-lg',
};

/** Button styling, also used for links that should look like buttons. */
export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  fullWidth = false,
): string {
  return cn(
    'inline-flex items-center justify-center gap-2 font-bold transition-[color,background-color,border-color,transform] active:scale-[0.97]',
    'disabled:cursor-not-allowed disabled:opacity-60',
    VARIANTS[variant],
    SIZES[size],
    fullWidth && 'w-full',
  );
}
