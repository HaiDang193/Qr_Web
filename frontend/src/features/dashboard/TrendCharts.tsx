import type { DashboardTrends } from '@qrcare/shared';
import { useState } from 'react';
import { cn } from '../../lib/cn';

interface Bar {
  key: string;
  /** Short axis label. */
  label: string;
  /** Full label for the tooltip and the accessible table. */
  fullLabel: string;
  value: number;
}

/** "2026-12-05" → "05/12" */
const dayLabel = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
/** "2026-12" → "T12" */
const monthLabel = (month: string) => `T${Number(month.slice(5, 7))}`;

/** A round axis maximum just above the largest value: 4 → 5, 13 → 15, 0 → 5. */
function niceMax(max: number): number {
  if (max <= 5) return 5;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    if (m * step >= max) return m * step;
  }
  return 10 * step;
}

/**
 * A single-series bar chart drawn with plain elements (no chart library). Bars grow from the
 * baseline with rounded tops; hovering or focusing a bar shows its exact value; a visually
 * hidden table gives screen readers the same numbers.
 */
function BarChart({
  bars,
  caption,
  unit,
  barClass,
  showValues = false,
}: {
  bars: Bar[];
  caption: string;
  unit: string;
  barClass: string;
  showValues?: boolean;
}) {
  const top = niceMax(Math.max(0, ...bars.map((b) => b.value)));
  const tickIndexes = new Set([0, Math.floor((bars.length - 1) / 2), bars.length - 1]);

  return (
    <figure className="m-0">
      <div aria-hidden="true" className="relative mt-4 h-48 pl-8">
        <span className="absolute top-0 left-0 text-xs text-fg-muted tabular-nums">{top}</span>
        <span className="absolute top-1/2 left-0 -translate-y-1/2 text-xs text-fg-muted tabular-nums">
          {Number.isInteger(top / 2) ? top / 2 : ''}
        </span>
        <span className="absolute top-2 right-0 left-8 border-t border-dashed border-border" />
        <span className="absolute top-1/2 right-0 left-8 border-t border-dashed border-border" />
        <div className="relative flex h-full items-end gap-[2px] border-b-2 border-border">
          {bars.map((bar, i) => (
            <div key={bar.key} className="group relative flex h-full flex-1 items-end">
              {showValues && bar.value > 0 && (
                <span
                  className="absolute inset-x-0 text-center text-xs font-bold text-fg tabular-nums"
                  style={{ bottom: `calc(${(bar.value / top) * 100}% + 2px)` }}
                >
                  {bar.value}
                </span>
              )}
              <div
                className={cn(
                  'w-full origin-bottom animate-grow rounded-t-[6px] transition-colors group-hover:bg-highlight',
                  barClass,
                )}
                style={{
                  height: `${(bar.value / top) * 100}%`,
                  minHeight: bar.value ? 2 : 0,
                  animationDelay: `${i * 18}ms`,
                }}
              />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-lg bg-fg px-2 py-1 text-xs font-bold whitespace-nowrap text-bg opacity-0 shadow-soft transition-opacity group-hover:opacity-100">
                {bar.fullLabel}: {bar.value} {unit}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="flex gap-[2px] pt-1.5 pl-8 text-xs text-fg-muted">
        {bars.map((bar, i) => (
          <span key={bar.key} className="flex-1 text-center whitespace-nowrap">
            {tickIndexes.has(i) || bars.length <= 12 ? bar.label : ''}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {bars.map((bar) => (
            <tr key={bar.key}>
              <th scope="row">{bar.fullLabel}</th>
              <td>
                {bar.value} {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

const RANGES = [14, 30] as const;

/** Scans per day, shown on the navy field at the top of the dashboard. */
export function ScanTrend({ scansByDay }: { scansByDay: DashboardTrends['scansByDay'] }) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(14);
  const bars: Bar[] = scansByDay.slice(-days).map((d) => ({
    key: d.date,
    label: dayLabel(d.date),
    fullLabel: `${dayLabel(d.date)}/${d.date.slice(0, 4)}`,
    value: d.count,
  }));
  const total = bars.reduce((sum, bar) => sum + bar.value, 0);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-extrabold text-fg-muted">Lượt quét mã mỗi ngày</h2>
          <p className="text-xl font-bold">
            <strong className="text-5xl leading-tight font-black tabular-nums">
              {total.toLocaleString('vi-VN')}
            </strong>{' '}
            lượt trong {days} ngày qua
          </p>
        </div>
        <div role="group" aria-label="Khoảng thời gian" className="flex gap-2">
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              aria-pressed={days === range}
              onClick={() => setDays(range)}
              className={cn(
                'h-11 rounded-full border-2 px-4 text-sm font-extrabold transition-colors',
                days === range
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border hover:bg-surface-muted',
              )}
            >
              {range} ngày
            </button>
          ))}
        </div>
      </div>
      {/* Keyed by range so the bars grow again when the period changes. */}
      <BarChart
        key={days}
        bars={bars}
        caption={`Lượt quét mã mỗi ngày trong ${days} ngày qua`}
        unit="lượt"
        barClass="bg-call"
      />
    </section>
  );
}

export function CustomerTrend({
  newCustomersByMonth,
}: {
  newCustomersByMonth: DashboardTrends['newCustomersByMonth'];
}) {
  const bars: Bar[] = newCustomersByMonth.map((m) => ({
    key: m.month,
    label: monthLabel(m.month),
    fullLabel: `Tháng ${Number(m.month.slice(5, 7))}/${m.month.slice(0, 4)}`,
    value: m.count,
  }));

  return (
    <section>
      <h2 className="text-2xl font-black">Khách hàng mới theo tháng</h2>
      <p className="text-fg-muted">12 tháng gần nhất</p>
      <BarChart
        bars={bars}
        caption="Khách hàng mới theo tháng trong 12 tháng gần nhất"
        unit="khách hàng"
        barClass="bg-primary"
        showValues
      />
    </section>
  );
}
