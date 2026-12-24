import type { CustomerDetail } from '@qrcare/shared';
import { Download, QrCode } from 'lucide-react';
import { Link } from 'react-router';
import { qrImageUrl } from '../../api/qr';
import { buttonClasses } from '../../components/ui/button-classes';
import { Card } from '../../components/ui/Card';
import { formatDateTime } from '../../lib/format';
import { QrStatusBadge } from './QrStatusBadge';

/** Compact QR section on the customer detail page. */
export function QrSummaryCard({ customer }: { customer: CustomerDetail }) {
  const { qr } = customer;
  return (
    <Card tone="tint" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">Mã QR</h2>
        {qr && <QrStatusBadge status={qr.status} />}
      </div>
      {qr ? (
        <div className="space-y-4 text-center">
          <img
            src={qrImageUrl(customer.id, qr.id)}
            alt={`Mã QR của ${customer.profile.fullName}`}
            className="mx-auto aspect-square w-full max-w-60 animate-pop-in rounded-3xl bg-white p-2"
          />
          <p className="text-sm text-fg-muted">Tạo lúc {formatDateTime(qr.createdAt)}</p>
          <a
            href={qrImageUrl(customer.id, qr.id, 'svg', true)}
            download
            className={buttonClasses('primary', 'md', true)}
          >
            <Download aria-hidden="true" className="size-4" />
            Tải để in (SVG)
          </a>
        </div>
      ) : (
        <div className="flex items-center gap-3 text-sm text-fg-muted">
          <QrCode aria-hidden="true" className="size-8 shrink-0" />
          Khách hàng chưa có mã QR đang hoạt động.
        </div>
      )}
      <Link
        to={`/admin/users/${customer.id}/qr`}
        className={buttonClasses('secondary', 'sm', true)}
      >
        Quản lý mã QR
      </Link>
    </Card>
  );
}
