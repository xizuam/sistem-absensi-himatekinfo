// Generator laporan DOCX mengikuti template resmi Kelompok 4 UIKA Bogor.
// Output: Laporan_Proyek_Sistem_Informasi_Kelompok_4.docx
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  AlignmentType, WidthType, BorderStyle, ImageRun, PageBreak, PageNumber,
  Footer, ShadingType, TabStopType, TabStopPosition, VerticalAlign,
  TableLayoutType,
} = require('docx');

const LOGO_PATH = 'C:\\Users\\Naufal\\.gemini\\antigravity\\brain\\2218774d-bf25-48a9-b809-d221a34be024\\scratch\\tpl_media\\image1.png';
const OUT_PATH = path.join(__dirname, '..', 'Laporan_Proyek_Sistem_Informasi_Kelompok_4.docx');

const FONT = 'Times New Roman';
const MONO = 'Consolas';
const BODY_SIZE = 24; // 12 pt (half-points)
const SMALL_SIZE = 21; // 10.5 pt
const CODE_SIZE = 18; // 9 pt
const LINE_15 = 360; // 1.5 line spacing
const LINE_115 = 276;

const BORDER_THIN = { style: BorderStyle.SINGLE, size: 6, color: '333333' };
const BORDERS_ALL = { top: BORDER_THIN, bottom: BORDER_THIN, left: BORDER_THIN, right: BORDER_THIN };
const BORDERS_NONE = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const run = (text, opts = {}) => new TextRun({
  text,
  font: opts.font || FONT,
  size: opts.size || BODY_SIZE,
  bold: Boolean(opts.bold),
  italics: Boolean(opts.italics),
  color: opts.color || '000000',
});

const pBody = (text, { indent = true, after = 120, bold = false, align = AlignmentType.JUSTIFIED } = {}) =>
  new Paragraph({
    alignment: align,
    indent: indent ? { firstLine: 567 } : undefined, // ~1 cm
    spacing: { line: LINE_15, after },
    children: Array.isArray(text) ? text : [run(text, { bold })],
  });

const pBab = (bab, judul, pageBreak = true) => [
  new Paragraph({
    pageBreakBefore: pageBreak,
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_15, before: 0, after: 40 },
    children: [run(bab, { bold: true, size: 28 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_15, before: 0, after: 220 },
    children: [run(judul, { bold: true, size: 28 })],
  }),
];

const pSub = (judul) => new Paragraph({
  spacing: { line: LINE_15, before: 200, after: 100 },
  keepNext: true,
  children: [run(judul, { bold: true, size: BODY_SIZE })],
});

const pListItem = (prefix, boldPrefix, body, left = 567) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED,
  indent: { left, hanging: 280 },
  spacing: { line: LINE_15, after: 80 },
  children: [
    run(prefix, { bold: true }),
    ...(boldPrefix ? [run(boldPrefix, { bold: true })] : []),
    run(body),
  ],
});

function makeTable(headers, rows, colWidthsPct) {
  const headerCells = headers.map((h, i) => new TableCell({
    width: { size: colWidthsPct[i], type: WidthType.PERCENTAGE },
    verticalAlign: VerticalAlign.CENTER,
    shading: { type: ShadingType.CLEAR, fill: 'EAECEF' },
    margins: { top: 90, bottom: 90, left: 120, right: 120 },
    borders: BORDERS_ALL,
    children: [new Paragraph({
      spacing: { line: LINE_115, after: 0 },
      children: [run(h, { bold: true, size: SMALL_SIZE })],
    })],
  }));

  const dataRows = rows.map((r) => new TableRow({
    cantSplit: true,
    children: r.map((cellVal, i) => new TableCell({
      width: { size: colWidthsPct[i], type: WidthType.PERCENTAGE },
      verticalAlign: VerticalAlign.TOP,
      margins: { top: 80, bottom: 80, left: 120, right: 120 },
      borders: BORDERS_ALL,
      children: [new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { line: LINE_115, after: 0 },
        children: Array.isArray(cellVal) ? cellVal : [run(String(cellVal), { size: SMALL_SIZE, bold: i === 0 && rows.length <= 10 && headers[0] === 'Nama Tabel' })],
      })],
    })),
  }));

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    rows: [new TableRow({ tableHeader: true, cantSplit: true, children: headerCells }), ...dataRows],
  });
}

function makeBox(lines, { monospace = false, title = null } = {}) {
  const paras = [];
  if (title) {
    paras.push(new Paragraph({
      spacing: { line: LINE_115, after: 80 },
      children: [run(title, { bold: true, size: SMALL_SIZE })],
    }));
  }
  for (const line of lines) {
    paras.push(new Paragraph({
      spacing: { line: monospace ? 215 : LINE_115, after: monospace ? 15 : 60 },
      children: [run(line, { font: monospace ? MONO : FONT, size: monospace ? CODE_SIZE : SMALL_SIZE })],
    }));
  }
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [new TableRow({
      cantSplit: true,
      children: [new TableCell({
        width: { size: 100, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.CLEAR, fill: monospace ? 'F8F9FA' : 'FFFFFF' },
        margins: { top: 120, bottom: 120, left: 160, right: 160 },
        borders: BORDERS_ALL,
        children: paras,
      })],
    })],
  });
}

function tocEntry(label, pageStr, { bold = false, indent = 0 } = {}) {
  return new Paragraph({
    indent: indent ? { left: indent } : undefined,
    spacing: { line: LINE_15, after: 40 },
    tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX, leader: 'dot' }],
    children: [
      run(label, { bold }),
      run(`\t${pageStr}`, { bold }),
    ],
  });
}

(async () => {
  const logoBuf = fs.readFileSync(LOGO_PATH);

  // ================= SECTION 1: HALAMAN SAMPUL (tanpa nomor halaman) =================
  const coverChildren = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, before: 120, after: 180 },
      children: [run('LAPORAN PROJECT MATA KULIAH SISTEM INFORMASI', { bold: true, size: 28 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 420 },
      children: [run(
        'PERANCANGAN DATA WAREHOUSE DAN KLASIFIKASI KINERJA ANGGOTA HIMPUNAN MAHASISWA DALAM KEPANITIAAN BERBASIS WEB (NODE.JS, EXPRESS, DAN MYSQL DOCKER)',
        { bold: true, size: 28 }
      )],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 60 },
      children: [run('Dosen Pengampu:', { size: BODY_SIZE })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 420 },
      children: [run('Nurul Kamilah, S.Kom, M.Kom', { bold: true, size: BODY_SIZE })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 420 },
      children: [new ImageRun({ data: logoBuf, transformation: { width: 195, height: 195 }, type: 'png' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 140 },
      children: [run('Disusun Oleh Kelompok 4:', { bold: true, size: BODY_SIZE })],
    }),
    new Table({
      alignment: AlignmentType.CENTER,
      width: { size: 62, type: WidthType.PERCENTAGE },
      borders: BORDERS_NONE,
      rows: [
        ['Naufal Rizki Anggro', '251106040025'],
        ['Nazwa Septiani', '251106040050'],
        ['Satria Faith Firdaus', '251106040005'],
      ].map(([nama, nim]) => new TableRow({
        children: [
          new TableCell({
            borders: BORDERS_NONE,
            width: { size: 62, type: WidthType.PERCENTAGE },
            margins: { top: 30, bottom: 30, left: 60, right: 60 },
            children: [new Paragraph({ spacing: { line: 280, after: 0 }, children: [run(nama, { bold: true })] })],
          }),
          new TableCell({
            borders: BORDERS_NONE,
            width: { size: 38, type: WidthType.PERCENTAGE },
            margins: { top: 30, bottom: 30, left: 60, right: 60 },
            children: [new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { line: 280, after: 0 }, children: [run(nim, { bold: true })] })],
          }),
        ],
      })),
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, before: 560, after: 60 },
      children: [run('FAKULTAS TEKNIK DAN SAINS', { bold: true, size: 28 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 60 },
      children: [run('PROGRAM STUDI TEKNIK INFORMATIKA', { bold: true, size: 28 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 60 },
      children: [run('UNIVERSITAS IBN KHALDUN', { bold: true, size: 28 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 0 },
      children: [run('2026', { bold: true, size: 28 })],
    }),
  ];

  // ================= SECTION 2: ISI LAPORAN (bernomor halaman mulai 2) =================
  const bodyChildren = [
    // ---------- KATA PENGANTAR ----------
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 240 },
      children: [run('KATA PENGANTAR', { bold: true, size: 28 })],
    }),
    pBody('Puji syukur ke hadirat Tuhan Yang Maha Esa atas rahmat dan karunia-Nya sehingga penulis dapat menyelesaikan laporan tugas proyek kelompok mata kuliah Sistem Informasi dengan judul "Perancangan Data Warehouse dan Klasifikasi Kinerja Anggota Himpunan Mahasiswa dalam Kepanitiaan Berbasis Web (Node.js, Express, dan MySQL Docker)".'),
    pBody('Laporan ini mendokumentasikan secara lengkap proses perancangan dan implementasi sistem informasi evaluasi kepanitiaan Himpunan Mahasiswa (HIMA) yang mencakup basis data operasional (OLTP) untuk pengelolaan anggota, enam divisi HIMA, acara umum maupun acara divisi, serta sesi absensi berkode; perancangan arsitektur skema bintang (Star Schema) pada basis data MySQL 8.4 di dalam container Docker dw_hima_kepanitiaan; proses Extract, Transform, Load (ETL) otomatis dengan klasifikasi kinerja berbasis aturan kehadiran khusus acara umum; hingga penyajian aplikasi web multi-peran (Super Admin, Ketua Divisi, dan Anggota) menggunakan Node.js, Express.js, Bootstrap 5, dan Chart.js.'),
    pBody('Oleh karena itu, penulis ingin mengucapkan terima kasih yang sebesar-besarnya kepada:', { indent: false }),
    pListItem('1. ', 'Ibu Nurul Kamilah, S.Kom., M.Kom., ', 'selaku Dosen Pengampu mata kuliah Sistem Informasi yang telah memberikan dasar-dasar ilmu, arahan teoritis, dan bimbingan selama penyusunan proyek ini.'),
    pListItem('2. ', '', 'Semua pihak serta rekan-rekan satu kelompok yang telah berkontribusi aktif dalam perancangan, pengujian, dan penyusunan laporan ini.'),
    pBody('Penulis menyadari bahwa laporan ini masih jauh dari kata sempurna karena keterbatasan pengetahuan dan pengalaman yang dimiliki. Oleh karena itu, kritik yang membangun serta saran dari para pembaca sangat diharapkan demi penyempurnaan sistem dan laporan di masa mendatang.'),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { line: LINE_15, before: 280, after: 0 },
      children: [run('Bogor, 2026')],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { line: LINE_15, after: 560 },
      children: [run('Hormat Penulis,')],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { line: LINE_15, after: 0 },
      children: [run('(Kelompok 4)', { bold: true })],
    }),

    // ---------- DAFTAR ISI ----------
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 220 },
      children: [run('DAFTAR ISI', { bold: true, size: 28 })],
    }),
    tocEntry('KATA PENGANTAR', '2', { bold: true }),
    tocEntry('DAFTAR ISI', '3', { bold: true }),
    tocEntry('BAB I PENDAHULUAN', '4', { bold: true }),
    tocEntry('1.1. Latar Belakang', '4', { indent: 360 }),
    tocEntry('1.2. Rumusan Masalah', '5', { indent: 360 }),
    tocEntry('1.3. Tujuan Penelitian', '5', { indent: 360 }),
    tocEntry('1.4. Manfaat Penelitian', '5', { indent: 360 }),
    tocEntry('1.5. Ruang Lingkup dan Spesifikasi Teknologi', '6', { indent: 360 }),
    tocEntry('BAB II LANDASAN TEORI', '7', { bold: true }),
    tocEntry('2.1. Sistem Informasi Evaluasi dan Absensi Kepanitiaan HIMA', '7', { indent: 360 }),
    tocEntry('2.2. Konsep Data Warehouse, ETL, dan Skema Bintang (Star Schema)', '7', { indent: 360 }),
    tocEntry('2.3. Klasifikasi Kinerja Berbasis Aturan (Rule-Based Classification)', '8', { indent: 360 }),
    tocEntry('2.4. Hak Akses Berbasis Peran (Role-Based Access Control)', '8', { indent: 360 }),
    tocEntry('2.5. Containerisasi Docker, MySQL 8.4, dan Web Node.js (Express.js)', '9', { indent: 360 }),
    tocEntry('BAB III ANALISIS SISTEM, DATA WAREHOUSE, DAN ATURAN KLASIFIKASI', '10', { bold: true }),
    tocEntry('3.1. Analisis Data Operasional dan Struktur Organisasi HIMA', '10', { indent: 360 }),
    tocEntry('3.2. Standarisasi Bahasa Antarmuka Website (Anti-Ambigu)', '11', { indent: 360 }),
    tocEntry('3.3. Perancangan Basis Data Operasional (OLTP) dan Star Schema', '11', { indent: 360 }),
    tocEntry('3.4. Perancangan Aturan Klasifikasi Kinerja dan Matriks Hak Akses', '13', { indent: 360 }),
    tocEntry('BAB IV IMPLEMENTASI SISTEM BERBASIS WEB', '14', { bold: true }),
    tocEntry('4.1. Arsitektur Alur Sistem (End-to-End Pipeline)', '14', { indent: 360 }),
    tocEntry('4.2. Implementasi Container Docker MySQL 8.4 dan Skema DDL', '14', { indent: 360 }),
    tocEntry('4.3. Implementasi Proses ETL Otomatis dan Klasifikasi Berbasis Aturan', '15', { indent: 360 }),
    tocEntry('4.4. Implementasi Antarmuka Web Multi-Peran dan Hasil Pengujian', '15', { indent: 360 }),
    tocEntry('BAB V KESIMPULAN DAN SARAN', '17', { bold: true }),
    tocEntry('5.1. Kesimpulan', '17', { indent: 360 }),
    tocEntry('5.2. Saran', '17', { indent: 360 }),
    tocEntry('DAFTAR PUSTAKA', '18', { bold: true }),

    // ---------- BAB I PENDAHULUAN ----------
    ...pBab('BAB I', 'PENDAHULUAN', true),
    pSub('1.1. Latar Belakang'),
    pBody('Penyelenggaraan program kerja dan kegiatan kepanitiaan di Himpunan Mahasiswa (HIMA) seperti Seminar Nasional, Latihan Kepemimpinan Mahasiswa (LKM), Workshop Pengembangan Web, HDMI, Dies Natalis, hingga kegiatan kecil per divisi menghasilkan data kehadiran dan keaktifan anggota yang terus bertambah setiap semester. Anggota HIMA terbagi ke dalam enam divisi operasional—yaitu Inroh, Kesekretariatan, Ristek, SBM, Kominfo, dan Anggota Muda—serta ditugaskan ke berbagai sie kepanitiaan pada setiap acara. Pencatatan absensi yang selama ini dilakukan secara manual pada lembar kertas atau spreadsheet terpisah menyulitkan Badan Pengurus Harian (BPH) HIMA dalam memantau rekam jejak kinerja anggota lintas periode serta rawan terjadi praktik titip absen.'),
    pBody('Untuk mengatasi keterbatasan tersebut, diperlukan sistem informasi terintegrasi yang menggabungkan pencatatan absensi operasional (OLTP) dengan pembangunan Data Warehouse berarsitektur Skema Bintang (Star Schema) pada basis data relasional MySQL 8.4 yang dijalankan di dalam lingkungan container Docker (dw_hima_kepanitiaan). Melalui mekanisme Extract, Transform, Load (ETL) otomatis yang dibangun langsung pada lapisan server Node.js, setiap perubahan sesi absensi yang telah ditutup langsung diagregasikan ke dalam lima tabel dimensi dan satu tabel fakta secara real-time tanpa proses impor manual berulang.'),
    pBody('Selain merekapitulasi data historis, pengurus inti HIMA membutuhkan mekanisme klasifikasi kinerja yang transparan, objektif, dan mudah dipahami tanpa ketergantungan pada model probabilistik yang sulit dijelaskan kepada anggota. Oleh karena itu, sistem menerapkan klasifikasi kinerja berbasis aturan (rule-based classification) yang menghitung skor terbobot dari persentase kehadiran rapat koordinasi dan kehadiran hari-H khusus pada Acara HIMA (Umum) ke dalam tiga kategori tegas—Sangat Baik, Cukup, dan Perlu Pembinaan—dengan bobot serta ambang batas yang dapat dikonfigurasi oleh Super Admin. Sementara itu, kegiatan kecil per divisi yang dibuat oleh Ketua Divisi tetap dapat membuka absensi bagi seluruh anggota HIMA dan terekam persentase kehadirannya tanpa memengaruhi skor klasifikasi acara besar HIMA.'),

    pSub('1.2. Rumusan Masalah'),
    pListItem('1) ', '', 'Bagaimana merancang sistem pencatatan absensi kepanitiaan HIMA berbasis sesi dengan kode absen enam karakter yang memisahkan kewenangan Super Admin, Ketua Divisi, dan Anggota secara aman?'),
    pListItem('2) ', '', 'Bagaimana merancang dan mengimplementasikan arsitektur Star Schema (lima tabel dimensi dan satu tabel fakta) beserta proses ETL otomatis pada basis data MySQL 8.4 di dalam container Docker dw_hima_kepanitiaan?'),
    pListItem('3) ', '', 'Bagaimana menerapkan aturan klasifikasi kinerja berbasis kehadiran yang transparan dan anti-ambigu khusus untuk Acara HIMA (Umum) tanpa mencampuradukkan penilaian kegiatan kecil divisi?'),
    pListItem('4) ', '', 'Bagaimana membangun aplikasi web interaktif berbasis Node.js, Express.js, Bootstrap 5, dan Chart.js yang menyajikan dasbor analitik Data Warehouse, manajemen acara & presensi, serta ekspor laporan Excel secara langsung?'),

    pSub('1.3. Tujuan Penelitian'),
    pBody('Proyek ini bertujuan untuk merancang dan membangun sistem informasi Data Warehouse serta klasifikasi kinerja anggota HIMA dalam kepanitiaan berbasis web (Node.js, Express.js, dan MySQL 8.4 Docker) yang mampu mengelola absensi sesi berkode lintas tiga peran (Super Admin, Ketua Divisi, dan Anggota), memetakan kinerja anggota pada Acara HIMA (Umum) secara objektif ke dalam kategori Sangat Baik, Cukup, dan Perlu Pembinaan, serta menyajikan dasbor analitik eksekutif dan ekspor laporan Excel sebagai dasar pertimbangan kaderisasi.'),

    pSub('1.4. Manfaat Penelitian'),
    pListItem('1) ', 'Bagi Super Admin / BPH HIMA: ', 'Memperoleh dasbor analitik lintas periode dan lintas sie secara real-time, menunjuk Ketua untuk enam divisi HIMA, mengawasi absensi kegiatan umum maupun kegiatan divisi, mengatur ambang klasifikasi kinerja, serta mengunduh rekap Excel rapi dalam satu klik.'),
    pListItem('2) ', 'Bagi Ketua Divisi: ', 'Memiliki panel mandiri untuk membuat kegiatan khusus divisinya (dengan peserta otomatis seluruh anggota HIMA atau khusus divisinya), membuka/menutup sesi absensi berkode, dan memantau kehadiran peserta secara tertib.'),
    pListItem('3) ', 'Bagi Anggota HIMA & Pengembangan Akademik: ', 'Memudahkan anggota melakukan absensi mandiri menggunakan NIM dan kode sesi serta memantau rekap kinerja pribadinya secara transparan; sekaligus menjadi referensi implementasi terpadu OLTP, ETL, Star Schema Data Warehouse, RBAC, dan containerisasi Docker MySQL 8.4.'),

    pSub('1.5. Ruang Lingkup dan Spesifikasi Teknologi'),
    makeTable(
      ['Komponen Sistem', 'Teknologi / Spesifikasi', 'Peran Utama dalam Proyek'],
      [
        ['Basis Data Operasional (OLTP)', 'MySQL 8.4 (8 Tabel Operasional)', 'Menyimpan akun pengguna (3 peran), 6 divisi HIMA, kegiatan umum/divisi, susunan panitia, sesi absensi berkode, presensi, dan aturan klasifikasi.'],
        ['Arsitektur Data Warehouse', 'Star Schema (5 Tabel Dimensi + 1 Tabel Fakta)', 'Menyimpan data agregat kehadiran rapat, hari-H, skor kinerja, dan kelas kinerja untuk kebutuhan analitik dasbor.'],
        ['Mesin ETL & Klasifikasi', 'Node.js (src/etl.js & src/klasifikasi.js)', 'Menjalankan ETL otomatis dalam transaksi atomik dan menghitung klasifikasi berbasis aturan khusus Acara HIMA (Umum).'],
        ['Infrastruktur Database', 'Docker Engine + image mysql:8.4 (Port 3307:3306)', 'Menjalankan container dw_hima_kepanitiaan dengan volume permanen mysqldata84_hima agar lingkungan seragam.'],
        ['Aplikasi Web & Visualisasi', 'Node.js 20+, Express.js, express-session, mysql2, ExcelJS, Bootstrap 5, Chart.js', 'Menyajikan REST API terproteksi RBAC, 3 portal web responsif beranimasi halus, grafik interaktif, dan ekspor workbook Excel (.xlsx).'],
      ],
      [24, 32, 44]
    ),

    // ---------- BAB II LANDASAN TEORI ----------
    ...pBab('BAB II', 'LANDASAN TEORI', true),
    pBody('Dalam bab ini dibahas landasan teori yang mendasari perancangan dan pengembangan Sistem Analitik Data Warehouse dan Klasifikasi Kinerja Anggota HIMA dalam Kepanitiaan berbasis web.'),

    pSub('2.1. Sistem Informasi Evaluasi dan Absensi Kepanitiaan HIMA'),
    pBody('Sistem informasi merupakan kombinasi terorganisasi antara manusia, perangkat keras, perangkat lunak, jaringan komunikasi, dan sumber data yang mengolah serta mendistribusikan informasi untuk mendukung pengambilan keputusan organisasi. Pada lingkungan Himpunan Mahasiswa (HIMA), integrasi antara sistem pencatatan presensi operasional (Online Transaction Processing / OLTP) dan sistem pendukung keputusan (Decision Support System / DSS) mengubah daftar hadir panitia menjadi informasi terukur bagi kaderisasi, apresiasi, maupun pendampingan anggota.'),

    pSub('2.2. Konsep Data Warehouse, ETL, dan Skema Bintang (Star Schema)'),
    pBody('Menurut Kimball dan Ross (2013), Data Warehouse adalah koleksi data yang berorientasi subjek (subject-oriented), terintegrasi (integrated), memiliki variasi waktu (time-variant), dan tersusun untuk mendukung analitik manajemen. Pembaruan Data Warehouse dilaksanakan melalui tiga tahapan utama Extract, Transform, Load (ETL):'),
    pListItem('1. ', 'Extract: ', 'Membaca data operasional terbaru dari tabel transaksi kepanitiaan (pengguna, kegiatan, panitia_kegiatan, sesi_absensi yang telah ditutup, presensi, dan pengaturan bobot).'),
    pListItem('2. ', 'Transform: ', 'Menghitung total sesi rapat dan hari-H, merekap status Hadir/Izin/Alpa, menurunkan periode kepengurusan (Agustus–Juli) dan semester (Ganjil/Genap), menghitung persentase kehadiran terbobot nilai izin, serta menetapkan skor dan label kelas kinerja khusus untuk Acara HIMA (Umum).'),
    pListItem('3. ', 'Load: ', 'Memuat ulang lima tabel dimensi (dim_anggota_hima, dim_kegiatan, dim_sie_kepanitiaan, dim_jabatan_panitia, dim_periode) dan satu tabel fakta pusat (fact_kinerja_kepanitiaan) dalam satu transaksi atomik MySQL agar integritas referensial tetap terjaga.'),
    pBody('Pemodelan Star Schema menempatkan satu tabel fakta di pusat yang menyimpan metrik kuantitatif kehadiran dan foreign key menuju tabel-tabel dimensi di sekelilingnya, sehingga kueri agregasi lintas sie, lintas acara, maupun lintas periode dapat dieksekusi dengan cepat dan sederhana.'),

    pSub('2.3. Klasifikasi Kinerja Berbasis Aturan (Rule-Based Classification)'),
    pBody('Berbeda dengan model pembelajaran mesin probabilistik (seperti Naive Bayes atau pohon keputusan statistik) yang memerlukan dataset latih eksternal dan menghasilkan prediksi yang terkadang sulit dijelaskan kepada anggota organisasi, klasifikasi berbasis aturan (rule-based classification) memetakan setiap objek data ke kelas target menggunakan formula deterministik dan ambang batas eksplisit yang disepakati pengurus HIMA. Keunggulan utamanya adalah transparansi penuh, konsistensi 100%, serta kemudahan penyesuaian kebijakan langsung oleh Super Admin.'),
    new Paragraph({
      spacing: { line: LINE_15, before: 60, after: 80 },
      children: [run('Formulasi Perhitungan Kehadiran, Skor Kinerja, dan Aturan Kategori (Acara HIMA Umum):', { bold: true })],
    }),
    makeBox([
      'Kehadiran Rapat (%)  = [ (Hadir Rapat + Izin Rapat × Nilai Izin) / Total Sesi Rapat ] × 100%',
      'Kehadiran Hari-H (%) = [ (Hadir Hari-H + Izin Hari-H × Nilai Izin) / Total Sesi Hari-H ] × 100%',
      'Skor Kinerja         = (Kehadiran Rapat × Bobot Rapat + Kehadiran Hari-H × Bobot Hari-H) / 100',
      'Klasifikasi (Default): Sangat Baik (Skor ≥ 85%) | Cukup (60% ≤ Skor < 85%) | Perlu Pembinaan (Skor < 60%)',
      'Catatan Lingkup      : Hanya diterapkan pada Acara HIMA Umum (divisi = NULL); Kegiatan Divisi diberi label "Kegiatan Divisi".',
    ], { monospace: false }),

    pSub('2.4. Hak Akses Berbasis Peran (Role-Based Access Control)'),
    pBody('Role-Based Access Control (RBAC) adalah model pengendalian akses yang mengaitkan hak akses sumber daya sistem ke peran (role) tertentu, bukan langsung ke individu pengguna (Sandhu et al., 1996). Dalam aplikasi ini, RBAC diimplementasikan melalui tiga peran—super_admin, ketua_divisi, dan anggota—yang diverifikasi di setiap endpoint REST API melalui middleware sesi (express-session dengan cookie httpOnly) serta pengecekan langsung ke basis data untuk mencegah eskalasi hak akses maupun modifikasi lintas divisi. Kata sandi seluruh pengguna disimpan dalam bentuk hash kriptografis menggunakan algoritma scrypt bawaan Node.js dengan salt acak 16-byte.'),

    pSub('2.5. Containerisasi Docker, MySQL 8.4, dan Web Node.js (Express.js)'),
    pBody('Docker mengemas layanan basis data MySQL 8.4 beserta dependensinya ke dalam unit terisolasi bernama container (dw_hima_kepanitiaan) dengan pemetaan port 3307:3306 dan volume persisten mysqldata84_hima, sehingga tidak bentrok dengan layanan MySQL lokal pada port 3306. Pada lapisan aplikasi, Node.js bersama Express.js dan pustaka mysql2/promise menjalankan kueri berparameter (parameterized queries) secara asinkron untuk mencegah SQL Injection, sementara antarmuka klien memanfaatkan HTML5, Bootstrap 5, JavaScript (Fetch API), Chart.js untuk visualisasi grafik, serta ExcelJS untuk membangun laporan spreadsheet multi-sheet.'),

    // ---------- BAB III ANALISIS SISTEM, DATA WAREHOUSE, & ATURAN KLASIFIKASI ----------
    ...pBab('BAB III', 'ANALISIS SISTEM, DATA WAREHOUSE, DAN ATURAN KLASIFIKASI', true),
    pSub('3.1. Analisis Data Operasional dan Struktur Organisasi HIMA'),
    pBody('Berdasarkan struktur kepengurusan HIMA yang diterapkan pada sistem, seluruh anggota dikelompokkan ke dalam enam divisi tetap—yaitu Inroh, Kesekretariatan, Ristek, SBM, Kominfo, dan Anggota Muda—dengan identitas login menggunakan Nomor Induk Mahasiswa (NIM) berformat 12 digit (contoh: 231106040001 hingga 251106040006). Pada pelaksanaan acara kepanitiaan, anggota ditugaskan ke dalam enam sie kepanitiaan (Sie Acara, Sie Humas, Sie PDD, Sie Perlengkapan, Sie Konsumsi, dan Sie Dana Usaha) dan lima tingkatan jabatan (Koordinator Sie hingga Staf Anggota).'),
    pBody('Hasil inspeksi basis data aktif dw_hima_kepanitiaan setelah inisialisasi dan pengujian operasional ditunjukkan pada tabel berikut:'),
    makeTable(
      ['Karakteristik / Metrik Sistem', 'Nilai Aktual di Basis Data', 'Keterangan Teknis'],
      [
        ['Jumlah Akun Pengguna', '1 Super Admin | 18 Anggota (2 Ketua Divisi)', 'Tersebar pada 6 Divisi: Inroh, Kesekretariatan, Kominfo, Ristek, SBM, dan Anggota Muda.'],
        ['Cakupan Kegiatan HIMA', '6 Kegiatan (5 Umum + 1 Kegiatan Divisi)', 'Umum: Seminar Nasional TI 2025, LKM 2025, Workshop Web 2026, HDMI, Dies Natalis 2026; Divisi Ristek: ngopy.'],
        ['Sesi Absensi & Presensi', '15 Sesi (13 Ditutup, 2 Dibuka) | 203 Presensi', 'Rincian presensi: 135 Hadir, 32 Izin, dan 36 Alpa (termasuk Alpa otomatis saat sesi ditutup).'],
        ['Baris Fakta Data Warehouse', '82 Baris fact_kinerja_kepanitiaan', 'Terbentuk otomatis dari relasi panitia × kegiatan melalui proses ETL src/etl.js.'],
        ['Rata-rata Kehadiran & Skor', 'Rapat 74,47% | Hari-H 72,22% | Skor 73,73', 'Skor kinerja hanya dirata-ratakan dari Acara HIMA (Umum) dengan sesi tertutup.'],
        ['Distribusi Kelas Kinerja', 'SB: 29 | Cukup: 19 | Pembinaan: 15', 'Ditambah 1 Belum Dinilai (acara baru tanpa sesi tutup) dan 18 Kegiatan Divisi (non-klasifikasi).'],
      ],
      [28, 30, 42]
    ),

    pSub('3.2. Standarisasi Bahasa Antarmuka Website (Anti-Ambigu)'),
    pBody('Untuk mencegah kerancuan penafsiran status kinerja panitia oleh pengurus maupun anggota pada tampilan web, ditetapkan standar kalimat operasional anti-ambigu sebagai berikut:'),
    makeTable(
      ['Elemen Website', 'Kalimat Ambigu (Dihindari)', 'Standar Kalimat Jelas & Anti-Ambigu (Digunakan di Website)'],
      [
        ['Judul Sistem', 'Sistem Absensi HIMA', 'Sistem Analitik Data Warehouse dan Klasifikasi Kinerja Anggota HIMA dalam Kepanitiaan'],
        ['Input Login', 'NIM / Username (atau admin)', 'NIM (placeholder: "Masukkan NIM")'],
        ['Kelas Sangat Baik', 'Output: Kelas 1 / Bagus', 'Kinerja Panitia: Sangat Baik — Direkomendasikan untuk Apresiasi & Calon Koordinator/Ketua Pelaksana'],
        ['Kelas Cukup', 'Output: Kelas 2 / Standar', 'Kinerja Panitia: Cukup — Memenuhi Standar Kepanitiaan, Disarankan Peningkatan Inisiatif & Kehadiran'],
        ['Kelas Perlu Pembinaan', 'Output: Kelas 0 / Buruk', 'Kinerja Panitia: Perlu Pembinaan — Disarankan Pendampingan Evaluasi oleh Bidang PSDM HIMA'],
        ['Kegiatan Divisi', 'Tidak Dinilai / 0%', 'Kegiatan Divisi — Rekap kehadiran saja (tidak masuk perhitungan klasifikasi kinerja)'],
        ['Catatan Kebijakan', '(Tanpa keterangan)', 'Rekomendasi evaluasi kaderisasi berbasis kehadiran historis — bukan sanksi administratif otomatis.'],
      ],
      [22, 26, 52]
    ),

    pSub('3.3. Perancangan Basis Data Operasional (OLTP) dan Star Schema'),
    pBody('Basis data dw_hima_kepanitiaan pada MySQL 8.4 memisahkan delapan tabel operasional (OLTP) dari enam tabel analitik Data Warehouse berpola Star Schema agar pencatatan absensi harian tidak mengganggu kueri agregasi dasbor.'),
    makeTable(
      ['Nama Tabel', 'Lapisan', 'Kolom Kunci & Atribut Utama', 'Deskripsi Fungsi'],
      [
        ['pengguna', 'OLTP', 'pengguna_id (PK), nim (UQ), nama_lengkap, angkatan, bidang_hima, peran, password_hash, aktif', 'Menyimpan akun Super Admin, Ketua Divisi, dan Anggota beserta hash password scrypt.'],
        ['kegiatan', 'OLTP', 'kegiatan_id (PK), kode_kegiatan (UQ), nama_kegiatan, skala_acara, tanggal_acara, lokasi, divisi, dibuat_oleh', 'Menyimpan Acara HIMA Umum (divisi = NULL) maupun Kegiatan Divisi (divisi terisi).'],
        ['panitia_kegiatan', 'OLTP', 'panitia_id (PK), kegiatan_id (FK), pengguna_id (FK), sie_id (FK), jabatan_id (FK)', 'Memetakan anggota yang terlibat pada suatu acara beserta sie dan jabatannya.'],
        ['sesi_absensi', 'OLTP', 'sesi_id (PK), kegiatan_id (FK), nama_sesi, jenis_sesi, tanggal_sesi, kode_absen (CHAR 6), status', 'Mengelola sesi Rapat/Hari-H (Draf, Dibuka, Ditutup) dan kode absen 6 karakter.'],
        ['presensi', 'OLTP', 'presensi_id (PK), sesi_id (FK), pengguna_id (FK), status_hadir, sumber, keterangan, waktu_absen', 'Mencatat status Hadir/Izin/Alpa beserta sumbernya (Mandiri, Admin, Otomatis).'],
        ['sie, jabatan, pengaturan', 'OLTP', 'Master sie (6), master jabatan (5), dan pasangan kunci–nilai aturan klasifikasi', 'Referensi struktur kepanitiaan dan parameter bobot/ambang klasifikasi.'],
        ['dim_anggota_hima', 'DW Dimensi', 'anggota_key (PK), nim, nama_lengkap, angkatan, bidang_hima', 'Dimensi profil anggota HIMA & ketua divisi untuk pengelompokan analitik.'],
        ['dim_kegiatan', 'DW Dimensi', 'kegiatan_key (PK), kode_kegiatan, nama_kegiatan, skala_acara, tanggal_acara, divisi', 'Dimensi acara beserta lingkupnya (Umum atau Divisi).'],
        ['dim_sie_kepanitiaan', 'DW Dimensi', 'sie_key (PK), kode_sie, nama_sie, fokus_tugas', 'Dimensi 6 sie kepanitiaan untuk grafik distribusi kinerja per sie.'],
        ['dim_jabatan_panitia', 'DW Dimensi', 'jabatan_key (PK), nama_jabatan, level_tanggung_jawab', 'Dimensi 5 tingkatan jabatan dalam struktur panitia acara.'],
        ['dim_periode', 'DW Dimensi', 'periode_key (PK), tahun_kepengurusan, semester', 'Dimensi waktu kepengurusan (Agustus–Juli; Ganjil/Genap).'],
        ['fact_kinerja_kepanitiaan', 'DW Fakta', 'fakta_id (PK), 5 FK dimensi, rekap rapat & hari-H, kehadiran_rapat, kehadiran_hari_h, skor_kinerja, kelas_kinerja', 'Tabel fakta pusat yang menyimpan metrik kehadiran dan hasil klasifikasi kinerja.'],
      ],
      [27, 12, 31, 30]
    ),

    pSub('3.4. Perancangan Aturan Klasifikasi Kinerja dan Matriks Hak Akses'),
    pBody('Seluruh parameter klasifikasi kinerja disimpan dalam tabel pengaturan dan dapat disesuaikan kapan saja oleh Super Admin melalui tab Aturan Klasifikasi. Perubahan parameter akan memicu proses ETL ulang sehingga seluruh skor dan kategori pada Data Warehouse langsung terbarui. Nilai bawaan sistem adalah: bobot kehadiran rapat 60%, bobot kehadiran hari-H 40% (jumlah bobot wajib 100%), bobot nilai status Izin sebesar 0,5 (Hadir = 1, Alpa = 0), ambang Sangat Baik ≥ 85%, dan ambang Cukup ≥ 60%.'),
    pBody('Untuk menjaga keadilan penilaian, aturan klasifikasi hanya berlaku bagi Acara HIMA (Umum) dengan sesi absensi yang sudah ditutup. Saat sesi ditutup, panitia yang belum mencatat kehadiran otomatis ditandai Alpa oleh sistem. Kegiatan kecil per divisi tetap merekam kehadiran seluruh peserta (termasuk anggota lintas divisi apabila acara dibuka untuk semua anggota HIMA), namun tidak mengubah skor maupun kelas kinerja anggota.'),
    makeTable(
      ['Fitur / Kewenangan Sistem', 'Super Admin (/admin)', 'Ketua Divisi (/ketua)', 'Anggota (/anggota)'],
      [
        ['Dasbor Eksekutif DW & Ekspor Excel (.xlsx)', 'Penuh (Semua Lingkup)', 'Tidak', 'Tidak'],
        ['Menunjuk / Mengganti Ketua 6 Divisi', 'Penuh', 'Tidak', 'Tidak'],
        ['Kelola Data Anggota & Reset Password', 'Penuh', 'Tidak', 'Ganti Password Sendiri'],
        ['Mengubah Aturan & Ambang Klasifikasi', 'Penuh (Auto-ETL)', 'Tidak', 'Tidak'],
        ['Buat Acara, Panitia & Buka/Tutup Sesi Absen', 'Semua Acara (Umum & Divisi)', 'Khusus Acara Divisinya', 'Tidak'],
        ['Koreksi Lembar Presensi (Hadir/Izin/Alpa)', 'Semua Sesi', 'Khusus Sesi Divisinya', 'Tidak'],
        ['Absen Mandiri dengan Kode 6 Karakter', 'Tidak (Pengelola)', 'Ya (Tab Absensi Saya)', 'Ya (Halaman Utama)'],
        ['Melihat Rekap Kinerja & Riwayat Pribadi', 'Semua Anggota', 'Pribadi', 'Pribadi'],
      ],
      [34, 22, 22, 22]
    ),

    // ---------- BAB IV IMPLEMENTASI SISTEM BERBASIS WEB ----------
    ...pBab('BAB IV', 'IMPLEMENTASI SISTEM BERBASIS WEB', true),
    pSub('4.1. Arsitektur Alur Sistem (End-to-End Pipeline)'),
    pBody('Sistem dibangun dalam empat lapisan terintegrasi dari hulu ke hilir: (1) Lapisan Antarmuka Web Multi-Peran berbasis HTML5, Bootstrap 5, dan Chart.js dengan animasi transisi halus, floating toast, skeleton loader, dan indikator live dot untuk sesi terbuka; (2) Lapisan Back-End REST API berbasis Node.js dan Express.js yang menangani autentikasi sesi, pembatasan percobaan login/kode absen, otorisasi RBAC tiga peran, serta validasi input; (3) Lapisan Mesin ETL & Klasifikasi (src/etl.js dan src/klasifikasi.js) yang secara otomatis menyinkronkan data OLTP ke Star Schema setiap kali sesi ditutup, presensi dikoreksi, atau aturan diubah; serta (4) Lapisan Penyimpanan MySQL 8.4 di dalam container Docker dw_hima_kepanitiaan pada port host 3307.'),

    pSub('4.2. Implementasi Container Docker MySQL 8.4 dan Skema DDL'),
    pBody('Layanan basis data MySQL 8.4 didefinisikan melalui berkas docker-compose.yml dengan volume persisten mysqldata84_hima dan pemeriksaan kesehatan (healthcheck) otomatis. Pemetaan port 3307:3306 memastikan container tidak bentrok dengan layanan MySQL lokal. Cuplikan konfigurasi Docker dan struktur tabel fakta Star Schema ditunjukkan di bawah ini:'),
    makeBox([
      '# Menjalankan container MySQL 8.4 (docker-compose.yml)',
      'docker compose up -d',
      'npm.cmd run db:init',
      'npm.cmd start',
      '',
      '-- Cuplikan Tabel Fakta Star Schema (database/schema.sql)',
      'CREATE TABLE fact_kinerja_kepanitiaan (',
      '  fakta_id          INT AUTO_INCREMENT PRIMARY KEY,',
      '  anggota_key       INT NOT NULL,  kegiatan_key INT NOT NULL,',
      '  sie_key           INT NOT NULL,  jabatan_key  INT NOT NULL,  periode_key INT NOT NULL,',
      '  total_sesi_rapat  SMALLINT NOT NULL,  hadir_rapat SMALLINT NOT NULL,',
      '  izin_rapat        SMALLINT NOT NULL,  alpa_rapat  SMALLINT NOT NULL,',
      '  total_sesi_hari_h SMALLINT NOT NULL,  hadir_hari_h SMALLINT NOT NULL,',
      '  kehadiran_rapat   DECIMAL(5,2) NULL,  kehadiran_hari_h DECIMAL(5,2) NULL,',
      '  skor_kinerja      DECIMAL(5,2) NULL,  kelas_kinerja VARCHAR(25) NOT NULL,',
      '  FOREIGN KEY (anggota_key)  REFERENCES dim_anggota_hima(anggota_key),',
      '  FOREIGN KEY (kegiatan_key) REFERENCES dim_kegiatan(kegiatan_key),',
      '  FOREIGN KEY (sie_key)      REFERENCES dim_sie_kepanitiaan(sie_key),',
      '  FOREIGN KEY (jabatan_key)  REFERENCES dim_jabatan_panitia(jabatan_key),',
      '  FOREIGN KEY (periode_key)  REFERENCES dim_periode(periode_key)',
      ') ENGINE=InnoDB;',
    ], { monospace: true }),

    pSub('4.3. Implementasi Proses ETL Otomatis dan Klasifikasi Berbasis Aturan'),
    pBody('Proses klasifikasi dan pemuatan Star Schema dijalankan sepenuhnya pada sisi server Node.js secara deterministik dan berantrean (serialized queue) agar tidak terjadi race condition saat beberapa aksi terjadi bersamaan. Cuplikan logika perhitungan skor pada src/klasifikasi.js dan pemisahan lingkup acara umum vs. divisi pada src/etl.js adalah sebagai berikut:'),
    makeBox([
      '// Cuplikan src/klasifikasi.js — Klasifikasi Berbasis Aturan Kehadiran',
      'function klasifikasi(rekap, p) {',
      '  const persen = (hadir, izin, total) =>',
      '    (total > 0 ? r2(((hadir + izin * p.nilai_izin) / total) * 100) : null);',
      '  const kehadiran_rapat  = persen(rekap.hadir_rapat,  rekap.izin_rapat,  rekap.total_sesi_rapat);',
      '  const kehadiran_hari_h = persen(rekap.hadir_hari_h, rekap.izin_hari_h, rekap.total_sesi_hari_h);',
      '  let skor = null;',
      '  if (kehadiran_rapat != null && kehadiran_hari_h != null)',
      '    skor = r2((kehadiran_rapat * p.bobot_rapat + kehadiran_hari_h * p.bobot_hari_h) / 100);',
      '  else skor = kehadiran_rapat ?? kehadiran_hari_h;',
      '  let kelas = BELUM_DINILAI;',
      '  if (skor != null)',
      '    kelas = skor >= p.ambang_sangat_baik ? "Sangat Baik"',
      '          : skor >= p.ambang_cukup ? "Cukup" : "Perlu Pembinaan";',
      '  return { kehadiran_rapat, kehadiran_hari_h, skor_kinerja: skor, kelas_kinerja: kelas };',
      '}',
      '',
      '// Cuplikan src/etl.js — Klasifikasi Khusus Acara Umum (divisi IS NULL)',
      'const adalahKegiatanDivisi = Boolean(r.divisi);',
      'const skorAkhir  = adalahKegiatanDivisi ? null : k.skor_kinerja;',
      'const kelasAkhir = adalahKegiatanDivisi ? "Kegiatan Divisi" : k.kelas_kinerja;',
    ], { monospace: true }),

    pSub('4.4. Implementasi Antarmuka Web Multi-Peran dan Hasil Pengujian'),
    pBody('Aplikasi web menyajikan rute halaman yang diproteksi berdasarkan peran sesi login (akses langsung ke berkas *.html diblokir dan dialihkan otomatis ke rute sesuai peran). Ringkasan modul antarmuka dan integrasinya terhadap basis data ditunjukkan pada tabel berikut:'),
    makeTable(
      ['Rute / Modul Web', 'Aktor Pengguna', 'Fungsi Utama & Integrasi Data Warehouse'],
      [
        ['/login (login.html)', 'Semua Pengguna', 'Autentikasi NIM dan password (hash scrypt), proteksi brute-force, efek shake saat gagal, dan pengalihan otomatis sesuai peran.'],
        ['/admin — Dasbor Eksekutif', 'Super Admin', 'Kartu KPI animasi count-up, filter Lingkup/Periode/Kegiatan, grafik Chart.js per Sie & Tren Periode, tabel Rekap Kegiatan, Peringkat Anggota (Acara Umum), tombol Perbarui DW, dan Unduh Excel (.xlsx) 8 sheet.'],
        ['/admin — Acara, Ketua Divisi, Anggota & Aturan', 'Super Admin', 'CRUD acara umum & divisi, menunjuk Ketua 6 Divisi, kelola 18+ akun anggota, buka/tutup sesi absen berkode, koreksi presensi, dan konfigurasi bobot/ambang klasifikasi.'],
        ['/ketua (ketua.html)', 'Ketua Divisi', 'Membuat/mengelola acara khusus divisinya (default peserta: Semua Anggota HIMA), membuka sesi absen berkode 6 karakter, koreksi presensi divisinya, serta tab Absensi Saya.'],
        ['/anggota (anggota.html)', 'Anggota HIMA', 'Menampilkan sesi absensi yang sedang dibuka dengan indikator live dot, form input kode absen 6 karakter (Catat Hadir), rekap kepanitiaan & status klasifikasi anti-ambigu, serta riwayat presensi.'],
      ],
      [25, 18, 57]
    ),
    pBody('Pengujian end-to-end dilakukan langsung pada server Express (http://localhost:3000) yang terhubung ke Docker MySQL 8.4. Seluruh skenario pengujian lulus 100%, mencakup: (1) isolasi hak akses antar-peran (anggota dan ketua divisi ditolak dengan HTTP 403 saat mengakses endpoint Super Admin atau acara di luar divisinya); (2) validasi kode absen 6 karakter (kode salah ditolak HTTP 400 dengan batas 5 kali percobaan, absen ganda ditolak HTTP 409, kode benar tercatat Hadir); (3) partisipasi lintas divisi di mana anggota Divisi Inroh dapat absen pada acara Divisi Ristek; (4) pemisahan aturan klasifikasi di mana kegiatan divisi tercatat kehadirannya tanpa memengaruhi skor maupun peringkat klasifikasi Acara HIMA Umum; serta (5) pembuatan workbook Excel 8 sheet secara langsung dari database aktif.'),

    // ---------- BAB V KESIMPULAN DAN SARAN ----------
    ...pBab('BAB V', 'KESIMPULAN DAN SARAN', true),
    pSub('5.1. Kesimpulan'),
    pListItem('1. ', '', 'Sistem pencatatan absensi kepanitiaan HIMA berbasis sesi dengan kode absen enam karakter dan pembagian tiga peran (Super Admin, Ketua Divisi, dan Anggota) berhasil dibangun secara aman menggunakan Node.js, Express.js, sesi cookie httpOnly, dan hashing password scrypt.'),
    pListItem('2. ', '', 'Arsitektur Data Warehouse berpola Star Schema (5 tabel dimensi dan 1 tabel fakta) bersama 8 tabel operasional (OLTP) berhasil diimplementasikan pada container Docker MySQL 8.4 (dw_hima_kepanitiaan, port 3307) dengan proses ETL otomatis yang selalu menjaga sinkronisasi data.'),
    pListItem('3. ', '', 'Aturan klasifikasi kinerja berbasis kehadiran (bobot rapat 60%, hari-H 40%, nilai izin 0,5, ambang Sangat Baik ≥ 85%, Cukup ≥ 60%) berhasil diterapkan secara transparan dan anti-ambigu khusus pada Acara HIMA (Umum), sementara kegiatan kecil per divisi tetap mendukung absensi seluruh anggota HIMA tanpa memengaruhi skor klasifikasi acara besar.'),
    pListItem('4. ', '', 'Antarmuka web responsif berbasis Bootstrap 5 dan Chart.js dilengkapi animasi transisi halus, notifikasi floating toast, indikator sesi live, serta fitur ekspor Excel 8 sheet berhasil berjalan stabil dan lulus seluruh skenario pengujian end-to-end.'),

    pSub('5.2. Saran'),
    pListItem('• ', 'Integrasi Pemindaian QR Code Dinamis: ', 'Menambahkan tampilan QR Code yang memuat kode sesi 6 karakter pada layar proyektor rapat agar anggota dapat mencatat kehadiran cukup dengan memindai kamera ponsel.'),
    pListItem('• ', 'Notifikasi Pengingat Sesi Otomatis: ', 'Menghubungkan sistem dengan bot WhatsApp atau Telegram HIMA untuk mengirimkan pengingat jadwal rapat dan pemberitahuan saat sesi absensi resmi dibuka oleh panitia.'),
    pListItem('• ', 'Penerbitan E-Sertifikat Kepanitiaan Otomatis: ', 'Menambahkan modul pembuatan draf e-sertifikat PDF otomatis bagi anggota yang memperoleh kategori klasifikasi Sangat Baik dan Cukup pada Acara HIMA (Umum).'),

    // ---------- DAFTAR PUSTAKA ----------
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { line: LINE_15, after: 240 },
      children: [run('DAFTAR PUSTAKA', { bold: true, size: 28 })],
    }),
    ...[
      'Docker Inc. (2025). Docker Compose and Containerization Documentation. https://docs.docker.com/',
      'Kimball, R., & Ross, M. (2013). The Data Warehouse Toolkit: The Definitive Guide to Dimensional Modeling (3rd ed.). John Wiley & Sons.',
      'MySQL Global Development Group. (2025). MySQL 8.4 Reference Manual: Data Warehousing, InnoDB, and SQL Modes. https://dev.mysql.com/doc/refman/8.4/en/',
      'OpenJS Foundation. (2025). Node.js & Express.js Official Documentation. https://nodejs.org/docs/ & https://expressjs.com/',
      'Sandhu, R. S., Coyne, E. J., Feinstein, H. L., & Youman, C. E. (1996). Role-Based Access Control Models. IEEE Computer, 29(2), 38–47.',
      'The Bootstrap & Chart.js Teams. (2025). Bootstrap 5 & Chart.js v4 Documentation. https://getbootstrap.com/ & https://www.chartjs.org/',
    ].map((ref) => new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: { left: 567, hanging: 567 },
      spacing: { line: LINE_15, after: 140 },
      children: [run(ref)],
    })),
  ];

  const margins = { top: 1440, bottom: 1440, left: 1701, right: 1440 }; // ~2.54cm top/bottom/right, 3cm left (standar skripsi/laporan Indonesia)

  const doc = new Document({
    creator: 'Kelompok 4 - Teknik Informatika UIKA Bogor',
    title: 'Laporan Proyek Sistem Informasi — Data Warehouse & Klasifikasi Kinerja Anggota HIMA',
    sections: [
      {
        properties: { page: { margin: margins } },
        children: coverChildren,
      },
      {
        properties: {
          page: {
            margin: margins,
            pageNumbers: { start: 2 },
          },
        },
        footers: {
          default: new Footer({
            children: [new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 22 })],
            })],
          }),
        },
        children: bodyChildren,
      },
    ],
  });

  const buf = await Packer.toBuffer(doc);
  fs.writeFileSync(OUT_PATH, buf);
  console.log(`Laporan DOCX berhasil dibuat -> ${OUT_PATH} (${buf.length} bytes)`);
})().catch((err) => {
  console.error('Gagal membuat laporan:', err);
  process.exit(1);
});
