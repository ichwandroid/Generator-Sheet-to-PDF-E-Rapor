import Papa from 'papaparse';

export interface SumatifMetadata {
  title: string;
  mataPelajaran: string;
  kelas: string;
  fase: string;
  semester: string;
  tahunPelajaran: string;
  guru: string;
  kktp: string;
}

export interface ParsedSumatifSheet {
  metadata: SumatifMetadata;
  headers: string[];
  groupHeaders: string[];
  tpDescriptions: string[];
  hasGroupHeaderRow: boolean;
  hasTpDescriptionRow: boolean;
  rows: string[][];
  numericColumnIndices: number[];
  finalScoreColumnIndex: number;
  nameColumnIndex: number;
}

export const SAMPLE_SUM_RAW_MATRIX: string[][] = [
  ['DAFTAR NILAI ASESMEN SUMATIF', '', '', '', '', '', '', '', '', '', '', '', ''],
  ['Mata Pelajaran', ':', 'Pendidikan Pancasila', '', 'Kelas / Fase', ':', 'I A - Topaz / Fase A', '', '', '', '', '', ''],
  ['Semester', ':', 'Ganjil', '', 'Tahun Pelajaran', ':', '2026/2027', '', '', '', '', '', ''],
  [''],
  ['No', 'Nama Siswa', 'SUMATIF', '', '', '', '', '', '', '', '', '', 'Nilai Rapor'],
  ['', '', 'Sumatif 1', 'Sumatif 2', 'Sumatif 3', 'Sumatif 4', 'Sumatif 5', 'Sumatif 6', 'Sumatif 7', 'Sumatif 8', 'Sumatif 9', 'Sumatif 10', ''],
  ['', '', 'mengidentifikasi bunyi dan simbol sila-sila Pancasila', 'menjelaskan makna aturan, kewajiban dan hak.', '', '', '', '', '', '', '', '', ''],
  ['1', 'Abqori Kenzie Ramadhan', '90,0', '90,0', '', '', '', '', '', '', '', '', '90,0'],
  ['2', 'Aisyah Putri Ramadhani', '92,0', '88,0', '', '', '', '', '', '', '', '', '90,0'],
  ['3', 'Muhammad Fathan Alfarizi', '84,0', '72,0', '', '', '', '', '', '', '', '', '78,0'],
  ['4', 'Naira Zahra Salsabila', '95,0', '94,0', '', '', '', '', '', '', '', '', '95,0'],
  ['5', 'Rafka Aditya Pratama', '70,0', '74,0', '', '', '', '', '', '', '', '', '72,0'],
];

function norm(str: string): string {
  return String(str ?? '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreSumHeaderRow(row: string[]): number {
  const cells = row.map((c) => norm(c)).filter(Boolean);
  if (cells.length === 0) return -1;

  let score = 0;
  for (const c of cells) {
    if (c === 'no' || c === 'no.') score += 4;
    else if (c === 'nis' || c === 'nisn' || c === 'nis / nisn') score += 5;
    else if (c.includes('nama siswa') || c.includes('nama murid') || c === 'nama' || c.includes('peserta didik')) {
      score += 10;
    } else if (
      /^(sum|slm|sm|tp|lm|uh|ph|sts|sas|pas|pat|uts|uas|na|nr)\s*\d*$/i.test(c) ||
      c === 'sumatif' ||
      /^sumatif\s*\d+$/i.test(c) ||
      c.includes('lingkup materi') ||
      c.includes('nilai akhir') ||
      c.includes('nilai rapor') ||
      c.includes('rata') ||
      c === 'predikat' ||
      c === 'keterangan' ||
      c === 'deskripsi'
    ) {
      score += 4;
    }
  }

  // Penalize top key-value metadata rows like "Mata Pelajaran : Matematika"
  if (cells.some((c) => c === 'mata pelajaran' || c === 'tahun pelajaran')) {
    score -= 5;
  }
  return score;
}

function isLikelySubHeaderRow(row: string[]): boolean {
  const cells = row.map((c) => norm(c)).filter(Boolean);
  if (cells.length === 0) return false;
  // Sub-header row should not start with "1" (student row #1) and should contain short labels like TP 1, LM 1, Sumatif 1, SAS, NA
  const first = cells[0];
  if (/^\d+$/.test(first) && Number(first) === 1 && cells.length >= 3) {
    return false;
  }
  return cells.some((c) =>
    /^(tp|lm|slm|sum|sumatif|sm|uh|ph|sas|sts|pas|pat|na|nr|nilai|rata|ket|p\d+|s\d+)\b/i.test(c)
  );
}

function isLikelyTpDescriptionRow(
  row: string[],
  noColIdx: number,
  nameColIdx: number
): boolean {
  if (!row || row.length === 0) return false;
  const noVal = noColIdx !== -1 ? String(row[noColIdx] ?? '').trim() : '';
  const nameVal = nameColIdx !== -1 ? String(row[nameColIdx] ?? '').trim() : '';
  if (noVal !== '' || nameVal !== '') return false;

  const nonEmptyOthers = row
    .map((c, idx) => ({ val: String(c ?? '').trim(), idx }))
    .filter((item) => item.idx !== noColIdx && item.idx !== nameColIdx && item.val !== '' && item.val !== '-');

  if (nonEmptyOthers.length === 0) return false;

  // Should contain descriptive text (non-numeric phrases, >= 8 chars) and not look like a pure numeric score row
  const hasDescriptiveText = nonEmptyOthers.some(
    (item) => !isNumericValue(item.val) && item.val.length >= 8
  );
  const allNumeric = nonEmptyOthers.every((item) => isNumericValue(item.val));
  return hasDescriptiveText && !allNumeric;
}

function isNumericValue(val: string): boolean {
  const cleaned = val.trim().replace(',', '.');
  if (!cleaned) return false;
  return /^-?\d+(\.\d+)?$/.test(cleaned);
}

export function findSumTabTitle(tabs: { sheetId: number; title: string }[]): string | null {
  if (!tabs || tabs.length === 0) return null;
  const exact = tabs.find((t) => norm(t.title) === 'sum');
  if (exact) return exact.title;
  const startsWithSum = tabs.find((t) => t.title.trim().toLowerCase().startsWith('sum'));
  if (startsWithSum) return startsWithSum.title;
  const sumatif = tabs.find((t) => {
    const n = norm(t.title);
    return n.includes('sumatif') || n.includes('daftar nilai');
  });
  return sumatif ? sumatif.title : null;
}

export function parseSumatifSheetMatrix(
  rawMatrix: string[][],
  includeEmptyRows = false,
  hideEmptyScoreCols = true
): ParsedSumatifSheet {
  const metadata: SumatifMetadata = {
    title: '',
    mataPelajaran: '',
    kelas: '',
    fase: '',
    semester: '',
    tahunPelajaran: '',
    guru: '',
    kktp: '',
  };

  if (!rawMatrix || rawMatrix.length === 0) {
    return {
      metadata,
      headers: [],
      groupHeaders: [],
      tpDescriptions: [],
      hasGroupHeaderRow: false,
      hasTpDescriptionRow: false,
      rows: [],
      numericColumnIndices: [],
      finalScoreColumnIndex: -1,
      nameColumnIndex: -1,
    };
  }

  let bestHeaderIdx = -1;
  let bestScore = 0;
  const scanLimit = Math.min(rawMatrix.length, 25);

  for (let i = 0; i < scanLimit; i++) {
    const sc = scoreSumHeaderRow(rawMatrix[i]);
    if (sc > bestScore) {
      bestScore = sc;
      bestHeaderIdx = i;
    }
  }

  if (bestHeaderIdx === -1 || bestScore < 4) {
    const firstNonEmpty = rawMatrix.findIndex((r) =>
      r.some((c) => String(c ?? '').trim() !== '')
    );
    bestHeaderIdx = firstNonEmpty === -1 ? 0 : firstNonEmpty;
  }

  // If the highest-scoring row is actually the sub-header row (e.g. "Sumatif 1..10") and the row above it
  // holds the merged group headers ("No", "Nama Siswa", "SUMATIF", "Nilai Rapor"), step back 1 row.
  if (bestHeaderIdx > 0 && isLikelySubHeaderRow(rawMatrix[bestHeaderIdx])) {
    const prevRow = rawMatrix[bestHeaderIdx - 1] || [];
    const prevNorms = prevRow.map((c) => norm(c)).filter(Boolean);
    const hasTopGroupLabels = prevNorms.some(
      (c) =>
        c === 'no' ||
        c === 'no.' ||
        c.includes('nama') ||
        c === 'sumatif' ||
        c.includes('nilai rapor') ||
        c.includes('nilai akhir')
    );
    if (hasTopGroupLabels) {
      bestHeaderIdx = bestHeaderIdx - 1;
    }
  }

  // Extract top metadata from rows above header
  for (let r = 0; r < bestHeaderIdx; r++) {
    const row = rawMatrix[r] || [];
    for (let c = 0; c < row.length; c++) {
      const cell = String(row[c] ?? '').trim();
      if (!cell) continue;
      const n = norm(cell.replace(/:$/, ''));

      if (!metadata.title && (n.includes('daftar nilai') || n.includes('asesmen sumatif'))) {
        metadata.title = cell;
        continue;
      }

      const findVal = (): string => {
        const colonIdx = cell.indexOf(':');
        if (colonIdx !== -1) {
          const after = cell.slice(colonIdx + 1).trim();
          if (after) return after;
        }
        for (let k = c + 1; k < Math.min(row.length, c + 6); k++) {
          const v = String(row[k] ?? '').trim();
          if (!v || v === ':') continue;
          return v;
        }
        return '';
      };

      if (!metadata.mataPelajaran && (n === 'mata pelajaran' || n === 'mapel' || n.startsWith('mata pelajaran'))) {
        metadata.mataPelajaran = findVal();
      } else if (!metadata.kelas && (n === 'kelas' || n === 'kelas / fase' || n.startsWith('kelas'))) {
        metadata.kelas = findVal();
      } else if (!metadata.fase && (n === 'fase' || n.startsWith('fase'))) {
        metadata.fase = findVal();
      } else if (!metadata.semester && (n === 'semester' || n.startsWith('semester'))) {
        metadata.semester = findVal();
      } else if (!metadata.tahunPelajaran && (n === 'tahun pelajaran' || n === 'tapel' || n.includes('tahun ajaran'))) {
        metadata.tahunPelajaran = findVal();
      } else if (!metadata.guru && (n.includes('guru') || n.includes('wali kelas') || n.includes('pengampu'))) {
        metadata.guru = findVal();
      } else if (!metadata.kktp && (n === 'kktp' || n === 'kkm' || n.includes('ketuntasan'))) {
        metadata.kktp = findVal();
      }
    }
  }

  // Handle optional 2-row or 3-row merged headers (Group header + Sub-header + TP Description row)
  const primaryHeaderRow = rawMatrix[bestHeaderIdx] || [];
  const nextRow = rawMatrix[bestHeaderIdx + 1] || [];
  const hasSubHeader = bestHeaderIdx + 1 < rawMatrix.length && isLikelySubHeaderRow(nextRow);

  const rawNoIdx = primaryHeaderRow.findIndex((c) => {
    const n = norm(c);
    return n === 'no' || n === 'no.' || n === 'nomor';
  });
  const rawNameIdx = primaryHeaderRow.findIndex((c) => {
    const n = norm(c);
    return n.includes('nama siswa') || n.includes('nama murid') || n === 'nama' || n.includes('peserta didik');
  });

  const tpDescCandidateIdx = hasSubHeader ? bestHeaderIdx + 2 : bestHeaderIdx + 1;
  const tpDescCandidateRow = rawMatrix[tpDescCandidateIdx] || [];
  const hasTpDescriptionRow =
    tpDescCandidateIdx < rawMatrix.length &&
    isLikelyTpDescriptionRow(tpDescCandidateRow, rawNoIdx, rawNameIdx);

  const dataStartIdx = tpDescCandidateIdx + (hasTpDescriptionRow ? 1 : 0);
  const dataCandidates = rawMatrix.slice(dataStartIdx);

  const maxCols = Math.max(
    primaryHeaderRow.length,
    hasSubHeader ? nextRow.length : 0,
    hasTpDescriptionRow ? tpDescCandidateRow.length : 0,
    ...dataCandidates.map((r) => r.length),
    0
  );

  // Build groupHeaders, clean leaf headers, and tpDescriptions
  const rawGroupHeaders: string[] = [];
  const rawLeafHeaders: string[] = [];
  const rawTpDescs: string[] = [];
  let lastGroupHeader = '';

  for (let col = 0; col < maxCols; col++) {
    const h1 = String(primaryHeaderRow[col] ?? '').trim();
    const h2 = hasSubHeader ? String(nextRow[col] ?? '').trim() : '';
    const h3 = hasTpDescriptionRow ? String(tpDescCandidateRow[col] ?? '').trim() : '';

    if (h1) lastGroupHeader = h1;

    const effectiveGroup = h1 || (h2 ? lastGroupHeader : '');
    rawGroupHeaders.push(effectiveGroup);
    rawTpDescs.push(h3);

    if (h2) {
      rawLeafHeaders.push(h2);
    } else {
      rawLeafHeaders.push(h1);
    }
  }

  // Keep columns that have either a non-empty header, TP description, OR non-empty data cells
  const activeColIndices: number[] = [];
  for (let col = 0; col < maxCols; col++) {
    const hVal = rawLeafHeaders[col] || rawGroupHeaders[col];
    const tpVal = rawTpDescs[col];
    const hasData = dataCandidates.some((r) => String(r[col] ?? '').trim() !== '');
    if (hVal || tpVal || hasData) {
      activeColIndices.push(col);
    }
  }

  const usedHeaders = new Set<string>();
  const headers = activeColIndices.map((colIdx) => {
    let label = rawLeafHeaders[colIdx] || rawGroupHeaders[colIdx] || `Kolom_${colIdx + 1}`;
    if (usedHeaders.has(label)) {
      let suffix = 2;
      while (usedHeaders.has(`${label} (${suffix})`)) suffix++;
      label = `${label} (${suffix})`;
    }
    usedHeaders.add(label);
    return label;
  });

  const groupHeaders = activeColIndices.map((colIdx, idx) => rawGroupHeaders[colIdx] || headers[idx]);
  const tpDescriptions = activeColIndices.map((colIdx) => rawTpDescs[colIdx] || '');

  const nameColumnIndex = headers.findIndex((h) => {
    const n = norm(h);
    return n.includes('nama siswa') || n.includes('nama murid') || n === 'nama' || n.includes('peserta didik');
  });

  const noColumnIndex = headers.findIndex((h) => {
    const n = norm(h);
    return n === 'no' || n === 'no.' || n === 'nomor';
  });

  let finalHeaders = headers;
  let finalGroupHeaders = groupHeaders;
  let finalTpDescriptions = tpDescriptions;
  let finalRows = dataCandidates
    .map((r) => activeColIndices.map((colIdx) => String(r[colIdx] ?? '').trim()))
    .filter((row) => {
      if (!row.some((cell) => cell !== '')) return false;
      if (includeEmptyRows) return true;
      // If there's a name column, skip numbered/dashed placeholder rows whose name & real scores are empty
      if (nameColumnIndex !== -1) {
        const hasName = row[nameColumnIndex] !== '';
        const hasOtherData = row.some(
          (cell, idx) =>
            idx !== noColumnIndex &&
            idx !== nameColumnIndex &&
            cell !== '' &&
            cell !== '-' &&
            cell !== '—'
        );
        return hasName || hasOtherData;
      }
      return true;
    });

  if (hideEmptyScoreCols && finalRows.length > 0) {
    const isCoreColumn = (headerLabel: string): boolean => {
      const n = norm(headerLabel);
      return (
        n === 'no' ||
        n === 'no.' ||
        n === 'nomor' ||
        n.includes('nis') ||
        n.includes('nama siswa') ||
        n.includes('nama murid') ||
        n === 'nama' ||
        n.includes('peserta didik') ||
        n.includes('nilai rapor') ||
        n.includes('nilai akhir') ||
        n === 'na' ||
        n === 'nr' ||
        n.includes('rata rata') ||
        n.includes('rerata') ||
        n === 'predikat' ||
        n === 'keterangan' ||
        n === 'deskripsi'
      );
    };

    const keptIndices: number[] = [];
    let keptNonCoreCount = 0;

    finalHeaders.forEach((h, idx) => {
      const isCore = isCoreColumn(h);
      const hasAnyValue = finalRows.some((r) => {
        const v = (r[idx] || '').trim();
        return v !== '' && v !== '-' && v !== '—';
      });
      if (isCore || hasAnyValue) {
        keptIndices.push(idx);
        if (!isCore) keptNonCoreCount++;
      }
    });

    if (keptNonCoreCount > 0 && keptIndices.length < finalHeaders.length) {
      finalHeaders = keptIndices.map((i) => finalHeaders[i]);
      finalGroupHeaders = keptIndices.map((i) => finalGroupHeaders[i]);
      finalTpDescriptions = keptIndices.map((i) => finalTpDescriptions[i]);
      finalRows = finalRows.map((r) => keptIndices.map((i) => r[i]));
    }
  }

  const finalNameColumnIndex = finalHeaders.findIndex((h) => {
    const n = norm(h);
    return n.includes('nama siswa') || n.includes('nama murid') || n === 'nama' || n.includes('peserta didik');
  });

  // Identify numeric score columns (excluding NO and NIS/NISN)
  const numericColumnIndices: number[] = [];
  finalHeaders.forEach((h, idx) => {
    const n = norm(h);
    if (n === 'no' || n === 'no.' || n === 'nomor' || n.includes('nis')) return;
    const populated = finalRows.map((r) => r[idx]).filter((v) => v !== '' && v !== '-' && v !== '—');
    if (populated.length === 0) return;
    const numericCount = populated.filter(isNumericValue).length;
    if (numericCount / populated.length >= 0.7) {
      numericColumnIndices.push(idx);
    }
  });

  let finalScoreColumnIndex = finalHeaders.findIndex((h) => {
    const n = norm(h);
    return (
      n.includes('nilai akhir') ||
      n.includes('nilai rapor') ||
      n === 'na' ||
      n === 'nr' ||
      n.includes('rata rata') ||
      n.includes('rerata') ||
      n === 'akhir'
    );
  });
  if (finalScoreColumnIndex === -1 && numericColumnIndices.length > 0) {
    finalScoreColumnIndex = numericColumnIndices[numericColumnIndices.length - 1];
  }

  return {
    metadata,
    headers: finalHeaders,
    groupHeaders: finalGroupHeaders,
    tpDescriptions: finalTpDescriptions,
    hasGroupHeaderRow: hasSubHeader,
    hasTpDescriptionRow,
    rows: finalRows,
    numericColumnIndices,
    finalScoreColumnIndex,
    nameColumnIndex: finalNameColumnIndex,
  };
}

export function downloadSumatifCsv(headers: string[], rows: string[][], title: string): void {
  const csv = Papa.unparse({ fields: headers, data: rows }, { newline: '\r\n' });
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeName = (title || 'Daftar_Nilai_Sumatif')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '_');
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export type TpStatusValue = '' | 'T' | 'R';
export type TpComparisonMode = 'nilai_rapor' | 'kktp';

export interface SumatifEraporMapping {
  nisnColIndex: number;
  nameColIndex: number;
  nilaiRaporColIndex: number;
  tpColIndices: number[];
}

export interface SumatifEraporColumnSpec {
  sourceColIndex: number;
  sourceHeader: string;
  tpDescription: string;
  tpCode: string;
}

export interface SumatifEraporRow {
  rowIndex: number;
  nisn: string;
  namaSiswa: string;
  nilaiRapor: string;
  tpValues: Record<number, TpStatusValue>;
}

export interface StudentNisnLookup {
  nama: string;
  nisn: string;
  nis?: string;
}

export function autoDetectEraporMapping(parsed: ParsedSumatifSheet): SumatifEraporMapping {
  const headers = parsed.headers;

  let nisnColIndex = headers.findIndex((h) => norm(h) === 'nisn');
  if (nisnColIndex === -1) {
    nisnColIndex = headers.findIndex((h) => {
      const n = norm(h);
      return n.includes('nisn') || n === 'nis' || n.includes('nis / nisn');
    });
  }

  const nameColIndex = parsed.nameColumnIndex;
  const nilaiRaporColIndex = parsed.finalScoreColumnIndex;

  const isExcludedNonTp = (header: string, colIdx: number): boolean => {
    if (colIdx === nisnColIndex || colIdx === nameColIndex || colIdx === nilaiRaporColIndex) {
      return true;
    }
    const n = norm(header);
    if (
      n === 'no' ||
      n === 'no.' ||
      n === 'nomor' ||
      n.includes('nis') ||
      n === 'predikat' ||
      n === 'keterangan' ||
      n === 'deskripsi' ||
      n.includes('nilai akhir') ||
      n.includes('nilai rapor') ||
      n === 'na' ||
      n === 'nr' ||
      n.includes('rata rata') ||
      n.includes('rerata') ||
      n === 'jumlah' ||
      n === 'total' ||
      n === 'skor' ||
      n === 'kktp' ||
      n === 'kkm' ||
      n === 'max' ||
      n === 'min' ||
      n.includes('tertinggi') ||
      n.includes('terendah') ||
      n.includes('ranking') ||
      n.includes('peringkat') ||
      n.includes('tuntas')
    ) {
      return true;
    }
    return false;
  };

  const isSummativeExam = (header: string): boolean => {
    const n = norm(header);
    return /^(sas|sts|pas|pat|uts|uas)\b/i.test(n) || n.includes('akhir semester') || n.includes('tengah semester');
  };

  const isExplicitTpHeader = (header: string): boolean => {
    const n = norm(header);
    return (
      /^tp[\s.\-_]*\d+/i.test(header.trim()) ||
      /^(slm|lm|sum|sumatif|sm|uh|ph)\s*\d+/i.test(n) ||
      n.includes('tujuan pembelajaran') ||
      n.includes('lingkup materi')
    );
  };

  const candidateSet = new Set<number>();
  headers.forEach((h, idx) => {
    if (isExcludedNonTp(h, idx)) return;
    if (isExplicitTpHeader(h)) {
      candidateSet.add(idx);
    } else if (parsed.numericColumnIndices.includes(idx) && !isSummativeExam(h)) {
      candidateSet.add(idx);
    }
  });

  if (candidateSet.size === 0) {
    parsed.numericColumnIndices.forEach((idx) => {
      if (!isExcludedNonTp(headers[idx] || '', idx)) {
        candidateSet.add(idx);
      }
    });
  }

  const allCandidates = Array.from(candidateSet).sort((a, b) => a - b);
  const scoredCandidates = allCandidates.filter((idx) =>
    parsed.rows.some((r) => {
      const val = (r[idx] || '').trim();
      return val !== '' && val !== '-' && val !== '—';
    })
  );

  // Jika ada kolom bertema Sumatif/TP yang terisi nilai, prioritaskan kolom tersebut saja
  const scoredExplicitTp = scoredCandidates.filter((idx) => {
    const grp = norm(parsed.groupHeaders[idx] || '');
    const hdr = headers[idx] || '';
    return grp === 'sumatif' || /^sumatif\b/i.test(grp) || isExplicitTpHeader(hdr);
  });

  return {
    nisnColIndex,
    nameColIndex,
    nilaiRaporColIndex,
    tpColIndices: scoredExplicitTp.length > 0 ? scoredExplicitTp : scoredCandidates,
  };
}

export function generateTpColumnSpecs(
  tpColIndices: number[],
  headers: string[],
  tpDescriptions: string[],
  mode: 'erapor_seq' | 'original',
  startCode: string
): SumatifEraporColumnSpec[] {
  const cleanStart = startCode.trim() || 'TP.111';
  const match = cleanStart.match(/^(.*?)(\d+)$/);
  const prefix = match ? match[1] : 'TP.';
  const startNumStr = match ? match[2] : '111';
  const startNum = parseInt(startNumStr, 10);
  const padLen = startNumStr.length;

  return tpColIndices.map((colIdx, seqIdx) => {
    const sourceHeader = headers[colIdx] || `TP.${seqIdx + 1}`;
    const tpDescription = tpDescriptions[colIdx] || '';
    let tpCode = sourceHeader;
    if (mode === 'erapor_seq') {
      const nextNum = Number.isNaN(startNum) ? 111 + seqIdx : startNum + seqIdx;
      tpCode = `${prefix}${String(nextNum).padStart(padLen, '0')}`;
    }
    return {
      sourceColIndex: colIdx,
      sourceHeader,
      tpDescription,
      tpCode,
    };
  });
}

export function scoreToTpStatus(rawValue: string, kktp: number): TpStatusValue {
  const trimmed = String(rawValue ?? '').trim();
  if (!trimmed || trimmed === '-' || trimmed === '—') return '';

  const upper = trimmed.toUpperCase();
  if (upper === 'T' || upper === 'TERCAPAI' || upper === 'TINGGI') return 'T';
  if (
    upper === 'R' ||
    upper === 'RENDAH' ||
    upper === 'BELUM TERCAPAI' ||
    upper === 'PERLU BIMBINGAN'
  ) {
    return 'R';
  }

  const num = Number(trimmed.replace(',', '.'));
  if (!Number.isNaN(num)) {
    return num >= kktp ? 'T' : 'R';
  }

  return '';
}

export function formatNilaiRaporValue(rawValue: string, roundToInt: boolean): string {
  const trimmed = String(rawValue ?? '').trim();
  if (!trimmed || trimmed === '-' || trimmed === '—') return '';
  const num = Number(trimmed.replace(',', '.'));
  if (Number.isNaN(num)) return trimmed;
  return roundToInt ? String(Math.round(num)) : trimmed;
}

export function convertParsedSumToEraporRows(
  rows: string[][],
  mapping: SumatifEraporMapping,
  kktp: number,
  roundNilaiRapor = true,
  studentLookupList: StudentNisnLookup[] = [],
  comparisonMode: TpComparisonMode = 'nilai_rapor'
): SumatifEraporRow[] {
  const lookupMap = new Map<string, string>();
  for (const s of studentLookupList) {
    const key = norm(s.nama);
    const idVal = (s.nisn || s.nis || '').trim();
    if (key && idVal && !lookupMap.has(key)) {
      lookupMap.set(key, idVal);
    }
  }

  return rows.map((row, rowIndex) => {
    let nisn = mapping.nisnColIndex !== -1 ? (row[mapping.nisnColIndex] || '').trim() : '';
    const namaRaw = mapping.nameColIndex !== -1 ? (row[mapping.nameColIndex] || '').trim() : '';
    if (!nisn && namaRaw) {
      nisn = lookupMap.get(norm(namaRaw)) || '';
    }
    const namaSiswa = namaRaw.toUpperCase();
    const nilaiRaw =
      mapping.nilaiRaporColIndex !== -1 ? (row[mapping.nilaiRaporColIndex] || '').trim() : '';
    const nilaiRapor = formatNilaiRaporValue(nilaiRaw, roundNilaiRapor);

    const nilaiClean = nilaiRaw.replace(',', '.');
    const nilaiNum =
      nilaiClean !== '' && nilaiClean !== '-' && nilaiClean !== '—'
        ? Number(nilaiClean)
        : NaN;
    const threshold =
      comparisonMode === 'nilai_rapor' && !Number.isNaN(nilaiNum)
        ? nilaiNum
        : kktp;

    const tpValues: Record<number, TpStatusValue> = {};
    for (const colIdx of mapping.tpColIndices) {
      tpValues[colIdx] = scoreToTpStatus(row[colIdx] || '', threshold);
    }

    return {
      rowIndex,
      nisn,
      namaSiswa,
      nilaiRapor,
      tpValues,
    };
  });
}

export function buildEraporSumTsv(
  tpSpecs: SumatifEraporColumnSpec[],
  rows: SumatifEraporRow[],
  includeHeaders = true
): string {
  const lines: string[] = [];
  if (includeHeaders) {
    lines.push(
      ['NISN', 'NAMA SISWA', 'NILAI RAPOR', ...tpSpecs.map((s) => s.tpCode)].join('\t')
    );
  }
  for (const row of rows) {
    lines.push(
      [
        row.nisn,
        row.namaSiswa,
        row.nilaiRapor,
        ...tpSpecs.map((s) => row.tpValues[s.sourceColIndex] || ''),
      ].join('\t')
    );
  }
  return lines.join('\n');
}

export function downloadEraporSumCsv(
  tpSpecs: SumatifEraporColumnSpec[],
  rows: SumatifEraporRow[],
  title: string
): void {
  const headers = ['NISN', 'NAMA SISWA', 'NILAI RAPOR', ...tpSpecs.map((s) => s.tpCode)];
  const data = rows.map((row) => [
    row.nisn,
    row.namaSiswa,
    row.nilaiRapor,
    ...tpSpecs.map((s) => row.tpValues[s.sourceColIndex] || ''),
  ]);
  downloadSumatifCsv(headers, data, title || 'Konversi_Nilai_Rapor_TP');
}

function escapeHtmlCell(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function downloadEraporSumXls(
  tpSpecs: SumatifEraporColumnSpec[],
  rows: SumatifEraporRow[],
  title: string
): void {
  const tpCols = tpSpecs.length;
  const subHeadersHtml = tpSpecs
    .map(
      (s) =>
        `<th style="background:#4472C4;color:#FFFFFF;font-weight:bold;border:1px solid #000000;padding:6px 10px;text-align:center;">${escapeHtmlCell(
          s.tpCode
        )}</th>`
    )
    .join('');

  const bodyRowsHtml = rows
    .map((row) => {
      const tpCells = tpSpecs
        .map(
          (s) =>
            `<td style="border:1px solid #000000;padding:5px 8px;text-align:center;">${escapeHtmlCell(
              row.tpValues[s.sourceColIndex] || ''
            )}</td>`
        )
        .join('');
      return `<tr>
        <td style="border:1px solid #000000;padding:5px 8px;mso-number-format:'\\@';">${escapeHtmlCell(
          row.nisn
        )}</td>
        <td style="border:1px solid #000000;padding:5px 8px;">${escapeHtmlCell(row.namaSiswa)}</td>
        <td style="border:1px solid #000000;padding:5px 8px;text-align:center;">${escapeHtmlCell(
          row.nilaiRapor
        )}</td>
        ${tpCells}
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body>
  <table style="border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt;">
    <thead>
      <tr>
        <th rowspan="2" style="background:#4472C4;color:#FFFFFF;font-weight:bold;border:1px solid #000000;padding:8px 10px;text-align:center;">NISN</th>
        <th rowspan="2" style="background:#4472C4;color:#FFFFFF;font-weight:bold;border:1px solid #000000;padding:8px 12px;text-align:center;">NAMA SISWA</th>
        <th rowspan="2" style="background:#4472C4;color:#FFFFFF;font-weight:bold;border:1px solid #000000;padding:8px 10px;text-align:center;">NILAI RAPOR</th>
        ${
          tpCols > 0
            ? `<th colspan="${tpCols}" style="background:#4472C4;color:#FFFFFF;font-weight:bold;border:1px solid #000000;padding:6px 10px;text-align:center;">TINGKAT KETERCAPAIAN TP</th>`
            : ''
        }
      </tr>
      <tr>${subHeadersHtml}</tr>
    </thead>
    <tbody>${bodyRowsHtml}</tbody>
  </table>
</body>
</html>`;

  const blob = new Blob(['\uFEFF' + html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const safeName = (title || 'Konversi_Nilai_Rapor_TP')
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .replace(/\s+/g, '_');
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

