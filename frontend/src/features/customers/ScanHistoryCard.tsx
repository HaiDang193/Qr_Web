import { SCAN_RETENTION_DAYS } from '@qrcare/shared';
import { useQuery } from '@tanstack/react-query';
import { Phone, QrCode, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { fetchOwnScanHistory } from '../../api/customers';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { Spinner } from '../../components/ui/Spinner';
import { errorMessage } from '../../lib/errors';
import { formatRelativeDateTime } from '../../lib/format';
import { customerKeys } from './query-keys';

const COLLAPSED = 5;

/** When the owner's QR code was scanned, and whether someone tried to call their family. */
export function ScanHistoryCard() {
  const [expanded, setExpanded] = useState(false);
  const query = useQuery({ queryKey: customerKeys.ownScans, queryFn: fetchOwnScanHistory });

  return (
    <Card className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-extrabold">Lịch sử quét mã</h2>
        {query.data && query.data.recent.length > COLLAPSED && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-sm font-bold text-accent-strong hover:underline"
          >
            {expanded ? 'Thu gọn' : 'Xem tất cả'}
          </button>
        )}
      </div>

      {query.isPending ? (
        <div role="status" className="flex justify-center py-6 text-primary">
          <Spinner />
          <span className="sr-only">Đang tải lịch sử quét</span>
        </div>
      ) : query.error ? (
        <Alert tone="error" title="Không tải được lịch sử quét">
          {errorMessage(query.error)}
        </Alert>
      ) : (
        <>
          <p className="flex items-center gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-primary-soft-fg">
            <span className="text-3xl font-black">{query.data.last7Days}</span>
            <span className="font-bold">lần quét trong 7 ngày qua</span>
          </p>
          {query.data.recent.length === 0 ? (
            <p className="text-fg-muted">Chưa có ai quét mã của bạn.</p>
          ) : (
            <ol className="divide-y-2 divide-surface-muted">
              {(expanded ? query.data.recent : query.data.recent.slice(0, COLLAPSED)).map(
                (event) => {
                  const call = event.kind === 'CALL_FAMILY';
                  const Icon = call ? Phone : QrCode;
                  return (
                    <li key={`${event.at}-${event.kind}`} className="flex gap-3 py-3">
                      <span
                        className={
                          call
                            ? 'flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger'
                            : 'flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-primary'
                        }
                      >
                        <Icon aria-hidden="true" className="size-5" />
                      </span>
                      <span className="flex flex-col">
                        <time dateTime={event.at} className="font-extrabold">
                          {formatRelativeDateTime(event.at)}
                        </time>
                        <span
                          className={
                            call ? 'text-sm font-bold text-danger-soft-fg' : 'text-sm text-fg-muted'
                          }
                        >
                          {call ? 'Người quét đã bấm gọi người nhà' : 'Có người xem thông tin'}
                        </span>
                      </span>
                    </li>
                  );
                },
              )}
            </ol>
          )}
        </>
      )}

      <p className="flex items-start gap-2 rounded-2xl bg-surface-muted p-3 text-sm text-fg-muted">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-strong" />
        Chỉ lưu thời gian quét, không lưu vị trí hay thông tin của người quét. Lịch sử tự xóa sau{' '}
        {SCAN_RETENTION_DAYS} ngày.
      </p>
    </Card>
  );
}
