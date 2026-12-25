import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Phone,
  Mail,
  Factory,
  Zap,
  Droplets,
  Sprout,
  Send,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';

const UNITS = [
  {
    name: 'Unit-1: Rajaramnagar (Head Office)',
    address: 'Rajaramnagar, P.O. Sakharale, Taluka Walwa, District Sangli, Maharashtra – 415414',
    phone: '+91 (02342) 220861 – 65 | +91 9970900101'
  },
  {
    name: 'Unit-2: Wategaon Plant',
    address: 'Wategaon-Surul, Taluka Walwa, District Sangli, Maharashtra',
    phone: '+91 9970900106 / +91 9970900107'
  },
  {
    name: 'Unit-3: Karandwadi Plant',
    address: 'Karandwadi, Taluka Walwa, District Sangli, Maharashtra – 416301',
    phone: '+91 9970900110'
  },
  {
    name: 'Tippehalli-Jath Plant',
    address: 'Tippehalli, Taluka Jath, District Sangli, Maharashtra',
    phone: 'Head Office: +91 (02342) 220861'
  }
];

const DIVISIONS = [
  {
    title: 'Sugar Manufacturing',
    desc: 'High-efficiency cane crushing and white crystal sugar production across four modern manufacturing plants in Sangli district.',
    icon: Factory
  },
  {
    title: 'Co-Generation Power',
    desc: 'Renewable bagasse-based cogeneration power plants supplying clean energy for factory operations and the state grid.',
    icon: Zap
  },
  {
    title: 'Distillery & Ethanol',
    desc: 'Modern distillery operations producing rectified spirit, extra neutral alcohol, and fuel-grade ethanol.',
    icon: Droplets
  },
  {
    title: 'Farmer & Rural Welfare',
    desc: 'Empowering sugarcane growers through transparent cane billing, agricultural guidance, and socio-economic initiatives.',
    icon: Sprout
  }
];

export function LandingPage() {
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    setErrorMsg('');
    try {
      const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
      const res = await fetch(`${apiBase}/api/public/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactForm)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to send inquiry');
      setSent(true);
      setContactForm({ name: '', email: '', phone: '', subject: '', message: '' });
    } catch (err) {
      setErrorMsg(err.message || 'Unable to send inquiry right now.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Sticky SEO Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img
              src="/images/rbpssk-logo.jpg"
              alt="Rajarambapu Patil Sahakari Sakhar Karkhana Logo"
              className="h-11 w-auto rounded bg-white p-0.5 border border-slate-200 shrink-0"
            />
            <div className="min-w-0">
              <span className="block text-sm font-extrabold text-slate-900 truncate">RBPSSK</span>
              <span className="hidden sm:block text-[11px] font-medium text-slate-500 truncate">
                Rajarambapu Co-Operative Sugar Factory
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600" aria-label="Primary Navigation">
            <a href="#about" className="hover:text-orange-600 transition-colors">About</a>
            <a href="#units" className="hover:text-orange-600 transition-colors">Units</a>
            <a href="#divisions" className="hover:text-orange-600 transition-colors">Divisions</a>
            <a href="#contact" className="hover:text-orange-600 transition-colors">Contact</a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/login"
              className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-sm transition-colors"
            >
              Portal Login
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative min-h-[75vh] w-full overflow-hidden flex items-center justify-center">
        <picture className="absolute inset-0 h-full w-full">
          <source media="(min-width: 1024px)" srcSet="/images/hero-pc.jpg" />
          <source media="(min-width: 640px)" srcSet="/images/hero-tablet.jpg" />
          <source media="(max-width: 639px)" srcSet="/images/hero-mobile.jpg" />
          <img
            src="/images/hero-bg.jpg"
            alt="Rajarambapu Patil Sahakari Sakhar Karkhana Ltd Rajaramnagar"
            className="h-full w-full object-cover object-center"
          />
        </picture>
        <div className="absolute inset-0 bg-slate-950/60" />

        <div className="relative z-10 max-w-4xl mx-auto text-center px-6 py-16">
          <p className="text-xs sm:text-sm font-bold tracking-[0.22em] text-orange-300 uppercase mb-3">
            Rajaramnagar • Sangli • Maharashtra
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white drop-shadow-md">
            Rajarambapu Patil Sahakari Sakhar Karkhana Ltd (RBPSSK)
          </h1>
          <p className="mt-4 text-sm sm:text-lg text-white/90 max-w-2xl mx-auto">
            Rajarambapu Co-Operative Sugar Factory — Socio Economic Transformation through sustainable sugar, renewable co-generation power, and ethanol production.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/dashboard"
              className="px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold shadow-lg transition"
            >
              Enterprise Portal
            </Link>
            <a
              href="#contact"
              className="px-6 py-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/40 text-white text-sm font-semibold backdrop-blur transition"
            >
              Contact Head Office
            </a>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="py-16 px-6 sm:px-10 bg-slate-50 border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <span className="inline-block px-3 py-1 rounded-full bg-orange-100 text-orange-700 text-xs font-bold uppercase tracking-wider">
              About RBPSSK
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Driving Socio-Economic Transformation in Western Maharashtra
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              <strong>Rajarambapu Patil Sahakari Sakhar Karkhana Ltd (RBPSSK)</strong>, headquartered at Rajaramnagar (P.O. Sakharale, Taluka Walwa, District Sangli, Maharashtra), is a premier co-operative agro-industrial enterprise dedicated to rural prosperity, farmer welfare, and modern industrial excellence.
            </p>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Operating across four integrated manufacturing units—Rajaramnagar, Wategaon-Surul, Karandwadi, and Tippehalli-Jath—RBPSSK combines high-recovery sugar production with clean co-generation power and ethanol distillery operations.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: 'Manufacturing Units', value: '4 Plants' },
              { label: 'Headquarters', value: 'Rajaramnagar' },
              { label: 'District', value: 'Sangli, MH' },
              { label: 'Core Mission', value: 'Co-operative Growth' }
            ].map((stat) => (
              <div key={stat.label} className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                <p className="text-xs font-semibold text-slate-500">{stat.label}</p>
                <p className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1">{stat.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Divisions */}
      <section id="divisions" className="py-16 px-6 sm:px-10 bg-white border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Core Divisions &amp; Operations</h2>
            <p className="text-sm text-slate-500 mt-2">
              Integrated sugar, green energy, and agricultural value-chain operations.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {DIVISIONS.map((d) => {
              const Icon = d.icon;
              return (
                <div key={d.title} className="p-6 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{d.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{d.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Manufacturing Units */}
      <section id="units" className="py-16 px-6 sm:px-10 bg-slate-50 border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Manufacturing Units</h2>
            <p className="text-sm text-slate-500 mt-2">
              Serving sugarcane farmers across Walwa, Jath, and neighboring talukas in Sangli district.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {UNITS.map((u) => (
              <div key={u.name} className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm space-y-2">
                <h3 className="text-base font-bold text-slate-900">{u.name}</h3>
                <p className="text-xs text-slate-600 flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                  <span>{u.address}</span>
                </p>
                <p className="text-xs text-slate-600 flex items-center gap-2">
                  <Phone className="w-4 h-4 text-orange-600 shrink-0" />
                  <span>{u.phone}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Form & Head Office Info */}
      <section id="contact" className="py-16 px-6 sm:px-10 bg-white">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="space-y-5">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Contact RBPSSK</h2>
            <p className="text-sm text-slate-600">
              Reach out to our Head Office in Rajaramnagar for official, procurement, or general inquiries.
            </p>
            <div className="space-y-3 text-sm text-slate-700">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                <span>Rajaramnagar, P.O. Sakharale, Taluka Walwa, District Sangli, Maharashtra – 415414</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-orange-600 shrink-0" />
                <span>+91 (02342) 220861, 220862, 220863 | +91 9970900101</span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-orange-600 shrink-0" />
                <span>rajaramsugar@gmail.com | purchase.rajaramsugar@gmail.com</span>
              </div>
              <div className="flex items-center gap-3">
                <ExternalLink className="w-5 h-5 text-orange-600 shrink-0" />
                <a href="https://www.rajarambapusugar.com" target="_blank" rel="noreferrer" className="text-orange-600 font-semibold hover:underline">
                  www.rajarambapusugar.com
                </a>
              </div>
            </div>
          </div>

          <form onSubmit={handleContactSubmit} className="bg-slate-50 rounded-3xl p-6 sm:p-8 border border-slate-200/80 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Send an Inquiry</h3>
            {sent && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Thank you! Your inquiry has been received.</span>
              </div>
            )}
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {errorMsg}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Your Name *"
                value={contactForm.name}
                onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              />
              <input
                type="tel"
                placeholder="Mobile Number"
                value={contactForm.phone}
                onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="email"
                placeholder="Email Address"
                value={contactForm.email}
                onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              />
              <input
                type="text"
                placeholder="Subject"
                value={contactForm.subject}
                onChange={(e) => setContactForm((p) => ({ ...p, subject: e.target.value }))}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>
            <textarea
              rows={3}
              required
              placeholder="Write your message *"
              value={contactForm.message}
              onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Sending...' : 'Submit Inquiry'}</span>
            </button>
          </form>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-300 py-10 px-6 sm:px-10 mt-auto">
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-8 text-xs">
          <div className="space-y-2">
            <h4 className="text-sm font-extrabold text-white">RBPSSK</h4>
            <p className="text-slate-400 leading-relaxed">
              Rajarambapu Patil Sahakari Sakhar Karkhana Ltd, Rajaramnagar, P.O. Sakharale, Tal. Walwa, Dist. Sangli, Maharashtra – 415414.
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-white">Quick Links</h4>
            <ul className="space-y-1.5 text-slate-400">
              <li><a href="#about" className="hover:text-white">About RBPSSK</a></li>
              <li><a href="#units" className="hover:text-white">Manufacturing Units</a></li>
              <li><a href="#divisions" className="hover:text-white">Divisions</a></li>
              <li><a href="#contact" className="hover:text-white">Contact Us</a></li>
              <li><Link to="/login" className="hover:text-white">Enterprise Portal Login</Link></li>
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-white">Official Contact</h4>
            <p className="text-slate-400">Phone: +91 (02342) 220861 – 65</p>
            <p className="text-slate-400">Email: rajaramsugar@gmail.com</p>
            <p className="text-slate-400">Web: https://rbpssk.in</p>
          </div>
        </div>
        <div className="max-w-6xl mx-auto mt-8 pt-6 border-t border-slate-800 text-center text-[11px] text-slate-500">
          © {new Date().getFullYear()} Rajarambapu Patil Sahakari Sakhar Karkhana Ltd (RBPSSK). All rights reserved.
        </div>
      </footer>
    </div>
  );
}
