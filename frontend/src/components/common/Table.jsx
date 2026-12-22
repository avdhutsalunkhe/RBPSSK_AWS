import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Table({
  columns = [],
  data = [],
  loading = false,
  emptyMessage = "No records found.",
  page = 1,
  totalPages = 1,
  onPageChange,
  className = "",
}) {
  return (
    <div className={`w-full max-w-full overflow-hidden rounded-2xl border border-surface-200/80 bg-white shadow-card ${className}`}>
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left text-sm text-surface-700">
          <thead className="bg-surface-50/75 text-xs font-semibold uppercase tracking-wider text-surface-500 border-b border-surface-200">
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={col.key || idx}
                  className={`px-4 py-3.5 ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'} ${col.className || ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-100">
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center text-surface-400">
                  <div className="inline-block w-6 h-6 border-2 border-brand-200 border-t-brand-600 rounded-full animate-spin mb-2"></div>
                  <p className="text-xs font-medium">Loading data...</p>
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center text-surface-400">
                  <p className="text-sm font-medium">{emptyMessage}</p>
                </td>
              </tr>
            ) : (
              data.map((row, rowIdx) => (
                <tr
                  key={row.id || row._id || rowIdx}
                  className="hover:bg-surface-50/70 transition-colors"
                >
                  {columns.map((col, colIdx) => (
                    <td
                      key={col.key || colIdx}
                      className={`px-4 py-3.5 text-sm ${
                        col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                      } ${col.cellClassName || ''}`}
                    >
                      {col.render ? col.render(row, rowIdx) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-surface-100 bg-surface-50/50 text-xs text-surface-500">
          <div>
            Page <span className="font-semibold text-surface-800">{page}</span> of{' '}
            <span className="font-semibold text-surface-800">{totalPages}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="p-1.5 rounded-lg border border-surface-200 bg-white text-surface-600 hover:bg-surface-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="p-1.5 rounded-lg border border-surface-200 bg-white text-surface-600 hover:bg-surface-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
