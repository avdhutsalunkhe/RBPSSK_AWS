export const VEHICLE_STATUS_BADGE = {
  PENDING_GMA: 'bg-amber-100 text-amber-800',
  SENT_TO_VI: 'bg-indigo-100 text-indigo-800',
  VI_YES: 'bg-emerald-100 text-emerald-800',
  VI_NO: 'bg-rose-100 text-rose-800',
  APPROVED: 'bg-teal-100 text-teal-800',
  REJECTED: 'bg-rose-100 text-rose-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-slate-200 text-slate-800'
};

export function downloadVehiclePdfReport({ status = 'all', startDate = '', endDate = '' } = {}) {
  const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
  const params = new URLSearchParams({ status, startDate, endDate });
  window.open(`${apiBase}/api/vehicles/reports/pdf?${params.toString()}`, '_blank');
}
