import React from 'react';
import { ExternalLink, KeyRound, Info, Star, QrCode, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { isSafeUrl } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function PortalCard({
  portal,
  onOpenCredentials,
  isFavorite = false,
  onToggleFavorite,
  healthStatus,
  onOpenQr,
}) {
  const { showToast } = useToast();

  const handleLaunch = () => {
    const launchUrl = portal.targetUrl || portal.url;
    if (!launchUrl || !isSafeUrl(launchUrl)) {
      showToast('Blocked unsafe or invalid portal URL.', 'error');
      return;
    }

    // Save page state before leaving
    try {
      sessionStorage.setItem('rbpssk_last_portal_opened', portal.id);
    } catch (e) {}

    // 1. Notify RBPSSK Chrome Extension to authorize auto-login for this portal
    try {
      const parsed = new URL(launchUrl);
      window.postMessage({
        type: 'RBPSSK_PORTAL_LAUNCH',
        host: parsed.host,
        portalId: portal.id,
        url: launchUrl
      }, '*');
    } catch (e) {}

    // 2. Append launch auth indicator if safe
    let targetUrl = launchUrl;
    try {
      const u = new URL(launchUrl);
      if (!u.searchParams.has('rbpssk_launch')) {
        u.searchParams.set('rbpssk_launch', '1');
      }
      targetUrl = u.toString();
    } catch (e) {}

    // Respect configured target behavior (_blank or same-tab)
    if (portal.openInNewTab || portal.target === '_blank') {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.assign(targetUrl);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleLaunch();
    }
  };

  // Resolve dynamic background image with default fallback
  const bgImage = portal.bannerImage || portal.backgroundImage || portal.bgImage || portal.imageUrl || '/images/sugar_factory_sunset.jpg';

  const subtitleText = portal.subtitle || portal.description || 'Access enterprise operations portal';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleLaunch}
      onKeyDown={handleKeyDown}
      className="portal-card group relative w-full min-h-[290px] sm:min-h-[320px] rounded-[26px] sm:rounded-[30px] overflow-hidden border border-white/10 shadow-xl hover:shadow-2xl transition-all duration-300 ease-out cursor-pointer flex flex-col justify-between p-6 sm:p-7 select-none focus:outline-none focus:ring-2 focus:ring-[#EC1744] focus:ring-offset-2 focus:ring-offset-surface-900"
      data-url={portal.targetUrl || portal.url}
      data-id={portal.id}
      aria-label={`Launch ${portal.name}`}
    >
      {/* 1. Full-bleed Background Image with smooth scale hover animation */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-surface-950">
        <img
          src={bgImage}
          alt={portal.name}
          className="w-full h-full object-cover object-center transform scale-100 group-hover:scale-[1.04] transition-transform duration-300 ease-out will-change-transform"
          onError={(e) => {
            if (e.currentTarget.src !== '/images/sugar_factory_sunset.jpg') {
              e.currentTarget.src = '/images/sugar_factory_sunset.jpg';
            }
          }}
        />
        {/* Multi-directional Dark Gradient Overlays for optimal contrast & text readability */}
        {/* Base dark tint across the image */}
        <div className="absolute inset-0 bg-slate-950/30 transition-opacity duration-300 group-hover:bg-slate-950/20" />
        {/* Ambient top vignette */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-transparent" />
        {/* Deep bottom gradient for typography & buttons */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 via-40% to-transparent" />
        {/* Lateral gradient focusing on bottom-left title area */}
        <div className="absolute bottom-0 left-0 right-0 h-3/4 bg-gradient-to-tr from-black/85 via-black/40 to-transparent" />
      </div>

      {/* 2. Top Row: Health / Maintenance / Pin on Left, Category Badge on Right */}
      <div className="relative z-10 flex items-start justify-between gap-2 w-full">
        <div className="flex flex-wrap items-center gap-1.5">
          {portal.maintenanceMode ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.7rem] font-bold bg-amber-500/90 text-white shadow-sm">
              <Wrench className="w-3 h-3" /> Maintenance
            </span>
          ) : healthStatus?.status ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.7rem] font-semibold bg-black/45 backdrop-blur-md text-white border border-white/20">
              <span
                className={`w-2 h-2 rounded-full ${
                  healthStatus.status === 'online'
                    ? 'bg-emerald-400'
                    : healthStatus.status === 'offline'
                    ? 'bg-rose-400'
                    : 'bg-slate-400'
                }`}
              />
              {healthStatus.status === 'online' ? 'Online' : healthStatus.status === 'offline' ? 'Offline' : 'Checked'}
            </span>
          ) : null}

          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(portal.id);
              }}
              className="p-1.5 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/20 text-white transition-colors"
              title={isFavorite ? 'Unpin from Favorites' : 'Pin to Favorites'}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-400 text-amber-400' : 'text-white/80'}`} />
            </button>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium tracking-wide text-white/95 bg-black/45 hover:bg-black/60 backdrop-blur-md border border-white/20 shadow-sm transition-colors duration-200">
          <span>{portal.category || 'General'}</span>
          <span className="text-white/70 font-semibold select-none">›</span>
        </span>
      </div>

      {/* 3. Bottom Section: Portal Info + Action Buttons */}
      <div className="relative z-10 flex flex-col gap-5 mt-auto">
        {/* Bottom Left – Portal Information */}
        <div className="flex flex-col items-start max-w-[85%] sm:max-w-[80%]">
          <h3 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight drop-shadow-md">
            {portal.name}
          </h3>
          <p className="mt-1 text-sm sm:text-base font-normal text-white/90 drop-shadow line-clamp-1">
            {subtitleText}
          </p>
          {/* Small red horizontal accent line below subtitle */}
          <div className="w-12 h-[3px] bg-[#EC1744] mt-2.5 rounded-full shadow-sm" />
        </div>

        {/* Bottom Actions Row: Vault Button on Left, Launch Button on Right */}
        <div className="flex items-center justify-between gap-3 pt-1">
          {/* Bottom Left – Vault Action & Details */}
          <div className="flex items-center gap-2">
            {portal.vaultEnabled !== false && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenCredentials(portal);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 sm:px-4.5 sm:py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-black/45 hover:bg-black/65 active:bg-black/80 backdrop-blur-md border border-white/30 hover:border-white/50 transition-all duration-200 hover:scale-[1.02] shadow-sm cursor-pointer focus:outline-none focus:ring-2 focus:ring-white/40"
                title="View & copy external credentials"
              >
                <KeyRound className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
                <span>Vault</span>
              </button>
            )}

            {/* Portal Overview Link */}
            <Link
              to={`/portals/${portal.id}`}
              onClick={(e) => e.stopPropagation()}
              className="p-2 sm:p-2.5 rounded-full text-white/80 hover:text-white bg-black/35 hover:bg-black/60 backdrop-blur-md border border-white/20 transition-all duration-200 hover:scale-105"
              title="View portal overview and documentation"
            >
              <Info className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>

            {onOpenQr && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenQr(portal);
                }}
                className="p-2 sm:p-2.5 rounded-full text-white/80 hover:text-white bg-black/35 hover:bg-black/60 backdrop-blur-md border border-white/20 transition-all duration-200 hover:scale-105"
                title="Show Portal QR Code"
              >
                <QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
          </div>

          {/* Bottom Right – Launch Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleLaunch();
            }}
            className="inline-flex items-center gap-2 px-5 py-2 sm:px-6 sm:py-2.5 rounded-full text-xs sm:text-sm font-bold text-white bg-[#EC1744] hover:bg-[#d5133c] hover:brightness-105 active:bg-[#b80f33] shadow-lg shadow-[#EC1744]/35 hover:shadow-[#EC1744]/55 transition-all duration-200 hover:scale-[1.03] active:scale-[0.98] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#EC1744] focus:ring-offset-2 focus:ring-offset-black"
            title={`Launch ${portal.name}`}
          >
            <ExternalLink className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white stroke-[2.5]" />
            <span>Launch</span>
          </button>
        </div>
      </div>
    </div>
  );
}
