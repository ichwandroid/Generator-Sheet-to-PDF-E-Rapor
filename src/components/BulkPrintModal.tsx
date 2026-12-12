import React from 'react';
import { X, Printer, FileDown, FolderArchive, CheckCircle2 } from 'lucide-react';
import { PaperSize } from '../types/rapor';

interface BulkPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCount: number;
  totalCount: number;
  paperSize: PaperSize;
  isProcessing: boolean;
  progress: { current: number; total: number; studentName: string } | null;
  statusMessage: string | null;
  onExportCombinedPdf: () => void;
  onExportZipPdfs: () => void;
  onVectorPrint: () => void;
}

export const BulkPrintModal: React.FC<BulkPrintModalProps> = ({
  isOpen,
  onClose,
  selectedCount,
  totalCount,
  paperSize,
  isProcessing,
  progress,
  statusMessage,
  onExportCombinedPdf,
  onExportZipPdfs,
  onVectorPrint,
}) => {
  if (!isOpen) return null;

  const pct = progress && progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Cetak & Unduh PDF Rapor Otomatis
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              <span className="font-tabular font-semibold text-slate-800">{selectedCount}</span> dari{' '}
              <span className="font-tabular">{totalCount}</span> siswa dipilih · Ukuran kertas{' '}
              <span className="font-semibold text-slate-800">{paperSize}</span>
            </p>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {selectedCount === 0 ? (
          <div className="py-8 text-center text-sm text-slate-600">
            Belum ada siswa yang dicentang. Pilih minimal 1 siswa di tab Data Siswa untuk mencetak rapor.
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {/* Option 1: Combined Bulk PDF */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={onExportCombinedPdf}
              className="flex w-full items-start gap-3.5 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-700 hover:bg-teal-50/40 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
                <FileDown className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold text-slate-900">
                  Unduh 1 File PDF Gabungan ({selectedCount} Siswa)
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Seluruh rapor siswa terpilih digabung dalam satu file PDF berurutan, siap cetak ke mesin printer sekolah.
                </p>
              </div>
            </button>

            {/* Option 2: ZIP of Individual PDFs */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={onExportZipPdfs}
              className="flex w-full items-start gap-3.5 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-700 hover:bg-teal-50/40 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-white">
                <FolderArchive className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold text-slate-900">
                  Unduh Arsip ZIP (PDF Terpisah Per Siswa)
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Menghasilkan file PDF individual bernama otomatis (NISN + Nama) di dalam 1 arsip .zip untuk dibagikan ke orang tua.
                </p>
              </div>
            </button>

            {/* Option 3: Browser Vector Print */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={onVectorPrint}
              className="flex w-full items-start gap-3.5 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-700 hover:bg-teal-50/40 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-slate-700">
                <Printer className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-semibold text-slate-900">
                  Cetak Langsung / Simpan PDF Vektor (Dialog Print)
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Membuka dialog cetak sistem untuk teks vektor ultra-tajam dengan pemisah halaman otomatis per siswa.
                </p>
              </div>
            </button>
          </div>
        )}

        {/* Progress Indicator */}
        {isProcessing && progress && (
          <div className="mt-5 rounded-lg border border-teal-200 bg-teal-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-teal-900">
              <span>Memproses {progress.studentName}...</span>
              <span className="font-tabular">
                {progress.current} / {progress.total} ({pct}%)
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-teal-200/70">
              <div
                className="h-full bg-teal-700 transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {!isProcessing && statusMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
};
