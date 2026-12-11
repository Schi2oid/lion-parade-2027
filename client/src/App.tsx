import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { FestiveBackdrop } from './components/FestiveDecor';
import { GlobalMusicPlayer } from './components/GlobalMusicPlayer';
import { LotteryModal } from './components/LotteryModal';
import { Navbar } from './components/Navbar';
import { AdminPage } from './pages/AdminPage';
import { GuessSongPage } from './pages/GuessSongPage';
import { HomePage } from './pages/HomePage';
import { PlazaPage } from './pages/PlazaPage';
import { WorkshopPage } from './pages/WorkshopPage';

function AppLayout() {
  const { pathname } = useLocation();
  const isPlaza = pathname === '/plaza';
  const isAdmin = pathname.startsWith('/admin');

  return (
    <div className="relative min-h-screen text-amber-50">
      {!isPlaza && <FestiveBackdrop />}
      <div className="relative z-10 flex min-h-screen flex-col">
        {!isAdmin && <Navbar />}
        <div className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/workshop" element={<WorkshopPage />} />
            <Route path="/guess-song" element={<GuessSongPage />} />
            <Route path="/plaza" element={<PlazaPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/lottery" element={<AdminPage initialTab="lottery" dedicated />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </div>
      {!isAdmin && <LotteryModal />}
      {!isAdmin && <GlobalMusicPlayer />}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}
