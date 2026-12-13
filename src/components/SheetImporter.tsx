import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  FileSpreadsheet,
  Link2,
  Download,
  Upload,
  Sparkles,
  Plus,
  Trash2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { ColumnMapping, SheetSourceInfo } from '../types/rapor';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SheetImporterProps {
  sheetUrlInput: string;
  onSheetUrlInputChange: (val: string) => void;
  onProcessSheetUrl: (url: string) => void;
  onSelectTab: (tabTitle: string) => void;
  onLoadSampleData: () => void;
  onDownloadTemplate: () => void;
  onUploadCsv: (file: File) => void;
  sheetSource: SheetSourceInfo | null;
  mapping: ColumnMapping | null;
  onUpdateMapping: (next: ColumnMapping) => void;
  isLoading: boolean;
  errorMsg: string | null;
  needsAuthPrompt: boolean;
  user: User | null;
  hasToken: boolean;
  isAuthLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  studentCount: number;
}

export const SheetImporter: React.FC<SheetImporterProps> = ({
  sheetUrlInput,
  onSheetUrlInputChange,
  onProcessSheetUrl,
  onSelectTab,
  onLoadSampleData,
  onDownloadTemplate,
  onUploadCsv,
  sheetSource,
  mapping,
  onUpdateMapping,
  isLoading,
  errorMsg,
  needsAuthPrompt,
  user,
  hasToken,
  isAuthLoading,
  onSignIn,
  onSignOut,
  studentCount,
}) => {
  const [showMapper, setShowMapper] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onProcessSheetUrl(sheetUrlInput);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadCsv(file);
      e.target.value = '';
    }
  };

  const headers = sheetSource?.headers || [];

  const visibleTabs = useMemo(() => {
    if (!sheetSource) return [];
    const cetakTabs = sheetSource.tabs.filter((tab) => {
      const lower = tab.title.trim().toLowerCase();
      return lower === 'cetak' || lower.startsWith('cetak');
    });
    return cetakTabs.length > 0 ? cetakTabs : sheetSource.tabs;
  }, [sheetSource]);

  const updateField = (
    field: keyof Omit<ColumnMapping, 'subjects' | 'kokurikuler' | 'extracurriculars' | 'p5Projects'>,
    value: string
  ) => {
    if (!mapping) return;
    onUpdateMapping({ ...mapping, [field]: value });
  };

  const addSubjectRow = () => {
    if (!mapping) return;
    onUpdateMapping({
      ...mapping,
      subjects: [
        ...mapping.subjects,
        {
          id: `subj_${Date.now()}`,
          subjectName: 'Mata Pelajaran Baru',
          scoreColumn: headers[0] || '',
          descriptionColumn: '',
        },
      ],
    });
  };

  const removeSubjectRow = (id: string) => {
    if (!mapping) return;
    onUpdateMapping({
      ...mapping,
      subjects: mapping.subjects.filter((s) => s.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      {/* Main Google Sheet Link Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Impor Data Nilai dari Google Sheets
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Tempelkan link Google Sheets daftar nilai kelas Anda. Aplikasi akan membaca kolom identitas, nilai mapel, P5, dan ketidakhadiran secara otomatis.
            </p>
          </div>
          <GoogleSignInButton
            user={user}
            hasToken={hasToken}
            isLoading={isAuthLoading}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
          />
        </div>

        <form onSubmit={handleSubmit} className="mt-5">
          <label htmlFor="sheet-url-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Link Google Sheets
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="sheet-url-input"
                type="text"
                value={sheetUrlInput}
                onChange={(e) => onSheetUrlInputChange(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || !sheetUrlInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Proses Google Sheet</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Error / Auth Required Feedback */}
        {errorMsg && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {needsAuthPrompt && !hasToken && (
              <button
                type="button"
                onClick={onSignIn}
                className="shrink-0 rounded-md bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-950 cursor-pointer"
              >
                Masuk dengan Google Sekarang
              </button>
            )}
          </div>
        )}

        {/* Quick Actions Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-teal-700" />
              Muat Data Contoh (Kelas 6B)
            </button>
            <button
              type="button"
              onClick={onDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              Unduh Template CSV
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-slate-500" />
              Unggah File CSV
              <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
            </label>
          </div>

          {sheetSource && (
            <div className="text-xs text-slate-500">
              Sumber: <span className="font-medium text-slate-800">{sheetSource.spreadsheetTitle}</span>
              {' · '}
              <span className="font-tabular font-semibold text-teal-700">{studentCount} siswa siap cetak</span>
            </div>
          )}
        </div>

        {/* Sheet Tabs Selector: tampilkan hanya tab cetak */}
        {sheetSource && sheetSource.tabs.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            <span className="text-xs font-semibold text-slate-600">Pilih Tab Sheet:</span>
            {visibleTabs.map((tab) => {
              const active = tab.title === sheetSource.activeTabTitle;
              return (
                <button
                  key={tab.sheetId}
                  type="button"
                  onClick={() => onSelectTab(tab.title)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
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
        )}
      </section>

      {/* Column Mapping Panel */}
      {sheetSource && mapping && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setShowMapper((v) => !v)}
            className="flex w-full items-center justify-between px-6 py-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Pemetaan Kolom Kurikulum Merdeka
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Terdeteksi {mapping.subjects.length} mata pelajaran, {mapping.kokurikuler.length} dimensi kokurikuler, dan{' '}
                {mapping.extracurriculars.length} kolom ekstrakurikuler. Klik untuk menyesuaikan kolom.
              </p>
            </div>
            {showMapper ? (
              <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
            )}
          </button>

          {showMapper && (
            <div className="border-t border-slate-200 p-6 space-y-6">
              {/* Identity & Attendance fields */}
              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-3">Identitas Siswa & Kehadiran</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(
                    [
                      ['nama', 'Nama Murid'],
                      ['nisn', 'NISN'],
                      ['nis', 'NIS'],
                      ['kelas', 'Kelas'],
                      ['namaKelas', 'Nama Kelas (Paralel)'],
                      ['sekolah', 'Nama Sekolah'],
                      ['alamatSekolah', 'Alamat Sekolah'],
                      ['fase', 'Fase (A-F)'],
                      ['semester', 'Semester'],
                      ['tahunPelajaran', 'Tahun Pelajaran'],
                      ['sakit', 'Absen Sakit'],
                      ['izin', 'Absen Izin'],
                      ['alpa', 'Tanpa Keterangan'],
                      ['teacherNote', 'Catatan Wali Kelas'],
                      ['waliKelasName', 'Nama Wali Kelas'],
                      ['waliKelasNip', 'NIP/NIY Wali Kelas'],
                      ['kepalaSekolahName', 'Nama Kepala Sekolah'],
                      ['kepalaSekolahNip', 'NIP/NIY Kepala Sekolah'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key} className="min-w-0">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1 truncate">
                        {label}
                      </label>
                      <select
                        value={mapping[key]}
                        onChange={(e) => updateField(key, e.target.value)}
                        className="select-field h-8 w-full rounded-md border border-slate-300 pl-2.5 pr-8 text-xs text-slate-900"
                      >
                        <option value="">-- Tidak dipakai --</option>
                        {headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Subject Mapping Table */}
              <div className="border-t border-slate-100 pt-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-semibold text-slate-700">
                    Daftar Mata Pelajaran ({mapping.subjects.length})
                  </h3>
                  <button
                    type="button"
                    onClick={addSubjectRow}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Mapel
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-medium">Nama Mata Pelajaran di Rapor</th>
                        <th className="py-2 pr-3 font-medium">Kolom Nilai</th>
                        <th className="py-2 pr-3 font-medium">Kolom Capaian Kompetensi (Opsional)</th>
                        <th className="py-2 w-10 text-right font-medium">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {mapping.subjects.map((subj) => (
                        <tr key={subj.id}>
                          <td className="py-2 pr-3">
                            <input
                              type="text"
                              value={subj.subjectName}
                              onChange={(e) => {
                                onUpdateMapping({
                                  ...mapping,
                                  subjects: mapping.subjects.map((item) =>
                                    item.id === subj.id ? { ...item, subjectName: e.target.value } : item
                                  ),
                                });
                              }}
                              className="h-8 w-full rounded-md border border-slate-300 px-2.5 text-xs text-slate-900"
                            />
                          </td>
                          <td className="py-2 pr-3 min-w-[160px] max-w-[220px]">
                            <select
                              value={subj.scoreColumn}
                              onChange={(e) => {
                                onUpdateMapping({
                                  ...mapping,
                                  subjects: mapping.subjects.map((item) =>
                                    item.id === subj.id ? { ...item, scoreColumn: e.target.value } : item
                                  ),
                                });
                              }}
                              className="select-field h-8 w-full rounded-md border border-slate-300 pl-2.5 pr-8 text-xs text-slate-900"
                            >
                              <option value="">-- Pilih kolom nilai --</option>
                              {headers.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 pr-3 min-w-[200px] max-w-[260px]">
                            <select
                              value={subj.descriptionColumn}
                              onChange={(e) => {
                                onUpdateMapping({
                                  ...mapping,
                                  subjects: mapping.subjects.map((item) =>
                                    item.id === subj.id ? { ...item, descriptionColumn: e.target.value } : item
                                  ),
                                });
                              }}
                              className="select-field h-8 w-full rounded-md border border-slate-300 pl-2.5 pr-8 text-xs text-slate-900"
                            >
                              <option value="">Auto-buat dari nilai (Kurikulum Merdeka)</option>
                              {headers.map((h) => (
                                <option key={h} value={h}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeSubjectRow(subj.id)}
                              className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              title="Hapus mapel"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
