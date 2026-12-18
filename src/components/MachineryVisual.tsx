import React, { useState, useEffect } from 'react';

const GENERATED_MACHINERY_PHOTOS: Array<{ keywords: string[]; src: string }> = [
  {
    keywords: ['trolley', 'haulage', 'freight'],
    src: '/src/assets/images/hydraulic_trolley_1797500474853.jpg',
  },
  {
    keywords: ['disc harrow', 'harrow', 'disc'],
    src: '/src/assets/images/tractor_disc_harrow_1797588743388.jpg',
  },
  {
    keywords: ['leveler', 'level', 'laser'],
    src: '/src/assets/images/tractor_leveler_1797588741061.jpg',
  },
  {
    keywords: ['drone', 'spray', 'sprayer'],
    src: '/src/assets/images/sprayer_drone_1797588743141.jpg',
  },
  {
    keywords: ['thresher', 'threshers'],
    src: '/src/assets/images/crop_thresher_1797500476240.jpg',
  },
  {
    keywords: ['rotavator', 'rotarvator', 'rotary'],
    src: '/src/assets/images/rotavator_tiller_1797500476933.jpg',
  },
  {
    keywords: ['combine', 'harvester'],
    src: '/src/assets/images/combine_harvester_1797500476111.jpg',
  },
  {
    keywords: ['plowing', 'cultivator', 'deep tillage', 'tractor plowing'],
    src: '/src/assets/images/tractor_plowing_1797500475860.jpg',
  },
  {
    keywords: ['seed drill', 'seeder', 'happy', 'zero-till'],
    src: '/src/assets/images/happy_seed_drill_1797500476285.jpg',
  },
];

export function resolveMachineryPhotoUrl(
  serviceId?: string,
  title?: string,
  customImageUrl?: string
): string | null {
  if (customImageUrl && customImageUrl.trim()) {
    return customImageUrl.trim();
  }
  const haystack = `${serviceId || ''} ${title || ''}`.toLowerCase();

  for (const entry of GENERATED_MACHINERY_PHOTOS) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      return entry.src;
    }
  }

  if (haystack.includes('tractor')) {
    return '/src/assets/images/tractor_plowing_1797500475860.jpg';
  }

  return null;
}

function SprayerIllustration() {
  return (
    <svg
      viewBox="0 0 400 300"
      className="w-full h-full object-cover"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="spraySky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="55%" stopColor="#115e59" />
          <stop offset="100%" stopColor="#064e3b" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#spraySky)" />
      {/* Sunlit Horizon */}
      <circle cx="325" cy="65" r="34" fill="#fbbf24" opacity="0.28" />
      <circle cx="325" cy="65" r="20" fill="#fde68a" opacity="0.55" />
      {/* Crop Rows */}
      <rect x="0" y="195" width="400" height="105" fill="#14532d" />
      <path d="M0 215 Q100 205 200 215 T400 215" stroke="#22c55e" strokeWidth="4" fill="none" opacity="0.5" />
      <path d="M0 245 Q100 235 200 245 T400 245" stroke="#4ade80" strokeWidth="4" fill="none" opacity="0.45" />
      <path d="M0 275 Q100 265 200 275 T400 275" stroke="#22c55e" strokeWidth="4" fill="none" opacity="0.4" />
      {/* Wide 24-Nozzle Spray Boom */}
      <rect x="36" y="142" width="328" height="7" rx="3.5" fill="#e2e8f0" />
      {[54, 96, 138, 262, 304, 346].map((x) => (
        <g key={x}>
          <rect x={x - 2} y="149" width="4" height="8" fill="#fbbf24" />
          <polygon
            points={`${x},157 ${x - 16},208 ${x + 16},208`}
            fill="#bae6fd"
            opacity="0.34"
          />
        </g>
      ))}
      {/* Tank & Tractor Mount */}
      <rect x="166" y="102" width="68" height="46" rx="12" fill="#facc15" />
      <rect x="174" y="110" width="52" height="14" rx="4" fill="#0f172a" opacity="0.2" />
      <rect x="180" y="88" width="40" height="16" rx="6" fill="#0f172a" />
      {/* Wheels */}
      <circle cx="164" cy="178" r="24" fill="#0f172a" stroke="#64748b" strokeWidth="5" />
      <circle cx="164" cy="178" r="9" fill="#fbbf24" />
      <circle cx="236" cy="178" r="24" fill="#0f172a" stroke="#64748b" strokeWidth="5" />
      <circle cx="236" cy="178" r="9" fill="#fbbf24" />
    </svg>
  );
}

function LaserLevelerIllustration() {
  return (
    <svg
      viewBox="0 0 400 300"
      className="w-full h-full object-cover"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="laserSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="60%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#laserSky)" />
      {/* Soil Plane */}
      <rect x="0" y="200" width="400" height="100" fill="#78350f" />
      <line x1="0" y1="200" x2="400" y2="200" stroke="#f59e0b" strokeWidth="2.5" opacity="0.65" />
      {/* Tripod Laser Transmitter (Left) */}
      <line x1="72" y1="115" x2="52" y2="202" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
      <line x1="72" y1="115" x2="92" y2="202" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
      <line x1="72" y1="115" x2="72" y2="205" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
      <rect x="58" y="92" width="28" height="24" rx="5" fill="#facc15" />
      <circle cx="72" cy="104" r="5" fill="#ef4444" />
      {/* Precision Laser Beam */}
      <line
        x1="86"
        y1="104"
        x2="262"
        y2="104"
        stroke="#ef4444"
        strokeWidth="3"
        strokeDasharray="8 5"
      />
      <circle cx="262" cy="104" r="7" fill="#ef4444" opacity="0.85" />
      {/* Laser Receiver Mast + Scraper Bucket (Right) */}
      <rect x="258" y="96" width="8" height="72" rx="3" fill="#e2e8f0" />
      <rect x="250" y="92" width="24" height="18" rx="4" fill="#10b981" />
      {/* Scraper Blade */}
      <path d="M195 198 L215 156 L310 156 L320 198 Z" fill="#f59e0b" />
      <rect x="172" y="168" width="44" height="8" rx="3" fill="#cbd5e1" />
      <circle cx="312" cy="186" r="20" fill="#0f172a" stroke="#94a3b8" strokeWidth="4" />
      <circle cx="312" cy="186" r="7" fill="#f59e0b" />
    </svg>
  );
}

function DefaultMachineryIllustration() {
  return (
    <svg
      viewBox="0 0 400 300"
      className="w-full h-full object-cover"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="farmGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#065f46" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#farmGrad)" />
      <rect x="0" y="210" width="400" height="90" fill="#14532d" opacity="0.7" />
      <rect x="115" y="128" width="125" height="58" rx="10" fill="#ef4444" />
      <rect x="145" y="84" width="70" height="48" rx="8" fill="#e2e8f0" opacity="0.92" />
      <rect x="155" y="92" width="50" height="28" rx="4" fill="#0f172a" opacity="0.8" />
      <rect x="224" y="102" width="8" height="30" rx="3" fill="#1e293b" />
      <circle cx="136" cy="192" r="32" fill="#0f172a" stroke="#fbbf24" strokeWidth="5" />
      <circle cx="136" cy="192" r="12" fill="#fbbf24" />
      <circle cx="242" cy="202" r="21" fill="#0f172a" stroke="#cbd5e1" strokeWidth="4" />
      <circle cx="242" cy="202" r="7" fill="#fbbf24" />
    </svg>
  );
}

interface MachineryVisualProps {
  serviceId?: string;
  title?: string;
  imageUrl?: string;
  alt: string;
  className?: string;
  priceText?: string;
  subPriceText?: string;
}

export const MachineryVisual: React.FC<MachineryVisualProps> = ({
  serviceId,
  title,
  imageUrl,
  alt,
  className = 'aspect-[4/3] w-full rounded-2xl',
  priceText,
  subPriceText,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [serviceId, title, imageUrl]);
  const photoSrc = !imgFailed ? resolveMachineryPhotoUrl(serviceId, title, imageUrl) : null;
  const haystack = `${serviceId || ''} ${title || ''}`.toLowerCase();

  return (
    <div className={`relative overflow-hidden bg-slate-900 select-none ${className}`}>
      {photoSrc ? (
        <img
          src={photoSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : haystack.includes('spray') || haystack.includes('drone') ? (
        <SprayerIllustration />
      ) : haystack.includes('laser') || haystack.includes('level') ? (
        <LaserLevelerIllustration />
      ) : (
        <DefaultMachineryIllustration />
      )}

      {(priceText || subPriceText) && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent px-3.5 pt-8 pb-3 flex items-end justify-between gap-2 text-white tabular-nums">
          {priceText && (
            <span className="font-black text-base sm:text-lg leading-none text-amber-300 drop-shadow-sm">
              {priceText}
            </span>
          )}
          {subPriceText && (
            <span className="text-[11px] font-bold text-emerald-200 leading-none truncate">
              {subPriceText}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
