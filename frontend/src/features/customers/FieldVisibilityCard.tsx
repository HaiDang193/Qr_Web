import { isFieldHidden, type HideableField, type UpdateFieldVisibility } from '@qrcare/shared';
import { useMutation } from '@tanstack/react-query';
import { useId } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { Switch } from '../../components/ui/Switch';
import { errorMessage } from '../../lib/errors';

const FIELDS: { field: HideableField; label: string; hint?: string }[] = [
  { field: 'avatar', label: 'Ảnh đại diện' },
  { field: 'publicConditionId', label: 'Bệnh lý nền', hint: 'Nên để hiện: giúp sơ cứu đúng cách' },
  { field: 'bloodGroup', label: 'Nhóm máu', hint: 'Nên để hiện: có ích khi cấp cứu' },
  { field: 'age', label: 'Tuổi' },
  { field: 'dateOfBirth', label: 'Ngày sinh' },
  { field: 'gender', label: 'Giới tính' },
  { field: 'weightKg', label: 'Cân nặng' },
  { field: 'heightCm', label: 'Chiều cao' },
  { field: 'address', label: 'Địa chỉ' },
];

type Visibility = { hiddenFields: HideableField[] };

/**
 * Chooses, field by field, what a scanner may see. Used by the owner and by admins, who
 * change the same setting. Each switch saves at once.
 */
export function FieldVisibilityCard({
  hiddenFields,
  description,
  save,
  onSaved,
}: Visibility & {
  description: string;
  save: (input: UpdateFieldVisibility) => Promise<Visibility>;
  onSaved: (next: Visibility) => void;
}) {
  const baseId = useId();
  const mutation = useMutation({ mutationFn: save, onSuccess: onSaved });

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-xl font-black">Chọn mục muốn hiện</h2>
        <p className="mt-1 text-sm text-fg-muted">{description}</p>
      </div>
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {FIELDS.map(({ field, label, hint }) => {
          const shown = !isFieldHidden(hiddenFields, field);
          const tiedToAge = field === 'dateOfBirth' && hiddenFields.includes('age');
          const note = tiedToAge ? 'Đang ẩn theo mục Tuổi' : hint;
          const id = `${baseId}-${field}`;
          return (
            <li
              key={field}
              className="flex items-center justify-between gap-4 border-b border-border py-2.5"
            >
              <div>
                <p id={id} className="font-extrabold">
                  {label}
                </p>
                {note && (
                  <p id={`${id}-note`} className="text-sm text-fg-muted">
                    {note}
                  </p>
                )}
              </div>
              <Switch
                checked={shown}
                labelledBy={id}
                describedBy={note ? `${id}-note` : undefined}
                disabled={mutation.isPending || tiedToAge}
                onClick={() => mutation.mutate({ field, hidden: shown })}
              />
            </li>
          );
        })}
      </ul>
      {mutation.error && <Alert tone="error">{errorMessage(mutation.error)}</Alert>}
    </Card>
  );
}
