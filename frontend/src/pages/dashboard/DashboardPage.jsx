import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutGrid, Sparkles, FolderSearch } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PortalCard } from '../../components/portals/PortalCard';
import { CredentialModal } from '../../components/vault/CredentialModal';
import { SearchInput } from '../../components/common/SearchInput';
import { api } from '../../services/api';

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [portals, setPortals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [activePortalForVault, setActivePortalForVault] = useState(null);

  // Load user's authorized portals from server
  useEffect(() => {
    setLoading(true);
    api
      .get('/api/portals')
      .catch(() => ({ portals: [] }))
      .then((portalRes) => {
        const portalList = Array.isArray(portalRes) ? portalRes : (portalRes?.portals || []);
        setPortals(portalList);
      })
      .finally(() => setLoading(false));
  }, []);

  // Compute unique categories
  const categories = useMemo(() => {
    const set = new Set();
    portals.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['ALL', ...Array.from(set)];
  }, [portals]);

  // Filter portals by category and search text
  const filteredPortals = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return portals.filter((p) => {
      const matchCat = selectedCategory === 'ALL' || p.category === selectedCategory;
      if (!matchCat) return false;
      if (!q) return true;
      return (
        p.name?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q)
      );
    });
  }, [portals, selectedCategory, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Welcome & Stats Hero Banner */}
      <div className="bg-gradient-to-r from-surface-900 via-surface-800 to-brand-950 rounded-3xl p-6 sm:p-8 text-white shadow-soft-lg flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="absolute right-0 top-0 -mt-10 -mr-10 w-64 h-64 bg-brand-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="space-y-1.5 relative z-10">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md text-[11px] font-semibold text-brand-200 border border-white/10">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Secure Enterprise Workspace</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome back, <span className="text-brand-300">{user?.displayName || user?.username}</span>
          </h1>
          <p className="text-xs sm:text-sm text-surface-300 max-w-xl">
            Access your authorized applications with client-side encrypted credentials and single-click launch.
          </p>
        </div>

        {/* Quick Stat Badges */}
        <div className="flex items-center gap-3 relative z-10">
          <div className="bg-white/10 backdrop-blur-md border border-white/15 px-4 py-3 rounded-2xl text-left">
            <p className="text-[10px] uppercase font-bold text-surface-300 tracking-wider">Authorized Portals</p>
            <p className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">{portals.length}</p>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-3 gap-6 sm:gap-7">
          {filteredPortals.map((portal) => (
            <PortalCard
              key={portal.id}
              portal={portal}
              onOpenCredentials={setActivePortalForVault}
            />
          ))}
        </div>
      )}

      {/* Credential Vault Modal */}
      <CredentialModal
        portal={activePortalForVault}
        isOpen={!!activePortalForVault}
        onClose={() => setActivePortalForVault(null)}
      />
    </div>
  );
}
