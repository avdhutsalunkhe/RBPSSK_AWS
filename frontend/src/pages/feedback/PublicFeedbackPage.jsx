import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Star, CheckCircle2, AlertCircle, Globe, Send } from 'lucide-react';

const LABELS = {
  mr: {
    subtitle: 'ग्राहक अभिप्राय फॉर्म',
    nameLabel: 'नाव',
    namePlaceholder: 'आपले पूर्ण नाव टाका',
    phoneLabel: 'मोबाईल क्रमांक',
    phonePlaceholder: '१० अंकी मोबाईल क्रमांक',
    ratingLabel: 'आपल्या अनुभवाला १ ते ५ स्टार द्या',
    noteLabel: 'आपला अभिप्राय (ऐच्छिक)',
    notePlaceholder: 'आपला अनुभव किंवा सूचना येथे लिहा...',
    submit: 'अभिप्राय पाठवा',
    submitting: 'पाठवत आहे...',
    loading: 'फॉर्म लोड होत आहे...',
    invalidLink: 'अवैध किंवा बंद केलेला अभिप्राय फॉर्म.',
    errName: 'कृपया आपले नाव टाका (किमान २ अक्षरे).',
    errPhone: 'कृपया वैध १० अंकी भारतीय मोबाईल क्रमांक टाका.',
    errRating: 'कृपया १ ते ५ स्टार रेटिंग निवडा.',
    successMsg: 'आपला अभिप्राय यशस्वीरीत्या नोंदवला गेला. धन्यवाद!',
    ratingTexts: {
      1: 'खूप वाईट',
      2: 'साधारण',
      3: 'चांगले',
      4: 'खूप चांगले',
      5: 'उत्कृष्ट!'
    }
  },
  en: {
    subtitle: 'Customer Feedback Form',
    nameLabel: 'Name',
    namePlaceholder: 'Enter your full name',
    phoneLabel: 'Mobile Number',
    phonePlaceholder: '10-digit mobile number',
    ratingLabel: 'Rate Your Experience (1 to 5 Stars)',
    noteLabel: 'Your Feedback (Optional)',
    notePlaceholder: 'Write your experience or suggestions here...',
    submit: 'Submit Feedback',
    submitting: 'Submitting...',
    loading: 'Loading form...',
    invalidLink: 'This feedback form is invalid or currently inactive.',
    errName: 'Please enter your name (at least 2 characters).',
    errPhone: 'Please enter a valid 10-digit Indian mobile number.',
    errRating: 'Please select a star rating between 1 and 5.',
    successMsg: 'Your feedback has been submitted successfully. Thank you!',
    ratingTexts: {
      1: 'Poor',
      2: 'Fair',
      3: 'Good',
      4: 'Very Good',
      5: 'Excellent!'
    }
  }
};

export function PublicFeedbackPage() {
  const location = useLocation();
  const [lang, setLang] = useState('mr'); // Marathi primary & default
  const [formInfo, setFormInfo] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);

  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Extract ?<hex_token> from query string
  const rawSearch = location.search.replace(/^\?/, '').trim();
  const hexToken = rawSearch.includes('=')
    ? new URLSearchParams(location.search).get('token') || rawSearch.split('=')[1]
    : rawSearch;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    if (!hexToken || !/^[a-f0-9]{8,64}$/i.test(hexToken)) {
      setLoadError('invalid');
      setLoading(false);
      return;
    }

    const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
    fetch(`${apiBase}/api/public/feedback/${encodeURIComponent(hexToken.toLowerCase())}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Form unavailable');
        if (active) {
          setFormInfo(data);
          if (data.defaultLanguage === 'en' || data.defaultLanguage === 'mr') {
            setLang(data.defaultLanguage);
          }
        }
      })
      .catch(() => {
        if (active) setLoadError('invalid');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [hexToken]);

  const t = LABELS[lang] || LABELS.mr;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || submitted) return;
    setFormError('');

    const cleanName = customerName.trim();
    if (cleanName.length < 2) {
      setFormError(t.errName);
      return;
    }

    const digits = phoneNumber.replace(/[\s\-()]/g, '').replace(/^\+?91/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setFormError(t.errPhone);
      return;
    }

    if (rating < 1 || rating > 5) {
      setFormError(t.errRating);
      return;
    }

    setSubmitting(true);
    try {
      const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
      const res = await fetch(`${apiBase}/api/public/feedback/${encodeURIComponent(hexToken.toLowerCase())}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: cleanName,
          phoneNumber: digits,
          rating,
          note: note.trim() || null,
          language: lang
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Submission failed');
      setSubmitted(true);
    } catch (err) {
      setFormError(err.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const activeStars = hoverRating || rating;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-[clamp(0.75rem,2vw,1.5rem)]">
      <div className="w-full max-w-[min(100%,32rem)] bg-white rounded-3xl shadow-xl border border-slate-200/80 overflow-hidden my-auto">
        {/* Top Accent & Language Switcher */}
        <div className="h-2 bg-orange-600 w-full" />
        <div className="px-6 pt-5 pb-3 flex items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            {formInfo?.logoUrl && (
              <img
                src={formInfo.logoUrl}
                alt="Organization Logo"
                className="w-10 h-10 rounded-xl object-contain border border-slate-200 bg-white p-1 shrink-0"
              />
            )}
            <div className="min-w-0">
              {formInfo?.organizationName && (
                <p className="text-xs font-bold text-orange-600 truncate">{formInfo.organizationName}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'mr' ? 'en' : 'mr'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 shrink-0 transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-orange-600" />
            <span>{lang === 'mr' ? 'मराठी | EN' : 'EN | मराठी'}</span>
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {loading ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-orange-200 border-t-orange-600 rounded-full animate-spin mx-auto" />
              <p className="text-sm font-medium text-slate-500">{t.loading}</p>
            </div>
          ) : loadError ? (
            <div className="py-10 text-center space-y-3">
              <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
              <p className="text-base font-bold text-slate-800">{LABELS.mr.invalidLink}</p>
              <p className="text-xs text-slate-500">{LABELS.en.invalidLink}</p>
            </div>
          ) : submitted ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">{t.successMsg}</h2>
              <p className="text-xs text-slate-500">
                {lang === 'mr' ? LABELS.en.successMsg : LABELS.mr.successMsg}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
                  {formInfo?.title}
                </h1>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* 1. Customer Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t.nameLabel} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t.namePlaceholder}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
              </div>

              {/* 2. Mobile Number */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t.phoneLabel} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  minLength={10}
                  pattern="[6-9][0-9]{9}"
                  value={phoneNumber}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                    setPhoneNumber(digitsOnly);
                  }}
                  placeholder={t.phonePlaceholder}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
              </div>

              {/* 3. Star Rating */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  {t.ratingLabel} <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const filled = star <= activeStars;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        className="p-1.5 rounded-xl transition-transform active:scale-95 focus:outline-none"
                        aria-label={`${star} Star`}
                      >
                        <Star
                          className={`w-[clamp(1.85rem,6vw,2.5rem)] h-[clamp(1.85rem,6vw,2.5rem)] transition-colors ${
                            filled ? 'fill-orange-500 text-orange-500' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    );
                  })}
                  {activeStars > 0 && (
                    <span
                      className={`text-xs font-bold ml-1 ${
                        activeStars >= 4 ? 'text-emerald-600' : activeStars <= 2 ? 'text-rose-600' : 'text-amber-600'
                      }`}
                    >
                      {t.ratingTexts[activeStars]}
                    </span>
                  )}
                </div>
              </div>

              {/* 4. Optional Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t.noteLabel}
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t.notePlaceholder}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-6 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? t.submitting : t.submit}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
