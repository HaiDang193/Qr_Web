import { isFieldHidden, type CustomerProfileView, type HideableField } from '@qrcare/shared';
import { Phone, Siren } from 'lucide-react';
import { avatarUrls } from '../../api/customers';
import { useMedicalConditions } from '../medical-content/medical-content.storage';
import { PUBLIC_STRINGS } from '../public-i18n/strings';

/**
 * A phone-shaped picture of the first screen a scanner sees, following the owner's switches.
 * Purely visual: the same information is available as text elsewhere on the profile page.
 */
export function PublicPreview({
  profile,
  paused,
  hiddenFields,
}: {
  profile: CustomerProfileView;
  paused: boolean;
  hiddenFields: HideableField[];
}) {
  const { conditions } = useMedicalConditions();
  const condition = isFieldHidden(hiddenFields, 'publicConditionId')
    ? undefined
    : conditions.find((item) => item.id === profile.publicConditionId);
  const initial = (profile.fullName.trim().split(/\s+/).pop() ?? '').charAt(0).toUpperCase();

  return (
    <figure className="mx-auto w-full max-w-72">
      <div
        aria-hidden="true"
        className="min-h-[30rem] overflow-hidden rounded-[2.5rem] border-[10px] border-ink bg-bg"
      >
        {paused ? (
          <div key="paused" className="animate-pop-in space-y-3 px-4 pt-28 text-center">
            <p className="text-xl leading-tight font-black">{PUBLIC_STRINGS.vi.pausedTitle}</p>
            <PreviewCall className="bg-emergency text-white" label="115" hint="Cấp cứu y tế" />
            <PreviewCall className="bg-brand text-white" label="113" hint="Công an" />
          </div>
        ) : (
          <div key="sharing" className="animate-pop-in">
            <div className="on-brand rounded-b-[2rem] bg-brand px-4 pt-6 pb-5 text-center">
              {profile.avatarVersion && !isFieldHidden(hiddenFields, 'avatar') ? (
                <img
                  src={avatarUrls.own(profile.avatarVersion)}
                  alt=""
                  className="mx-auto size-24 rounded-full border-[6px] border-call object-cover"
                />
              ) : (
                <span className="mx-auto flex size-24 items-center justify-center rounded-full border-[6px] border-call bg-[#d2efec] text-4xl font-black text-ink">
                  {initial}
                </span>
              )}
              <p className="mt-2 text-xl leading-tight font-black break-words">
                {profile.fullName}
              </p>
            </div>
            <div className="space-y-2.5 p-3.5">
              {condition && (
                <p className="rounded-2xl bg-highlight px-3.5 py-2.5 font-black text-highlight-fg">
                  {condition.name}
                </p>
              )}
              <PreviewCall
                className="bg-call text-ink"
                label="Gọi người nhà"
                hint="Bấm là gọi ngay"
                icon={<Phone className="size-5" />}
              />
              <PreviewCall
                className="bg-emergency text-white"
                label="Gọi 115"
                hint="Cấp cứu y tế"
                icon={<Siren className="size-5" />}
              />
            </div>
          </div>
        )}
      </div>
      <figcaption className="mt-3 text-center text-sm text-fg-muted">
        Phần đầu trang mà người quét mã đang thấy
      </figcaption>
    </figure>
  );
}

function PreviewCall({
  className,
  label,
  hint,
  icon,
}: {
  className: string;
  label: string;
  hint: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl px-4 py-2.5 text-left ${className}`}>
      {icon}
      <span className="leading-tight">
        <span className="block font-black">{label}</span>
        <span className="text-sm font-bold">{hint}</span>
      </span>
    </div>
  );
}
