import { isFieldHidden, type CustomerProfileView, type HideableField } from '@qrcare/shared';
import { Badge } from '../../components/ui/Badge';
import { DescriptionList } from '../../components/ui/DescriptionList';
import {
  BLOOD_GROUP_LABELS,
  formatDate,
  formatMeasurement,
  formatPhone,
  GENDER_LABELS,
} from '../../lib/format';
import { MedicalIcon } from '../medical-content/icon-map';
import { useMedicalConditions } from '../medical-content/medical-content.storage';

/** The full record; fields the owner hides from scanners are marked, not removed. */
export function ProfileDetails({
  profile,
  hiddenFields,
}: {
  profile: CustomerProfileView;
  hiddenFields: HideableField[];
}) {
  const hiddenNote = (field: HideableField) =>
    isFieldHidden(hiddenFields, field) ? <Badge>Đang ẩn</Badge> : null;
  const { conditions } = useMedicalConditions();
  const condition = conditions.find((item) => item.id === profile.publicConditionId);

  const conditionDisplay = condition ? (
    <div className="flex flex-wrap items-center gap-2">
      <MedicalIcon name={condition.icon} className="size-4 shrink-0 text-primary" />
      <span className="font-semibold text-fg">{condition.name}</span>
      <Badge
        tone={
          condition.severity === 'critical' || condition.severity === 'high'
            ? 'danger'
            : condition.severity === 'medium'
              ? 'info'
              : 'neutral'
        }
      >
        {condition.severity === 'critical'
          ? 'Nguy kịch'
          : condition.severity === 'high'
            ? 'Nguy hiểm'
            : condition.severity === 'medium'
              ? 'Cần xử lý ngay'
              : 'Theo dõi'}
      </Badge>
    </div>
  ) : (
    'Chưa chia sẻ'
  );

  return (
    <DescriptionList
      items={[
        { label: 'Họ và tên', value: profile.fullName, wide: true },
        {
          label: 'Bệnh lý nền đi kèm',
          note: hiddenNote('publicConditionId'),
          value: conditionDisplay,
          wide: true,
        },
        {
          label: 'Ngày sinh',
          note: hiddenNote('dateOfBirth'),
          value: formatDate(profile.dateOfBirth),
        },
        { label: 'Tuổi', note: hiddenNote('age'), value: profile.age },
        { label: 'Giới tính', note: hiddenNote('gender'), value: GENDER_LABELS[profile.gender] },
        {
          label: 'Nhóm máu',
          note: hiddenNote('bloodGroup'),
          value: BLOOD_GROUP_LABELS[profile.bloodGroup],
        },
        { label: 'Địa chỉ', note: hiddenNote('address'), value: profile.address, wide: true },
        { label: 'SĐT gia đình', value: formatPhone(profile.familyPhone) },
        {
          label: 'Cân nặng',
          note: hiddenNote('weightKg'),
          value: formatMeasurement(profile.weightKg, 'kg'),
        },
        {
          label: 'Chiều cao',
          note: hiddenNote('heightCm'),
          value: formatMeasurement(profile.heightCm, 'cm'),
        },
      ]}
    />
  );
}
