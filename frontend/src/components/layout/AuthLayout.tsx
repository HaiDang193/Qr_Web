import type { ReactNode } from 'react';
import { Logo } from '../ui/Logo';
import { ScanIllustration } from './ScanIllustration';
import { ThemeToggle } from './ThemeToggle';

/**
 * Login and password pages. On large screens an illustration of the product sits beside the
 * form; on phones it shrinks to a navy bar so the form comes first.
 */
export function AuthLayout({
  title,
  eyebrow,
  description,
  children,
}: {
  title: string;
  /** Short friendly line above the title, e.g. a greeting. */
  eyebrow?: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip lg:flex-row">
      <aside
        aria-label="Giới thiệu QR Care"
        className="on-brand sticky top-0 hidden h-dvh flex-[1.25] flex-col gap-6 overflow-hidden bg-brand px-12 py-10 lg:flex"
      >
        <Logo size="lg" tone="white" className="self-start" />
        <ScanIllustration className="mx-auto min-h-0 w-full max-w-xl flex-1 basis-0" />
        <div className="space-y-3">
          <p className="text-4xl xl:text-5xl leading-tight font-black text-balance">
            Một mã QR nhỏ, an tâm mỗi ngày.
          </p>
          <p className="max-w-lg text-lg text-fg-muted">
            Người bên cạnh chỉ cần quét mã trên áo để biết cách giúp và gọi cho người thân.
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="max-lg:on-brand flex items-center justify-between px-4 py-3 max-lg:bg-brand lg:justify-end lg:px-6 lg:pt-6">
          <Logo size="md" tone="white" className="lg:hidden" />
          <ThemeToggle />
        </header>
        <main className="flex flex-1 items-start justify-center px-4 pt-10 pb-10 sm:items-center sm:pt-4 lg:px-10">
          <div className="w-full max-w-md animate-page-in">
            {eyebrow && <p className="font-extrabold text-accent-strong">{eyebrow}</p>}
            <h1 className="mt-1 text-4xl leading-tight font-black text-fg">{title}</h1>
            {description && <div className="mt-2 text-fg-muted">{description}</div>}
            <div className="mt-7">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
