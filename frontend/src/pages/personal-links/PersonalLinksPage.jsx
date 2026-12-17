import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Bookmark, ExternalLink, Edit2, Trash2, Copy, Check, Globe } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import { SearchInput } from '../../components/common/SearchInput';
import { Badge } from '../../components/common/Badge';
import { api, isSafeUrl } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function PersonalLinksPage() {
  const { showToast } = useToast();
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const fetchLinks = async () => {
    setLoading(true);
    try {
      const data = await api.get('/api/personal-links');
      const list = Array.isArray(data) ? data : (data?.links || []);
      setLinks(list);
    } catch (err) {
      showToast('Failed to load personal links', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLinks();
  }, []);

  const categories = useMemo(() => {
    const set = new Set();
    links.forEach((l) => {
      if (l.category) set.add(l.category);
    });
    return ['ALL', ...Array.from(set)];
  }, [links]);

  const filteredLinks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return links.filter((l) => {
      const matchCat = selectedCategory === 'ALL' || l.category === selectedCategory;
      if (!matchCat) return false;
      if (!q) return true;
      return (
        l.title?.toLowerCase().includes(q) ||
        l.url?.toLowerCase().includes(q) ||
        l.category?.toLowerCase().includes(q) ||
        l.description?.toLowerCase().includes(q)
      );
    });
  }, [links, selectedCategory, searchQuery]);

  const handleOpenCreate = () => {
    setEditingLink(null);
    setTitle('');
    setUrl('');
    setCategory('General');
    setDescription('');
    setModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingLink(item);
    setTitle(item.title);
    setUrl(item.url);
    setCategory(item.category || 'General');
    setDescription(item.description || '');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isSafeUrl(url)) {
      showToast('Please provide a valid, safe HTTP/HTTPS URL', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingLink) {
        await api.put(`/api/personal-links/${editingLink.id}`, {
          title,
          url,
          category,
          description,
        });
        showToast('Personal link updated', 'success');
      } else {
        await api.post('/api/personal-links', {
          title,
          url,
          category,
          description,
        });
        showToast('Personal link created', 'success');
      }
      setModalOpen(false);
      fetchLinks();
    } catch (err) {
      showToast(err.message || 'Failed to save link', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this personal link?')) return;
    try {
      await api.delete(`/api/personal-links/${id}`);
      showToast('Link removed', 'info');
      setLinks((prev) => prev.filter((l) => l.id !== id));
    } catch (err) {
      showToast(err.message || 'Failed to delete link', 'error');
    }
  };

  const handleCopy = (item) => {
    navigator.clipboard.writeText(item.url);
    setCopiedId(item.id);
    showToast('Link copied to clipboard', 'success');
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-card">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-surface-900 tracking-tight">
            My Personal Links
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-surface-500">
            Bookmark your frequently visited external workflows, documents, and reference tools.
          </p>
        </div>
        <Button onClick={handleOpenCreate} icon={Plus} size="md">
          Add Personal Link
        </Button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 ${
                selectedCategory === cat
                  ? 'bg-brand-600 text-white shadow-soft'
                  : 'bg-white text-surface-600 hover:bg-surface-100 border border-surface-200/80'
              }`}
            >
              {cat === 'ALL' ? 'All Categories' : cat}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-72">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="Search links..."
          />
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 bg-white rounded-2xl border border-surface-200 p-5 shadow-card animate-pulse" />
          ))}
        </div>
      ) : filteredLinks.length === 0 ? (
        <div className="text-center py-16 px-4 bg-white rounded-3xl border border-surface-200/80 shadow-card">
          <Bookmark className="w-12 h-12 text-surface-300 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-surface-900">No Personal Links Saved</h3>
          <p className="mt-1 text-xs text-surface-400 max-w-sm mx-auto">
            {searchQuery
              ? `No links matched '${searchQuery}'.`
              : 'Add your frequently used external portals and URLs for quick access.'}
          </p>
          {!searchQuery && (
            <Button onClick={handleOpenCreate} size="sm" className="mt-4" icon={Plus}>
              Add Your First Link
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {filteredLinks.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-surface-200/80 p-5 shadow-card hover:shadow-card-hover transition-all duration-200 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400">
                    {item.category || 'General'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      className="p-1.5 text-surface-400 hover:text-surface-700 rounded-lg hover:bg-surface-100 transition-colors"
                      title="Copy URL"
                    >
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(item)}
                      className="p-1.5 text-surface-400 hover:text-surface-700 rounded-lg hover:bg-surface-100 transition-colors"
                      title="Edit link"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-surface-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                      title="Delete link"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="text-sm font-bold text-surface-900 line-clamp-1">{item.title}</h3>
                <p className="mt-1 text-xs text-surface-400 font-mono truncate">{item.url}</p>
                {item.description && (
                  <p className="mt-2 text-xs text-surface-500 line-clamp-2">{item.description}</p>
                )}
              </div>

              <div className="mt-5 pt-3.5 border-t border-surface-100">
                <Button
                  onClick={() => window.location.assign(item.url)}
                  variant="secondary"
                  size="sm"
                  className="w-full justify-center"
                  icon={ExternalLink}
                >
                  Open Link
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingLink ? 'Edit Personal Link' : 'Add Personal Link'}
        subtitle="Quickly access tools and web addresses from your portal."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Link Title"
            placeholder="e.g. Daily Reports Dashboard"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            autoFocus
          />

          <Input
            label="Website URL"
            type="url"
            placeholder="https://example.com/reports"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />

          <Input
            label="Category"
            placeholder="e.g. Analytics, HR, Tools"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />

          <div>
            <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
              Description (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full p-3 rounded-xl border border-surface-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
              placeholder="Brief note about this link..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingLink ? 'Save Changes' : 'Create Link'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
