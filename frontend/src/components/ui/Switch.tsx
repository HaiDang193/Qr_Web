import { cn } from '../../lib/cn';

/** An on/off switch named by the element with id `labelledBy`. */
export function Switch({
  checked,
  labelledBy,
  describedBy,
  disabled,
  onClick,
}: {
  checked: boolean;
  labelledBy: string;
  describedBy?: string | undefined;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'relative h-10 w-[4.25rem] shrink-0 rounded-full transition-colors disabled:opacity-60',
        checked ? 'bg-accent-strong' : 'bg-fg-muted',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-1 left-1 size-8 rounded-full bg-white shadow transition-transform duration-300 ease-[cubic-bezier(0.3,1.4,0.5,1)]',
          checked && 'translate-x-7',
        )}
      />
    </button>
  );
}
