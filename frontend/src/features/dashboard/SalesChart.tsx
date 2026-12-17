import { formatMoney } from '../../lib/utils';

interface SalesChartProps {
  data: { date: string; total: number }[];
}

export function SalesChart({ data }: SalesChartProps) {
  const width = 640;
  const height = 220;
  const padding = { top: 16, right: 16, bottom: 30, left: 44 };
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;

  const rawMax = Math.max(0, ...data.map((point) => point.total));
  const max = Math.max(10, Math.ceil(rawMax / 10) * 10);

  const stepX = data.length > 1 ? innerWidth / (data.length - 1) : 0;
  const points = data.map((point, index) => ({
    ...point,
    x: padding.left + index * stepX,
    y: padding.top + innerHeight - (point.total / max) * innerHeight,
  }));

  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(' ');
  const first = points[0];
  const last = points[points.length - 1];
  const area =
    first && last
      ? `${line} L${last.x.toFixed(1)},${(padding.top + innerHeight).toFixed(1)} L${first.x.toFixed(1)},${(padding.top + innerHeight).toFixed(1)} Z`
      : '';

  const gridLines = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="px-2 pb-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-56 w-full"
        role="img"
        aria-label="Ventas de los últimos 14 días"
      >
        <defs>
          <linearGradient id="sales-gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
          </linearGradient>
        </defs>

        {gridLines.map((ratio) => {
          const y = padding.top + innerHeight * ratio;
          const value = max * (1 - ratio);
          return (
            <g key={ratio}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <text
                x={padding.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[9px] dark:fill-slate-500"
              >
                ${Math.round(value)}
              </text>
            </g>
          );
        })}

        {area && <path d={area} fill="url(#sales-gradient)" />}
        {line && (
          <path
            d={line}
            fill="none"
            stroke="#2563eb"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((point, index) => (
          <g key={point.date}>
            <circle cx={point.x} cy={point.y} r={3.5} fill="#2563eb" className="stroke-white dark:stroke-slate-900" strokeWidth={2}>
              <title>{`${point.date}: ${formatMoney(point.total)}`}</title>
            </circle>
            {index % 2 === 0 && (
              <text
                x={point.x}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-400 text-[9px] dark:fill-slate-500"
              >
                {new Date(`${point.date}T00:00:00`).toLocaleDateString('es-EC', {
                  day: '2-digit',
                  month: 'short',
                })}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
