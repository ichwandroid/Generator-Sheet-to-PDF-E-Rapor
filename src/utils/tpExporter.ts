import Papa from 'papaparse';
import { EducationLevel } from '../types/rapor';

export interface TpRowItem {
  id: string;
  tingkat: string;
  fase: string;
  semester: string;
  tujuanPembelajaran: string;
}

export interface TpExportConfig {
  subjectName: string;
  subjectCode: string;
  jenjang: EducationLevel;
  defaultTingkat: string;
  defaultFase: string;
  defaultSemester: string;
  padTo100Rows: boolean;
  stripRaporBoilerplate: boolean;
  splitMultiline: boolean;
  splitVerbClauses: boolean;
  deduplicate: boolean;
}

export interface TpColumnSelection {
  tpColumns: string[];
  tingkatColumn: string;
  faseColumn: string;
  semesterColumn: string;
  mapelColumn: string;
}

export interface TpSheetMetadata {
  mataPelajaran: string;
  semester: string;
  tingkat: string;
  fase: string;
  jenjang: EducationLevel | '';
}

export interface ParsedTpSheet {
  headers: string[];
  rows: string[][];
  metadata: TpSheetMetadata;
}

export const SAMPLE_TP_HEADERS: string[] = [
  'NO',
  'MATA PELAJARAN',
  'TINGKAT',
  'FASE',
  'SEMESTER',
  'TUJUAN PEMBELAJARAN',
];

export const SAMPLE_TP_ROWS: string[][] = [
  [
    '1',
    'Pendidikan Agama Islam dan Budi Pekerti',
    '1',
    'A',
    '1',
    'Mengenal huruf hijaiyah dan harakatnya secara sederhana dengan benar.',
  ],
  [
    '2',
    'Pendidikan Agama Islam dan Budi Pekerti',
    '1',
    'A',
    '1',
    'Melafalkan surah Al-Fatihah dengan makhraj dan tartil yang tepat.',
  ],
  [
    '3',
    'Pendidikan Agama Islam dan Budi Pekerti',
    '1',
    'A',
    '1',
    'Menjelaskan makna rukun iman dan meneladani perilaku jujur dalam keseharian.',
  ],
  [
    '4',
    'Pendidikan Agama Islam dan Budi Pekerti',
    '1',
    'A',
    '1',
    'Mempraktikkan tata cara bersuci dan berwudu dengan tertib dan benar.',
  ],
];

const ROMAN_TO_ARABIC: Record<string, string> = {
  I: '1',
  II: '2',
  III: '3',
  IV: '4',
  V: '5',
  VI: '6',
  VII: '7',
  VIII: '8',
  IX: '9',
  X: '10',
  XI: '11',
  XII: '12',
};

const KKO_VERBS = [
  'mengidentifikasi',
  'menjelaskan',
  'mengenal',
  'meneladani',
  'membuat',
  'menerapkan',
  'memahami',
  'menyebutkan',
  'menceritakan',
  'membaca',
  'menulis',
  'menghafal',
  'membedakan',
  'menghitung',
  'menyelesaikan',
  'menganalisis',
  'melakukan',
  'menunjukkan',
  'mempraktikkan',
  'mengamati',
  'mengelompokkan',
  'membandingkan',
  'mengurutkan',
  'menyajikan',
  'menilai',
  'merancang',
  'menyusun',
  'menggunakan',
  'menjaga',
  'menguraikan',
  'menentukan',
  'menggambarkan',
  'memeragakan',
  'menyimak',
  'melafalkan',
  'menghaluskan',
  'memadukan',
  'menghasilkan',
  'mengaitkan',
  'mengerti',
  'mengetahui',
  'menghargai',
  'mensyukuri',
  'membiasakan',
  'menampilkan',
  'mengolah',
  'mengukur',
  'menafsirkan',
  'mengomunikasikan',
  'merefleksikan',
  'mengevaluasi',
  'memecahkan',
  'mengikuti',
  'mengucapkan',
  'menjelajahi',
  'menemukan',
  'menyimpulkan',
  'mengklasifikasikan',
  'menghubungkan',
  'mengembangkan',
  'merangkai',
  'menciptakan',
  'mengungkapkan',
  'menghindari',
  'menghormati',
  'berperilaku',
  'bersikap',
  'bekerja',
  'berdiskusi',
  'bercerita',
  'berhitung',
  'bernyanyi',
  'berdoa',
  'berlatih',
];

const VERB_CLAUSE_SPLIT_REGEX = new RegExp(
  `,\\s*(?:serta\\s+|dan\\s+)?(?=(?:${KKO_VERBS.join('|')})\\b)`,
  'i'
);

function normHeader(str: string): string {
  return str
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTingkat(raw: string): string {
  const cleaned = String(raw ?? '').trim();
  if (!cleaned) return '';

  const withoutPrefix = cleaned.replace(/^kelas\s+/i, '').trim();
  const numMatch = withoutPrefix.match(/\b(1[0-2]|[1-9])\b/);
  if (numMatch) {
    return numMatch[1];
  }

  const upperToken = withoutPrefix.toUpperCase().split(/[\s-]+/)[0];
  if (upperToken && ROMAN_TO_ARABIC[upperToken]) {
    return ROMAN_TO_ARABIC[upperToken];
  }

  return withoutPrefix;
}

export function inferFaseFromTingkat(tingkat: string): string {
  const n = parseInt(normalizeTingkat(tingkat), 10);
  if (!Number.isFinite(n)) return '';
  if (n <= 2) return 'A';
  if (n <= 4) return 'B';
  if (n <= 6) return 'C';
  if (n <= 9) return 'D';
  if (n === 10) return 'E';
  return 'F';
}

export function normalizeFase(raw: string, fallbackTingkat?: string): string {
  const cleaned = String(raw ?? '').trim();
  if (cleaned) {
    const m = cleaned.match(/^(?:fase\s*)?([A-F])\b/i);
    if (m) return m[1].toUpperCase();
    return cleaned.toUpperCase();
  }
  return fallbackTingkat ? inferFaseFromTingkat(fallbackTingkat) : '';
}

export function normalizeSemester(raw: string): string {
  const cleaned = String(raw ?? '').trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned === '1' || cleaned.includes('ganjil') || cleaned.includes('gasal') || cleaned === 'i') {
    return '1';
  }
  if (cleaned === '2' || cleaned.includes('genap') || cleaned === 'ii') {
    return '2';
  }
  const m = cleaned.match(/\b([12])\b/);
  return m ? m[1] : cleaned;
}

export function cleanTpText(raw: string, stripRaporBoilerplate: boolean): string {
  let text = String(raw ?? '')
    .replace(/[\r\n\u00A0]+/g, ' ')
    .replace(/\s+-\s*([a-zA-Z])/g, '-$1')
    .replace(/\s+/g, ' ')
    .replace(/^[,;.\s]+|[,;\s]+$/g, '')
    .trim();

  if (!text || /^[-–—]+$/.test(text)) return '';
  if (/^catatan\s*:/i.test(text)) return '';

  const upper = text.toUpperCase();
  if (['#N/A', '#REF!', '#VALUE!', '#NAME?', '#DIV/0!', '#ERROR!', 'N/A'].includes(upper)) {
    return '';
  }

  if (stripRaporBoilerplate) {
    text = text
      .replace(/^kompetensi\s+dalam\s+hal\s+/i, '')
      .replace(/^ananda\s+(?:telah\s+)?(?:mampu|menunjukkan\s+kemampuan)\s+(?:dalam\s+)?/i, '')
      .replace(/\s+(?:sudah\s+tercapai|masih\s+bisa\s+ditingkatkan|perlu\s+bimbingan)\.?$/i, '')
      .trim();
  }

  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function splitTpSegments(
  raw: string,
  options: { splitMultiline: boolean; splitVerbClauses: boolean }
): string[] {
  const primaryParts = options.splitMultiline
    ? raw
        .split(/[\r\n;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [raw.trim()].filter(Boolean);

  if (!options.splitVerbClauses) {
    return primaryParts;
  }

  const out: string[] = [];
  for (const part of primaryParts) {
    const clauses = part
      .split(VERB_CLAUSE_SPLIT_REGEX)
      .map((s) => s.replace(/^(?:serta|dan)\s+/i, '').trim())
      .filter(Boolean);

    if (clauses.length > 1) {
      out.push(...clauses);
    } else {
      out.push(part);
    }
  }
  return out;
}

export function truncateTpToLimit(text: string, maxLen = 100): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  const sliced = trimmed.slice(0, maxLen).trimEnd();
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace > Math.floor(maxLen * 0.65)) {
    return sliced.slice(0, lastSpace).trimEnd();
  }
  return sliced;
}

function scoreTpHeaderRow(row: string[]): number {
  const cells = row.map((c) => normHeader(String(c ?? ''))).filter(Boolean);
  if (cells.length === 0) return -1;

  let score = 0;
  for (const c of cells) {
    if (c.includes('tujuan pembelajaran') || c.includes('alur tujuan pembelajaran')) score += 10;
    else if (c.includes('input deskripsi')) score += 8;
    else if (c === 'tp' || /^tp\s*\d+$/.test(c)) score += 7;
    else if (c === 'no' || c === 'no.') score += 3;
    else if (c === 'tingkat' || c === 'kelas') score += 4;
    else if (c === 'fase') score += 4;
    else if (c === 'semester') score += 3;
    else if (c.includes('lingkup materi')) score += 3;
    else if (c.includes('capaian') || c.includes('deskripsi') || c.includes('kompetensi')) score += 2;
  }
  // Penalize metadata label rows like "Mata Pelajaran | Pendidikan Pancasila" or title banners
  if (cells.some((c) => c === 'mata pelajaran' || c === 'mapel')) score -= 4;
  return score;
}

export function parseTpSheetMatrix(rawMatrix: string[][]): ParsedTpSheet {
  const emptyMeta: TpSheetMetadata = {
    mataPelajaran: '',
    semester: '',
    tingkat: '',
    fase: '',
    jenjang: '',
  };

  if (!rawMatrix || rawMatrix.length === 0) {
    return { headers: [], rows: [], metadata: emptyMeta };
  }

  let bestHeaderIdx = -1;
  let bestScore = 0;

  const scanLimit = Math.min(rawMatrix.length, 30);
  for (let i = 0; i < scanLimit; i++) {
    const sc = scoreTpHeaderRow(rawMatrix[i]);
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

  // Extract metadata from rows above the table header
  const metadata: TpSheetMetadata = { ...emptyMeta };
  for (let r = 0; r < bestHeaderIdx; r++) {
    const row = rawMatrix[r] || [];
    for (let c = 0; c < row.length; c++) {
      const cell = String(row[c] ?? '').trim();
      if (!cell) continue;
      const n = normHeader(cell.replace(/:$/, ''));

      const findNextValue = (): string => {
        // Handle "Label: Value" in single cell
        const colonIdx = cell.indexOf(':');
        if (colonIdx !== -1) {
          const after = cell.slice(colonIdx + 1).trim();
          if (after) return after;
        }
        // Look rightward on the same row for first non-empty cell that is not another label
        for (let k = c + 1; k < row.length; k++) {
          const val = String(row[k] ?? '').trim();
          if (val) return val;
        }
        return '';
      };

      if (!metadata.mataPelajaran && (n === 'mata pelajaran' || n === 'mapel' || n.startsWith('mata pelajaran'))) {
        metadata.mataPelajaran = findNextValue();
      } else if (!metadata.semester && (n === 'semester' || n.startsWith('semester'))) {
        const val = findNextValue();
        if (val) metadata.semester = normalizeSemester(val);
      } else if (!metadata.tingkat && (n === 'tingkat' || n === 'kelas' || n.startsWith('kelas'))) {
        const val = findNextValue();
        if (val) metadata.tingkat = normalizeTingkat(val);
      } else if (!metadata.fase && (n === 'fase' || n.startsWith('fase'))) {
        const val = findNextValue();
        if (val) metadata.fase = normalizeFase(val);
      } else if (!metadata.jenjang && (n === 'jenjang' || n.startsWith('jenjang'))) {
        const val = findNextValue().toUpperCase();
        if (val === 'SD' || val === 'SMP' || val === 'SMA' || val === 'SMK') {
          metadata.jenjang = val;
        }
      }
    }
  }

  const headerRow = rawMatrix[bestHeaderIdx] || [];
  const dataCandidates = rawMatrix.slice(bestHeaderIdx + 1);
  const maxCols = Math.max(
    headerRow.length,
    ...dataCandidates.map((r) => r.length),
    0
  );

  // Keep only columns that have a non-empty header OR at least one non-empty data cell
  const activeColIndices: number[] = [];
  for (let col = 0; col < maxCols; col++) {
    const hVal = String(headerRow[col] ?? '').trim();
    const hasData = dataCandidates.some((r) => String(r[col] ?? '').trim() !== '');
    if (hVal || hasData) {
      activeColIndices.push(col);
    }
  }

  const usedHeaders = new Set<string>();
  const headers = activeColIndices.map((colIdx) => {
    const rawH = String(headerRow[colIdx] ?? '').trim();
    let label = rawH || `Kolom_${colIdx + 1}`;
    if (usedHeaders.has(label)) {
      let suffix = 2;
      while (usedHeaders.has(`${label} (${suffix})`)) suffix++;
      label = `${label} (${suffix})`;
    }
    usedHeaders.add(label);
    return label;
  });

  const rows = dataCandidates
    .map((r) => activeColIndices.map((colIdx) => String(r[colIdx] ?? '').trim()))
    .filter((r) => r.some((cell) => cell !== ''));

  return { headers, rows, metadata };
}

export function autoDetectTpColumns(headers: string[]): TpColumnSelection {
  const findCol = (patterns: RegExp[]): string => {
    for (const re of patterns) {
      const hit = headers.find((h) => re.test(normHeader(h)));
      if (hit) return hit;
    }
    return '';
  };

  const tingkatColumn = findCol([/^tingkat$/, /^kelas$/, /^kls$/, /\btingkat\b/, /\bkelas\b/]);
  const faseColumn = findCol([/^fase$/, /\bfase\b/]);
  const semesterColumn = findCol([/^semester$/, /^sem$/, /\bsemester\b/]);
  const mapelColumn = findCol([/^mata pelajaran$/, /^mapel$/, /\bmata pelajaran\b/, /\bmapel\b/]);

  const tpColumns = headers.filter((h) => {
    const n = normHeader(h);
    return (
      n.includes('tujuan pembelajaran') ||
      n.includes('alur tujuan pembelajaran') ||
      n.includes('input deskripsi') ||
      /^tp\s*\d*$/.test(n) ||
      /^tp\b/.test(n) ||
      n.includes('deskripsi tp') ||
      n.includes('materi tp')
    );
  });

  if (tpColumns.length === 0) {
    const fallback = findCol([
      /capaian/,
      /kompetensi/,
      /deskripsi/,
      /indikator/,
      /tujuan/,
      /^max/,
    ]);
    if (fallback) {
      tpColumns.push(fallback);
    }
  }

  return {
    tpColumns,
    tingkatColumn,
    faseColumn,
    semesterColumn,
    mapelColumn,
  };
}

export function extractTpRowsFromSheet(
  headers: string[],
  rows: string[][],
  selection: TpColumnSelection,
  config: Pick<
    TpExportConfig,
    | 'defaultTingkat'
    | 'defaultFase'
    | 'defaultSemester'
    | 'stripRaporBoilerplate'
    | 'splitMultiline'
    | 'splitVerbClauses'
    | 'deduplicate'
  >
): TpRowItem[] {
  if (selection.tpColumns.length === 0) return [];

  const headerIndexMap = new Map<string, number>();
  headers.forEach((h, i) => {
    if (!headerIndexMap.has(h)) headerIndexMap.set(h, i);
  });

  const getCell = (row: string[], colName: string): string => {
    if (!colName) return '';
    const idx = headerIndexMap.get(colName);
    if (idx === undefined) return '';
    return String(row[idx] ?? '').trim();
  };

  const results: TpRowItem[] = [];
  const seenKeys = new Set<string>();

  rows.forEach((row, rIdx) => {
    const rawTingkat = getCell(row, selection.tingkatColumn);
    const tingkat = normalizeTingkat(rawTingkat) || normalizeTingkat(config.defaultTingkat) || '1';

    const rawFase = getCell(row, selection.faseColumn);
    const fase =
      normalizeFase(rawFase, tingkat) ||
      normalizeFase(config.defaultFase, tingkat) ||
      inferFaseFromTingkat(tingkat) ||
      'A';

    const rawSemester = getCell(row, selection.semesterColumn);
    const semester =
      normalizeSemester(rawSemester) || normalizeSemester(config.defaultSemester) || '1';

    selection.tpColumns.forEach((tpCol, cIdx) => {
      const rawTp = getCell(row, tpCol);
      if (!rawTp) return;

      const segments = splitTpSegments(rawTp, {
        splitMultiline: config.splitMultiline,
        splitVerbClauses: config.splitVerbClauses,
      });

      segments.forEach((seg, sIdx) => {
        const cleaned = cleanTpText(seg, config.stripRaporBoilerplate);
        if (!cleaned) return;

        const dedupKey = `${tingkat}|${fase}|${semester}|${cleaned.toLowerCase()}`;
        if (config.deduplicate && seenKeys.has(dedupKey)) return;
        seenKeys.add(dedupKey);

        results.push({
          id: `tp_${rIdx}_${cIdx}_${sIdx}_${results.length}`,
          tingkat,
          fase,
          semester,
          tujuanPembelajaran: cleaned,
        });
      });
    });
  });

  return results;
}

export function buildEraporTpCsv(rows: TpRowItem[], config: TpExportConfig): string {
  const subjectUpper = (config.subjectName || 'MATA PELAJARAN').trim().toUpperCase();
  const jenjangUpper = (config.jenjang || 'SD').trim().toUpperCase();
  const code = (config.subjectCode || '').trim();

  const headerBanner = `FORMAT IMPORT TP  ${subjectUpper} , JENJANG ${jenjangUpper}`;

  const matrix: (string | number)[][] = [
    [headerBanner, '', '', '', ''],
    ['', '', code, jenjangUpper, ''],
    ['NO', 'TINGKAT', 'FASE', 'SEMESTER', 'TUJUAN PEMBELAJARAN (Maximal 100 Karakter)'],
  ];

  const validRows = rows.filter((r) => r.tujuanPembelajaran.trim() !== '');
  const totalRows = config.padTo100Rows ? Math.max(100, validRows.length) : Math.max(1, validRows.length);

  for (let i = 0; i < totalRows; i++) {
    const item = validRows[i];
    if (item) {
      matrix.push([
        i + 1,
        item.tingkat.trim(),
        item.fase.trim(),
        item.semester.trim(),
        item.tujuanPembelajaran.trim(),
      ]);
    } else {
      matrix.push([i + 1, '', '', '', '']);
    }
  }

  return Papa.unparse(matrix, {
    newline: '\r\n',
  });
}

export function buildEraporTpFilename(subjectName: string): string {
  const cleaned = (subjectName || 'Mata_Pelajaran')
    .trim()
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .replace(/\s+/g, '_');
  return `f_tp__${cleaned}_.csv`;
}

export function downloadEraporTpCsv(rows: TpRowItem[], config: TpExportConfig): void {
  const csv = buildEraporTpCsv(rows, config);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildEraporTpFilename(config.subjectName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
