import QRCode from 'qrcode';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { PaperSize, SchoolIdentity, StudentReportData } from '../types/rapor';

export function buildVerificationHash(student: StudentReportData, school: SchoolIdentity): string {
  const raw = `${school.npsn}|${student.nisn}|${student.nama}|${student.semester}|${student.tahunPelajaran}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `RK-${(h >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

export async function generateVerificationQrDataUrl(
  student: StudentReportData,
  school: SchoolIdentity,
  signerName: string,
  issueDate: string
): Promise<string> {
  const hash = buildVerificationHash(student, school);
  const payload = [
    `VERIFIKASI RAPOR DIGITAL`,
    `Kode: ${hash}`,
    `Sekolah: ${student.sekolah || school.namaSekolah}`,
    `Siswa: ${student.nama} (NISN ${student.nisn})`,
    `Kelas/Sem: ${student.kelas}${student.namaKelas} / ${student.semester} (${student.tahunPelajaran})`,
    `Penandatangan: ${signerName}`,
    `Tanggal: ${issueDate}`,
  ].join('\n');

  return QRCode.toDataURL(payload, {
    width: 180,
    margin: 1,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}

function getPaperDimensionsMm(paperSize: PaperSize): { width: number; height: number } {
  if (paperSize === 'F4') {
    return { width: 215, height: 330 };
  }
  return { width: 210, height: 297 };
}

function sanitizeFileName(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '_');
}

let cachedFontEmbedCssPromise: Promise<string> | null = null;

async function fetchUrlAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function getSafeFontEmbedCSS(): Promise<string> {
  if (cachedFontEmbedCssPromise) {
    return cachedFontEmbedCssPromise;
  }

  cachedFontEmbedCssPromise = (async () => {
    try {
      const links = Array.from(
        document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href*="fonts.googleapis.com"]')
      );
      if (links.length === 0) return '';

      const cssParts = await Promise.all(
        links.map(async (link) => {
          try {
            const res = await fetch(link.href, { mode: 'cors' });
            if (!res.ok) return '';
            let cssText = await res.text();
            const matches = Array.from(cssText.matchAll(/url\(([^)]+)\)/g));
            const uniqueUrls = Array.from(
              new Set(
                matches
                  .map((m) => m[1].trim().replace(/^["']|["']$/g, ''))
                  .filter((u) => u.startsWith('https://') || u.startsWith('http://'))
              )
            );

            const replacements = await Promise.all(
              uniqueUrls.map(async (fontUrl) => ({
                fontUrl,
                dataUrl: await fetchUrlAsDataUrl(fontUrl),
              }))
            );

            for (const { fontUrl, dataUrl } of replacements) {
              if (dataUrl) {
                cssText = cssText.split(fontUrl).join(dataUrl);
              }
            }
            return cssText;
          } catch {
            return '';
          }
        })
      );

      return cssParts.filter(Boolean).join('\n');
    } catch {
      return '';
    }
  })();

  return cachedFontEmbedCssPromise;
}

const SVG_AUTO_HEIGHT_CSS = `
table, thead, tbody, tr, th, td, td div, td p, section, header, .report-auto-height {
  height: auto !important;
  block-size: auto !important;
}
`;

async function captureSheetElementToPdfPages(
  sheetElement: HTMLElement,
  pdf: jsPDF,
  paperSize: PaperSize,
  isFirstPageInDoc: boolean
): Promise<boolean> {
  const { width: pageW, height: pageH } = getPaperDimensionsMm(paperSize);
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const fetchedFontCSS = await getSafeFontEmbedCSS();
  const fontEmbedCSS = fetchedFontCSS
    ? `${fetchedFontCSS}\n${SVG_AUTO_HEIGHT_CSS}`
    : SVG_AUTO_HEIGHT_CSS;

  const widthPx = sheetElement.offsetWidth;
  const heightPx = sheetElement.offsetHeight;

  const dataUrl = await toPng(sheetElement, {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    skipFonts: true,
    fontEmbedCSS,
    ...(widthPx > 0 && heightPx > 0 ? { width: widthPx, height: heightPx } : {}),
  });

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Gagal merender gambar halaman rapor.'));
    img.src = dataUrl;
  });

  const renderedWidthMm = pageW;
  const renderedHeightMm = (img.height * pageW) / img.width;

  if (renderedHeightMm <= pageH + 2) {
    if (!isFirstPageInDoc) {
      pdf.addPage([pageW, pageH], 'portrait');
    }
    const drawHeightMm = renderedHeightMm >= pageH - 1.5 ? pageH : renderedHeightMm;
    pdf.addImage(dataUrl, 'PNG', 0, 0, renderedWidthMm, drawHeightMm, undefined, 'FAST');
    return false;
  }

  const pagesNeeded = Math.max(1, Math.ceil((renderedHeightMm - 4) / pageH));

  for (let p = 0; p < pagesNeeded; p++) {
    if (!isFirstPageInDoc || p > 0) {
      pdf.addPage([pageW, pageH], 'portrait');
    }
    const yOffset = -(p * pageH);
    pdf.addImage(dataUrl, 'PNG', 0, yOffset, renderedWidthMm, renderedHeightMm, undefined, 'FAST');
  }

  return false;
}

async function captureStudentReportToPdf(
  rootElement: HTMLElement,
  pdf: jsPDF,
  paperSize: PaperSize,
  isFirstPageInDoc: boolean
): Promise<boolean> {
  const sheets = Array.from(rootElement.querySelectorAll('.report-page-sheet')) as HTMLElement[];
  const targets = sheets.length > 0 ? sheets : [rootElement];

  let first = isFirstPageInDoc;
  for (const sheet of targets) {
    first = await captureSheetElementToPdfPages(sheet, pdf, paperSize, first);
  }
  return first;
}

export async function exportSingleStudentPdf(
  element: HTMLElement,
  student: StudentReportData,
  paperSize: PaperSize
): Promise<void> {
  const { width, height } = getPaperDimensionsMm(paperSize);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [width, height],
    compress: true,
  });

  await captureStudentReportToPdf(element, pdf, paperSize, true);
  const fileName = `Rapor_${sanitizeFileName(student.nisn || student.nis || 'Siswa')}_${sanitizeFileName(
    student.nama
  )}.pdf`;
  pdf.save(fileName);
}

export async function exportCombinedBulkPdf(
  elements: { student: StudentReportData; element: HTMLElement }[],
  paperSize: PaperSize,
  classLabel: string,
  onProgress?: (current: number, total: number, studentName: string) => void
): Promise<void> {
  if (elements.length === 0) return;

  const { width, height } = getPaperDimensionsMm(paperSize);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [width, height],
    compress: true,
  });

  let isFirst = true;
  for (let i = 0; i < elements.length; i++) {
    const item = elements[i];
    onProgress?.(i + 1, elements.length, item.student.nama);
    isFirst = await captureStudentReportToPdf(item.element, pdf, paperSize, isFirst);
  }

  const fileName = `Rapor_Massal_${sanitizeFileName(classLabel || 'Kelas')}_${elements.length}_Siswa.pdf`;
  pdf.save(fileName);
}

export async function exportBulkZipPdfs(
  elements: { student: StudentReportData; element: HTMLElement }[],
  paperSize: PaperSize,
  classLabel: string,
  onProgress?: (current: number, total: number, studentName: string) => void
): Promise<void> {
  if (elements.length === 0) return;

  const { width, height } = getPaperDimensionsMm(paperSize);
  const zip = new JSZip();

  for (let i = 0; i < elements.length; i++) {
    const item = elements[i];
    onProgress?.(i + 1, elements.length, item.student.nama);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [width, height],
      compress: true,
    });

    await captureStudentReportToPdf(item.element, pdf, paperSize, true);
    const arrayBuffer = pdf.output('arraybuffer');
    const fileName = `${String(i + 1).padStart(2, '0')}_Rapor_${sanitizeFileName(
      item.student.nisn || item.student.nis || 'Siswa'
    )}_${sanitizeFileName(item.student.nama)}.pdf`;
    zip.file(fileName, arrayBuffer);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Rapor_Per_Siswa_${sanitizeFileName(classLabel || 'Kelas')}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
