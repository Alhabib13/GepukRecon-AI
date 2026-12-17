import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Card, PageHeader } from '../components/ui.jsx';
import { SHIFTS, STREAMLIT_URL } from '../utils/format.js';

const CREW_STEPS = [
  { title: 'Buka shift', body: 'Pilih shift A, B, atau C. Stok awal terisi otomatis dari stok fisik shift sebelumnya, jadi tidak perlu menghitung ulang.' },
  { title: 'Tutup shift dalam 3 langkah', body: 'Di Beranda tekan "Mulai tutup shift". (1) Isi stok fisik semua bahan; pakai kotak cari atau kategori, dan "Belum diisi" untuk yang terlewat. (2) Tekan + untuk porsi terjual dari rekap kasir. (3) Isi uang, lalu periksa angka yang ditandai "Cek lagi" sebelum menutup.' },
  { title: 'Cek hasil & serah terima', body: 'Setelah ditutup, sistem menampilkan selisih. Crew shift berikutnya memverifikasi serah terima dari Beranda.' },
];

const KEPALA_STEPS = [
  { title: 'Buka Beranda', body: 'Kartu di atas langsung menunjukkan shift yang perlu dicek dan bahan yang perlu dibeli. Tekan "Cek & verifikasi" pada shift yang bermasalah.', to: '/beranda' },
  { title: 'Belanja dari Prediksi', body: 'Menu Prediksi berisi daftar belanja untuk besok atau 3 hari dari model AI, sudah dibulatkan per kemasan. Tekan "Kirim daftar ke WhatsApp" untuk dikirim ke yang belanja.', to: '/prediksi' },
  { title: 'Minta saran AI', body: 'Di halaman Prediksi tekan “Buat saran baru”, tulis catatan bila ada (mis. pesanan katering), lalu “Buat saran”.', to: '/prediksi' },
  { title: 'Fitur lain di menu Lainnya', body: 'Riwayat shift, input & rekonsiliasi harian, dashboard lengkap, dan master menu.', to: '/lainnya' },
];

const FAQ = [
  ['Lupa mengisi stok fisik satu bahan?', 'Shift tidak bisa ditutup sebelum semua stok fisik terisi. Kolom kosong tidak dianggap 0 supaya tidak muncul selisih palsu.'],
  ['Halaman tertutup atau HP mati saat mengisi?', 'Isian tersimpan otomatis di perangkat yang sama. Buka lagi menu Shift, isian akan kembali.'],
  ['Salah ketik setelah shift ditutup?', 'Data shift yang sudah ditutup tidak bisa diubah dari aplikasi. Periksa angka sebelum menekan “Tutup Shift”. Jika terlanjur, beri tahu Kepala Toko sebelum shift diverifikasi.'],
  ['Ada bahan rusak, tumpah, atau dimakan crew?', 'Catat lewat “Catat bahan rusak / tumpah / dimakan crew” di form Tutup Shift supaya tidak dihitung sebagai selisih.'],
  ['Siapa yang memverifikasi?', 'Crew shift berikutnya atau Kepala Toko, bukan orang yang menutup shift.'],
  ['Kenapa minuman dan sambal tidak memengaruhi stok?', 'Menu itu belum punya resep bahan, jadi hanya dihitung untuk omset.'],
  ['Prediksi bilang “data terakhir tanggal …”?', 'Prediksi dihitung dari shift yang sudah ditutup (atau input harian). Tutup shift setiap hari agar prediksi mulai dari hari ini.'],
];

export default function CaraPakaiPage() {
  const { user } = useAuth();
  const isKepala = user.role === 'kepala_toko';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Cara Pakai" subtitle="Panduan singkat GepukRecon untuk Crew Toko dan Kepala Toko." />

      <Card title="Closing shift dalam 3 langkah">
        <p className="-mt-2 mb-4 text-sm text-slate-500">Untuk Crew Toko. Kira-kira 5 menit setiap pergantian shift.</p>
        <ol className="space-y-4">
          {CREW_STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
              <div>
                <p className="font-semibold text-slate-800">{s.title}</p>
                <p className="text-sm text-slate-600">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500">
          {SHIFTS.map((s) => (
            <span key={s.code} className="rounded-md bg-slate-100 px-2 py-1">Shift {s.code}: {s.time}</span>
          ))}
        </div>
        <Link to="/shift" className="btn-primary mt-4">Mulai di menu Shift</Link>
      </Card>

      <Card title="Arti warna">
        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-3">
            <span className="w-16 rounded-full bg-green-100 py-0.5 text-center text-xs font-semibold text-green-700">Sesuai</span>
            Selisih masih dalam batas wajar (toleransi)
          </li>
          <li className="flex items-center gap-3">
            <span className="w-16 rounded-full bg-red-100 py-0.5 text-center text-xs font-semibold text-red-700">Kurang</span>
            Stok atau uang lebih sedikit dari seharusnya
          </li>
          <li className="flex items-center gap-3">
            <span className="w-16 rounded-full bg-amber-100 py-0.5 text-center text-xs font-semibold text-amber-800">Lebih</span>
            Stok atau uang lebih banyak, biasanya salah ketik
          </li>
        </ul>
      </Card>

      {isKepala && (
        <Card title="Untuk Kepala Toko">
          <ul className="grid gap-3 sm:grid-cols-2">
            {KEPALA_STEPS.map((s) => (
              <li key={s.title}>
                <Link to={s.to} className="block h-full rounded-md border border-slate-200 p-3 hover:border-brand-500">
                  <p className="font-semibold text-slate-800">{s.title}</p>
                  <p className="mt-1 text-sm text-slate-600">{s.body}</p>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-slate-600">
            Analisis data historis (tren, pola hari, bahan paling boros) tersedia di{' '}
            <a href={STREAMLIT_URL} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">dashboard Analisis Data ↗︎</a>.
          </p>
        </Card>
      )}

      <Card title="Pertanyaan umum">
        <dl className="divide-y divide-slate-100">
          {FAQ.map(([q, a]) => (
            <div key={q} className="py-3">
              <dt className="font-medium text-slate-800">{q}</dt>
              <dd className="mt-1 text-sm text-slate-600">{a}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
