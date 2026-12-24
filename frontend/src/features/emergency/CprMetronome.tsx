import { HeartPulse } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '../../lib/cn';

/** Middle of the recommended 100–120 compressions per minute. */
const BEATS_PER_MINUTE = 110;
const BEAT_MS = 60_000 / BEATS_PER_MINUTE;
const PRESS_MS = 200;

/**
 * A visual beat to push along with during chest compressions. It only counts while it runs
 * and stores nothing.
 */
export function CprMetronome() {
  const [running, setRunning] = useState(false);
  const [count, setCount] = useState(0);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (!running) return;
    let release: ReturnType<typeof setTimeout> | undefined;
    const beat = () => {
      setCount((n) => n + 1);
      setPressed(true);
      release = setTimeout(() => setPressed(false), PRESS_MS);
    };
    const timer = setInterval(beat, BEAT_MS);
    return () => {
      clearInterval(timer);
      clearTimeout(release);
      setPressed(false);
    };
  }, [running]);

  const toggle = () => {
    setCount(0);
    setRunning((value) => !value);
  };

  return (
    <section
      aria-labelledby="cpr-beat"
      className="on-brand flex flex-col items-center gap-5 rounded-[2rem] bg-brand p-6 text-center sm:flex-row sm:gap-8 sm:p-8 sm:text-left"
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={running ? 'Dừng nhịp ép tim' : 'Bắt đầu nhịp ép tim'}
        className="flex size-48 shrink-0 items-center justify-center rounded-full border-8 border-call"
      >
        <span
          className={cn(
            'flex size-36 flex-col items-center justify-center rounded-full text-ink transition-[transform,background-color] duration-150 ease-out',
            pressed ? 'scale-[0.82] bg-highlight' : 'bg-call',
          )}
        >
          {running ? (
            <>
              <span className="text-5xl leading-none font-black tabular-nums">{count}</span>
              <span className="mt-1 text-sm font-extrabold">Chạm để dừng</span>
            </>
          ) : (
            <>
              <HeartPulse aria-hidden="true" className="size-10" />
              <span className="mt-1 text-xl font-black">Bắt đầu</span>
            </>
          )}
        </span>
      </button>
      <div className="space-y-2">
        <h2 id="cpr-beat" className="text-2xl font-black">
          Ép tim theo nhịp
        </h2>
        <p className="font-bold">
          Chỉ dùng khi người bệnh bất tỉnh và không thở. Gọi 115 trước và bật loa ngoài.
        </p>
        <p className="text-fg-muted">
          Đặt gót bàn tay giữa ngực, ép sâu 5 - 6 cm theo nhịp nút này, để ngực nở lại hoàn toàn sau
          mỗi lần ép.
        </p>
      </div>
    </section>
  );
}
