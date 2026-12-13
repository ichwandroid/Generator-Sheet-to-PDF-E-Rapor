import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { EducationLevel, SheetSourceInfo } from '../types/rapor';
import { fetchPrivateSheetValues } from '../services/googleSheets';
import { getAccessToken } from '../services/googleAuth';
import {
  autoDetectTpColumns,
  buildEraporTpCsv,
  buildEraporTpFilename,
  DATA_SEKOLAH_SOURCE_VALUE,
  DataSekolahMetadata,
  downloadEraporTpCsv,
  extractTpRowsFromSheet,
  findDataSekolahTabTitle,
  inferFaseFromTingkat,
  parseDataSekolahMetadata,
  parseTpSheetMatrix,
  SAMPLE_TP_HEADERS,
  SAMPLE_TP_ROWS,
  TpColumnSelection,
  TpExportConfig,
  TpRowItem,
  truncateTpToLimit,
} from '../utils/tpExporter';

interface TpExporterPanelProps {
  mainSheetSource: SheetSourceInfo | null;
  defaultJenjang: EducationLevel;
  hasToken: boolean;
  onSignIn: () => void;
  onGoToSheetTab: () => void;
}

function buildInitialState(mainSheetSource: SheetSourceInfo | null): {
  source: SheetSourceInfo;
  metadata: {
    mataPelajaran: string;
    semester: string;
    tingkat: string;
    fase: string;
    jenjang: EducationLevel | '';
  };
} {
  if (mainSheetSource && mainSheetSource.loadedVia !== 'sample') {
    if (mainSheetSource.rawMatrix && mainSheetSource.rawMatrix.length > 0) {
      const parsed = parseTpSheetMatrix(mainSheetSource.rawMatrix);
      if (parsed.headers.length > 0) {
        return {
          source: {
            ...mainSheetSource,
            headers: parsed.headers,
            rows: parsed.rows,
          },
          metadata: parsed.metadata,
        };
      }
    }
    return {
      source: mainSheetSource,
      metadata: { mataPelajaran: '', semester: '', tingkat: '', fase: '', jenjang: '' },
    };
  }
  return {
    source: {
      url: '',
      spreadsheetId: 'sample-tp',
      spreadsheetTitle: 'Data Contoh Tujuan Pembelajaran (PAI)',
      tabs: [{ sheetId: 0, title: 'TP PAI' }],
      activeTabTitle: 'TP PAI',
      headers: SAMPLE_TP_HEADERS,
      rows: SAMPLE_TP_ROWS,
      loadedVia: 'sample',
      lastSyncedAt: new Date().toLocaleTimeString('id-ID'),
    },
    metadata: { mataPelajaran: '', semester: '', tingkat: '', fase: '', jenjang: '' },
  };
}

export const TpExporterPanel: React.FC<TpExporterPanelProps> = ({
  mainSheetSource,
  defaultJenjang,
  hasToken,
  onSignIn,
  onGoToSheetTab,
}) => {
  const [initialState] = useState(() => buildInitialState(mainSheetSource));
  const [tpSource, setTpSource] = useState<SheetSourceInfo>(initialState.source);

  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSekolah, setIsLoadingSekolah] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sekolahErrorMsg, setSekolahErrorMsg] = useState<string | null>(null);
  const [dataSekolahInfo, setDataSekolahInfo] = useState<{
    spreadsheetId: string;
    tabTitle: string;
    meta: DataSekolahMetadata;
  } | null>(null);
  const [showMultiColPicker, setShowMultiColPicker] = useState(false);
  const [showRawCsvPreview, setShowRawCsvPreview] = useState(false);
  const [downloadSuccessMsg, setDownloadSuccessMsg] = useState<string | null>(null);

  const [columnSelection, setColumnSelection] = useState<TpColumnSelection>(() =>
    autoDetectTpColumns(initialState.source.headers)
  );
  const lastFetchedSekolahKeyRef = useRef<string>('');
  const lastAutoTpKeyRef = useRef<string>('');
  const dataSekolahInfoRef = useRef(dataSekolahInfo);
  dataSekolahInfoRef.current = dataSekolahInfo;

  const [config, setConfig] = useState<TpExportConfig>(() => {
    const metaMapel = initialState.metadata.mataPelajaran;
    const subjectName = metaMapel || 'Pendidikan Agama Islam dan Budi Pekerti';
    const isPai = subjectName.toLowerCase().includes('agama islam');
    const tingkat = initialState.metadata.tingkat || '1';
    const fase = initialState.metadata.fase || inferFaseFromTingkat(tingkat) || 'A';
    return {
      subjectName,
      subjectCode: isPai ? '100011070' : '',
      jenjang: initialState.metadata.jenjang || defaultJenjang || 'SD',
      defaultTingkat: tingkat,
      defaultFase: fase,
      defaultSemester: initialState.metadata.semester || '1',
      padTo100Rows: true,
      stripRaporBoilerplate: false,
      splitMultiline: true,
      splitVerbClauses: true,
      deduplicate: true,
    };
  });

  const [tpRows, setTpRows] = useState<TpRowItem[]>(() =>
    extractTpRowsFromSheet(tpSource.headers, tpSource.rows, columnSelection, {
      defaultTingkat: config.defaultTingkat,
      defaultFase: config.defaultFase,
      defaultSemester: config.defaultSemester,
      stripRaporBoilerplate: config.stripRaporBoilerplate,
      splitMultiline: config.splitMultiline,
      splitVerbClauses: config.splitVerbClauses,
      deduplicate: config.deduplicate,
    })
  );

  const fetchDataSekolahFromSheet = useCallback(
    async (source: SheetSourceInfo, tabTitle: string, forceApplySelection = true) => {
      const token = getAccessToken();
      if (!token) {
        setSekolahErrorMsg(
          `Tab "${tabTitle}" membutuhkan akses akun Google untuk membaca Tingkat dan Fase.`
        );
        return;
      }
      setIsLoadingSekolah(true);
      setSekolahErrorMsg(null);
      try {
        const { rawMatrix } = await fetchPrivateSheetValues(
          source.spreadsheetId,
          tabTitle,
          token
        );
        const meta = parseDataSekolahMetadata(rawMatrix);
        const nextInfo = {
          spreadsheetId: source.spreadsheetId,
          tabTitle,
          meta,
        };
        dataSekolahInfoRef.current = nextInfo;
        setDataSekolahInfo(nextInfo);

        setConfig((prev) => {
          const nextTingkat = meta.tingkat || prev.defaultTingkat;
          const nextFase =
            meta.fase ||
            (meta.tingkat ? inferFaseFromTingkat(meta.tingkat) : '') ||
            prev.defaultFase;
          return {
            ...prev,
            defaultTingkat: nextTingkat,
            defaultFase: nextFase,
            defaultSemester: meta.semester || prev.defaultSemester,
            jenjang: meta.jenjang || prev.jenjang,
          };
        });

        if (forceApplySelection) {
          setColumnSelection((prev) => ({
            ...prev,
            tingkatColumn: meta.tingkat ? DATA_SEKOLAH_SOURCE_VALUE : prev.tingkatColumn,
            faseColumn:
              meta.fase || meta.tingkat ? DATA_SEKOLAH_SOURCE_VALUE : prev.faseColumn,
          }));
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'TOKEN_EXPIRED') {
          setSekolahErrorMsg(
            'Sesi akses Google telah berakhir. Klik "Masuk dengan Google" untuk membaca Data Sekolah.'
          );
        } else {
          setSekolahErrorMsg(
            err instanceof Error ? err.message : `Gagal membaca tab "${tabTitle}".`
          );
        }
      } finally {
        setIsLoadingSekolah(false);
      }
    },
    []
  );

  const dataSekolahTabTitle = useMemo(
    () => findDataSekolahTabTitle(tpSource.tabs),
    [tpSource.tabs]
  );

  useEffect(() => {
    if (tpSource.loadedVia !== 'oauth') return;
    if (!dataSekolahTabTitle) return;
    if (!hasToken && !getAccessToken()) return;

    const fetchKey = `${tpSource.spreadsheetId}:${dataSekolahTabTitle}`;
    if (lastFetchedSekolahKeyRef.current === fetchKey) return;
    lastFetchedSekolahKeyRef.current = fetchKey;

    void fetchDataSekolahFromSheet(tpSource, dataSekolahTabTitle, true);
  }, [tpSource, dataSekolahTabTitle, hasToken, fetchDataSekolahFromSheet]);

  const applyNewTpTable = (info: Omit<SheetSourceInfo, 'lastSyncedAt'>) => {
    const parsed =
      info.rawMatrix && info.rawMatrix.length > 0
        ? parseTpSheetMatrix(info.rawMatrix)
        : {
            headers: info.headers,
            rows: info.rows,
            metadata: { mataPelajaran: '', semester: '', tingkat: '', fase: '', jenjang: '' as const },
          };

    const effectiveHeaders = parsed.headers.length > 0 ? parsed.headers : info.headers;
    const effectiveRows = parsed.headers.length > 0 ? parsed.rows : info.rows;

    const nextSource: SheetSourceInfo = {
      ...info,
      headers: effectiveHeaders,
      rows: effectiveRows,
      lastSyncedAt: new Date().toLocaleTimeString('id-ID'),
    };
    const detected = autoDetectTpColumns(effectiveHeaders);

    const curSekolahInfo = dataSekolahInfoRef.current;
    const activeSekolahMeta =
      curSekolahInfo && curSekolahInfo.spreadsheetId === info.spreadsheetId
        ? curSekolahInfo.meta
        : null;

    if (activeSekolahMeta?.tingkat) {
      detected.tingkatColumn = DATA_SEKOLAH_SOURCE_VALUE;
    }
    if (activeSekolahMeta?.fase || activeSekolahMeta?.tingkat) {
      detected.faseColumn = DATA_SEKOLAH_SOURCE_VALUE;
    }

    const looksLikeRaporDesc = detected.tpColumns.some((col) => {
      const lower = col.toLowerCase();
      return lower.startsWith('max') || lower.startsWith('min') || lower.includes('capaian');
    });

    let detectedMapelName = parsed.metadata.mataPelajaran;
    if (!detectedMapelName && detected.mapelColumn) {
      const colIdx = effectiveHeaders.indexOf(detected.mapelColumn);
      if (colIdx !== -1) {
        const firstVal = effectiveRows.map((r) => String(r[colIdx] ?? '').trim()).find(Boolean);
        if (firstVal) detectedMapelName = firstVal;
      }
    }

    const nextSubjectName = detectedMapelName || config.subjectName;
    const isPai = nextSubjectName.toLowerCase().includes('agama islam');
    const nextTingkat =
      activeSekolahMeta?.tingkat || parsed.metadata.tingkat || config.defaultTingkat;
    const nextFase =
      activeSekolahMeta?.fase ||
      parsed.metadata.fase ||
      (nextTingkat ? inferFaseFromTingkat(nextTingkat) : config.defaultFase);
    const nextSemester =
      activeSekolahMeta?.semester || parsed.metadata.semester || config.defaultSemester;
    const nextJenjang =
      activeSekolahMeta?.jenjang || parsed.metadata.jenjang || config.jenjang;

    const nextConfig: TpExportConfig = {
      ...config,
      subjectName: nextSubjectName,
      subjectCode: isPai
        ? config.subjectCode || '100011070'
        : detectedMapelName
        ? ''
        : config.subjectCode,
      jenjang: nextJenjang,
      defaultTingkat: nextTingkat,
      defaultFase: nextFase,
      defaultSemester: nextSemester,
      stripRaporBoilerplate: looksLikeRaporDesc,
    };

    setTpSource(nextSource);
    setColumnSelection(detected);
    setConfig(nextConfig);
    setErrorMsg(null);
    setDownloadSuccessMsg(null);
  };

  useEffect(() => {
    const extracted = extractTpRowsFromSheet(tpSource.headers, tpSource.rows, columnSelection, {
      defaultTingkat: config.defaultTingkat,
      defaultFase: config.defaultFase,
      defaultSemester: config.defaultSemester,
      stripRaporBoilerplate: config.stripRaporBoilerplate,
      splitMultiline: config.splitMultiline,
      splitVerbClauses: config.splitVerbClauses,
      deduplicate: config.deduplicate,
    });
    setTpRows(extracted);
  }, [
    tpSource,
    columnSelection,
    config.defaultTingkat,
    config.defaultFase,
    config.defaultSemester,
    config.stripRaporBoilerplate,
    config.splitMultiline,
    config.splitVerbClauses,
    config.deduplicate,
  ]);

  const tpPrefixedTabs = useMemo(
    () => tpSource.tabs.filter((tab) => tab.title.trim().toLowerCase().startsWith('tp')),
    [tpSource.tabs]
  );

  const visibleTpTabs = useMemo(
    () => (tpPrefixedTabs.length > 0 ? tpPrefixedTabs : tpSource.tabs),
    [tpPrefixedTabs, tpSource.tabs]
  );

  const handleSelectTab = useCallback(
    async (tabTitle: string, sourceOverride?: SheetSourceInfo) => {
      const base = sourceOverride || tpSource;
      const token = getAccessToken();
      if (!token) {
        setErrorMsg('Masuk dengan Google di menu Sumber Sheet terlebih dahulu untuk berpindah tab.');
        return;
      }
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const { headers, rows, rawMatrix } = await fetchPrivateSheetValues(
          base.spreadsheetId,
          tabTitle,
          token
        );
        if (rawMatrix.length === 0 && headers.length === 0) {
          setErrorMsg(`Tab "${tabTitle}" kosong.`);
          return;
        }
        applyNewTpTable({
          ...base,
          activeTabTitle: tabTitle,
          headers,
          rows,
          rawMatrix,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca tab.');
      } finally {
        setIsLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tpSource]
  );

  useEffect(() => {
    if (tpSource.loadedVia !== 'oauth') return;
    if (tpPrefixedTabs.length === 0) return;
    if (!hasToken && !getAccessToken()) return;
    if (tpSource.activeTabTitle.trim().toLowerCase().startsWith('tp')) return;

    const autoKey = `${tpSource.spreadsheetId}:${tpPrefixedTabs[0].title}`;
    if (lastAutoTpKeyRef.current === autoKey) return;
    lastAutoTpKeyRef.current = autoKey;

    void handleSelectTab(tpPrefixedTabs[0].title, tpSource);
  }, [tpSource, tpPrefixedTabs, hasToken, handleSelectTab]);

  const handleLoadSampleTp = () => {
    lastFetchedSekolahKeyRef.current = '';
    lastAutoTpKeyRef.current = '';
    setDataSekolahInfo(null);
    setSekolahErrorMsg(null);
    applyNewTpTable({
      url: '',
      spreadsheetId: 'sample-tp',
      spreadsheetTitle: 'Data Contoh Tujuan Pembelajaran (PAI)',
      tabs: [{ sheetId: 0, title: 'TP PAI' }],
      activeTabTitle: 'TP PAI',
      headers: SAMPLE_TP_HEADERS,
      rows: SAMPLE_TP_ROWS,
      rawMatrix: undefined,
      loadedVia: 'sample',
    });
  };

  const handleResetToMainSheet = () => {
    if (!mainSheetSource) return;
    lastFetchedSekolahKeyRef.current = '';
    lastAutoTpKeyRef.current = '';
    setSekolahErrorMsg(null);
    applyNewTpTable(mainSheetSource);
  };

  const handleApplyDataSekolah = () => {
    if (!dataSekolahTabTitle) return;
    void fetchDataSekolahFromSheet(tpSource, dataSekolahTabTitle, true);
  };

  const handleToggleExtraTpColumn = (col: string) => {
    setColumnSelection((prev) => {
      const exists = prev.tpColumns.includes(col);
      const nextCols = exists
        ? prev.tpColumns.filter((c) => c !== col)
        : [...prev.tpColumns, col];
      return { ...prev, tpColumns: nextCols };
    });
  };

  const handleUpdateRow = (id: string, patch: Partial<TpRowItem>) => {
    setTpRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, ...patch };
        if (patch.tingkat !== undefined && !row.fase) {
          next.fase = inferFaseFromTingkat(patch.tingkat);
        }
        return next;
      })
    );
  };

  const handleAddRow = () => {
    setTpRows((prev) => [
      ...prev,
      {
        id: `tp_manual_${Date.now()}`,
        tingkat: config.defaultTingkat || '1',
        fase: config.defaultFase || inferFaseFromTingkat(config.defaultTingkat) || 'A',
        semester: config.defaultSemester || '1',
        tujuanPembelajaran: '',
      },
    ]);
  };

  const handleDeleteRow = (id: string) => {
    setTpRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleAutoTruncateAll = () => {
    setTpRows((prev) =>
      prev.map((r) => ({
        ...r,
        tujuanPembelajaran: truncateTpToLimit(r.tujuanPembelajaran, 100),
      }))
    );
  };

  const handleExportCsv = () => {
    downloadEraporTpCsv(tpRows, config);
    setDownloadSuccessMsg(
      `Berhasil mengunduh ${buildEraporTpFilename(config.subjectName)} (${filledRowCount} TP).`
    );
  };

  const filledRowCount = useMemo(
    () => tpRows.filter((r) => r.tujuanPembelajaran.trim() !== '').length,
    [tpRows]
  );

  const overLimitCount = useMemo(
    () => tpRows.filter((r) => r.tujuanPembelajaran.trim().length > 100).length,
    [tpRows]
  );

  const rawCsvSnippet = useMemo(() => {
    const full = buildEraporTpCsv(tpRows, config);
    return full.split('\r\n').slice(0, 10).join('\n');
  }, [tpRows, config]);

  const hasLiveMainSheet = Boolean(mainSheetSource && mainSheetSource.loadedVia !== 'sample');

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Column: Settings & Pemetaan Kolom */}
      <div className="xl:col-span-5 space-y-6">
        {/* Card 1: Sumber Sheet Terhubung */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Ekspor Tujuan Pembelajaran (e-Rapor)
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Mengambil data Tujuan Pembelajaran langsung dari link Google Sheet atau file CSV di menu{' '}
              <strong className="font-semibold text-slate-800">Sumber Sheet</strong> untuk diekspor ke CSV format e-Rapor.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tpSource.loadedVia === 'sample' && hasLiveMainSheet && (
              <button
                type="button"
                onClick={handleResetToMainSheet}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100/70 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Pakai Sumber Sheet</span>
              </button>
            )}
            {tpSource.loadedVia !== 'sample' && (
              <button
                type="button"
                onClick={handleLoadSampleTp}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                <span>Muat Contoh Data TP</span>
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

          <div className="border-t border-slate-100 pt-3.5 space-y-1.5 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-teal-700" />
              <span>
                Sumber:{' '}
                <strong className="font-semibold text-slate-800">{tpSource.spreadsheetTitle}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Tab: <strong className="font-medium text-slate-700">{tpSource.activeTabTitle}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-tabular font-semibold text-teal-700">{filledRowCount} TP terdeteksi</span>
            </div>
            {!hasLiveMainSheet && (
              <p className="text-[11px] text-slate-500">
                Sedang memakai data contoh. Tempel link Google Sheet di menu Sumber Sheet untuk memakai data Anda.
              </p>
            )}
          </div>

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

          {tpSource.tabs.length > 1 && (
            <div className="border-t border-slate-100 pt-3.5 space-y-2">
              <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                {isLoading && <RefreshCw className="h-3.5 w-3.5 animate-spin text-teal-700" />}
                <span>Pilih Tab Sheet:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {visibleTpTabs.map((tab) => {
                  const active = tab.title === tpSource.activeTabTitle;
                  return (
                    <button
                      key={tab.sheetId}
                      type="button"
                      disabled={isLoading}
                      onClick={() => handleSelectTab(tab.title)}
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

        {/* Card 2: Pengaturan Format e-Rapor & Pemetaan Kolom */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3 space-y-2.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Identitas Template e-Rapor & Pemetaan Kolom
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Menyesuaikan judul baris 1, kode mata pelajaran pada baris 2, dan kolom sumber Tujuan Pembelajaran.
              </p>
            </div>
            {dataSekolahTabTitle && (
              <div className="flex flex-wrap items-center gap-2">
                {dataSekolahInfo && dataSekolahInfo.spreadsheetId === tpSource.spreadsheetId && (
                  <span className="inline-flex items-center rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-teal-800">
                    Sheet {dataSekolahInfo.tabTitle}: Tingkat{' '}
                    <strong className="mx-1">{dataSekolahInfo.meta.tingkat || '—'}</strong> · Fase{' '}
                    <strong className="ml-1">{dataSekolahInfo.meta.fase || '—'}</strong>
                  </span>
                )}
                <button
                  type="button"
                  disabled={isLoadingSekolah}
                  onClick={handleApplyDataSekolah}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoadingSekolah ? 'animate-spin text-teal-700' : 'text-teal-700'}`}
                  />
                  <span>
                    {columnSelection.tingkatColumn === DATA_SEKOLAH_SOURCE_VALUE &&
                    columnSelection.faseColumn === DATA_SEKOLAH_SOURCE_VALUE
                      ? `Muat Ulang ${dataSekolahTabTitle}`
                      : `Ambil Tingkat & Fase dari ${dataSekolahTabTitle}`}
                  </span>
                </button>
              </div>
            )}
          </div>

          {sekolahErrorMsg && (
            <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <span>{sekolahErrorMsg}</span>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nama Mata Pelajaran (Baris 1 CSV)
              </label>
              <input
                type="text"
                value={config.subjectName}
                onChange={(e) => setConfig({ ...config, subjectName: e.target.value })}
                placeholder="Contoh: Pendidikan Pancasila"
                className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Kode Mapel e-Rapor (Baris 2 Kolom C)
              </label>
              <input
                type="text"
                value={config.subjectCode}
                onChange={(e) => setConfig({ ...config, subjectCode: e.target.value })}
                placeholder="Isi kode template e-Rapor"
                className="h-9 w-full rounded-lg border border-slate-300 px-3 font-tabular text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Jenjang (Baris 1 & Baris 2 Kolom D)
              </label>
              <select
                value={config.jenjang}
                onChange={(e) => setConfig({ ...config, jenjang: e.target.value as EducationLevel })}
                className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
              >
                <option value="SD">SD</option>
                <option value="SMP">SMP</option>
                <option value="SMA">SMA</option>
                <option value="SMK">SMK</option>
              </select>
            </div>
          </div>

          {/* Column Mapping Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Kolom Utama Tujuan Pembelajaran
              </label>
              <select
                value={columnSelection.tpColumns[0] || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setColumnSelection((prev) => ({
                    ...prev,
                    tpColumns: val
                      ? [val, ...prev.tpColumns.slice(1).filter((c) => c !== val)]
                      : prev.tpColumns.slice(1),
                  }));
                }}
                className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
              >
                <option value="">-- Pilih kolom TP --</option>
                {tpSource.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Kolom Tingkat / Kelas
              </label>
              <div className="flex gap-1.5">
                <select
                  value={columnSelection.tingkatColumn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setColumnSelection((prev) => ({ ...prev, tingkatColumn: val }));
                    if (
                      val === DATA_SEKOLAH_SOURCE_VALUE &&
                      dataSekolahInfo &&
                      dataSekolahInfo.meta.tingkat
                    ) {
                      setConfig((prev) => ({
                        ...prev,
                        defaultTingkat: dataSekolahInfo.meta.tingkat,
                      }));
                    }
                  }}
                  className="select-field h-9 flex-1 min-w-0 rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
                >
                  {(dataSekolahTabTitle || dataSekolahInfo) && (
                    <option value={DATA_SEKOLAH_SOURCE_VALUE}>
                      Sheet {dataSekolahInfo?.tabTitle || dataSekolahTabTitle} (Tingkat{' '}
                      {dataSekolahInfo?.meta.tingkat || config.defaultTingkat})
                    </option>
                  )}
                  <option value="">Default ({config.defaultTingkat})</option>
                  {tpSource.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                {(!columnSelection.tingkatColumn ||
                  columnSelection.tingkatColumn === DATA_SEKOLAH_SOURCE_VALUE) && (
                  <input
                    type="text"
                    value={config.defaultTingkat}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        defaultTingkat: e.target.value,
                        defaultFase: inferFaseFromTingkat(e.target.value) || config.defaultFase,
                      })
                    }
                    title="Nilai Tingkat"
                    className="h-9 w-11 shrink-0 rounded-lg border border-slate-300 px-1.5 text-center font-tabular text-xs text-slate-900"
                  />
                )}
              </div>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-600 mb-1">Kolom Fase</label>
              <div className="flex gap-1.5">
                <select
                  value={columnSelection.faseColumn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setColumnSelection((prev) => ({ ...prev, faseColumn: val }));
                    if (
                      val === DATA_SEKOLAH_SOURCE_VALUE &&
                      dataSekolahInfo &&
                      dataSekolahInfo.meta.fase
                    ) {
                      setConfig((prev) => ({
                        ...prev,
                        defaultFase: dataSekolahInfo.meta.fase,
                      }));
                    }
                  }}
                  className="select-field h-9 flex-1 min-w-0 rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
                >
                  {(dataSekolahTabTitle || dataSekolahInfo) && (
                    <option value={DATA_SEKOLAH_SOURCE_VALUE}>
                      Sheet {dataSekolahInfo?.tabTitle || dataSekolahTabTitle} (Fase{' '}
                      {dataSekolahInfo?.meta.fase || config.defaultFase})
                    </option>
                  )}
                  <option value="">Otomatis / Default ({config.defaultFase})</option>
                  {tpSource.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                {(!columnSelection.faseColumn ||
                  columnSelection.faseColumn === DATA_SEKOLAH_SOURCE_VALUE) && (
                  <select
                    value={config.defaultFase}
                    onChange={(e) => setConfig({ ...config, defaultFase: e.target.value })}
                    className="select-field h-9 w-14 shrink-0 rounded-lg border border-slate-300 pl-2 pr-6 text-xs text-slate-900"
                  >
                    {['A', 'B', 'C', 'D', 'E', 'F'].map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-600 mb-1">Kolom Semester</label>
              <div className="flex gap-1.5">
                <select
                  value={columnSelection.semesterColumn}
                  onChange={(e) =>
                    setColumnSelection((prev) => ({ ...prev, semesterColumn: e.target.value }))
                  }
                  className="select-field h-9 flex-1 min-w-0 rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
                >
                  <option value="">Default ({config.defaultSemester})</option>
                  {tpSource.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                {!columnSelection.semesterColumn && (
                  <select
                    value={config.defaultSemester}
                    onChange={(e) => setConfig({ ...config, defaultSemester: e.target.value })}
                    className="select-field h-9 w-14 shrink-0 rounded-lg border border-slate-300 pl-2 pr-6 text-xs text-slate-900"
                  >
                    <option value="1">1</option>
                    <option value="2">2</option>
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Multi-column TP selector toggle */}
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setShowMultiColPicker((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
            >
              {showMultiColPicker ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>
                Pilih beberapa kolom TP sekaligus ({columnSelection.tpColumns.length} kolom aktif)
              </span>
            </button>

            {showMultiColPicker && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {tpSource.headers.map((h) => {
                  const checked = columnSelection.tpColumns.includes(h);
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => handleToggleExtraTpColumn(h)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                        checked
                          ? 'border-teal-700 bg-teal-50 font-medium text-teal-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                      <span>{h}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Processing Options */}
          <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.padTo100Rows}
                onChange={(e) => setConfig({ ...config, padTo100Rows: e.target.checked })}
                className="rounded border-slate-300 accent-teal-700"
              />
              <span>Lengkapi nomor 1–100 sesuai template e-Rapor</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.splitVerbClauses}
                onChange={(e) => setConfig({ ...config, splitVerbClauses: e.target.checked })}
                className="rounded border-slate-300 accent-teal-700"
              />
              <span>Pecah kalimat panjang ATP menjadi poin TP per kata kerja</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.splitMultiline}
                onChange={(e) => setConfig({ ...config, splitMultiline: e.target.checked })}
                className="rounded border-slate-300 accent-teal-700"
              />
              <span>Pisahkan baris baru / titik koma</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.deduplicate}
                onChange={(e) => setConfig({ ...config, deduplicate: e.target.checked })}
                className="rounded border-slate-300 accent-teal-700"
              />
              <span>Hapus TP duplikat</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.stripRaporBoilerplate}
                onChange={(e) => setConfig({ ...config, stripRaporBoilerplate: e.target.checked })}
                className="rounded border-slate-300 accent-teal-700"
              />
              <span>Bersihkan kalimat pengantar rapor</span>
            </label>
          </div>
        </section>
      </div>

      {/* Right Column: Pratinjau & Editor Tabel Export TP */}
      <div className="xl:col-span-7 xl:sticky xl:top-20">
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Hasil & Sunting Tujuan Pembelajaran ({filledRowCount} baris terisi)
              </h2>
              <p className="text-xs text-slate-500">
                Format e-Rapor: NO, TINGKAT, FASE, SEMESTER, TUJUAN PEMBELAJARAN (Maks. 100 Karakter).
                {overLimitCount > 0 && (
                  <span className="ml-1.5 font-semibold text-amber-700">
                    · {overLimitCount} baris melebihi 100 karakter.
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {overLimitCount > 0 && (
                <button
                  type="button"
                  onClick={handleAutoTruncateAll}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                >
                  <Scissors className="h-3.5 w-3.5" />
                  <span>Potong ≤ 100 Karakter</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Baris</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Unduh CSV Format e-Rapor</span>
              </button>
            </div>
          </div>

          {downloadSuccessMsg && (
            <div className="border-b border-teal-200 bg-teal-50/70 px-5 py-2.5 text-xs font-medium text-teal-800">
              {downloadSuccessMsg}
            </div>
          )}

          <div className="overflow-auto max-h-[calc(100vh-250px)]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
                <tr>
                  <th className="py-2.5 pl-4 pr-2 w-10 font-semibold">NO</th>
                  <th className="py-2.5 px-2 w-16 font-semibold text-center">TINGKAT</th>
                  <th className="py-2.5 px-2 w-14 font-semibold text-center">FASE</th>
                  <th className="py-2.5 px-2 w-20 font-semibold text-center">SEMESTER</th>
                  <th className="py-2.5 px-2 font-semibold">
                    TUJUAN PEMBELAJARAN (Maks. 100 Karakter)
                  </th>
                  <th className="py-2.5 px-2 w-20 text-right font-semibold">KARAKTER</th>
                  <th className="py-2.5 pl-2 pr-4 w-12 text-right font-semibold">HAPUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tpRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-slate-500">
                      Belum ada Tujuan Pembelajaran yang terbaca. Pilih tab atau kolom Tujuan Pembelajaran di sebelah kiri, atau klik Tambah Baris.
                    </td>
                  </tr>
                ) : (
                  tpRows.map((row, idx) => {
                    const len = row.tujuanPembelajaran.trim().length;
                    const isOver = len > 100;
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="py-2 pl-4 pr-2 font-tabular text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={row.tingkat}
                            onChange={(e) => handleUpdateRow(row.id, { tingkat: e.target.value })}
                            className="h-8 w-full rounded border border-slate-300 px-1.5 text-center font-tabular text-xs text-slate-900"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={row.fase}
                            onChange={(e) => handleUpdateRow(row.id, { fase: e.target.value.toUpperCase() })}
                            className="h-8 w-full rounded border border-slate-300 px-1.5 text-center text-xs text-slate-900"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={row.semester}
                            onChange={(e) => handleUpdateRow(row.id, { semester: e.target.value })}
                            className="h-8 w-full rounded border border-slate-300 px-1.5 text-center font-tabular text-xs text-slate-900"
                          />
                        </td>
                        <td className="py-2 px-2 min-w-[230px]">
                          <input
                            type="text"
                            value={row.tujuanPembelajaran}
                            onChange={(e) =>
                              handleUpdateRow(row.id, { tujuanPembelajaran: e.target.value })
                            }
                            placeholder="Tulis Tujuan Pembelajaran..."
                            className={`h-8 w-full rounded border px-2.5 text-xs text-slate-900 focus:outline-none ${
                              isOver
                                ? 'border-amber-400 bg-amber-50/50 focus:border-amber-600'
                                : 'border-slate-300 focus:border-teal-700'
                            }`}
                          />
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-tabular text-xs whitespace-nowrap ${
                            isOver ? 'font-semibold text-amber-700' : 'text-slate-500'
                          }`}
                        >
                          {len}/100
                        </td>
                        <td className="py-2 pl-2 pr-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            title="Hapus baris"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Raw CSV Preview Footer */}
          <div className="border-t border-slate-200 bg-slate-50/60 px-5 py-3">
            <button
              type="button"
              onClick={() => setShowRawCsvPreview((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {showRawCsvPreview ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>Lihat Pratinjau Struktur File CSV ({buildEraporTpFilename(config.subjectName)})</span>
            </button>

            {showRawCsvPreview && (
              <pre className="mt-2.5 overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 font-tabular text-[11px] leading-relaxed text-slate-700">
                {rawCsvSnippet}
              </pre>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
