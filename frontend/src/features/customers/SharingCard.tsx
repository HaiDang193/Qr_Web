import type { OwnProfile, SharingResumeHours, SharingState } from '@qrcare/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { updateOwnSharing } from '../../api/customers';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { Switch } from '../../components/ui/Switch';
import { cn } from '../../lib/cn';
import { errorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/format';
import { customerKeys } from './query-keys';

type ResumeChoice = SharingResumeHours | null;

const RESUME_CHOICES: { value: ResumeChoice; label: string }[] = [
  { value: null, label: 'Không tự bật' },
  { value: 24, label: '24 giờ' },
  { value: 168, label: '7 ngày' },
];

/**
 * Lets the owner hide their public QR page, e.g. after losing a shirt. While hidden, anyone
 * scanning sees only the emergency numbers.
 */
export function SharingCard({ sharing }: { sharing: SharingState }) {
  const queryClient = useQueryClient();
  const titleId = useId();
  const [resumeAfter, setResumeAfter] = useState<ResumeChoice>(null);
  const mutation = useMutation({
    mutationFn: updateOwnSharing,
    onSuccess: (next) => {
      queryClient.setQueryData<OwnProfile>(customerKeys.ownProfile, (old) =>
        old ? { ...old, sharing: next } : old,
      );
    },
  });
  const sharingOn = !sharing.paused;

  return (
    <Card tone={sharingOn ? 'tint' : 'danger'} className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 id={titleId} className="text-xl font-black">
            Chia sẻ thông tin qua mã QR
          </h2>
          <p
            className={cn(
              'mt-0.5 flex items-center gap-2 font-bold',
              sharingOn ? 'text-accent-strong' : 'text-danger',
            )}
          >
            <span
              aria-hidden="true"
              className={cn('size-2.5 rounded-full', sharingOn ? 'bg-accent' : 'bg-danger')}
            />
            {sharingOn ? 'Đang bật' : 'Đang tạm ẩn'}
          </p>
        </div>
        <Switch
          checked={sharingOn}
          labelledBy={titleId}
          disabled={mutation.isPending}
          onClick={() =>
            mutation.mutate({
              paused: sharingOn,
              resumeAfterHours: sharingOn ? resumeAfter : null,
            })
          }
        />
      </div>

      <p className="text-sm text-fg-muted">
        {sharingOn
          ? 'Người quét mã trên áo sẽ thấy thông tin bạn chia sẻ. Hãy tắt khi làm mất áo: người quét chỉ còn thấy số 115 và 113.'
          : sharing.pausedUntil
            ? `Người quét hiện chỉ thấy số khẩn cấp. Tự bật lại lúc ${formatDateTime(sharing.pausedUntil)}.`
            : 'Người quét hiện chỉ thấy số khẩn cấp. Bật công tắc để chia sẻ lại.'}
      </p>

      {sharingOn && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-bold text-fg-muted">Khi tắt, tự bật lại sau</legend>
          <div className="grid grid-cols-3 gap-2">
            {RESUME_CHOICES.map(({ value, label }) => (
              <button
                key={label}
                type="button"
                aria-pressed={resumeAfter === value}
                onClick={() => setResumeAfter(value)}
                className={cn(
                  'h-11 rounded-xl border-2 px-2 text-sm font-bold transition-colors',
                  resumeAfter === value
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-border bg-surface text-primary hover:border-accent',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {mutation.error && <Alert tone="error">{errorMessage(mutation.error)}</Alert>}
    </Card>
  );
}
