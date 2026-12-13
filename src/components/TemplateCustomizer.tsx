import React, { useState } from 'react';
import { Upload, Save, Check } from 'lucide-react';
import {
  EducationLevel,
  PaperSize,
  ReportFontFamily,
  ReportTemplateSettings,
  SchoolIdentity,
  TemplatePreset,
} from '../types/rapor';

const STORAGE_PRESET_PROFILES_KEY = 'raporkita_preset_profiles_v1';

function loadPresetProfiles(): Partial<Record<TemplatePreset, ReportTemplateSettings>> {
  try {
    const raw = localStorage.getItem(STORAGE_PRESET_PROFILES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<TemplatePreset, ReportTemplateSettings>>;
  } catch {
    return {};
  }
}

function getDefaultForPreset(
  preset: TemplatePreset,
  current: ReportTemplateSettings
): ReportTemplateSettings {
  if (preset === 'sd_anak_saleh') {
    return {
      ...current,
      preset: 'sd_anak_saleh',
      paperSize: 'A4',
      fontFamily: 'sans',
      showKopSurat: false,
      showStudentIdentityGrid: true,
      showKokurikulerSection: true,
      showP5Section: false,
      showEkskulSection: true,
      showAttendanceSection: true,
      showTeacherNote: true,
      showParentResponseBox: true,
      showPromotionStatus: false,
      showParentSignature: true,
      showDigitalQr: false,
      showPageFooter: true,
      autoItalicEnglish: true,
      compactMode: false,
      marginTopMm: 15,
      marginBottomMm: 15,
      marginLeftMm: 15,
      marginRightMm: 15,
    };
  }
  const isBskapPreset = preset === 'bskap';
  return {
    ...current,
    preset,
    showParentResponseBox: isBskapPreset ? true : current.showParentResponseBox,
    showKokurikulerSection: isBskapPreset ? true : current.showKokurikulerSection,
    showKopSurat: isBskapPreset ? false : true,
  };
}

interface TemplateCustomizerProps {
  school: SchoolIdentity;
  onUpdateSchool: (next: SchoolIdentity) => void;
  template: ReportTemplateSettings;
  onUpdateTemplate: (next: ReportTemplateSettings) => void;
}

export const TemplateCustomizer: React.FC<TemplateCustomizerProps> = ({
  school,
  onUpdateSchool,
  template,
  onUpdateTemplate,
}) => {
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSavePresetSettings = () => {
    try {
      const profiles = loadPresetProfiles();
      profiles[template.preset] = template;
      localStorage.setItem(STORAGE_PRESET_PROFILES_KEY, JSON.stringify(profiles));
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch {
      // Ignore storage quota error
    }
  };

  const handleSelectPreset = (presetId: TemplatePreset) => {
    const saved = loadPresetProfiles()[presetId];
    if (saved) {
      onUpdateTemplate({ ...saved, preset: presetId });
      return;
    }
    onUpdateTemplate(getDefaultForPreset(presetId, template));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onUpdateSchool({ ...school, logoDataUrl: reader.result as string });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      {/* Gaya & Tata Letak Kurikulum Merdeka */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Gaya & Format Kertas Kurikulum Merdeka
            </h2>
            <p className="text-xs text-slate-500">
              Sesuaikan tampilan rapor, ukuran kertas cetak, dan komponen yang tampil.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSavePresetSettings}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              savedNotice
                ? 'bg-emerald-600 text-white'
                : 'bg-teal-700 text-white hover:bg-teal-800'
            }`}
          >
            {savedNotice ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Tersimpan
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                Simpan Settingan
              </>
            )}
          </button>
        </div>

        {/* Template Preset */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Pilihan Desain Template
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                {
                  id: 'bskap',
                  title: 'Standar BSKAP (2 Halaman)',
                  desc: 'Format resmi A-F dengan split capaian & lembar TTD halaman 2',
                },
                {
                  id: 'kemendikbud',
                  title: 'Klasik Kemendikbud (Kop Surat)',
                  desc: 'Kop garis ganda & tabel formal dengan kop sekolah',
                },
                {
                  id: 'sd_anak_saleh',
                  title: 'Standar SD Anak Saleh',
                  desc: 'Template standar SD Anak Saleh (A4, Arial, margin 15 mm, auto-italic)',
                },
                {
                  id: 'minimalis',
                  title: 'Minimalis Bersih',
                  desc: 'Garis halus & tata letak lapang',
                },
              ] as { id: TemplatePreset; title: string; desc: string }[]
            ).map((p) => {
              const active = template.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPreset(p.id)}
                  className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-teal-700 bg-teal-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className={`text-xs font-semibold ${active ? 'text-teal-800' : 'text-slate-900'}`}>
                    {p.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{p.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Paper Size & Font */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ukuran Kertas</label>
            <div className="grid grid-cols-2 gap-2">
              {(['A4', 'F4'] as PaperSize[]).map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => onUpdateTemplate({ ...template, paperSize: size })}
                  className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                    template.paperSize === size
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {size === 'A4' ? 'A4 (210×297)' : 'F4 (215×330)'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tipografi Dokumen</label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'serif', label: 'Serif Resmi' },
                  { id: 'sans', label: 'Arial / Sans Standar' },
                ] as { id: ReportFontFamily; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdateTemplate({ ...template, fontFamily: f.id })}
                  className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                    template.fontFamily === f.id
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

        </div>

        {/* Margin Halaman (mm) */}
        <div className="border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label className="text-xs font-semibold text-slate-700">
              Margin Halaman (mm)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateTemplate({
                    ...template,
                    marginTopMm: 15,
                    marginBottomMm: 15,
                    marginLeftMm: 15,
                    marginRightMm: 15,
                  })
                }
                className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Samakan 15 mm
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateTemplate({
                    ...template,
                    marginTopMm: 20,
                    marginBottomMm: 20,
                    marginLeftMm: 20,
                    marginRightMm: 20,
                  })
                }
                className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Samakan 20 mm
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateTemplate({
                    ...template,
                    marginTopMm: template.marginLeftMm,
                    marginBottomMm: template.marginRightMm,
                  })
                }
                className="rounded border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-100 cursor-pointer"
              >
                Samakan Atas &amp; Bawah = Kiri &amp; Kanan
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(
              [
                ['marginTopMm', 'Atas (mm)'],
                ['marginBottomMm', 'Bawah (mm)'],
                ['marginLeftMm', 'Kiri (mm)'],
                ['marginRightMm', 'Kanan (mm)'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">{label}</label>
                <input
                  type="number"
                  min={5}
                  max={40}
                  value={template[key]}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') {
                      onUpdateTemplate({ ...template, [key]: 0 });
                      return;
                    }
                    const num = Math.max(0, Math.min(40, Number(val)));
                    if (!Number.isNaN(num)) {
                      onUpdateTemplate({ ...template, [key]: num });
                    }
                  }}
                  onBlur={() => {
                    if (template[key] < 5) {
                      onUpdateTemplate({ ...template, [key]: 5 });
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-tabular text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Report Titles & Issue Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Judul Rapor</label>
            <input
              type="text"
              value={template.reportTitle}
              onChange={(e) => onUpdateTemplate({ ...template, reportTitle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Subjudul (Opsional)</label>
            <input
              type="text"
              value={template.reportSubtitle}
              onChange={(e) => onUpdateTemplate({ ...template, reportSubtitle: e.target.value })}
              placeholder="Kosongkan untuk standar BSKAP"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kota/Tempat Cetak Rapor</label>
            <input
              type="text"
              value={template.issuePlace}
              onChange={(e) => onUpdateTemplate({ ...template, issuePlace: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Pembagian Rapor</label>
            <input
              type="text"
              value={template.issueDate}
              onChange={(e) => onUpdateTemplate({ ...template, issueDate: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>
        </div>

        {/* Section Toggles */}
        <div className="border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold text-slate-700">Komponen Kurikulum Merdeka</span>
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>KKTP / Batas Ketuntasan:</span>
              <input
                type="number"
                min={50}
                max={95}
                value={template.kkmThreshold}
                onChange={(e) =>
                  onUpdateTemplate({ ...template, kkmThreshold: Number(e.target.value) || 75 })
                }
                className="w-16 rounded border border-slate-300 px-2 py-1 text-center font-tabular text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(
              [
                ['showKopSurat', 'Tampilkan Kop Surat Sekolah'],
                ['showKokurikulerSection', 'Bagian Kokurikuler (DPL & APK)'],
                ['showP5Section', 'Bagian Proyek P5 (Format Lama)'],
                ['showEkskulSection', 'Bagian Ekstrakurikuler'],
                ['showAttendanceSection', 'Tabel Ketidakhadiran'],
                ['showTeacherNote', 'Catatan Wali Kelas'],
                ['showParentResponseBox', 'Halaman 2: Tanggapan Orang Tua'],
                ['showPromotionStatus', 'Status Kenaikan / Kelulusan'],
                ['showParentSignature', 'Kolom TTD Orang Tua / Wali'],
                ['showDigitalQr', 'QR Code Verifikasi Digital'],
                ['showPageFooter', 'Footer Identitas & No Halaman'],
                ['showWatermark', 'Watermark Lambang Sekolah'],
                ['autoGenerateDescriptions', 'Auto-Narasi Capaian Kompetensi'],
                ['autoItalicEnglish', 'Auto-Italic Kalimat Bahasa Inggris'],
                ['compactMode', 'Mode Spasi Padat'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={template[key]}
                  onChange={(e) =>
                    onUpdateTemplate({ ...template, [key]: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* Identitas Sekolah & Kop Surat (disembunyikan pada Standar SD Anak Saleh) */}
      {template.preset !== 'sd_anak_saleh' && (
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-3">
          Identitas Sekolah & Kop Surat
        </h2>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
            {school.logoDataUrl ? (
              <img src={school.logoDataUrl} alt="Logo Sekolah" className="h-14 w-14 object-contain" />
            ) : (
              <span className="text-[11px] text-slate-400 text-center px-1">Logo Default</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Unggah Logo Sekolah
              <input
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </label>
            {school.logoDataUrl && (
              <button
                type="button"
                onClick={() => onUpdateSchool({ ...school, logoDataUrl: null })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Gunakan Logo Default
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kop Baris 1 (Pemda / Yayasan)</label>
            <input
              type="text"
              value={school.kopHeaderLine1}
              onChange={(e) => onUpdateSchool({ ...school, kopHeaderLine1: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kop Baris 2 (Dinas / Instansi)</label>
            <input
              type="text"
              value={school.kopHeaderLine2}
              onChange={(e) => onUpdateSchool({ ...school, kopHeaderLine2: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nama Sekolah</label>
            <input
              type="text"
              value={school.namaSekolah}
              onChange={(e) => onUpdateSchool({ ...school, namaSekolah: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Jenjang</label>
              <select
                value={school.jenjang}
                onChange={(e) => onUpdateSchool({ ...school, jenjang: e.target.value as EducationLevel })}
                className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
              >
                <option value="SD">SD / MI</option>
                <option value="SMP">SMP / MTs</option>
                <option value="SMA">SMA / MA</option>
                <option value="SMK">SMK</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">NPSN</label>
              <input
                type="text"
                value={school.npsn}
                onChange={(e) => onUpdateSchool({ ...school, npsn: e.target.value })}
                className="h-9 w-full rounded-lg border border-slate-300 px-3 font-tabular text-xs text-slate-900"
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Alamat Jalan Sekolah</label>
            <input
              type="text"
              value={school.alamat}
              onChange={(e) => onUpdateSchool({ ...school, alamat: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kecamatan</label>
            <input
              type="text"
              value={school.kecamatan}
              onChange={(e) => onUpdateSchool({ ...school, kecamatan: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Kabupaten / Kota</label>
            <input
              type="text"
              value={school.kabupatenKota}
              onChange={(e) => onUpdateSchool({ ...school, kabupatenKota: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Telepon</label>
            <input
              type="text"
              value={school.telepon}
              onChange={(e) => onUpdateSchool({ ...school, telepon: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-tabular text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email / Website</label>
            <input
              type="text"
              value={school.email}
              onChange={(e) => onUpdateSchool({ ...school, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>
        </div>
      </section>
      )}
    </div>
  );
};
