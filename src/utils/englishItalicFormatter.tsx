import React from 'react';

// Kata-kata umum Bahasa Indonesia, Jawa, & serapan baku KBBI agar tidak pernah dimiringkan secara keliru
const INDONESIAN_WORDS = new Set([
  'a', 'ada', 'adalah', 'adapun', 'agar', 'ajaran', 'akan', 'akhir', 'akhlak', 'aktif',
  'aktivitas', 'akurat', 'alam', 'alami', 'alamat', 'alat', 'alfabet', 'alien', 'allah',
  'alpa', 'alur', 'aman', 'amanat', 'ananda', 'anggota', 'angin', 'angka', 'antar',
  'antara', 'apa', 'apabila', 'arab', 'arah', 'arti', 'artifisial', 'asal', 'asmaul',
  'aspek', 'atau', 'aturan', 'audio', 'awal', 'azan',
  'baca', 'bacaan', 'badan', 'bagai', 'bagaimana', 'bagian', 'bagi', 'bahan', 'bahasa',
  'bahwa', 'baik', 'baku', 'bangsa', 'bangun', 'banyak', 'baru', 'bawah', 'beberapa',
  'bekal', 'bekerja', 'belakang', 'belajar', 'belum', 'benar', 'benda', 'bendera',
  'bentuk', 'beragam', 'berani', 'berapa', 'berat', 'berbagai', 'berbagi', 'berbaik',
  'berdoa', 'bergizi', 'berhasil', 'berirama', 'berisi', 'beritahu', 'berita', 'berjalan',
  'berkaitan', 'berkelanjutan', 'berkembang', 'bermain', 'bersama', 'bersambung', 'bersih',
  'bersikap', 'bersosialisasi', 'bertahap', 'bertanya', 'berulang', 'besar', 'beserta',
  'biji', 'bila', 'bilangan', 'bimbingan', 'bintang', 'bisa', 'boleh', 'buah', 'buat',
  'budaya', 'budi', 'bukan', 'buku', 'bunyi', 'burung',
  'cacah', 'cahaya', 'capaian', 'cara', 'catatan', 'cerita', 'ciri', 'coba', 'contoh',
  'cukup',
  'dalam', 'dan', 'dapat', 'dari', 'daripada', 'dasar', 'datar', 'dekomposisi',
  'dekoratif', 'dengan', 'depan', 'derajat', 'desa', 'deskripsi', 'dharma', 'dheskripsi',
  'di', 'dianggap', 'dibacakan', 'dibandingkan', 'dibedakan', 'didengar', 'didik',
  'diharapkan', 'diikuti', 'dijelaskan', 'diketahui', 'dikuasai', 'dilakukan',
  'dimensi', 'dimiliki', 'dinyatakan', 'diperoleh', 'diri', 'dirinya', 'disiplin',
  'disusun', 'ditingkatkan', 'ditunjukkan', 'doa', 'dokumen', 'dongeng', 'duduk', 'dunia',
  'dwi',
  'efektif', 'ejaan', 'ekspresi', 'ekspresif', 'eksplorasi', 'eksposisi', 'ekstrakurikuler',
  'emosi', 'empat', 'energi', 'enam', 'esensial',
  'fabel', 'faktor', 'fase', 'favorit', 'fisik', 'fokus', 'formal', 'fungsi', 'fungsinya',
  'fundamental',
  'gambar', 'ganjil', 'gaya', 'genap', 'gerak', 'gerakan', 'giat', 'gizi', 'gradasi',
  'guru',
  'hadap', 'hafal', 'hak', 'hal', 'halaman', 'hanya', 'hari', 'harus', 'hasil', 'hemat',
  'hendak', 'hewan', 'hidup', 'hijaiyah', 'hingga', 'hormat', 'hubung', 'hukum', 'huruf',
  'husna',
  'i', 'ia', 'ibadah', 'ibu', 'ide', 'identifikasi', 'ikam', 'ikamah', 'ikut', 'ilmu',
  'iman', 'indah', 'indonesia', 'informasi', 'ingat', 'ingin', 'ini', 'insyaallah',
  'intensif', 'intonasi', 'intrakurikuler', 'instruksi', 'intruksi', 'irama', 'isi',
  'islam', 'itu', 'izin',
  'jadi', 'jaga', 'jalan', 'jam', 'jarak', 'jari', 'jasmani', 'jawa', 'jawab', 'jelas',
  'jenis', 'jika', 'jiwa', 'juga', 'jujur', 'jumlah',
  'kafe', 'kalau', 'kalimat', 'kami', 'kamu', 'kanak', 'kapital', 'karakter',
  'karakternya', 'karena', 'karya', 'kata', 'ke', 'kebaikan', 'kebersihan', 'keberkahan',
  'kebiasaan', 'kecerdasan', 'kecil', 'kedua', 'kegiatan', 'kehidupan', 'keimanan',
  'kelahiran', 'kelas', 'kelestarian', 'kelompok', 'keluarga', 'kemampuan', 'kemandirian',
  'kembali', 'kemudian', 'kepadanya', 'kepada', 'kepala', 'kepedulian', 'kepemimpinan',
  'keragaman', 'kerja', 'kerjasama', 'kerukunan', 'kesehatan', 'kesempatan', 'ketakwaan',
  'keteladanan', 'keterampilan', 'keterangan', 'ketidakhadiran', 'ketika', 'ketelitian',
  'ketukan', 'ketuntasan', 'kewajiban', 'khas', 'khusus', 'kim', 'kira', 'kita', 'kokurikuler',
  'kolaborasi', 'komik', 'komposisi', 'komunikasi', 'komunitas', 'kondisi', 'konsisten',
  'konsep', 'koordinasi', 'kosakata', 'krama', 'kreatif', 'kreasi', 'kuat', 'kualitas',
  'kurang', 'kurikulum',
  'lagi', 'lagu', 'lain', 'lainnya', 'lakukan', 'lalu', 'lama', 'langkah', 'langka',
  'lanjut', 'lanjutan', 'latihan', 'lebih', 'legenda', 'lembaga', 'lengkap', 'letak',
  'lima', 'lingkungan', 'lokal', 'lokomotor', 'luas', 'lurus', 'lulusan',
  'macam', 'mad', 'maha', 'mahir', 'maka', 'makan', 'makanan', 'makhluk', 'makna',
  'maksimal', 'malam', 'mampu', 'mana', 'mandiri', 'manfaat', 'manusia', 'masa',
  'masalah', 'masih', 'masing', 'masyarakat', 'mata', 'matematika', 'materi', 'mau',
  'maupun', 'media', 'melakukan', 'melafalkan', 'melalui', 'melanjutkan', 'melatih',
  'melestarikan', 'melihat', 'meliputi', 'melodi', 'melodis', 'memahami', 'memainkan',
  'memakai', 'memaknai', 'memasuki', 'mematuhi', 'membaca', 'membagi', 'membantu',
  'membangun', 'membawa', 'membedakan', 'memberi', 'memberikan', 'membuat', 'membuka',
  'memecahkan', 'memegang', 'memerlukan', 'memiliki', 'memilih', 'meminta', 'memperhatikan',
  'memperkuat', 'mempertahankan', 'memulai', 'memungkinkan', 'menabung', 'menambah',
  'menampilkan', 'menanam', 'menarik', 'mencapai', 'mencatat', 'mencerminkan',
  'menceritakan', 'menciptakan', 'mencoba', 'mendapat', 'mendapatkan', 'mendengar',
  'mendengarkan', 'mendeskripsikan', 'mendukung', 'menekankan', 'meneladani', 'menemukan',
  'menentukan', 'menerapkan', 'menerima', 'mengajak', 'mengajar', 'mengajukan',
  'mengamalkan', 'mengambil', 'mengamati', 'menganalisis', 'mengandung', 'mengangkat',
  'mengantar', 'mengatasi', 'mengatur', 'mengenal', 'mengenali', 'mengenai',
  'mengendalikan', 'mengembangkan', 'mengerti', 'mengetahui', 'menggambar', 'menggunakan',
  'menghafal', 'menghaluskan', 'menghargai', 'menghasilkan', 'menghemat', 'menghitung',
  'mengidentifikasi', 'mengikuti', 'mengingat', 'mengolah', 'mengubah', 'mengucapkan',
  'mengulang', 'mengumpulkan', 'mengungkapkan', 'mengunjungi', 'menguraikan',
  'mengurutkan', 'menilai', 'meningkat', 'meningkatkan', 'menirukan', 'menjaga',
  'menjalani', 'menjalankan', 'menjawab', 'menjelaskan', 'menuju', 'menulis',
  'menuliskan', 'menumbuhkan', 'menunjukkan', 'menurut', 'menyampaikan', 'menyayangi',
  'menyelesaikan', 'menyesuaikan', 'menyimak', 'menyimpulkan', 'menyunting', 'menyusun',
  'mental', 'meraih', 'merasa', 'mereka', 'merupakan', 'meski', 'metode', 'meyakini', 'milik',
  'minat', 'minggu', 'mingguan', 'minimal', 'misal', 'moral', 'muatan', 'muda', 'mudah',
  'muhammad', 'mulai', 'mulia', 'murid', 'musik', 'muslim',
  'nabi', 'naik', 'nama', 'namun', 'narasi', 'naratif', 'nasional', 'nilai', 'nisn',
  'niy', 'nomor', 'norma', 'nyaring', 'nyata',
  'objek', 'olah', 'olahraga', 'oleh', 'operasi', 'optimal', 'orang', 'organ',
  'pada', 'padat', 'pagi', 'paham', 'pakai', 'pancasila', 'pandang', 'panjang', 'papan',
  'para', 'pasang', 'pasti', 'patuh', 'patut', 'peduli', 'pelajaran', 'pelajar',
  'pelaksanaan', 'pelestarian', 'pemahaman', 'pembangun', 'pembelajaran', 'pembentukan',
  'pemberian', 'pembiasaan', 'pemecahan', 'pemeliharaan', 'pemerintah', 'pemimpin',
  'penambahan', 'pencapaian', 'pendampingan', 'pendapat', 'pendidikan', 'pendukung',
  'penelitian', 'penerapan', 'pengalaman', 'pengamalan', 'pengaruh', 'pengetahuan',
  'penguatan', 'penggunaan', 'pengukuran', 'pengurangan', 'pengulangan', 'penilaian',
  'penjelasan', 'penjumlahan', 'penting', 'penuh', 'penulisannya', 'penulisan',
  'penyebaran', 'penyebab', 'peran', 'peraturan', 'perbedaan', 'percakapan', 'percaya',
  'perilaku', 'perkalian', 'perkecambahan', 'perkembangan', 'perlu', 'permainan',
  'persatuan', 'pertanyaan', 'pertumbuhan', 'pertolongan', 'perubahan', 'peserta',
  'pianika', 'pihak', 'pintar', 'poin', 'pokok', 'pola', 'positif', 'potensi',
  'pramuka', 'praktik', 'prestasi', 'pribadi', 'prinsip', 'profil', 'program',
  'prosedur', 'proses', 'proyek', 'puisi', 'pukulan', 'pula', 'pun', 'punya', 'pusat',
  'ragam', 'rajin', 'rangkaian', 'rapi', 'rata', 'regu', 'rencana', 'rendah', 'ribuan',
  'rinci', 'ringkas', 'rohani', 'ruang', 'ruangan', 'rumah', 'runtut', 'rupa',
  'saat', 'sabar', 'saja', 'sakit', 'salah', 'salam', 'saling', 'sama', 'sampai',
  'sangat', 'sangka', 'santun', 'saran', 'sarana', 'satu', 'satuan', 'saudara',
  'saw', 'sebagai', 'sebagian', 'sebaiknya', 'sebaya', 'sebelum', 'sebelumnya',
  'secara', 'sederhana', 'sedikit', 'sehat', 'sehingga', 'seimbang', 'sejak', 'sejarah',
  'sekitar', 'sekolah', 'selain', 'selalu', 'selama', 'selanjutnya', 'seluruh',
  'semakin', 'semangat', 'sembilan', 'semester', 'semoga', 'semua', 'semula', 'senam',
  'senantiasa', 'seni', 'sentosa', 'seorang', 'sepakat', 'seperti', 'sering', 'serta',
  'sesama', 'sesuai', 'sesuatu', 'setelah', 'setiap', 'setuju', 'siap', 'siapa',
  'sifat', 'sikap', 'siklus', 'sila', 'simbol', 'singkat', 'siswa', 'situasi', 'soal',
  'sosial', 'spiritual', 'struktur', 'suara', 'suatu', 'sudah', 'suka', 'suku', 'sumber', 'sungguh',
  'surah', 'surat', 'susun', 'swt', 'syukur',
  'tabi', 'tabii', 'tahu', 'tahun', 'takwa', 'tambah', 'tambahan', 'tampak', 'tampil',
  'tanda', 'tangan', 'tanggapan', 'tanggung', 'tanpa', 'tanya', 'tari', 'tata',
  'teks', 'telah', 'teman', 'tempat', 'tentang', 'tentu', 'tepat', 'terampil',
  'teratur', 'terbaca', 'terbaik', 'terbuka', 'tercapai', 'terdiri', 'terhadap',
  'terima', 'terjadi', 'terkait', 'termasuk', 'ternyata', 'tersedia', 'tersebut',
  'tertib', 'tertulis', 'terus', 'terutama', 'tetap', 'tetapi', 'tiap', 'tidak',
  'tiga', 'tinggi', 'tingkat', 'tingkatkan', 'titik', 'tokoh', 'tolong', 'topik',
  'tugas', 'tuhan', 'tujuan', 'tulang', 'tulisan', 'tulis', 'tumbuh', 'tumbuhan',
  'tunas', 'turut',
  'ucap', 'ujian', 'ukur', 'ukuran', 'ulang', 'umum', 'unsur', 'untuk', 'upaya',
  'urutan', 'usaha', 'utama',
  'variasi', 'verbal', 'visual', 'vokal',
  'wajib', 'waktu', 'wali', 'warna', 'warga', 'wawasan', 'wujud',
  'ya', 'yaitu', 'yakin', 'yang', 'yayasan',
]);

// Kata-kata fungsional Bahasa Inggris (kuat menandai frasa/kalimat Inggris jika dirangkai)
const ENGLISH_FUNCTION_WORDS = new Set([
  'the', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
  'can', 'could', 'should', 'shall', 'may', 'might', 'must',
  'of', 'in', 'on', 'at', 'by', 'for', 'with', 'from', 'into',
  'about', 'between', 'through', 'during', 'before', 'after',
  'above', 'below', 'under', 'over', 'this', 'that', 'these', 'those',
  'my', 'your', 'his', 'her', 'its', 'our', 'their',
  'he', 'she', 'it', 'we', 'they', 'you', 'who', 'what', 'where',
  'when', 'why', 'how', 'which', 'not', 'more', 'most', 'many', 'much',
  'some', 'any', 'all', 'both', 'each', 'every', 'other', 'another',
  'such', 'very', 'too', 'also', 'only', 'just', 'now', 'then',
  'here', 'there', 'able', 'and', 'or', 'but', 'if', 'because', 'while',
  'than', 'as', 'to', 'an', 'a',
]);

// Kata kerja/benda/sifat Bahasa Inggris yang sering muncul berdiri sendiri di rapor sekolah
const ENGLISH_STRONG_WORDS = new Set([
  // Tata bahasa & materi Bahasa Inggris SD-SMA
  'adjective', 'adjectives', 'noun', 'nouns', 'verb', 'verbs', 'adverb', 'adverbs',
  'pronoun', 'pronouns', 'preposition', 'prepositions', 'conjunction', 'conjunctions',
  'interjection', 'opposite', 'opposites', 'synonym', 'synonyms', 'antonym', 'antonyms',
  'vocabulary', 'grammar', 'tense', 'tenses', 'sentence', 'sentences', 'paragraph',
  'question', 'questions', 'answer', 'answers', 'greeting', 'greetings', 'parting',
  'introduction', 'hobby', 'hobbies', 'animal', 'animals', 'food', 'foods', 'drink', 'drinks',
  'fruit', 'fruits', 'vegetable', 'vegetables', 'clothes', 'clothing', 'weather',
  'season', 'seasons', 'family', 'classroom', 'color', 'colors', 'colour', 'colours',
  'number', 'numbers', 'shape', 'shapes', 'body', 'parts', 'daily', 'routine', 'routines',
  'activity', 'activities', 'listening', 'speaking', 'reading', 'writing', 'pronunciation',
  'spelling', 'comprehension', 'fluency', 'storytelling', 'roleplay', 'dialogue',
  'conversation', 'expression', 'expressions', 'instruction', 'instructions',
  'description', 'descriptive', 'narrative', 'procedure', 'recount', 'report',
  'simple', 'present', 'past', 'future', 'continuous', 'perfect', 'modal', 'modals',
  'plural', 'singular', 'countable', 'uncountable', 'comparative', 'superlative',
  'possessive', 'demonstrative', 'imperative', 'interrogative', 'affirmative', 'negative',
  'english', 'favorite', 'favourite', 'things', 'around', 'time', 'clock', 'days', 'months',
  'morning', 'afternoon', 'evening', 'night', 'week', 'month', 'year', 'today', 'yesterday',
  'tomorrow', 'school', 'student', 'students', 'teacher', 'teachers', 'friend', 'friends',
  'class', 'homework', 'assignment', 'worksheet', 'flashcard', 'flashcards',
  'mindmap', 'mind', 'map', 'mapping',
  // Olahraga, PJOK, Ekstrakurikuler
  'fair', 'play', 'fairplay', 'sport', 'sports', 'sportive', 'teamwork', 'team',
  'forehand', 'backhand', 'lob', 'dropshot', 'netting', 'smash', 'serve', 'service',
  'rally', 'dribble', 'dribbling', 'passing', 'shooting', 'heading', 'layup', 'sprint',
  'jogging', 'warmup', 'warm', 'cooling', 'down', 'pushup', 'situp', 'backup', 'zigzag',
  'roll', 'balance', 'kickoff', 'kick', 'off', 'goal', 'keeper', 'goalkeeper', 'pivot',
  'badminton', 'futsal', 'basket', 'basketball', 'volleyball', 'volley', 'swimming',
  // Informatika, KKA, Proyek, Seni, Umum
  'coding', 'programming', 'algorithm', 'debugging', 'hardware', 'software', 'browser',
  'spreadsheet', 'presentation', 'slide', 'slides', 'online', 'offline', 'upload',
  'download', 'link', 'click', 'copy', 'paste', 'folder', 'file', 'device',
  'artificial', 'intelligence', 'problem', 'solving', 'critical', 'thinking', 'public',
  'leadership', 'project', 'projects', 'ice', 'breaking', 'icebreaking', 'outdoor',
  'indoor', 'sketch', 'shading', 'collage', 'pattern', 'rhythm', 'melody', 'pitch', 'choir',
  'solo', 'duet', 'ensemble', 'tempo',
  // Kata kerja/sifat umum kalimat rapor Bahasa Inggris
  'understand', 'understands', 'understanding', 'identify', 'identifies', 'identifying',
  'describe', 'describes', 'describing', 'explain', 'explains', 'explaining',
  'write', 'writes', 'written', 'read', 'reads', 'speak', 'speaks', 'spoken',
  'listen', 'listens', 'learn', 'learns', 'learning', 'practice', 'practicing', 'practise',
  'improve', 'improved', 'improving', 'achieve', 'achieved', 'achieving', 'master',
  'mastered', 'mastering', 'apply', 'applying', 'applied', 'create', 'creating', 'created',
  'express', 'expressing', 'expressed', 'participate', 'participating', 'participated',
  'show', 'shows', 'showing', 'shown', 'demonstrate', 'demonstrates', 'demonstrating',
  'recognize', 'recognizes', 'recognizing', 'recognise', 'use', 'uses', 'using', 'used',
  'make', 'makes', 'making', 'made', 'know', 'knows', 'knowing', 'known',
  'good', 'better', 'best', 'great', 'excellent', 'wonderful', 'awesome', 'brilliant',
  'happy', 'sad', 'big', 'small', 'tall', 'short', 'long', 'fast', 'slow', 'hot', 'cold',
  'new', 'old', 'young', 'clean', 'dirty', 'easy', 'hard', 'creative', 'active', 'actively',
  'confident', 'confidently', 'correctly', 'fluently', 'clearly', 'well', 'need', 'needs',
  'keep', 'working', 'skill', 'skills', 'ability', 'abilities', 'knowledge', 'behavior',
  'attitude', 'habit', 'habits', 'healthy', 'health', 'house', 'home', 'housework',
  'goes', 'went', 'gone', 'come', 'comes', 'came', 'like', 'likes', 'love', 'loves',
  'say', 'says', 'said', 'tell', 'tells', 'told', 'ask', 'asks', 'asked',
]);

// Kata hubung singkat yang sering sama bentuknya di kedua bahasa / singkatan (jangan dimiringkan sendirian)
const AMBIGUOUS_TINY_WORDS = new Set([
  'a', 'i', 'in', 'on', 'at', 'to', 'or', 'an', 'as', 'is', 'it', 'by', 'of', 'no', 'so', 'do', 'my',
]);

function stripEdgePunct(word: string): string {
  return word.replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '');
}

function looksMorphologicallyEnglish(cleanLower: string): boolean {
  if (!cleanLower || cleanLower.length < 3) return false;
  if (INDONESIAN_WORDS.has(cleanLower)) return false;

  // Contractions like don't, isn't, it's, what's
  if (/^[a-z]+'(t|s|re|ve|ll|d|m)$/i.test(cleanLower)) return true;

  // Suffix / pattern khas Bahasa Inggris yang tidak dipakai di Bahasa Indonesia baku
  if (/(tion|sion|ment|ness|ship|ough|ight|tch|dge|able|ible|less|ful|ous|ive)$/.test(cleanLower)) {
    if (/^(dokument|instrumen|elemen|monumen|eksperimen|suplemen|argumen|komitmen|manajemen|departemen|parlemen)$/.test(cleanLower)) {
      return false;
    }
    return true;
  }
  if (/^(wh|th|sh)/.test(cleanLower) && !/^(shalat|sholat|sholeh|sholih|sy|thaha|thawaf)/.test(cleanLower)) {
    return true;
  }
  if (/(oo|ee|ck)/.test(cleanLower) && !/^(koord|koper)/.test(cleanLower)) {
    return true;
  }
  return false;
}

function isStrongEnglishWord(rawWord: string): boolean {
  const clean = stripEdgePunct(rawWord).toLowerCase();
  if (!clean || /^\d+$/.test(clean)) return false;
  if (INDONESIAN_WORDS.has(clean)) return false;
  if (ENGLISH_STRONG_WORDS.has(clean)) return true;
  if (ENGLISH_FUNCTION_WORDS.has(clean) && !AMBIGUOUS_TINY_WORDS.has(clean)) return true;
  return looksMorphologicallyEnglish(clean);
}

function isEnglishCompatibleWord(rawWord: string): boolean {
  const clean = stripEdgePunct(rawWord).toLowerCase();
  if (!clean || /^\d+$/.test(clean)) return false;
  if (INDONESIAN_WORDS.has(clean)) return false;
  if (ENGLISH_STRONG_WORDS.has(clean)) return true;
  if (ENGLISH_FUNCTION_WORDS.has(clean)) return true;
  return looksMorphologicallyEnglish(clean);
}

function isWholeSentenceEnglish(sentence: string): boolean {
  const words = sentence
    .trim()
    .split(/\s+/)
    .map(stripEdgePunct)
    .filter((w) => /[a-zA-Z]/.test(w));
  if (words.length < 3) return false;
  const indoCount = words.filter((w) => INDONESIAN_WORDS.has(w.toLowerCase())).length;
  if (indoCount > 0) return false;
  const strongEnCount = words.filter(
    (w) => isStrongEnglishWord(w) || ENGLISH_FUNCTION_WORDS.has(w.toLowerCase())
  ).length;
  return strongEnCount >= Math.ceil(words.length * 0.45);
}

function formatPlainClause(segment: string, keyPrefix: string): React.ReactNode[] {
  const parts = segment.split(/(\s+)/);
  const isWord = (s: string) => /[a-zA-Z]/.test(s) && !/^\s+$/.test(s);
  const flags = new Array<boolean>(parts.length).fill(false);

  let i = 0;
  while (i < parts.length) {
    if (!isWord(parts[i])) {
      i++;
      continue;
    }

    if (isEnglishCompatibleWord(parts[i])) {
      let end = i;
      let wordCount = 1;
      let strongCount = isStrongEnglishWord(parts[i]) ? 1 : 0;

      let j = i + 1;
      while (j + 1 < parts.length && /^\s+$/.test(parts[j]) && isWord(parts[j + 1])) {
        const nextWord = parts[j + 1];
        const nextClean = stripEdgePunct(nextWord).toLowerCase();
        const endsSentence = /[.!?]$/.test(parts[end].trim());
        if (endsSentence) break;

        if (isEnglishCompatibleWord(nextWord)) {
          wordCount++;
          if (isStrongEnglishWord(nextWord)) strongCount++;
          end = j + 1;
          j += 2;
        } else if (
          !INDONESIAN_WORDS.has(nextClean) &&
          !/^\d+$/.test(nextClean) &&
          strongCount >= 1 &&
          j + 3 < parts.length &&
          /^\s+$/.test(parts[j + 2]) &&
          isWord(parts[j + 3]) &&
          isEnglishCompatibleWord(parts[j + 3])
        ) {
          // Jembatani 1 kata benda Inggris yang tidak ada di kamus (mis. "in the kitchen and garden")
          wordCount += 2;
          if (isStrongEnglishWord(parts[j + 3])) strongCount++;
          end = j + 3;
          j += 4;
        } else {
          break;
        }
      }

      const validRun =
        (wordCount === 1 && strongCount === 1) ||
        (wordCount >= 2 && strongCount >= 1);

      if (validRun) {
        for (let k = i; k <= end; k++) {
          flags[k] = true;
        }
        i = end + 1;
        continue;
      }
    }
    i++;
  }

  const nodes: React.ReactNode[] = [];
  let buf = '';
  let bufItalic: boolean | null = null;
  let chunkIdx = 0;

  const flush = () => {
    if (!buf) return;
    if (bufItalic) {
      nodes.push(
        <em key={`${keyPrefix}-em-${chunkIdx++}`} style={{ fontStyle: 'italic' }}>
          {buf}
        </em>
      );
    } else {
      nodes.push(<React.Fragment key={`${keyPrefix}-tx-${chunkIdx++}`}>{buf}</React.Fragment>);
    }
    buf = '';
  };

  for (let idx = 0; idx < parts.length; idx++) {
    const token = parts[idx];
    if (!token) continue;
    const tokenItalic = flags[idx];
    if (bufItalic === null) {
      bufItalic = tokenItalic;
      buf = token;
    } else if (bufItalic === tokenItalic) {
      buf += token;
    } else {
      flush();
      bufItalic = tokenItalic;
      buf = token;
    }
  }
  flush();

  return nodes;
}

function formatPlainSegment(segment: string, keyPrefix: string): React.ReactNode[] {
  // Periksa per kalimat lebih dulu agar kalimat penuh Bahasa Inggris langsung miring utuh
  const sentenceParts = segment.split(/([^.!?\n]+[.!?]?)/g).filter(Boolean);
  const nodes: React.ReactNode[] = [];
  sentenceParts.forEach((part, idx) => {
    if (isWholeSentenceEnglish(part)) {
      const trimmedLead = part.match(/^(\s*)/)?.[1] ?? '';
      const trimmedTrail = part.match(/(\s*)$/)?.[1] ?? '';
      const core = part.slice(trimmedLead.length, part.length - trimmedTrail.length);
      nodes.push(
        <React.Fragment key={`${keyPrefix}-ws-${idx}`}>
          {trimmedLead}
          <em style={{ fontStyle: 'italic' }}>{core}</em>
          {trimmedTrail}
        </React.Fragment>
      );
    } else {
      nodes.push(...formatPlainClause(part, `${keyPrefix}-cl-${idx}`));
    }
  });
  return nodes;
}

function isBracketedEnglishContent(inner: string): boolean {
  const words = inner
    .trim()
    .split(/\s+/)
    .map(stripEdgePunct)
    .filter((w) => /[a-zA-Z]/.test(w));
  if (words.length === 0) return false;
  const hasIndonesian = words.some((w) => INDONESIAN_WORDS.has(w.toLowerCase()));
  if (hasIndonesian) return false;
  const strong = words.filter((w) => isStrongEnglishWord(w)).length;
  return strong >= 1;
}

/**
 * Merender teks laporan dengan menandai otomatis istilah, frasa, dan kalimat Bahasa Inggris menjadi miring (italic).
 */
export function renderTextWithEnglishItalics(
  text: string,
  enabled = true
): React.ReactNode {
  if (!text || !enabled) {
    return text;
  }

  // Tangkap pola kutipan ("..." / '...') dan kurung ((...)) lebih dahulu agar frasa seperti "how many" atau (adjective) presisi
  const wrapperRegex = /("[^"\n]{1,160}"|'[^'\n]{2,160}'|\([^()\n]{1,120}\))/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockIdx = 0;

  while ((match = wrapperRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plainBefore = text.slice(lastIndex, match.index);
      nodes.push(...formatPlainSegment(plainBefore, `seg-${blockIdx++}`));
    }

    const token = match[0];
    const openChar = token[0];
    const closeChar = token[token.length - 1];
    const inner = token.slice(1, -1);

    if (isBracketedEnglishContent(inner)) {
      nodes.push(
        <React.Fragment key={`wrap-${blockIdx++}`}>
          {openChar}
          <em style={{ fontStyle: 'italic' }}>{inner}</em>
          {closeChar}
        </React.Fragment>
      );
    } else {
      nodes.push(
        <React.Fragment key={`wrap-${blockIdx++}`}>
          {openChar}
          {formatPlainSegment(inner, `in-${blockIdx++}`)}
          {closeChar}
        </React.Fragment>
      );
    }

    lastIndex = wrapperRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(...formatPlainSegment(text.slice(lastIndex), `seg-${blockIdx++}`));
  }

  return nodes;
}
