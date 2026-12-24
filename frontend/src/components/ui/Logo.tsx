import anmoveLogo from '../../assets/anmove-logo.png';
import anmoveLogoWhite from '../../assets/anmove-logo-white.png';
import { cn } from '../../lib/cn';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  /** `white` is for navy fields; `color` needs a light background. */
  tone?: 'color' | 'white';
}

export function Logo({ className, size = 'md', tone = 'color' }: LogoProps) {
  const sizeClasses = {
    sm: 'h-6',
    md: 'h-7 sm:h-8',
    lg: 'h-10 sm:h-12',
  }[size];

  return (
    <span className={cn('inline-flex items-center', className)}>
      <img
        src={tone === 'white' ? anmoveLogoWhite : anmoveLogo}
        alt="Anmove"
        className={cn('w-auto object-contain select-none', sizeClasses)}
      />
    </span>
  );
}
