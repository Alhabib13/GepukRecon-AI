import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { useAuth } from './context/AuthContext.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import InputHarianPage from './pages/InputHarianPage.jsx';
import RekonsiliasiPage from './pages/RekonsiliasiPage.jsx';
import PrediksiPage from './pages/PrediksiPage.jsx';
import MenuPage from './pages/MenuPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user?.role === 'kepala_toko' ? '/dashboard' : '/input'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<HomeRedirect />} />
          <Route path="input" element={<InputHarianPage />} />
          <Route path="rekonsiliasi" element={<RekonsiliasiPage />} />
          <Route path="prediksi" element={<PrediksiPage />} />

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
