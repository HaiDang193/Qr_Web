import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

const TONES = {
  default: 'border-border bg-surface',
  tint: 'border-transparent bg-surface-muted',
  danger: 'border-transparent bg-danger-soft',
} as const;

interface CardProps extends ComponentProps<'div'> {
  tone?: keyof typeof TONES;
}

export function Card({ className, tone = 'default', ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-3xl border p-5 transition-colors duration-300 sm:p-6',
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
