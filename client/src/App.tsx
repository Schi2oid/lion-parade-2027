import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { FestiveBackdrop } from './components/FestiveDecor';
import { GlobalMusicPlayer } from './components/GlobalMusicPlayer';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { useLotteryModalStore } from './services/lotteryStore';

const loadWorkshopPage = () => import('./pages/WorkshopPage');
const loadGuessSongPage = () => import('./pages/GuessSongPage');
const loadPlazaPage = () => import('./pages/PlazaPage');
const loadAdminPage = () => import('./pages/AdminPage');
const loadParadePage = () => import('./pages/ParadePage');
const loadLotteryModal = () => import('./components/LotteryModal');

const WorkshopPage = lazy(() =>
  loadWorkshopPage().then((module) => ({ default: module.WorkshopPage })),
);
const GuessSongPage = lazy(() =>
  loadGuessSongPage().then((module) => ({ default: module.GuessSongPage })),
);
const PlazaPage = lazy(() =>
  loadPlazaPage().then((module) => ({ default: module.PlazaPage })),
);
const AdminPage = lazy(() =>
  loadAdminPage().then((module) => ({ default: module.AdminPage })),
);
const ParadePage = lazy(() =>
  loadParadePage().then((module) => ({ default: module.ParadePage })),
);
const LotteryModal = lazy(() =>
  loadLotteryModal().then((module) => ({ default: module.LotteryModal })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" aria-hidden="true">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-amber-300/20 border-t-amber-300" />
    </div>
  );
}

function LotteryModalHost() {
  const open = useLotteryModalStore((state) => state.open);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <LotteryModal />
    </Suspense>
  );
}

function AppLayout() {
  const { pathname } = useLocation();
  const isPlaza = pathname === '/plaza';
  const isAdmin = pathname.startsWith('/admin');
  const isParade = pathname === '/parade';

  // 首屏渲染完成后再预热最可能访问的页面与抽奖弹窗，避免拖慢启动
  useEffect(() => {
    if (pathname !== '/') return;
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection;
    if (connection?.saveData) return;

    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    let idleId: number | null = null;
    const prefetch = () => {
      void loadGuessSongPage();
      void loadWorkshopPage();
      void loadLotteryModal();
    };
    const timer = window.setTimeout(() => {
      if (idleWindow.requestIdleCallback) {
        idleId = idleWindow.requestIdleCallback(prefetch, { timeout: 3000 });
      } else {
        prefetch();
      }
    }, 1800);

    return () => {
      window.clearTimeout(timer);
      if (idleId !== null) idleWindow.cancelIdleCallback?.(idleId);
    };
  }, [pathname]);

  return (
    <div className="relative min-h-screen text-amber-50">
      {!isPlaza && !isParade && <FestiveBackdrop />}
      <div className="relative z-10 flex min-h-screen flex-col">
        {!isAdmin && !isParade && <Navbar />}
        <div className="flex-1">
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/workshop" element={<WorkshopPage />} />
              <Route path="/guess-song" element={<GuessSongPage />} />
              <Route path="/plaza" element={<PlazaPage />} />
              <Route path="/parade" element={<ParadePage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route
                path="/admin/lottery"
                element={<AdminPage initialTab="lottery" dedicated />}
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </div>
      </div>
      {!isAdmin && !isParade && <LotteryModalHost />}
      {!isAdmin && !isParade && <GlobalMusicPlayer />}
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
