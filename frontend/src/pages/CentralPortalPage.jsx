import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Factory,
  Zap,
  FlaskConical,
  Wine,
  Calendar,
  Download,
  UploadCloud,
  History,
  LayoutDashboard,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Plus,
  RefreshCw,
  FileSpreadsheet,
  Info,
  Mail,
  ShieldCheck
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { centralPortalService } from '../services/centralPortalService';
import { crushingService } from '../services/crushingService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';

function formatDisplayDateShort(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(dt);
}

function fmtNum(val, decimals = 2) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('en-IN', {
    minimumFractionDigits: n % 1 === 0 ? 0 : Math.min(decimals, 2),
    maximumFractionDigits: decimals
  });
}

function getISTEffectiveDefault() {
  const todayIST = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
  const [y, m, d] = todayIST.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

function buildSeasonOptions(effectiveDate) {
  const [y, m] = (effectiveDate || getISTEffectiveDefault()).split('-').map(Number);
  const curStart = m >= 10 ? y : y - 1;
  const list = [];
  for (let yr = curStart; yr >= curStart - 2; yr--) {
    list.push(`${yr}-${String((yr + 1) % 100).padStart(2, '0')}`);
  }
  return list;
}

export function CentralPortalPage() {
  const { user, isSuperAdmin } = useAuth();
  const { showToast } = useToast();

  const isUnrestrictedAdmin = isSuperAdmin || user?.username === '2668';
  const isAdmin = isUnrestrictedAdmin || user?.role === 'admin';
  const canUpload = isAdmin || user?.canUploadProduction === true;

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'upload' | 'history'
  const [meta, setMeta] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => getISTEffectiveDefault());
  const [selectedUnit, setSelectedUnit] = useState('ALL');
  const [selectedSeason, setSelectedSeason] = useState('');
  const [summaryData, setSummaryData] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [mailStatus, setMailStatus] = useState(null);

  const ALL_STREAM_KEYS = ['sugar', 'cogeneration', 'distillery_ena', 'distillery_ethanol'];
  const allowedStreams = (meta?.allowedStreams || summaryData?.allowedStreams || ALL_STREAM_KEYS).filter(sk => ALL_STREAM_KEYS.includes(sk));
  const hasStream = (sk) => allowedStreams.includes(sk);
  const isStreamScoped = !isUnrestrictedAdmin && Array.isArray(meta?.assignedStreams) && meta.assignedStreams.length > 0;
  const isUnitScoped = !isUnrestrictedAdmin && Boolean(meta?.assignedUnit);

  const STREAM_LABELS = {
    sugar: 'Sugar Production (Bags - 50 kg)',
    cogeneration: 'Cogeneration Electricity (kWh)',
    distillery_ena: 'Distillery — ENA (BL)',
    distillery_ethanol: 'Distillery — Ethanol (BL)'
  };

  const UNIT_TABLE_COLS = [
    { key: 'sugar', label: 'Sugar (Bags)' },
    { key: 'cogeneration', label: 'Cogen (kWh)' },
    { key: 'distillery_ena', label: 'ENA (BL)' },
    { key: 'distillery_ethanol', label: 'Ethanol (BL)' }
  ].filter(c => hasStream(c.key));

  // Display unit toggles
  const [cogenUnit, setCogenUnit] = useState('kwh'); // 'kwh' | 'mwh'
  const [distilleryUnit, setDistilleryUnit] = useState('bl'); // 'bl' | 'kl'

  // Upload Tab State
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [previewFilterTab, setPreviewFilterTab] = useState('all'); // 'all' | 'warnings' | 'errors'
  const [importValidOnly, setImportValidOnly] = useState(false);
  const [committing, setCommitting] = useState(false);

  // History & Rollback Tab State
  const [batches, setBatches] = useState([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState(null);
  const [rollingBack, setRollingBack] = useState(false);

  // Quick Manual Entry Modal State
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    unit: 'Unit 1',
    streamKey: 'sugar',
    productionDate: getISTEffectiveDefault(),
    quantity: '',
    caneCrushedMT: '',
    recoveryPct: '',
    captiveUsedKwh: '',
    gridExportKwh: '',
    lpl: '',
    dispatchBl: ''
  });
  const [savingManual, setSavingManual] = useState(false);

  const loadMetaAndSummary = async (dateOverride, unitOverride, seasonOverride) => {
    setLoadingSummary(true);
    try {
      const mRes = meta || (await centralPortalService.getMeta());
      if (!meta && mRes) {
        setMeta(mRes);
        const scopedUnit = !isUnrestrictedAdmin ? mRes.assignedUnit : '';
        const scopedStreams = Array.isArray(mRes.allowedStreams) && mRes.allowedStreams.length > 0 ? mRes.allowedStreams : null;
        if (scopedUnit) {
          setSelectedUnit(scopedUnit);
        }
        if (scopedUnit || scopedStreams) {
          setManualForm(prev => ({
            ...prev,
            unit: scopedUnit || prev.unit,
            streamKey: scopedStreams && !scopedStreams.includes(prev.streamKey) ? scopedStreams[0] : prev.streamKey
          }));
        }
      }
      const effDate = mRes?.effectiveDate || getISTEffectiveDefault();
      const targetDate = dateOverride || selectedDate || effDate;
      const targetUnit = unitOverride || (!isUnrestrictedAdmin && mRes?.assignedUnit ? mRes.assignedUnit : selectedUnit);
      const targetSeason = seasonOverride !== undefined ? seasonOverride : selectedSeason;

      if (!selectedSeason && mRes?.currentSeason) {
        setSelectedSeason(mRes.currentSeason);
      }

      const [sumRes, mStatus] = await Promise.all([
        centralPortalService.getSummary({
          date: targetDate,
          unit: targetUnit,
          season: targetSeason || mRes?.currentSeason || ''
        }),
        crushingService.getEmailDataStatus({ date: targetDate }).catch(() => null)
      ]);
      setSummaryData(sumRes);
      setMailStatus(mStatus);
    } catch (err) {
      showToast(err.message || 'Failed to load Central Portal production data', 'error');
    } finally {
      setLoadingSummary(false);
    }
  };

  const loadBatches = async () => {
    setLoadingBatches(true);
    try {
      const res = await centralPortalService.getBatches();
      setBatches(res?.batches || []);
    } catch (err) {
      showToast('Failed to load upload history batches', 'error');
    } finally {
      setLoadingBatches(false);
    }
  };

  useEffect(() => {
    loadMetaAndSummary();
  }, []);

  useEffect(() => {
    if (meta) {
      loadMetaAndSummary(selectedDate, selectedUnit, selectedSeason);
    }
  }, [selectedDate, selectedUnit, selectedSeason]);

  useEffect(() => {
    if (activeTab === 'history') {
      loadBatches();
    }
  }, [activeTab]);

  const effectiveMaxDate = summaryData?.effectiveDate || meta?.effectiveDate || getISTEffectiveDefault();
  const seasonOptions = useMemo(() => buildSeasonOptions(effectiveMaxDate), [effectiveMaxDate]);

  // Handle Date Change with T-1 Guard
  const handleDateChange = (newDate) => {
    if (!newDate) return;
    if (newDate > effectiveMaxDate) {
      showToast(`Today's or future dates cannot be selected under T-1 policy (latest allowed: ${effectiveMaxDate})`, 'warning');
      setSelectedDate(effectiveMaxDate);
      return;
    }
    setSelectedDate(newDate);
  };

  // Handle File Selection & Dry-Run Preview
  const processFilePreview = async (file) => {
    if (!file) return;
    setSelectedFile(file);
    setPreviewing(true);
    setPreviewData(null);
    setImportValidOnly(false);
    try {
      const res = await centralPortalService.previewUpload(file);
      setPreviewData(res);
      if (res.summary?.errorCount > 0) {
        setPreviewFilterTab('errors');
        showToast(`Dry-run found ${res.summary.errorCount} error(s). Review before importing.`, 'warning');
      } else {
        setPreviewFilterTab('all');
        showToast(`Dry-run passed: ${res.summary.validRecordCount} valid record(s) ready to commit.`, 'success');
      }
    } catch (err) {
      showToast(err.message || 'Failed to validate uploaded file', 'error');
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!previewData?.previewToken) return;
    setCommitting(true);
    try {
      const res = await centralPortalService.commitUpload({
        previewToken: previewData.previewToken,
        importValidOnly
      });
      showToast(
        `Imported successfully! ${res.batch?.insertedCount || 0} inserted, ${res.batch?.updatedCount || 0} updated.`,
        'success'
      );
      setPreviewData(null);
      setSelectedFile(null);
      await loadMetaAndSummary(selectedDate, selectedUnit, selectedSeason);
      await loadBatches();
      setActiveTab('overview');
    } catch (err) {
      showToast(err.message || 'Commit failed', 'error');
    } finally {
      setCommitting(false);
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackTarget) return;
    setRollingBack(true);
    try {
      const res = await centralPortalService.rollbackBatch(rollbackTarget.id);
      showToast(`Batch rolled back cleanly (${res.revertedCount} records reverted).`, 'success');
      setRollbackTarget(null);
      await loadBatches();
      await loadMetaAndSummary(selectedDate, selectedUnit, selectedSeason);
    } catch (err) {
      showToast(err.message || 'Rollback failed', 'error');
    } finally {
      setRollingBack(false);
    }
  };

  const handleSaveManualEntry = async (e) => {
    e.preventDefault();
    if (manualForm.productionDate > effectiveMaxDate) {
      showToast(`Date cannot exceed T-1 (${effectiveMaxDate})`, 'error');
      return;
    }
    setSavingManual(true);
    try {
      const metrics = {};
      if (manualForm.streamKey === 'sugar') {
        if (manualForm.caneCrushedMT) metrics.caneCrushedMT = Number(manualForm.caneCrushedMT);
        if (manualForm.recoveryPct) metrics.recoveryPct = Number(manualForm.recoveryPct);
      } else if (manualForm.streamKey === 'cogeneration') {
        if (manualForm.captiveUsedKwh) metrics.captiveUsedKwh = Number(manualForm.captiveUsedKwh);
        if (manualForm.gridExportKwh) metrics.gridExportKwh = Number(manualForm.gridExportKwh);
      } else if (manualForm.streamKey === 'distillery_ena') {
        if (manualForm.lpl) metrics.lpl = Number(manualForm.lpl);
      } else if (manualForm.streamKey === 'distillery_ethanol') {
        if (manualForm.dispatchBl) metrics.dispatchBl = Number(manualForm.dispatchBl);
      }

      await centralPortalService.saveManualRecord({
        unit: manualForm.unit,
        streamKey: manualForm.streamKey,
        productionDate: manualForm.productionDate,
        quantity: Number(manualForm.quantity),
        metrics
      });
      showToast('Production record saved successfully!', 'success');
      setManualModalOpen(false);
      await loadMetaAndSummary(selectedDate, selectedUnit, selectedSeason);
    } catch (err) {
      showToast(err.message || 'Failed to save manual entry', 'error');
    } finally {
      setSavingManual(false);
    }
  };

  const streams = summaryData?.streams || {};
  const lockedUnits = summaryData?.lockedUnits || meta?.lockedUnits || ['Unit 1', 'Unit 2', 'Unit 3', 'Unit 4'];

  const renderDivisionCard = ({
    streamKey,
    title,
    icon: Icon,
    accentClasses,
    primaryUnitLabel,
    displayQtyFn,
    equivOnDate,
    equivToDate,
    extraFooter
  }) => {
    const s = streams[streamKey];
    const onQty = s?.onDate?.quantity ?? 0;
    const toQty = s?.toDate?.quantity ?? 0;
    const hasOnDate = Boolean(s?.hasOnDateData);

    return (
      <div className={`bg-white rounded-3xl p-5 sm:p-6 border border-surface-200/80 shadow-card border-t-4 ${accentClasses.border} flex flex-col justify-between gap-4`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${accentClasses.iconBg}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-surface-900 leading-tight">{title}</h3>
              <p className="text-[11px] text-surface-400 font-medium">Unit: {primaryUnitLabel}</p>
            </div>
          </div>

          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
            hasOnDate
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-surface-100 text-surface-500 border-surface-200'
          }`}>
            {hasOnDate ? `As of ${formatDisplayDateShort(summaryData?.selectedDate || selectedDate)} (T−1)` : 'No T−1 Entry'}
          </span>
        </div>

        {/* On-Date & To-Date Side-by-Side */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="p-3.5 rounded-2xl bg-surface-50/80 border border-surface-200/70">
            <p className="text-[10px] font-bold text-surface-500 uppercase tracking-wider">
              On-Date ({formatDisplayDateShort(summaryData?.selectedDate || selectedDate)})
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-extrabold text-surface-900 tracking-tight">
              {displayQtyFn ? displayQtyFn(onQty) : fmtNum(onQty)}
            </p>
            <p className="text-[11px] font-semibold text-surface-500 mt-0.5 truncate">
              {equivOnDate ? equivOnDate(s?.onDate) : primaryUnitLabel}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-brand-50/40 border border-brand-200/60">
            <p className="text-[10px] font-bold text-brand-700 uppercase tracking-wider">
              To-Date (Season {summaryData?.season || selectedSeason})
            </p>
            <p className="mt-1 text-xl sm:text-2xl font-extrabold text-brand-900 tracking-tight">
              {displayQtyFn ? displayQtyFn(toQty) : fmtNum(toQty)}
            </p>
            <p className="text-[11px] font-semibold text-brand-700/80 mt-0.5 truncate">
              {equivToDate ? equivToDate(s?.toDate) : primaryUnitLabel}
            </p>
          </div>
        </div>

        {extraFooter && (
          <div className="pt-2 border-t border-surface-100 text-[11px] text-surface-500 flex flex-wrap items-center justify-between gap-2">
            {extraFooter(s)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Hero Header Banner & Navigation Tabs */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-card space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Factory className="w-3 h-3" />
                Multi-Division Production Command
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold flex items-center gap-1">
                <Info className="w-3 h-3" />
                T−1 Reporting Mode (Excludes Today IST)
              </span>
              {isUnitScoped && (
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Unit Scope: {meta.assignedUnit}
                </span>
              )}
              {isStreamScoped && (
                <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Stream Scope: {allowedStreams.map(sk => STREAM_LABELS[sk]?.split(' (')[0] || sk).join(', ')}
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold text-surface-900 tracking-tight">
              RBPSSK Central Portal — Multi-Division Production
            </h1>
            <p className="text-xs sm:text-sm text-surface-500 max-w-2xl">
              Unified analytics &amp; bulk ingestion across Sugar, Molasses, Cogeneration, Distillery (ENA &amp; Ethanol), and Country/Foreign Liquor.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canUpload && (
              <Button
                variant="outline"
                size="sm"
                icon={Plus}
                onClick={() => {
                  setManualForm(prev => ({
                    ...prev,
                    productionDate: selectedDate <= effectiveMaxDate ? selectedDate : effectiveMaxDate,
                    unit: isUnitScoped ? meta.assignedUnit : prev.unit,
                    streamKey: hasStream(prev.streamKey) ? prev.streamKey : (allowedStreams[0] || 'sugar')
                  }));
                  setManualModalOpen(true);
                }}
              >
                Quick Entry
              </Button>
            )}
            <a
              href={centralPortalService.getTemplateUrl()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-surface-100 hover:bg-surface-200 text-surface-800 border border-surface-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download Excel Template
            </a>
            {isSuperAdmin && (
              <Link
                to="/admin/notifications"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  mailStatus?.canSendMail
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                }`}
                title={mailStatus?.canSendMail ? 'Production data filled — Email ready' : (mailStatus?.noDataReason || 'No data filled yet')}
              >
                <Mail className="w-3.5 h-3.5" />
                {mailStatus?.canSendMail ? 'Mail Ready ✓' : 'Mail Guard: No Data'}
              </Link>
            )}
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="pt-4 border-t border-surface-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              activeTab === 'overview'
                ? 'bg-brand-600 text-white shadow-soft'
                : 'bg-surface-50 text-surface-600 hover:bg-surface-100 border border-surface-200/80'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            Dashboard Overview
          </button>

          {canUpload && (
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                activeTab === 'upload'
                  ? 'bg-brand-600 text-white shadow-soft'
                  : 'bg-surface-50 text-surface-600 hover:bg-surface-100 border border-surface-200/80'
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5" />
              Bulk Upload (Excel / CSV)
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              activeTab === 'history'
                ? 'bg-brand-600 text-white shadow-soft'
                : 'bg-surface-50 text-surface-600 hover:bg-surface-100 border border-surface-200/80'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Upload History &amp; Rollback
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: DASHBOARD OVERVIEW                                             */}
      {/* ===================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Top Filter Bar */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-surface-200/80 shadow-card flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {/* Season Selector */}
              <div className="flex items-center gap-2 bg-surface-50 px-3 py-1.5 rounded-xl border border-surface-200">
                <span className="text-[11px] font-bold text-surface-500 uppercase">Season:</span>
                <select
                  value={selectedSeason}
                  onChange={(e) => setSelectedSeason(e.target.value)}
                  className="bg-transparent text-xs font-bold text-surface-900 focus:outline-none cursor-pointer"
                >
                  {seasonOptions.map((s) => (
                    <option key={s} value={s}>Season {s}</option>
                  ))}
                </select>
              </div>

              {/* Unit Filter */}
              <div className="flex items-center gap-2 bg-surface-50 px-3 py-1.5 rounded-xl border border-surface-200">
                <span className="text-[11px] font-bold text-surface-500 uppercase">Unit:</span>
                <select
                  value={isUnitScoped ? meta.assignedUnit : selectedUnit}
                  disabled={isUnitScoped}
                  onChange={(e) => setSelectedUnit(e.target.value)}
                  className="bg-transparent text-xs font-bold text-surface-900 focus:outline-none cursor-pointer disabled:opacity-75"
                >
                  {!isUnitScoped && <option value="ALL">All Units (Unit 1–4)</option>}
                  {(isUnitScoped ? [meta.assignedUnit] : lockedUnits).map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>

              {/* Report Date Picker (Strictly Locked to max = T-1) */}
              <div className="flex items-center gap-2 bg-surface-50 px-3 py-1.5 rounded-xl border border-surface-200">
                <Calendar className="w-3.5 h-3.5 text-brand-600" />
                <span className="text-[11px] font-bold text-surface-500 uppercase">Report Date:</span>
                <input
                  type="date"
                  value={selectedDate}
                  max={effectiveMaxDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="bg-transparent text-xs font-bold text-surface-900 focus:outline-none cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-surface-500">
              <span className="px-2.5 py-1 rounded-lg bg-surface-100 font-mono text-[11px] font-semibold text-surface-700">
                Season Window: {summaryData?.seasonStartDate || '...'} → {summaryData?.selectedDate || selectedDate}
              </span>
              <button
                type="button"
                onClick={() => loadMetaAndSummary(selectedDate, selectedUnit, selectedSeason)}
                className="p-2 rounded-xl border border-surface-200 hover:bg-surface-100 text-surface-600"
                title="Refresh metrics"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {loadingSummary ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-52 bg-white rounded-3xl border border-surface-200 animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {/* DIVISION 1: SUGAR */}
              {hasStream('sugar') && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-surface-900 uppercase tracking-wider flex items-center gap-2">
                      <Factory className="w-4 h-4 text-emerald-600" />
                      Sugar Division
                    </h2>
                    <span className="text-[11px] text-surface-400 font-medium">Locked Storage: Sugar in Bags (50 kg)</span>
                  </div>
                  <div className="grid grid-cols-1 gap-5">
                    {renderDivisionCard({
                      streamKey: 'sugar',
                      title: 'Sugar Production',
                      icon: Factory,
                      accentClasses: { border: 'border-t-emerald-600', iconBg: 'bg-emerald-50 text-emerald-700' },
                      primaryUnitLabel: 'Bags (50 kg/bag)',
                      displayQtyFn: (q) => `${fmtNum(q, 0)} Bags`,
                      equivOnDate: (d) => `${fmtNum(d?.equivalents?.quintals || 0)} Qtl • ${fmtNum(d?.equivalents?.mt || 0)} MT`,
                      equivToDate: (d) => `${fmtNum(d?.equivalents?.quintals || 0)} Qtl • ${fmtNum(d?.equivalents?.mt || 0)} MT`,
                      extraFooter: (s) => (
                        <>
                          <span>On-Date Cane: <strong>{fmtNum(s?.onDate?.metrics?.caneCrushedMT || 0)} MT</strong></span>
                          <span>Season Cane: <strong>{fmtNum(s?.toDate?.metrics?.caneCrushedMT || 0)} MT</strong></span>
                          <span>Avg Recovery: <strong>{s?.toDate?.metrics?.avgRecoveryPct ? `${s.toDate.metrics.avgRecoveryPct}%` : '—'}</strong></span>
                        </>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* DIVISION 2: COGENERATION */}
              {hasStream('cogeneration') && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-surface-900 uppercase tracking-wider flex items-center gap-2">
                      <Zap className="w-4 h-4 text-sky-600" />
                      Cogeneration Division
                    </h2>
                    <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-surface-200 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setCogenUnit('kwh')}
                        className={`px-2.5 py-0.5 rounded-lg transition-colors ${cogenUnit === 'kwh' ? 'bg-sky-600 text-white' : 'text-surface-600'}`}
                      >
                        kWh
                      </button>
                      <button
                        type="button"
                        onClick={() => setCogenUnit('mwh')}
                        className={`px-2.5 py-0.5 rounded-lg transition-colors ${cogenUnit === 'mwh' ? 'bg-sky-600 text-white' : 'text-surface-600'}`}
                      >
                        MWh
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-5">
                    {renderDivisionCard({
                      streamKey: 'cogeneration',
                      title: 'Electricity Production (Total Generated)',
                      icon: Zap,
                      accentClasses: { border: 'border-t-sky-600', iconBg: 'bg-sky-50 text-sky-700' },
                      primaryUnitLabel: cogenUnit === 'mwh' ? 'MWh (1 MWh = 1,000 kWh)' : 'kWh (Units)',
                      displayQtyFn: (q) => cogenUnit === 'mwh' ? `${fmtNum(q / 1000)} MWh` : `${fmtNum(q, 0)} kWh`,
                      equivOnDate: (d) => cogenUnit === 'mwh' ? `${fmtNum(d?.quantity || 0, 0)} kWh` : `${fmtNum(d?.equivalents?.mwh || 0)} MWh`,
                      equivToDate: (d) => cogenUnit === 'mwh' ? `${fmtNum(d?.quantity || 0, 0)} kWh` : `${fmtNum(d?.equivalents?.mwh || 0)} MWh`,
                      extraFooter: (s) => (
                        <>
                          <span>On-Date Captive: <strong>{fmtNum(s?.onDate?.metrics?.captiveUsedKwh || 0, 0)} kWh</strong></span>
                          <span>On-Date Grid Export: <strong>{fmtNum(s?.onDate?.metrics?.gridExportKwh || 0, 0)} kWh</strong></span>
                          <span>Season Grid Export: <strong>{fmtNum((s?.toDate?.metrics?.gridExportKwh || 0) / 1000)} MWh</strong></span>
                        </>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* DIVISION 3: DISTILLERY (ENA & ETHANOL) */}
              {(hasStream('distillery_ena') || hasStream('distillery_ethanol')) && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-surface-900 uppercase tracking-wider flex items-center gap-2">
                      <FlaskConical className="w-4 h-4 text-indigo-600" />
                      Distillery Division (ENA &amp; Ethanol)
                    </h2>
                    <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-surface-200 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setDistilleryUnit('bl')}
                        className={`px-2.5 py-0.5 rounded-lg transition-colors ${distilleryUnit === 'bl' ? 'bg-indigo-600 text-white' : 'text-surface-600'}`}
                      >
                        BL (Bulk Liters)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDistilleryUnit('kl')}
                        className={`px-2.5 py-0.5 rounded-lg transition-colors ${distilleryUnit === 'kl' ? 'bg-indigo-600 text-white' : 'text-surface-600'}`}
                      >
                        KL (Kiloliters)
                      </button>
                    </div>
                  </div>
                  <div className={`grid grid-cols-1 ${hasStream('distillery_ena') && hasStream('distillery_ethanol') ? 'lg:grid-cols-2' : ''} gap-5`}>
                    {hasStream('distillery_ena') && renderDivisionCard({
                      streamKey: 'distillery_ena',
                      title: 'ENA (Extra Neutral Alcohol)',
                      icon: FlaskConical,
                      accentClasses: { border: 'border-t-indigo-600', iconBg: 'bg-indigo-50 text-indigo-700' },
                      primaryUnitLabel: distilleryUnit === 'kl' ? 'KL (1 KL = 1,000 BL)' : 'BL (Bulk Liters)',
                      displayQtyFn: (q) => distilleryUnit === 'kl' ? `${fmtNum(q / 1000)} KL` : `${fmtNum(q, 0)} BL`,
                      equivOnDate: (d) => distilleryUnit === 'kl' ? `${fmtNum(d?.quantity || 0, 0)} BL` : `${fmtNum(d?.equivalents?.kl || 0)} KL`,
                      equivToDate: (d) => distilleryUnit === 'kl' ? `${fmtNum(d?.quantity || 0, 0)} BL` : `${fmtNum(d?.equivalents?.kl || 0)} KL`
                    })}

                    {hasStream('distillery_ethanol') && renderDivisionCard({
                      streamKey: 'distillery_ethanol',
                      title: 'Ethanol Production',
                      icon: FlaskConical,
                      accentClasses: { border: 'border-t-purple-600', iconBg: 'bg-purple-50 text-purple-700' },
                      primaryUnitLabel: distilleryUnit === 'kl' ? 'KL (1 KL = 1,000 BL)' : 'BL (Bulk Liters)',
                      displayQtyFn: (q) => distilleryUnit === 'kl' ? `${fmtNum(q / 1000)} KL` : `${fmtNum(q, 0)} BL`,
                      equivOnDate: (d) => distilleryUnit === 'kl' ? `${fmtNum(d?.quantity || 0, 0)} BL` : `${fmtNum(d?.equivalents?.kl || 0)} KL`,
                      equivToDate: (d) => distilleryUnit === 'kl' ? `${fmtNum(d?.quantity || 0, 0)} BL` : `${fmtNum(d?.equivalents?.kl || 0)} KL`,
                      extraFooter: (s) => (
                        <>
                          <span>On-Date Dispatch: <strong>{fmtNum(s?.onDate?.metrics?.dispatchBl || 0, 0)} BL</strong></span>
                          <span>Season Dispatch: <strong>{fmtNum(s?.toDate?.metrics?.dispatchBl || 0, 0)} BL</strong></span>
                        </>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* UNIT COMPARISON TABLE */}
              <div className="bg-white rounded-3xl p-6 border border-surface-200/80 shadow-card space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-surface-900">
                      Unit-Wise Production Comparison ({formatDisplayDateShort(summaryData?.selectedDate || selectedDate)})
                    </h3>
                    <p className="text-xs text-surface-500">
                      Side-by-side comparison of On-Date (T−1) and To-Date (Season Cumulative) across all factory units.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-surface-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-50 border-b border-surface-200 text-surface-600 uppercase font-bold text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Unit</th>
                        {UNIT_TABLE_COLS.map((c) => (
                          <th key={c.key} className="py-3 px-3 text-right">{c.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-100">
                      {lockedUnits
                        .filter(u => (isUnitScoped ? u === meta.assignedUnit : (selectedUnit === 'ALL' || u === selectedUnit)))
                        .map((uName) => {
                          const uData = summaryData?.unitBreakdown?.[uName] || {};
                          return (
                            <tr key={uName} className="hover:bg-surface-50/70 transition-colors">
                              <td className="py-3.5 px-4 font-extrabold text-surface-900 whitespace-nowrap">{uName}</td>
                              {UNIT_TABLE_COLS.map((c) => {
                                const cell = uData[c.key] || { onDate: 0, hasOnDate: false, toDate: 0 };
                                return (
                                  <td key={c.key} className="py-3.5 px-3 text-right whitespace-nowrap">
                                    <div className={`font-bold ${cell.hasOnDate ? 'text-surface-900' : 'text-surface-400'}`}>
                                      {cell.hasOnDate ? fmtNum(cell.onDate) : '—'}
                                    </div>
                                    <div className="text-[10px] font-semibold text-brand-700">
                                      Cum: {fmtNum(cell.toDate)}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: BULK UPLOAD (EXCEL / CSV)                                      */}
      {/* ===================================================================== */}
      {activeTab === 'upload' && canUpload && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-card space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-surface-900">
                  Step 1: Upload Multi-Sheet Excel or CSV Workbook
                </h2>
                <p className="text-xs text-surface-500 mt-0.5">
                  Supported tabs: <strong>Sugar_Molasses</strong>, <strong>Cogeneration</strong>, <strong>Distillery</strong>, <strong>Liquor</strong>. Latest allowed date: <strong className="text-brand-700">{effectiveMaxDate} (T−1)</strong>. Devanagari digits (०-९) are supported.
                </p>
              </div>
              <a
                href={centralPortalService.getTemplateUrl()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Download Official Template (.xlsx)
              </a>
            </div>

            {/* Drag and Drop Upload Zone */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer?.files?.[0];
                if (f) processFilePreview(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-3xl p-8 sm:p-10 text-center cursor-pointer transition-all ${
                isDragging
                  ? 'border-brand-500 bg-brand-50/70'
                  : 'border-surface-300 hover:border-brand-400 hover:bg-surface-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) processFilePreview(f);
                  e.target.value = '';
                }}
              />
              {previewing ? (
                <div className="space-y-2">
                  <RefreshCw className="w-10 h-10 text-brand-600 animate-spin mx-auto" />
                  <p className="text-sm font-bold text-surface-800">Running Dry-Run Validation...</p>
                  <p className="text-xs text-surface-400">Checking T−1 date limits, unit permissions, energy balances &amp; Devanagari normalization</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <UploadCloud className="w-10 h-10 text-brand-600 mx-auto" />
                  <p className="text-sm font-bold text-surface-900">
                    {selectedFile ? `Selected: ${selectedFile.name}` : 'Drag & drop your Excel / CSV file here, or click to browse'}
                  </p>
                  <p className="text-xs text-surface-400">
                    No records are saved to the database until you review the Dry-Run Preview and click Confirm &amp; Import.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Dry-Run Preview */}
          {previewData && (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-card space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-surface-100 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-surface-900">
                    Step 2: Dry-Run Validation Preview
                  </h2>
                  <p className="text-xs text-surface-500">
                    File: <strong>{previewData.fileName}</strong> • Sheets: {previewData.recognizedSheets.join(', ')}
                  </p>
                </div>

                {/* Summary Badges */}
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success">{previewData.summary.insertCount} New (INSERT)</Badge>
                  <Badge variant="info">{previewData.summary.updateCount} Overwrite (UPDATE)</Badge>
                  <Badge variant="warning">{previewData.summary.warningCount} Warnings</Badge>
                  <Badge variant="danger">{previewData.summary.errorCount} Errors</Badge>
                </div>
              </div>

              {/* Preview Filter Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewFilterTab('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      previewFilterTab === 'all' ? 'bg-brand-600 text-white' : 'bg-surface-100 text-surface-700'
                    }`}
                  >
                    Valid Rows ({previewData.validRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewFilterTab('warnings')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      previewFilterTab === 'warnings' ? 'bg-amber-600 text-white' : 'bg-surface-100 text-surface-700'
                    }`}
                  >
                    Warnings ({previewData.warnings.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewFilterTab('errors')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      previewFilterTab === 'errors' ? 'bg-rose-600 text-white' : 'bg-surface-100 text-surface-700'
                    }`}
                  >
                    Blocking Errors ({previewData.errors.length})
                  </button>
                </div>

                {/* Confirm & Import Actions */}
                <div className="flex flex-wrap items-center gap-3">
                  {previewData.errors.length > 0 && previewData.validRows.length > 0 && (
                    <label className="flex items-center gap-2 text-xs font-semibold text-surface-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={importValidOnly}
                        onChange={(e) => setImportValidOnly(e.target.checked)}
                        className="rounded border-surface-300 text-brand-600"
                      />
                      <span>Import valid rows only (skip {previewData.errors.length} error row{previewData.errors.length > 1 ? 's' : ''})</span>
                    </label>
                  )}

                  <Button
                    variant="primary"
                    loading={committing}
                    disabled={
                      committing ||
                      previewData.validRows.length === 0 ||
                      (previewData.errors.length > 0 && !importValidOnly)
                    }
                    onClick={handleConfirmImport}
                    icon={CheckCircle2}
                  >
                    Confirm &amp; Import ({previewData.validRows.length} Records)
                  </Button>
                </div>
              </div>

              {/* Preview Tables */}
              {previewFilterTab === 'errors' ? (
                <div className="overflow-x-auto rounded-2xl border border-rose-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-rose-50 border-b border-rose-200 text-rose-900 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Sheet / Row</th>
                        <th className="py-2.5 px-4">Unit</th>
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4">Blocking Error Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rose-100">
                      {previewData.errors.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="py-8 text-center text-surface-400">No blocking errors found.</td>
                        </tr>
                      ) : (
                        previewData.errors.map((err, i) => (
                          <tr key={i} className="bg-rose-50/30">
                            <td className="py-2.5 px-4 font-mono">{err.sheet} (Row {err.rowNumber})</td>
                            <td className="py-2.5 px-4 font-bold">{err.unit || '—'}</td>
                            <td className="py-2.5 px-4 font-mono">{err.productionDate || '—'}</td>
                            <td className="py-2.5 px-4"><Badge variant="danger" size="sm">Error</Badge></td>
                            <td className="py-2.5 px-4 text-rose-800 font-semibold">{err.messages.join(' | ')}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ) : previewFilterTab === 'warnings' ? (
                <div className="overflow-x-auto rounded-2xl border border-amber-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-amber-50 border-b border-amber-200 text-amber-900 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Sheet / Row</th>
                        <th className="py-2.5 px-4">Unit</th>
                        <th className="py-2.5 px-4">Stream</th>
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4">Warning Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100">
                      {previewData.warnings.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="py-8 text-center text-surface-400">No warnings detected.</td>
                        </tr>
                      ) : (
                        previewData.warnings.map((w, i) => (
                          <tr key={i} className="bg-amber-50/30">
                            <td className="py-2.5 px-4 font-mono">{w.sheet} (Row {w.rowNumber})</td>
                            <td className="py-2.5 px-4 font-bold">{w.unit}</td>
                            <td className="py-2.5 px-4">{w.streamName}</td>
                            <td className="py-2.5 px-4 font-mono">{w.productionDate}</td>
                            <td className="py-2.5 px-4"><Badge variant="warning" size="sm">Warning</Badge></td>
                            <td className="py-2.5 px-4 text-amber-900 font-medium">{w.messages.join(' | ')}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-surface-200 max-h-[420px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-50 border-b border-surface-200 text-surface-600 font-bold uppercase text-[10px] sticky top-0">
                      <tr>
                        <th className="py-2.5 px-4">Sheet / Row</th>
                        <th className="py-2.5 px-4">Action</th>
                        <th className="py-2.5 px-4">Unit</th>
                        <th className="py-2.5 px-4">Stream</th>
                        <th className="py-2.5 px-4">Date (T−1)</th>
                        <th className="py-2.5 px-4 text-right">Quantity</th>
                        <th className="py-2.5 px-4">Flags</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-100">
                      {previewData.validRows.map((r, i) => (
                        <tr key={i} className="hover:bg-surface-50">
                          <td className="py-2.5 px-4 font-mono text-surface-500">{r.sheet} #{r.rowNumber}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={r.action === 'INSERT' ? 'success' : 'info'} size="sm">
                              {r.action === 'INSERT' ? 'New' : 'Update'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4 font-bold text-surface-900">{r.unit}</td>
                          <td className="py-2.5 px-4 font-semibold">{r.streamName}</td>
                          <td className="py-2.5 px-4 font-mono">{r.productionDate}</td>
                          <td className="py-2.5 px-4 text-right font-extrabold text-surface-900">
                            {fmtNum(r.quantity)} {r.unitOfMeasure}
                          </td>
                          <td className="py-2.5 px-4">
                            {r.warnings?.length > 0 ? (
                              <Badge variant="warning" size="sm" className="max-w-xs truncate" title={r.warnings.join('; ')}>
                                Warning
                              </Badge>
                            ) : (
                              <span className="text-[11px] font-semibold text-emerald-700">OK</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: UPLOAD HISTORY & ROLLBACK                                      */}
      {/* ===================================================================== */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-surface-200/80 shadow-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-surface-900">Upload Batch History &amp; Rollback</h2>
              <p className="text-xs text-surface-500">
                Audited log of all Excel/CSV imports. Administrators can roll back any committed batch cleanly.
              </p>
            </div>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadBatches}>
              Refresh
            </Button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-surface-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-50 border-b border-surface-200 text-surface-600 font-bold uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">File Name</th>
                  <th className="py-3 px-4">Uploaded By</th>
                  <th className="py-3 px-4">Date Range</th>
                  <th className="py-3 px-4 text-center">Inserted / Updated</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4">Uploaded At</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {loadingBatches ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="py-10 text-center text-surface-400">
                      Loading upload batches...
                    </td>
                  </tr>
                ) : batches.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="py-10 text-center text-surface-400">
                      No upload batches recorded yet.
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => (
                    <tr key={b.id} className="hover:bg-surface-50">
                      <td className="py-3 px-4 font-bold text-surface-900">{b.fileName}</td>
                      <td className="py-3 px-4 text-surface-700">{b.uploadedByName || b.uploadedBy}</td>
                      <td className="py-3 px-4 font-mono text-surface-600">
                        {b.dateRange?.minDate || '—'} → {b.dateRange?.maxDate || '—'}
                      </td>
                      <td className="py-3 px-4 text-center font-semibold">
                        <span className="text-emerald-700">+{b.insertedCount || 0}</span> /{' '}
                        <span className="text-sky-700">~{b.updatedCount || 0}</span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant={b.status === 'committed' ? 'success' : 'neutral'} size="sm">
                          {b.status === 'committed' ? 'Committed' : 'Rolled Back'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-surface-500 whitespace-nowrap">
                        {new Date(b.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right">
                          {b.status === 'committed' ? (
                            <Button
                              variant="danger"
                              size="sm"
                              icon={RotateCcw}
                              onClick={() => setRollbackTarget(b)}
                            >
                              Rollback
                            </Button>
                          ) : (
                            <span className="text-[11px] text-surface-400 italic">
                              Reverted by {b.rolledBackBy || 'Admin'}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Rollback Confirmation Modal */}
      <Modal
        isOpen={Boolean(rollbackTarget)}
        onClose={() => setRollbackTarget(null)}
        title="Confirm Batch Rollback"
        subtitle="This will revert all inserted and overwritten records from this import batch."
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <p className="font-bold">Batch: {rollbackTarget?.fileName}</p>
              <p className="mt-1">
                Newly inserted records (+{rollbackTarget?.insertedCount || 0}) will be deleted and overwritten records (~{rollbackTarget?.updatedCount || 0}) will be restored to their previous state.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setRollbackTarget(null)}>Cancel</Button>
            <Button variant="danger" loading={rollingBack} onClick={handleConfirmRollback} icon={RotateCcw}>
              Confirm Rollback
            </Button>
          </div>
        </div>
      </Modal>

      {/* Quick Manual Entry Modal */}
      <Modal
        isOpen={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Quick Production Entry (T−1 Policy)"
        subtitle={`Enter verified production data (Max allowed date: ${effectiveMaxDate})`}
      >
        <form onSubmit={handleSaveManualEntry} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Factory Unit</label>
              <select
                value={manualForm.unit}
                disabled={isUnitScoped}
                onChange={(e) => setManualForm(prev => ({ ...prev, unit: e.target.value }))}
                className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-semibold bg-white"
              >
                {lockedUnits.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Production Date (Max T−1)</label>
              <input
                type="date"
                value={manualForm.productionDate}
                max={effectiveMaxDate}
                onChange={(e) => setManualForm(prev => ({ ...prev, productionDate: e.target.value }))}
                required
                className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-semibold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-surface-700 mb-1">Production Stream</label>
            <select
              value={manualForm.streamKey}
              onChange={(e) => setManualForm(prev => ({ ...prev, streamKey: e.target.value }))}
              className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-semibold bg-white"
            >
              {allowedStreams.map((sk) => (
                <option key={sk} value={sk}>{STREAM_LABELS[sk] || sk}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-surface-700 mb-1">Primary Quantity *</label>
            <input
              type="number"
              step="any"
              min="0"
              required
              placeholder="Enter quantity..."
              value={manualForm.quantity}
              onChange={(e) => setManualForm(prev => ({ ...prev, quantity: e.target.value }))}
              className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs font-semibold"
            />
          </div>

          {manualForm.streamKey === 'sugar' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-surface-700 mb-1">Cane Crushed (MT)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={manualForm.caneCrushedMT}
                  onChange={(e) => setManualForm(prev => ({ ...prev, caneCrushedMT: e.target.value }))}
                  className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-surface-700 mb-1">Recovery (%)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={manualForm.recoveryPct}
                  onChange={(e) => setManualForm(prev => ({ ...prev, recoveryPct: e.target.value }))}
                  className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs"
                />
              </div>
            </div>
          )}

          {manualForm.streamKey === 'cogeneration' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-surface-700 mb-1">Captive Used (kWh)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={manualForm.captiveUsedKwh}
                  onChange={(e) => setManualForm(prev => ({ ...prev, captiveUsedKwh: e.target.value }))}
                  className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-surface-700 mb-1">Grid Export (kWh)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={manualForm.gridExportKwh}
                  onChange={(e) => setManualForm(prev => ({ ...prev, gridExportKwh: e.target.value }))}
                  className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs"
                />
              </div>
            </div>
          )}

          {manualForm.streamKey === 'distillery_ethanol' && (
            <div>
              <label className="block text-xs font-bold text-surface-700 mb-1">Dispatch (BL)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={manualForm.dispatchBl}
                onChange={(e) => setManualForm(prev => ({ ...prev, dispatchBl: e.target.value }))}
                className="w-full px-3 py-2 border border-surface-200 rounded-xl text-xs"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-surface-100">
            <Button variant="secondary" onClick={() => setManualModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingManual}>Save Record</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
