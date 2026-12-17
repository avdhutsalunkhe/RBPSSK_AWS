import React, { useState, useEffect } from 'react';
import { Trash2, ExternalLink, Bookmark, Search } from 'lucide-react';
import { Table } from '../../components/common/Table';
import { Badge } from '../../components/common/Badge';
import { SearchInput } from '../../components/common/SearchInput';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function AdminPersonalLinksPage() {
  const { showToast } = useToast();
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchLinks = async () => {
    setLoading(true);
    try {
      const data = await api.get(`/api/admin/personal-links?page=${page}&q=${searchQuery}`);
      setLinks(data.links || (Array.isArray(data) ? data : []));
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      showToast('Failed to load user personal links', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLinks();
  }, [page]);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this user personal link?')) return;
    try {
      await api.delete(`/api/admin/personal-links/${id}`);
      showToast('Personal link deleted', 'info');
      setLinks((prev) => prev.filter((l) => l.id !== id));
    } catch (err) {
      showToast(err.message || 'Failed to delete link', 'error');
    }
  };

  const columns = [
    {
      key: 'title',
      header: 'Link Title & URL',
      render: (l) => (
        <div>
          <p className="font-bold text-surface-900">{l.title}</p>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-surface-400 hover:text-brand-600 font-mono truncate max-w-xs block"
          >
            {l.url}
          </a>
        </div>
      ),
    },
    {
      key: 'user',
      header: 'Created By User',
      render: (l) => (
        <span className="font-mono text-xs font-semibold text-surface-700">
          {l.username || l.userId || 'User'}
        </span>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (l) => <Badge variant="neutral" size="sm">{l.category || 'General'}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (l) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => handleDelete(l.id)}
            className="p-1.5 text-surface-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
            title="Delete link"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-surface-900">User Personal Links Directory</h3>
          <p className="text-xs text-surface-400">Oversee and moderate personal external URLs saved by employees.</p>
        </div>
        <div className="w-full sm:w-72">
          <SearchInput
            value={searchQuery}
            onChange={(val) => {
              setSearchQuery(val);
              setPage(1);
            }}
            onClear={() => {
              setSearchQuery('');
              setPage(1);
            }}
            placeholder="Search links..."
          />
        </div>
      </div>

      <Table
        columns={columns}
        data={links}
        loading={loading}
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        emptyMessage="No personal links stored by users."
      />
    </div>
  );
}
