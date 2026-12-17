import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ExternalLink,
  Info,
  KeyRound,
  Copy,
  Check,
  ArrowLeft,
  Globe,
  Building2,
  User,
  Mail,
  Phone,
  FileText,
  ShieldCheck,
  Calendar,
  BookOpen,
  HelpCircle,
  FolderSearch,
  Sparkles,
  Layers,
  Clock,
  AlertCircle
} from 'lucide-react';
import { api, isSafeUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { CredentialModal } from '../../components/vault/CredentialModal';
import { Modal } from '../../components/common/Modal';
import { Badge } from '../../components/common/Badge';

export function PortalDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [portal, setPortal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modals & Popups
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadPortal() {
      setLoading(true);
      setError(null);
      try {
        const res = await api.get(`/api/portals/${id}`);
        if (isMounted) {
          setPortal(res?.portal || null);
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Portal could not be found or access is restricted.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }
    loadPortal();
    return () => {
      isMounted = false;
    };
  }, [id]);

  // Primary Launch Handler
  const handleLaunch = (e) => {
    if (e && e.stopPropagation) {
      e.stopPropagation();
    }

    if (!portal || !portal.url || !isSafeUrl(portal.url)) {
      showToast('Portal destination address is not configured or is unsafe.', 'error');
      return;
    }

    try {
      sessionStorage.setItem('rbpssk_last_portal_opened', portal.id);
    } catch (err) {}

    // Signal extension if applicable
    try {
      const parsed = new URL(portal.url);
      window.postMessage(
        {
          type: 'RBPSSK_PORTAL_LAUNCH',
          host: parsed.host,
          portalId: portal.id,
          url: portal.url,
        },
        '*'
      );
    } catch (err) {}

    let destination = portal.url;
    try {
      const u = new URL(destination);
      if (!u.searchParams.has('rbpssk_launch')) {
        u.searchParams.set('rbpssk_launch', '1');
      }
      destination = u.toString();
    } catch (err) {}

    if (portal.openInNewTab) {
      window.open(destination, '_blank', 'noopener,noreferrer');
    } else {
      window.location.assign(destination);
    }
  };

  // Whole-card banner navigation handler
  const handleBannerCardClick = (e) => {
    // Only launch if the click was not on an interactive control
    if (e.target.closest('button, a, input, select, textarea, [data-interactive="true"]')) {
      return;
    }
    handleLaunch(e);
  };

  const handleCopyUrl = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (!portal?.url) return;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(portal.url).then(
        () => {
          setCopiedUrl(true);
          showToast('Portal URL copied to clipboard!', 'success');
          setTimeout(() => setCopiedUrl(false), 2500);
        },
        () => {
          showToast('Failed to copy URL to clipboard', 'error');
        }
      );
    } else {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = portal.url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedUrl(true);
      showToast('Portal URL copied to clipboard!', 'success');
      setTimeout(() => setCopiedUrl(false), 2500);
    }
  };

  const handleOpenInfo = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setInfoModalOpen(true);
  };

  const handleOpenVault = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setVaultModalOpen(true);
  };

  // Skeleton Loading State
  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-12 animate-pulse">
        <div className="h-6 w-32 bg-surface-200 rounded-lg"></div>
        {/* Banner Skeleton */}
        <div className="w-full h-80 sm:h-96 rounded-3xl bg-surface-200"></div>
        {/* Description Skeleton */}
        <div className="space-y-3 bg-white p-6 rounded-2xl border border-surface-200">
          <div className="h-5 w-48 bg-surface-200 rounded"></div>
          <div className="h-4 w-full bg-surface-100 rounded"></div>
          <div className="h-4 w-5/6 bg-surface-100 rounded"></div>
        </div>
      </div>
    );
  }

  // Error / Not Found State
  if (error || !portal) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center">
        <div className="w-20 h-20 rounded-3xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center mb-5 border border-rose-100 shadow-soft">
          <FolderSearch className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-bold text-surface-900 tracking-tight">Portal Not Found</h2>
        <p className="mt-2 text-sm text-surface-600 max-w-md mx-auto leading-relaxed">
          {error || 'The requested enterprise portal does not exist, has been archived, or you lack authorization to view it.'}
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button onClick={() => navigate('/dashboard')} variant="secondary" icon={ArrowLeft}>
            Back to Dashboard
          </Button>
          {(user?.role === 'admin' || user?.role === 'superadmin') && (
            <Button onClick={() => navigate('/admin/portals')} variant="primary">
              Manage Portals
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Inactive Portal Warning for Admin
  const isInactive = !portal.isActive;

  const categoryLabel = portal.category || 'Enterprise Application';
  const displaySubtitle = portal.subtitle || 'Primary enterprise business portal';
  const hasBannerImage = !!portal.bannerImage;

  // Resolved banner background styling
  const bannerBgStyle = hasBannerImage
    ? {
        backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.45) 0%, rgba(15, 23, 42, 0.70) 50%, rgba(15, 23, 42, 0.94) 100%), url("${portal.bannerImage}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }
    : {
        backgroundImage: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #093322 100%)',
      };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16">
      {/* Top Breadcrumb & Status Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <button
          onClick={() => navigate('/dashboard')}
          className="inline-flex items-center gap-1.5 font-medium text-surface-600 hover:text-brand-600 transition-colors py-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Portals Directory</span>
        </button>

        <div className="flex items-center gap-2">
          {isInactive && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold border border-amber-200">
              Draft / Inactive
            </span>
          )}
          {(user?.role === 'admin' || user?.role === 'superadmin') && (
            <Link
              to={`/admin/portals/${portal.id}`}
              className="px-3 py-1 rounded-xl bg-surface-100 hover:bg-surface-200 text-surface-800 font-semibold border border-surface-300 transition-colors"
            >
              Edit in Admin
            </Link>
          )}
        </div>
      </div>

      {/* 2.2 & 2.3 Banner Card with Whole-Card Navigation */}
      <div
        onClick={handleBannerCardClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleLaunch(e);
          }
        }}
        tabIndex={0}
        role="link"
        aria-label={`Open ${portal.name} at ${portal.url}`}
        className="group relative w-full min-h-[340px] sm:min-h-[400px] rounded-3xl overflow-hidden shadow-2xl transition-all duration-300 cursor-pointer select-none focus:outline-none focus:ring-4 focus:ring-brand-500/40 border border-slate-700/40 flex flex-col justify-between p-6 sm:p-10"
        style={bannerBgStyle}
      >
        {/* Ambient Glow Gradient */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/20 pointer-events-none" />

        {/* Top Bar on Banner */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          {/* Category Pill */}
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-white/90 text-xs font-semibold tracking-wide uppercase shadow-sm">
            <Sparkles className="w-3 h-3 text-brand-300" />
            {categoryLabel}
          </span>

          {/* Quick Copy Link Action on Banner */}
          <button
            type="button"
            onClick={handleCopyUrl}
            data-interactive="true"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/20 text-white/85 hover:text-white text-xs font-medium transition-all shadow-sm"
            title="Copy portal destination address"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
          </button>
        </div>

        {/* Lower Banner Info & Main Actions */}
        <div className="relative z-10 space-y-5 pt-12 sm:pt-20">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight drop-shadow-md">
              {portal.name}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 font-medium leading-relaxed drop-shadow">
              {displaySubtitle}
            </p>
          </div>

          {/* Banner Action Bar */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {/* Primary Red Launch Button (Sugar Connect style) */}
            <button
              type="button"
              onClick={handleLaunch}
              data-interactive="true"
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-bold text-sm tracking-wide shadow-lg shadow-red-900/40 hover:shadow-red-800/60 transform hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer"
            >
              <span>Launch</span>
              <ExternalLink className="w-4 h-4" />
            </button>

            {/* In-app Info Action */}
            <button
              type="button"
              onClick={handleOpenInfo}
              data-interactive="true"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 active:bg-white/30 backdrop-blur-md border border-white/25 text-white font-semibold text-sm transition-all duration-200 shadow-md cursor-pointer"
              title="View full portal information and links without navigating"
            >
              <Info className="w-4 h-4 text-slate-200" />
              <span>Info</span>
            </button>

            {/* Optional Vault Action (Only when enabled and authorized) */}
            {portal.vaultEnabled !== false && portal.canAccessVault && (
              <button
                type="button"
                onClick={handleOpenVault}
                data-interactive="true"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/45 active:bg-emerald-600/60 backdrop-blur-md border border-emerald-400/40 text-emerald-100 font-semibold text-sm transition-all duration-200 shadow-md cursor-pointer"
                title="View and copy external saved credentials"
              >
                <KeyRound className="w-4 h-4 text-emerald-300" />
                <span>Vault</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2.4 Description and Overview */}
      {portal.description && portal.description.trim().length > 0 && (
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-soft">
          <div className="flex items-center gap-2.5 mb-3 text-surface-900">
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <h2 className="text-lg font-bold">About {portal.name}</h2>
          </div>
          <p className="text-surface-700 text-sm sm:text-base leading-relaxed whitespace-pre-line">
            {portal.description}
          </p>
        </section>
      )}

      {/* 2.5 Portal Information & Metadata */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-soft space-y-6">
        <div className="flex items-center gap-2.5 text-surface-900">
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <h2 className="text-lg font-bold">Portal Information & Operational Details</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
          {/* Portal Name & Category */}
          <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 space-y-1">
            <span className="text-[11px] uppercase tracking-wider font-bold text-surface-400 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" /> Department / Category
            </span>
            <p className="font-semibold text-surface-800">
              {portal.department ? `${portal.department} • ` : ''}
              {categoryLabel}
            </p>
          </div>

          {/* Destination URL */}
          <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 space-y-1">
            <span className="text-[11px] uppercase tracking-wider font-bold text-surface-400 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" /> Web Destination
            </span>
            <p className="font-mono text-xs text-brand-700 truncate" title={portal.url}>
              {portal.url || 'Not configured'}
            </p>
          </div>

          {/* Owner / Responsible Team */}
          {portal.owner && (
            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 space-y-1">
              <span className="text-[11px] uppercase tracking-wider font-bold text-surface-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> System Owner
              </span>
              <p className="font-semibold text-surface-800">{portal.owner}</p>
            </div>
          )}

          {/* Contact Person */}
          {portal.contactPerson && (
            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 space-y-1">
              <span className="text-[11px] uppercase tracking-wider font-bold text-surface-400 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Contact Person
              </span>
              <p className="font-semibold text-surface-800">{portal.contactPerson}</p>
            </div>
          )}

          {/* Support Email */}
          {portal.supportEmail && (
            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 space-y-1">
              <span className="text-[11px] uppercase tracking-wider font-bold text-surface-400 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> Support Email
              </span>
              <a
                href={`mailto:${portal.supportEmail}`}
                className="font-medium text-brand-600 hover:underline break-all"
              >
                {portal.supportEmail}
              </a>
            </div>
          )}

          {/* Support Phone */}
          {portal.supportPhone && (
            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 space-y-1">
              <span className="text-[11px] uppercase tracking-wider font-bold text-surface-400 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" /> Support Phone
              </span>
              <a
                href={`tel:${portal.supportPhone}`}
                className="font-medium text-surface-800 hover:text-brand-600"
              >
                {portal.supportPhone}
              </a>
            </div>
          )}

          {/* Timestamps */}
          {portal.createdAt && (
            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 space-y-1">
              <span className="text-[11px] uppercase tracking-wider font-bold text-surface-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> Registered Date
              </span>
              <p className="font-semibold text-surface-700">
                {new Date(portal.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </div>
          )}

          {portal.updatedAt && (
            <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 space-y-1">
              <span className="text-[11px] uppercase tracking-wider font-bold text-surface-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Last Updated
              </span>
              <p className="font-semibold text-surface-700">
                {new Date(portal.updatedAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </div>
          )}
        </div>

        {/* Access Instructions & Security Notes */}
        {(portal.instructions || portal.notes) && (
          <div className="pt-4 border-t border-surface-100 space-y-4">
            {portal.instructions && (
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/70 text-amber-900 space-y-1">
                <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-700" />
                  <span>Access & Login Instructions</span>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-line font-normal text-amber-950">
                  {portal.instructions}
                </p>
              </div>
            )}

            {portal.notes && (
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/70 text-blue-900 space-y-1">
                <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-blue-800">
                  <Info className="w-4 h-4 text-blue-700" />
                  <span>Security & System Notes</span>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-line font-normal text-blue-950">
                  {portal.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2.6 Links & Resources Section */}
      {portal.links && portal.links.length > 0 && (
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-soft space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 text-surface-900">
              <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-bold">Related Links & Resources</h2>
            </div>
            <span className="text-xs font-semibold text-surface-500">
              {portal.links.length} resource{portal.links.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {portal.links.map((link, idx) => (
              <a
                key={link.id || idx}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group p-4 rounded-2xl border border-surface-200/80 hover:border-brand-500 bg-surface-50/40 hover:bg-white hover:shadow-card transition-all duration-200 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-surface-900 group-hover:text-brand-600 transition-colors text-sm line-clamp-1">
                      {link.title}
                    </h3>
                    {link.type && (
                      <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-surface-200 text-surface-700 flex-shrink-0">
                        {link.type}
                      </span>
                    )}
                  </div>
                  {link.description && (
                    <p className="text-xs text-surface-500 leading-relaxed line-clamp-2">
                      {link.description}
                    </p>
                  )}
                </div>

                <div className="mt-3 pt-2.5 border-t border-surface-100 flex items-center justify-between text-xs text-brand-600 font-semibold group-hover:translate-x-0.5 transition-transform">
                  <span className="truncate max-w-[240px] text-[11px] font-mono text-surface-400">
                    {link.url}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* 2.7 Info Action Modal / Drawer View */}
      <Modal
        isOpen={infoModalOpen}
        onClose={() => setInfoModalOpen(false)}
        title={portal.name}
        subtitle={portal.subtitle || 'Complete portal specifications and operational access guide'}
      >
        <div className="space-y-5 text-sm">
          {/* Quick Stats Banner inside Modal */}
          <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-surface-500 uppercase tracking-wider">Destination URL</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-100 text-brand-800 font-bold uppercase">
                {portal.category || 'General'}
              </span>
            </div>
            <p className="font-mono text-xs text-surface-800 break-all select-all bg-white p-2.5 rounded-xl border border-surface-200">
              {portal.url}
            </p>
          </div>

          {/* Full description in Modal */}
          {portal.description && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-surface-500 mb-1">
                Overview & Description
              </h4>
              <p className="text-surface-700 leading-relaxed text-xs sm:text-sm whitespace-pre-line">
                {portal.description}
              </p>
            </div>
          )}

          {/* Structured Contacts in Modal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-surface-100">
            {portal.owner && (
              <div>
                <span className="text-[11px] font-bold text-surface-400 uppercase">Responsible Unit</span>
                <p className="font-semibold text-surface-800 text-xs mt-0.5">{portal.owner}</p>
              </div>
            )}
            {portal.contactPerson && (
              <div>
                <span className="text-[11px] font-bold text-surface-400 uppercase">Contact Person</span>
                <p className="font-semibold text-surface-800 text-xs mt-0.5">{portal.contactPerson}</p>
              </div>
            )}
            {portal.supportEmail && (
              <div>
                <span className="text-[11px] font-bold text-surface-400 uppercase">Support Email</span>
                <p className="font-semibold text-brand-600 text-xs mt-0.5 break-all">{portal.supportEmail}</p>
              </div>
            )}
            {portal.supportPhone && (
              <div>
                <span className="text-[11px] font-bold text-surface-400 uppercase">Support Phone</span>
                <p className="font-semibold text-surface-800 text-xs mt-0.5">{portal.supportPhone}</p>
              </div>
            )}
          </div>

          {/* Access Guidelines in Modal */}
          {portal.instructions && (
            <div className="p-3.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-xs space-y-1">
              <span className="font-bold flex items-center gap-1.5 text-amber-800">
                <AlertCircle className="w-3.5 h-3.5" /> Access Guidelines
              </span>
              <p className="leading-relaxed whitespace-pre-line">{portal.instructions}</p>
            </div>
          )}

          {/* Actions inside Modal */}
          <div className="pt-4 border-t border-surface-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-surface-700 hover:bg-surface-100 border border-surface-300 transition-colors"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? 'Copied URL' : 'Copy Destination URL'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-surface-600 hover:bg-surface-100 transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleLaunch}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-md transition-colors"
              >
                <span>Launch Portal</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* 2.8 Vault Credential Modal */}
      {portal.vaultEnabled !== false && (
        <CredentialModal
          portal={portal}
          isOpen={vaultModalOpen}
          onClose={() => setVaultModalOpen(false)}
        />
      )}
    </div>
  );
}
