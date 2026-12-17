import React from 'react';

export function Badge({
  children,
  variant = 'neutral',
  size = 'md',
  className = '',
}) {
  const sizeClasses = {
    sm: 'px-2 py-0.5 text-[10px]',
    md: 'px-2.5 py-1 text-xs',
    lg: 'px-3 py-1.5 text-sm',
  };

  const variantClasses = {
    neutral: 'bg-surface-100 text-surface-700 border border-surface-200',
    primary: 'bg-brand-50 text-brand-700 border border-brand-200 font-semibold',
    success: 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold',
    warning: 'bg-amber-50 text-amber-700 border border-amber-200 font-semibold',
    danger: 'bg-rose-50 text-rose-700 border border-rose-200 font-semibold',
    info: 'bg-sky-50 text-sky-700 border border-sky-200 font-semibold',
    purple: 'bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center justify-center font-medium rounded-full ${sizeClasses[size] || sizeClasses.md} ${variantClasses[variant] || variantClasses.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
