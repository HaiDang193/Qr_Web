import {
  updateOwnProfileSchema,
  type OwnProfile,
  type ProfileFields as ProfileOutput,
} from '@qrcare/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import {
  avatarUrls,
  fetchOwnProfile,
  updateOwnFieldVisibility,
  updateOwnProfile,
} from '../../api/customers';
import { PageHeader } from '../../components/layout/PageHeader';
import { Alert } from '../../components/ui/Alert';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DescriptionList } from '../../components/ui/DescriptionList';
import { Spinner } from '../../components/ui/Spinner';
import { AUTH_QUERY_KEY } from '../../features/auth/use-auth';
import { EmergencyLocationAction } from '../../features/emergency/EmergencyLocationAction';
import { MedicalConditionSelect } from '../../features/medical-content/MedicalConditionSelect';
import {
  PROFILE_FIELD_NAMES,
  toProfileFormValues,
  type ProfileFormValues,
} from '../../features/customers/form-values';
import { FieldVisibilityCard } from '../../features/customers/FieldVisibilityCard';
import { ProfileDetails } from '../../features/customers/ProfileDetails';
import { ProfileFields } from '../../features/customers/ProfileFields';
import { PublicPreview } from '../../features/customers/PublicPreview';
import { ScanHistoryCard } from '../../features/customers/ScanHistoryCard';
import { SharingCard } from '../../features/customers/SharingCard';
import { customerKeys } from '../../features/customers/query-keys';
import { applyServerFieldErrors, errorMessage } from '../../lib/errors';
import { formResolver } from '../../lib/form';
import { formatPhone } from '../../lib/format';
import { usePageTitle } from '../../lib/use-page-title';

export function ProfilePage() {
  usePageTitle('Hồ sơ của tôi');
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: customerKeys.ownProfile, queryFn: fetchOwnProfile });

  if (query.isPending) {
    return (
      <div role="status" className="flex justify-center py-16 text-primary">
        <Spinner size="lg" />
        <span className="sr-only">Đang tải hồ sơ</span>
      </div>
    );
  }
  if (query.error) {
    return (
      <div className="space-y-3">
        <Alert tone="error" title="Không tải được hồ sơ">
          {errorMessage(query.error)}
        </Alert>
        <Button variant="secondary" onClick={() => void query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }

  const { profile, account, sharing, hiddenFields } = query.data;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Hồ sơ của tôi"
        media={
          <Avatar
            size="lg"
            name={profile.fullName}
            src={profile.avatarVersion ? avatarUrls.own(profile.avatarVersion) : null}
            className="ring-6 ring-call"
          />
        }
        description="Ảnh đại diện do nhà sản xuất quản lý. Vui lòng liên hệ nhà sản xuất nếu cần thay đổi."
        actions={
          !editing && (
            <Button
              variant="primary"
              onClick={() => {
                setSaved(false);
                setEditing(true);
              }}
            >
              <Pencil aria-hidden="true" className="size-4" />
              Chỉnh sửa hồ sơ
            </Button>
          )
        }
      />

      {saved && <Alert tone="success">Đã lưu thay đổi hồ sơ.</Alert>}

      {!editing && (
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-6">
            <SharingCard sharing={sharing} />
            <FieldVisibilityCard
              hiddenFields={hiddenFields}
              description="Tắt mục nào thì người quét mã không thấy mục đó. Họ tên và số gia đình luôn hiện để người khác giúp được bạn."
              save={updateOwnFieldVisibility}
              onSaved={(next) =>
                queryClient.setQueryData<OwnProfile>(customerKeys.ownProfile, (old) =>
                  old ? { ...old, ...next } : old,
                )
              }
            />
            <ScanHistoryCard />
          </div>
          <PublicPreview profile={profile} paused={sharing.paused} hiddenFields={hiddenFields} />
        </div>
      )}

      {editing ? (
        <EditProfileForm
          data={query.data}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setSaved(true);
          }}
        />
      ) : (
        <>
          <Card>
            <h2 className="mb-4 text-lg font-extrabold">Thông tin hiển thị trên mã QR</h2>
            <ProfileDetails profile={profile} hiddenFields={hiddenFields} />
          </Card>
          <Card>
            <h2 className="mb-2 text-lg font-extrabold">Cứu hộ khẩn cấp & Vị trí GPS</h2>
            <EmergencyLocationAction
              fullName={profile.fullName}
              familyPhone={profile.familyPhone}
              publicConditionId={profile.publicConditionId}
              mode="preview"
            />
          </Card>
        </>
      )}

      <Card>
        <h2 className="mb-1 text-lg font-extrabold">Thông tin đăng nhập</h2>
        <p className="mb-4 text-sm text-fg-muted">
          Không hiển thị công khai. Liên hệ nhà sản xuất nếu cần thay đổi email hoặc số điện thoại.
        </p>
        <DescriptionList
          items={[
            { label: 'Email', value: account.email },
            { label: 'Số điện thoại', value: formatPhone(account.phone) },
          ]}
        />
      </Card>
    </div>
  );
}

function EditProfileForm({
  data,
  onCancel,
  onSaved,
}: {
  data: OwnProfile;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [selectedConditionId, setSelectedConditionId] = useState(
    data.profile.publicConditionId ?? '',
  );
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProfileFormValues, unknown, ProfileOutput>({
    resolver: formResolver<ProfileFormValues, typeof updateOwnProfileSchema>(
      updateOwnProfileSchema,
    ),
    defaultValues: toProfileFormValues(data.profile),
  });

  const onSubmit = async (values: ProfileOutput) => {
    setFormError(null);
    try {
      const updated = await updateOwnProfile({
        ...values,
        publicConditionId: selectedConditionId || null,
      });
      queryClient.setQueryData(customerKeys.ownProfile, updated);
      // The header shows the customer's name.
      void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
      onSaved();
    } catch (err) {
      const applied = applyServerFieldErrors(err, form.setError, PROFILE_FIELD_NAMES);
      setFormError(applied ? 'Vui lòng kiểm tra lại các trường được đánh dấu.' : errorMessage(err));
    }
  };

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}>
        <Card className="mx-auto max-w-3xl space-y-6">
          <h2 className="text-lg font-extrabold">Chỉnh sửa thông tin</h2>
          {formError && <Alert tone="error">{formError}</Alert>}
          <ProfileFields />
          <div className="border-t border-border pt-4">
            <MedicalConditionSelect value={selectedConditionId} onChange={setSelectedConditionId} />
          </div>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onCancel} disabled={form.formState.isSubmitting}>
              Hủy
            </Button>
            <Button type="submit" loading={form.formState.isSubmitting}>
              Lưu thay đổi
            </Button>
          </div>
        </Card>
      </form>
    </FormProvider>
  );
}
