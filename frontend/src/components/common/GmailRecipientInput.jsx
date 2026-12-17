import React, { useState } from 'react';
import { Mail, X, Plus, AlertCircle } from 'lucide-react';

export function GmailRecipientInput({
  recipients = [],
  onChange,
  placeholder = "Enter receiver email (e.g. name@gmail.com)...",
  label = "To",
  className = ""
}) {
  const [inputText, setInputText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const parseAndAddEmails = (rawText) => {
    if (!rawText || !rawText.trim()) return;
    setErrorMsg('');

    const tokens = rawText
      .split(/[,;\s\n]+/)
      .map(t => t.trim().toLowerCase())
      .filter(Boolean);

    if (tokens.length === 0) return;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const validEmails = [];
    const invalidEmails = [];

    tokens.forEach(tok => {
      if (emailRegex.test(tok)) {
        validEmails.push(tok);
      } else {
        invalidEmails.push(tok);
      }
    });

    if (invalidEmails.length > 0) {
      setErrorMsg(`Invalid email format: "${invalidEmails.join(', ')}"`);
    }

    if (validEmails.length > 0) {
      const merged = [...new Set([...recipients, ...validEmails])];
      onChange(merged);
      setInputText('');
    }
  };

  const handleKeyDown = (e) => {
    if (['Enter', ',', ';'].includes(e.key)) {
      e.preventDefault();
      parseAndAddEmails(inputText);
    } else if (e.key === 'Backspace' && !inputText && recipients.length > 0) {
      // Remove last recipient on backspace if input is empty
      const next = recipients.slice(0, -1);
      onChange(next);
    }
  };

  const handleBlur = () => {
    if (inputText.trim()) {
      parseAndAddEmails(inputText);
    }
  };

  const removeRecipient = (emailToRemove) => {
    const next = recipients.filter(r => r !== emailToRemove);
    onChange(next);
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {/* Gmail-style Compose Input Container */}
      <div className="group relative flex flex-wrap items-center gap-1.5 p-2 bg-white border border-surface-200 rounded-2xl shadow-sm transition-all focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20">
        
        {/* "To" Gmail Prefix Badge */}
        <div className="flex items-center gap-1 pl-1 pr-2 text-xs font-bold text-surface-500 select-none border-r border-surface-200 my-0.5">
          <Mail className="w-3.5 h-3.5 text-emerald-600" />
          <span>{label}</span>
        </div>

        {/* Existing Email Chips / Pills */}
        {recipients.map((email) => (
          <span
            key={email}
            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-900 border border-emerald-200 transition-all hover:bg-emerald-100/80 shadow-xs animate-in fade-in duration-150"
          >
            <span className="max-w-[220px] truncate">{email}</span>
            <button
              type="button"
              onClick={() => removeRecipient(email)}
              title={`Remove ${email}`}
              className="w-4 h-4 rounded-full flex items-center justify-center text-emerald-700 hover:text-emerald-950 hover:bg-emerald-200/80 transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}

        {/* Live Text Input Field */}
        <input
          type="email"
          value={inputText}
          onChange={(e) => {
            setInputText(e.target.value);
            if (errorMsg) setErrorMsg('');
          }}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          placeholder={recipients.length === 0 ? placeholder : "Add another email..."}
          className="flex-1 min-w-[200px] border-none bg-transparent py-1 px-1.5 text-xs text-surface-800 placeholder-surface-400 focus:outline-none focus:ring-0 font-medium"
        />

        {/* Plus action button if user typed text */}
        {inputText.trim() && (
          <button
            type="button"
            onClick={() => parseAndAddEmails(inputText)}
            className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3 h-3" />
            Add
          </button>
        )}
      </div>

      {/* Error Message */}
      {errorMsg && (
        <div className="flex items-center gap-1 text-[11px] text-rose-600 font-medium pl-1">
          <AlertCircle className="w-3 h-3 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Helper Information & Counter */}
      <div className="flex items-center justify-between text-[11px] text-surface-400 px-1">
        <span>
          {recipients.length > 0
            ? `${recipients.length} custom receiver${recipients.length > 1 ? 's' : ''} added`
            : "Tip: Type or paste emails (press Enter or comma). Leave blank for all active subscribers."}
        </span>
        {recipients.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-surface-400 hover:text-rose-600 font-semibold underline text-[10px]"
          >
            Clear all
          </button>
        )}
      </div>
    </div>
  );
}
