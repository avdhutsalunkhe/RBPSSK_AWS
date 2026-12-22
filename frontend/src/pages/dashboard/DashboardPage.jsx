import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutGrid, Sparkles, FolderSearch, Lock, Cake } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PortalCard } from '../../components/portals/PortalCard';
import { CredentialModal } from '../../components/vault/CredentialModal';
import { SearchInput } from '../../components/common/SearchInput';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { api } from '../../services/api';
import { t, translateBatch } from '../../utils/i18n';

export function DashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [portals, setPortals] = useState([]);
  const [lockedPortals, setLockedPortals] = useState([]);
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [healthStatuses, setHealthStatuses] = useState({});
  const [celebrations, setCelebrations] = useState({ birthdays: [], anniversaries: [] });
  const [qrPortal, setQrPortal] = useState(null);
  const [requestPortal, setRequestPortal] = useState(null);
  const [requestReason, setRequestReason] = useState('');
  const [requesting, setRequesting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [activePortalForVault, setActivePortalForVault] = useState(null);
  const [lang, setLang] = useState(() => localStorage.getItem('rbpssk_lang') || 'en');
  const [translatedMap, setTranslatedMap] = useState({});

  useEffect(() => {
    const onLang = (e) => setLang(e.detail || 'en');
    window.addEventListener('rbpssk:lang', onLang);
    return () => window.removeEventListener('rbpssk:lang', onLang);
  }, []);

  useEffect(() => {
    if (lang === 'en' || portals.length === 0) {
      setTranslatedMap({});
      return;
    }
    const strings = [];
    portals.forEach((p) => {
      if (p.name) strings.push(p.name);
      if (p.subtitle) strings.push(p.subtitle);
    });
    translateBatch(strings, lang).then(setTranslatedMap).catch(() => {});
  }, [lang, portals]);

  // Load user's authorized portals, preferences, health status, and celebrations
  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/api/portals').catch(() => ({ portals: [], lockedPortals: [] })),
      api.get('/api/preferences').catch(() => ({ favoritePortalIds: [] })),
      api.get('/api/portals/health-status').catch(() => ({ statuses: {} })),
      api.get('/api/workplace/celebrations').catch(() => ({ birthdays: [], anniversaries: [] }))
    ])
      .then(([portalRes, prefsRes, healthRes, celebRes]) => {
        const portalList = Array.isArray(portalRes) ? portalRes : (portalRes?.portals || []);
        setPortals(portalList);
        setLockedPortals(Array.isArray(portalRes?.lockedPortals) ? portalRes.lockedPortals : []);
        setFavoriteIds(Array.isArray(prefsRes?.favoritePortalIds) ? prefsRes.favoritePortalIds : []);
        setHealthStatuses(healthRes?.statuses || {});
        setCelebrations(celebRes || { birthdays: [], anniversaries: [] });
      })
      .finally(() => setLoading(false));
  }, []);

  const handleToggleFavorite = async (portalId) => {
    const next = favoriteIds.includes(portalId)
      ? favoriteIds.filter((id) => id !== portalId)
      : [...favoriteIds, portalId];
    setFavoriteIds(next);
    await api.put('/api/preferences', { favoritePortalIds: next }).catch(() => {});
  };

  const handleSubmitAccessRequest = async (e) => {
    e.preventDefault();
    if (!requestPortal) return;
    setRequesting(true);
    try {
      await api.post('/api/workplace/access-requests', {
        portalId: requestPortal.id,
        reason: requestReason
      });
      showToast(`Access request submitted for ${requestPortal.name}`, 'success');
      setRequestPortal(null);
      setRequestReason('');
    } catch (err) {
      showToast(err.message || 'Failed to submit access request', 'error');
    } finally {
      setRequesting(false);
    }
  };

  // Compute unique categories
  const categories = useMemo(() => {
    const set = new Set();
    portals.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['ALL', 'FAVORITES', ...Array.from(set)];
  }, [portals]);

  // Filter portals by category and search text, with favorites pinned first
  const filteredPortals = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return portals
      .filter((p) => {
        const matchCat =
          selectedCategory === 'ALL' ||
          (selectedCategory === 'FAVORITES' ? favoriteIds.includes(p.id) : p.category === selectedCategory);
        if (!matchCat) return false;
        if (!q) return true;
        return (
          p.name?.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (favoriteIds.includes(a.id) ? 0 : 1) - (favoriteIds.includes(b.id) ? 0 : 1));
  }, [portals, selectedCategory, searchQuery, favoriteIds]);

  return (
    <div className="space-y-6">
      {/* Welcome & Stats Hero Banner */}
      <div className="bg-gradient-to-r from-surface-900 via-surface-800 to-brand-950 rounded-3xl p-[clamp(1.25rem,2.5vw,2rem)] text-white shadow-soft-lg flex flex-wrap md:flex-nowrap items-start md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="absolute right-0 top-0 -mt-10 -mr-10 w-64 h-64 bg-brand-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="space-y-1.5 relative z-10 min-w-0 flex-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md text-[0.6875rem] font-semibold text-brand-200 border border-white/10">
            <Sparkles className="w-[1em] h-[1em]" />
            <span>{t(lang, 'secureWorkspace')}</span>
          </div>
          <h1 className="text-[clamp(1.35rem,2.2vw,1.875rem)] font-extrabold tracking-tight break-words">
            {t(lang, 'welcomeBack')} <span className="text-brand-300">{user?.displayName || user?.username}</span>
          </h1>
          <p className="text-xs sm:text-sm text-surface-300 max-w-xl">
            {t(lang, 'heroSubtitle')}
          </p>
        </div>

        {/* Quick Stat Badges */}
        <div className="flex flex-wrap items-center gap-3 relative z-10 shrink-0">
          <div className="bg-white/10 backdrop-blur-md border border-white/15 px-4 py-3 rounded-2xl text-left">
            <p className="text-[0.625rem] uppercase font-bold text-surface-300 tracking-wider">{t(lang, 'authorizedPortals')}</p>
            <p className="text-[clamp(1.25rem,2vw,1.5rem)] font-extrabold text-white mt-0.5">{portals.length}</p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 min-w-0">
        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 ${
                selectedCategory === cat
                  ? 'bg-brand-600 text-white shadow-soft'
                  : 'bg-white text-surface-600 hover:bg-surface-100 border border-surface-200/80'
              }`}
            >
              {cat === 'ALL' ? 'All Portals' : cat}
            </button>
          ))}
        </div>

        {/* Live Search */}
        <div className="w-full sm:w-72">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="Search portals..."
          />
        </div>
      </div>

      {/* Portal Cards Grid */}
      {loading ? (
        <div className="auto-grid-portals gap-6 sm:gap-7">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-48 rounded-2xl bg-white border border-surface-200/80 p-5 shadow-card animate-pulse flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <div className="w-12 h-12 bg-surface-100 rounded-xl"></div>
                <div className="w-16 h-5 bg-surface-100 rounded-full"></div>
              </div>
              <div className="space-y-2">
                <div className="w-3/4 h-4 bg-surface-100 rounded"></div>
                <div className="w-full h-3 bg-surface-100 rounded"></div>
              </div>
              <div className="w-full h-8 bg-surface-100 rounded-xl"></div>
            </div>
          ))}
        </div>
      ) : filteredPortals.length === 0 ? (
        <div className="text-center py-16 px-4 bg-white rounded-3xl border border-surface-200/80 shadow-card">
          <div className="w-16 h-16 rounded-2xl bg-surface-100 text-surface-400 mx-auto flex items-center justify-center mb-4">
            <FolderSearch className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-surface-900">No Portals Found</h3>
          <p className="mt-1 text-xs text-surface-500 max-w-sm mx-auto">
            {searchQuery
              ? `No portals matched '${searchQuery}'. Try resetting search or category filters.`
              : 'You do not have any authorized portals assigned. Please contact your administrator.'}
          </p>
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('ALL');
              }}
              className="mt-4 text-xs font-semibold text-brand-600 hover:underline"
            >
              Reset all filters
            </button>
          )}
        </div>
      ) : (
        <div className="auto-grid-portals gap-6 sm:gap-7">
          {filteredPortals.map((portal) => (
            <PortalCard
              key={portal.id}
              portal={
                lang !== 'en'
                  ? {
                      ...portal,
                      name: translatedMap[portal.name] || portal.name,
                      subtitle: translatedMap[portal.subtitle] || portal.subtitle
                    }
                  : portal
              }
              onOpenCredentials={setActivePortalForVault}
              isFavorite={favoriteIds.includes(portal.id)}
              onToggleFavorite={handleToggleFavorite}
              healthStatus={healthStatuses[portal.id]}
              onOpenQr={setQrPortal}
            />
          ))}
        </div>
      )}

      {/* Celebrations Widget (Birthdays & Work Anniversaries) */}
      {(celebrations.birthdays?.length > 0 || celebrations.anniversaries?.length > 0) && (
        <div className="bg-white rounded-3xl p-5 border border-surface-200/80 shadow-card flex flex-wrap items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Cake className="w-5 h-5" />
          </div>
          <div className="text-xs space-y-0.5">
            <p className="font-bold text-surface-900">Today&apos;s Celebrations</p>
            {celebrations.birthdays?.length > 0 && (
              <p className="text-surface-600">
                Happy Birthday: <span className="font-semibold">{celebrations.birthdays.map((b) => b.displayName).join(', ')}</span>
              </p>
            )}
            {celebrations.anniversaries?.length > 0 && (
              <p className="text-surface-600">
                Work Anniversary: <span className="font-semibold">{celebrations.anniversaries.map((a) => a.displayName).join(', ')}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Locked Portals — Self-Service Access Request */}
      {lockedPortals.length > 0 && (
        <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
          <div>
            <h3 className="text-sm font-bold text-surface-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-surface-400" /> Other Enterprise Portals (Request Access)
            </h3>
            <p className="text-xs text-surface-500 mt-0.5">
              Need access to another system? Submit a quick request for Admin approval.
            </p>
          </div>
          <div className="auto-grid-cards gap-3">
            {lockedPortals.map((lp) => (
              <div key={lp.id} className="p-4 rounded-2xl border border-surface-200 bg-surface-50/60 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-surface-900 truncate">{lp.name}</p>
                  <p className="text-[0.6875rem] text-surface-500 truncate">{lp.category || 'Enterprise'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRequestPortal(lp)}
                  className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shrink-0"
                >
                  Request
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Credential Vault Modal */}
      <CredentialModal
        portal={activePortalForVault}
        isOpen={!!activePortalForVault}
        onClose={() => setActivePortalForVault(null)}
      />

      {/* Portal QR Code Modal */}
      <Modal
        isOpen={!!qrPortal}
        onClose={() => setQrPortal(null)}
        title={qrPortal ? `${qrPortal.name} — QR Code` : 'QR Code'}
        subtitle="Scan with mobile camera to open this portal"
      >
        {qrPortal && (
          <div className="flex flex-col items-center gap-4 py-2">
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(qrPortal.targetUrl || qrPortal.url || 'https://rbpssk.in')}`}
              alt="Portal QR Code"
              className="w-52 h-52 rounded-xl border border-surface-200 p-2 bg-white"
            />
            <p className="text-xs text-surface-500 break-all text-center">
              {qrPortal.targetUrl || qrPortal.url}
            </p>
          </div>
        )}
      </Modal>

      {/* Request Access Modal */}
      <Modal
        isOpen={!!requestPortal}
        onClose={() => setRequestPortal(null)}
        title={requestPortal ? `Request Access: ${requestPortal.name}` : 'Request Access'}
      >
        <form onSubmit={handleSubmitAccessRequest} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-surface-700 mb-1">Reason for Access</label>
            <textarea
              rows={3}
              required
              value={requestReason}
              onChange={(e) => setRequestReason(e.target.value)}
              placeholder="Explain why you need access to this portal..."
              className="w-full px-3 py-2 rounded-xl border border-surface-200 text-xs focus:outline-none focus:border-brand-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setRequestPortal(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={requesting}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
