import React from 'react';
import { Link } from 'react-router-dom';

export function LandingPage() {
  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex flex-col">
      {/* Full-Screen Hero Section */}
      <section className="relative min-h-screen w-full overflow-hidden flex flex-col">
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

          <nav className="flex items-center gap-3">
            <a
              href="#about"
              className="hidden sm:inline-block px-4 py-2 text-sm font-medium text-white/90 hover:text-white transition"
            >
              About
            </a>
            <Link
              to="/login"
              className="px-5 py-2 rounded border border-white/70 bg-black/30 text-white text-sm font-medium hover:bg-white hover:text-slate-900 transition"
            >
              Portal Login
            </Link>
          </nav>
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
            <a
              href="#about"
              className="px-7 py-2.5 rounded bg-black/35 border border-white/50 text-white text-sm font-medium hover:bg-white hover:text-slate-900 transition"
            >
              About Us
            </a>
          </div>
        </main>
      </section>

      {/* About Section (SEO Content Below Hero - No Product Info) */}
      <section id="about" className="bg-white text-slate-800 py-16 px-6 sm:px-12">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center gap-8">
            <div className="flex-shrink-0 flex justify-center md:justify-start">
              <img
                src="/images/rbpssk-logo.jpg"
                alt="RBPSSK Official Emblem"
                className="h-28 w-auto rounded-lg border border-slate-200 p-2 shadow-sm bg-white"
              />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-indigo-700">
                Rajarambapu Patil Sahakari Sakhar Karkhana Ltd (RBPSSK)
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
                Socio-Economic Transformation Through Co-Operation
              </h2>
              <p className="mt-3 text-slate-600 leading-relaxed">
                Rajarambapu Co-Operative Sugar Factory (RBPSSK), situated at Rajaramnagar,
                Sakharale in Sangli District, Maharashtra, stands as a benchmark institution in
                India&apos;s co-operative movement. Guided by the vision of Loknete Rajarambapu
                Patil, the organization is dedicated to rural upliftment, transparent co-operative
                governance, and sustainable socio-economic growth for farmers and local communities.
              </p>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
              <h3 className="text-lg font-semibold text-slate-900">Co-Operative Heritage</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Built on collective trust and farmer welfare, RBPSSK empowers thousands of member
                families across western Maharashtra through fair, accountable, and community-driven
                operations.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
              <h3 className="text-lg font-semibold text-slate-900">Digital Central Portal</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Our unified enterprise portal streamlines internal workflows, correspondence
                tracking, and departmental coordination across all units with role-based security
                and real-time reporting.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
              <h3 className="text-lg font-semibold text-slate-900">Community &amp; Region</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Located at Rajaramnagar (Post Sakharale, Taluka Walwa, District Sangli,
                Maharashtra), the campus drives education, rural infrastructure, and long-term
                regional development.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer with Main Website Link & Address */}
      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 py-10 px-6 sm:px-12">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="text-base font-semibold text-white">
              Rajarambapu Co-Operative Sugar Factory (RBPSSK)
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Rajaramnagar, Post Sakharale, Tal. Walwa, Dist. Sangli, Maharashtra, India
            </p>
            <p className="mt-2 text-sm">
              Main Website:{' '}
              <a
                href="https://rbpssk.in"
                className="text-indigo-400 hover:text-indigo-300 underline"
              >
                https://rbpssk.in
              </a>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <a href="https://rbpssk.in" className="hover:text-white transition">
              Home
            </a>
            <a href="#about" className="hover:text-white transition">
              About
            </a>
            <Link to="/login" className="hover:text-white transition">
              Portal Login
            </Link>
            <Link to="/dashboard" className="hover:text-white transition">
              Dashboard
            </Link>
          </div>
        </div>

        <div className="max-w-5xl mx-auto mt-6 pt-6 border-t border-slate-800/80 text-xs text-slate-500 flex flex-col sm:flex-row justify-between gap-2">
          <span>&copy; {new Date().getFullYear()} Rajarambapu Co-Operative Sugar Factory. All rights reserved.</span>
          <span>Socio Economic Transformation</span>
        </div>
      </footer>
    </div>
  );
}
