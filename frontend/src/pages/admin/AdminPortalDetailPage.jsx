import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Eye,
  Trash2,
  Upload,
  Image as ImageIcon,
  Plus,
  ArrowUp,
  ArrowDown,
  Globe,
  Building,
  User,
  Mail,
  Phone,
  FileText,
  Shield,
  KeyRound,
  ExternalLink,
  Info,
  Check,
  AlertCircle,
  HelpCircle,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { api, isSafeUrl } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Modal } from '../../components/common/Modal';

export function AdminPortalDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [infoPreviewOpen, setInfoPreviewOpen] = useState(false);

  // Form State
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('ERP & Operations');
  const [department, setDepartment] = useState('');
  const [url, setUrl] = useState('');
  const [bannerImage, setBannerImage] = useState('');
  const [owner, setOwner] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [instructions, setInstructions] = useState('');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [vaultEnabled, setVaultEnabled] = useState(true);
  const [openInNewTab, setOpenInNewTab] = useState(true);
  const [displayOrder, setDisplayOrder] = useState(1);
  const [links, setLinks] = useState([]);

  // Banner Upload State
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [bannerFile, setBannerFile] = useState(null);

  useEffect(() => {
    let isMounted = true;
    async function loadPortal() {
      setLoading(true);
      try {
        const res = await api.get(`/api/admin/portals/${id}`);
        const p = res?.portal;
        if (!p) throw new Error('Portal not found');

        if (isMounted) {
          setName(p.name || '');
          setSubtitle(p.subtitle || '');
          setDescription(p.description || '');
          setCategory(p.category || 'General');
          setDepartment(p.department || '');
          setUrl(p.url || p.targetUrl || '');
          setBannerImage(p.bannerImage || '');
          setOwner(p.owner || '');
          setContactPerson(p.contactPerson || '');
          setSupportEmail(p.supportEmail || '');
          setSupportPhone(p.supportPhone || '');
          setInstructions(p.instructions || '');
          setNotes(p.notes || '');
          setIsActive(p.isActive !== false);
          setVaultEnabled(p.vaultEnabled !== false);
          setOpenInNewTab(p.openInNewTab !== false);
          setDisplayOrder(p.displayOrder || 1);
          setLinks(Array.isArray(p.links) ? p.links : []);
          setIsDirty(false);
        }
      } catch (err) {
        if (isMounted) {
          showToast(err.message || 'Failed to load portal record', 'error');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadPortal();
    return () => {
      isMounted = false;
    };
  }, [id]);

  const markDirty = () => {
    if (!isDirty) setIsDirty(true);
  };

  // Upload Banner Image
  const handleBannerUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Only PNG, JPEG, and WebP images are allowed', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Banner file size exceeds 5MB limit', 'error');
      return;
    }

    setUploadingBanner(true);
    try {
      const formData = new FormData();
      formData.append('banner', file);

      const res = await api.upload('/api/admin/portals/upload-banner', formData);
      if (res?.bannerUrl) {
        setBannerImage(res.bannerUrl);
        markDirty();
        showToast('Banner image uploaded successfully!', 'success');
      } else {
        throw new Error(res?.error || 'Failed to process banner image');
      }
    } catch (err) {
      showToast(err.message || 'Banner upload failed', 'error');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleRemoveBanner = () => {
    setBannerImage('');
    markDirty();
  };

  // Links Management
  const handleAddLink = () => {
    const newLink = {
      id: `link-${Date.now()}`,
      title: '',
      url: '',
      description: '',
      type: 'Documentation',
      displayOrder: links.length + 1,
      isActive: true,
    };
    setLinks([...links, newLink]);
    markDirty();
  };

  const handleUpdateLink = (index, field, value) => {
    const updated = [...links];
    updated[index] = { ...updated[index], [field]: value };
    setLinks(updated);
    markDirty();
  };

  const handleRemoveLink = (index) => {
    const updated = links.filter((_, i) => i !== index);
    setLinks(updated);
    markDirty();
  };

  const handleMoveLink = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= links.length) return;
    const updated = [...links];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    setLinks(updated);
    markDirty();
  };

  // Save Portal Data
  const handleSave = async (andPreview = false) => {
    if (!name.trim()) {
      showToast('Portal name is required', 'error');
      return;
    }
    if (!url.trim() || !isSafeUrl(url.trim())) {
      showToast('A valid destination URL (http:// or https://) is required', 'error');
      return;
    }

    // Validate resource links
    for (const l of links) {
      if (!l.title?.trim() || !l.url?.trim()) {
        showToast('All configured resource links must have a title and valid URL', 'error');
        return;
      }
      if (!isSafeUrl(l.url.trim())) {
        showToast(`Resource URL "${l.url}" is invalid`, 'error');
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        subtitle: subtitle.trim(),
        description: description.trim(),
        category: category.trim(),
        department: department.trim(),
        url: url.trim(),
        bannerImage: bannerImage.trim(),
        owner: owner.trim(),
        contactPerson: contactPerson.trim(),
        supportEmail: supportEmail.trim(),
        supportPhone: supportPhone.trim(),
        instructions: instructions.trim(),
        notes: notes.trim(),
        isActive,
        vaultEnabled,
        openInNewTab,
        displayOrder: parseInt(displayOrder, 10) || 1,
        links,
      };

      await api.put(`/api/admin/portals/${id}`, payload);
      setIsDirty(false);
      showToast('Portal configuration saved successfully!', 'success');

      if (andPreview) {
        navigate(`/portals/${id}`);
      }
    } catch (err) {
      showToast(err.message || 'Failed to save portal changes', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePortal = async () => {
    try {
      await api.delete(`/api/admin/portals/${id}`);
      showToast('Portal deleted permanently', 'success');
      navigate('/admin/portals');
    } catch (err) {
      showToast(err.message || 'Failed to delete portal', 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto py-10 space-y-6 animate-pulse">
        <div className="h-6 w-40 bg-surface-200 rounded"></div>
        <div className="h-40 bg-surface-100 rounded-3xl border border-surface-200"></div>
        <div className="h-96 bg-surface-100 rounded-3xl border border-surface-200"></div>
      </div>
    );
  }

  // Live banner styling for preview
  const liveBannerStyle = bannerImage
    ? {
        backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.45) 0%, rgba(15, 23, 42, 0.70) 50%, rgba(15, 23, 42, 0.94) 100%), url("${bannerImage}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : {
        backgroundImage: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #093322 100%)',
      };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-20">
      {/* Top Header / Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-surface-200 pb-5">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              if (isDirty && !window.confirm('You have unsaved changes. Discard and return?')) return;
              navigate('/admin/portals');
            }}
            className="p-2 rounded-xl bg-surface-100 hover:bg-surface-200 text-surface-600 transition-colors"
            title="Return to portals directory"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-surface-900 tracking-tight">
                Edit Portal: <span className="text-brand-600">{name || 'Untitled Portal'}</span>
              </h1>
              {isDirty && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
                  Unsaved Changes
                </span>
              )}
            </div>
            <p className="text-xs text-surface-500 font-mono mt-0.5">ID: {id}</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setInfoPreviewOpen(true)}
            icon={Eye}
          >
            Preview Info
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => handleSave(true)}
            disabled={saving}
            icon={ExternalLink}
          >
            Save & Preview
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => handleSave(false)}
            disabled={saving}
            icon={Save}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>

      {/* SECTION 1: Banner Image Management & Live Layout Preview */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-soft space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-surface-900 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-brand-600" />
              Banner Image & Hero Presentation
            </h2>
            <p className="text-xs text-surface-500 mt-0.5">
              Recreates the authentic Sugar Connect banner layout with responsive dark gradient overlay.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold border border-brand-200 transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingBanner ? 'Processing...' : 'Upload New Banner'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploadingBanner}
                onChange={handleBannerUpload}
              />
            </label>

            {bannerImage && (
              <button
                type="button"
                onClick={handleRemoveBanner}
                className="px-3 py-2 rounded-xl bg-surface-100 hover:bg-rose-50 hover:text-rose-600 text-surface-600 text-xs font-medium border border-surface-200 transition-colors"
              >
                Use Fallback Background
              </button>
            )}
          </div>
        </div>

        {/* Live Banner Preview in Actual Layout */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-surface-500 uppercase tracking-wider">
            <span>Live Card Preview</span>
            <span className="text-[11px] font-mono text-surface-400">
              {bannerImage ? bannerImage : 'Default Gradient Fallback'}
            </span>
          </div>

          <div
            className="w-full min-h-[260px] sm:min-h-[300px] rounded-3xl overflow-hidden shadow-xl border border-slate-700/40 p-6 sm:p-8 flex flex-col justify-between relative transition-all"
            style={liveBannerStyle}
          >
            {/* Top Bar Preview */}
            <div className="relative z-10 flex items-center justify-between">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-white text-[11px] font-semibold uppercase tracking-wide">
                <Sparkles className="w-3 h-3 text-brand-300" />
                {category || 'Category'}
              </span>

              <div className="px-2.5 py-1 rounded-lg bg-black/30 backdrop-blur-md border border-white/20 text-white/80 text-[10px] font-mono">
                Clickable Banner Area
              </div>
            </div>

            {/* Bottom Content Preview */}
            <div className="relative z-10 space-y-4 pt-10">
              <div>
                <h3 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight drop-shadow-md">
                  {name || 'Portal Name Preview'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-200 font-medium mt-1 drop-shadow">
                  {subtitle || 'Short subtitle and application description preview'}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white font-bold text-xs shadow-md">
                  Launch <ExternalLink className="w-3 h-3" />
                </span>
                <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/15 text-white text-xs font-semibold border border-white/20">
                  <Info className="w-3.5 h-3.5" /> Info
                </span>
                {vaultEnabled && (
                  <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600/30 text-emerald-200 text-xs font-semibold border border-emerald-400/30">
                    <KeyRound className="w-3.5 h-3.5" /> Vault
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Core Details Form */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-soft space-y-5">
        <h2 className="text-base font-bold text-surface-900 flex items-center gap-2">
          <FileText className="w-4 h-4 text-brand-600" />
          General Information & Identifiers
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Portal Name *"
            placeholder="e.g. Sugar Connect"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              markDirty();
            }}
            required
          />

          <Input
            label="Short Subtitle / Tagline"
            placeholder="e.g. Primary Sugar ERP portal"
            value={subtitle}
            onChange={(e) => {
              setSubtitle(e.target.value);
              markDirty();
            }}
          />

          <Input
            label="Category"
            placeholder="e.g. ERP & Operations, IT & Software, RBPSSK"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              markDirty();
            }}
          />

          <Input
            label="Department / Unit"
            placeholder="e.g. Sugar Manufacturing & Operations"
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              markDirty();
            }}
          />

          <div className="sm:col-span-2">
            <Input
              label="Destination Portal URL *"
              placeholder="http://192.168.1.91:8080/sugar-connect"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                markDirty();
              }}
              required
            />
            <p className="mt-1 text-[11px] text-surface-500">
              The external web address opened when clicking the banner card or Launch button.
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
              Full Description & Overview
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                markDirty();
              }}
              placeholder="Detailed operational purpose, workflow guidelines, and system overview..."
              className="w-full p-3.5 rounded-2xl border border-surface-300 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* SECTION 3: Responsible Team & Support Contact */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-soft space-y-5">
        <h2 className="text-base font-bold text-surface-900 flex items-center gap-2">
          <Building className="w-4 h-4 text-brand-600" />
          Responsible Department & Support Contacts
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="System Owner / Team"
            placeholder="e.g. IT Department & Systems Division"
            value={owner}
            onChange={(e) => {
              setOwner(e.target.value);
              markDirty();
            }}
          />

          <Input
            label="Contact Person"
            placeholder="e.g. Systems Engineer / IT Lead"
            value={contactPerson}
            onChange={(e) => {
              setContactPerson(e.target.value);
              markDirty();
            }}
          />

          <Input
            label="Support Email"
            type="email"
            placeholder="support@rbpssk.com"
            value={supportEmail}
            onChange={(e) => {
              setSupportEmail(e.target.value);
              markDirty();
            }}
          />

          <Input
            label="Support Phone / Extension"
            placeholder="+91 (0231) 260-0000 ext. 104"
            value={supportPhone}
            onChange={(e) => {
              setSupportPhone(e.target.value);
              markDirty();
            }}
          />
        </div>
      </section>

      {/* SECTION 4: Access Instructions & Security Notes */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-soft space-y-5">
        <h2 className="text-base font-bold text-surface-900 flex items-center gap-2">
          <Shield className="w-4 h-4 text-brand-600" />
          Access Instructions & Operational Notes
        </h2>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
              Access & Login Instructions
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => {
                setInstructions(e.target.value);
                markDirty();
              }}
              placeholder="e.g. Requires enterprise VPN or connection to Factory LAN..."
              className="w-full p-3.5 rounded-2xl border border-surface-300 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
              Security & Compliance Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                markDirty();
              }}
              placeholder="e.g. Shared session credentials are encrypted in Vault..."
              className="w-full p-3.5 rounded-2xl border border-surface-300 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* SECTION 5: Links & Resources Management */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-soft space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-surface-900 flex items-center gap-2">
              <Globe className="w-4 h-4 text-brand-600" />
              Related Links & Resources ({links.length})
            </h2>
            <p className="text-xs text-surface-500 mt-0.5">
              Provide documentation, user guides, or external support links for this portal.
            </p>
          </div>

          <Button type="button" size="sm" variant="secondary" onClick={handleAddLink} icon={Plus}>
            Add Link
          </Button>
        </div>

        {links.length === 0 ? (
          <div className="text-center py-8 px-4 rounded-2xl bg-surface-50 border border-dashed border-surface-300 text-xs text-surface-500">
            No related links configured. Click "Add Link" above to attach documentation or helpdesk links.
          </div>
        ) : (
          <div className="space-y-3">
            {links.map((link, idx) => (
              <div
                key={link.id || idx}
                className="p-4 rounded-2xl border border-surface-200 bg-surface-50/50 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-surface-200 pb-2">
                  <span className="text-xs font-bold text-surface-600 uppercase tracking-wider">
                    Resource #{idx + 1}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveLink(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 rounded text-surface-400 hover:text-surface-700 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveLink(idx, 1)}
                      disabled={idx === links.length - 1}
                      className="p-1 rounded text-surface-400 hover:text-surface-700 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveLink(idx)}
                      className="p-1 rounded text-surface-400 hover:text-rose-600"
                      title="Remove link"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Link Title *"
                    placeholder="e.g. User Manual (PDF)"
                    value={link.title}
                    onChange={(e) => handleUpdateLink(idx, 'title', e.target.value)}
                  />

                  <Input
                    label="Destination URL *"
                    placeholder="https://docs.rbpssk.com/..."
                    value={link.url}
                    onChange={(e) => handleUpdateLink(idx, 'url', e.target.value)}
                  />

                  <div>
                    <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
                      Category / Type
                    </label>
                    <select
                      value={link.type || 'Documentation'}
                      onChange={(e) => handleUpdateLink(idx, 'type', e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-surface-300 text-xs focus:border-brand-500 focus:outline-none"
                    >
                      <option value="Documentation">Documentation</option>
                      <option value="User Guide">User Guide</option>
                      <option value="Helpdesk">Helpdesk</option>
                      <option value="API Specs">API Specs</option>
                      <option value="External Resource">External Resource</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <Input
                      label="Short Description (Optional)"
                      placeholder="Brief note about this resource..."
                      value={link.description || ''}
                      onChange={(e) => handleUpdateLink(idx, 'description', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECTION 6: Action & Access Settings */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-soft space-y-5">
        <h2 className="text-base font-bold text-surface-900 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-brand-600" />
          Action & Access Controls
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Active Status */}
          <label className="flex items-center gap-3 p-4 rounded-2xl bg-surface-50 border border-surface-200 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => {
                setIsActive(e.target.checked);
                markDirty();
              }}
              className="w-4 h-4 text-brand-600 rounded border-surface-300 focus:ring-brand-500"
            />
            <div>
              <p className="text-xs font-bold text-surface-900">Active & Visible</p>
              <p className="text-[11px] text-surface-500">Enable launch in directory</p>
            </div>
          </label>

          {/* Vault Enabled */}
          <label className="flex items-center gap-3 p-4 rounded-2xl bg-surface-50 border border-surface-200 cursor-pointer">
            <input
              type="checkbox"
              checked={vaultEnabled}
              onChange={(e) => {
                setVaultEnabled(e.target.checked);
                markDirty();
              }}
              className="w-4 h-4 text-brand-600 rounded border-surface-300 focus:ring-brand-500"
            />
            <div>
              <p className="text-xs font-bold text-surface-900">Vault Action Enabled</p>
              <p className="text-[11px] text-surface-500">Allow authorized credentials view</p>
            </div>
          </label>

          {/* Open in New Tab */}
          <label className="flex items-center gap-3 p-4 rounded-2xl bg-surface-50 border border-surface-200 cursor-pointer">
            <input
              type="checkbox"
              checked={openInNewTab}
              onChange={(e) => {
                setOpenInNewTab(e.target.checked);
                markDirty();
              }}
              className="w-4 h-4 text-brand-600 rounded border-surface-300 focus:ring-brand-500"
            />
            <div>
              <p className="text-xs font-bold text-surface-900">Open in New Tab</p>
              <p className="text-[11px] text-surface-500">Launch with _blank</p>
            </div>
          </label>
        </div>
      </section>

      {/* Danger Zone: Delete Portal */}
      <section className="bg-rose-50/40 rounded-3xl p-6 sm:p-8 border border-rose-200/80 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-rose-900">Danger Zone: Delete Portal</h3>
          <p className="text-xs text-rose-700 mt-0.5 max-w-md">
            Permanently remove this portal from directory, user permissions, and Vault records.
          </p>
        </div>

        <Button
          type="button"
          variant="danger"
          size="sm"
          onClick={() => setDeleteConfirmOpen(true)}
          icon={Trash2}
        >
          Delete Portal
        </Button>
      </section>

      {/* Info View Preview Modal */}
      <Modal
        isOpen={infoPreviewOpen}
        onClose={() => setInfoPreviewOpen(false)}
        title={name || 'Portal Name'}
        subtitle={subtitle || 'Portal Information Preview'}
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 bg-surface-50 rounded-xl border border-surface-200">
            <span className="font-bold text-surface-500 uppercase">Destination URL:</span>
            <p className="font-mono mt-1 text-surface-900 break-all">{url || 'Not set'}</p>
          </div>
          {description && (
            <div>
              <span className="font-bold text-surface-500 uppercase">Description:</span>
              <p className="mt-1 text-surface-700 leading-relaxed whitespace-pre-line">{description}</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-surface-100">
            <div>
              <span className="font-bold text-surface-400 uppercase">Owner:</span>
              <p className="font-semibold text-surface-800">{owner || '—'}</p>
            </div>
            <div>
              <span className="font-bold text-surface-400 uppercase">Contact:</span>
              <p className="font-semibold text-surface-800">{contactPerson || '—'}</p>
            </div>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        title="Confirm Portal Deletion"
        subtitle="This action cannot be undone."
      >
        <div className="space-y-4 text-sm">
          <p className="text-surface-600">
            Are you sure you want to delete <strong className="text-surface-900">{name}</strong>?
            All associated employee permissions and Vault records will also be cleaned up.
          </p>
          <div className="flex justify-end gap-3 pt-3">
            <Button variant="secondary" onClick={() => setDeleteConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDeletePortal} icon={Trash2}>
              Yes, Delete Permanently
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
