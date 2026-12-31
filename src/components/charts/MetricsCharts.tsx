import { useId, useState } from 'react';
import { m } from 'motion/react';

/** The text alternative for a drawn chart: its title and every value in it. */
function describe(title: string, points: Array<{ label: string; value: string | number }>): string {
  return `${title}. ${points.map((p) => `${p.label}: ${p.value}`).join(', ')}.`;
}

export interface ChartDataPoint {
  label: string;
  shortLabel?: string;
  value: number;
  color?: string;
  meta?: string;
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
  meta?: string;
}

export interface TrendPoint {
  label: string;
  value: number;
  secondaryValue?: number;
  meta?: string;
}

export function VerticalBarChart({
  data,
  height = 220,
  valueFormatter = (v) => String(v),
  emptyMessage = 'No data available for this metric.',
  ariaLabel = 'Bar chart',
}: {
  data: ChartDataPoint[];
  height?: number;
  valueFormatter?: (v: number) => string;
  emptyMessage?: string;
  ariaLabel?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return <p className="py-10 text-center text-xs text-slate-600">{emptyMessage}</p>;
  }

  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const niceMax = Math.max(4, Math.ceil(maxVal / 4) * 4);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => niceMax * t);

  const svgWidth = Math.max(440, data.length * 64);
  const padLeft = 36;
  const padRight = 16;
  const padTop = 24;
  const padBottom = 42;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const slotW = plotW / data.length;
  const barW = Math.min(34, Math.max(16, slotW * 0.56));

  const hoveredItem = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="relative w-full">
      {hoveredItem && (
        <div
          aria-hidden="true"
          className="mb-2 flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
        >
          <span className="font-semibold text-ink truncate">{hoveredItem.label}</span>
          <span className="font-mono font-bold text-brand tabular-nums ml-3 shrink-0">
            {valueFormatter(hoveredItem.value)}
            {hoveredItem.meta ? ` · ${hoveredItem.meta}` : ''}
          </span>
        </div>
      )}

      <div className="w-full overflow-x-auto" tabIndex={0} role="group" aria-label={ariaLabel}>
        <svg
          viewBox={`0 0 ${svgWidth} ${height}`}
          role="img"
          aria-label={describe(ariaLabel, data.map((d) => ({ label: d.label, value: valueFormatter(d.value) })))}
          className="w-full h-auto min-w-[520px]"
        >
          {/* Horizontal gridlines + Y ticks */}
          {ticks.map((tick, i) => {
            const y = padTop + plotH - (tick / niceMax) * plotH;
            return (
              <g key={`${tick}-${i}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke={tick === 0 ? '#CBD5E1' : '#E2E8F0'}
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-600 text-[11px] font-mono"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {data.map((d, idx) => {
            const barH = d.value > 0 ? Math.max(4, (d.value / niceMax) * plotH) : 0;
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const y = padTop + plotH - barH;
            const isHovered = hoveredIdx === idx;
            const fill = d.color ?? '#15803D';

            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                
              >
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                />
                {barH > 0 && (
                  <m.rect
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.25, delay: idx * 0.025 }}
                    style={{ transformOrigin: `${x + barW / 2}px ${padTop + plotH}px` }}
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={4}
                    fill={fill}
                    opacity={hoveredIdx === null || isHovered ? 1 : 0.45}
                  />
                )}
                <text
                  x={x + barW / 2}
                  y={Math.max(12, y - 6)}
                  textAnchor="middle"
                  className="fill-ink text-[11px] font-bold"
                >
                  {valueFormatter(d.value)}
                </text>
                <text
                  x={x + barW / 2}
                  y={padTop + plotH + 16}
                  textAnchor="middle"
                  className={`text-[11px] font-semibold ${
                    isHovered ? 'fill-brand' : 'fill-slate-600'
                  }`}
                >
                  {d.shortLabel ?? d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function DonutChart({
  segments,
  centerLabel,
  centerValue,
  emptyMessage = 'No records to chart.',
  ariaLabel = 'Distribution donut chart',
}: {
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string | number;
  emptyMessage?: string;
  ariaLabel?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  if (segments.length === 0) {
    return <p className="py-10 text-center text-xs text-slate-600">{emptyMessage}</p>;
  }

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  const activeSeg = hoveredIdx !== null ? segments[hoveredIdx] : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 160 160" role="img" aria-label={describe(ariaLabel, segments)} className="h-full w-full -rotate-90">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="#F1F5F9"
            strokeWidth={18}
          />
          {total > 0 &&
            segments.map((seg, idx) => {
              if (seg.value <= 0) return null;
              const fraction = seg.value / total;
              const dashLen = Math.max(2, fraction * circumference);
              const dashOffset = -cumulative * circumference;
              cumulative += fraction;
              const isHovered = hoveredIdx === idx;

              return (
                <circle
                  key={seg.label}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isHovered ? 22 : 18}
                  strokeDasharray={`${dashLen} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  opacity={hoveredIdx === null || isHovered ? 1 : 0.45}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="transition-all duration-150"
                />
              );
            })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span className="text-xl font-bold text-ink tabular-nums leading-none">
            {activeSeg ? activeSeg.value : centerValue}
          </span>
          <span className="mt-1 text-xs font-semibold text-slate-600 leading-tight max-w-[96px]">
            {activeSeg ? activeSeg.label : centerLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {segments.map((seg, idx) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={seg.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-default ${
                isHovered ? 'bg-slate-50' : ''
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.color }}
                  aria-hidden="true"
                />
                <span className="font-semibold text-ink truncate">{seg.label}</span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
                <span className="font-bold text-ink">{seg.value}</span>
                <span className="w-9 text-right text-slate-600">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HorizontalBarChart({
  data,
  valueFormatter = (v) => String(v),
  emptyMessage = 'No records to display.',
}: {
  data: ChartDataPoint[];
  valueFormatter?: (v: number) => string;
  emptyMessage?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return <p className="py-8 text-center text-xs text-slate-600">{emptyMessage}</p>;
  }

  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="space-y-3">
      {data.map((item, idx) => {
        const pct = Math.min(100, Math.round((item.value / maxVal) * 100));
        const isHovered = hoveredIdx === idx;
        return (
          <div
            key={item.label}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            className={`rounded-md p-2 -mx-2 transition-colors ${
              isHovered ? 'bg-slate-50' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
              <span className="font-semibold text-ink truncate">{item.label}</span>
              <span className="font-mono font-bold text-ink tabular-nums shrink-0">
                {valueFormatter(item.value)}
                {item.meta ? (
                  <span className="font-normal text-slate-600 ml-1.5">({item.meta})</span>
                ) : null}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <m.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.25, delay: idx * 0.03 }}
                style={{
                  transformOrigin: 'left',
                  width: `${item.value > 0 ? Math.max(4, pct) : 0}%`,
                  backgroundColor: item.color ?? '#15803D',
                }}
                className="h-full rounded-full"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TrendAreaChart({
  data,
  primaryLabel,
  secondaryLabel,
  primaryColor = '#15803D',
  secondaryColor = '#D97706',
  height = 200,
  ariaLabel = 'Trend chart',
}: {
  data: TrendPoint[];
  primaryLabel: string;
  secondaryLabel?: string;
  primaryColor?: string;
  secondaryColor?: string;
  height?: number;
  ariaLabel?: string;
}) {
  const gradId = useId();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return <p className="py-10 text-center text-xs text-slate-600">No trend data available.</p>;
  }

  const maxVal = Math.max(
    2,
    ...data.map((d) => Math.max(d.value, d.secondaryValue ?? 0)),
  );
  const niceMax = Math.ceil(maxVal / 2) * 2;
  const ticks = [0, niceMax / 2, niceMax];

  const svgW = 760;
  const padL = 34;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = height - padT - padB;

  const getX = (i: number) =>
    data.length === 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW;
  const getY = (v: number) => padT + plotH - (v / niceMax) * plotH;

  const primaryPoints = data.map((d, i) => `${getX(i)},${getY(d.value)}`).join(' ');
  const areaPath = `M ${getX(0)},${padT + plotH} L ${data
    .map((d, i) => `${getX(i)},${getY(d.value)}`)
    .join(' L ')} L ${getX(data.length - 1)},${padT + plotH} Z`;

  const hasSecondary = Boolean(secondaryLabel) && data.some((d) => d.secondaryValue !== undefined);
  const secondaryPoints = hasSecondary
    ? data.map((d, i) => `${getX(i)},${getY(d.secondaryValue ?? 0)}`).join(' ')
    : '';

  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: primaryColor }} />
            {primaryLabel}
          </span>
          {hasSecondary && secondaryLabel && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: secondaryColor }} />
              {secondaryLabel}
            </span>
          )}
        </div>
        {hovered && (
          <div className="font-mono text-xs font-semibold text-ink tabular-nums">
            {hovered.label}: {hovered.value}
            {hasSecondary && hovered.secondaryValue !== undefined
              ? ` / ${hovered.secondaryValue}`
              : ''}
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto" tabIndex={0} role="group" aria-label={ariaLabel}>
      <svg viewBox={`0 0 ${svgW} ${height}`} role="img" aria-label={describe(ariaLabel, data.map((d) => ({ label: d.label, value: hasSecondary ? `${d.value} ${primaryLabel}, ${d.secondaryValue} ${secondaryLabel}` : d.value })))} className="h-auto w-full min-w-[520px]">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primaryColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={primaryColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {ticks.map((tick, idx) => {
          const y = getY(tick);
          return (
            <g key={`${tick}-${idx}`}>
              <line
                x1={padL}
                y1={y}
                x2={svgW - padR}
                y2={y}
                stroke={tick === 0 ? '#CBD5E1' : '#E2E8F0'}
                strokeDasharray={tick === 0 ? undefined : '3 3'}
              />
              <text x={padL - 8} y={y + 3.5} textAnchor="end" className="fill-slate-600 text-[11px] font-mono">
                {tick}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${gradId})`} />
        <polyline
          fill="none"
          stroke={primaryColor}
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={primaryPoints}
        />

        {hasSecondary && (
          <polyline
            fill="none"
            stroke={secondaryColor}
            strokeWidth={2}
            strokeDasharray="4 3"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={secondaryPoints}
          />
        )}

        {data.map((d, i) => {
          const cx = getX(i);
          const cy = getY(d.value);
          const isHovered = hoveredIdx === i;
          return (
            <g
              key={d.label}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              
            >
              {isHovered && (
                <line
                  x1={cx}
                  y1={padT}
                  x2={cx}
                  y2={padT + plotH}
                  stroke="#94A3B8"
                  strokeDasharray="2 2"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 5 : 3.5}
                fill="#FFFFFF"
                stroke={primaryColor}
                strokeWidth={2.2}
              />
              {hasSecondary && d.secondaryValue !== undefined && (
                <circle
                  cx={cx}
                  cy={getY(d.secondaryValue)}
                  r={isHovered ? 4.5 : 3}
                  fill="#FFFFFF"
                  stroke={secondaryColor}
                  strokeWidth={2}
                />
              )}
              <rect
                x={cx - 24}
                y={padT}
                width={48}
                height={plotH}
                fill="transparent"
              />
              <text
                x={cx}
                y={padT + plotH + 18}
                textAnchor="middle"
                className={`text-[11px] font-semibold ${
                  isHovered ? 'fill-brand' : 'fill-slate-600'
                }`}
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      </div>
    </div>
  );
}
