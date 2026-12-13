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

export const DATA_SEKOLAH_SOURCE_VALUE = '__DATA_SEKOLAH__';

export interface DataSekolahMetadata {
  namaSekolah: string;
  jenjang: EducationLevel | '';
  tingkat: string;
  fase: string;
  semester: string;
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

  const withoutPrefix = cleaned.replace(/^(?:tingkat|kelas|kls)\s*[:\-]?\s*/i, '').trim();

  // Match leading grade digit even when attached to class letter (e.g. "6B", "1A")
  const leadingNumMatch = withoutPrefix.match(/^(1[0-2]|[1-9])(?=[A-Za-z\s.\-/]|$)/);
  if (leadingNumMatch) {
    return leadingNumMatch[1];
  }

  const numMatch = withoutPrefix.match(/\b(1[0-2]|[1-9])\b/);
  if (numMatch) {
    return numMatch[1];
  }

  const upperToken = withoutPrefix.toUpperCase().split(/[\s.\-/]+/)[0];
  if (upperToken && ROMAN_TO_ARABIC[upperToken]) {
    return ROMAN_TO_ARABIC[upperToken];
  }

  return withoutPrefix;
}

export function findDataSekolahTabTitle(
  tabs: { sheetId: number; title: string }[]
): string | null {
  if (!tabs || tabs.length === 0) return null;
  const exact = tabs.find((t) => normHeader(t.title) === 'data sekolah');
  if (exact) return exact.title;
  const contains = tabs.find((t) => normHeader(t.title).includes('data sekolah'));
  if (contains) return contains.title;
  const fallback = tabs.find((t) => {
    const n = normHeader(t.title);
    return n === 'sekolah' || n === 'identitas sekolah' || n === 'profil sekolah';
  });
  return fallback ? fallback.title : null;
}

function inferJenjangFromText(raw: string): EducationLevel | '' {
  const upper = String(raw ?? '').trim().toUpperCase();
  if (!upper) return '';
  if (upper === 'SD' || upper === 'SMP' || upper === 'SMA' || upper === 'SMK') {
    return upper;
  }
  if (/^(?:SD|SDN|SDS|SDI|SDIT|MIN|MIS|MI)\b/.test(upper) || /\bSEKOLAH DASAR\b/.test(upper)) {
    return 'SD';
  }
  if (/^(?:SMP|SMPN|SMPS|SMPIT|MTSN|MTS)\b/.test(upper)) {
    return 'SMP';
  }
  if (/^(?:SMK|SMKN|SMKS)\b/.test(upper)) {
    return 'SMK';
  }
  if (/^(?:SMA|SMAN|SMAS|MAN|MA)\b/.test(upper)) {
    return 'SMA';
  }
  return '';
}

function isLikelySekolahLabel(cell: string): boolean {
  const n = normHeader(cell.replace(/[:=]+$/, ''));
  if (!n) return false;
  return (
    n === 'no' ||
    n === 'no.' ||
    n === 'nama sekolah' ||
    n === 'sekolah' ||
    n === 'npsn' ||
    n === 'nss' ||
    n === 'jenjang' ||
    n === 'tingkat' ||
    n === 'tingkat kelas' ||
    n === 'kelas' ||
    n === 'rombel' ||
    n === 'fase' ||
    n === 'semester' ||
    n === 'tahun pelajaran' ||
    n === 'tahun ajaran' ||
    n === 'tapel' ||
    n.startsWith('alamat') ||
    n.startsWith('kepala sekolah') ||
    n.startsWith('wali kelas')
  );
}

export function parseDataSekolahMetadata(rawMatrix: string[][]): DataSekolahMetadata {
  const result: DataSekolahMetadata = {
    namaSekolah: '',
    jenjang: '',
    tingkat: '',
    fase: '',
    semester: '',
  };

  if (!rawMatrix || rawMatrix.length === 0) return result;

  let explicitTingkatRaw = '';
  let kelasRaw = '';
  let explicitFaseRaw = '';

  // 1. Check for tabular header row (e.g., | NAMA SEKOLAH | TINGKAT | FASE | SEMESTER |)
  const scanHeaderLimit = Math.min(rawMatrix.length, 20);
  for (let r = 0; r < scanHeaderLimit; r++) {
    const row = rawMatrix[r] || [];
    const normCells = row.map((c) => normHeader(String(c ?? '').replace(/:$/, '')));
    const headerKeywordsCount = normCells.filter((c) =>
      ['tingkat', 'kelas', 'rombel', 'fase', 'semester', 'jenjang', 'nama sekolah', 'npsn'].includes(c)
    ).length;

    if (headerKeywordsCount >= 2 && r + 1 < rawMatrix.length) {
      // Find the first non-empty data row below header row
      for (let dr = r + 1; dr < Math.min(rawMatrix.length, r + 10); dr++) {
        const dataRow = rawMatrix[dr] || [];
        if (!dataRow.some((c) => String(c ?? '').trim() !== '')) continue;
        // Skip if this row also looks like headers
        const dataNormCount = dataRow.filter((c) => isLikelySekolahLabel(String(c ?? ''))).length;
        if (dataNormCount >= 2) continue;

        normCells.forEach((hdr, colIdx) => {
          const val = String(dataRow[colIdx] ?? '').trim();
          if (!val) return;
          if (!result.namaSekolah && (hdr === 'nama sekolah' || hdr === 'sekolah')) {
            result.namaSekolah = val;
          } else if (!result.jenjang && hdr === 'jenjang') {
            result.jenjang = inferJenjangFromText(val);
          } else if (!explicitTingkatRaw && (hdr === 'tingkat' || hdr === 'tingkat kelas')) {
            explicitTingkatRaw = val;
          } else if (!kelasRaw && (hdr === 'kelas' || hdr === 'rombel')) {
            kelasRaw = val;
          } else if (!explicitFaseRaw && hdr === 'fase') {
            explicitFaseRaw = val;
          } else if (!result.semester && (hdr === 'semester' || hdr === 'sem')) {
            result.semester = normalizeSemester(val);
          }
        });
        break;
      }
    }
  }

  // 2. Scan key-value pairs across rows (e.g., | Tingkat | : | 1 | or | Fase : A |)
  for (let r = 0; r < rawMatrix.length; r++) {
    const row = rawMatrix[r] || [];
    for (let c = 0; c < row.length; c++) {
      const cell = String(row[c] ?? '').trim();
      if (!cell) continue;
      const n = normHeader(cell.replace(/[:=]+$/, ''));

      const findKeyValue = (): string => {
        const colonIdx = cell.indexOf(':');
        if (colonIdx !== -1) {
          const after = cell.slice(colonIdx + 1).trim();
          if (after) return after;
        }
        for (let k = c + 1; k < Math.min(row.length, c + 6); k++) {
          const v = String(row[k] ?? '').trim();
          if (!v || v === ':' || v === '=' || v === '-') continue;
          if (isLikelySekolahLabel(v)) return '';
          return v;
        }
        return '';
      };

      if (!result.namaSekolah && (n === 'nama sekolah' || n === 'sekolah' || n === 'satuan pendidikan')) {
        const v = findKeyValue();
        if (v) result.namaSekolah = v;
      } else if (!result.jenjang && (n === 'jenjang' || n === 'jenjang pendidikan')) {
        const v = findKeyValue();
        if (v) result.jenjang = inferJenjangFromText(v);
      } else if (
        !explicitTingkatRaw &&
        (n === 'tingkat' || n === 'tingkat kelas' || n === 'tingkat / kelas' || n === 'tingkat/kelas')
      ) {
        const v = findKeyValue();
        if (v) explicitTingkatRaw = v;
      } else if (
        !kelasRaw &&
        (n === 'kelas' || n === 'rombel' || n === 'kelas / fase' || n === 'kelas/fase' || n === 'kelas / rombel')
      ) {
        const v = findKeyValue();
        if (v) kelasRaw = v;
      } else if (!explicitFaseRaw && (n === 'fase' || n === 'fase pembelajaran' || n.startsWith('fase '))) {
        const v = findKeyValue();
        if (v) explicitFaseRaw = v;
      } else if (!result.semester && (n === 'semester' || n === 'sem' || n.startsWith('semester'))) {
        const v = findKeyValue();
        if (v) result.semester = normalizeSemester(v);
      }
    }
  }

  // Also allow extracting Fase embedded inside "Kelas / Fase" value (e.g. "I A / Fase A")
  if (!explicitFaseRaw && kelasRaw) {
    const faseInKelas = kelasRaw.match(/\bfase\s*([A-F])\b/i);
    if (faseInKelas) {
      explicitFaseRaw = faseInKelas[1].toUpperCase();
    }
  }

  const tingkat = normalizeTingkat(explicitTingkatRaw) || normalizeTingkat(kelasRaw);
  const fase = normalizeFase(explicitFaseRaw, tingkat);
  const jenjang = result.jenjang || inferJenjangFromText(result.namaSekolah);

  return {
    namaSekolah: result.namaSekolah,
    jenjang,
    tingkat,
    fase,
    semester: result.semester,
  };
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
    const useDataSekolahTingkat = selection.tingkatColumn === DATA_SEKOLAH_SOURCE_VALUE;
    const rawTingkat = useDataSekolahTingkat ? '' : getCell(row, selection.tingkatColumn);
    const tingkat = normalizeTingkat(rawTingkat) || normalizeTingkat(config.defaultTingkat) || '1';

    const useDataSekolahFase = selection.faseColumn === DATA_SEKOLAH_SOURCE_VALUE;
    const rawFase = useDataSekolahFase ? '' : getCell(row, selection.faseColumn);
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
