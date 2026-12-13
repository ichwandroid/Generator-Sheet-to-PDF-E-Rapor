import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { SheetSourceInfo } from '../types/rapor';
import { fetchPrivateSheetValues } from '../services/googleSheets';
import { getAccessToken } from '../services/googleAuth';
import {
  autoDetectEraporMapping,
  buildEraporSumTsv,
  convertParsedSumToEraporRows,
  downloadEraporSumCsv,
  downloadEraporSumXls,
  downloadSumatifCsv,
  findSumTabTitle,
  generateTpColumnSpecs,
  parseSumatifSheetMatrix,
  SAMPLE_SUM_RAW_MATRIX,
  StudentNisnLookup,
  SumatifEraporMapping,
  TpComparisonMode,
  TpStatusValue,
} from '../utils/sumatifParser';

interface SumatifViewerPanelProps {
  mainSheetSource: SheetSourceInfo | null;
  studentLookupList?: StudentNisnLookup[];
  kkmThreshold: number;
  hasToken: boolean;
  onSignIn: () => void;
  onGoToSheetTab: () => void;
}

type SumViewMode = 'erapor' | 'raw';

interface GroupHeaderSpan {
  label: string;
  colSpan: number;
  isStandalone: boolean;
  startIndex: number;
}

function buildGroupHeaderSpans(
  headers: string[],
  groupHeaders: string[]
): GroupHeaderSpan[] {
  const spans: GroupHeaderSpan[] = [];
  let i = 0;
  while (i < headers.length) {
    const groupLabel = groupHeaders[i] || headers[i];
    const isStandalone = groupLabel === headers[i];
    if (isStandalone) {
      spans.push({
        label: groupLabel,
        colSpan: 1,
        isStandalone: true,
        startIndex: i,
      });
      i += 1;
    } else {
      let span = 1;
      while (
        i + span < headers.length &&
        (groupHeaders[i + span] || headers[i + span]) === groupLabel &&
        groupHeaders[i + span] !== headers[i + span]
      ) {
        span += 1;
      }
      spans.push({
        label: groupLabel,
        colSpan: span,
        isStandalone: false,
        startIndex: i,
      });
      i += span;
    }
  }
  return spans;
}

function buildSampleSumSource(): SheetSourceInfo {
  const parsed = parseSumatifSheetMatrix(SAMPLE_SUM_RAW_MATRIX, false);
  return {
    url: '',
    spreadsheetId: 'sample-sum',
    spreadsheetTitle: 'Data Contoh Asesmen Sumatif',
    tabs: [{ sheetId: 0, title: 'SUM' }],
    activeTabTitle: 'SUM',
    headers: parsed.headers,
    rows: parsed.rows,
    rawMatrix: SAMPLE_SUM_RAW_MATRIX,
    loadedVia: 'sample',
    lastSyncedAt: new Date().toLocaleTimeString('id-ID'),
  };
}

function buildInitialSumSource(mainSheetSource: SheetSourceInfo | null): SheetSourceInfo {
  if (mainSheetSource && mainSheetSource.loadedVia !== 'sample') {
    const rawMatrix =
      mainSheetSource.rawMatrix && mainSheetSource.rawMatrix.length > 0
        ? mainSheetSource.rawMatrix
        : [mainSheetSource.headers, ...mainSheetSource.rows];
    return {
      ...mainSheetSource,
      rawMatrix,
    };
  }
  return buildSampleSumSource();
}

export const SumatifViewerPanel: React.FC<SumatifViewerPanelProps> = ({
  mainSheetSource,
  studentLookupList = [],
  kkmThreshold,
  hasToken,
  onSignIn,
  onGoToSheetTab,
}) => {
  const [sumSource, setSumSource] = useState<SheetSourceInfo>(() =>
    buildInitialSumSource(mainSheetSource)
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [includeEmptyRows, setIncludeEmptyRows] = useState(false);
  const [hideEmptyScoreCols, setHideEmptyScoreCols] = useState(true);
  const [onlyCoreSumCols, setOnlyCoreSumCols] = useState(true);
  const [viewMode, setViewMode] = useState<SumViewMode>('raw');

  // Konfigurasi konversi tabel e-Rapor (NISN | NAMA SISWA | NILAI RAPOR | TINGKAT KETERCAPAIAN TP)
  const [comparisonMode, setComparisonMode] = useState<TpComparisonMode>('nilai_rapor');
  const [customKktp, setCustomKktp] = useState<string>('');
  const [tpCodeMode, setTpCodeMode] = useState<'erapor_seq' | 'original'>('erapor_seq');
  const [tpStartCode, setTpStartCode] = useState<string>('TP.111');
  const [roundNilaiRapor, setRoundNilaiRapor] = useState<boolean>(true);
  const [customMapping, setCustomMapping] = useState<SumatifEraporMapping | null>(null);

  // Manual cell edits keyed by original rowIndex
  const [nisnOverrides, setNisnOverrides] = useState<Record<number, string>>({});
  const [tpOverrides, setTpOverrides] = useState<Record<string, TpStatusValue>>({});
  const [nilaiOverrides, setNilaiOverrides] = useState<Record<number, string>>({});
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  const autoAttemptedRef = useRef(false);

  const fetchTabFromSpreadsheet = useCallback(
    async (baseSource: SheetSourceInfo, tabTitle: string) => {
      const token = getAccessToken();
      if (!token) {
        setErrorMsg(
          `Tab "${tabTitle}" membutuhkan akses akun Google. Klik "Masuk dengan Google" untuk memuat isinya.`
        );
        return;
      }
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const { headers, rows, rawMatrix } = await fetchPrivateSheetValues(
          baseSource.spreadsheetId,
          tabTitle,
          token
        );
        if (rawMatrix.length === 0 && headers.length === 0) {
          setErrorMsg(`Tab "${tabTitle}" kosong.`);
          return;
        }
        setSumSource({
          ...baseSource,
          activeTabTitle: tabTitle,
          headers,
          rows,
          rawMatrix,
          lastSyncedAt: new Date().toLocaleTimeString('id-ID'),
        });
        setCustomMapping(null);
        setNisnOverrides({});
        setTpOverrides({});
        setNilaiOverrides({});
      } catch (err) {
        if (err instanceof Error && err.message === 'TOKEN_EXPIRED') {
          setErrorMsg(
            'Sesi akses Google telah berakhir. Klik "Masuk dengan Google" untuk memperbarui akses.'
          );
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca tab SUM.');
        }
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const visibleSumTabs = useMemo(() => {
    const sumTabs = sumSource.tabs.filter((tab) =>
      tab.title.trim().toLowerCase().startsWith('sum')
    );
    return sumTabs.length > 0 ? sumTabs : sumSource.tabs;
  }, [sumSource.tabs]);

  // Otomatis pilih dan muat tab SUM apabila tersedia di spreadsheet dari Sumber Sheet
  useEffect(() => {
    if (autoAttemptedRef.current) return;
    if (!mainSheetSource || mainSheetSource.loadedVia === 'sample') return;
    if (mainSheetSource.tabs.length <= 1) return;

    const detectedSumTab = findSumTabTitle(mainSheetSource.tabs);
    if (!detectedSumTab || detectedSumTab === mainSheetSource.activeTabTitle) return;

    autoAttemptedRef.current = true;
    void fetchTabFromSpreadsheet(mainSheetSource, detectedSumTab);
  }, [mainSheetSource, fetchTabFromSpreadsheet]);

  const parsed = useMemo(() => {
    const matrix =
      sumSource.rawMatrix && sumSource.rawMatrix.length > 0
        ? sumSource.rawMatrix
        : [sumSource.headers, ...sumSource.rows];
    return parseSumatifSheetMatrix(matrix, includeEmptyRows, hideEmptyScoreCols);
  }, [sumSource, includeEmptyRows, hideEmptyScoreCols]);

  const effectiveKktp = useMemo(() => {
    const manualRaw = customKktp.trim().replace(',', '.');
    const manualNum = Number(manualRaw);
    if (manualRaw !== '' && !Number.isNaN(manualNum) && manualNum > 0) {
      return manualNum;
    }
    const metaRaw = parsed.metadata.kktp.trim().replace(',', '.');
    const metaNum = Number(metaRaw);
    if (metaRaw !== '' && !Number.isNaN(metaNum) && metaNum > 0) {
      return metaNum;
    }
    return kkmThreshold;
  }, [customKktp, parsed.metadata.kktp, kkmThreshold]);

  const autoMapping = useMemo(() => autoDetectEraporMapping(parsed), [parsed]);
  const activeMapping = customMapping ?? autoMapping;

  const tpSpecs = useMemo(
    () =>
      generateTpColumnSpecs(
        activeMapping.tpColIndices,
        parsed.headers,
        parsed.tpDescriptions,
        tpCodeMode,
        tpStartCode
      ),
    [activeMapping.tpColIndices, parsed.headers, parsed.tpDescriptions, tpCodeMode, tpStartCode]
  );

  const eraporRowsAll = useMemo(() => {
    const base = convertParsedSumToEraporRows(
      parsed.rows,
      activeMapping,
      effectiveKktp,
      roundNilaiRapor,
      studentLookupList,
      comparisonMode
    );
    return base.map((row) => {
      const nextTpValues = { ...row.tpValues };
      for (const spec of tpSpecs) {
        const key = `${row.rowIndex}:${spec.sourceColIndex}`;
        if (tpOverrides[key] !== undefined) {
          nextTpValues[spec.sourceColIndex] = tpOverrides[key];
        }
      }
      return {
        ...row,
        nisn: nisnOverrides[row.rowIndex] !== undefined ? nisnOverrides[row.rowIndex] : row.nisn,
        nilaiRapor:
          nilaiOverrides[row.rowIndex] !== undefined
            ? nilaiOverrides[row.rowIndex]
            : row.nilaiRapor,
        tpValues: nextTpValues,
      };
    });
  }, [
    parsed.rows,
    activeMapping,
    effectiveKktp,
    roundNilaiRapor,
    studentLookupList,
    comparisonMode,
    tpSpecs,
    nisnOverrides,
    tpOverrides,
    nilaiOverrides,
  ]);

  const filteredRawRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return parsed.rows;
    return parsed.rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(q)));
  }, [parsed.rows, searchQuery]);

  const filteredEraporRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return eraporRowsAll;
    return eraporRowsAll.filter(
      (row) =>
        row.nisn.toLowerCase().includes(q) ||
        row.namaSiswa.toLowerCase().includes(q) ||
        row.nilaiRapor.toLowerCase().includes(q)
    );
  }, [eraporRowsAll, searchQuery]);

  const stats = useMemo(() => {
    const totalRows = filteredEraporRows.length;
    const scores: number[] = [];
    for (const row of filteredEraporRows) {
      const raw = row.nilaiRapor.trim().replace(',', '.');
      if (!raw || raw === '-') continue;
      const num = Number(raw);
      if (!Number.isNaN(num)) scores.push(num);
    }

    let tCount = 0;
    let rCount = 0;
    for (const row of filteredEraporRows) {
      for (const spec of tpSpecs) {
        const st = row.tpValues[spec.sourceColIndex];
        if (st === 'T') tCount++;
        else if (st === 'R') rCount++;
      }
    }

    if (scores.length === 0) {
      return {
        totalRows,
        scoredCount: 0,
        avgScore: null as number | null,
        maxScore: null as number | null,
        minScore: null as number | null,
        belowKktpCount: 0,
        tCount,
        rCount,
      };
    }

    const sum = scores.reduce((acc, v) => acc + v, 0);
    return {
      totalRows,
      scoredCount: scores.length,
      avgScore: sum / scores.length,
      maxScore: Math.max(...scores),
      minScore: Math.min(...scores),
      belowKktpCount: scores.filter((s) => s < effectiveKktp).length,
      tCount,
      rCount,
    };
  }, [filteredEraporRows, tpSpecs, effectiveKktp]);

  const handleResetToMainSheet = () => {
    if (!mainSheetSource) return;
    setErrorMsg(null);
    setCustomMapping(null);
    setNisnOverrides({});
    setTpOverrides({});
    setNilaiOverrides({});
    const detectedSumTab = findSumTabTitle(mainSheetSource.tabs);
    if (
      mainSheetSource.tabs.length > 1 &&
      detectedSumTab &&
      detectedSumTab !== mainSheetSource.activeTabTitle
    ) {
      void fetchTabFromSpreadsheet(mainSheetSource, detectedSumTab);
      return;
    }
    setSumSource(buildInitialSumSource(mainSheetSource));
  };

  const handleLoadSampleSum = () => {
    setErrorMsg(null);
    setCustomMapping(null);
    setNisnOverrides({});
    setTpOverrides({});
    setNilaiOverrides({});
    setSumSource(buildSampleSumSource());
  };

  const handleToggleTpColumn = (colIdx: number) => {
    const exists = activeMapping.tpColIndices.includes(colIdx);
    const nextCols = exists
      ? activeMapping.tpColIndices.filter((c) => c !== colIdx)
      : [...activeMapping.tpColIndices, colIdx].sort((a, b) => a - b);
    setCustomMapping({ ...activeMapping, tpColIndices: nextCols });
  };

  const hasLiveMainSheet = Boolean(mainSheetSource && mainSheetSource.loadedVia !== 'sample');
  const numericSet = useMemo(
    () => new Set(parsed.numericColumnIndices),
    [parsed.numericColumnIndices]
  );

  const noColumnIndex = useMemo(
    () =>
      parsed.headers.findIndex((h) => {
        const n = h.trim().toLowerCase();
        return n === 'no' || n === 'no.' || n === 'nomor';
      }),
    [parsed.headers]
  );

  const rawViewData = useMemo(() => {
    const allIndices = parsed.headers.map((_, i) => i);
    const visibleIndices = !onlyCoreSumCols
      ? allIndices
      : allIndices.filter((colIdx) => {
          if (colIdx === noColumnIndex) return true;
          if (colIdx === parsed.nameColumnIndex) return true;
          if (colIdx === parsed.finalScoreColumnIndex) return true;
          const grp = (parsed.groupHeaders[colIdx] || '').trim().toLowerCase();
          const hdr = (parsed.headers[colIdx] || '').trim().toLowerCase();
          if (grp === 'sumatif' || /^sumatif\b/i.test(grp)) return true;
          if (/^(nilai\s*)?(sumatif|sum|slm|lm|tp)\s*[.\-_]?\s*\d+/i.test(hdr)) return true;
          return false;
        });

    const effectiveIndices = visibleIndices.length > 0 ? visibleIndices : allIndices;
    const headers = effectiveIndices.map((i) => parsed.headers[i]);
    const groupHeaders = effectiveIndices.map((i) => parsed.groupHeaders[i]);
    const tpDescriptions = effectiveIndices.map((i) => parsed.tpDescriptions[i]);
    const rows = filteredRawRows.map((row) => effectiveIndices.map((i) => row[i] ?? ''));
    const nameColIdx = effectiveIndices.indexOf(parsed.nameColumnIndex);
    const noColIdx = effectiveIndices.indexOf(noColumnIndex);
    const finalColIdx = effectiveIndices.indexOf(parsed.finalScoreColumnIndex);
    const numericCols = new Set(
      effectiveIndices
        .map((origIdx, newIdx) => (numericSet.has(origIdx) ? newIdx : -1))
        .filter((i) => i !== -1)
    );
    const spans = parsed.hasGroupHeaderRow
      ? buildGroupHeaderSpans(headers, groupHeaders)
      : [];

    return {
      headers,
      groupHeaders,
      tpDescriptions,
      rows,
      nameColIdx,
      noColIdx,
      finalColIdx,
      numericCols,
      spans,
    };
  }, [
    onlyCoreSumCols,
    parsed.headers,
    parsed.groupHeaders,
    parsed.tpDescriptions,
    parsed.nameColumnIndex,
    parsed.finalScoreColumnIndex,
    parsed.hasGroupHeaderRow,
    noColumnIndex,
    filteredRawRows,
    numericSet,
  ]);

  const handleCopyTsv = async () => {
    const tsv =
      viewMode === 'erapor'
        ? buildEraporSumTsv(tpSpecs, filteredEraporRows, true)
        : [rawViewData.headers.join('\t'), ...rawViewData.rows.map((r) => r.join('\t'))].join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedFeedback(true);
      setTimeout(() => setCopiedFeedback(false), 2000);
    } catch {
      setErrorMsg('Gagal menyalin ke clipboard browser.');
    }
  };

  const handleDownloadCsv = () => {
    if (viewMode === 'erapor') {
      downloadEraporSumCsv(
        tpSpecs,
        filteredEraporRows,
        `Konversi_eRapor_${parsed.metadata.mataPelajaran || sumSource.activeTabTitle}`
      );
      return;
    }
    downloadSumatifCsv(
      rawViewData.headers,
      rawViewData.rows,
      parsed.metadata.title || `SUM_${sumSource.activeTabTitle}`
    );
  };

  const handleDownloadXls = () => {
    downloadEraporSumXls(
      tpSpecs,
      filteredEraporRows,
      `Konversi_eRapor_${parsed.metadata.mataPelajaran || sumSource.activeTabTitle}`
    );
  };

  const metaEntries = [
    { label: 'Mata Pelajaran', value: parsed.metadata.mataPelajaran },
    { label: 'Kelas', value: parsed.metadata.kelas },
    { label: 'Fase', value: parsed.metadata.fase },
    { label: 'Semester', value: parsed.metadata.semester },
    { label: 'Tahun Pelajaran', value: parsed.metadata.tahunPelajaran },
    { label: 'Guru', value: parsed.metadata.guru },
    { label: 'KKTP Acuan', value: `${effectiveKktp}` },
  ].filter((item) => item.value.trim() !== '');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Column: Sumber Sheet, Statistik & Pengaturan */}
      <div className="xl:col-span-5 space-y-6">
        {/* Card 1: Sumber Sheet Terhubung */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              {parsed.metadata.title || 'Daftar Nilai Asesmen Sumatif (Sheet SUM)'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Menampilkan data <strong className="font-semibold text-slate-800">SUM</strong> dan konversi otomatis ke tabel
              e-Rapor (<strong className="font-semibold text-slate-800">NISN</strong>,{' '}
              <strong className="font-semibold text-slate-800">NAMA SISWA</strong>,{' '}
              <strong className="font-semibold text-slate-800">NILAI RAPOR</strong>, dan status TP{' '}
              <strong className="text-slate-800">T</strong> / <strong className="text-amber-700">R</strong>).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sumSource.loadedVia === 'sample' && hasLiveMainSheet && (
              <button
                type="button"
                onClick={handleResetToMainSheet}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100/70 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Pakai Sumber Sheet</span>
              </button>
            )}
            {sumSource.loadedVia === 'oauth' && (
              <button
                type="button"
                disabled={isLoading}
                onClick={() => fetchTabFromSpreadsheet(sumSource, sumSource.activeTabTitle)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-teal-700' : ''}`} />
                <span>Muat Ulang Tab</span>
              </button>
            )}
            {sumSource.loadedVia !== 'sample' && (
              <button
                type="button"
                onClick={handleLoadSampleSum}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                <span>Muat Contoh Data SUM</span>
              </button>
            )}
            <button
              type="button"
              onClick={onGoToSheetTab}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <span>{hasLiveMainSheet ? 'Ganti Link di Sumber Sheet' : 'Input Link di Sumber Sheet'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Metadata Source Strip */}
          <div className="border-t border-slate-100 pt-3.5 space-y-1.5 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-teal-700" />
              <span>
                Sumber:{' '}
                <strong className="font-semibold text-slate-800">{sumSource.spreadsheetTitle}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Tab: <strong className="font-medium text-slate-700">{sumSource.activeTabTitle}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-tabular font-semibold text-teal-700">
                {parsed.rows.length} siswa · {tpSpecs.length} TP aktif
              </span>
            </div>

            {!hasLiveMainSheet && (
              <p className="text-[11px] text-slate-500">
                Sedang memakai data contoh SUM. Tempel link Google Sheet di menu Sumber Sheet untuk memuat data sekolah Anda.
              </p>
            )}
          </div>

          {/* Extracted Sheet Header Metadata */}
          {metaEntries.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-slate-100 pt-3.5">
              {metaEntries.map((item) => (
                <div key={item.label} className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500">{item.label}</div>
                  <div className="mt-0.5 truncate text-xs font-semibold text-slate-900">
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          {errorMsg && (
            <div className="flex flex-col gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {!hasToken && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="self-start rounded-md bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-950 cursor-pointer"
                >
                  Masuk dengan Google
                </button>
              )}
            </div>
          )}

          {sumSource.tabs.length > 1 && (
            <div className="border-t border-slate-100 pt-3.5 space-y-2">
              <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                {isLoading && <RefreshCw className="h-3.5 w-3.5 animate-spin text-teal-700" />}
                <span>Pilih Tab Sheet:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {visibleSumTabs.map((tab) => {
                  const active = tab.title === sumSource.activeTabTitle;
                  return (
                    <button
                      key={tab.sheetId}
                      type="button"
                      disabled={isLoading}
                      onClick={() => fetchTabFromSpreadsheet(sumSource, tab.title)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {tab.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Summary Statistics Strip */}
        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <div className="text-[11px] font-medium text-slate-500">Jumlah Siswa</div>
            <div className="mt-0.5 font-tabular text-xl font-semibold text-slate-900">
              {stats.totalRows}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <div className="text-[11px] font-medium text-slate-500">Rata-rata Nilai Rapor</div>
            <div className="mt-0.5 font-tabular text-xl font-semibold text-teal-700">
              {stats.avgScore !== null ? stats.avgScore.toFixed(1) : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <div className="text-[11px] font-medium text-slate-500">Ketercapaian TP (T / R)</div>
            <div className="mt-0.5 font-tabular text-xl font-semibold text-slate-900">
              {stats.tCount + stats.rCount > 0 ? (
                <span>
                  <span className="text-teal-700">{stats.tCount} T</span>
                  <span className="mx-1.5 text-slate-300">/</span>
                  <span className={stats.rCount > 0 ? 'text-amber-700' : 'text-slate-600'}>
                    {stats.rCount} R
                  </span>
                </span>
              ) : (
                '—'
              )}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              Di Bawah KKTP ({effectiveKktp})
            </div>
            <div
              className={`mt-0.5 font-tabular text-xl font-semibold ${
                stats.belowKktpCount > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {stats.scoredCount > 0 ? stats.belowKktpCount : '—'}
            </div>
          </div>
        </section>

        {/* Card 2: Pengaturan Kolom & Konversi e-Rapor */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Pengaturan Kolom & Konversi e-Rapor
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Sesuaikan pemetaan kolom sheet, batas KKTP, dan kode kolom TP untuk tabel hasil di kanan.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Kolom NISN {activeMapping.nisnColIndex === -1 && studentLookupList.length > 0 ? '(Otomatis)' : ''}
              </label>
              <select
                value={activeMapping.nisnColIndex}
                onChange={(e) =>
                  setCustomMapping({ ...activeMapping, nisnColIndex: Number(e.target.value) })
                }
                className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
              >
                <option value={-1}>
                  {studentLookupList.length > 0 ? 'Otomatis Cocokkan Nama' : '-- Tidak ada --'}
                </option>
                {parsed.headers.map((h, idx) => (
                  <option key={`${h}-${idx}`} value={idx}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Kolom Nama Siswa
              </label>
              <select
                value={activeMapping.nameColIndex}
                onChange={(e) =>
                  setCustomMapping({ ...activeMapping, nameColIndex: Number(e.target.value) })
                }
                className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
              >
                <option value={-1}>-- Tidak ada --</option>
                {parsed.headers.map((h, idx) => (
                  <option key={`${h}-${idx}`} value={idx}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Kolom Nilai Rapor
              </label>
              <select
                value={activeMapping.nilaiRaporColIndex}
                onChange={(e) =>
                  setCustomMapping({
                    ...activeMapping,
                    nilaiRaporColIndex: Number(e.target.value),
                  })
                }
                className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
              >
                <option value={-1}>-- Tidak ada --</option>
                {parsed.headers.map((h, idx) => (
                  <option key={`${h}-${idx}`} value={idx}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Acuan Konversi T / R
              </label>
              <div className="flex gap-1.5">
                <select
                  value={comparisonMode}
                  onChange={(e) => setComparisonMode(e.target.value as TpComparisonMode)}
                  className="select-field h-9 flex-1 min-w-0 rounded-lg border border-slate-300 pl-2.5 pr-7 text-xs text-slate-900"
                >
                  <option value="nilai_rapor">Nilai Rapor</option>
                  <option value="kktp">Batas KKTP</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={customKktp !== '' ? customKktp : effectiveKktp}
                  onChange={(e) => setCustomKktp(e.target.value)}
                  title="Nilai KKTP"
                  className="h-9 w-16 shrink-0 rounded-lg border border-slate-300 bg-white px-2 text-center font-tabular text-xs font-semibold text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>

            <div className="sm:col-span-2 min-w-0">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Penamaan Kolom TP
              </label>
              <div className="flex gap-1.5">
                <select
                  value={tpCodeMode}
                  onChange={(e) => setTpCodeMode(e.target.value as 'erapor_seq' | 'original')}
                  className="select-field h-9 flex-1 min-w-0 rounded-lg border border-slate-300 pl-2.5 pr-7 text-xs text-slate-900"
                >
                  <option value="erapor_seq">Urutan Kode (TP.111, TP.112, ...)</option>
                  <option value="original">Header Asli Sheet</option>
                </select>
                {tpCodeMode === 'erapor_seq' && (
                  <input
                    type="text"
                    value={tpStartCode}
                    onChange={(e) => setTpStartCode(e.target.value)}
                    placeholder="TP.111"
                    title="Kode awal TP (otomatis berurutan)"
                    className="h-9 w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2 text-center font-tabular text-xs font-semibold text-slate-900"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Source columns to include as TP columns */}
          <div className="border-t border-slate-100 pt-3">
            <div className="text-[11px] font-medium text-slate-600 mb-1.5">
              Kolom Nilai yang Dikonversi ke Tingkat Ketercapaian TP ({activeMapping.tpColIndices.length} aktif):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {parsed.headers.map((h, idx) => {
                if (
                  idx === activeMapping.nisnColIndex ||
                  idx === activeMapping.nameColIndex ||
                  idx === activeMapping.nilaiRaporColIndex
                ) {
                  return null;
                }
                const checked = activeMapping.tpColIndices.includes(idx);
                return (
                  <button
                    key={`${h}-${idx}`}
                    type="button"
                    onClick={() => handleToggleTpColumn(idx)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                      checked
                        ? 'border-[#4472C4] bg-blue-50 font-semibold text-[#2d4f8f]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                    <span>{h}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={roundNilaiRapor}
                onChange={(e) => setRoundNilaiRapor(e.target.checked)}
                className="rounded border-slate-300 accent-teal-700"
              />
              <span>Bulatkan Nilai Rapor ke bilangan bulat</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!onlyCoreSumCols}
                onChange={(e) => setOnlyCoreSumCols(!e.target.checked)}
                className="rounded border-slate-300 accent-teal-700"
              />
              <span>Tampilkan kolom lain dari sheet (di luar No, Nama, Sumatif, Nilai Rapor)</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hideEmptyScoreCols}
                onChange={(e) => {
                  setHideEmptyScoreCols(e.target.checked);
                  setCustomMapping(null);
                  setTpOverrides({});
                }}
                className="rounded border-slate-300 accent-teal-700"
              />
              <span>Sembunyikan kolom Sumatif tanpa nilai</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeEmptyRows}
                onChange={(e) => setIncludeEmptyRows(e.target.checked)}
                className="rounded border-slate-300 accent-teal-700"
              />
              <span>Tampilkan baris kosong</span>
            </label>

            {(Object.keys(nisnOverrides).length > 0 ||
              Object.keys(tpOverrides).length > 0 ||
              Object.keys(nilaiOverrides).length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setNisnOverrides({});
                  setTpOverrides({});
                  setNilaiOverrides({});
                }}
                className="self-start text-xs font-medium text-amber-700 hover:text-amber-900 underline cursor-pointer"
              >
                Reset suntingan manual (
                {Object.keys(nisnOverrides).length +
                  Object.keys(tpOverrides).length +
                  Object.keys(nilaiOverrides).length}
                )
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Right Column: Hasil Tabel Nilai & Konversi e-Rapor */}
      <div className="xl:col-span-7 xl:sticky xl:top-20">
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {/* Top Toolbar */}
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* View Mode Toggle */}
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('raw')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'raw'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Data Asli Sheet SUM
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('erapor')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'erapor'
                      ? 'bg-[#4472C4] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tabel Konversi e-Rapor
                </button>
              </div>

              <div className="relative flex-1 min-w-[180px] sm:max-w-[240px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama siswa atau NISN..."
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {viewMode === 'raw' && (
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={!onlyCoreSumCols}
                      onChange={(e) => setOnlyCoreSumCols(!e.target.checked)}
                      className="rounded border-slate-300 accent-teal-700"
                    />
                    <span>Tampilkan kolom lain</span>
                  </label>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={parsed.headers.length === 0}
                  onClick={handleCopyTsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {copiedFeedback ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-teal-700" />
                      <span className="text-teal-700">Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Salin Tabel</span>
                    </>
                  )}
                </button>

                {viewMode === 'erapor' && (
                  <button
                    type="button"
                    disabled={parsed.headers.length === 0}
                    onClick={handleDownloadXls}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#4472C4] bg-[#4472C4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#385fa5] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh Excel (.xls)</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={parsed.headers.length === 0}
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh CSV</span>
                </button>
              </div>
            </div>
          </div>

          {/* Table Content */}
          {viewMode === 'erapor' ? (
            <>
              <div className="overflow-auto max-h-[calc(100vh-250px)] bg-white">
              <table className="w-full border-separate border-spacing-0 text-xs">
                <thead className="sticky top-0 z-20 shadow-[0_2px_6px_-1px_rgba(15,23,42,0.12)]">
                  <tr>
                    <th
                      rowSpan={tpSpecs.length > 0 ? 2 : 1}
                      className="sticky left-0 z-30 w-[128px] min-w-[128px] border-r border-b border-[#34599c] bg-[#4472C4] px-3 py-2.5 text-center font-bold uppercase tracking-wide text-white whitespace-nowrap"
                    >
                      NISN
                    </th>
                    <th
                      rowSpan={tpSpecs.length > 0 ? 2 : 1}
                      className="sticky left-[128px] z-30 min-w-[250px] border-r border-b border-[#34599c] bg-[#4472C4] px-4 py-2.5 text-center font-bold uppercase tracking-wide text-white shadow-[2px_0_5px_-2px_rgba(15,23,42,0.18)]"
                    >
                      NAMA SISWA
                    </th>
                    <th
                      rowSpan={tpSpecs.length > 0 ? 2 : 1}
                      className={`w-[124px] min-w-[124px] border-b border-[#34599c] bg-[#4472C4] px-3 py-2.5 text-center font-bold uppercase tracking-wide text-white whitespace-nowrap ${
                        tpSpecs.length > 0 ? 'border-r' : ''
                      }`}
                    >
                      NILAI RAPOR
                    </th>
                    {tpSpecs.length > 0 && (
                      <th
                        colSpan={tpSpecs.length}
                        className="border-b border-[#34599c] bg-[#4472C4] px-3 py-2 text-center font-bold uppercase tracking-wide text-white whitespace-nowrap"
                      >
                        TINGKAT KETERCAPAIAN TP
                      </th>
                    )}
                  </tr>
                  {tpSpecs.length > 0 && (
                    <tr>
                      {tpSpecs.map((spec, sIdx) => (
                        <th
                          key={spec.sourceColIndex}
                          title={
                            spec.tpDescription
                              ? `${spec.sourceHeader}: ${spec.tpDescription}`
                              : `Sumber: ${spec.sourceHeader}`
                          }
                          className={`bg-[#3B66B3] px-3 py-1.5 text-center font-bold text-white whitespace-nowrap min-w-[96px] border-t-2 border-t-[#7aa0e0] border-b border-b-[#2c4b86] ${
                            sIdx < tpSpecs.length - 1 ? 'border-r border-r-[#2c4b86]' : ''
                          }`}
                        >
                          {spec.tpCode}
                        </th>
                      ))}
                    </tr>
                  )}
                </thead>

                <tbody className="bg-white text-slate-900">
                  {isLoading ? (
                    <tr>
                      <td
                        colSpan={3 + tpSpecs.length}
                        className="border-b border-slate-200 px-6 py-12 text-center text-slate-500"
                      >
                        <span className="inline-flex items-center gap-2">
                          <RefreshCw className="h-4 w-4 animate-spin text-teal-700" />
                          <span>Memuat data dari tab {sumSource.activeTabTitle}...</span>
                        </span>
                      </td>
                    </tr>
                  ) : filteredEraporRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3 + tpSpecs.length}
                        className="border-b border-slate-200 px-6 py-12 text-center text-slate-500"
                      >
                        Tidak ada baris siswa yang terbaca. Coba pilih tab SUM di atas atau sesuaikan pemetaan kolom.
                      </td>
                    </tr>
                  ) : (
                    filteredEraporRows.map((row, idx) => {
                      const zebraBg = idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white';
                      const stickyBg = idx % 2 === 1 ? 'bg-slate-50' : 'bg-white';
                      return (
                        <tr key={row.rowIndex} className="group">
                          <td
                            className={`sticky left-0 z-10 w-[128px] min-w-[128px] border-r border-b border-slate-200 p-0 text-left ${stickyBg} group-hover:bg-blue-50/70 transition-colors`}
                          >
                            <input
                              type="text"
                              value={row.nisn}
                              placeholder="—"
                              onChange={(e) =>
                                setNisnOverrides((prev) => ({
                                  ...prev,
                                  [row.rowIndex]: e.target.value,
                                }))
                              }
                              aria-label={`NISN ${row.namaSiswa}`}
                              className="h-9 w-full bg-transparent px-3 font-tabular text-xs text-slate-800 placeholder:text-slate-300 focus:bg-blue-50 focus:outline-none"
                            />
                          </td>
                          <td
                            className={`sticky left-[128px] z-10 min-w-[250px] border-r border-b border-slate-200 px-3.5 py-2 font-medium uppercase text-left text-slate-900 shadow-[2px_0_5px_-2px_rgba(15,23,42,0.06)] ${stickyBg} group-hover:bg-blue-50/70 transition-colors`}
                          >
                            {row.namaSiswa}
                          </td>
                          <td
                            className={`border-r border-b border-slate-200 p-0 text-center ${zebraBg} group-hover:bg-blue-50/50 transition-colors`}
                          >
                            <input
                              type="text"
                              value={row.nilaiRapor}
                              onChange={(e) =>
                                setNilaiOverrides((prev) => ({
                                  ...prev,
                                  [row.rowIndex]: e.target.value,
                                }))
                              }
                              aria-label={`Nilai rapor ${row.namaSiswa}`}
                              className="h-9 w-full bg-transparent px-2 text-center font-tabular text-xs font-semibold text-slate-900 focus:bg-blue-50 focus:outline-none"
                            />
                          </td>
                          {tpSpecs.map((spec, sIdx) => {
                            const val = row.tpValues[spec.sourceColIndex] ?? '';
                            return (
                              <td
                                key={spec.sourceColIndex}
                                className={`border-b border-slate-200 p-0 text-center align-middle ${
                                  sIdx < tpSpecs.length - 1 ? 'border-r border-r-slate-200' : ''
                                } ${zebraBg} group-hover:bg-blue-50/50 transition-colors`}
                              >
                                <div className="relative flex items-center justify-center">
                                  <select
                                    value={val}
                                    onChange={(e) =>
                                      setTpOverrides((prev) => ({
                                        ...prev,
                                        [`${row.rowIndex}:${spec.sourceColIndex}`]: e.target
                                          .value as TpStatusValue,
                                      }))
                                    }
                                    aria-label={`${spec.tpCode} ${row.namaSiswa}`}
                                    className={`h-9 w-full appearance-none bg-transparent pl-3 pr-6 text-center text-xs font-semibold cursor-pointer focus:bg-blue-50 focus:outline-none ${
                                      val === 'R'
                                        ? 'text-amber-700'
                                        : val === 'T'
                                        ? 'text-slate-900'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    <option value=""></option>
                                    <option value="T">T</option>
                                    <option value="R">R</option>
                                  </select>
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] leading-none text-slate-400"
                                  >
                                    ▼
                                  </span>
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="border-t border-slate-200 bg-slate-50/70 px-6 py-3 space-y-1.5 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {comparisonMode === 'nilai_rapor' ? (
                    <>
                      Keterangan otomatis: <strong className="text-slate-900">T</strong> = di atas / sama dengan Nilai Rapor siswa,{' '}
                      <strong className="text-amber-700">R</strong> = di bawah Nilai Rapor siswa. Klik sel untuk menyunting manual.
                    </>
                  ) : (
                    <>
                      Keterangan otomatis: <strong className="text-slate-900">T</strong> = Tercapai (nilai ≥ {effectiveKktp}),{' '}
                      <strong className="text-amber-700">R</strong> = Perlu Bimbingan (nilai &lt; {effectiveKktp}). Klik sel untuk menyunting manual.
                    </>
                  )}
                </span>
                <span className="font-tabular text-slate-500">
                  Menampilkan {filteredEraporRows.length} siswa · {tpSpecs.length} kolom TP terisi
                </span>
              </div>
              {tpSpecs.some((s) => s.tpDescription) && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-500">
                  {tpSpecs.map((spec) =>
                    spec.tpDescription ? (
                      <span key={spec.sourceColIndex}>
                        <strong className="text-slate-800">{spec.tpCode}</strong> ({spec.sourceHeader}):{' '}
                        {spec.tpDescription}
                      </span>
                    ) : null
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="overflow-auto max-h-[calc(100vh-250px)] bg-white">
              <table className="w-full border-separate border-spacing-0 text-xs">
                <thead className="sticky top-0 z-20 text-slate-900 shadow-[0_2px_6px_-1px_rgba(15,23,42,0.1)]">
                  {parsed.hasGroupHeaderRow ? (
                    <>
                      <tr>
                        {rawViewData.spans.map((span, spanIdx) => {
                          const rowSpan = span.isStandalone
                            ? parsed.hasTpDescriptionRow
                              ? 3
                              : 2
                            : 1;
                          const isNoSpan =
                            span.isStandalone &&
                            span.startIndex === rawViewData.noColIdx &&
                            rawViewData.noColIdx === 0;
                          const isNameSpan =
                            span.isStandalone &&
                            span.startIndex === rawViewData.nameColIdx &&
                            (rawViewData.nameColIdx === 0 ||
                              (rawViewData.nameColIdx === 1 && rawViewData.noColIdx === 0));
                          const isFinalSpan =
                            span.isStandalone && span.startIndex === rawViewData.finalColIdx;
                          const isLastSpan = spanIdx === rawViewData.spans.length - 1;

                          const stickyClass = isNoSpan
                            ? 'sticky left-0 z-30 w-[56px] min-w-[56px]'
                            : isNameSpan
                            ? `sticky ${
                                rawViewData.noColIdx === 0 ? 'left-[56px]' : 'left-0'
                              } z-30 min-w-[230px] shadow-[2px_0_5px_-2px_rgba(15,23,42,0.08)]`
                            : '';

                          const bottomBorder = span.isStandalone
                            ? 'border-b border-b-slate-400'
                            : 'border-b border-b-slate-300';

                          return (
                            <th
                              key={`grp-${span.startIndex}-${span.label}`}
                              colSpan={span.colSpan}
                              rowSpan={rowSpan}
                              className={`${stickyClass} ${bottomBorder} ${
                                !isLastSpan ? 'border-r border-r-slate-300' : ''
                              } ${
                                isFinalSpan
                                  ? 'bg-[#C8E4D5] w-[112px] min-w-[112px]'
                                  : 'bg-[#D6EDE0]'
                              } px-3 py-2.5 text-center font-bold tracking-tight text-slate-900 whitespace-nowrap`}
                            >
                              {span.label}
                            </th>
                          );
                        })}
                      </tr>
                      <tr>
                        {rawViewData.headers.map((header, colIdx) => {
                          const isStandalone =
                            (rawViewData.groupHeaders[colIdx] || header) === header;
                          if (isStandalone) return null;
                          const isLastCol = colIdx === rawViewData.headers.length - 1;
                          return (
                            <th
                              key={`sub-${colIdx}-${header}`}
                              className={`bg-[#DFEFE6] px-3 py-2 text-center font-semibold text-slate-900 whitespace-nowrap min-w-[155px] ${
                                parsed.hasTpDescriptionRow
                                  ? 'border-b border-b-slate-300'
                                  : 'border-b border-b-slate-400'
                              } ${!isLastCol ? 'border-r border-r-slate-300' : ''}`}
                            >
                              {header}
                            </th>
                          );
                        })}
                      </tr>
                      {parsed.hasTpDescriptionRow && (
                        <tr>
                          {rawViewData.headers.map((header, colIdx) => {
                            const isStandalone =
                              (rawViewData.groupHeaders[colIdx] || header) === header;
                            if (isStandalone) return null;
                            const isLastCol = colIdx === rawViewData.headers.length - 1;
                            const desc = rawViewData.tpDescriptions[colIdx] || '';
                            return (
                              <th
                                key={`desc-${colIdx}`}
                                title={desc || undefined}
                                className={`bg-[#E9F2DA] border-b border-b-slate-400 px-3 py-2 text-center font-normal text-slate-700 min-w-[155px] max-w-[220px] align-middle ${
                                  !isLastCol ? 'border-r border-r-slate-300' : ''
                                }`}
                              >
                                <div className="line-clamp-3 text-[11px] leading-snug">
                                  {desc || '—'}
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      )}
                    </>
                  ) : (
                    <tr>
                      {rawViewData.headers.map((header, colIdx) => {
                        const isNumeric = rawViewData.numericCols.has(colIdx);
                        const isNo = colIdx === rawViewData.noColIdx;
                        const isName = colIdx === rawViewData.nameColIdx;
                        const isFinal = colIdx === rawViewData.finalColIdx;
                        const isLastCol = colIdx === rawViewData.headers.length - 1;

                        const stickyClass =
                          isNo && colIdx === 0
                            ? 'sticky left-0 z-30 w-[56px] min-w-[56px]'
                            : isName &&
                              (colIdx === 0 || (colIdx === 1 && rawViewData.noColIdx === 0))
                            ? `sticky ${
                                rawViewData.noColIdx === 0 ? 'left-[56px]' : 'left-0'
                              } z-30 min-w-[230px] shadow-[2px_0_5px_-2px_rgba(15,23,42,0.08)]`
                            : '';

                        return (
                          <th
                            key={`${header}-${colIdx}`}
                            className={`${stickyClass} border-b border-b-slate-400 ${
                              !isLastCol ? 'border-r border-r-slate-300' : ''
                            } ${
                              isFinal ? 'bg-[#C8E4D5]' : 'bg-[#D6EDE0]'
                            } px-3.5 py-2.5 font-bold text-slate-900 whitespace-nowrap ${
                              isNo || isNumeric || isFinal ? 'text-center' : 'text-left'
                            }`}
                          >
                            {header}
                          </th>
                        );
                      })}
                    </tr>
                  )}
                </thead>

                <tbody className="bg-white text-slate-900">
                  {isLoading ? (
                    <tr>
                      <td
                        colSpan={Math.max(rawViewData.headers.length, 1)}
                        className="border-b border-slate-200 px-6 py-12 text-center text-slate-500"
                      >
                        <span className="inline-flex items-center gap-2">
                          <RefreshCw className="h-4 w-4 animate-spin text-teal-700" />
                          <span>Memuat data dari tab {sumSource.activeTabTitle}...</span>
                        </span>
                      </td>
                    </tr>
                  ) : rawViewData.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(rawViewData.headers.length, 1)}
                        className="border-b border-slate-200 px-6 py-12 text-center text-slate-500"
                      >
                        {parsed.rows.length === 0
                          ? 'Tidak ada baris nilai yang terbaca pada tab ini. Coba pilih tab SUM di atas atau centang "Tampilkan baris kosong".'
                          : 'Tidak ada data yang cocok dengan kata kunci pencarian.'}
                      </td>
                    </tr>
                  ) : (
                    rawViewData.rows.map((row, rIdx) => {
                      const isOdd = rIdx % 2 === 1;
                      return (
                        <tr key={rIdx} className="group">
                          {rawViewData.headers.map((_, colIdx) => {
                            const val = row[colIdx] ?? '';
                            const isNumeric = rawViewData.numericCols.has(colIdx);
                            const isNo = colIdx === rawViewData.noColIdx;
                            const isName = colIdx === rawViewData.nameColIdx;
                            const isFinal = colIdx === rawViewData.finalColIdx;
                            const isLastCol = colIdx === rawViewData.headers.length - 1;
                            const numVal =
                              isNumeric && val !== '' && val !== '-' && val !== '—'
                                ? Number(val.replace(',', '.'))
                                : NaN;
                            const isBelowKktp =
                              !Number.isNaN(numVal) && numVal > 0 && numVal < effectiveKktp;

                            const isStickyNo = isNo && colIdx === 0;
                            const isStickyName =
                              isName &&
                              (colIdx === 0 || (colIdx === 1 && rawViewData.noColIdx === 0));

                            const stickyClass = isStickyNo
                              ? 'sticky left-0 z-10 w-[56px] min-w-[56px]'
                              : isStickyName
                              ? `sticky ${
                                  rawViewData.noColIdx === 0 ? 'left-[56px]' : 'left-0'
                                } z-10 min-w-[230px] shadow-[2px_0_5px_-2px_rgba(15,23,42,0.06)]`
                              : '';

                            const cellBg =
                              isNo || isName
                                ? isOdd
                                  ? 'bg-[#F8EFE8] group-hover:bg-teal-50/70'
                                  : 'bg-[#FDF7F2] group-hover:bg-teal-50/70'
                                : isFinal
                                ? isOdd
                                  ? 'bg-slate-100/90 group-hover:bg-teal-50/50'
                                  : 'bg-slate-50/80 group-hover:bg-teal-50/50'
                                : isOdd
                                ? 'bg-slate-50/50 group-hover:bg-teal-50/40'
                                : 'bg-white group-hover:bg-teal-50/40';

                            return (
                              <td
                                key={colIdx}
                                title={isBelowKktp ? `Di bawah KKTP (${effectiveKktp})` : undefined}
                                className={`${stickyClass} ${cellBg} border-b border-slate-200 ${
                                  !isLastCol ? 'border-r border-r-slate-200' : ''
                                } px-3 py-2.5 transition-colors ${
                                  isNo || isNumeric || isFinal
                                    ? 'text-center font-tabular whitespace-nowrap'
                                    : isName
                                    ? 'text-left font-medium text-slate-900'
                                    : 'text-center text-slate-800'
                                } ${isFinal ? 'font-bold' : ''} ${
                                  isBelowKktp
                                    ? 'text-amber-700 font-semibold'
                                    : isFinal
                                    ? 'text-slate-950'
                                    : 'text-slate-800'
                                }`}
                              >
                                {val}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-2.5 text-[11px] text-slate-500">
              <span>
                {parsed.hasTpDescriptionRow
                  ? 'Arahkan kursor ke deskripsi TP di header untuk melihat teks lengkap. '
                  : ''}
                Nilai berwarna <strong className="text-amber-700">oranye</strong> menandakan di bawah KKTP ({effectiveKktp}).
              </span>
              <span className="font-tabular font-medium text-slate-600">
                Menampilkan {rawViewData.rows.length} dari {parsed.rows.length} siswa
              </span>
            </div>
          </>
        )}
        </section>
      </div>
    </div>
  );
};
