import React, { useState, useEffect, useMemo } from 'react';
import {
  Wrench,
  Plus,
  ExternalLink,
  Edit2,
  Trash2,
  Copy,
  Check,
  Search,
  Globe,
  ArrowUpRight,
  ShieldCheck,
  Sparkles,
  LayoutGrid
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import { SearchInput } from '../../components/common/SearchInput';
import { api, isSafeUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function ToolsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [tools, setTools] = useState([]);
  const [categories, setCategories] = useState(['ALL']);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTool, setEditingTool] = useState(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Operations');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const fetchTools = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/tools');
      const list = Array.isArray(res.tools) ? res.tools : [];
      setTools(list);
      setCategories(Array.isArray(res.categories) ? res.categories : ['ALL']);
      setCanManage(Boolean(res.canManage));
    } catch (err) {
      showToast(err.message || 'Failed to load enterprise tools', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTools();
  }, []);

  const filteredTools = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return tools.filter((t) => {
      const matchCat = selectedCategory === 'ALL' || t.category === selectedCategory;
      if (!matchCat) return false;
      if (!q) return true;
      return (
        t.title?.toLowerCase().includes(q) ||
        t.url?.toLowerCase().includes(q) ||
        t.category?.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q)
      );
    });
  }, [tools, selectedCategory, searchQuery]);

  const handleOpenCreate = () => {
    setEditingTool(null);
    setTitle('');
    setUrl('http://192.168.1.91:8051/');
    setCategory('Operations');
    setDescription('');
    setModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingTool(item);
    setTitle(item.title);
    setUrl(item.url);
    setCategory(item.category || 'Operations');
    setDescription(item.description || '');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isSafeUrl(url)) {
      showToast('Please enter a valid HTTP or HTTPS tool URL', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingTool) {
        const res = await api.put(`/api/tools/${editingTool.id}`, {
          title,
          url,
          category,
          description,
        });
        showToast('Tool updated successfully', 'success');
        setTools((prev) => prev.map((t) => (t.id === editingTool.id ? res.tool : t)));
      } else {
        const res = await api.post('/api/tools', {
          title,
          url,
          category,
          description,
        });
        showToast('New enterprise tool added successfully', 'success');
        setTools((prev) => [res.tool, ...prev]);
      }
      setModalOpen(false);
      fetchTools();
    } catch (err) {
      showToast(err.message || 'Failed to save tool', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tool) => {
    if (!window.confirm(`Are you sure you want to remove the tool "${tool.title}"?`)) return;
    try {
      await api.delete(`/api/tools/${tool.id}`);
      showToast('Tool removed successfully', 'info');
      setTools((prev) => prev.filter((t) => t.id !== tool.id));
    } catch (err) {
      showToast(err.message || 'Failed to delete tool', 'error');
    }
  };

  const handleCopyUrl = (tool) => {
    navigator.clipboard.writeText(tool.url);
    setCopiedId(tool.id);
    showToast('Tool address copied to clipboard', 'success');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleLaunch = (toolUrl) => {
    window.open(toolUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {/* 1. Top Banner */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Wrench className="w-3 h-3 text-amber-600" />
              Enterprise Utilities & Tools Gateway
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-600" />
              {user?.role === 'superadmin' ? 'SuperAdmin Authorized' : 'Authorized Access'}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-extrabold text-surface-900 tracking-tight">
            Factory Tools & Utilities
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-surface-500 max-w-2xl">
            Centralized quick-launch hub for factory automation consoles, internal telemetry, weighment systems, and operational utilities.
          </p>
        </div>

        {canManage && (
          <Button
            onClick={handleOpenCreate}
            icon={Plus}
            size="md"
            className="bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0"
          >
            Add Tool Link
          </Button>
        )}
      </div>

      {/* 2. Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-200 ${
                selectedCategory === cat
                  ? 'bg-amber-600 text-white shadow-soft'
                  : 'bg-white text-surface-600 hover:bg-surface-100 border border-surface-200/80'
              }`}
            >
              {cat === 'ALL' ? 'All Categories' : cat}
            </button>
          ))}
        </div>

        {/* Search Bar */}
        <div className="w-full sm:w-72">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="Search tools by name, IP, URL..."
          />
        </div>
      </div>

      {/* 3. Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-white rounded-2xl border border-surface-200 p-5 shadow-card animate-pulse" />
          ))}
        </div>
      ) : filteredTools.length === 0 ? (
        <div className="text-center py-16 px-4 bg-white rounded-3xl border border-surface-200/80 shadow-card space-y-3">
          <div className="w-14 h-14 rounded-3xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
            <Wrench className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-surface-900">No Enterprise Tools Found</h3>
          <p className="text-xs text-surface-400 max-w-sm mx-auto">
            {searchQuery
              ? `No tools matched your search query "${searchQuery}".`
              : 'Add your operational utility web addresses to make them readily accessible.'}
          </p>
          {canManage && !searchQuery && (
            <div className="pt-2">
              <Button onClick={handleOpenCreate} icon={Plus} size="sm" className="bg-amber-600 hover:bg-amber-700 text-white font-bold">
                Add Your First Tool Link
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTools.map((tool) => (
            <div
              key={tool.id}
              className="bg-white rounded-2xl border border-surface-200/80 p-5 shadow-card hover:shadow-card-hover transition-all duration-200 flex flex-col justify-between group"
            >
              <div>
                {/* Header: Category Badge + Action Icons */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    {tool.category || 'Operations'}
                  </span>

                  <div className="flex items-center gap-1">
                    {/* Copy URL */}
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(tool)}
                      className="p-1.5 text-surface-400 hover:text-surface-700 rounded-lg hover:bg-surface-100 transition-colors"
                      title="Copy URL"
                    >
                      {copiedId === tool.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {/* Admin Edit & Delete */}
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(tool)}
                          className="p-1.5 text-surface-400 hover:text-surface-700 rounded-lg hover:bg-surface-100 transition-colors"
                          title="Edit Tool"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(tool)}
                          className="p-1.5 text-surface-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                          title="Delete Tool"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Title */}
                <h3 className="text-sm font-bold text-surface-900 group-hover:text-amber-700 transition-colors line-clamp-1">
                  {tool.title}
                </h3>

                {/* URL */}
                <p className="mt-1 text-xs text-surface-400 font-mono truncate" title={tool.url}>
                  {tool.url}
                </p>

                {/* Description */}
                {tool.description && (
                  <p className="mt-2 text-xs text-surface-500 line-clamp-2 leading-relaxed">
                    {tool.description}
                  </p>
                )}
              </div>

              {/* Bottom Action: Launch Button */}
              <div className="mt-5 pt-3.5 border-t border-surface-100 flex items-center justify-between gap-2">
                <Button
                  onClick={() => handleLaunch(tool.url)}
                  variant="primary"
                  size="sm"
                  className="w-full justify-center bg-amber-600 hover:bg-amber-700 text-white font-bold"
                  icon={ArrowUpRight}
                >
                  Launch Tool
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. Add / Edit Tool Modal (Admin) */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTool ? 'Edit Enterprise Tool' : 'Add Enterprise Tool'}
        subtitle="Configure operational tool address and access information for authorized employees."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Tool Name / Title"
            placeholder="e.g. Enterprise Tools Gateway or Cane Weighment Console"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            autoFocus
          />

          <Input
            label="Tool Address / URL"
            type="url"
            placeholder="e.g. http://192.168.1.91:8051/"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />

          <div>
            <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
              Category
            </label>
            <input
              type="text"
              list="tool-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Operations, Automation, Engineering, Weighbridge"
              className="w-full p-3 rounded-xl border border-surface-200 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-100 focus:outline-none"
            />
            <datalist id="tool-categories">
              <option value="Operations" />
              <option value="Automation" />
              <option value="Engineering" />
              <option value="Weighbridge" />
              <option value="Labor & Attendance" />
              <option value="Factory Utilities" />
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
              Description (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full p-3 rounded-xl border border-surface-200 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-100 focus:outline-none"
              placeholder="Brief details about what this tool does and who should use it..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-surface-100">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} className="bg-amber-600 hover:bg-amber-700 text-white font-bold">
              {editingTool ? 'Save Changes' : 'Create Tool Link'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
