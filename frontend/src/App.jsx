import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import InputHarianPage from './pages/InputHarianPage.jsx';
import RekonsiliasiPage from './pages/RekonsiliasiPage.jsx';
import PrediksiPage from './pages/PrediksiPage.jsx';
import MenuPage from './pages/MenuPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ShiftPage from './pages/ShiftPage.jsx';
import ShiftDetailPage from './pages/ShiftDetailPage.jsx';
import RiwayatShiftPage from './pages/RiwayatShiftPage.jsx';
import CaraPakaiPage from './pages/CaraPakaiPage.jsx';
import BerandaPage from './pages/BerandaPage.jsx';
import LainnyaPage from './pages/LainnyaPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Navigate to="/beranda" replace />} />
          <Route path="beranda" element={<BerandaPage />} />
          <Route path="lainnya" element={<LainnyaPage />} />
          <Route path="shift" element={<ShiftPage />} />
          <Route path="shift/riwayat" element={<RiwayatShiftPage />} />
          <Route path="shift/:id" element={<ShiftDetailPage />} />
          <Route path="input" element={<InputHarianPage />} />
          <Route path="rekonsiliasi" element={<RekonsiliasiPage />} />
          <Route path="prediksi" element={<PrediksiPage />} />
          <Route path="cara-pakai" element={<CaraPakaiPage />} />

          <Route element={<ProtectedRoute roles={['kepala_toko']} />}>
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="menu" element={<MenuPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
