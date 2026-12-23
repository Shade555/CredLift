"use client";

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F1B2D] text-white shadow-sm ring-1 ring-white/10">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4.5 16.5A8 8 0 0 1 18.7 10"
            stroke="#94A3B8"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M8.5 17.5A5 5 0 0 1 12 10.2"
            stroke="#2D5BFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.3"
          />
          <path
            d="M11 16L14.5 12.5L16.5 14.5L20 9.5"
            stroke="#10B981"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17.2 9.5H20V12.3"
            stroke="#10B981"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="text-[16px] font-bold tracking-tight text-[#0F1B2D]">
            Cred<span className="text-[#2D5BFF]">Lift</span>
          </div>
          <div className="text-[10px] font-medium uppercase tracking-[0.09em] text-[#5A6B82]">
            Credit Health Engine
          </div>
        </div>
      )}
    </div>
  );
}
