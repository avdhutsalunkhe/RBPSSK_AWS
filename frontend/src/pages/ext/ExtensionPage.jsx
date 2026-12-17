import React from 'react';
import { Download, CheckCircle2, ArrowLeft, ShieldCheck, Chrome } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Link } from 'react-router-dom';

export function ExtensionPage() {
  const steps = [
    {
      num: '1',
      title: 'Download & Unzip Package',
      desc: 'Download the rbpssk-extension.zip archive and extract it to a persistent local folder on your computer.',
    },
    {
      num: '2',
      title: 'Open Chrome Extension Manager',
      desc: 'Navigate to chrome://extensions in your Google Chrome or Brave address bar, and switch on "Developer mode" in the top-right corner.',
    },
    {
      num: '3',
      title: 'Load Unpacked Extension',
      desc: 'Click "Load unpacked" and select the unzipped extension directory. The extension will automatically sync credentials securely!',
    },
  ];

  return (
    <div className="min-h-screen bg-surface-50 py-12 px-4 sm:px-6 lg:px-8 flex flex-col justify-center items-center">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-card-hover border border-surface-200/80 overflow-hidden text-center">
        {/* Header */}
        <div className="bg-gradient-to-br from-brand-700 via-brand-600 to-rose-900 text-white p-8">
          <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 mx-auto flex items-center justify-center mb-4">
            <Chrome className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">RBPSSK Extension</h1>
          <p className="mt-1 text-xs text-brand-100">
            Secure browser auto-fill for enterprise portals and external applications.
          </p>
        </div>

        {/* Content */}
        <div className="p-6 sm:p-8 space-y-6">
          <a
            href="/downloads/rbpssk-extension.zip"
            download
            className="inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm shadow-soft-md transition-all active:scale-[0.98]"
          >
            <Download className="w-4 h-4" />
            <span>Download Extension Package (.ZIP)</span>
          </a>

          <div className="space-y-4 text-left">
            <h3 className="text-xs font-bold text-surface-400 uppercase tracking-wider text-center">
              Simple 3-Step Setup Guide
            </h3>

            {steps.map((s) => (
              <div key={s.num} className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-surface-50 border border-surface-200/80">
                <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                  {s.num}
                </div>
                <div>
                  <h4 className="text-xs font-bold text-surface-900">{s.title}</h4>
                  <p className="text-[11px] text-surface-500 mt-0.5 leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-surface-100 flex items-center justify-center">
            <Link to="/dashboard">
              <Button variant="ghost" size="sm" icon={ArrowLeft}>
                Back to Workspace
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
