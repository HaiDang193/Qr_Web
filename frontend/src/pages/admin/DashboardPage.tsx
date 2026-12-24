import type { DashboardStats } from '@qrcare/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Plus, QrCode } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { fetchDashboard } from '../../api/customers';
import { PageHeader } from '../../components/layout/PageHeader';
import { Alert } from '../../components/ui/Alert';
import { Initial } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { customerKeys } from '../../features/customers/query-keys';
import { CustomerTrend, ScanTrend } from '../../features/dashboard/TrendCharts';
import { StatusBadge } from '../../features/customers/StatusBadge';
import { DashboardDisclaimerSummaryCard } from '../../features/medical-content/DashboardDisclaimerSummaryCard';
import { DashboardFirstAidSummaryCard } from '../../features/medical-content/DashboardFirstAidSummaryCard';
import { errorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/format';
import { usePageTitle } from '../../lib/use-page-title';

const STATS: { key: keyof DashboardStats; label: string }[] = [
  { key: 'totalCustomers', label: 'Tổng khách hàng' },
  { key: 'activeCustomers', label: 'Đang hoạt động' },
  { key: 'inactiveCustomers', label: 'Đã vô hiệu hóa' },
  { key: 'activeQrCodes', label: 'QR đang hoạt động' },
  { key: 'revokedQrCodes', label: 'QR đã thu hồi' },
];

const RECENT_PAGE_SIZE = 3;

export function DashboardPage() {
  usePageTitle('Tổng quan');
  const [recentPage, setRecentPage] = useState(1);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: customerKeys.dashboard,
    queryFn: fetchDashboard,
  });

  const totalRecent = data?.recentCustomers.length ?? 0;
  const recentPageCount = Math.max(1, Math.ceil(totalRecent / RECENT_PAGE_SIZE));
  const currentRecentPage = Math.min(recentPage, recentPageCount);
  const paginatedRecent = (data?.recentCustomers ?? []).slice(
    (currentRecentPage - 1) * RECENT_PAGE_SIZE,
    currentRecentPage * RECENT_PAGE_SIZE,
  );

  return (
    <div className="space-y-10">
      <PageHeader
        title="Tổng quan"
        actions={
          <Link
            to="/admin/users/create"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-call px-5 font-black text-ink transition-[background-color,transform] hover:bg-call-hover active:scale-[0.97]"
          >
            <Plus aria-hidden="true" className="size-4" />
            Thêm khách hàng
          </Link>
        }
      >
        {!error && (
          // The height is reserved so the page does not jump when the numbers arrive.
          <div className="mt-6 min-h-80">
            {data?.trends && <ScanTrend scansByDay={data.trends.scansByDay} />}
          </div>
        )}
      </PageHeader>

      {error ? (
        <div className="space-y-3">
          <Alert tone="error" title="Không tải được số liệu">
            {errorMessage(error)}
          </Alert>
          <Button variant="secondary" onClick={() => void refetch()}>
            Thử lại
          </Button>
        </div>
      ) : (
        <>
          <dl
            className="grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-3 lg:grid-cols-5"
            aria-busy={isPending || undefined}
          >
            {STATS.map(({ key, label }) => (
              <div key={key} className="flex flex-col">
                <dt className="text-fg-muted">{label}</dt>
                <dd className="text-4xl font-black tabular-nums">
                  {isPending ? (
                    <span className="inline-block h-8 w-14 animate-pulse rounded-lg bg-surface-muted">
                      <span className="sr-only">Đang tải</span>
                    </span>
                  ) : (
                    data.stats[key].toLocaleString('vi-VN')
                  )}
                </dd>
              </div>
            ))}
          </dl>

          {/* One customer has at most one active code, so the difference is who has none. */}
          {data && data.stats.totalCustomers > data.stats.activeQrCodes && (
            <Link
              to="/admin/users"
              className="flex items-center gap-4 rounded-3xl bg-highlight px-6 py-4 text-highlight-fg transition-transform active:scale-[0.99]"
            >
              <QrCode aria-hidden="true" className="size-7 shrink-0" />
              <span className="flex-1 text-lg font-extrabold">
                Còn {(data.stats.totalCustomers - data.stats.activeQrCodes).toLocaleString('vi-VN')}{' '}
                khách hàng chưa có mã QR đang hoạt động
              </span>
              <ChevronRight aria-hidden="true" className="size-6 shrink-0" />
            </Link>
          )}

          <div className="grid grid-cols-1 gap-x-12 gap-y-10 *:min-w-0 lg:grid-cols-2">
            {data?.trends && (
              <CustomerTrend newCustomersByMonth={data.trends.newCustomersByMonth} />
            )}
            <section>
              <div className="mb-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-black">Khách hàng mới</h2>
                  {totalRecent > 0 && (
                    <span className="hidden text-sm text-fg-muted sm:inline">
                      ({totalRecent} gần đây)
                    </span>
                  )}
                </div>
                <Link
                  to="/admin/users"
                  className="shrink-0 font-extrabold text-accent-strong hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>
              {isPending ? null : totalRecent === 0 ? (
                <p className="text-sm text-fg-muted">Chưa có khách hàng nào.</p>
              ) : (
                <div className="space-y-4">
                  <ul className="divide-y divide-border">
                    {paginatedRecent.map((c) => (
                      <li key={c.id}>
                        <Link
                          to={`/admin/users/${c.id}`}
                          className="-mx-3 flex items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-surface-muted"
                        >
                          <Initial name={c.fullName} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-lg font-extrabold">{c.fullName}</p>
                            <p className="text-sm text-fg-muted">{formatDateTime(c.createdAt)}</p>
                          </div>
                          <StatusBadge status={c.status} />
                          <ChevronRight aria-hidden="true" className="size-4 text-fg-muted" />
                        </Link>
                      </li>
                    ))}
                  </ul>

                  {totalRecent > RECENT_PAGE_SIZE && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                      <span className="text-xs text-fg-muted">
                        {(currentRecentPage - 1) * RECENT_PAGE_SIZE + 1} -{' '}
                        {Math.min(currentRecentPage * RECENT_PAGE_SIZE, totalRecent)} /{' '}
                        {totalRecent}
                      </span>
                      <Pagination
                        page={currentRecentPage}
                        pageSize={RECENT_PAGE_SIZE}
                        total={totalRecent}
                        onPageChange={setRecentPage}
                      />
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          <section className="space-y-4">
            <h2 className="text-2xl font-black">Quản lý nội dung cứu hộ & y tế</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <DashboardFirstAidSummaryCard />
              <DashboardDisclaimerSummaryCard />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
