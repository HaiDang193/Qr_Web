import { PageHeader } from '../../components/layout/PageHeader';
import { BackLink } from '../../components/ui/BackLink';
import { AdminDisclaimerCard } from '../../features/medical-content/AdminDisclaimerCard';
import { usePageTitle } from '../../lib/use-page-title';

export function AdminDisclaimerPage() {
  usePageTitle('Quản lý Điều khoản miễn trừ trách nhiệm');

  return (
    <div className="space-y-6">
      <PageHeader
        back={<BackLink to="/admin">Quay lại Tổng quan</BackLink>}
        title="Quản lý Điều khoản miễn trừ trách nhiệm"
        description="Nội dung hiện ra trước khi người quét mã xem hướng dẫn sơ cứu."
      />

      <AdminDisclaimerCard />
    </div>
  );
}
