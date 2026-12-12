import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { ChevronLeft, ChevronRight, Download, Printer, ZoomIn, ZoomOut } from 'lucide-react';
import {
  ColumnMapping,
  DigitalSignatures,
  ReportTemplateSettings,
  SchoolIdentity,
  SheetSourceInfo,
  StudentReportData,
} from './types/rapor';
import {
  DEFAULT_SCHOOL_IDENTITY,
  DEFAULT_SIGNATURES,
  DEFAULT_TEMPLATE_SETTINGS,
} from './utils/defaults';
import { getAccessToken, googleSignIn, initAuth, logoutGoogle } from './services/googleAuth';
import {
  downloadTemplateCsv,
  fetchPrivateSheetValues,
  fetchPrivateSpreadsheetMetadata,
  fetchPublicSheetCsv,
  parseGoogleSheetUrl,
  parseUploadedCsvFile,
  SAMPLE_HEADERS,
  SAMPLE_ROWS,
} from './services/googleSheets';
import { autoDetectColumnMapping, buildStudentsFromSheet } from './utils/kurikulumMerdekaMapper';
import {
  exportBulkZipPdfs,
  exportCombinedBulkPdf,
  exportSingleStudentPdf,
} from './utils/pdfExporter';
import { TopBar, WorkspaceTab } from './components/TopBar';
import { SheetImporter } from './components/SheetImporter';
import { StudentListPanel } from './components/StudentListPanel';
import { TemplateCustomizer } from './components/TemplateCustomizer';
import { SignatureManager } from './components/SignatureManager';
import { ReportCardDocument } from './components/ReportCardDocument';
import { BulkPrintModal } from './components/BulkPrintModal';
import { TpExporterPanel } from './components/TpExporterPanel';

const STORAGE_SCHOOL_KEY = 'raporkita_school_v2';
const STORAGE_TEMPLATE_KEY = 'raporkita_template_v2';
const STORAGE_SIGNATURES_KEY = 'raporkita_signatures_v2';

const PRESET_MIGRATED_FLAG = 'raporkita_preset_migrated_sdas_v1';

function loadSavedJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function loadSavedTemplate(): ReportTemplateSettings {
  const loaded = loadSavedJson<ReportTemplateSettings>(
    STORAGE_TEMPLATE_KEY,
    DEFAULT_TEMPLATE_SETTINGS
  );
  try {
    const rawPreset = loaded.preset as string;
    if (rawPreset === 'modern') {
      loaded.preset = 'sd_anak_saleh';
    }
    if (!localStorage.getItem(PRESET_MIGRATED_FLAG)) {
      if (loaded.preset === 'bskap') {
        loaded.preset = 'sd_anak_saleh';
      }
      localStorage.setItem(PRESET_MIGRATED_FLAG, '1');
    }
  } catch {
    // Ignore storage access errors
  }
  return loaded;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('sheet');

  // Auth State
  const [user, setUser] = useState<User | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  // Sheet Data & Mapping State
  const [sheetUrlInput, setSheetUrlInput] = useState('');
  const [sheetSource, setSheetSource] = useState<SheetSourceInfo | null>(() => ({
    url: '',
    spreadsheetId: 'sample',
    spreadsheetTitle: 'Data Contoh Kelas 6B (Kurikulum Merdeka)',
    tabs: [{ sheetId: 0, title: 'Kelas 6B' }],
    activeTabTitle: 'Kelas 6B',
    headers: SAMPLE_HEADERS,
    rows: SAMPLE_ROWS,
    loadedVia: 'sample',
    lastSyncedAt: new Date().toLocaleTimeString('id-ID'),
  }));
  const [mapping, setMapping] = useState<ColumnMapping | null>(() =>
    autoDetectColumnMapping(SAMPLE_HEADERS)
  );
  const [isSheetLoading, setIsSheetLoading] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [needsAuthPrompt, setNeedsAuthPrompt] = useState(false);

  // Template, School & Signatures State (Persisted locally for teacher convenience)
  const [school, setSchool] = useState<SchoolIdentity>(() =>
    loadSavedJson(STORAGE_SCHOOL_KEY, DEFAULT_SCHOOL_IDENTITY)
  );
  const [template, setTemplate] = useState<ReportTemplateSettings>(() =>
    loadSavedTemplate()
  );
  const [signatures, setSignatures] = useState<DigitalSignatures>(() =>
    loadSavedJson(STORAGE_SIGNATURES_KEY, DEFAULT_SIGNATURES)
  );

  // Student selection & inline overrides
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [noteOverrides, setNoteOverrides] = useState<Record<string, string>>({});
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
  const [previewZoom, setPreviewZoom] = useState<number>(0.68);

  // Export & Print state
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [isExportingBulk, setIsExportingBulk] = useState(false);
  const [isExportingSingleId, setIsExportingSingleId] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<{
    current: number;
    total: number;
    studentName: string;
  } | null>(null);
  const [exportStatusMsg, setExportStatusMsg] = useState<string | null>(null);
  const [renderBulkStaging, setRenderBulkStaging] = useState(false);
  const [singleExportStudent, setSingleExportStudent] = useState<StudentReportData | null>(null);
  const [previewDocHeightPx, setPreviewDocHeightPx] = useState<number>(1123);

  const singlePreviewDocRef = useRef<HTMLDivElement | null>(null);
  const singleStagingRef = useRef<HTMLDivElement | null>(null);
  const bulkStagingRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SCHOOL_KEY, JSON.stringify(school));
    } catch {
      // Ignore quota exceeded
    }
  }, [school]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TEMPLATE_KEY, JSON.stringify(template));
    } catch {
      // Ignore quota exceeded
    }
  }, [template]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SIGNATURES_KEY, JSON.stringify(signatures));
    } catch {
      // Ignore quota exceeded
    }
  }, [signatures]);

  useEffect(() => {
    const unsub = initAuth(
      (loggedUser) => {
        setUser(loggedUser);
        setHasToken(true);
      },
      (loggedUser) => {
        setUser(loggedUser);
        setHasToken(false);
      }
    );
    return () => unsub();
  }, []);

  // Derive student report cards dynamically from sheet + mapping + template settings
  const students: StudentReportData[] = useMemo(() => {
    if (!sheetSource || !mapping) return [];
    const built = buildStudentsFromSheet(sheetSource.headers, sheetSource.rows, mapping, {
      autoGenerateDescriptions: template.autoGenerateDescriptions,
      kkmThreshold: template.kkmThreshold,
    });
    return built.map((s) => ({
      ...s,
      selected: selectedIds[s.id] !== undefined ? selectedIds[s.id] : true,
      teacherNote: noteOverrides[s.id] !== undefined ? noteOverrides[s.id] : s.teacherNote,
    }));
  }, [
    sheetSource,
    mapping,
    template.autoGenerateDescriptions,
    template.kkmThreshold,
    selectedIds,
    noteOverrides,
  ]);

  const activeStudent = useMemo(() => {
    if (students.length === 0) return null;
    return students.find((s) => s.id === activePreviewId) || students[0];
  }, [students, activePreviewId]);

  const activeIndex = useMemo(() => {
    if (!activeStudent) return -1;
    return students.findIndex((s) => s.id === activeStudent.id);
  }, [students, activeStudent]);

  const selectedStudents = useMemo(() => students.filter((s) => s.selected), [students]);

  const applyNewSheetTable = (
    info: Omit<SheetSourceInfo, 'lastSyncedAt'>
  ) => {
    const detected = autoDetectColumnMapping(info.headers);
    setSheetSource({
      ...info,
      lastSyncedAt: new Date().toLocaleTimeString('id-ID'),
    });
    setMapping(detected);
    setSelectedIds({});
    setNoteOverrides({});
    setActivePreviewId(null);
    setSheetError(null);
    setNeedsAuthPrompt(false);
  };

  const handleSignIn = async () => {
    setIsAuthLoading(true);
    setSheetError(null);
    try {
      const { user: signedUser, accessToken } = await googleSignIn();
      setUser(signedUser);
      setHasToken(true);
      setNeedsAuthPrompt(false);
      // Jika sudah ada URL di input, otomatis proses setelah login
      if (sheetUrlInput.trim()) {
        await processGoogleSheetWithToken(sheetUrlInput, accessToken);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      setSheetError(msg);
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await logoutGoogle();
    setUser(null);
    setHasToken(false);
  };

  const processGoogleSheetWithToken = async (url: string, token: string) => {
    const parsed = parseGoogleSheetUrl(url);
    if (!parsed) {
      setSheetError('Link Google Sheets tidak valid. Pastikan berformat https://docs.google.com/spreadsheets/d/...');
      return;
    }

    setIsSheetLoading(true);
    setSheetError(null);
    try {
      const meta = await fetchPrivateSpreadsheetMetadata(parsed.spreadsheetId, token);
      const cetakTab = meta.tabs.find((t) => t.title.trim().toLowerCase() === 'cetak');
      let targetTab = cetakTab?.title || meta.tabs[0]?.title || 'Sheet1';
      if (parsed.gid) {
        const matchedTab = meta.tabs.find((t) => String(t.sheetId) === String(parsed.gid));
        if (matchedTab) targetTab = matchedTab.title;
      }
      const { headers, rows, rawMatrix } = await fetchPrivateSheetValues(
        parsed.spreadsheetId,
        targetTab,
        token
      );
      if (headers.length === 0 || rows.length === 0) {
        setSheetError(`Tab "${targetTab}" kosong atau tidak memiliki baris data siswa.`);
        return;
      }
      applyNewSheetTable({
        url,
        spreadsheetId: parsed.spreadsheetId,
        spreadsheetTitle: meta.title,
        tabs: meta.tabs,
        activeTabTitle: targetTab,
        headers,
        rows,
        rawMatrix,
        loadedVia: 'oauth',
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'TOKEN_EXPIRED') {
        setHasToken(false);
        setNeedsAuthPrompt(true);
        setSheetError('Sesi akses Google telah berakhir. Silakan klik Masuk dengan Google untuk memperbarui akses.');
      } else {
        setSheetError(err instanceof Error ? err.message : 'Gagal memproses Google Sheet.');
      }
    } finally {
      setIsSheetLoading(false);
    }
  };

  const handleProcessSheetUrl = async (url: string) => {
    const parsed = parseGoogleSheetUrl(url);
    if (!parsed) {
      setSheetError('Link Google Sheets tidak valid. Pastikan berformat https://docs.google.com/spreadsheets/d/...');
      return;
    }

    const token = getAccessToken();
    if (token) {
      await processGoogleSheetWithToken(url, token);
      return;
    }

    // Fallback: coba baca sebagai Google Sheet publik via server proxy
    setIsSheetLoading(true);
    setSheetError(null);
    setNeedsAuthPrompt(false);
    try {
      const result = await fetchPublicSheetCsv(url, parsed.gid);
      if (result.headers.length === 0 || result.rows.length === 0) {
        setSheetError('Spreadsheet tidak memiliki baris data yang bisa diproses.');
        return;
      }
      applyNewSheetTable({
        url,
        spreadsheetId: result.spreadsheetId,
        spreadsheetTitle: 'Google Sheet (Publik)',
        tabs: [{ sheetId: Number(result.gid) || 0, title: 'Sheet Utama' }],
        activeTabTitle: 'Sheet Utama',
        headers: result.headers,
        rows: result.rows,
        rawMatrix: result.rawMatrix,
        loadedVia: 'public',
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        setNeedsAuthPrompt(true);
        setSheetError(
          'Google Sheet ini bersifat privat. Klik "Sign in with Google" untuk membacanya secara otomatis.'
        );
      } else {
        setSheetError(err instanceof Error ? err.message : 'Gagal membaca Google Sheet.');
      }
    } finally {
      setIsSheetLoading(false);
    }
  };

  const handleSelectTab = async (tabTitle: string) => {
    if (!sheetSource) return;
    const token = getAccessToken();
    if (!token) {
      setSheetError('Masuk dengan Google terlebih dahulu untuk berpindah antar-tab spreadsheet.');
      return;
    }
    setIsSheetLoading(true);
    setSheetError(null);
    try {
      const { headers, rows, rawMatrix } = await fetchPrivateSheetValues(
        sheetSource.spreadsheetId,
        tabTitle,
        token
      );
      if (headers.length === 0) {
        setSheetError(`Tab "${tabTitle}" kosong.`);
        return;
      }
      applyNewSheetTable({
        ...sheetSource,
        activeTabTitle: tabTitle,
        headers,
        rows,
        rawMatrix,
      });
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Gagal membaca tab.');
    } finally {
      setIsSheetLoading(false);
    }
  };

  const handleLoadSampleData = () => {
    applyNewSheetTable({
      url: '',
      spreadsheetId: 'sample',
      spreadsheetTitle: 'Data Contoh Kelas 6B (Kurikulum Merdeka)',
      tabs: [{ sheetId: 0, title: 'Kelas 6B' }],
      activeTabTitle: 'Kelas 6B',
      headers: SAMPLE_HEADERS,
      rows: SAMPLE_ROWS,
      loadedVia: 'sample',
    });
  };

  const handleUploadCsv = async (file: File) => {
    setIsSheetLoading(true);
    setSheetError(null);
    try {
      const { headers, rows, rawMatrix } = await parseUploadedCsvFile(file);
      if (headers.length === 0 || rows.length === 0) {
        setSheetError('File CSV kosong atau format kolom tidak terbaca.');
        return;
      }
      applyNewSheetTable({
        url: '',
        spreadsheetId: 'csv',
        spreadsheetTitle: file.name,
        tabs: [{ sheetId: 0, title: file.name }],
        activeTabTitle: file.name,
        headers,
        rows,
        rawMatrix,
        loadedVia: 'csv',
      });
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Gagal membaca file CSV.');
    } finally {
      setIsSheetLoading(false);
    }
  };

  const handleDownloadSinglePdf = async (student: StudentReportData) => {
    setIsExportingSingleId(student.id);
    setSingleExportStudent(student);
    // Tunggu React merender dokumen tak-terskala, QR Code, dan tata letak multi-halaman
    await new Promise((r) => setTimeout(r, 480));
    try {
      const el = singleStagingRef.current;
      if (el) {
        await exportSingleStudentPdf(el, student, template.paperSize);
      }
    } finally {
      setSingleExportStudent(null);
      setIsExportingSingleId(null);
    }
  };

  const prepareBulkElements = async (): Promise<{ student: StudentReportData; element: HTMLElement }[]> => {
    setRenderBulkStaging(true);
    // Beri waktu React merender seluruh ReportCardDocument dan QR Code Canvas/DataURL
    await new Promise((r) => setTimeout(r, 650));
    const container = bulkStagingRef.current;
    if (!container) return [];
    const items: { student: StudentReportData; element: HTMLElement }[] = [];
    for (const student of selectedStudents) {
      const el = container.querySelector(`#bulk-doc-${CSS.escape(student.id)}`) as HTMLElement | null;
      if (el) {
        items.push({ student, element: el });
      }
    }
    return items;
  };

  const handleExportCombinedBulkPdf = async () => {
    if (selectedStudents.length === 0) return;
    setIsExportingBulk(true);
    setExportStatusMsg(null);
    setExportProgress({ current: 0, total: selectedStudents.length, studentName: 'Menyiapkan dokumen...' });
    try {
      const items = await prepareBulkElements();
      const classLabel = selectedStudents[0]?.kelas || 'Sekolah';
      await exportCombinedBulkPdf(items, template.paperSize, classLabel, (current, total, studentName) => {
        setExportProgress({ current, total, studentName });
      });
      setExportStatusMsg(`Berhasil mengunduh 1 file PDF gabungan berisi ${items.length} rapor siswa.`);
    } catch (err) {
      setExportStatusMsg(err instanceof Error ? err.message : 'Gagal membuat PDF gabungan.');
    } finally {
      setIsExportingBulk(false);
      setExportProgress(null);
      setRenderBulkStaging(false);
    }
  };

  const handleExportZipPdfs = async () => {
    if (selectedStudents.length === 0) return;
    setIsExportingBulk(true);
    setExportStatusMsg(null);
    setExportProgress({ current: 0, total: selectedStudents.length, studentName: 'Menyiapkan arsip ZIP...' });
    try {
      const items = await prepareBulkElements();
      const classLabel = selectedStudents[0]?.kelas || 'Sekolah';
      await exportBulkZipPdfs(items, template.paperSize, classLabel, (current, total, studentName) => {
        setExportProgress({ current, total, studentName });
      });
      setExportStatusMsg(`Berhasil mengunduh arsip ZIP berisi ${items.length} file PDF individual.`);
    } catch (err) {
      setExportStatusMsg(err instanceof Error ? err.message : 'Gagal membuat arsip ZIP.');
    } finally {
      setIsExportingBulk(false);
      setExportProgress(null);
      setRenderBulkStaging(false);
    }
  };

  const handleVectorPrint = async () => {
    if (selectedStudents.length === 0) return;
    setRenderBulkStaging(true);
    await new Promise((r) => setTimeout(r, 550));
    window.print();
    setTimeout(() => {
      setRenderBulkStaging(false);
    }, 500);
  };

  const paperWidthPx = template.paperSize === 'F4' ? 813 : 794;
  const paperHeightPx = template.paperSize === 'F4' ? 1247 : 1123;

  useEffect(() => {
    const el = singlePreviewDocRef.current;
    if (!el) return;
    const syncHeight = () => {
      if (el.offsetHeight > 0) {
        setPreviewDocHeightPx(el.offsetHeight);
      }
    };
    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeStudent, template, school, signatures, activeTab]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenBulkPrint={() => {
          setExportStatusMsg(null);
          setIsBulkModalOpen(true);
        }}
        studentCount={selectedStudents.length}
      />

      {/* Main Desktop Workspace */}
      <main className="no-print mx-auto max-w-[1440px] px-4 sm:px-6 py-6">
        {activeTab === 'students' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold text-slate-900">Daftar Peserta Didik</h1>
                <p className="text-xs text-slate-500">
                  Pilih siswa yang akan dicetak, periksa rata-rata nilai, atau sunting catatan wali kelas langsung.
                </p>
              </div>
              {activeStudent && (
                <button
                  type="button"
                  onClick={() => setActiveTab('template')}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Buka Pratinjau Rapor ({activeStudent.nama})
                </button>
              )}
            </div>

            <StudentListPanel
              students={students}
              activeStudentId={activeStudent?.id || null}
              onSelectPreviewStudent={(id) => {
                setActivePreviewId(id);
                setActiveTab('template');
              }}
              onToggleStudentCheck={(id) =>
                setSelectedIds((prev) => ({
                  ...prev,
                  [id]: prev[id] !== undefined ? !prev[id] : false,
                }))
              }
              onToggleAllStudents={(checked) => {
                const next: Record<string, boolean> = {};
                students.forEach((s) => {
                  next[s.id] = checked;
                });
                setSelectedIds(next);
              }}
              onUpdateStudentNote={(id, note) =>
                setNoteOverrides((prev) => ({ ...prev, [id]: note }))
              }
              onDownloadSinglePdf={handleDownloadSinglePdf}
              isExportingSingleId={isExportingSingleId}
            />
          </div>
        ) : activeTab === 'tp' ? (
          <TpExporterPanel
            mainSheetSource={sheetSource}
            defaultJenjang={school.jenjang}
            hasToken={hasToken}
            onSignIn={handleSignIn}
            onGoToSheetTab={() => setActiveTab('sheet')}
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Column: Active Workspace Controls */}
            <div className="xl:col-span-6 space-y-6">
              {activeTab === 'sheet' && (
                <SheetImporter
                  sheetUrlInput={sheetUrlInput}
                  onSheetUrlInputChange={setSheetUrlInput}
                  onProcessSheetUrl={handleProcessSheetUrl}
                  onSelectTab={handleSelectTab}
                  onLoadSampleData={handleLoadSampleData}
                  onDownloadTemplate={downloadTemplateCsv}
                  onUploadCsv={handleUploadCsv}
                  sheetSource={sheetSource}
                  mapping={mapping}
                  onUpdateMapping={setMapping}
                  isLoading={isSheetLoading}
                  errorMsg={sheetError}
                  needsAuthPrompt={needsAuthPrompt}
                  user={user}
                  hasToken={hasToken}
                  isAuthLoading={isAuthLoading}
                  onSignIn={handleSignIn}
                  onSignOut={handleSignOut}
                  studentCount={students.length}
                />
              )}

              {activeTab === 'template' && (
                <TemplateCustomizer
                  school={school}
                  onUpdateSchool={setSchool}
                  template={template}
                  onUpdateTemplate={setTemplate}
                />
              )}

              {activeTab === 'signatures' && (
                <SignatureManager
                  signatures={signatures}
                  school={school}
                  onUpdateSignatures={setSignatures}
                  sheetHeaders={sheetSource?.headers || []}
                  mapping={mapping}
                  onUpdateMapping={setMapping}
                  activeStudent={activeStudent}
                />
              )}
            </div>

            {/* Right Column: Live Report Card Preview Stage */}
            <div className="xl:col-span-6 xl:sticky xl:top-20">
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                {/* Preview Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                      Pratinjau Rapor
                    </span>
                    {students.length > 0 && activeStudent && (
                      <div className="flex items-center gap-1 ml-1">
                        <button
                          type="button"
                          disabled={activeIndex <= 0}
                          onClick={() => setActivePreviewId(students[activeIndex - 1]?.id || null)}
                          className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          title="Siswa sebelumnya"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <select
                          value={activeStudent.id}
                          onChange={(e) => setActivePreviewId(e.target.value)}
                          className="select-field h-7 max-w-[190px] rounded border border-slate-300 pl-2.5 pr-8 text-xs font-medium text-slate-900"
                        >
                          {students.map((s, idx) => (
                            <option key={s.id} value={s.id}>
                              {idx + 1}. {s.nama}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={activeIndex >= students.length - 1}
                          onClick={() => setActivePreviewId(students[activeIndex + 1]?.id || null)}
                          className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          title="Siswa berikutnya"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.max(0.45, +(z - 0.08).toFixed(2)))}
                      className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      title="Perkecil pratinjau"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-tabular text-[11px] font-medium text-slate-600 w-10 text-center">
                      {Math.round(previewZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.min(1, +(z + 0.08).toFixed(2)))}
                      className="rounded border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      title="Perbesar pratinjau"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>

                    {activeStudent && (
                      <button
                        type="button"
                        disabled={isExportingSingleId === activeStudent.id}
                        onClick={() => handleDownloadSinglePdf(activeStudent)}
                        className="ml-1 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{isExportingSingleId === activeStudent.id ? 'Menyimpan...' : 'PDF Siswa Ini'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Scaled Live Paper Canvas */}
                <div className="overflow-auto bg-slate-200/70 p-4 sm:p-6 max-h-[calc(100vh-170px)]">
                  {activeStudent ? (
                    <div
                      className="mx-auto"
                      style={{
                        width: `${paperWidthPx * previewZoom}px`,
                        height: `${Math.max(paperHeightPx, previewDocHeightPx) * previewZoom}px`,
                      }}
                    >
                      <div
                        ref={singlePreviewDocRef}
                        style={{
                          transform: `scale(${previewZoom})`,
                          transformOrigin: 'top left',
                          width: `${paperWidthPx}px`,
                        }}
                      >
                        <ReportCardDocument
                          student={activeStudent}
                          school={school}
                          template={template}
                          signatures={signatures}
                          isPreview
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="py-20 text-center text-sm text-slate-500">
                      Masukkan link Google Sheet untuk melihat pratinjau rapor.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bulk Print / PDF Export Modal */}
      <BulkPrintModal
        isOpen={isBulkModalOpen}
        onClose={() => !isExportingBulk && setIsBulkModalOpen(false)}
        selectedCount={selectedStudents.length}
        totalCount={students.length}
        paperSize={template.paperSize}
        isProcessing={isExportingBulk}
        progress={exportProgress}
        statusMessage={exportStatusMsg}
        onExportCombinedPdf={handleExportCombinedBulkPdf}
        onExportZipPdfs={handleExportZipPdfs}
        onVectorPrint={handleVectorPrint}
      />

      {/* Offscreen Unscaled Staging Area for Single PDF Export */}
      {singleExportStudent && (
        <div
          ref={singleStagingRef}
          className="no-print fixed -left-[99999px] top-0 z-[-1] pointer-events-none"
        >
          <ReportCardDocument
            id={`single-doc-${singleExportStudent.id}`}
            student={singleExportStudent}
            school={school}
            template={template}
            signatures={signatures}
          />
        </div>
      )}

      {/* Offscreen / Print-Only Staging Area for Bulk PDF & Native Vector Printing */}
      {renderBulkStaging && (
        <div
          ref={bulkStagingRef}
          className="print-only-container fixed -left-[99999px] top-0 z-[-1]"
        >
          {selectedStudents.map((student) => (
            <ReportCardDocument
              key={student.id}
              id={`bulk-doc-${student.id}`}
              student={student}
              school={school}
              template={template}
              signatures={signatures}
            />
          ))}
        </div>
      )}
    </div>
  );
}
