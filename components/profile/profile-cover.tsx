import { useId, type ReactNode } from 'react';
import { Gem, Sparkles } from 'lucide-react';
import type { CrystalTier } from '@/components/plans/crystal-badge';

// Static vector linework keeps the cover crisp at any width without a media request.
export function ProfileCover({
  plan = 'free',
  children,
  custom = false,
}: {
  plan?: CrystalTier;
  children?: ReactNode;
  custom?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const premium = plan === 'crystel';
  const lite = plan === 'crystel_lite';
  const color = premium ? '#ffaccb' : lite ? '#8ef1c5' : '#ababab';
  return (
    <div className="group relative isolate h-36 overflow-hidden rounded-3xl bg-[#101010] sm:h-48 lg:h-56">
      {!custom && (
        <svg
          aria-hidden="true"
          viewBox="0 0 960 224"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 size-full"
        >
          <defs>
            <radialGradient id={id} cx="74%" cy="24%" r="74%">
              <stop stopColor={premium ? '#80234e' : lite ? '#12533e' : '#343434'} />
              {(premium || lite) && <stop offset=".55" stopColor={premium ? '#39132f' : '#0b2e26'} />}
              <stop offset="1" stopColor="#0a0a0a" />
            </radialGradient>
            <linearGradient id={id + 'line'} x2="100%" y2="30%">
              <stop stopColor={color} stopOpacity=".14" />
              <stop offset=".32" stopColor={premium ? '#ec8fdf' : color} stopOpacity=".76" />
              <stop offset=".55" stopColor={color} stopOpacity=".17" />
              <stop offset=".83" stopColor={premium ? '#ffd1ad' : lite ? '#d2ffe0' : color} />
              <stop offset="1" stopColor={color} stopOpacity=".23" />
            </linearGradient>
          </defs>
          <rect width="960" height="224" fill={`url(#${id})`} />
          <g fill="none" stroke={`url(#${id}line)`} strokeWidth=".85">
            {Array.from({ length: 48 }, (_, i) => (
              <path
                key={i}
                d={
                  lite
                    ? `M-30 ${40 + i * 6} L250 ${-55 + i * 5} L460 ${173 + i * 2} L665 ${-110 + i * 7} L820 ${132 + i * 3} L1000 ${-46 + i * 5}`
                    : `M-30 ${45 + i * 5} C240 ${-130 + i * 9} 330 ${390 - i * 6} 590 ${105 + i * 3} S870 ${-70 + i * 7} 1030 ${130 - i * 4}`
                }
              />
            ))}
          </g>
          {(premium || lite) && (
            <g fill={color}>
              {[
                [308, 45, 6],
                [505, 98, 3],
                [662, 51, 10],
                [751, 165, 5],
                [220, 124, 4],
                [404, 178, 6],
              ].map(([x, y, r]) => (
                <path
                  key={x}
                  transform={`translate(${x} ${y}) scale(${r / 10})`}
                  d="M0 -12 Q1 0 10 0 Q1 0 0 12 Q-1 0 -10 0 Q-1 0 0 -12"
                />
              ))}
            </g>
          )}
        </svg>
      )}
      {children}
      {(premium || lite) && (
        <span
          className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/75 px-3 py-1.5 text-xs font-semibold"
          style={{ color }}
        >
          {premium ? <Sparkles size={15} /> : <Gem size={15} />}
          {premium ? 'Crystel Premium' : 'Crystel Lite'}
        </span>
      )}
    </div>
  );
}
