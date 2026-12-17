import React from 'react';

export function StatCard({
  title,
  value,
  unit,
  subtitle,
  icon: Icon,
  badge,
  badgeType = 'neutral',
  accentColor = 'brand',
  onClick,
  className = '',
}) {
  const accentBorders = {
    brand: 'border-l-4 border-l-brand-600',
    blue: 'border-l-4 border-l-sky-500',
    emerald: 'border-l-4 border-l-emerald-500',
    indigo: 'border-l-4 border-l-indigo-500',
    amber: 'border-l-4 border-l-amber-500',
    cyan: 'border-l-4 border-l-cyan-500',
    purple: 'border-l-4 border-l-purple-500',
    rose: 'border-l-4 border-l-rose-500',
  };

  const iconColors = {
    brand: 'text-brand-600 bg-brand-50',
    blue: 'text-sky-600 bg-sky-50',
    emerald: 'text-emerald-600 bg-emerald-50',
    indigo: 'text-indigo-600 bg-indigo-50',
    amber: 'text-amber-600 bg-amber-50',
    cyan: 'text-cyan-600 bg-cyan-50',
    purple: 'text-purple-600 bg-purple-50',
    rose: 'text-rose-600 bg-rose-50',
  };

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl p-5 border border-surface-200/80 shadow-card transition-all duration-200 ${
        accentBorders[accentColor] || accentBorders.brand
      } ${
        onClick ? 'cursor-pointer hover:shadow-card-hover hover:-translate-y-0.5' : ''
      } ${className}`}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-surface-500 uppercase tracking-wider">{title}</span>
        {badge && (
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
              badgeType === 'live'
                ? 'bg-emerald-100 text-emerald-800 animate-pulse'
                : 'bg-surface-100 text-surface-600'
            }`}
          >
            {badge}
          </span>
        )}
      </div>

      <div className="flex items-baseline gap-2 mb-2">
        <span className="text-2xl sm:text-3xl font-extrabold text-surface-900 tracking-tight">{value}</span>
        {unit && <span className="text-sm font-semibold text-surface-500">{unit}</span>}
      </div>

      <div className="flex items-center justify-between">
        {subtitle && <p className="text-xs text-surface-400 font-medium truncate">{subtitle}</p>}
        {Icon && (
          <div className={`p-2 rounded-xl flex-shrink-0 ${iconColors[accentColor] || iconColors.brand}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
    </div>
  );
}
