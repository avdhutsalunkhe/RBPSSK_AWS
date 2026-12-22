import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ExternalLink, ArrowRight, X, Command } from 'lucide-react';
import { api } from '../../services/api';

export function QuickLaunchModal({ isOpen, onClose }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [portals, setPortals] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setTimeout(() => inputRef.current?.focus(), 40);
    api
      .get('/api/portals')
      .then((res) => setPortals(Array.isArray(res) ? res : res?.portals || []))
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const pages = [
    { id: 'pg-dash', name: 'My Portals Dashboard', path: '/dashboard', type: 'Page' },
    { id: 'pg-workplace', name: 'Workplace Hub (Tickets, Circulars, Directory, Rooms)', path: '/workplace', type: 'Page' },
    { id: 'pg-links', name: 'Personal Links', path: '/personal-links', type: 'Page' },
  ];

  const q = query.trim().toLowerCase();
  const filteredPages = pages.filter((p) => !q || p.name.toLowerCase().includes(q));
  const filteredPortals = portals.filter(
    (p) =>
      !q ||
      p.name?.toLowerCase().includes(q) ||
      p.category?.toLowerCase().includes(q) ||
      p.subtitle?.toLowerCase().includes(q)
  );

  const launchPortal = (p) => {
    onClose();
    if (p.url) window.open(p.url, '_blank', 'noopener,noreferrer');
    else navigate(`/portals/${p.id}`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-surface-900/60 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4" onClick={onClose}>
      <div
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-surface-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-surface-100">
          <Search className="w-4 h-4 text-surface-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a portal name, department, or page..."
            className="flex-1 text-sm bg-transparent text-surface-900 focus:outline-none"
          />
          <button onClick={onClose} className="p-1 text-surface-400 hover:text-surface-700 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {filteredPortals.map((p) => (
            <button
              key={p.id}
              onClick={() => launchPortal(p)}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-brand-50 text-left transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-surface-900 truncate">{p.name}</p>
                <p className="text-xs text-surface-500 truncate">{p.category || 'Enterprise Portal'}</p>
              </div>
              <ExternalLink className="w-4 h-4 text-brand-600 shrink-0" />
            </button>
          ))}

          {filteredPages.map((pg) => (
            <button
              key={pg.id}
              onClick={() => {
                onClose();
                navigate(pg.path);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-surface-100 text-left transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-surface-800 truncate">{pg.name}</p>
                <p className="text-[0.65rem] text-surface-400 uppercase font-bold">{pg.type}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-surface-400 shrink-0" />
            </button>
          ))}

          {filteredPortals.length === 0 && filteredPages.length === 0 && (
            <div className="py-8 text-center text-xs text-surface-400">No matching portals or pages found.</div>
          )}
        </div>

        <div className="px-4 py-2 bg-surface-50 border-t border-surface-100 text-[0.7rem] text-surface-400 flex items-center justify-between">
          <span className="inline-flex items-center gap-1">
            <Command className="w-3 h-3" /> Quick Launcher
          </span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
}
