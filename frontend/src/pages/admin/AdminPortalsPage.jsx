import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Edit2, Trash2, Globe, Upload, Mail, Eye } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import { Table } from '../../components/common/Table';
import { Badge } from '../../components/common/Badge';
import { api, isSafeUrl } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function AdminPortalsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [portals, setPortals] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPortal, setEditingPortal] = useState(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [iconFile, setIconFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchPortals = async () => {
    setLoading(true);
    try {
      const data = await api.get('/api/admin/portals');
      const list = Array.isArray(data) ? data : (data?.portals || []);
      setPortals(list);
    } catch (err) {
      showToast('Failed to load portals list', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPortals();
  }, []);

  const handleOpenCreate = () => {
    setEditingPortal(null);
    setName('');
    setUrl('');
    setCategory('General');
    setDescription('');
    setIconFile(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (p) => {
    setEditingPortal(p);
    setName(p.name || '');
    setUrl(p.url || '');
    setCategory(p.category || 'General');
    setDescription(p.description || '');
    setIconFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isSafeUrl(url)) {
      showToast('Please enter a valid HTTP/HTTPS URL', 'error');
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('url', url);
      formData.append('category', category);
      formData.append('description', description);
      if (iconFile) {
        formData.append('icon', iconFile);
      }

      if (editingPortal) {
        await api.upload(`/api/admin/portals/${editingPortal.id}`, formData);
        showToast('Portal updated successfully', 'success');
      } else {
        await api.upload('/api/admin/portals', formData);
        showToast('Portal created successfully', 'success');
      }
      setModalOpen(false);
      fetchPortals();
    } catch (err) {
      showToast(err.message || 'Failed to save portal', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this portal from the organization directory?')) return;
    try {
      await api.delete(`/api/admin/portals/${id}`);
      showToast('Portal deleted', 'info');
      setPortals((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      showToast(err.message || 'Failed to delete portal', 'error');
    }
  };

  const columns = [
    {
      key: 'portal',
      header: 'Portal Name',
      render: (p) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-surface-100 flex items-center justify-center p-1 border border-surface-200">
            {p.icon ? (
              <img src={p.icon} alt="" className="w-full h-full object-contain" />
            ) : (
              <Globe className="w-4 h-4 text-surface-400" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <button
              type="button"
              onClick={() => navigate(`/admin/portals/${p.id}`)}
              className="font-bold text-surface-900 hover:text-brand-600 transition-colors text-left"
              title="Configure portal page and banner"
            >
              {p.name}
            </button>
            <p className="text-[11px] text-surface-400 font-mono truncate max-w-xs">{p.url}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (p) => <Badge variant="neutral" size="sm">{p.category || 'General'}</Badge>,
    },
    {
      key: 'description',
      header: 'Description',
      render: (p) => <span className="text-xs text-surface-500 line-clamp-1">{p.description || '—'}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => navigate(`/portals/${p.id}`)}
            className="p-1.5 text-surface-400 hover:text-brand-600 rounded-lg hover:bg-brand-50 transition-colors"
            title="View User-Facing Portal Page"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate(`/admin/portals/${p.id}`)}
            className="p-1.5 text-surface-400 hover:text-surface-700 rounded-lg hover:bg-surface-100 transition-colors"
            title="Edit & Manage Portal (Full Page)"
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/email-builder')}
            className="p-1.5 text-surface-400 hover:text-emerald-700 rounded-lg hover:bg-emerald-50 transition-colors"
            title="Announce portal to employees via Email"
          >
            <Mail className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDelete(p.id)}
            className="p-1.5 text-surface-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
            title="Delete portal"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-surface-900">Organization Portals ({portals.length})</h3>
        <Button onClick={handleOpenCreate} size="sm" icon={Plus}>
          Add New Portal
        </Button>
      </div>

      <Table
        columns={columns}
        data={portals}
        loading={loading}
        emptyMessage="No enterprise portals registered."
      />

      {/* Add / Edit Portal Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPortal ? 'Edit Enterprise Portal' : 'Add Enterprise Portal'}
        subtitle="Specify destination web address and access details."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Portal Name"
            placeholder="e.g. Attendance Management"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />

          <Input
            label="Destination URL"
            type="url"
            placeholder="http://192.168.1.91:8080/hr"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />

          <Input
            label="Category"
            placeholder="e.g. RBPSSK, IT & Software, Operations"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />

          <div>
            <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
              Portal Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full p-3 rounded-xl border border-surface-200 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
              placeholder="Brief description for portal cards..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
              Portal Icon (.PNG, .JPEG, .WEBP)
            </label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setIconFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-surface-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-surface-100 file:text-surface-700 hover:file:bg-surface-200 cursor-pointer"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingPortal ? 'Update Portal' : 'Create Portal'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
