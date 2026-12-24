import {
  ArrowLeft,
  CheckCircle2,
  HeartPulse,
  Phone,
  ShieldAlert,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Logo } from '../../components/ui/Logo';
import { CprMetronome } from '../../features/emergency/CprMetronome';
import { MedicalIcon } from '../../features/medical-content/icon-map';
import { useMedicalConditions } from '../../features/medical-content/medical-content.storage';
import { usePageTitle } from '../../lib/use-page-title';

export function FirstAidPage() {
  usePageTitle('Hướng dẫn sơ cứu khẩn cấp theo tình trạng');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const conditionParam = searchParams.get('condition');
  const location = useLocation();
  const assignedId = (location.state as { publicConditionId?: string } | null)?.publicConditionId;

  const { conditions } = useMedicalConditions();
  const [userSelectedId, setUserSelectedId] = useState<string | null>(null);

  const assignedCondition = conditions.find((condition) => condition.id === assignedId);
  const activeConditionId =
    userSelectedId ||
    assignedCondition?.id ||
    (conditionParam && conditions.some((c) => c.id === conditionParam) ? conditionParam : null) ||
    conditions[0]?.id ||
    null;

  const activeCondition = conditions.find((c) => c.id === activeConditionId) || conditions[0];
  const topics = activeCondition?.topics ?? [];

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="on-brand bg-brand px-4 py-3">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <button
            type="button"
            onClick={() => void navigate(-1)}
            className="inline-flex min-h-11 items-center gap-1.5 font-bold text-fg-muted transition hover:text-fg"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>Quay lại cứu hộ</span>
          </button>
          <Logo size="sm" tone="white" />
          <div className="w-16" /> {/* Spacer for visual balance */}
        </div>
      </header>

      <main className="flex-1 px-4 py-6">
        <div className="mx-auto max-w-2xl space-y-6">
          {/* Personalized Emergency Alert Banner if person has an associated condition */}
          {assignedCondition && (
            <div className="animate-page-in rounded-[2rem] bg-danger-soft p-5 text-danger-soft-fg">
              <div className="flex items-start gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-danger text-white shadow-xs">
                  <HeartPulse aria-hidden="true" className="size-6" />
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-extrabold">
                    Cẩm nang cấp cứu khẩn cấp cho người gặp nạn
                  </p>
                  <h2 className="text-2xl leading-tight font-black text-fg">
                    Tình trạng được chia sẻ: {assignedCondition.name}
                  </h2>
                  <p>{assignedCondition.description}</p>
                  <div className="pt-1.5 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-danger px-2.5 py-0.5 text-xs font-semibold text-white">
                      Mức độ:{' '}
                      {assignedCondition.severity === 'critical'
                        ? 'Nguy kịch'
                        : assignedCondition.severity === 'high'
                          ? 'Cực kỳ nguy hiểm'
                          : 'Cần xử lý ngay'}
                    </span>
                    <span className="text-sm">
                      Ưu tiên thực hiện theo các bước chuyên biệt dưới đây!
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Quick Hotline Bar */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <a
              href="tel:115"
              className="flex flex-col items-center justify-center rounded-3xl bg-emergency p-3 text-center text-white transition hover:bg-emergency-hover active:scale-[0.97]"
            >
              <Phone aria-hidden="true" className="size-5" />
              <span className="mt-1 text-2xl leading-tight font-black">115</span>
              <span className="text-sm font-bold">Cấp cứu y tế</span>
            </a>
            <a
              href="tel:114"
              className="flex flex-col items-center justify-center rounded-3xl bg-surface-muted p-3 text-center transition hover:bg-primary-soft active:scale-[0.97]"
            >
              <Phone aria-hidden="true" className="size-5 text-primary" />
              <span className="mt-1 text-2xl leading-tight font-black text-fg">114</span>
              <span className="text-sm font-bold text-fg-muted">Cứu hộ cứu nạn</span>
            </a>
            <a
              href="tel:113"
              className="flex flex-col items-center justify-center rounded-3xl bg-surface-muted p-3 text-center transition hover:bg-primary-soft active:scale-[0.97]"
            >
              <Phone aria-hidden="true" className="size-5 text-fg-muted" />
              <span className="mt-1 text-2xl leading-tight font-black text-fg">113</span>
              <span className="text-sm font-bold text-fg-muted">Công an</span>
            </a>
          </div>

          <CprMetronome />

          {/* Medical Condition Switcher Tabs */}
          {/* Conditions tabs */}
          {conditions.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-lg font-black">Chọn cẩm nang theo loại bệnh:</p>
                <span className="shrink-0 text-sm text-fg-muted">{conditions.length} mục</span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                {conditions.map((cond) => {
                  const isSelected = cond.id === activeCondition?.id;
                  return (
                    <button
                      key={cond.id}
                      type="button"
                      onClick={() => setUserSelectedId(cond.id)}
                      aria-pressed={isSelected}
                      className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-extrabold transition-colors ${
                        isSelected
                          ? 'bg-call text-ink'
                          : 'border border-border bg-surface text-fg hover:bg-surface-muted'
                      }`}
                    >
                      <MedicalIcon name={cond.icon} className="size-4 shrink-0" />
                      <span>{cond.name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-xs ${
                          isSelected ? 'bg-ink/10' : 'bg-surface-muted text-fg-muted'
                        }`}
                      >
                        {cond.topics.length} bài
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Condition Header Banner */}
          {activeCondition && (
            <div key={activeCondition.id} className="animate-page-in">
              <div className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-fg">
                  <MedicalIcon name={activeCondition.icon} className="size-5" />
                </span>
                <div>
                  <h1 className="text-2xl leading-tight font-black text-fg">
                    {activeCondition.name}
                  </h1>
                  <p className="text-fg-muted">{activeCondition.description}</p>
                </div>
              </div>
            </div>
          )}

          {/* Dynamic Topics List or Empty State */}
          {conditions.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-surface p-8 text-center">
              <HeartPulse aria-hidden="true" className="mx-auto size-10 text-fg-muted/60" />
              <p className="mt-3 text-sm font-semibold text-fg">Chưa có danh mục sơ cứu nào</p>
              <p className="mt-1 text-xs text-fg-muted">
                Danh mục sơ cứu đang được cập nhật. Trong trường hợp khẩn cấp, vui lòng gọi ngay
                115.
              </p>
            </div>
          ) : topics.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-surface p-8 text-center">
              <HeartPulse aria-hidden="true" className="mx-auto size-10 text-fg-muted/60" />
              <p className="mt-3 text-sm font-semibold text-fg">
                Chưa có bài hướng dẫn sơ cứu nào cho tình trạng này
              </p>
              <p className="mt-1 text-xs text-fg-muted">
                Nội dung sơ cứu cho mục này đang được cập nhật. Trong trường hợp khẩn cấp, vui lòng
                gọi ngay 115.
              </p>
            </div>
          ) : (
            topics.map((topic) => {
              return (
                <section
                  key={topic.id}
                  className="animate-page-in space-y-4 overflow-hidden rounded-[2rem] border border-border bg-surface p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                    <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-fg">
                        <MedicalIcon name={topic.icon} className="size-5" />
                      </span>
                      <div>
                        <h2 className="text-xl leading-tight font-black text-fg">{topic.title}</h2>
                        <p className="text-fg-muted">{topic.summary}</p>
                      </div>
                    </div>
                    {topic.priorityBadge && (
                      <span className="rounded-full bg-danger-soft px-3 py-1 text-sm font-bold whitespace-nowrap text-danger-soft-fg">
                        {topic.priorityBadge}
                      </span>
                    )}
                  </div>

                  {/* Red warning alert */}
                  {topic.warning && (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-danger/30 bg-danger-soft/30 p-4 font-bold text-danger-soft-fg leading-relaxed">
                      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                      <span>{topic.warning}</span>
                    </div>
                  )}

                  {/* Steps */}
                  <div className="divide-y divide-border">
                    {topic.steps.map((step, idx) => (
                      <div key={idx} className="py-3 first:pt-0">
                        <p className="text-lg font-extrabold">{step.title}:</p>
                        <p className="mt-0.5 leading-relaxed text-fg-muted">{step.detail}</p>
                      </div>
                    ))}
                  </div>

                  {/* Dos & Don'ts */}
                  {((topic.dos && topic.dos.length > 0) ||
                    (topic.donts && topic.donts.length > 0)) && (
                    <div className="grid gap-3 pt-2 sm:grid-cols-2">
                      {topic.dos && topic.dos.length > 0 && (
                        <div className="space-y-1.5 rounded-2xl bg-success-soft p-4 text-success-soft-fg">
                          <span className="font-black flex items-center gap-1.5">
                            <CheckCircle2 aria-hidden="true" className="size-5" />
                            Nên làm:
                          </span>
                          <ul className="space-y-1 pl-1">
                            {topic.dos.map((d, i) => (
                              <li key={i} className="leading-relaxed">
                                • {d}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {topic.donts && topic.donts.length > 0 && (
                        <div className="space-y-1.5 rounded-2xl bg-danger-soft p-4 text-danger-soft-fg">
                          <span className="font-black flex items-center gap-1.5">
                            <XCircle aria-hidden="true" className="size-5" />
                            Tuyệt đối không làm:
                          </span>
                          <ul className="space-y-1 pl-1">
                            {topic.donts.map((d, i) => (
                              <li key={i} className="leading-relaxed">
                                • {d}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })
          )}

          {/* Footer Disclaimer Reminder */}
          <div className="flex items-start gap-3 rounded-2xl bg-surface-muted p-4 text-sm text-fg-muted">
            <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-muted" />
            <p>
              Nội dung biên soạn dựa trên khuyến cáo sơ cứu chuẩn quốc tế của Hội Chữ thập đỏ. Hãy
              luôn liên hệ <strong>115</strong> để được nhân viên y tế hỗ trợ và hướng dẫn trực tiếp
              qua điện thoại.
            </p>
          </div>

          {/* Quick Return to Rescue Button */}
          <div className="pt-2">
            <Button
              variant="danger"
              size="lg"
              fullWidth
              onClick={() => void navigate(-1)}
              className="shadow-md"
            >
              <ArrowLeft aria-hidden="true" className="size-5" />
              Quay lại màn hình cứu hộ & vị trí GPS
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
