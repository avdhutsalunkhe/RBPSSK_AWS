import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Send,
  Eye,
  Save,
  Trash2,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Smartphone,
  Monitor,
  LayoutTemplate,
  MailCheck,
  Globe,
  Sparkles,
  Bold,
  Italic,
  List,
  ListOrdered,
  Link2,
  Users,
  Check,
  ChevronDown
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import { GmailRecipientInput } from '../../components/common/GmailRecipientInput';
import { api, isSafeUrl } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function AdminEmailBuilderPage() {
  const { showToast } = useToast();

  // Template Management State
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [saveAsModalOpen, setSaveAsModalOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');

  // Portals list for quick-fill
  const [availablePortals, setAvailablePortals] = useState([]);

  // Active Users list for recipient selection
  const [portalUsers, setPortalUsers] = useState([]);
  const [recipientMode, setRecipientMode] = useState('ALL'); // 'ALL' | 'SELECT' | 'MANUAL'
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [manualRecipients, setManualRecipients] = useState([]);

  // Form Fields
  const [templateName, setTemplateName] = useState('New Website / Portal Announcement');
  const [subject, setSubject] = useState('New Enterprise Portal Available: {{portalName}}');
  const [greeting, setGreeting] = useState('Dear {{name}},');
  const [portalName, setPortalName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Launch Portal Now');
  const [mainMessage, setMainMessage] = useState(
    'We are pleased to inform you that a new internal web application has been integrated into the centralized RBPSSK Enterprise Portal. You can now access this system with your single-click credentials.'
  );
  const [additionalInfo, setAdditionalInfo] = useState(
    '<h3>Important Access Guidelines:</h3>\n<ul>\n  <li>Access requires your official employee credentials.</li>\n  <li>You can launch the system directly from your <b>My Portals</b> dashboard.</li>\n  <li>If you need elevated permissions, please contact your department manager or IT Support.</li>\n</ul>'
  );
  const [signature, setSignature] = useState(
    'IT Operations & Infrastructure Team\nRajarambapu Patil Sahakari Sakhar Karkhana Ltd.'
  );

  // Preview Mode
  const [previewDevice, setPreviewDevice] = useState('desktop'); // 'desktop' | 'mobile'
  const [sampleRecipientName, setSampleRecipientName] = useState('Employee');
  const [fullScreenPreviewOpen, setFullScreenPreviewOpen] = useState(false);

  // Test Email Modal
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testEmailAddress, setTestEmailAddress] = useState('');
  const [sendingTest, setSendingTest] = useState(false);

  // Dispatch Confirmation Modal
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false);
  const [dispatchResults, setDispatchResults] = useState(null);

  const additionalInfoTextareaRef = useRef(null);

  // 1. Fetch initial templates, portals, and users
  const loadInitialData = async () => {
    setLoadingTemplates(true);
    try {
      const [tplRes, prtRes, usrRes] = await Promise.all([
        api.get('/api/admin/email-builder/templates').catch(() => ({ templates: [] })),
        api.get('/api/admin/email-builder/portals').catch(() => ({ portals: [] })),
        api.get('/api/admin/email-builder/recipients').catch(() => ({ recipients: [] }))
      ]);

      const tpls = tplRes?.templates || [];
      const prts = prtRes?.portals || [];
      const usrs = usrRes?.recipients || [];
      setTemplates(tpls);
      setAvailablePortals(prts);
      setPortalUsers(usrs);

      if (tpls.length > 0) {
        applyTemplate(tpls[0]);
      } else if (prts.length > 0) {
        setPortalName(prts[0].name || '');
        setWebsiteUrl(prts[0].targetUrl || prts[0].url || '');
      }

      if (usrs.length > 0) {
        setSampleRecipientName(usrs[0].name || usrs[0].username || 'Employee');
      }
    } catch (err) {
      showToast('Failed to load email builder resources', 'error');
    } finally {
      setLoadingTemplates(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  // Apply template values to form
  const applyTemplate = (t) => {
    if (!t) return;
    setSelectedTemplateId(t.id || '');
    setTemplateName(t.name || 'Untitled Template');
    setSubject(t.subject || '');
    setGreeting(t.greeting || 'Dear {{name}},');
    setPortalName(t.portalName || '');
    setWebsiteUrl(t.websiteUrl || '');
    setCtaLabel(t.ctaLabel || 'Launch Portal Now');
    setMainMessage(t.mainMessage || '');
    setAdditionalInfo(t.additionalInfo || '');
    setSignature(t.signature || 'IT Operations & Infrastructure Team');
  };

  // Switch template
  const handleTemplateChange = (e) => {
    const id = e.target.value;
    const found = templates.find((t) => t.id === id);
    if (found) {
      applyTemplate(found);
      showToast(`Loaded template: "${found.name}"`, 'info');
    }
  };

  // Quick-fill from existing portal
  const handleQuickFillFromPortal = (portalId) => {
    const portal = availablePortals.find((p) => p.id === portalId);
    if (!portal) return;

    setPortalName(portal.name || '');
    setWebsiteUrl(portal.url || '');
    setSubject(`New Enterprise Portal Available: ${portal.name}`);
    if (portal.description) {
      setMainMessage(
        `We are pleased to inform you that "${portal.name}" has been integrated into the centralized RBPSSK Enterprise Portal. ${portal.description}`
      );
    }
    showToast(`Applied portal details for "${portal.name}"`, 'success');
  };

  // Format Helper for Additional Info
  const insertFormatting = (tagStart, tagEnd) => {
    const textarea = additionalInfoTextareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = additionalInfo.substring(start, end);
    const replacement = `${tagStart}${selected || 'text'}${tagEnd}`;

    const updated = additionalInfo.substring(0, start) + replacement + additionalInfo.substring(end);
    setAdditionalInfo(updated);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + tagStart.length, start + tagStart.length + (selected ? selected.length : 4));
    }, 50);
  };

  // Save current template
  const handleSaveTemplate = async () => {
    if (!selectedTemplateId) {
      setSaveAsModalOpen(true);
      return;
    }
    setSavingTemplate(true);
    try {
      const res = await api.put(`/api/admin/email-builder/templates/${selectedTemplateId}`, {
        name: templateName,
        subject,
        greeting,
        portalName,
        websiteUrl,
        ctaLabel,
        mainMessage,
        additionalInfo,
        signature
      });
      showToast('Template saved successfully', 'success');
      // Update local list
      setTemplates((prev) => prev.map((t) => (t.id === selectedTemplateId ? res.template : t)));
    } catch (err) {
      showToast(err.message || 'Failed to save template', 'error');
    } finally {
      setSavingTemplate(false);
    }
  };

  // Save as new template
  const handleSaveAsNew = async () => {
    if (!newTemplateName.trim()) {
      showToast('Please provide a template name', 'error');
      return;
    }
    setSavingTemplate(true);
    try {
      const res = await api.post('/api/admin/email-builder/templates', {
        name: newTemplateName.trim(),
        subject,
        greeting,
        portalName,
        websiteUrl,
        ctaLabel,
        mainMessage,
        additionalInfo,
        signature
      });
      showToast('New template created successfully', 'success');
      setTemplates((prev) => [res.template, ...prev]);
      setSelectedTemplateId(res.template.id);
      setTemplateName(res.template.name);
      setSaveAsModalOpen(false);
      setNewTemplateName('');
    } catch (err) {
      showToast(err.message || 'Failed to create new template', 'error');
    } finally {
      setSavingTemplate(false);
    }
  };

  // Delete current template
  const handleDeleteTemplate = async () => {
    if (!selectedTemplateId) return;
    if (!window.confirm(`Are you sure you want to delete template "${templateName}"?`)) return;

    try {
      await api.delete(`/api/admin/email-builder/templates/${selectedTemplateId}`);
      showToast('Template deleted', 'info');
      const filtered = templates.filter((t) => t.id !== selectedTemplateId);
      setTemplates(filtered);
      if (filtered.length > 0) {
        applyTemplate(filtered[0]);
      } else {
        setSelectedTemplateId('');
      }
    } catch (err) {
      showToast(err.message || 'Failed to delete template', 'error');
    }
  };

  // Real-time generated HTML for live preview
  const livePreviewHtml = useMemo(() => {
    const resolvedGreeting = greeting
      .replace(/\{\{\s*name\s*\}\}/gi, sampleRecipientName)
      .replace(/\{\{\s*recipientName\s*\}\}/gi, sampleRecipientName)
      .replace(/\{\{\s*portalName\s*\}\}/gi, portalName);

    const resolvedMain = mainMessage
      .replace(/\{\{\s*name\s*\}\}/gi, sampleRecipientName)
      .replace(/\{\{\s*portalName\s*\}\}/gi, portalName)
      .replace(/\{\{\s*websiteUrl\s*\}\}/gi, websiteUrl);

    const formattedSig = signature.replace(/\n/g, '<br/>');
    const safeUrl = isSafeUrl(websiteUrl) ? websiteUrl : '#';

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject || 'Portal Announcement'}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; width: 100%; margin: 0; padding: 24px 8px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 580px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.06); border: 1px solid #e2e8f0;">
          
          <!-- Header Banner -->
          <tr>
            <td style="background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); background-color: #064e3b; padding: 28px 24px; text-align: center;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto 10px auto;">
                <tr>
                  <td style="background-color: rgba(255, 255, 255, 0.18); border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 9999px; padding: 3px 12px; font-size: 10px; font-weight: 700; color: #ffffff; text-transform: uppercase; letter-spacing: 0.8px;">
                    &#10024; New Portal Announcement
                  </td>
                </tr>
              </table>
              <h1 style="margin: 0 0 4px 0; font-size: 18px; font-weight: 800; color: #ffffff; letter-spacing: -0.2px; line-height: 1.3;">
                Rajarambapu Patil Sahakari Sakhar Karkhana Ltd.
              </h1>
              <p style="margin: 0; font-size: 11px; font-weight: 500; color: #a7f3d0;">
                Centralized Enterprise Workspace & Gateway
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding: 26px 24px 20px 24px;">
              <p style="margin: 0 0 10px 0; font-size: 15px; font-weight: 700; color: #0f172a;">
                ${resolvedGreeting}
              </p>
              <p style="margin: 0 0 20px 0; font-size: 13.5px; line-height: 1.6; color: #334155;">
                ${resolvedMain || 'A new enterprise web application is now active on your workspace.'}
              </p>

              <!-- Portal Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom: 22px; background-color: #f0fdf4; border: 1.5px solid #86efac; border-radius: 12px;">
                <tr>
                  <td style="padding: 20px 16px; text-align: center;">
                    <div style="font-size: 10px; font-weight: 700; color: #166534; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 4px;">
                      Integrated Web Application
                    </div>
                    <div style="font-size: 18px; font-weight: 800; color: #065f46; margin-bottom: 14px;">
                      ${portalName || 'Enterprise Web Application'}
                    </div>

                    <!-- CTA Button -->
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 0 auto;">
                      <tr>
                        <td align="center" style="background-color: #059669; border-radius: 10px;">
                          <a href="${safeUrl}" target="_blank" style="display: inline-block; padding: 11px 26px; font-size: 13px; font-weight: 700; color: #ffffff; text-decoration: none; border-radius: 10px; background-color: #059669; border: 1px solid #047857;">
                            ${ctaLabel || 'Launch Portal Now'} &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>

                    <div style="font-size: 11px; color: #64748b; margin-top: 12px; font-family: monospace; word-break: break-all;">
                      ${websiteUrl}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Additional Guidelines -->
              ${
                additionalInfo
                  ? `
              <div style="margin-bottom: 22px; padding: 16px 18px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;">
                <div style="font-size: 12px; font-weight: 700; color: #1e293b; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px;">
                  &#128221; Additional Information & Guidelines
                </div>
                <div style="font-size: 12.5px; line-height: 1.6; color: #475569;">
                  ${additionalInfo}
                </div>
              </div>`
                  : ''
              }

              <!-- Security Notice -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom: 20px; background-color: #eff6ff; border-left: 3.5px solid #3b82f6; border-radius: 4px;">
                <tr>
                  <td style="padding: 10px 14px; font-size: 11.5px; color: #1e40af; line-height: 1.5;">
                    &#128274; <strong>Security & Single-Sign-On:</strong> You can launch this application directly from your portal dashboard. Credentials are encrypted using client-side AES-256-GCM vault security.
                  </td>
                </tr>
              </table>

              <!-- Sign-off -->
              <div style="margin-top: 22px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-size: 12.5px; line-height: 1.5; color: #475569;">
                <p style="margin: 0 0 3px 0; font-weight: 600; color: #0f172a;">With regards,</p>
                <p style="margin: 0; font-weight: 500; color: #334155;">
                  ${formattedSig}
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 18px 20px; text-align: center;">
              <p style="margin: 0 0 4px 0; font-size: 11px; font-weight: 700; color: #475569;">
                RBPSSK Ltd. &bull; Enterprise IT Department
              </p>
              <p style="margin: 0; font-size: 9.5px; color: #94a3b8; line-height: 1.4;">
                Rajaramnagar, Post: Sakharale, Tal: Walwa, Dist: Sangli, Maharashtra - 415414
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>`;
  }, [
    subject,
    greeting,
    portalName,
    websiteUrl,
    ctaLabel,
    mainMessage,
    additionalInfo,
    signature,
    sampleRecipientName
  ]);

  // Compute final recipients array based on mode
  const finalRecipientsList = useMemo(() => {
    if (recipientMode === 'ALL') {
      return portalUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email
      }));
    }
    if (recipientMode === 'SELECT') {
      return portalUsers
        .filter((u) => selectedUserIds.includes(u.id))
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email
        }));
    }
    if (recipientMode === 'MANUAL') {
      return manualRecipients.map((email) => ({
        id: email,
        name: email.split('@')[0],
        email
      }));
    }
    return [];
  }, [recipientMode, portalUsers, selectedUserIds, manualRecipients]);

  // URL validation check
  const isUrlValid = isSafeUrl(websiteUrl);

  // Send Test Email handler
  const handleSendTestEmail = async () => {
    if (!testEmailAddress || !testEmailAddress.includes('@')) {
      showToast('Please enter a valid test email address', 'error');
      return;
    }
    setSendingTest(true);
    try {
      const res = await api.post('/api/admin/email-builder/test-email', {
        testEmail: testEmailAddress,
        templateData: {
          subject,
          greeting,
          portalName,
          websiteUrl,
          ctaLabel,
          mainMessage,
          additionalInfo,
          signature
        }
      });
      showToast(res.message || 'Test email dispatched successfully', 'success');
      setTestModalOpen(false);
    } catch (err) {
      showToast(err.message || 'Failed to send test email', 'error');
    } finally {
      setSendingTest(false);
    }
  };

  // Dispatch Announcement Email to all recipients
  const handleDispatchAnnouncement = async () => {
    if (finalRecipientsList.length === 0) {
      showToast('Please select at least one recipient', 'error');
      return;
    }
    if (!isUrlValid) {
      showToast('Please provide a valid website URL (http:// or https://)', 'error');
      return;
    }
    if (!subject.trim()) {
      showToast('Email subject is required', 'error');
      return;
    }
    if (!portalName.trim()) {
      showToast('Portal name is required', 'error');
      return;
    }

    setSendingAnnouncement(true);
    try {
      const res = await api.post('/api/admin/email-builder/send', {
        templateData: {
          subject,
          greeting,
          portalName,
          websiteUrl,
          ctaLabel,
          mainMessage,
          additionalInfo,
          signature
        },
        recipients: finalRecipientsList
      });

      setDispatchResults(res.results);
      showToast(res.message || 'Announcement sent successfully', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to send announcement', 'error');
    } finally {
      setSendingAnnouncement(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Toolbar */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-surface-200/80 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold uppercase tracking-wider mb-2">
            <Sparkles className="w-3 h-3 text-emerald-600" />
            <span>Interactive Email Builder</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-surface-900 tracking-tight">
            Portal Announcement Email Builder
          </h2>
          <p className="text-xs sm:text-sm text-surface-500 mt-0.5">
            Design and dispatch responsive email notifications to employees whenever a new website is added.
          </p>
        </div>

        {/* Template Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Template Selector */}
          <div className="flex items-center gap-2">
            <select
              value={selectedTemplateId}
              onChange={handleTemplateChange}
              disabled={loadingTemplates}
              className="text-xs font-semibold px-3 py-2 rounded-xl border border-surface-200 bg-surface-50 text-surface-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} {t.isDefault ? '(Default)' : ''}
                </option>
              ))}
            </select>

            <Button
              variant="outline"
              size="sm"
              onClick={handleSaveTemplate}
              loading={savingTemplate}
              title="Save changes to active template"
              className="text-xs font-semibold"
            >
              <Save className="w-3.5 h-3.5 mr-1 text-surface-600" />
              Save
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setSaveAsModalOpen(true)}
              title="Save as a new reusable template"
              className="text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5 mr-1 text-surface-600" />
              Save As
            </Button>

            {templates.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDeleteTemplate}
                title="Delete active template"
                className="text-xs text-rose-600 hover:bg-rose-50 p-2"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Layout: Form on Left, Live Preview on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Form Controls (7 cols) */}
        <div className="lg:col-span-6 xl:col-span-7 space-y-6">
          {/* Section 1: Quick Auto-Fill from Existing Portal */}
          {availablePortals.length > 0 && (
            <div className="bg-gradient-to-r from-emerald-50/80 to-teal-50/50 rounded-2xl p-4 border border-emerald-200/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <div>
                  <p className="text-xs font-bold text-emerald-950">Quick-Fill From Registered Portal</p>
                  <p className="text-[11px] text-emerald-700">Auto-populates portal name, URL, and introduction.</p>
                </div>
              </div>
              <select
                onChange={(e) => {
                  if (e.target.value) handleQuickFillFromPortal(e.target.value);
                }}
                defaultValue=""
                className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-emerald-300 bg-white text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              >
                <option value="" disabled>
                  Select a portal...
                </option>
                {availablePortals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Section 2: Email Configuration Form */}
          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold text-surface-400 uppercase tracking-wider mb-1">
              <LayoutTemplate className="w-3.5 h-3.5 text-brand-600" />
              <span>Email Content & Details</span>
            </div>

            {/* Email Subject */}
            <div>
              <label className="block text-xs font-bold text-surface-700 uppercase tracking-wider mb-1.5">
                Email Subject <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. New Enterprise Portal Available: {{portalName}}"
                className="w-full text-xs font-medium px-3.5 py-2.5 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
              <p className="text-[10px] text-surface-400 mt-1">
                Variables: <code className="bg-surface-100 px-1 py-0.5 rounded text-brand-700">{'{{portalName}}'}</code>,{' '}
                <code className="bg-surface-100 px-1 py-0.5 rounded text-brand-700">{'{{name}}'}</code>
              </p>
            </div>

            {/* Greeting & Portal Name Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-surface-700 uppercase tracking-wider mb-1.5">
                  Greeting Message <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={greeting}
                  onChange={(e) => setGreeting(e.target.value)}
                  placeholder="e.g. Dear {{name}},"
                  className="w-full text-xs font-medium px-3.5 py-2.5 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-surface-700 uppercase tracking-wider mb-1.5">
                  Portal / Website Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={portalName}
                  onChange={(e) => setPortalName(e.target.value)}
                  placeholder="e.g. Sugar Connect Portal"
                  className="w-full text-xs font-medium px-3.5 py-2.5 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
            </div>

            {/* Website URL & CTA Button Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-8">
                <label className="block text-xs font-bold text-surface-700 uppercase tracking-wider mb-1.5">
                  Website URL <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://example.rbpssk.com"
                    className={`w-full text-xs font-medium pl-3.5 pr-8 py-2.5 rounded-xl border ${
                      isUrlValid ? 'border-surface-200' : 'border-rose-300 bg-rose-50/30'
                    } bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100 font-mono`}
                  />
                  <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none">
                    {isUrlValid ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-500" />
                    )}
                  </div>
                </div>
                {!isUrlValid && (
                  <p className="text-[10px] text-rose-600 mt-1 font-medium">
                    Must start with http:// or https:// (valid URL format)
                  </p>
                )}
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-bold text-surface-700 uppercase tracking-wider mb-1.5">
                  CTA Button Label
                </label>
                <input
                  type="text"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Launch Portal Now"
                  className="w-full text-xs font-medium px-3.5 py-2.5 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
            </div>

            {/* Main Message */}
            <div>
              <label className="block text-xs font-bold text-surface-700 uppercase tracking-wider mb-1.5">
                Main Announcement Message <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={mainMessage}
                onChange={(e) => setMainMessage(e.target.value)}
                placeholder="Introduce the new portal, its primary function, and why it is being provided..."
                className="w-full text-xs font-medium px-3.5 py-2.5 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100 leading-relaxed"
              />
            </div>

            {/* Additional Information (Rich-Text Editor) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-surface-700 uppercase tracking-wider">
                  Additional Information (Rich-Text Guidelines)
                </label>
                {/* Editor Toolbar */}
                <div className="flex items-center gap-1 bg-surface-100 p-0.5 rounded-lg border border-surface-200">
                  <button
                    type="button"
                    onClick={() => insertFormatting('<b>', '</b>')}
                    className="p-1 rounded text-surface-600 hover:text-surface-900 hover:bg-white transition-colors"
                    title="Bold"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('<i>', '</i>')}
                    className="p-1 rounded text-surface-600 hover:text-surface-900 hover:bg-white transition-colors"
                    title="Italic"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('<ul>\n  <li>', '</li>\n</ul>')}
                    className="p-1 rounded text-surface-600 hover:text-surface-900 hover:bg-white transition-colors"
                    title="Bullet List"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('<ol>\n  <li>', '</li>\n</ol>')}
                    className="p-1 rounded text-surface-600 hover:text-surface-900 hover:bg-white transition-colors"
                    title="Numbered List"
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertFormatting('<h3>', '</h3>')}
                    className="p-1 px-1.5 rounded text-[10px] font-bold text-surface-600 hover:text-surface-900 hover:bg-white transition-colors"
                    title="Heading 3"
                  >
                    H3
                  </button>
                </div>
              </div>
              <textarea
                ref={additionalInfoTextareaRef}
                rows={5}
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                placeholder="Enter HTML guidelines, access steps, and instructions..."
                className="w-full text-xs font-mono font-medium px-3.5 py-2.5 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100 leading-relaxed"
              />
              <p className="text-[10px] text-surface-400 mt-1">
                HTML tags allowed: <code className="bg-surface-100 px-1 py-0.5 rounded">&lt;b&gt;</code>,{' '}
                <code className="bg-surface-100 px-1 py-0.5 rounded">&lt;i&gt;</code>,{' '}
                <code className="bg-surface-100 px-1 py-0.5 rounded">&lt;ul&gt;</code>,{' '}
                <code className="bg-surface-100 px-1 py-0.5 rounded">&lt;li&gt;</code>,{' '}
                <code className="bg-surface-100 px-1 py-0.5 rounded">&lt;h3&gt;</code>
              </p>
            </div>

            {/* Administration Signature */}
            <div>
              <label className="block text-xs font-bold text-surface-700 uppercase tracking-wider mb-1.5">
                Administration Sign-off Signature
              </label>
              <textarea
                rows={2}
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder="Department name and organization"
                className="w-full text-xs font-medium px-3.5 py-2 rounded-xl border border-surface-200 bg-surface-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
          </div>

          {/* Section 3: Recipient Management */}
          <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-surface-400 uppercase tracking-wider">
                <Users className="w-3.5 h-3.5 text-brand-600" />
                <span>Recipient Selection</span>
              </div>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                {finalRecipientsList.length} recipient(s) targeted
              </span>
            </div>

            {/* Recipient Mode Tabs */}
            <div className="grid grid-cols-3 gap-2 p-1 bg-surface-100 rounded-xl">
              <button
                type="button"
                onClick={() => setRecipientMode('ALL')}
                className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                  recipientMode === 'ALL'
                    ? 'bg-white text-brand-700 shadow-soft-sm font-bold'
                    : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                All Users ({portalUsers.length})
              </button>
              <button
                type="button"
                onClick={() => setRecipientMode('SELECT')}
                className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                  recipientMode === 'SELECT'
                    ? 'bg-white text-brand-700 shadow-soft-sm font-bold'
                    : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                Specific Users
              </button>
              <button
                type="button"
                onClick={() => setRecipientMode('MANUAL')}
                className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                  recipientMode === 'MANUAL'
                    ? 'bg-white text-brand-700 shadow-soft-sm font-bold'
                    : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                Manual Emails
              </button>
            </div>

            {/* Specific Users Checklist */}
            {recipientMode === 'SELECT' && (
              <div className="border border-surface-200 rounded-2xl p-3 max-h-48 overflow-y-auto space-y-1.5 bg-surface-50/50">
                {portalUsers.map((u) => {
                  const checked = selectedUserIds.includes(u.id);
                  return (
                    <label
                      key={u.id}
                      className={`flex items-center justify-between p-2 rounded-xl cursor-pointer text-xs transition-colors ${
                        checked ? 'bg-brand-50 border border-brand-200' : 'hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedUserIds((prev) => [...prev, u.id]);
                            } else {
                              setSelectedUserIds((prev) => prev.filter((id) => id !== u.id));
                            }
                          }}
                          className="rounded border-surface-300 text-brand-600 focus:ring-brand-500"
                        />
                        <div>
                          <p className="font-semibold text-surface-900">{u.name}</p>
                          <p className="text-[10px] text-surface-500 font-mono">{u.email}</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-surface-100 text-surface-600">
                        {u.department}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Manual Email Input */}
            {recipientMode === 'MANUAL' && (
              <div>
                <GmailRecipientInput
                  recipients={manualRecipients}
                  onChange={setManualRecipients}
                  placeholder="Type email addresses and press Enter or comma..."
                />
              </div>
            )}

            {/* Confidentiality Notice */}
            <div className="p-3 bg-surface-50 border border-surface-200/80 rounded-xl flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <p className="text-[11px] text-surface-600 leading-relaxed">
                <strong>Recipient Privacy Guaranteed:</strong> Emails are sent individually in separate 1-to-1 envelopes.
                No recipient will ever see other recipients' email addresses or identities.
              </p>
            </div>
          </div>

          {/* Action Dispatch Bar */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => setFullScreenPreviewOpen(true)}
              className="text-xs font-semibold"
            >
              <Eye className="w-4 h-4 mr-1 text-surface-600" />
              Full Preview
            </Button>

            <Button
              variant="secondary"
              onClick={() => setTestModalOpen(true)}
              className="text-xs font-semibold"
            >
              <MailCheck className="w-4 h-4 mr-1 text-surface-600" />
              Send Test Email
            </Button>

            <Button
              variant="primary"
              onClick={() => setConfirmSendOpen(true)}
              disabled={finalRecipientsList.length === 0 || !isUrlValid}
              className="text-xs font-semibold shadow-soft"
            >
              <Send className="w-4 h-4 mr-1.5" />
              Send Announcement ({finalRecipientsList.length})
            </Button>
          </div>
        </div>

        {/* Right Column: Live Interactive Email Preview (5 cols) */}
        <div className="lg:col-span-6 xl:col-span-5 sticky top-24 space-y-3">
          {/* Preview Controls Bar */}
          <div className="bg-white rounded-2xl p-3 border border-surface-200/80 shadow-soft-sm flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-surface-700 uppercase tracking-wider">Live Preview</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            </div>

            {/* Device Toggle */}
            <div className="flex items-center gap-1 bg-surface-100 p-0.5 rounded-xl border border-surface-200">
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  previewDevice === 'desktop'
                    ? 'bg-white text-surface-900 shadow-soft-sm font-bold'
                    : 'text-surface-500 hover:text-surface-800'
                }`}
                title="Desktop View (600px)"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  previewDevice === 'mobile'
                    ? 'bg-white text-surface-900 shadow-soft-sm font-bold'
                    : 'text-surface-500 hover:text-surface-800'
                }`}
                title="Mobile View (375px)"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mobile</span>
              </button>
            </div>

            {/* Dynamic Sample Recipient Selector */}
            <select
              value={sampleRecipientName}
              onChange={(e) => setSampleRecipientName(e.target.value)}
              className="text-[11px] font-medium px-2 py-1 rounded-lg border border-surface-200 bg-surface-50 text-surface-700 focus:outline-none max-w-[200px] truncate"
              title="Change preview recipient variable"
            >
              {portalUsers.length > 0 ? (
                portalUsers.map((u) => (
                  <option key={u.id} value={u.name || u.username}>
                    {u.name || u.username} {u.department ? `(${u.department})` : ''}
                  </option>
                ))
              ) : (
                <option value="Employee">Employee (Recipient)</option>
              )}
            </select>
          </div>

          {/* Rendered Email Frame Container */}
          <div
            className={`mx-auto transition-all duration-300 bg-surface-100 rounded-3xl p-3 border border-surface-200 shadow-soft-lg flex justify-center ${
              previewDevice === 'mobile' ? 'max-w-[390px]' : 'w-full'
            }`}
          >
            <div className="w-full bg-white rounded-2xl overflow-hidden border border-surface-200/80 shadow-soft">
              {/* Fake Browser / Client Chrome */}
              <div className="bg-surface-100 px-3.5 py-2 border-b border-surface-200 flex items-center justify-between text-[11px] text-surface-500">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                </div>
                <span className="truncate max-w-[220px] font-medium text-surface-600">
                  {subject || 'Portal Announcement'}
                </span>
                <span className="text-[10px] text-surface-400">Preview</span>
              </div>

              {/* Live iframe */}
              <iframe
                title="Live Email Preview"
                srcDoc={livePreviewHtml}
                className="w-full h-[620px] border-none bg-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* MODAL 1: Save As New Template */}
      <Modal
        isOpen={saveAsModalOpen}
        onClose={() => setSaveAsModalOpen(false)}
        title="Save as New Email Template"
        subtitle="Save your configuration to reuse whenever announcing new websites."
      >
        <div className="space-y-4">
          <Input
            label="Template Name"
            placeholder="e.g. ERP Announcement Template"
            value={newTemplateName}
            onChange={(e) => setNewTemplateName(e.target.value)}
            required
            autoFocus
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSaveAsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveAsNew} loading={savingTemplate}>
              Create Template
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL 2: Send Test Email */}
      <Modal
        isOpen={testModalOpen}
        onClose={() => setTestModalOpen(false)}
        title="Send Test Email Copy"
        subtitle="Dispatches a test copy strictly to your email address to verify inbox appearance."
      >
        <div className="space-y-4">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
            &#9888;&#65039; <strong>Test Mode:</strong> This email will only be sent to the address specified below. It will have subject prefixed with <code>[TEST]</code>.
          </div>

          <Input
            label="Test Recipient Email"
            type="email"
            placeholder="e.g. yourname@example.com"
            value={testEmailAddress}
            onChange={(e) => setTestEmailAddress(e.target.value)}
            required
            autoFocus
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setTestModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSendTestEmail} loading={sendingTest}>
              Send Test Email
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL 3: Confirm Announcement Dispatch */}
      <Modal
        isOpen={confirmSendOpen}
        onClose={() => {
          setConfirmSendOpen(false);
          setDispatchResults(null);
        }}
        title="Confirm Announcement Dispatch"
        subtitle={`Ready to broadcast "${portalName}" to ${finalRecipientsList.length} recipient(s).`}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          {dispatchResults ? (
            <div className="space-y-3">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-1">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <h4 className="text-sm font-bold text-emerald-950">Broadcast Complete</h4>
                <p className="text-xs text-emerald-800">
                  Successfully delivered to {dispatchResults.sentCount} of {dispatchResults.total} recipients.
                </p>
              </div>

              <div className="max-h-40 overflow-y-auto space-y-1 text-xs border border-surface-200 rounded-xl p-2 bg-surface-50">
                {dispatchResults.dispatches.map((d, i) => (
                  <div key={i} className="flex items-center justify-between py-1 px-2 border-b border-surface-100 last:border-none">
                    <span className="font-mono text-surface-700">{d.email}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        d.status === 'SENT' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {d.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  variant="primary"
                  onClick={() => {
                    setConfirmSendOpen(false);
                    setDispatchResults(null);
                  }}
                >
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 bg-surface-50 border border-surface-200 rounded-xl space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-surface-500">Portal Name:</span>
                  <span className="font-bold text-surface-900">{portalName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-surface-500">Website URL:</span>
                  <span className="font-mono font-bold text-brand-700 truncate max-w-[260px]">{websiteUrl}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-surface-500">Subject:</span>
                  <span className="font-medium text-surface-900 truncate max-w-[260px]">{subject}</span>
                </div>
                <div className="flex justify-between border-t border-surface-200 pt-2">
                  <span className="text-surface-500 font-bold">Total Recipients:</span>
                  <span className="font-extrabold text-brand-700 text-sm">{finalRecipientsList.length}</span>
                </div>
              </div>

              <div className="p-3 bg-brand-50 border border-brand-200 rounded-xl text-[11px] text-brand-900 leading-relaxed">
                &#128274; <strong>Privacy Protection:</strong> Every email is dispatched separately in an individual 1-to-1 envelope.
                Recipients will only see their own name and email address.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setConfirmSendOpen(false)} disabled={sendingAnnouncement}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleDispatchAnnouncement}
                  loading={sendingAnnouncement}
                  className="shadow-soft"
                >
                  Confirm & Dispatch Now
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL 4: Full-Screen Preview */}
      <Modal
        isOpen={fullScreenPreviewOpen}
        onClose={() => setFullScreenPreviewOpen(false)}
        title="Full Email Preview"
        subtitle={`Subject: ${subject}`}
        maxWidth="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="border border-surface-200 rounded-2xl overflow-hidden shadow-soft bg-surface-100 p-4">
            <iframe
              title="Full Screen Preview"
              srcDoc={livePreviewHtml}
              className="w-full h-[680px] border-none bg-white rounded-xl shadow-soft"
            />
          </div>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setFullScreenPreviewOpen(false)}>
              Close Preview
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
