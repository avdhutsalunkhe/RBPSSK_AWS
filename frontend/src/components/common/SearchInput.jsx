import React, { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = "Search portals...",
  className = "",
  showShortcut = true,
}) {
  const inputRef = useRef(null);

  // Global hotkey: '/' to focus search
  useEffect(() => {
    if (!showShortcut) return;
    const handleKeyDown = (e) => {
      // Don't trigger if user is already typing in an input, textarea or contentEditable
      if (
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) ||
        document.activeElement?.isContentEditable
      ) {
        return;
      }
      if (e.key === '/' || (e.ctrlKey && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showShortcut]);

  return (
    <div className={`relative flex items-center w-full ${className}`}>
      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-surface-400">
        <Search className="w-4 h-4" />
      </div>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="block w-full pl-10 pr-16 py-2 bg-surface-100/80 hover:bg-surface-100 focus:bg-white text-sm text-surface-900 placeholder-surface-400 rounded-xl border border-transparent focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none transition-all duration-200"
      />
      <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center gap-1">
        {value ? (
          <button
            type="button"
            onClick={onClear}
            className="p-1 text-surface-400 hover:text-surface-700 rounded-lg hover:bg-surface-200 transition-colors"
            title="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : showShortcut ? (
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold text-surface-400 bg-surface-200 rounded border border-surface-300">
            /
          </kbd>
        ) : null}
      </div>
    </div>
  );
}
