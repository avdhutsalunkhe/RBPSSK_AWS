import React from 'react';
import { Loader2 } from 'lucide-react';

export function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  onClick,
  icon: Icon,
  ...props
}) {
  const baseClasses = "inline-flex items-center justify-center font-medium rounded-xl transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed select-none active:scale-[0.98]";

  const sizeClasses = {
    sm: "px-3 py-1.5 text-xs gap-1.5",
    md: "px-4 py-2.5 text-sm gap-2",
    lg: "px-5 py-3 text-base gap-2.5",
    icon: "p-2 text-sm",
  };

  const variantClasses = {
    primary: "bg-brand-600 hover:bg-brand-700 text-white shadow-soft focus:ring-brand-500",
    secondary: "bg-surface-100 hover:bg-surface-200 text-surface-700 focus:ring-surface-400 border border-surface-200",
    outline: "bg-transparent hover:bg-surface-100 text-surface-700 border border-surface-300 focus:ring-brand-500",
    danger: "bg-rose-600 hover:bg-rose-700 text-white shadow-soft focus:ring-rose-500",
    ghost: "bg-transparent hover:bg-surface-100 text-surface-600 hover:text-surface-900 focus:ring-surface-400",
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={`${baseClasses} ${sizeClasses[size] || sizeClasses.md} ${variantClasses[variant] || variantClasses.primary} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : Icon ? (
        <Icon className="w-4 h-4 flex-shrink-0" />
      ) : null}
      {children}
    </button>
  );
}
