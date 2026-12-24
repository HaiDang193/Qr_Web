import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/**
 * The navy field at the top of a signed-in page: back link, title, actions and, when the page
 * has one, its main content (a chart, the search box). It stretches to both screen edges from
 * inside the centred page column and joins the navigation bar above it.
 */
export function PageHeader({
  title,
  description,
  back,
  media,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  back?: ReactNode;
  media?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        'on-brand relative isolate -mt-6 pt-4 pb-8 sm:-mt-8 sm:pt-6 print:hidden',
        'before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-screen before:-translate-x-1/2 before:bg-brand',
        className,
      )}
    >
      {back && <div className="mb-3">{back}</div>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        {media}
        <div className="min-w-0 flex-1 basis-64 space-y-2">
          <h1 className="text-3xl leading-tight font-black break-words sm:text-4xl">{title}</h1>
          {description && <div className="text-fg-muted">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}
