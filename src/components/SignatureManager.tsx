import React, { useState } from 'react';
import { PenTool, Trash2, Upload, ShieldCheck, FileSpreadsheet, Edit3, Copy } from 'lucide-react';
import {
  ColumnMapping,
  DigitalSignatures,
  SchoolIdentity,
  SignerSourceMode,
  StudentReportData,
} from '../types/rapor';
import { createAutoSchoolStampSvg } from '../utils/defaults';
import { SignaturePadModal } from './SignaturePadModal';

interface SignatureManagerProps {
  signatures: DigitalSignatures;
  school: SchoolIdentity;
  onUpdateSignatures: (next: DigitalSignatures) => void;
  sheetHeaders?: string[];
  mapping?: ColumnMapping | null;
  onUpdateMapping?: (next: ColumnMapping) => void;
  activeStudent?: StudentReportData | null;
}

export const SignatureManager: React.FC<SignatureManagerProps> = ({
  signatures,
  school,
  onUpdateSignatures,
  sheetHeaders = [],
  mapping = null,
  onUpdateMapping,
  activeStudent = null,
}) => {
  const [activePadTarget, setActivePadTarget] = useState<'waliKelas' | 'kepalaSekolah' | null>(null);

  const handleStampUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onUpdateSignatures({
        ...signatures,
        schoolStampDataUrl: reader.result as string,
        useAutoSchoolStamp: false,
      });
    };
    reader.readAsDataURL(file);
  };

  const setSignerSourceMode = (target: 'waliKelas' | 'kepalaSekolah', mode: SignerSourceMode) => {
    onUpdateSignatures({
      ...signatures,
      [target]: {
        ...signatures[target],
        sourceMode: mode,
      },
    });
  };

  const renderSourceToggle = (target: 'waliKelas' | 'kepalaSekolah', mode: SignerSourceMode) => (
    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0">
      <button
        type="button"
        onClick={() => setSignerSourceMode(target, 'sheet')}
        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
          mode === 'sheet'
            ? 'bg-white text-teal-800 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <FileSpreadsheet className="h-3.5 w-3.5" />
        <span>Dari Google Sheet</span>
      </button>
      <button
        type="button"
        onClick={() => setSignerSourceMode(target, 'manual')}
        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
          mode === 'manual'
            ? 'bg-white text-teal-800 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Edit3 className="h-3.5 w-3.5" />
        <span>Input Manual</span>
      </button>
    </div>
  );

  const renderSignerCard = (options: {
    target: 'waliKelas' | 'kepalaSekolah';
    title: string;
    subtitle: string;
    nameMapKey: 'waliKelasName' | 'kepalaSekolahName';
    nipMapKey: 'waliKelasNip' | 'kepalaSekolahNip';
    sheetName?: string;
    sheetNip?: string;
  }) => {
    const { target, title, subtitle, nameMapKey, nipMapKey, sheetName, sheetNip } = options;
    const signer = signatures[target];
    const mode: SignerSourceMode = signer.sourceMode ?? 'sheet';

    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
          {renderSourceToggle(target, mode)}
        </div>

        {mode === 'sheet' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Kolom Nama di Google Sheet
                </label>
                {mapping && onUpdateMapping ? (
                  <select
                    value={mapping[nameMapKey]}
                    onChange={(e) => onUpdateMapping({ ...mapping, [nameMapKey]: e.target.value })}
                    className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
                  >
                    <option value="">-- Tidak dipakai (cadangan manual) --</option>
                    {sheetHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-500">
                    Sheet belum dimuat
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Kolom NIP / NIY di Google Sheet
                </label>
                {mapping && onUpdateMapping ? (
                  <select
                    value={mapping[nipMapKey]}
                    onChange={(e) => onUpdateMapping({ ...mapping, [nipMapKey]: e.target.value })}
                    className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
                  >
                    <option value="">-- Tidak dipakai --</option>
                    {sheetHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-500">
                    Sheet belum dimuat
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              {sheetName ? (
                <div>
                  <span className="text-slate-500">Terbaca dari Sheet: </span>
                  <span className="font-semibold text-slate-900">{sheetName}</span>
                  <span className="mx-1.5 text-slate-300">·</span>
                  <span className="font-tabular text-slate-700">
                    {signer.nipLabel || 'NIY.'} {sheetNip || '-'}
                  </span>
                </div>
              ) : (
                <div className="text-slate-600">
                  Kolom sheet kosong — otomatis memakai data manual:{' '}
                  <span className="font-semibold text-slate-900">{signer.name}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setSignerSourceMode(target, 'manual')}
                className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
              >
                Ubah ke Manual
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Label Jabatan</label>
                <input
                  type="text"
                  value={signer.titleLabel}
                  onChange={(e) =>
                    onUpdateSignatures({
                      ...signatures,
                      [target]: { ...signer, titleLabel: e.target.value },
                    })
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Label Nomor Induk</label>
                <select
                  value={signer.nipLabel}
                  onChange={(e) =>
                    onUpdateSignatures({
                      ...signatures,
                      [target]: { ...signer, nipLabel: e.target.value },
                    })
                  }
                  className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
                >
                  <option value="NIY.">NIY.</option>
                  <option value="NIP.">NIP.</option>
                  <option value="NUPTK.">NUPTK.</option>
                </select>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Lengkap & Gelar</label>
                <input
                  type="text"
                  value={signer.name}
                  onChange={(e) =>
                    onUpdateSignatures({
                      ...signatures,
                      [target]: { ...signer, name: e.target.value },
                    })
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nomor NIP / NIY</label>
                <input
                  type="text"
                  value={signer.nip}
                  onChange={(e) =>
                    onUpdateSignatures({
                      ...signatures,
                      [target]: { ...signer, nip: e.target.value },
                    })
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 font-tabular text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Label Jabatan</label>
                <input
                  type="text"
                  value={signer.titleLabel}
                  onChange={(e) =>
                    onUpdateSignatures({
                      ...signatures,
                      [target]: { ...signer, titleLabel: e.target.value },
                    })
                  }
                  className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Label Nomor Induk</label>
                <select
                  value={signer.nipLabel}
                  onChange={(e) =>
                    onUpdateSignatures({
                      ...signatures,
                      [target]: { ...signer, nipLabel: e.target.value },
                    })
                  }
                  className="select-field h-9 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs text-slate-900"
                >
                  <option value="NIY.">NIY.</option>
                  <option value="NIP.">NIP.</option>
                  <option value="NUPTK.">NUPTK.</option>
                </select>
              </div>
            </div>

            {sheetName && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-600">
                  Data di Google Sheet: <strong className="text-slate-800">{sheetName}</strong>
                  {sheetNip ? ` (${sheetNip})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSignatures({
                      ...signatures,
                      [target]: {
                        ...signer,
                        name: sheetName,
                        nip: sheetNip ?? '',
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  Salin ke Input Manual
                </button>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <div className="flex h-20 w-48 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3">
            {signer.signatureDataUrl ? (
              <img
                src={signer.signatureDataUrl}
                alt={`TTD ${title}`}
                className="max-h-16 max-w-full object-contain"
              />
            ) : (
              <span className="text-xs text-slate-400">Belum ada goresan TTD</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActivePadTarget(target)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
            >
              <PenTool className="h-3.5 w-3.5" />
              Gambar / Unggah TTD
            </button>
            {signer.signatureDataUrl && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSignatures({
                    ...signatures,
                    [target]: { ...signer, signatureDataUrl: null },
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </button>
            )}
          </div>
        </div>
      </section>
    );
  };

  const activeSigner =
    activePadTarget === 'waliKelas' ? signatures.waliKelas : signatures.kepalaSekolah;
  const activeSheetSignerName =
    activePadTarget === 'waliKelas'
      ? activeStudent?.waliKelasName
      : activeStudent?.kepalaSekolahName;
  const modalSignerName =
    (activeSigner?.sourceMode ?? 'sheet') === 'sheet' && activeSheetSignerName
      ? activeSheetSignerName
      : activeSigner?.name || '';

  const isStampEnabled = signatures.showSchoolStamp !== false;

  const previewStampUrl = !isStampEnabled
    ? null
    : signatures.schoolStampDataUrl
    ? signatures.schoolStampDataUrl
    : signatures.useAutoSchoolStamp
    ? createAutoSchoolStampSvg(school.namaSekolah, school.kabupatenKota, '#1D4ED8')
    : null;

  return (
    <div className="space-y-6">
      {renderSignerCard({
        target: 'waliKelas',
        title: 'Tanda Tangan Wali Kelas',
        subtitle: 'Ditampilkan pada bagian kanan bawah di setiap halaman rapor siswa.',
        nameMapKey: 'waliKelasName',
        nipMapKey: 'waliKelasNip',
        sheetName: activeStudent?.waliKelasName,
        sheetNip: activeStudent?.waliKelasNip,
      })}

      {renderSignerCard({
        target: 'kepalaSekolah',
        title: 'Tanda Tangan Kepala Sekolah',
        subtitle: 'Ditampilkan pada bagian bawah beserta stempel resmi sekolah.',
        nameMapKey: 'kepalaSekolahName',
        nipMapKey: 'kepalaSekolahNip',
        sheetName: activeStudent?.kepalaSekolahName,
        sheetNip: activeStudent?.kepalaSekolahNip,
      })}

      {/* Stempel Sekolah & QR Verifikasi */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Stempel Sekolah & Verifikasi Digital
          </h2>

          <button
            type="button"
            role="switch"
            aria-checked={isStampEnabled}
            onClick={() =>
              onUpdateSignatures({
                ...signatures,
                showSchoolStamp: !isStampEnabled,
              })
            }
            className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <span>Tampilkan Stempel Sekolah</span>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                isStampEnabled ? 'bg-teal-700' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  isStampEnabled ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>

        <div className={`flex flex-wrap items-center gap-5 ${isStampEnabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2">
            {previewStampUrl ? (
              <img
                src={previewStampUrl}
                alt="Pratinjau Stempel Sekolah"
                style={{ opacity: signatures.stampOpacity }}
                className="h-20 w-20 object-contain"
              />
            ) : (
              <span className="text-[11px] text-slate-400 text-center">
                {isStampEnabled ? 'Tanpa Stempel' : 'Nonaktif'}
              </span>
            )}
          </div>

          <div className="flex-1 min-w-[220px] space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                Unggah Stempel PNG Transparan
                <input
                  type="file"
                  accept="image/png,image/webp,image/svg+xml"
                  onChange={handleStampUpload}
                  disabled={!isStampEnabled}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                disabled={!isStampEnabled}
                onClick={() =>
                  onUpdateSignatures({
                    ...signatures,
                    schoolStampDataUrl: null,
                    useAutoSchoolStamp: !signatures.useAutoSchoolStamp,
                  })
                }
                className={`rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                  signatures.useAutoSchoolStamp && !signatures.schoolStampDataUrl
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {signatures.useAutoSchoolStamp && !signatures.schoolStampDataUrl
                  ? 'Stempel Otomatis Aktif'
                  : 'Pakai Stempel Otomatis'}
              </button>
            </div>

            <div className="flex items-center gap-3 max-w-xs">
              <span className="text-xs text-slate-600 whitespace-nowrap">
                Kepekatan Stempel: <strong className="font-tabular">{Math.round(signatures.stampOpacity * 100)}%</strong>
              </span>
              <input
                type="range"
                min={0.3}
                max={1}
                step={0.05}
                disabled={!isStampEnabled}
                value={signatures.stampOpacity}
                onChange={(e) =>
                  onUpdateSignatures({ ...signatures, stampOpacity: parseFloat(e.target.value) })
                }
                className="w-full accent-teal-700"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
            <ShieldCheck className="h-4 w-4 text-teal-700" />
            <span>Catatan Verifikasi QR Code Rapor</span>
          </div>
          <input
            type="text"
            value={signatures.qrVerificationNote}
            onChange={(e) =>
              onUpdateSignatures({ ...signatures, qrVerificationNote: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>
      </section>

      <SignaturePadModal
        isOpen={activePadTarget !== null}
        title={
          activePadTarget === 'waliKelas'
            ? 'Tanda Tangan Digital Wali Kelas'
            : 'Tanda Tangan Digital Kepala Sekolah'
        }
        signerName={modalSignerName}
        initialDataUrl={activeSigner?.signatureDataUrl || null}
        onClose={() => setActivePadTarget(null)}
        onSave={(dataUrl) => {
          if (!activePadTarget) return;
          onUpdateSignatures({
            ...signatures,
            [activePadTarget]: {
              ...signatures[activePadTarget],
              signatureDataUrl: dataUrl,
            },
          });
        }}
      />
    </div>
  );
};
