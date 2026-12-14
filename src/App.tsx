import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminPage } from './pages/AdminPage';
import { HomePage } from './pages/HomePage';
import { LivePlayerPage } from './pages/LivePlayerPage';
import { ScreenPage } from './pages/ScreenPage';
import { WatchPage } from './pages/WatchPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/organizer" element={<HomePage initialPrompt />} />
        <Route path="/admin/:auctionId" element={<AdminPage />} />
        <Route path="/screen/:auctionId" element={<ScreenPage />} />
        <Route path="/watch/:auctionId" element={<WatchPage />} />
        <Route path="/live/:auctionId" element={<LivePlayerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
