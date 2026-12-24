import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface DescriptionItem {
  label: string;
  /** Small extra shown beside the label, e.g. a badge. */
  note?: ReactNode;
  value: ReactNode;
  wide?: boolean;
}

/** Label/value grid for read-only record details. Empty values show a muted dash. */
export function DescriptionList({ items }: { items: DescriptionItem[] }) {
  return (
    <dl className="grid gap-x-8 sm:grid-cols-2">
      {items.map(({ label, note, value, wide }) => (
        <div key={label} className={cn('border-b border-border py-3', wide && 'sm:col-span-2')}>
          <dt className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
            {label}
            {note}
          </dt>
          <dd className="mt-0.5 font-extrabold break-words">
            {value === null || value === undefined || value === '' ? (
              <span className="font-normal text-fg-muted">—</span>
            ) : (
              value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
