import { Link } from 'react-router';
import { PageHeader } from '../../components/layout/PageHeader';
import { BackLink } from '../../components/ui/BackLink';
import { buttonClasses } from '../../components/ui/button-classes';
import { AdminFirstAidCard } from '../../features/medical-content/AdminFirstAidCard';
import { usePageTitle } from '../../lib/use-page-title';

export function AdminFirstAidPage() {
  usePageTitle('Quản lý Cẩm nang sơ cứu theo bệnh lý');

  return (
    <div className="space-y-6">
      <PageHeader
        back={<BackLink to="/admin">Quay lại Tổng quan</BackLink>}
        title="Quản lý Cẩm nang sơ cứu theo bệnh lý"
        description="Nội dung người quét mã nhìn thấy khi cần giúp. Khách hàng chọn bệnh trong hồ sơ để người quét được hướng dẫn đúng bệnh."
        actions={
          <Link to="/admin/disclaimer" className={buttonClasses('secondary', 'sm')}>
            Điều khoản miễn trừ
          </Link>
        }
      />

      <AdminFirstAidCard />
    </div>
  );
}
