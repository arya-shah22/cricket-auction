import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DeveloperCreditBar } from './components/DeveloperCreditBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LivePlayerPage } from './pages/LivePlayerPage';
import { ScreenPage } from './pages/ScreenPage';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const WatchPage = lazy(() => import('./pages/WatchPage').then((m) => ({ default: m.WatchPage })));
const LiveStreamPage = lazy(() => import('./pages/LiveStreamPage').then((m) => ({ default: m.LiveStreamPage })));
const StreamDirectorPage = lazy(() =>
  import('./pages/StreamDirectorPage').then((m) => ({ default: m.StreamDirectorPage }))
);
const StreamCameraPage = lazy(() =>
  import('./pages/StreamCameraPage').then((m) => ({ default: m.StreamCameraPage }))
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
        <div className="app-shell">
          <DeveloperCreditBar />
          <div className="app-shell-body">
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/organizer" element={<HomePage initialPrompt />} />
                <Route path="/admin/:auctionId" element={<AdminPage />} />
                <Route path="/screen/:auctionId" element={<ScreenPage />} />
                <Route path="/watch/:auctionId" element={<WatchPage />} />
                <Route path="/live/:auctionId" element={<LivePlayerPage />} />
                <Route path="/stream/:auctionId" element={<LiveStreamPage />} />
                <Route path="/stream-admin/:auctionId" element={<StreamDirectorPage />} />
                <Route path="/stream-cam/:auctionId" element={<StreamCameraPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </div>
        </div>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
