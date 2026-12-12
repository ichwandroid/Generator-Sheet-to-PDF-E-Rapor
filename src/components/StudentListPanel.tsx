import React, { useMemo, useState } from 'react';
import { Search, Eye, Download, CheckSquare, Square, FileText } from 'lucide-react';
import { StudentReportData } from '../types/rapor';

interface StudentListPanelProps {
  students: StudentReportData[];
  activeStudentId: string | null;
  onSelectPreviewStudent: (studentId: string) => void;
  onToggleStudentCheck: (studentId: string) => void;
  onToggleAllStudents: (checked: boolean) => void;
  onUpdateStudentNote: (studentId: string, note: string) => void;
  onDownloadSinglePdf: (student: StudentReportData) => void;
  isExportingSingleId: string | null;
}

export const StudentListPanel: React.FC<StudentListPanelProps> = ({
  students,
  activeStudentId,
  onSelectPreviewStudent,
  onToggleStudentCheck,
  onToggleAllStudents,
  onUpdateStudentNote,
  onDownloadSinglePdf,
  isExportingSingleId,
}) => {
  const [search, setSearch] = useState('');
  const [kelasFilter, setKelasFilter] = useState('ALL');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const classes = useMemo(() => {
    const set = new Set(students.map((s) => s.kelas).filter((k) => k && k !== '-'));
    return Array.from(set).sort();
  }, [students]);

  const filtered = useMemo(() => {
    return students.filter((s) => {
      if (kelasFilter !== 'ALL' && s.kelas !== kelasFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        s.nama.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q)
      );
    });
  }, [students, search, kelasFilter]);

  const selectedCount = students.filter((s) => s.selected).length;
  const allSelected = students.length > 0 && selectedCount === students.length;

  const computeAverage = (student: StudentReportData): string => {
    const nums = student.subjects
      .map((sub) => parseFloat(sub.score.replace(',', '.')))
      .filter((n) => !Number.isNaN(n));
    if (nums.length === 0) return '-';
    const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    return avg.toFixed(1);
  };

  if (students.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <FileText className="mx-auto h-10 w-10 text-slate-300" />
        <h3 className="mt-3 text-base font-semibold text-slate-900">Belum Ada Data Siswa</h3>
        <p className="mt-1 text-sm text-slate-500">
          Masukkan link Google Sheet di tab Sumber Sheet atau muat data contoh untuk mulai memproses rapor.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onToggleAllStudents(!allSelected)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
          >
            {allSelected ? (
              <CheckSquare className="h-4 w-4 text-teal-700" />
            ) : (
              <Square className="h-4 w-4 text-slate-400" />
            )}
            <span>
              {selectedCount} / {students.length} dipilih untuk cetak massal
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {classes.length > 0 && (
            <select
              value={kelasFilter}
              onChange={(e) => setKelasFilter(e.target.value)}
              className="select-field h-8 rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
            >
              <option value="ALL">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  Kelas {c}
                </option>
              ))}
            </select>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau NISN..."
              className="h-8 w-52 rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
              <th className="w-10 px-4 py-3 text-center">Cetak</th>
              <th className="px-4 py-3 font-semibold">Nama Peserta Didik</th>
              <th className="px-4 py-3 font-semibold">NISN</th>
              <th className="px-4 py-3 font-semibold">Kelas / Fase</th>
              <th className="px-4 py-3 font-semibold text-right">Mapel</th>
              <th className="px-4 py-3 font-semibold text-right">Rata-rata</th>
              <th className="px-4 py-3 font-semibold">Catatan Wali Kelas</th>
              <th className="px-4 py-3 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((student) => {
              const isPreviewing = student.id === activeStudentId;
              const isExporting = isExportingSingleId === student.id;
              return (
                <tr
                  key={student.id}
                  className={`transition-colors ${
                    isPreviewing ? 'bg-teal-50/50' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <td className="px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={student.selected}
                      onChange={() => onToggleStudentCheck(student.id)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onSelectPreviewStudent(student.id)}
                      className="text-left font-semibold text-slate-900 hover:text-teal-700 cursor-pointer"
                    >
                      {student.nama}
                    </button>
                  </td>
                  <td className="px-4 py-3 font-tabular text-slate-600">{student.nisn}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {student.kelas} · Fase {student.fase}
                  </td>
                  <td className="px-4 py-3 text-right font-tabular text-slate-700">
                    {student.subjects.length}
                  </td>
                  <td className="px-4 py-3 text-right font-tabular font-semibold text-slate-900">
                    {computeAverage(student)}
                  </td>
                  <td className="px-4 py-3 max-w-[260px]">
                    {editingNoteId === student.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={student.teacherNote}
                          onChange={(e) => onUpdateStudentNote(student.id, e.target.value)}
                          onBlur={() => setEditingNoteId(null)}
                          onKeyDown={(e) => e.key === 'Enter' && setEditingNoteId(null)}
                          autoFocus
                          className="w-full rounded border border-teal-600 px-2 py-1 text-xs text-slate-900 focus:outline-none"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingNoteId(student.id)}
                        title="Klik untuk mengedit catatan siswa ini"
                        className="truncate block w-full text-left text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        {student.teacherNote}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectPreviewStudent(student.id)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          isPreviewing
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Pratinjau</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadSinglePdf(student)}
                        disabled={isExporting}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{isExporting ? '...' : 'PDF'}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
