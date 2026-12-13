import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DigitalSignatures,
  ReportTemplateSettings,
  SchoolIdentity,
  StudentReportData,
} from '../types/rapor';
import { createAutoSchoolStampSvg } from '../utils/defaults';
import { renderTextWithEnglishItalics } from '../utils/englishItalicFormatter';
import { buildVerificationHash, generateVerificationQrDataUrl } from '../utils/pdfExporter';

interface ReportCardDocumentProps {
  student: StudentReportData;
  school: SchoolIdentity;
  template: ReportTemplateSettings;
  signatures: DigitalSignatures;
  id?: string;
  isPreview?: boolean;
}

type PageBlock =
  | { kind: 'header' }
  | { kind: 'intrakurikuler'; showHeading: boolean; startIdx: number; endIdx: number; empty?: boolean }
  | { kind: 'kokurikuler'; showHeading: boolean; startIdx: number; endIdx: number }
  | { kind: 'p5'; showHeading: boolean; startIdx: number; endIdx: number }
  | { kind: 'ekskul'; showHeading: boolean; startIdx: number; endIdx: number; empty?: boolean }
  | { kind: 'attendance' }
  | { kind: 'teacherNote' }
  | { kind: 'closing' };

const P5_PREDICATE_LABEL: Record<string, string> = {
  BB: 'BB (Belum Berkembang)',
  MB: 'MB (Mulai Berkembang)',
  BSH: 'BSH (Berkembang Sesuai Harapan)',
  SB: 'SB (Sangat Berkembang)',
};

function clampMarginMm(val: number | undefined): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 15;
  return Math.max(5, Math.min(40, val));
}

function normalizeCellText(val?: string): string {
  const t = (val ?? '')
    .replace(/[\r\n\u00A0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return !t || /^[-–—]+$/.test(t) ? '' : t;
}

export const ReportCardDocument: React.FC<ReportCardDocumentProps> = ({
  student,
  school,
  template,
  signatures,
  id,
  isPreview = false,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [fontsReadyTick, setFontsReadyTick] = useState(0);
  const [pages, setPages] = useState<PageBlock[][] | null>(null);
  const lastSignatureRef = useRef<string>('');

  const verificationCode = buildVerificationHash(student, school);

  const effectiveSchoolName = student.sekolah || school.namaSekolah;
  const effectiveSchoolAddress = student.alamatSekolah || school.alamat;
  const useSheetWali = (signatures.waliKelas.sourceMode ?? 'sheet') === 'sheet';
  const useSheetKs = (signatures.kepalaSekolah.sourceMode ?? 'sheet') === 'sheet';
  const hasSheetWaliName = useSheetWali && Boolean(student.waliKelasName);
  const hasSheetKsName = useSheetKs && Boolean(student.kepalaSekolahName);

  const effectiveWaliName = hasSheetWaliName ? student.waliKelasName! : signatures.waliKelas.name;
  const effectiveWaliNip = hasSheetWaliName
    ? student.waliKelasNip || ''
    : useSheetWali && student.waliKelasNip
    ? student.waliKelasNip
    : signatures.waliKelas.nip;
  const effectiveKsName = hasSheetKsName ? student.kepalaSekolahName! : signatures.kepalaSekolah.name;
  const effectiveKsNip = hasSheetKsName
    ? student.kepalaSekolahNip || ''
    : useSheetKs && student.kepalaSekolahNip
    ? student.kepalaSekolahNip
    : signatures.kepalaSekolah.nip;
  const fullKelas = student.namaKelas
    ? student.namaKelas.trim().length <= 2
      ? `${student.kelas}${student.namaKelas.trim()}`
      : `${student.kelas} ${student.namaKelas.trim().replace(/\s+/g, ' ')}`
    : student.kelas;
  const formattedFase = /^fase\s+/i.test(student.fase) ? student.fase : `Fase ${student.fase}`;
  const formatHari = (v: string) => (!v || v === '-' ? '- hari' : `${v} hari`);

  useEffect(() => {
    let active = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready
        .then(() => {
          if (active) setFontsReadyTick((t) => t + 1);
        })
        .catch(() => {
          // Ignore font readiness check failure
        });
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!template.showDigitalQr) {
      setQrDataUrl('');
      return;
    }
    const signer = effectiveKsName || effectiveWaliName || effectiveSchoolName;
    generateVerificationQrDataUrl(student, school, signer, template.issueDate)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [
    template.showDigitalQr,
    template.issueDate,
    student,
    school,
    effectiveKsName,
    effectiveWaliName,
    effectiveSchoolName,
  ]);

  const isF4 = template.paperSize === 'F4';
  const isSdAnakSaleh = template.preset === 'sd_anak_saleh' || (template.preset as string) === 'modern';
  const isBskap = template.preset === 'bskap' || isSdAnakSaleh;
  const isMinimalis = template.preset === 'minimalis';
  const isKemendikbud = template.preset === 'kemendikbud' || isBskap;

  const fontClass =
    template.fontFamily === 'serif'
      ? 'font-report-serif'
      : isBskap
      ? 'font-report-arial'
      : 'font-report-sans';
  const numClass = isBskap ? 'tabular-nums' : 'font-tabular';
  const padY = isBskap
    ? template.compactMode
      ? 'py-[2px] px-1.5'
      : 'py-[3px] px-2'
    : template.compactMode
    ? 'py-1 px-2'
    : 'py-1.5 px-2.5';

  const isStampEnabled = signatures.showSchoolStamp !== false;
  const stampSrc = !isStampEnabled
    ? null
    : signatures.schoolStampDataUrl
    ? signatures.schoolStampDataUrl
    : signatures.useAutoSchoolStamp
    ? createAutoSchoolStampSvg(effectiveSchoolName, school.kabupatenKota, '#1D4ED8')
    : null;

  const borderColor = isBskap ? '#000000' : isKemendikbud ? '#0F172A' : isMinimalis ? '#CBD5E1' : '#94A3B8';
  const tableHeaderBg = isBskap ? '#D5DCE4' : isKemendikbud ? '#F1F5F9' : '#F8FAFC';
  const tableHeaderText = '#000000';

  const paperWidth = isF4 ? '215mm' : '210mm';
  const paperHeight = isF4 ? '330mm' : '297mm';
  const topMm = clampMarginMm(template.marginTopMm);
  const bottomMm = clampMarginMm(template.marginBottomMm);
  const leftMm = clampMarginMm(template.marginLeftMm);
  const rightMm = clampMarginMm(template.marginRightMm);
  const pagePadding = `${topMm}mm ${rightMm}mm ${bottomMm}mm ${leftMm}mm`;
  const sectionGapPx = isBskap ? 11 : 10;

  // Penomoran huruf dinamis untuk bagian B, C, D, E, F
  let sectionIndex = 1; // A = Intrakurikuler
  const nextSectionLetter = () => {
    const letter = String.fromCharCode(65 + sectionIndex);
    sectionIndex += 1;
    return letter;
  };

  const kokurikulerLetter =
    template.showKokurikulerSection && student.kokurikuler.length > 0 ? nextSectionLetter() : null;
  const p5Letter = template.showP5Section && student.p5Projects.length > 0 ? nextSectionLetter() : null;
  const ekskulLetter = template.showEkskulSection ? nextSectionLetter() : null;
  const attendanceLetter = template.showAttendanceSection ? nextSectionLetter() : null;
  const teacherNoteLetter = template.showTeacherNote ? nextSectionLetter() : null;
  const parentResponseLetter = template.showParentResponseBox ? nextSectionLetter() : null;

  const useTwoPageLayout = isBskap || template.showParentResponseBox;

  // Measurement refs for automatic page pagination
  const pageInnerBoxRef = useRef<HTMLDivElement | null>(null);
  const headerMeasureRef = useRef<HTMLDivElement | null>(null);
  const secATitleRef = useRef<HTMLDivElement | null>(null);
  const secATableRef = useRef<HTMLTableElement | null>(null);
  const secBTitleRef = useRef<HTMLDivElement | null>(null);
  const secBTableRef = useRef<HTMLTableElement | null>(null);
  const secP5TitleRef = useRef<HTMLDivElement | null>(null);
  const secP5TableRef = useRef<HTMLTableElement | null>(null);
  const secCTitleRef = useRef<HTMLDivElement | null>(null);
  const secCTableRef = useRef<HTMLTableElement | null>(null);
  const secDRef = useRef<HTMLDivElement | null>(null);
  const secERef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef<HTMLDivElement | null>(null);
  const qrMeasureRef = useRef<HTMLDivElement | null>(null);
  const footerMeasureRef = useRef<HTMLDivElement | null>(null);

  const renderKopSurat = () => {
    if (!template.showKopSurat) return null;
    return (
      <header
        style={{
          borderBottom: isKemendikbud ? '3px double #0F172A' : '1.5px solid #CBD5E1',
          paddingBottom: '8px',
          marginBottom: '12px',
        }}
      >
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center">
            {school.logoDataUrl ? (
              <img
                src={school.logoDataUrl}
                alt={`Logo ${effectiveSchoolName}`}
                style={{ maxHeight: '64px', maxWidth: '64px', objectFit: 'contain' }}
              />
            ) : (
              <svg viewBox="0 0 64 64" className="h-14 w-14">
                <circle cx="32" cy="32" r="29" fill="none" stroke="#0F172A" strokeWidth="2.5" />
                <path
                  d="M18 24 C24 20, 30 22, 32 25 C34 22, 40 20, 46 24 L46 44 C40 41, 34 42, 32 45 C30 42, 24 41, 18 44 Z"
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <line x1="32" y1="25" x2="32" y2="45" stroke="#0F172A" strokeWidth="1.5" />
                <circle cx="32" cy="16" r="3.5" fill="#0F172A" />
              </svg>
            )}
          </div>

          <div className="flex-1 text-center">
            {school.kopHeaderLine1 && (
              <div style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.04em', color: '#334155' }}>
                {school.kopHeaderLine1}
              </div>
            )}
            {school.kopHeaderLine2 && (
              <div style={{ fontSize: '11.5px', fontWeight: 700, letterSpacing: '0.04em', color: '#1E293B' }}>
                {school.kopHeaderLine2}
              </div>
            )}
            <div
              style={{
                fontSize: '16px',
                fontWeight: 700,
                letterSpacing: '0.02em',
                color: '#0F172A',
                marginTop: '1px',
              }}
            >
              {effectiveSchoolName}
            </div>
            <div style={{ fontSize: '9.5px', color: '#475569', marginTop: '2px', lineHeight: 1.35 }}>
              {[effectiveSchoolAddress, school.kecamatan ? `Kec. ${school.kecamatan}` : '', school.kabupatenKota, school.kodePos]
                .filter(Boolean)
                .join(', ')}
              <br />
              {[
                school.npsn ? `NPSN: ${school.npsn}` : '',
                school.telepon ? `Telp: ${school.telepon}` : '',
                school.email ? `Email: ${school.email}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
        </div>
      </header>
    );
  };

  const renderHeaderBlock = () => (
    <div style={{ margin: 0, paddingBottom: isBskap ? '12px' : '12px' }}>
      {renderKopSurat()}

      {/* JUDUL RAPOR */}
      <div className="text-center" style={{ marginBottom: isBskap ? '10px' : '12px' }}>
        <h1
          style={{
            fontSize: isBskap ? '24pt' : '14px',
            fontWeight: 700,
            lineHeight: 1.15,
            letterSpacing: isBskap ? '0.01em' : '0.03em',
            color: '#000000',
            margin: 0,
          }}
        >
          {template.reportTitle || 'LAPORAN HASIL BELAJAR (RAPOR)'}
        </h1>
        {template.reportSubtitle && (
          <p
            style={{
              fontSize: '10px',
              fontWeight: 600,
              color: '#475569',
              marginTop: '2px',
              marginBottom: 0,
              letterSpacing: '0.06em',
            }}
          >
            {template.reportSubtitle}
          </p>
        )}
      </div>

      {/* IDENTITAS PESERTA DIDIK */}
      {template.showStudentIdentityGrid && (
        <div
          style={{
            padding: '2px 0',
            backgroundColor: 'transparent',
            border: 'none',
            borderRadius: '0',
            fontSize: isBskap ? '11pt' : '10.2px',
            lineHeight: isBskap ? 1.3 : 1.4,
          }}
        >
          <div className="grid grid-cols-12 gap-x-4 gap-y-0.5">
            <div className="col-span-7 space-y-0.5">
              <div className="flex">
                <span style={{ width: isBskap ? '102px' : '96px', color: '#000000', flexShrink: 0 }}>
                  Nama Murid
                </span>
                <span style={{ width: '12px', flexShrink: 0 }}>:</span>
                <span style={{ fontWeight: isBskap ? 400 : 700 }}>{student.nama}</span>
              </div>
              <div className="flex">
                <span style={{ width: isBskap ? '102px' : '96px', color: '#000000', flexShrink: 0 }}>
                  {student.nis && student.nis !== '-' ? 'NIS / NISN' : 'NISN'}
                </span>
                <span style={{ width: '12px', flexShrink: 0 }}>:</span>
                <span className={numClass}>
                  {student.nis && student.nis !== '-' ? `${student.nis} / ${student.nisn}` : student.nisn}
                </span>
              </div>
              <div className="flex">
                <span style={{ width: isBskap ? '102px' : '96px', color: '#000000', flexShrink: 0 }}>Sekolah</span>
                <span style={{ width: '12px', flexShrink: 0 }}>:</span>
                <span>{effectiveSchoolName}</span>
              </div>
              <div className="flex">
                <span style={{ width: isBskap ? '102px' : '96px', color: '#000000', flexShrink: 0 }}>Alamat</span>
                <span style={{ width: '12px', flexShrink: 0 }}>:</span>
                <span>{effectiveSchoolAddress}</span>
              </div>
            </div>

            <div className="col-span-5 space-y-0.5">
              <div className="flex">
                <span style={{ width: isBskap ? '116px' : '98px', color: '#000000', flexShrink: 0 }}>Kelas</span>
                <span style={{ width: '12px', flexShrink: 0 }}>:</span>
                <span style={{ fontWeight: isBskap ? 400 : 600 }}>{fullKelas}</span>
              </div>
              <div className="flex">
                <span style={{ width: isBskap ? '116px' : '98px', color: '#000000', flexShrink: 0 }}>Fase</span>
                <span style={{ width: '12px', flexShrink: 0 }}>:</span>
                <span>{formattedFase}</span>
              </div>
              <div className="flex">
                <span style={{ width: isBskap ? '116px' : '98px', color: '#000000', flexShrink: 0 }}>Semester</span>
                <span style={{ width: '12px', flexShrink: 0 }}>:</span>
                <span>{student.semester}</span>
              </div>
              <div className="flex">
                <span style={{ width: isBskap ? '116px' : '98px', color: '#000000', flexShrink: 0 }}>
                  Tahun Pelajaran
                </span>
                <span style={{ width: '12px', flexShrink: 0 }}>:</span>
                <span className={numClass}>{student.tahunPelajaran}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderSectionTitle = (title: string, isP5 = false) => (
    <h2
      style={{
        fontSize: isP5 ? '10.8px' : isBskap ? '13pt' : '10.8px',
        fontWeight: 700,
        color: isP5 ? '#0F172A' : '#000000',
        margin: 0,
        paddingBottom: '4px',
        lineHeight: 1.25,
      }}
    >
      {title}
    </h2>
  );

  const renderIntrakurikulerTable = (startIdx: number, endIdx: number, empty = false) => {
    const slice = empty ? [] : student.subjects.slice(startIdx, endIdx);
    return (
      <table
        style={{
          width: '100%',
          tableLayout: 'fixed',
          wordWrap: 'break-word',
          overflowWrap: 'break-word',
          borderCollapse: 'collapse',
          fontSize: isBskap ? '11pt' : '9.5px',
          lineHeight: isBskap ? 1.25 : 1.35,
        }}
      >
        <thead>
          <tr style={{ backgroundColor: tableHeaderBg, color: tableHeaderText, fontWeight: 700 }}>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '6%' : '30px',
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              No.
            </th>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '21.5%' : '23%',
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              Mata Pelajaran
            </th>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '14%' : '70px',
                textAlign: 'center',
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
            >
              Nilai Akhir
            </th>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '58.5%' : undefined,
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              Capaian Kompetensi
            </th>
          </tr>
        </thead>
        <tbody>
          {empty ? (
            <tr>
              <td
                colSpan={4}
                className="py-4 text-center"
                style={{ border: `1px solid ${borderColor}`, color: '#64748B' }}
              >
                Belum ada kolom mata pelajaran yang dipetakan.
              </td>
            </tr>
          ) : (
            slice.map((subj, localIdx) => {
              const idx = startIdx + localIdx;
              const maxText = normalizeCellText(subj.maxDescription);
              const minText = normalizeCellText(subj.minDescription);
              const hasBothMaxMin = Boolean(maxText && minText);
              const singleDesc = maxText || minText || normalizeCellText(subj.description);
              return (
                <tr
                  key={subj.id}
                  style={{
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  <td
                    className={`${padY} ${numClass}`}
                    style={{
                      border: `1px solid ${borderColor}`,
                      textAlign: 'center',
                      verticalAlign: 'middle',
                    }}
                  >
                    {idx + 1}
                  </td>
                  <td
                    className={padY}
                    style={{
                      border: `1px solid ${borderColor}`,
                      verticalAlign: 'middle',
                      fontWeight: isBskap ? 400 : 600,
                    }}
                  >
                    {subj.name}
                  </td>
                  <td
                    className={`${padY} ${numClass}`}
                    style={{
                      border: `1px solid ${borderColor}`,
                      textAlign: 'center',
                      fontWeight: isBskap ? 400 : 600,
                      fontSize: isBskap ? '11pt' : '10px',
                      verticalAlign: 'middle',
                    }}
                  >
                    {subj.score || '-'}
                  </td>
                  <td
                    style={{
                      border: `1px solid ${borderColor}`,
                      padding: 0,
                      verticalAlign: hasBothMaxMin ? 'top' : 'middle',
                      textAlign: hasBothMaxMin || singleDesc ? 'justify' : 'center',
                      color: '#000000',
                      lineHeight: isBskap ? 1.25 : 1.35,
                    }}
                  >
                    {hasBothMaxMin ? (
                      <div>
                        <div className={padY} style={{ textAlign: 'justify' }}>
                          {renderTextWithEnglishItalics(maxText, template.autoItalicEnglish !== false)}
                        </div>
                        <div
                          className={padY}
                          style={{
                            borderTop: `1px solid ${borderColor}`,
                            textAlign: 'justify',
                          }}
                        >
                          {renderTextWithEnglishItalics(minText, template.autoItalicEnglish !== false)}
                        </div>
                      </div>
                    ) : (
                      <div className={padY} style={{ textAlign: singleDesc ? 'justify' : 'center' }}>
                        {singleDesc
                          ? renderTextWithEnglishItalics(singleDesc, template.autoItalicEnglish !== false)
                          : '-'}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    );
  };

  const renderKokurikulerTable = (startIdx: number, endIdx: number) => {
    const slice = student.kokurikuler.slice(startIdx, endIdx);
    return (
      <table
        style={{
          width: '100%',
          tableLayout: 'fixed',
          wordWrap: 'break-word',
          overflowWrap: 'break-word',
          borderCollapse: 'collapse',
          fontSize: isBskap ? '11pt' : '9.5px',
          lineHeight: isBskap ? 1.25 : 1.35,
        }}
      >
        <thead>
          <tr style={{ backgroundColor: tableHeaderBg, color: tableHeaderText, fontWeight: 700 }}>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '6%' : '30px',
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              No.
            </th>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '31.5%' : '34%',
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              Dimensi
            </th>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '62.5%' : undefined,
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              Capaian Alur Perkembangan Kompetensi
            </th>
          </tr>
        </thead>
        <tbody>
          {slice.map((k, localIdx) => {
            const idx = startIdx + localIdx;
            const dimensiText = normalizeCellText(k.dimensi);
            const capaianText = normalizeCellText(k.capaian);
            return (
              <tr key={k.id}>
                <td
                  className={`${padY} ${numClass} text-center`}
                  style={{ border: `1px solid ${borderColor}`, verticalAlign: 'middle' }}
                >
                  {idx + 1}
                </td>
                <td
                  className={padY}
                  style={{
                    border: `1px solid ${borderColor}`,
                    fontWeight: isBskap ? 400 : 500,
                    verticalAlign: 'middle',
                  }}
                >
                  {dimensiText || '-'}
                </td>
                <td
                  className={padY}
                  style={{
                    border: `1px solid ${borderColor}`,
                    lineHeight: isBskap ? 1.25 : 1.35,
                    verticalAlign: 'middle',
                    textAlign: capaianText ? 'justify' : 'center',
                  }}
                >
                  {capaianText
                    ? renderTextWithEnglishItalics(capaianText, template.autoItalicEnglish !== false)
                    : '-'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  };

  const renderP5Table = (startIdx: number, endIdx: number) => {
    const slice = student.p5Projects.slice(startIdx, endIdx);
    return (
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
        <thead>
          <tr style={{ backgroundColor: tableHeaderBg, color: tableHeaderText, fontWeight: 700 }}>
            <th className={padY} style={{ border: `1px solid ${borderColor}`, width: '28%', textAlign: 'left', fontWeight: 700 }}>
              Tema / Proyek
            </th>
            <th className={padY} style={{ border: `1px solid ${borderColor}`, width: '22%', textAlign: 'left', fontWeight: 700 }}>
              Dimensi
            </th>
            <th className={padY} style={{ border: `1px solid ${borderColor}`, width: '16%', textAlign: 'center', fontWeight: 700 }}>
              Capaian
            </th>
            <th className={padY} style={{ border: `1px solid ${borderColor}`, textAlign: 'left', fontWeight: 700 }}>
              Catatan Proses
            </th>
          </tr>
        </thead>
        <tbody>
          {slice.map((proj) => (
            <tr key={proj.id}>
              <td className={padY} style={{ border: `1px solid ${borderColor}`, fontWeight: 600 }}>
                {proj.theme}
              </td>
              <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                {proj.dimensions || '-'}
              </td>
              <td className={`${padY} text-center font-semibold`} style={{ border: `1px solid ${borderColor}` }}>
                {P5_PREDICATE_LABEL[proj.predicate.toUpperCase()] || proj.predicate}
              </td>
              <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                {proj.description || '-'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  const renderEkskulTable = (startIdx: number, endIdx: number, empty = false) => {
    const slice = empty ? [] : student.extracurriculars.slice(startIdx, endIdx);
    return (
      <table
        style={{
          width: '100%',
          tableLayout: 'fixed',
          wordWrap: 'break-word',
          overflowWrap: 'break-word',
          borderCollapse: 'collapse',
          fontSize: isBskap ? '11pt' : '9.5px',
          lineHeight: isBskap ? 1.25 : 1.35,
        }}
      >
        <thead>
          <tr style={{ backgroundColor: tableHeaderBg, color: tableHeaderText, fontWeight: 700 }}>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '6%' : '30px',
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              No.
            </th>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '20%' : '28%',
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              Ekstrakurikuler
            </th>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '15%' : '14%',
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              Pencapaian
            </th>
            <th
              className={padY}
              style={{
                border: `1px solid ${borderColor}`,
                width: isBskap ? '59%' : undefined,
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              Keterangan
            </th>
          </tr>
        </thead>
        <tbody>
          {empty ? (
            <tr>
              <td className={`${padY} ${numClass} text-center`} style={{ border: `1px solid ${borderColor}` }}>
                1
              </td>
              <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                -
              </td>
              <td className={`${padY} text-center`} style={{ border: `1px solid ${borderColor}` }}>
                -
              </td>
              <td className={`${padY} text-center`} style={{ border: `1px solid ${borderColor}` }}>
                -
              </td>
            </tr>
          ) : (
            slice.map((ek, localIdx) => {
              const idx = startIdx + localIdx;
              const descText = normalizeCellText(ek.description);
              return (
                <tr key={ek.id}>
                  <td className={`${padY} ${numClass} text-center`} style={{ border: `1px solid ${borderColor}` }}>
                    {idx + 1}
                  </td>
                  <td
                    className={padY}
                    style={{ border: `1px solid ${borderColor}`, fontWeight: isBskap ? 400 : 500 }}
                  >
                    {ek.name}
                  </td>
                  <td className={`${padY} text-center`} style={{ border: `1px solid ${borderColor}` }}>
                    {ek.predicate || '-'}
                  </td>
                  <td
                    className={padY}
                    style={{
                      border: `1px solid ${borderColor}`,
                      textAlign: descText ? 'justify' : 'center',
                    }}
                  >
                    {descText
                      ? renderTextWithEnglishItalics(descText, template.autoItalicEnglish !== false)
                      : '-'}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    );
  };

  const renderAttendanceSection = () => {
    if (!attendanceLetter) return null;
    return (
      <section style={{ margin: 0, paddingBottom: `${sectionGapPx}px` }}>
        {renderSectionTitle(`${attendanceLetter}. KETIDAKHADIRAN`)}
        <table
          style={{
            width: isBskap ? '50%' : '52%',
            borderCollapse: 'collapse',
            fontSize: isBskap ? '11pt' : '9.5px',
            lineHeight: isBskap ? 1.25 : 1.35,
          }}
        >
          <tbody>
            <tr>
              <td className={padY} style={{ border: `1px solid ${borderColor}`, width: '54%' }}>
                Sakit
              </td>
              <td className={`${padY} ${numClass} text-center`} style={{ border: `1px solid ${borderColor}` }}>
                {formatHari(student.attendance.sakit)}
              </td>
            </tr>
            <tr>
              <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                Izin
              </td>
              <td className={`${padY} ${numClass} text-center`} style={{ border: `1px solid ${borderColor}` }}>
                {formatHari(student.attendance.izin)}
              </td>
            </tr>
            <tr>
              <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                Tanpa Keterangan
              </td>
              <td className={`${padY} ${numClass} text-center`} style={{ border: `1px solid ${borderColor}` }}>
                {formatHari(student.attendance.alpa)}
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    );
  };

  const renderTeacherNoteSection = () => {
    if (!teacherNoteLetter) return null;
    return (
      <section style={{ margin: 0, paddingBottom: `${sectionGapPx}px` }}>
        {renderSectionTitle(`${teacherNoteLetter}. CATATAN WALI KELAS`)}
        <div
          className="report-auto-height"
          style={{
            border: `1px solid ${borderColor}`,
            padding: isBskap ? '5px 8px' : '7px 10px',
            fontSize: isBskap ? '11pt' : '9.5px',
            lineHeight: isBskap ? 1.3 : 1.45,
            minHeight: isBskap ? '34px' : '42px',
            backgroundColor: '#FFFFFF',
            textAlign: 'justify',
          }}
        >
          {renderTextWithEnglishItalics(
            normalizeCellText(student.teacherNote) || student.teacherNote,
            template.autoItalicEnglish !== false
          )}
          {template.showPromotionStatus && student.promotionStatus && (
            <div
              style={{
                marginTop: '6px',
                paddingTop: '5px',
                borderTop: '1px dashed #CBD5E1',
                fontWeight: 700,
                textAlign: 'left',
              }}
            >
              Keterangan: {student.promotionStatus}
            </div>
          )}
        </div>
      </section>
    );
  };

  const renderPageFooter = (pageNumber: number) => {
    if (!template.showPageFooter) return null;
    return (
      <div
        className={`flex items-center justify-between pt-2 ${isBskap ? 'font-report-times' : ''}`}
        style={{
          fontSize: isBskap ? '8pt' : '8.5px',
          color: '#000000',
          borderTop: isBskap ? 'none' : '1px solid #E2E8F0',
        }}
      >
        <div className={isBskap ? 'tabular-nums' : 'font-tabular'}>
          {fullKelas} | {student.nama} | {student.nisn}
        </div>
        <div className={isBskap ? 'tabular-nums' : 'font-tabular'}>Halaman : {pageNumber}</div>
      </div>
    );
  };

  const renderWatermark = () => {
    if (!template.showWatermark) return null;
    return (
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          opacity: 0.04,
          zIndex: 0,
        }}
      >
        {school.logoDataUrl ? (
          <img
            src={school.logoDataUrl}
            alt=""
            style={{ width: '95mm', height: '95mm', objectFit: 'contain' }}
          />
        ) : (
          <svg viewBox="0 0 120 120" style={{ width: '95mm', height: '95mm' }}>
            <circle cx="60" cy="60" r="52" fill="none" stroke="#0F172A" strokeWidth="4" />
            <circle cx="60" cy="60" r="42" fill="none" stroke="#0F172A" strokeWidth="1.5" />
            <path
              d="M60 28 L72 52 L96 55 L78 72 L82 96 L60 84 L38 96 L42 72 L24 55 L48 52 Z"
              fill="none"
              stroke="#0F172A"
              strokeWidth="2.5"
            />
          </svg>
        )}
      </div>
    );
  };

  const renderSignatureSectionBskap = () => (
    <div style={{ marginTop: template.showParentResponseBox ? '24px' : '8px', fontSize: '11pt', lineHeight: 1.35, color: '#000000' }}>
      {/* Baris 1: Orang Tua/Wali (Kiri) & Wali Kelas (Kanan) */}
      <div className="grid grid-cols-2 gap-12 items-start">
        <div className="text-center">
          <div>Mengetahui,</div>
          <div>{signatures.parentLabel || 'Orang Tua/Wali'}</div>
          <div style={{ height: '64px' }} />
          <div style={{ letterSpacing: '0.08em' }}>…………………………..</div>
        </div>

        <div className="text-center">
          <div>
            {template.issuePlace || school.kabupatenKota}, {template.issueDate}
          </div>
          <div>
            {signatures.waliKelas.titleLabel || 'Wali Kelas'} {fullKelas}
          </div>
          <div className="flex items-center justify-center" style={{ height: '64px' }}>
            {signatures.waliKelas.signatureDataUrl && (
              <img
                src={signatures.waliKelas.signatureDataUrl}
                alt={`TTD ${effectiveWaliName}`}
                style={{ maxHeight: '56px', maxWidth: '155px', objectFit: 'contain' }}
              />
            )}
          </div>
          <div style={{ fontWeight: 700, textDecoration: 'underline' }}>{effectiveWaliName}</div>
          <div className={numClass} style={{ fontSize: '11pt' }}>
            {signatures.waliKelas.nipLabel || 'NIY.'} {effectiveWaliNip || '-'}
          </div>
        </div>
      </div>

      {/* Baris 2: Kepala Sekolah (Tengah Bawah) */}
      <div className="mt-8 flex justify-center">
        <div className="relative text-center" style={{ minWidth: '220px' }}>
          <div>Mengetahui,</div>
          <div>{signatures.kepalaSekolah.titleLabel || 'Kepala Sekolah'}</div>

          <div className="relative flex items-center justify-center" style={{ height: '66px' }}>
            {stampSrc && (
              <img
                src={stampSrc}
                alt="Stempel Sekolah"
                style={{
                  position: 'absolute',
                  left: '16px',
                  top: '-6px',
                  width: '72px',
                  height: '72px',
                  objectFit: 'contain',
                  opacity: signatures.stampOpacity,
                  transform: 'rotate(-8deg)',
                  pointerEvents: 'none',
                }}
              />
            )}
            {signatures.kepalaSekolah.signatureDataUrl && (
              <img
                src={signatures.kepalaSekolah.signatureDataUrl}
                alt={`TTD ${effectiveKsName}`}
                style={{
                  maxHeight: '56px',
                  maxWidth: '155px',
                  objectFit: 'contain',
                  position: 'relative',
                  zIndex: 2,
                }}
              />
            )}
          </div>

          <div style={{ fontWeight: 700, textDecoration: 'underline' }}>{effectiveKsName}</div>
          <div className={numClass} style={{ fontSize: '11pt' }}>
            {signatures.kepalaSekolah.nipLabel || 'NIY.'} {effectiveKsNip || '-'}
          </div>
        </div>
      </div>
    </div>
  );

  const renderSignatureSectionThreeCol = () => (
    <div style={{ marginTop: '10px', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
      <div className="grid grid-cols-3 items-end gap-4" style={{ fontSize: '10px' }}>
        <div className="text-left">
          {template.showParentSignature ? (
            <div>
              <div style={{ color: '#475569' }}>Mengetahui,</div>
              <div style={{ fontWeight: 600 }}>{signatures.parentLabel || 'Orang Tua / Wali'}</div>
              <div style={{ height: '52px' }} />
              <div style={{ borderBottom: '1px solid #0F172A', width: '140px', marginBottom: '2px' }} />
              <div style={{ fontSize: '9px', color: '#64748B' }}>Tanda tangan & nama terang</div>
            </div>
          ) : (
            <div />
          )}
        </div>

        <div className="relative text-left">
          <div style={{ color: '#475569' }}>Mengetahui,</div>
          <div style={{ fontWeight: 600 }}>{signatures.kepalaSekolah.titleLabel || 'Kepala Sekolah'}</div>

          <div className="relative flex items-center" style={{ height: '54px' }}>
            {stampSrc && (
              <img
                src={stampSrc}
                alt="Stempel Sekolah"
                style={{
                  position: 'absolute',
                  left: '-22px',
                  top: '-8px',
                  width: '68px',
                  height: '68px',
                  objectFit: 'contain',
                  opacity: signatures.stampOpacity,
                  transform: 'rotate(-8deg)',
                  pointerEvents: 'none',
                }}
              />
            )}
            {signatures.kepalaSekolah.signatureDataUrl && (
              <img
                src={signatures.kepalaSekolah.signatureDataUrl}
                alt={`TTD ${effectiveKsName}`}
                style={{
                  maxHeight: '48px',
                  maxWidth: '145px',
                  objectFit: 'contain',
                  position: 'relative',
                  zIndex: 2,
                }}
              />
            )}
          </div>

          <div style={{ fontWeight: 700, textDecoration: 'underline' }}>{effectiveKsName}</div>
          <div className="font-tabular" style={{ fontSize: '9.2px', color: '#334155' }}>
            {signatures.kepalaSekolah.nipLabel || 'NIP.'} {effectiveKsNip || '-'}
          </div>
        </div>

        <div className="text-left">
          <div style={{ color: '#334155' }}>
            {template.issuePlace || school.kabupatenKota}, {template.issueDate}
          </div>
          <div style={{ fontWeight: 600 }}>
            {signatures.waliKelas.titleLabel || 'Wali Kelas'} {fullKelas}
          </div>

          <div className="flex items-center" style={{ height: '54px' }}>
            {signatures.waliKelas.signatureDataUrl && (
              <img
                src={signatures.waliKelas.signatureDataUrl}
                alt={`TTD ${effectiveWaliName}`}
                style={{
                  maxHeight: '48px',
                  maxWidth: '145px',
                  objectFit: 'contain',
                }}
              />
            )}
          </div>

          <div style={{ fontWeight: 700, textDecoration: 'underline' }}>{effectiveWaliName}</div>
          <div className="font-tabular" style={{ fontSize: '9.2px', color: '#334155' }}>
            {signatures.waliKelas.nipLabel || 'NIP.'} {effectiveWaliNip || '-'}
          </div>
        </div>
      </div>
    </div>
  );

  const renderClosingBlock = () => {
    if (!useTwoPageLayout) {
      return renderSignatureSectionThreeCol();
    }
    return (
      <div>
        {template.showParentResponseBox && (
          <section style={{ margin: 0, marginBottom: '20px' }}>
            <h2
              style={{
                fontSize: isBskap ? '12.5pt' : '11px',
                fontWeight: 700,
                color: '#000000',
                margin: 0,
                paddingBottom: '6px',
              }}
            >
              {parentResponseLetter || 'F'}. TANGGAPAN ORANG TUA/WALI MURID
            </h2>
            <div
              style={{
                border: `1px solid ${borderColor}`,
                minHeight: isBskap ? '22mm' : '86px',
                padding: '10px',
                backgroundColor: '#FFFFFF',
              }}
            />
          </section>
        )}

        {renderSignatureSectionBskap()}
      </div>
    );
  };

  const renderQrBlock = () => {
    if (!template.showDigitalQr || !qrDataUrl) return null;
    return (
      <div
        className="flex items-center justify-between"
        style={{
          marginTop: '12px',
          paddingTop: '7px',
          borderTop: '1px solid #E2E8F0',
        }}
      >
        <div className="flex items-center gap-2.5">
          <img
            src={qrDataUrl}
            alt={`QR Verifikasi ${student.nama}`}
            style={{ width: '40px', height: '40px', border: '1px solid #E2E8F0' }}
          />
          <div style={{ fontSize: '8.5px', color: '#475569', lineHeight: 1.35 }}>
            <div style={{ fontWeight: 600, color: '#0F172A' }}>
              {signatures.qrVerificationNote || 'Dokumen ini ditandatangani secara elektronik'}
            </div>
            <div className="font-tabular">
              ID Verifikasi: {verificationCode} · NISN: {student.nisn}
            </div>
          </div>
        </div>
        <div className="font-tabular" style={{ fontSize: '8.5px', color: '#64748B', textAlign: 'right' }}>
          {fullKelas} · Sem {student.semester}
          <br />
          {template.paperSize}
        </div>
      </div>
    );
  };

  // Fallback unmeasured plan while layout effect measures exact DOM heights
  const fallbackPages = useMemo<PageBlock[][]>(() => {
    const bodyBlocks: PageBlock[] = [
      { kind: 'header' },
      {
        kind: 'intrakurikuler',
        showHeading: true,
        startIdx: 0,
        endIdx: student.subjects.length,
        empty: student.subjects.length === 0,
      },
    ];
    if (kokurikulerLetter) {
      bodyBlocks.push({
        kind: 'kokurikuler',
        showHeading: true,
        startIdx: 0,
        endIdx: student.kokurikuler.length,
      });
    }
    if (p5Letter) {
      bodyBlocks.push({
        kind: 'p5',
        showHeading: true,
        startIdx: 0,
        endIdx: student.p5Projects.length,
      });
    }
    if (ekskulLetter) {
      bodyBlocks.push({
        kind: 'ekskul',
        showHeading: true,
        startIdx: 0,
        endIdx: student.extracurriculars.length,
        empty: student.extracurriculars.length === 0,
      });
    }
    if (attendanceLetter) bodyBlocks.push({ kind: 'attendance' });
    if (teacherNoteLetter) bodyBlocks.push({ kind: 'teacherNote' });

    if (useTwoPageLayout) {
      return [bodyBlocks, [{ kind: 'closing' }]];
    }
    return [[...bodyBlocks, { kind: 'closing' }]];
  }, [
    student.subjects.length,
    student.kokurikuler.length,
    student.p5Projects.length,
    student.extracurriculars.length,
    kokurikulerLetter,
    p5Letter,
    ekskulLetter,
    attendanceLetter,
    teacherNoteLetter,
    useTwoPageLayout,
  ]);

  useLayoutEffect(() => {
    const innerBox = pageInnerBoxRef.current;
    if (!innerBox) return;

    const innerBoxH = innerBox.clientHeight;
    if (innerBoxH <= 0) return;

    const footerH = template.showPageFooter && footerMeasureRef.current ? footerMeasureRef.current.offsetHeight : 0;
    const qrH = template.showDigitalQr && qrDataUrl && qrMeasureRef.current ? qrMeasureRef.current.offsetHeight : 0;
    const usableBodyH = Math.max(120, innerBoxH - footerH - 6);

    const nextPages: PageBlock[][] = [[]];
    let usedH = 0;

    const startNewPage = () => {
      if (nextPages[nextPages.length - 1].length > 0) {
        nextPages.push([]);
        usedH = 0;
      }
    };

    const getTableMetrics = (
      titleEl: HTMLDivElement | null,
      tableEl: HTMLTableElement | null
    ): { titleH: number; theadH: number; rowHs: number[] } => {
      const titleH = titleEl ? titleEl.offsetHeight : 0;
      const theadEl = tableEl?.querySelector('thead') as HTMLElement | null;
      const theadH = theadEl ? theadEl.offsetHeight + 2 : 0;
      const rowHs = tableEl
        ? Array.from(tableEl.querySelectorAll('tbody > tr')).map((tr) => (tr as HTMLElement).offsetHeight)
        : [];
      return { titleH, theadH, rowHs };
    };

    const packTableSection = (
      kind: 'intrakurikuler' | 'kokurikuler' | 'p5' | 'ekskul',
      titleEl: HTMLDivElement | null,
      tableEl: HTMLTableElement | null,
      isEmpty: boolean
    ) => {
      const { titleH, theadH, rowHs } = getTableMetrics(titleEl, tableEl);
      if (rowHs.length === 0) return;

      if (isEmpty) {
        const needed = titleH + theadH + rowHs[0];
        if (usedH > 0 && usedH + needed > usableBodyH) {
          startNewPage();
        }
        nextPages[nextPages.length - 1].push({
          kind,
          showHeading: true,
          startIdx: 0,
          endIdx: 0,
          empty: true,
        });
        usedH += needed + sectionGapPx;
        return;
      }

      let cursor = 0;
      let isFirstChunk = true;
      while (cursor < rowHs.length) {
        const overhead = (isFirstChunk ? titleH : 0) + theadH;
        const firstRowNeeded = overhead + rowHs[cursor];
        if (usedH > 0 && usedH + firstRowNeeded > usableBodyH) {
          startNewPage();
        }

        let chunkH = overhead;
        let endIdx = cursor;
        while (endIdx < rowHs.length) {
          const rH = rowHs[endIdx];
          if (endIdx > cursor && usedH + chunkH + rH > usableBodyH) {
            break;
          }
          chunkH += rH;
          endIdx += 1;
        }

        nextPages[nextPages.length - 1].push({
          kind,
          showHeading: isFirstChunk,
          startIdx: cursor,
          endIdx,
        });
        usedH += chunkH;
        cursor = endIdx;
        isFirstChunk = false;

        if (cursor < rowHs.length) {
          startNewPage();
        }
      }

      usedH += sectionGapPx;
    };

    // 1. Header block
    const headerH = headerMeasureRef.current ? headerMeasureRef.current.offsetHeight : 0;
    if (headerH > 0) {
      nextPages[0].push({ kind: 'header' });
      usedH += headerH;
    }

    // 2. A. Intrakurikuler
    packTableSection(
      'intrakurikuler',
      secATitleRef.current,
      secATableRef.current,
      student.subjects.length === 0
    );

    // 3. B. Kokurikuler
    if (kokurikulerLetter) {
      packTableSection('kokurikuler', secBTitleRef.current, secBTableRef.current, false);
    }

    // 4. P5
    if (p5Letter) {
      packTableSection('p5', secP5TitleRef.current, secP5TableRef.current, false);
    }

    // 5. C. Ekstrakurikuler
    if (ekskulLetter) {
      packTableSection(
        'ekskul',
        secCTitleRef.current,
        secCTableRef.current,
        student.extracurriculars.length === 0
      );
    }

    // 6. D. Ketidakhadiran
    if (attendanceLetter && secDRef.current) {
      const h = secDRef.current.offsetHeight;
      if (usedH > 0 && usedH + h > usableBodyH) {
        startNewPage();
      }
      nextPages[nextPages.length - 1].push({ kind: 'attendance' });
      usedH += h;
    }

    // 7. E. Catatan Wali Kelas
    if (teacherNoteLetter && secERef.current) {
      const h = secERef.current.offsetHeight;
      if (usedH > 0 && usedH + h > usableBodyH) {
        startNewPage();
      }
      nextPages[nextPages.length - 1].push({ kind: 'teacherNote' });
      usedH += h;
    }

    // 8. F + Tanda Tangan (+ QR code yang berada di footer halaman terakhir)
    const closingH = closingRef.current ? closingRef.current.offsetHeight : 0;
    if (useTwoPageLayout && nextPages.length === 1) {
      // Pertahankan standar 2 halaman BSKAP bila A–E muat di halaman 1
      startNewPage();
    } else if (usedH > 0 && usedH + closingH + qrH > usableBodyH) {
      startNewPage();
    }
    nextPages[nextPages.length - 1].push({ kind: 'closing' });

    const signature = JSON.stringify(nextPages);
    if (signature !== lastSignatureRef.current) {
      lastSignatureRef.current = signature;
      setPages(nextPages);
    }
  }, [
    student,
    school,
    template,
    signatures,
    qrDataUrl,
    fontsReadyTick,
    kokurikulerLetter,
    p5Letter,
    ekskulLetter,
    attendanceLetter,
    teacherNoteLetter,
    useTwoPageLayout,
    sectionGapPx,
  ]);

  const activePages = pages || fallbackPages;

  const renderPageBlock = (block: PageBlock, blockIdx: number) => {
    switch (block.kind) {
      case 'header':
        return <React.Fragment key={`h-${blockIdx}`}>{renderHeaderBlock()}</React.Fragment>;
      case 'intrakurikuler':
        return (
          <section key={`a-${blockIdx}`} style={{ margin: 0, paddingBottom: `${sectionGapPx}px` }}>
            {block.showHeading && renderSectionTitle('A. INTRAKURIKULER')}
            {renderIntrakurikulerTable(block.startIdx, block.endIdx, block.empty)}
          </section>
        );
      case 'kokurikuler':
        return (
          <section key={`b-${blockIdx}`} style={{ margin: 0, paddingBottom: `${sectionGapPx}px` }}>
            {block.showHeading && kokurikulerLetter && renderSectionTitle(`${kokurikulerLetter}. KOKURIKULER`)}
            {renderKokurikulerTable(block.startIdx, block.endIdx)}
          </section>
        );
      case 'p5':
        return (
          <section key={`p5-${blockIdx}`} style={{ margin: 0, paddingBottom: `${sectionGapPx}px` }}>
            {block.showHeading &&
              p5Letter &&
              renderSectionTitle(`${p5Letter}. PROYEK PENGUATAN PROFIL PELAJAR PANCASILA (P5)`, true)}
            {renderP5Table(block.startIdx, block.endIdx)}
          </section>
        );
      case 'ekskul':
        return (
          <section key={`c-${blockIdx}`} style={{ margin: 0, paddingBottom: `${sectionGapPx}px` }}>
            {block.showHeading && ekskulLetter && renderSectionTitle(`${ekskulLetter}. EKSTRAKURIKULER`)}
            {renderEkskulTable(block.startIdx, block.endIdx, block.empty)}
          </section>
        );
      case 'attendance':
        return <React.Fragment key={`d-${blockIdx}`}>{renderAttendanceSection()}</React.Fragment>;
      case 'teacherNote':
        return <React.Fragment key={`e-${blockIdx}`}>{renderTeacherNoteSection()}</React.Fragment>;
      case 'closing':
        return <React.Fragment key={`f-${blockIdx}`}>{renderClosingBlock()}</React.Fragment>;
      default:
        return null;
    }
  };

  return (
    <div id={id} className="relative space-y-4">
      {/* Hidden Measurement Sandbox (exact paper width, padding & font metrics; unrendered to user) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none select-none ${fontClass}`}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: paperWidth,
          padding: pagePadding,
          boxSizing: 'border-box',
          visibility: 'hidden',
          zIndex: -1,
          overflow: 'hidden',
        }}
      >
        {/* Reference 1-page frame for exact inner printable height */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: paperWidth,
            height: paperHeight,
            padding: pagePadding,
            boxSizing: 'border-box',
          }}
        >
          <div ref={pageInnerBoxRef} style={{ width: '100%', height: '100%' }} />
        </div>

        <div ref={headerMeasureRef}>{renderHeaderBlock()}</div>

        <div ref={secATitleRef}>{renderSectionTitle('A. INTRAKURIKULER')}</div>
        <table
          ref={secATableRef}
          style={{
            width: '100%',
            tableLayout: 'fixed',
            wordWrap: 'break-word',
            overflowWrap: 'break-word',
            borderCollapse: 'collapse',
            fontSize: isBskap ? '11pt' : '9.5px',
            lineHeight: isBskap ? 1.25 : 1.35,
          }}
        >
          <thead>
            <tr style={{ backgroundColor: tableHeaderBg, color: tableHeaderText, fontWeight: 700 }}>
              <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '6%' : '30px', fontWeight: 700 }}>
                No.
              </th>
              <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '21.5%' : '23%', fontWeight: 700 }}>
                Mata Pelajaran
              </th>
              <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '14%' : '70px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                Nilai Akhir
              </th>
              <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '58.5%' : undefined, fontWeight: 700 }}>
                Capaian Kompetensi
              </th>
            </tr>
          </thead>
          <tbody>
            {student.subjects.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-4 text-center" style={{ border: `1px solid ${borderColor}` }}>
                  Belum ada kolom mata pelajaran yang dipetakan.
                </td>
              </tr>
            ) : (
              student.subjects.map((subj, idx) => {
                const maxText = normalizeCellText(subj.maxDescription);
                const minText = normalizeCellText(subj.minDescription);
                const hasBothMaxMin = Boolean(maxText && minText);
                const singleDesc = maxText || minText || normalizeCellText(subj.description);
                return (
                  <tr key={subj.id}>
                    <td className={`${padY} ${numClass}`} style={{ border: `1px solid ${borderColor}` }}>
                      {idx + 1}
                    </td>
                    <td className={padY} style={{ border: `1px solid ${borderColor}`, fontWeight: isBskap ? 400 : 600 }}>
                      {subj.name}
                    </td>
                    <td
                      className={`${padY} ${numClass}`}
                      style={{
                        border: `1px solid ${borderColor}`,
                        fontWeight: isBskap ? 400 : 600,
                        fontSize: isBskap ? '11pt' : '10px',
                      }}
                    >
                      {subj.score || '-'}
                    </td>
                    <td
                      style={{
                        border: `1px solid ${borderColor}`,
                        padding: 0,
                        lineHeight: isBskap ? 1.25 : 1.35,
                      }}
                    >
                      {hasBothMaxMin ? (
                        <div>
                          <div className={padY} style={{ textAlign: 'justify' }}>
                            {renderTextWithEnglishItalics(maxText, template.autoItalicEnglish !== false)}
                          </div>
                          <div
                            className={padY}
                            style={{ borderTop: `1px solid ${borderColor}`, textAlign: 'justify' }}
                          >
                            {renderTextWithEnglishItalics(minText, template.autoItalicEnglish !== false)}
                          </div>
                        </div>
                      ) : (
                        <div className={padY} style={{ textAlign: singleDesc ? 'justify' : 'center' }}>
                          {singleDesc
                            ? renderTextWithEnglishItalics(singleDesc, template.autoItalicEnglish !== false)
                            : '-'}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {kokurikulerLetter && (
          <>
            <div ref={secBTitleRef}>{renderSectionTitle(`${kokurikulerLetter}. KOKURIKULER`)}</div>
            <table
              ref={secBTableRef}
              style={{
                width: '100%',
                tableLayout: 'fixed',
                wordWrap: 'break-word',
                overflowWrap: 'break-word',
                borderCollapse: 'collapse',
                fontSize: isBskap ? '11pt' : '9.5px',
                lineHeight: isBskap ? 1.25 : 1.35,
              }}
            >
              <thead>
                <tr style={{ fontWeight: 700 }}>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '6%' : '30px', fontWeight: 700 }}>
                    No.
                  </th>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '31.5%' : '34%', fontWeight: 700 }}>
                    Dimensi
                  </th>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '62.5%' : undefined, fontWeight: 700 }}>
                    Capaian Alur Perkembangan Kompetensi
                  </th>
                </tr>
              </thead>
              <tbody>
                {student.kokurikuler.map((k, idx) => {
                  const dimensiText = normalizeCellText(k.dimensi);
                  const capaianText = normalizeCellText(k.capaian);
                  return (
                    <tr key={k.id}>
                      <td
                        className={`${padY} ${numClass}`}
                        style={{ border: `1px solid ${borderColor}`, verticalAlign: 'middle' }}
                      >
                        {idx + 1}
                      </td>
                      <td
                        className={padY}
                        style={{
                          border: `1px solid ${borderColor}`,
                          fontWeight: isBskap ? 400 : 500,
                          verticalAlign: 'middle',
                        }}
                      >
                        {dimensiText || '-'}
                      </td>
                      <td
                        className={padY}
                        style={{
                          border: `1px solid ${borderColor}`,
                          lineHeight: isBskap ? 1.25 : 1.35,
                          verticalAlign: 'middle',
                          textAlign: capaianText ? 'justify' : 'center',
                        }}
                      >
                        {capaianText
                          ? renderTextWithEnglishItalics(capaianText, template.autoItalicEnglish !== false)
                          : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}

        {p5Letter && (
          <>
            <div ref={secP5TitleRef}>
              {renderSectionTitle(`${p5Letter}. PROYEK PENGUATAN PROFIL PELAJAR PANCASILA (P5)`, true)}
            </div>
            <table ref={secP5TableRef} style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5px' }}>
              <thead>
                <tr style={{ fontWeight: 700 }}>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: '28%', fontWeight: 700 }}>
                    Tema / Proyek
                  </th>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: '22%', fontWeight: 700 }}>
                    Dimensi
                  </th>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: '16%', fontWeight: 700 }}>
                    Capaian
                  </th>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, fontWeight: 700 }}>
                    Catatan Proses
                  </th>
                </tr>
              </thead>
              <tbody>
                {student.p5Projects.map((proj) => (
                  <tr key={proj.id}>
                    <td className={padY} style={{ border: `1px solid ${borderColor}`, fontWeight: 600 }}>
                      {proj.theme}
                    </td>
                    <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                      {proj.dimensions || '-'}
                    </td>
                    <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                      {P5_PREDICATE_LABEL[proj.predicate.toUpperCase()] || proj.predicate}
                    </td>
                    <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                      {proj.description || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {ekskulLetter && (
          <>
            <div ref={secCTitleRef}>{renderSectionTitle(`${ekskulLetter}. EKSTRAKURIKULER`)}</div>
            <table
              ref={secCTableRef}
              style={{
                width: '100%',
                tableLayout: 'fixed',
                wordWrap: 'break-word',
                overflowWrap: 'break-word',
                borderCollapse: 'collapse',
                fontSize: isBskap ? '11pt' : '9.5px',
                lineHeight: isBskap ? 1.25 : 1.35,
              }}
            >
              <thead>
                <tr style={{ fontWeight: 700 }}>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '6%' : '30px', fontWeight: 700 }}>
                    No.
                  </th>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '20%' : '28%', fontWeight: 700 }}>
                    Ekstrakurikuler
                  </th>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '15%' : '14%', fontWeight: 700 }}>
                    Pencapaian
                  </th>
                  <th className={padY} style={{ border: `1px solid ${borderColor}`, width: isBskap ? '59%' : undefined, fontWeight: 700 }}>
                    Keterangan
                  </th>
                </tr>
              </thead>
              <tbody>
                {student.extracurriculars.length === 0 ? (
                  <tr>
                    <td className={`${padY} ${numClass}`} style={{ border: `1px solid ${borderColor}` }}>
                      1
                    </td>
                    <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                      -
                    </td>
                    <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                      -
                    </td>
                    <td className={`${padY} text-center`} style={{ border: `1px solid ${borderColor}` }}>
                      -
                    </td>
                  </tr>
                ) : (
                  student.extracurriculars.map((ek, idx) => {
                    const descText = normalizeCellText(ek.description);
                    return (
                      <tr key={ek.id}>
                        <td className={`${padY} ${numClass}`} style={{ border: `1px solid ${borderColor}` }}>
                          {idx + 1}
                        </td>
                        <td className={padY} style={{ border: `1px solid ${borderColor}`, fontWeight: isBskap ? 400 : 500 }}>
                          {ek.name}
                        </td>
                        <td className={padY} style={{ border: `1px solid ${borderColor}` }}>
                          {ek.predicate || '-'}
                        </td>
                        <td
                          className={padY}
                          style={{
                            border: `1px solid ${borderColor}`,
                            textAlign: descText ? 'justify' : 'center',
                          }}
                        >
                          {descText
                            ? renderTextWithEnglishItalics(descText, template.autoItalicEnglish !== false)
                            : '-'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </>
        )}

        {attendanceLetter && <div ref={secDRef}>{renderAttendanceSection()}</div>}
        {teacherNoteLetter && <div ref={secERef}>{renderTeacherNoteSection()}</div>}
        <div ref={closingRef}>{renderClosingBlock()}</div>
        <div ref={qrMeasureRef}>{renderQrBlock()}</div>
        <div ref={footerMeasureRef}>{renderPageFooter(1)}</div>
      </div>

      {/* Rendered Paginated Report Sheets (exact paper dimensions & uniform margins per page) */}
      {activePages.map((pageBlocks, pageIdx) => {
        const isLastPage = pageIdx === activePages.length - 1;
        return (
          <div
            key={`page-${pageIdx + 1}`}
            className={`report-page-sheet relative bg-white text-[#000000] ${fontClass} ${
              isPreview ? 'shadow-md' : ''
            }`}
            style={{
              width: paperWidth,
              height: paperHeight,
              padding: pagePadding,
              boxSizing: 'border-box',
              backgroundColor: '#FFFFFF',
              color: '#000000',
              overflow: 'hidden',
            }}
          >
            {renderWatermark()}

            <div className="relative z-10 flex flex-col justify-between" style={{ height: '100%' }}>
              <div>{pageBlocks.map((block, bIdx) => renderPageBlock(block, bIdx))}</div>

              <footer>
                {isLastPage && renderQrBlock()}
                {renderPageFooter(pageIdx + 1)}
              </footer>
            </div>
          </div>
        );
      })}
    </div>
  );
};
