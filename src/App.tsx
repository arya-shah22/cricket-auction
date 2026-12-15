import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const ScreenPage = lazy(() =>
  import('./pages/ScreenPage').then((m) => ({ default: m.ScreenPage }))
);
const WatchPage = lazy(() => import('./pages/WatchPage').then((m) => ({ default: m.WatchPage })));
const LivePlayerPage = lazy(() =>
  import('./pages/LivePlayerPage').then((m) => ({ default: m.LivePlayerPage }))
);

function RouteFallback() {
  return (
    <div className="min-h-screen broadcast-bg flex items-center justify-center text-sm text-slate-400">
      Loading Cricket Auction...
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/organizer" element={<HomePage initialPrompt />} />
            <Route path="/admin/:auctionId" element={<AdminPage />} />
            <Route path="/screen/:auctionId" element={<ScreenPage />} />
            <Route path="/watch/:auctionId" element={<WatchPage />} />
            <Route path="/live/:auctionId" element={<LivePlayerPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
