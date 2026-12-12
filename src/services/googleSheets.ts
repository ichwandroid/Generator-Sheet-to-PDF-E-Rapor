import Papa from 'papaparse';
import { SheetTabInfo } from '../types/rapor';

export interface ParsedSheetUrl {
  spreadsheetId: string;
  gid?: string;
}

export function parseGoogleSheetUrl(rawUrl: string): ParsedSheetUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Support pasting raw spreadsheet ID directly as well
  if (/^[a-zA-Z0-9-_]{25,}$/.test(trimmed)) {
    return { spreadsheetId: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname.includes('docs.google.com')) {
      return null;
    }
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (!match || !match[1]) return null;

    let gid = parsed.searchParams.get('gid') || undefined;
    if (!gid && parsed.hash) {
      const hashMatch = parsed.hash.match(/gid=(\d+)/);
      if (hashMatch && hashMatch[1]) {
        gid = hashMatch[1];
      }
    }
    return { spreadsheetId: match[1], gid };
  } catch {
    return null;
  }
}

export async function fetchPrivateSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<{ title: string; tabs: SheetTabInfo[] }> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?includeGridData=false`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new Error('TOKEN_EXPIRED');
  }
  if (res.status === 403) {
    throw new Error('Akun Google Anda tidak memiliki izin membaca spreadsheet ini. Pastikan file dibagikan ke akun Anda.');
  }
  if (res.status === 404) {
    throw new Error('Spreadsheet tidak ditemukan. Periksa kembali link Google Sheet Anda.');
  }
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Gagal membaca metadata spreadsheet (${res.status}).`);
  }

  const data = await res.json();
  const title: string = data?.properties?.title || 'Spreadsheet Sekolah';
  const tabs: SheetTabInfo[] = Array.isArray(data?.sheets)
    ? data.sheets.map((s: { properties?: { sheetId?: number; title?: string } }) => ({
        sheetId: s.properties?.sheetId ?? 0,
        title: s.properties?.title || 'Sheet1',
      }))
    : [{ sheetId: 0, title: 'Sheet1' }];

  return { title, tabs };
}

export async function fetchPrivateSheetValues(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string
): Promise<{ headers: string[]; rows: string[][]; rawMatrix: string[][] }> {
  const encodedRange = encodeURIComponent(`'${sheetTitle.replace(/'/g, "''")}'!A1:ZZ1000`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}?majorDimension=ROWS`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new Error('TOKEN_EXPIRED');
  }
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Gagal membaca data tab "${sheetTitle}".`);
  }

  const data = await res.json();
  const values: string[][] = Array.isArray(data?.values) ? data.values : [];
  return { ...normalizeTableMatrix(values), rawMatrix: values };
}

export async function fetchPublicSheetCsv(
  url: string,
  gid?: string
): Promise<{
  spreadsheetId: string;
  gid: string;
  headers: string[];
  rows: string[][];
  rawMatrix: string[][];
}> {
  const res = await fetch('/api/public-sheet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, gid }),
  });

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (payload?.requiresAuth) {
      throw new Error('AUTH_REQUIRED');
    }
    throw new Error(payload?.error || 'Gagal mengambil data dari link Google Sheet.');
  }

  const parsed = Papa.parse<string[]>(payload.csv, {
    skipEmptyLines: 'greedy',
  });

  const normalized = normalizeTableMatrix(parsed.data);
  return {
    spreadsheetId: payload.spreadsheetId,
    gid: payload.gid,
    headers: normalized.headers,
    rows: normalized.rows,
    rawMatrix: parsed.data,
  };
}

export function parseUploadedCsvFile(
  file: File
): Promise<{ headers: string[]; rows: string[][]; rawMatrix: string[][] }> {
  return new Promise((resolve, reject) => {
    Papa.parse<string[]>(file, {
      skipEmptyLines: 'greedy',
      complete: (results) => {
        resolve({ ...normalizeTableMatrix(results.data), rawMatrix: results.data });
      },
      error: (error) => {
        reject(new Error(`Gagal membaca file CSV: ${error.message}`));
      },
    });
  });
}

function normalizeTableMatrix(matrix: string[][]): { headers: string[]; rows: string[][] } {
  if (!matrix || matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  // Find first non-empty row as header
  const headerIdx = matrix.findIndex((r) => r.some((cell) => String(cell ?? '').trim() !== ''));
  if (headerIdx === -1) {
    return { headers: [], rows: [] };
  }

  const rawHeaders = matrix[headerIdx].map((h, i) => {
    const cleaned = String(h ?? '').trim();
    return cleaned || `Kolom_${i + 1}`;
  });

  const width = rawHeaders.length;
  const dataRows = matrix
    .slice(headerIdx + 1)
    .filter((row) => row.some((cell) => String(cell ?? '').trim() !== ''))
    .map((row) => {
      const padded = new Array<string>(width).fill('');
      for (let i = 0; i < width; i++) {
        padded[i] = String(row[i] ?? '').trim();
      }
      return padded;
    });

  return { headers: rawHeaders, rows: dataRows };
}

export const SAMPLE_HEADERS: string[] = [
  'no',
  'nisn',
  'nama',
  'sekolah',
  'alamat',
  'kelas',
  'namakls',
  'fase',
  'semester',
  'tapel',
  'mapel1',
  'pabp',
  'maxpabp',
  'minpabp',
  'mapel2',
  'pp',
  'maxpp',
  'minpp',
  'mapel3',
  'bi',
  'maxbi',
  'minbi',
  'mapel4',
  'mat',
  'maxmat',
  'minmat',
  'mapel5',
  'ipas',
  'maxipas',
  'minipas',
  'mapel6',
  'pjok',
  'maxpjok',
  'minpjok',
  'mapel7',
  'sb',
  'maxsb',
  'minsb',
  'mapel8',
  'bing',
  'maxbing',
  'minbing',
  'mapel9',
  'kka',
  'maxkka',
  'minkka',
  'mapel10',
  'jawa',
  'maxjawa',
  'minjawa',
  'ekstra1',
  'nekstra1',
  'ketekstra1',
  'ekstra2',
  'nekstra2',
  'ketekstra2',
  'sakit',
  'izin',
  'alpa',
  'saran',
  'ks',
  'nipks',
  'walas',
  'nipgr',
  'dpl1',
  'apk1',
  'dpl2',
  'apk2',
  'dpl3',
  'apk3',
  'dpl4',
  'apk4',
  'dpl5',
  'apk5',
  'dpl6',
  'apk6',
  'dpl7',
  'apk7',
  'dpl8',
  'apk8',
];

export const SAMPLE_ROWS: string[][] = [
  [
    '1',
    '3176671668',
    'Abqori Kenzie Ramadhan',
    'SD Anak Saleh',
    'Jl. Arumba No. 31',
    'I',
    'A - Topaz',
    'Fase A',
    'Ganjil',
    '2026/2027',
    'Pendidikan Agama dan Budi Pekerti',
    '84',
    'Kompetensi dalam hal menceritakan dan menjelaskan kelahiran dan masa kanak-kanak Nabi Muhammad saw, menerapkan akhlak terhadap Allah Swt dengan berbaik sangka kepada-Nya dan menerapkan azan dan ikamah sudah tercapai.',
    'Kompetensi dalam hal membaca, menulis, membedakan, menghafal, dan menjelaskan huruf hijaiyah bersambung (3 kata atau lebih), praktik bacaan mad tabi\'i, Surah Al-Kautsar dan menjelaskan sifat-sifat Allah Swt masih bisa ditingkatkan.',
    'Pendidikan Pancasila',
    '84',
    'Kompetensi dalam hal menjelaskan makna aturan, kewajiban dan hak di rumah, di sekolah, dan di lingkungan masyarakat serta membuat aturan menciptakan ruangan bersih sudah tercapai.',
    'Kompetensi dalam hal mengidentifikasi bunyi dan simbol sila-sila Pancasila serta penerapan sila Pancasila di lingkungan rumah, sekolah, dan masyarakat masih bisa ditingkatkan.',
    'Bahasa Indonesia',
    '100',
    'Kompetensi dalam hal mengidentifikasi kata-kata dan makna kata tentang pertumbuhan dan perkembangan makhluk hidup, menjelaskan informasi dan ide pokok dalam teks, menuliskan penggunaan tanda hubung dalam kalimat, serta membaca puisi anak sudah tercapai.',
    '-',
    'Matematika',
    '77',
    'Kompetensi dalam hal membaca, menuliskan, membandingkan, mengurutkan nilai tempat bilangan cacah serta memecahkan masalah berkaitan uang sudah tercapai.',
    'Kompetensi dalam hal menyelesaikan operasi perkalian dan pembagian bilangan cacah serta soal cerita penjumlahan dan pengurangan masih bisa ditingkatkan.',
    'Ilmu Pengetahuan Alam dan Sosial',
    '92',
    'Kompetensi dalam hal mengidentifikasi karakteristik hewan berdasarkan tulang belakang serta membandingkan siklus hidup hewan dan manusia sudah tercapai.',
    'Kompetensi dalam hal menganalisis perubahan wujud benda, tahapan siklus air, serta menjaga kelestarian tumbuhan masih bisa ditingkatkan.',
    'Pendidikan Jasmani, Olahraga, dan Kesehatan',
    '82',
    'Kompetensi dalam hal menghaluskan keterampilan gerak fundamental dan menerapkan strategi gerak sederhana sudah tercapai.',
    'Kompetensi dalam hal menerapkan peraturan untuk menumbuhkan fair play di dalam berbagai aktivitas jasmani masih bisa ditingkatkan.',
    'Seni dan Budaya',
    '87',
    'Kompetensi dalam hal menghasilkan karya seni rupa komik yang mewakili kegiatan sekitar sudah tercapai.',
    'Kompetensi dalam hal membuat gambar dekoratif dan memainkan alat musik melodis mengikuti irama lagu nasional masih bisa ditingkatkan.',
    'Bahasa Inggris',
    '87',
    'Kompetensi dalam hal mengidentifikasi kata sifat, kata letak, serta mendeskripsikan sesuatu dan memberi instruksi sederhana sudah tercapai.',
    'Kompetensi dalam hal menyimak kosakata makanan dan hewan favorit serta bertanya menggunakan "how many" masih bisa ditingkatkan.',
    'Koding dan Kecerdasan Artifisial',
    '',
    '#N/A',
    '#N/A',
    'Bahasa Jawa',
    '92',
    'Kompetensi dalam hal menjelaskan isi teks narasi fabel dan legenda yang dibacakan atau didengar sudah tercapai.',
    'Kompetensi dalam hal menulis teks narasi dan teks dheskripsi dengan informasi yang rinci dan akurat masih bisa ditingkatkan.',
    'Pramuka',
    'Mahir',
    'Ananda telah mengikuti materi Dwi Satya dan Dwi Dharma, Tunas Kelapa, 8 Arah Mata Angin, Sejarah Lagu Indonesia Raya, P3K, dan Makanan Sehat.',
    'Badminton',
    'Cakap',
    'Ananda telah mengikuti materi pukulan forehand seperti lob, dropshot, netting, dan smash dengan baik.',
    '3',
    '1',
    '-',
    'Alhamdulillah, ananda telah mengikuti kegiatan pembelajaran semester 1 dengan sangat baik, aktif mengikuti kegiatan di kelas, serta mampu bekerja sama dengan teman dan guru dengan baik.',
    'Andreas Setiyono, S.Pd.Gr., M.Kom',
    '0796071420',
    'Miftakul Jannah, S.Pd',
    '07962314196',
    'Keimanan dan Ketakwaan terhadap Tuhan Yang Maha Esa',
    'Mengenal dan mencoba bersikap jujur, peduli, dan tanggung jawab dengan bimbingan.',
    '-',
    '#N/A',
    '-',
    '#N/A',
    '-',
    '#N/A',
    'Kolaborasi',
    'Mulai menunjukkan kepedulian pada teman sebaya dan anggota keluarga dengan bimbingan guru dan orang tua.',
    '-',
    '#N/A',
    'Kesehatan',
    'Berperilaku sehat fisik dan mental, menjaga kebugaran dengan berolahraga teratur, serta menerapkan pola makan bergizi seimbang.',
    '-',
    '#N/A',
  ],
  [
    '2',
    '3176671669',
    'Aisyah Putri Ramadhani',
    'SD Anak Saleh',
    'Jl. Arumba No. 31',
    'I',
    'A - Topaz',
    'Fase A',
    'Ganjil',
    '2026/2027',
    'Pendidikan Agama dan Budi Pekerti',
    '92',
    'Kompetensi dalam hal melafalkan huruf hijaiyah bersambung dan menerapkan adab santun terhadap orang tua dan guru sudah tercapai.',
    'Kompetensi dalam hal menjelaskan makna Asmaul Husna dan kisah keteladanan nabi masih bisa ditingkatkan.',
    'Pendidikan Pancasila',
    '90',
    'Kompetensi dalam hal mengenali simbol sila-sila Pancasila dan menerapkan aturan di rumah serta sekolah sudah tercapai.',
    'Kompetensi dalam hal menceritakan pengalaman kerja sama menjaga kerukunan antar teman masih bisa ditingkatkan.',
    'Bahasa Indonesia',
    '94',
    'Kompetensi dalam hal membaca nyaring kalimat sederhana dengan intonasi tepat dan menulis kalimat efektif sudah tercapai.',
    'Kompetensi dalam hal menyunting penggunaan huruf kapital pada nama diri masih bisa ditingkatkan.',
    'Matematika',
    '91',
    'Kompetensi dalam hal melakukan penjumlahan, pengurangan, dan mengenali bangun datar sederhana sudah tercapai.',
    'Kompetensi dalam hal menyelesaikan soal cerita pengukuran panjang dan berat masih bisa ditingkatkan.',
    'Ilmu Pengetahuan Alam dan Sosial',
    '89',
    'Kompetensi dalam hal menjelaskan bagian tubuh tumbuhan dan perubahan wujud benda di sekitar sudah tercapai.',
    'Kompetensi dalam hal mengaitkan kondisi cuaca dengan aktivitas manusia sehari-hari masih bisa ditingkatkan.',
    'Pendidikan Jasmani, Olahraga, dan Kesehatan',
    '87',
    'Kompetensi dalam hal melakukan gerak lokomotor dan menjaga kebersihan diri dengan disiplin sudah tercapai.',
    'Kompetensi dalam hal koordinasi gerak berirama mengikuti ketukan musik masih bisa ditingkatkan.',
    'Seni dan Budaya',
    '93',
    'Kompetensi dalam hal menggambar ekspresif dan menyanyikan lagu anak dengan tempo yang sesuai sudah tercapai.',
    'Kompetensi dalam hal memadukan warna gradasi pada karya seni dua dimensi masih bisa ditingkatkan.',
    'Bahasa Inggris',
    '91',
    'Kompetensi dalam hal menyebutkan kosakata anggota keluarga, warna, dan angka dalam percakapan sederhana sudah tercapai.',
    'Kompetensi dalam hal menyusun kalimat tanya sederhana mengenai benda favorit masih bisa ditingkatkan.',
    'Koding dan Kecerdasan Artifisial',
    '',
    '#N/A',
    '#N/A',
    'Bahasa Jawa',
    '88',
    'Kompetensi dalam hal menyimak dongeng fabel berbahasa Jawa dan mengucapkan salam krama sudah tercapai.',
    'Kompetensi dalam hal membaca kosakata sederhana beraksara Jawa masih bisa ditingkatkan.',
    'Pramuka',
    'Mahir',
    'Aktif mengikuti latihan mingguan dan menunjukkan kepemimpinan regu yang baik.',
    'Seni Tari',
    'Sangat Baik',
    'Terampil memeragakan gerak tari kreasi daerah dengan percaya diri.',
    '0',
    '1',
    '-',
    'Alhamdulillah, ananda menunjukkan semangat belajar yang sangat tinggi, santun, dan konsisten menyelesaikan tugas dengan rapi.',
    'Andreas Setiyono, S.Pd.Gr., M.Kom',
    '0796071420',
    'Miftakul Jannah, S.Pd',
    '07962314196',
    'Keimanan dan Ketakwaan terhadap Tuhan Yang Maha Esa',
    'Menunjukkan sikap jujur, rajin berdoa sebelum belajar, dan menyayangi sesama teman.',
    '-',
    '#N/A',
    '-',
    '#N/A',
    '-',
    '#N/A',
    'Kolaborasi',
    'Aktif bekerja sama dengan teman sebaya dalam kegiatan kelompok dan menjaga kebersihan kelas.',
    '-',
    '#N/A',
    'Kesehatan',
    'Terbiasa membawa bekal sehat bergizi seimbang dan aktif mengikuti senam pagi sekolah.',
    '-',
    '#N/A',
  ],
];

export function downloadTemplateCsv() {
  const csvContent = Papa.unparse({
    fields: SAMPLE_HEADERS,
    data: SAMPLE_ROWS.slice(0, 2),
  });
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Template_Google_Sheet_Rapor_Kurikulum_Merdeka.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
