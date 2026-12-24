import { cn } from '../../lib/cn';
import { LANGS, type Lang } from './strings';

export function LanguageSwitch({
  lang,
  onChange,
  label,
}: {
  lang: Lang;
  onChange: (lang: Lang) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-full border-2 border-border p-0.5"
    >
      {LANGS.map(({ value, label: short, name }) => (
        <button
          key={value}
          type="button"
          lang={value}
          aria-label={name}
          aria-pressed={lang === value}
          onClick={() => onChange(value)}
          className={cn(
            'h-9 min-w-12 rounded-full px-3 text-sm font-black transition-colors',
            lang === value ? 'bg-primary text-primary-fg' : 'text-primary hover:bg-surface-muted',
          )}
        >
          {short}
        </button>
      ))}
    </div>
  );
}
