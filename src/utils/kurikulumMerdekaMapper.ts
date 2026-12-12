import {
  ColumnMapping,
  EkskulColumnGroup,
  KokurikulerColumnPair,
  P5ColumnGroup,
  StudentReportData,
  SubjectColumnPair,
} from '../types/rapor';

function norm(str: string): string {
  return str
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanSheetCell(raw: string | undefined | null): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const upper = s.toUpperCase();
  if (
    upper === '#N/A' ||
    upper === '#REF!' ||
    upper === '#VALUE!' ||
    upper === '#NAME?' ||
    upper === '#DIV/0!' ||
    upper === '#ERROR!' ||
    upper === 'N/A'
  ) {
    return '';
  }
  return s;
}

function cleanDescriptionCell(raw: string | undefined | null): string {
  const cleaned = cleanSheetCell(raw)
    .replace(/[\r\n\u00A0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /^[-–—]+$/.test(cleaned)) {
    return '';
  }
  return cleaned;
}

function isIgnoredSystemHeader(header: string): boolean {
  const h = norm(header);
  if (!h) return true;
  if (['no', 'no.', 'nomor', 'timestamp', 'email', 'id'].includes(h)) return true;
  if (
    h.startsWith('merged doc') ||
    h.startsWith('link to merged') ||
    h.startsWith('document merge status') ||
    h.includes('merged doc id') ||
    h.includes('merged doc url')
  ) {
    return true;
  }
  return false;
}

function findHeader(headers: string[], candidates: string[]): string {
  for (const cand of candidates) {
    const found = headers.find((h) => norm(h) === norm(cand));
    if (found) return found;
  }
  for (const cand of candidates) {
    const found = headers.find((h) => norm(h).includes(norm(cand)));
    if (found) return found;
  }
  return '';
}

const KNOWN_SUBJECT_CODES: Record<string, string> = {
  pabp: 'Pendidikan Agama dan Budi Pekerti',
  pai: 'Pendidikan Agama dan Budi Pekerti',
  paibp: 'Pendidikan Agama dan Budi Pekerti',
  pp: 'Pendidikan Pancasila',
  ppkn: 'Pendidikan Pancasila',
  bi: 'Bahasa Indonesia',
  bind: 'Bahasa Indonesia',
  mat: 'Matematika',
  mtk: 'Matematika',
  ipas: 'Ilmu Pengetahuan Alam dan Sosial',
  ipa: 'Ilmu Pengetahuan Alam (IPA)',
  ips: 'Ilmu Pengetahuan Sosial (IPS)',
  pjok: 'Pendidikan Jasmani, Olahraga, dan Kesehatan',
  sb: 'Seni dan Budaya',
  sbdp: 'Seni dan Budaya',
  bing: 'Bahasa Inggris',
  big: 'Bahasa Inggris',
  kka: 'Koding dan Kecerdasan Artifisial',
  inf: 'Informatika',
  jawa: 'Bahasa Jawa',
  bjawa: 'Bahasa Jawa',
  sunda: 'Bahasa Sunda',
  mulok1: 'Muatan Lokal 1',
  mulok2: 'Muatan Lokal 2',
  mulok3: 'Muatan Lokal 3',
  mulok4: 'Muatan Lokal 4',
  mulok5: 'Muatan Lokal 5',
};

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  const used = new Set<string>();

  // Tandai kolom sistem / Autocrat mail merge agar tidak terdeteksi sebagai mapel
  for (const h of headers) {
    if (isIgnoredSystemHeader(h)) {
      used.add(h);
    }
  }

  const pick = (candidates: string[]): string => {
    const avail = headers.filter((h) => !used.has(h));
    const found = findHeader(avail, candidates);
    if (found) used.add(found);
    return found;
  };

  const nisn = pick(['nisn']);
  const nis = pick(['nis', 'nomor induk', 'no induk']);
  const nama = pick(['nama murid', 'nama siswa', 'nama peserta didik', 'nama lengkap', 'nama']);
  const kelas = pick(['kelas', 'rombel']);
  const namaKelas = pick(['namakls', 'nama kelas', 'paralel']);
  const sekolah = pick(['sekolah', 'nama sekolah']);
  const alamatSekolah = pick(['alamat', 'alamat sekolah']);
  const fase = pick(['fase']);
  const semester = pick(['semester']);
  const tahunPelajaran = pick(['tapel', 'tahun pelajaran', 'tahun ajaran']);

  const sakit = pick(['sakit', 'absen sakit', 'ketidakhadiran sakit']);
  const izin = pick(['izin', 'ijin', 'absen izin']);
  const alpa = pick(['alpa', 'alpha', 'tanpa keterangan', 'alfa']);
  const teacherNote = pick(['saran', 'catatan wali kelas', 'catatan guru', 'catatan']);
  const promotionStatus = pick(['status kenaikan', 'keterangan kenaikan', 'naik kelas', 'keputusan']);

  const waliKelasName = pick(['walas', 'wali kelas', 'nama wali kelas']);
  const waliKelasNip = pick(['nipgr', 'nip wali', 'niy wali', 'nip guru']);
  const kepalaSekolahName = pick(['ks', 'kepala sekolah', 'nama kepala sekolah']);
  const kepalaSekolahNip = pick(['nipks', 'nip kepala sekolah', 'niy kepala sekolah']);

  // Detect Kokurikuler DPL/APK pairs (e.g., dpl1..dpl8 + apk1..apk8)
  const kokurikuler: KokurikulerColumnPair[] = [];
  for (const h of headers) {
    if (used.has(h)) continue;
    const m = h.trim().match(/^dpl(\d+)$/i);
    if (m) {
      const idx = m[1];
      used.add(h);
      const apkCol =
        headers.find((cand) => !used.has(cand) && new RegExp(`^apk${idx}$`, 'i').test(cand.trim())) || '';
      if (apkCol) used.add(apkCol);
      kokurikuler.push({
        id: `kokur_${idx}`,
        dimensiColumn: h,
        capaianColumn: apkCol,
      });
    }
  }
  if (kokurikuler.length === 0) {
    for (let i = 1; i <= 8; i++) {
      const dimCol = pick([`dimensi kokurikuler ${i}`, `dimensi ${i}`]);
      if (dimCol) {
        const capCol = pick([`capaian kokurikuler ${i}`, `apk ${i}`, `capaian dimensi ${i}`]);
        kokurikuler.push({
          id: `kokur_${i}`,
          dimensiColumn: dimCol,
          capaianColumn: capCol,
        });
      }
    }
  }

  // Detect Ekskul groups (ekstra1..4 / nekstra1..4 / ketekstra1..4)
  const extracurriculars: EkskulColumnGroup[] = [];
  for (let i = 1; i <= 5; i++) {
    const nameCol = pick([
      `ekstra${i}`,
      `ekstra ${i}`,
      `ekstrakurikuler ${i}`,
      `ekskul ${i}`,
      ...(i === 1 ? ['ekskul', 'ekstrakurikuler', 'ekstra'] : []),
    ]);
    if (nameCol) {
      const predCol = pick([
        `nekstra${i}`,
        `predikat ekskul ${i}`,
        `nilai ekskul ${i}`,
        `pencapaian ekskul ${i}`,
        `predikat ekstrakurikuler ${i}`,
        ...(i === 1 ? ['nekstra', 'predikat ekskul', 'nilai ekskul'] : []),
      ]);
      const descCol = pick([
        `ketekstra${i}`,
        `ket ekstra ${i}`,
        `ket ekskul ${i}`,
        `keterangan ekskul ${i}`,
        `deskripsi ekskul ${i}`,
        ...(i === 1 ? ['ketekstra', 'ket ekskul', 'keterangan ekskul'] : []),
      ]);
      extracurriculars.push({
        id: `ekskul_${i}`,
        nameColumn: nameCol,
        predicateColumn: predCol,
        descriptionColumn: descCol,
      });
    }
  }

  // Detect P5 groups
  const p5Projects: P5ColumnGroup[] = [];
  const p5Theme = pick(['tema p5', 'proyek p5', 'projek p5', 'p5 tema']);
  if (p5Theme) {
    const p5Dim = pick(['dimensi p5']);
    const p5Pred = pick(['predikat p5', 'nilai p5', 'capaian p5']);
    const p5Desc = pick(['catatan p5', 'deskripsi p5', 'keterangan p5']);
    p5Projects.push({
      id: 'p5_1',
      themeColumn: p5Theme,
      dimensionsColumn: p5Dim,
      predicateColumn: p5Pred,
      descriptionColumn: p5Desc,
    });
  }

  const subjects: SubjectColumnPair[] = [];
  const maxPrefixRegex = /^max([a-z0-9_]+)$/i;
  const minPrefixRegex = /^min([a-z0-9_]+)$/i;

  // Pass 0: Format berurutan "mapel1, pabp, maxpabp, minpabp, mapel2, pp, maxpp, minpp, ..."
  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (used.has(h)) continue;
    if (/^mapel\d+$/i.test(h.trim())) {
      const nextCol = headers[i + 1];
      if (nextCol && !used.has(nextCol)) {
        const code = nextCol.trim().toLowerCase();
        used.add(h);
        used.add(nextCol);

        const maxCol =
          headers.find((c) => !used.has(c) && c.trim().toLowerCase() === `max${code}`) || '';
        const minCol =
          headers.find((c) => !used.has(c) && c.trim().toLowerCase() === `min${code}`) || '';

        if (maxCol) used.add(maxCol);
        if (minCol) used.add(minCol);

        subjects.push({
          id: `subj_${subjects.length + 1}`,
          subjectName: KNOWN_SUBJECT_CODES[code] || nextCol.trim(),
          subjectNameColumn: h,
          scoreColumn: nextCol,
          descriptionColumn: '',
          maxDescriptionColumn: maxCol,
          minDescriptionColumn: minCol,
        });
      }
    }
  }

  const remaining = headers.filter((h) => !used.has(h));
  const scorePrefixRegex = /^(nilai|skor|angka|rata-rata)\s+(.+)$/i;
  const descPrefixRegex = /^(capaian|deskripsi|catatan|keterangan|narasi)\s+(.+)$/i;
  const scoreSuffixRegex = /^(.+?)\s*[-_(]?\s*(nilai|skor)$/i;
  const descSuffixRegex = /^(.+?)\s*[-_(]?\s*(capaian|deskripsi|deskripsi kompetensi)$/i;

  // Pass 1: Short codes without mapelN column (e.g. pabp + maxpabp + minpabp)
  for (const h of remaining) {
    if (used.has(h)) continue;
    const code = h.trim().toLowerCase();
    if (maxPrefixRegex.test(code) || minPrefixRegex.test(code)) continue;

    const maxCol = remaining.find((c) => !used.has(c) && c.trim().toLowerCase() === `max${code}`) || '';
    const minCol = remaining.find((c) => !used.has(c) && c.trim().toLowerCase() === `min${code}`) || '';

    if (maxCol || minCol || KNOWN_SUBJECT_CODES[code]) {
      used.add(h);
      if (maxCol) used.add(maxCol);
      if (minCol) used.add(minCol);

      subjects.push({
        id: `subj_${subjects.length + 1}`,
        subjectName: KNOWN_SUBJECT_CODES[code] || h.trim(),
        scoreColumn: h,
        descriptionColumn: '',
        maxDescriptionColumn: maxCol,
        minDescriptionColumn: minCol,
      });
    }
  }

  // Pass 2: "Nilai <Mapel>" paired with "Capaian/Deskripsi <Mapel>"
  for (const h of remaining) {
    if (used.has(h)) continue;
    const hTrim = h.trim();
    if (maxPrefixRegex.test(hTrim) || minPrefixRegex.test(hTrim)) continue;

    const prefixMatch = hTrim.match(scorePrefixRegex);
    const suffixMatch = hTrim.match(scoreSuffixRegex);

    if (prefixMatch || suffixMatch) {
      const subjectLabel = (prefixMatch ? prefixMatch[2] : suffixMatch![1]).trim();
      used.add(h);

      const descCol =
        remaining.find((cand) => {
          if (used.has(cand)) return false;
          const cTrim = cand.trim();
          const dp = cTrim.match(descPrefixRegex);
          if (dp && norm(dp[2]) === norm(subjectLabel)) return true;
          const ds = cTrim.match(descSuffixRegex);
          if (ds && norm(ds[1]) === norm(subjectLabel)) return true;
          return false;
        }) || '';

      if (descCol) used.add(descCol);

      subjects.push({
        id: `subj_${subjects.length + 1}`,
        subjectName: subjectLabel,
        scoreColumn: h,
        descriptionColumn: descCol,
      });
    }
  }

  // Pass 3: Remaining standalone subject columns
  for (const h of remaining) {
    if (used.has(h)) continue;
    const hTrim = h.trim();
    if (
      descPrefixRegex.test(hTrim) ||
      descSuffixRegex.test(hTrim) ||
      maxPrefixRegex.test(hTrim) ||
      minPrefixRegex.test(hTrim)
    ) {
      continue;
    }
    used.add(h);

    const descCol =
      remaining.find((cand) => {
        if (used.has(cand)) return false;
        const cTrim = cand.trim();
        const dp = cTrim.match(descPrefixRegex);
        if (dp && norm(dp[2]) === norm(hTrim)) return true;
        const ds = cTrim.match(descSuffixRegex);
        if (ds && norm(ds[1]) === norm(hTrim)) return true;
        return false;
      }) || '';

    if (descCol) used.add(descCol);

    subjects.push({
      id: `subj_${subjects.length + 1}`,
      subjectName: hTrim,
      scoreColumn: h,
      descriptionColumn: descCol,
    });
  }

  return {
    nama,
    nis,
    nisn,
    kelas,
    namaKelas,
    sekolah,
    alamatSekolah,
    fase,
    semester,
    tahunPelajaran,
    sakit,
    izin,
    alpa,
    teacherNote,
    promotionStatus,
    waliKelasName,
    waliKelasNip,
    kepalaSekolahName,
    kepalaSekolahNip,
    subjects,
    kokurikuler,
    extracurriculars,
    p5Projects,
  };
}

export function generateAutoMaxMinDescription(
  subjectName: string,
  rawScore: string,
  kkmThreshold = 75
): { max: string; min: string } {
  const num = parseFloat(rawScore.replace(',', '.'));
  if (Number.isNaN(num)) {
    return {
      max: `Menunjukkan pemahaman baik dalam kompetensi inti mata pelajaran ${subjectName}.`,
      min: `Perlu penguatan latihan pada penerapan konsep ${subjectName} secara mandiri.`,
    };
  }

  if (num >= 90) {
    return {
      max: `Menunjukkan penguasaan yang sangat baik dalam memahami konsep esensial dan menyelesaikan persoalan ${subjectName} secara mandiri.`,
      min: `Perlu pembiasaan eksplorasi studi kasus tingkat lanjut pada mata pelajaran ${subjectName}.`,
    };
  }
  if (num >= 82) {
    return {
      max: `Menunjukkan penguasaan yang baik dalam memahami materi pokok mata pelajaran ${subjectName}.`,
      min: `Perlu ketelitian lebih lanjut dalam menerapkan konsep ${subjectName} pada soal pemecahan masalah.`,
    };
  }
  if (num >= kkmThreshold) {
    return {
      max: `Telah mencapai ketuntasan pada kompetensi dasar mata pelajaran ${subjectName}.`,
      min: `Perlu pendampingan latihan bertahap untuk memperkuat pemahaman konsep lanjutan ${subjectName}.`,
    };
  }
  return {
    max: `Mulai menunjukkan pemahaman dasar pada sebagian materi ${subjectName}.`,
    min: `Perlu bimbingan intensif dan pengulangan materi esensial pada mata pelajaran ${subjectName}.`,
  };
}

export function inferFaseFromKelas(kelas: string): string {
  const k = kelas.toUpperCase();
  if (/\b(1|2|I|II)\b/.test(k)) return 'A';
  if (/\b(3|4|III|IV)\b/.test(k)) return 'B';
  if (/\b(5|6|V|VI)\b/.test(k)) return 'C';
  if (/\b(7|8|9|VII|VIII|IX)\b/.test(k)) return 'D';
  if (/\b(10|X)\b/.test(k)) return 'E';
  if (/\b(11|12|XI|XII)\b/.test(k)) return 'F';
  return 'A';
}

export function buildStudentsFromSheet(
  headers: string[],
  rows: string[][],
  mapping: ColumnMapping,
  options: {
    autoGenerateDescriptions: boolean;
    kkmThreshold: number;
    defaultFase?: string;
    defaultSemester?: string;
    defaultTahunPelajaran?: string;
  }
): StudentReportData[] {
  const colIdx = new Map<string, number>();
  headers.forEach((h, i) => colIdx.set(h, i));

  const val = (row: string[], colName?: string): string => {
    if (!colName) return '';
    const idx = colIdx.get(colName);
    return idx !== undefined ? cleanSheetCell(row[idx]) : '';
  };

  const students: StudentReportData[] = [];

  rows.forEach((row, index) => {
    const rawNama = val(row, mapping.nama);
    const rawNisn = val(row, mapping.nisn);

    // Abaikan baris template rumus yang belum berisi nama siswa
    if (!rawNama) {
      return;
    }

    const rawRow: Record<string, string> = {};
    headers.forEach((h, i) => {
      rawRow[h] = row[i] ?? '';
    });

    const kelas = val(row, mapping.kelas) || '-';
    const namaKelas = val(row, mapping.namaKelas) || '';
    const fase = val(row, mapping.fase) || (kelas !== '-' ? inferFaseFromKelas(kelas) : options.defaultFase || 'A');
    const semester = val(row, mapping.semester) || options.defaultSemester || 'Ganjil';
    const tahunPelajaran = val(row, mapping.tahunPelajaran) || options.defaultTahunPelajaran || '2026/2027';

    const subjects = mapping.subjects
      .map((pair) => {
        const score = val(row, pair.scoreColumn);
        const rawMaxIdx = pair.maxDescriptionColumn ? colIdx.get(pair.maxDescriptionColumn) : undefined;
        const rawMinIdx = pair.minDescriptionColumn ? colIdx.get(pair.minDescriptionColumn) : undefined;
        const rawDescIdx = pair.descriptionColumn ? colIdx.get(pair.descriptionColumn) : undefined;
        let maxDescription = rawMaxIdx !== undefined ? cleanDescriptionCell(row[rawMaxIdx]) : '';
        let minDescription = rawMinIdx !== undefined ? cleanDescriptionCell(row[rawMinIdx]) : '';
        let description = rawDescIdx !== undefined ? cleanDescriptionCell(row[rawDescIdx]) : '';
        const dynamicName = val(row, pair.subjectNameColumn) || pair.subjectName;
        let isAutoDescription = false;

        // Jangan tampilkan mapel jika nilai maupun capaian keduanya kosong / #N/A (mis. Mulok kosong atau KKA belum diajarkan)
        const hasAnyContent = Boolean(score || maxDescription || minDescription || description);
        if (!hasAnyContent) {
          return null;
        }

        if (!maxDescription && !minDescription && !description && score && options.autoGenerateDescriptions) {
          const generated = generateAutoMaxMinDescription(
            dynamicName,
            score,
            options.kkmThreshold
          );
          maxDescription = generated.max;
          minDescription = generated.min;
          description = `${generated.max}\n${generated.min}`;
          isAutoDescription = true;
        } else if (!description && (maxDescription || minDescription)) {
          description = [maxDescription, minDescription].filter(Boolean).join('\n');
        }

        return {
          id: pair.id,
          name: dynamicName,
          score,
          description,
          maxDescription,
          minDescription,
          isAutoDescription,
        };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);

    const kokurikuler = mapping.kokurikuler
      .map((k) => {
        const dimensi = val(row, k.dimensiColumn);
        const capaian = val(row, k.capaianColumn);
        if (!dimensi || dimensi === '-' || (!capaian && dimensi === '-')) {
          return null;
        }
        // Abaikan dimensi yang belum memiliki capaian (#N/A)
        if (!capaian) {
          return null;
        }
        return {
          id: k.id,
          dimensi,
          capaian,
        };
      })
      .filter((k): k is NonNullable<typeof k> => k !== null);

    const p5Projects = mapping.p5Projects
      .map((p5) => {
        const theme = val(row, p5.themeColumn);
        return {
          id: p5.id,
          theme,
          title: theme,
          dimensions: val(row, p5.dimensionsColumn),
          predicate: val(row, p5.predicateColumn) || 'BSH',
          description: val(row, p5.descriptionColumn),
        };
      })
      .filter((p) => p.theme !== '' || p.description !== '');

    const extracurriculars = mapping.extracurriculars
      .map((ek) => ({
        id: ek.id,
        name: val(row, ek.nameColumn),
        predicate: val(row, ek.predicateColumn),
        description: val(row, ek.descriptionColumn),
      }))
      .filter((e) => e.name !== '' && e.name !== '-' && (e.predicate !== '' || e.description !== ''));

    students.push({
      id: `student_${index + 1}_${rawNisn || index}`,
      selected: true,
      nis: val(row, mapping.nis) || '-',
      nisn: rawNisn || '-',
      nama: rawNama,
      kelas,
      namaKelas,
      sekolah: val(row, mapping.sekolah),
      alamatSekolah: val(row, mapping.alamatSekolah),
      fase,
      semester,
      tahunPelajaran,
      subjects,
      kokurikuler,
      p5Projects,
      extracurriculars,
      attendance: {
        sakit: val(row, mapping.sakit) || '-',
        izin: val(row, mapping.izin) || '-',
        alpa: val(row, mapping.alpa) || '-',
      },
      teacherNote:
        val(row, mapping.teacherNote) ||
        'Terus tingkatkan semangat belajar, kemandirian, dan karakter Profil Lulusan.',
      parentResponse: '',
      promotionStatus: val(row, mapping.promotionStatus) || '',
      waliKelasName: val(row, mapping.waliKelasName) || undefined,
      waliKelasNip: val(row, mapping.waliKelasNip) || undefined,
      kepalaSekolahName: val(row, mapping.kepalaSekolahName) || undefined,
      kepalaSekolahNip: val(row, mapping.kepalaSekolahNip) || undefined,
      rawRow,
    });
  });

  return students;
}
