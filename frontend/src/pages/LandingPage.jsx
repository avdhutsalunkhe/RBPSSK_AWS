import React from 'react';
import { Link } from 'react-router-dom';

export function LandingPage() {
  return (
    <div className="relative min-h-screen w-full overflow-hidden flex flex-col">
      {/* Responsive full-screen background image */}
      <picture className="absolute inset-0 h-full w-full">
        <source media="(min-width: 1024px)" srcSet="/images/hero-pc.jpg" />
        <source media="(min-width: 640px)" srcSet="/images/hero-tablet.jpg" />
        <source media="(max-width: 639px)" srcSet="/images/hero-mobile.jpg" />
        <img
          src="/images/hero-bg.jpg"
          alt="Rajarambapu Co-Operative Sugar Factory"
          className="h-full w-full object-cover object-center"
        />
      </picture>

      {/* Subtle dark overlay for crisp text readability */}
      <div className="absolute inset-0 bg-black/45" />

      {/* Top Bar with Logo */}
      <header className="relative z-10 flex items-center justify-between px-6 sm:px-12 py-4">
        <Link to="/" className="flex items-center gap-3">
          <img
            src="/images/rbpssk-logo.jpg"
            alt="Rajarambapu Sugar Logo"
            className="h-14 w-auto rounded bg-white/95 p-1 shadow-md"
          />
        </Link>

        <Link
          to="/login"
          className="px-5 py-2 rounded border border-white/70 bg-black/30 text-white text-sm font-medium hover:bg-white hover:text-slate-900 transition"
        >
          Portal Login
        </Link>
      </header>

      {/* Centered Company Name & Tagline */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6 pb-16">
        <h1 className="max-w-4xl text-3xl sm:text-5xl font-bold tracking-wide text-white drop-shadow-md uppercase">
          Rajarambapu Co-Operative Sugar Factory
        </h1>
        <p className="mt-4 text-sm sm:text-base tracking-[0.22em] text-white/90 uppercase drop-shadow">
          Socio Economic Transformation
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link
            to="/dashboard"
            className="px-7 py-2.5 rounded bg-slate-800/80 border border-white/30 text-white text-sm font-medium hover:bg-slate-900 transition"
          >
            Get Started
          </Link>
        </div>
      </main>
    </div>
  );
}
