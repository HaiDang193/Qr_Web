import { QR_TOKEN_PATTERN, type PublicProfile } from '@qrcare/shared';
import { useQuery } from '@tanstack/react-query';
import {
  Lock,
  MapPin,
  Phone,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Siren,
  WifiOff,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { getApiError } from '../../api/client';
import { fetchPublicQr, recordFamilyCall } from '../../api/public';
import { Button } from '../../components/ui/Button';
import { Logo } from '../../components/ui/Logo';
import { EmergencyLocationAction } from '../../features/emergency/EmergencyLocationAction';
import { MedicalIcon } from '../../features/medical-content/icon-map';
import { useMedicalConditions } from '../../features/medical-content/medical-content.storage';
import { LanguageSwitch } from '../../features/public-i18n/LanguageSwitch';
import { bloodGroupLabel, type PublicStrings } from '../../features/public-i18n/strings';
import { usePublicLang } from '../../features/public-i18n/use-public-lang';
import { cn } from '../../lib/cn';
import { formatDate, formatMeasurement, formatPhone } from '../../lib/format';
import { usePageTitle } from '../../lib/use-page-title';

/**
 * The page a passer-by sees after scanning a shirt. Deliberately minimal: no login link, no
 * navigation, no search — only the owner's permitted information, readable at a glance on a
 * phone, in Vietnamese or English.
 */
export function PublicQrPage() {
  const { lang, t, setLang } = usePublicLang();
  // A generic title: the owner's name should not end up in browser history titles.
  usePageTitle(t.pageTitle);
  const { token = '' } = useParams();
  const validFormat = QR_TOKEN_PATTERN.test(token);

  const query = useQuery({
    queryKey: ['public-qr', token],
    queryFn: () => fetchPublicQr(token),
    enabled: validFormat,
    retry: (count, error) => !getApiError(error) && count < 2,
  });

  let content: ReactNode;
  if (!validFormat || getApiError(query.error)?.code === 'QR_NOT_FOUND') {
    content = <Unavailable t={t} />;
  } else if (query.error) {
    content = <NetworkProblem t={t} onRetry={() => void query.refetch()} />;
  } else if (query.isPending) {
    content = <ProfileSkeleton t={t} />;
  } else if (query.data.paused || !query.data.profile) {
    content = <PausedNotice t={t} />;
  } else {
    content = <ProfileCard t={t} token={token} profile={query.data.profile} />;
  }

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-bg">
      <header className="on-brand bg-brand">
        <div className="mx-auto flex w-full max-w-md items-center justify-between px-4 pt-4 pb-2">
          <Logo size="md" tone="white" />
          <LanguageSwitch lang={lang} onChange={setLang} label={t.languageGroup} />
        </div>
      </header>
      <main className="flex-1 px-4 pb-10">{content}</main>
    </div>
  );
}

/** Staggers the blocks of the page so they appear one after another. */
function rise(step: number): string {
  return cn(
    'animate-rise',
    [
      '',
      '[animation-delay:80ms]',
      '[animation-delay:160ms]',
      '[animation-delay:240ms]',
      '[animation-delay:320ms]',
      '[animation-delay:400ms]',
    ][step],
  );
}

function ProfileCard({
  t,
  token,
  profile,
}: {
  t: PublicStrings;
  token: string;
  profile: PublicProfile;
}) {
  const { conditions } = useMedicalConditions();
  const condition = conditions.find((item) => item.id === profile.publicConditionId);
  // Only one record per visit, however many call buttons are tapped.
  const [callRecorded, setCallRecorded] = useState(false);
  const onFamilyCall = () => {
    if (callRecorded) return;
    setCallRecorded(true);
    recordFamilyCall(token);
  };

  const facts: { label: string; value: string | null }[] = [
    { label: t.age, value: profile.age === null ? null : t.ageValue(profile.age) },
    { label: t.weight, value: formatMeasurement(profile.weightKg, 'kg') },
    { label: t.height, value: formatMeasurement(profile.heightCm, 'cm') },
    { label: t.gender, value: profile.gender && t.gendersLabel[profile.gender] },
    { label: t.dateOfBirth, value: profile.dateOfBirth && formatDate(profile.dateOfBirth) },
  ].filter((fact) => fact.value);
  const { bloodGroup } = profile;
  const hasDetails = bloodGroup !== null || facts.length > 0 || profile.address !== null;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <article
        aria-labelledby="owner-name"
        className="on-brand relative isolate px-2 pb-8 text-center"
      >
        {/* The navy field reaches both screen edges and ends in a soft curve. */}
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-1/2 -z-10 w-screen -translate-x-1/2 rounded-b-[2.75rem] bg-brand"
        />
        <div className="flex flex-col items-center gap-1 pt-3">
          <div className="relative size-40 animate-roll-in">
            <Wheel />
            <PublicAvatar t={t} src={profile.avatarUrl} name={profile.fullName} />
          </div>
          <p className="mt-3 font-bold text-accent-strong">{t.greeting}</p>
          <h1 id="owner-name" className="text-4xl leading-tight font-black break-words">
            {profile.fullName}
          </h1>
          <p className="max-w-xs text-fg-muted">{t.intro}</p>
        </div>
      </article>

      {condition && (
        <section
          aria-label={t.condition}
          className={cn(
            'flex items-start gap-3 rounded-3xl bg-highlight p-4 text-highlight-fg',
            rise(1),
          )}
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-highlight-fg/10">
            <MedicalIcon name={condition.icon} className="size-6" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-bold">{t.condition}</p>
            <p lang="vi" className="text-xl leading-tight font-black">
              {condition.name}
            </p>
            <span className="inline-block rounded-full bg-emergency px-2.5 py-0.5 text-xs font-extrabold text-white">
              {t.severity[condition.severity] ?? t.severity.low}
            </span>
          </div>
        </section>
      )}

      <div className={cn('space-y-3', rise(2))}>
        <a
          href={`tel:${profile.familyPhone}`}
          onClick={onFamilyCall}
          className="flex min-h-18 items-center gap-4 rounded-3xl bg-call px-5 py-3 text-ink transition-[background-color,transform] hover:bg-call-hover active:scale-[0.98]"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink/10">
            <Phone aria-hidden="true" className="size-5" />
          </span>
          <span className="flex flex-col">
            <span className="text-xl font-black">{t.callFamily}</span>
            <span className="font-bold">{formatPhone(profile.familyPhone)}</span>
          </span>
        </a>
        <EmergencyCall t={t} pulse />
      </div>

      <div className={rise(3)}>
        <EmergencyLocationAction
          fullName={profile.fullName}
          familyPhone={profile.familyPhone}
          publicConditionId={profile.publicConditionId}
          mode="public"
          strings={t}
          onFamilyCall={onFamilyCall}
        />
      </div>

      {hasDetails && (
        <section aria-labelledby="about-me" className={cn('pt-3', rise(4))}>
          <h2 id="about-me" className="mb-3 text-2xl font-black">
            {t.aboutMe}
          </h2>
          <dl className={cn('grid items-stretch gap-x-5', bloodGroup && 'grid-cols-[7.5rem_1fr]')}>
            {bloodGroup && (
              <div className="row-span-5 flex flex-col items-center justify-center rounded-3xl bg-danger-soft p-2 text-center text-danger-soft-fg">
                <dt className="text-sm font-extrabold">{t.bloodGroup}</dt>
                <dd
                  className={cn(
                    'leading-tight font-black',
                    bloodGroup === 'UNKNOWN' ? 'text-xl' : 'text-5xl',
                  )}
                >
                  {bloodGroupLabel(bloodGroup, t)}
                </dd>
              </div>
            )}
            {facts.map(({ label, value }) => (
              <div
                key={label}
                className={cn(
                  'flex items-baseline justify-between gap-3 border-b border-border py-2',
                  bloodGroup && 'col-start-2',
                )}
              >
                <dt className="text-fg-muted">{label}</dt>
                <dd className="text-right font-extrabold">{value}</dd>
              </div>
            ))}
            {profile.address && (
              <div
                className={cn('mt-3 rounded-3xl bg-surface-muted p-4', bloodGroup && 'col-span-2')}
              >
                <dt className="flex items-center gap-1.5 text-sm font-bold text-fg-muted">
                  <MapPin aria-hidden="true" className="size-4 text-accent-strong" />
                  {t.address}
                </dt>
                <dd className="mt-1 text-lg font-extrabold break-words">{profile.address}</dd>
              </div>
            )}
          </dl>
        </section>
      )}

      <div className={cn('flex items-start gap-3 pt-2', rise(5))}>
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent-strong" />
        <p className="text-sm text-fg-muted">{t.privacy}</p>
      </div>
      <p className="text-center text-sm text-fg-muted">
        {t.protectedBy} <strong className="text-fg">QR Care</strong> · Anmove
      </p>
    </div>
  );
}

/** The ring around the photo: the wheel from the Anmove logo, with a tick every 30 degrees. */
function Wheel() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 160 160"
      fill="none"
      strokeWidth="9"
      className="absolute inset-0 animate-wheel"
    >
      <circle cx="80" cy="80" r="75" stroke="var(--color-call)" />
      <circle cx="80" cy="80" r="75" stroke="#ffffff" strokeDasharray="4 35.27" />
    </svg>
  );
}

/** Same initial-letter fallback as the app avatar, with the visitor's language. */
function PublicAvatar({ t, src, name }: { t: PublicStrings; src: string | null; name: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const base = 'absolute inset-4 size-32 rounded-full';
  if (src && failed !== src) {
    return (
      <img
        src={src}
        alt={t.avatarAlt(name)}
        className={cn(base, 'bg-surface-muted object-cover')}
        onError={() => setFailed(src)}
      />
    );
  }
  const words = name.trim().split(/\s+/);
  const initial = (words[words.length - 1] ?? '').charAt(0).toUpperCase() || '?';
  return (
    <div
      role="img"
      aria-label={t.noAvatar(name)}
      className={cn(
        base,
        'flex items-center justify-center bg-[#d2efec] text-6xl font-black text-ink',
      )}
    >
      <span aria-hidden="true">{initial}</span>
    </div>
  );
}

function EmergencyCall({ t, pulse = false }: { t: PublicStrings; pulse?: boolean }) {
  return (
    <a
      href="tel:115"
      className={cn(
        'flex min-h-18 items-center gap-4 rounded-3xl bg-emergency px-5 py-3 text-white transition-[background-color,transform] hover:bg-emergency-hover active:scale-[0.98]',
        pulse && 'animate-sos-ring',
      )}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/20">
        <Siren aria-hidden="true" className="size-5" />
      </span>
      <span className="flex flex-col">
        <span className="text-xl font-black">{t.call115}</span>
        <span className="font-bold">{t.call115Hint}</span>
      </span>
    </a>
  );
}

function PausedNotice({ t }: { t: PublicStrings }) {
  return (
    <div
      role="alert"
      className="mx-auto mt-10 flex max-w-md animate-rise flex-col items-center gap-3 text-center"
    >
      <span className="flex size-20 items-center justify-center rounded-full bg-primary-soft text-primary-soft-fg">
        <Lock aria-hidden="true" className="size-9" />
      </span>
      <h1 className="mt-1 text-2xl font-black">{t.pausedTitle}</h1>
      <p className="text-fg-muted">{t.pausedBody}</p>
      <div className="mt-2 w-full space-y-3 text-left">
        <EmergencyCall t={t} pulse />
        <a
          href="tel:113"
          className="flex min-h-16 items-center gap-4 rounded-3xl bg-primary px-5 py-3 text-primary-fg transition-colors hover:bg-primary-hover"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15">
            <ShieldAlert aria-hidden="true" className="size-5" />
          </span>
          <span className="flex flex-col">
            <span className="text-lg font-extrabold">{t.call113}</span>
            <span className="font-semibold opacity-90">{t.call113Hint}</span>
          </span>
        </a>
      </div>
    </div>
  );
}

function Unavailable({ t }: { t: PublicStrings }) {
  return (
    <div
      role="alert"
      className="mx-auto mt-12 flex max-w-md animate-rise flex-col items-center gap-4 text-center"
    >
      <span className="flex size-16 items-center justify-center rounded-full bg-surface-muted text-fg-muted">
        <QrCode aria-hidden="true" className="size-8" />
      </span>
      <h1 className="text-xl font-extrabold">{t.unavailableTitle}</h1>
      <p className="text-fg-muted">{t.unavailableBody}</p>
      <EmergencyNumbers t={t} />
    </div>
  );
}

function NetworkProblem({ t, onRetry }: { t: PublicStrings; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="mx-auto mt-12 flex max-w-md animate-rise flex-col items-center gap-4 text-center"
    >
      <WifiOff aria-hidden="true" className="size-10 text-fg-muted" />
      <h1 className="text-xl font-extrabold">{t.networkTitle}</h1>
      <p className="text-fg-muted">{t.networkBody}</p>
      <Button onClick={onRetry} size="lg">
        {t.retry}
      </Button>
      <EmergencyNumbers t={t} />
    </div>
  );
}

/** Shown whenever the profile cannot be displayed, so someone trying to help is not stuck. */
function EmergencyNumbers({ t }: { t: PublicStrings }) {
  return (
    <div className="flex w-full items-start gap-3 rounded-2xl bg-warning-soft p-4 text-left text-warning-soft-fg">
      <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <p className="text-sm">
        {t.emergencyHint}{' '}
        <a href="tel:115" className="font-extrabold underline">
          115
        </a>{' '}
        ({t.ambulance}) {t.or}{' '}
        <a href="tel:113" className="font-extrabold underline">
          113
        </a>{' '}
        ({t.police}).
      </p>
    </div>
  );
}

function ProfileSkeleton({ t }: { t: PublicStrings }) {
  return (
    <div role="status" aria-label={t.loading} className="mx-auto max-w-md space-y-4">
      <div className="relative isolate flex flex-col items-center gap-4 pt-3 pb-8">
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-1/2 -z-10 w-screen -translate-x-1/2 rounded-b-[2.75rem] bg-brand"
        />
        <div className="size-40 animate-pulse rounded-full bg-white/20" />
        <div className="h-8 w-52 animate-pulse rounded-full bg-white/20" />
      </div>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="h-18 animate-pulse rounded-3xl bg-surface-muted" />
      ))}
    </div>
  );
}
