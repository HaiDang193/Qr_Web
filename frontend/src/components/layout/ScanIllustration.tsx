import { cn } from '../../lib/cn';

/** Data modules of a decorative code (it does not encode anything), as one SVG path. */
function decorativeCode(): string {
  const modules = 21;
  const size = 136 / modules;
  const box = (x: number, y: number, w: number, h: number) =>
    `M${212 + x * size} ${152 + y * size}h${w * size}v${h * size}h${-w * size}z`;
  const finder = (x: number, y: number) =>
    box(x, y, 7, 1) +
    box(x, y + 6, 7, 1) +
    box(x, y + 1, 1, 5) +
    box(x + 6, y + 1, 1, 5) +
    box(x + 2, y + 2, 3, 3);

  let path = finder(0, 0) + finder(14, 0) + finder(0, 14);
  for (let y = 0; y < modules; y++) {
    for (let x = 0; x < modules; x++) {
      const inFinder = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      if (!inFinder && (x * 7 + y * 13 + x * y * 3) % 5 < 2) path += box(x, y, 1, 1);
    }
  }
  return path;
}

const CODE_PATH = decorativeCode();

/** A phone scanning the code on a shirt: what the product does, in one picture. */
export function ScanIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="40 30 540 420"
      role="img"
      aria-label="Điện thoại quét mã QR in trên áo"
      className={cn('overflow-visible', className)}
    >
      <path
        d="M212 40 120 78 58 196l72 36 22-34v232h256V198l22 34 72-36-62-118-92-38c-18 32-118 32-136 0Z"
        fill="#20b2a6"
      />
      <path d="M212 40c18 32 118 32 136 0-12 52-124 52-136 0Z" fill="#0f7c73" />
      <path d="M152 198v232M408 198v232" stroke="#0f7c73" strokeWidth="3" />
      <rect x="200" y="140" width="160" height="160" rx="14" fill="#ffffff" />
      <path d={CODE_PATH} fill="#0f2a3f" />
      <g className="animate-phone-in">
        <g transform="rotate(8 470 270)">
          <rect x="372" y="120" width="180" height="310" rx="28" fill="#0b1c2a" />
          <rect x="382" y="130" width="160" height="290" rx="20" fill="#e6f5f3" />
          <path
            d="M412 190v-20h20M512 190v-20h-20M412 250v20h20M512 250v20h-20"
            fill="none"
            stroke="#183b56"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            className="animate-scan-beam"
            x="404"
            y="217"
            width="116"
            height="6"
            rx="3"
            fill="#c8372d"
          />
          <g className="animate-rise [animation-delay:1100ms]">
            <rect x="394" y="300" width="136" height="104" rx="18" fill="#ffffff" />
            <circle cx="420" cy="328" r="14" fill="#20b2a6" />
            <rect x="442" y="321" width="70" height="13" rx="6.5" fill="#183b56" />
            <rect x="406" y="354" width="112" height="36" rx="12" fill="#183b56" />
            <text x="462" y="378" textAnchor="middle" fontSize="14" fontWeight="800" fill="#ffffff">
              Gọi người nhà
            </text>
          </g>
        </g>
      </g>
    </svg>
  );
}
