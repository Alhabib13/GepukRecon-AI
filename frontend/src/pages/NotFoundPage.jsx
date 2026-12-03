import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <p className="text-5xl font-bold text-slate-300">404</p>
      <p className="mt-2 text-slate-600">Halaman tidak ditemukan.</p>
      <Link to="/" className="btn-primary mt-5">Kembali ke beranda</Link>
    </div>
  );
}
