// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuctionBundle, StreamState } from '../../engine/types';
import { LivePlayerPage } from '../../pages/LivePlayerPage';
import { LiveStreamPage } from '../../pages/LiveStreamPage';
import { ScreenPage } from '../../pages/ScreenPage';
import { StreamCameraPage } from '../../pages/StreamCameraPage';
import { StreamDirectorPage } from '../../pages/StreamDirectorPage';
import { WatchPage } from '../../pages/WatchPage';

const mockUseAuctionBundle = vi.fn();
const mockUseStreamState = vi.fn();
const mockUseLiveKitViewer = vi.fn();
const mockUseLiveKitPublisher = vi.fn();
const mockUseStreamViewerCount = vi.fn();

vi.mock('../../hooks/useAuctionBundle', () => ({
  useAuctionBundle: (...args: unknown[]) => mockUseAuctionBundle(...args),
}));

vi.mock('../../hooks/useAuctionSounds', () => ({
  useAuctionSounds: () => {},
}));

vi.mock('../../hooks/usePlayerPhotoPreload', () => ({
  usePlayerPhotoPreload: () => (url: string | null | undefined) => url ?? null,
}));

vi.mock('../../hooks/useStreamState', () => ({
  useStreamState: (...args: unknown[]) => mockUseStreamState(...args),
}));

vi.mock('../../hooks/useLiveKitBroadcast', () => ({
  useLiveKitViewer: (...args: unknown[]) => mockUseLiveKitViewer(...args),
  useLiveKitPublisher: (...args: unknown[]) => mockUseLiveKitPublisher(...args),
}));

vi.mock('../../hooks/useStreamViewerCount', () => ({
  useStreamViewerCount: (...args: unknown[]) => mockUseStreamViewerCount(...args),
}));

const COMPLETED_BUNDLE: AuctionBundle = {
  auction: {
    id: 'bpl4-r2ki',
    name: 'BPL4',
    tagline: 'BARGAM PREMIER LEAGUE - 4',
    mainSponsors: 'Veer Gold',
    logoUrl: null,
    scheduledAt: '2026-12-16T19:00',
    currencyLabel: 'Pts',
    defaultPurse: 10000000,
    minSquadSize: 13,
    maxSquadSize: 15,
    lowestBasePrice: 100000,
    incrementRules: [{ upTo: null, increment: 100000 }],
    timerSeconds: 30,
    status: 'completed',
    walletMode: 'shared',
    rolloverCategoryBalance: false,
    categoryConfigs: [],
    adminPin: '220704',
    createdAt: '2026-12-16T10:00:00Z',
  },
  teams: [
    {
      id: 'team-1',
      auctionId: 'bpl4-r2ki',
      name: 'SUNRAYS',
      shortCode: 'SR',
      colorHex: '#f59e0b',
      logoUrl: null,
      ownerName: 'Owner One',
      initialPurse: 10000000,
      remainingPurse: 9500000,
      categoryWallets: {},
      shareToken: 'tok-1',
    },
  ],
  players: [],
  state: {
    auctionId: 'bpl4-r2ki',
    currentPlayerId: null,
    currentBid: 0,
    leadingTeamId: null,
    hammerStatus: 'idle',
    activeCategory: null,
    breakMessage: null,
    timerEndsAt: null,
    updatedAt: '2026-12-16T22:30:00Z',
  },
  bidsLog: [],
  walletTransactions: [],
};

const ACTIVE_STREAM_STATE: StreamState = {
  auctionId: 'bpl4-r2ki',
  viewMode: 'live',
  cameraLive: true,
  micEnabled: true,
  breakMessage: 'Dinner Break',
  updatedAt: '2026-12-16T22:30:00Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuctionBundle.mockReturnValue({ bundle: COMPLETED_BUNDLE, loading: false, error: '' });
  mockUseStreamState.mockReturnValue({
    streamState: ACTIVE_STREAM_STATE,
    streamLoading: false,
    patchStreamState: vi.fn(),
  });
  mockUseStreamViewerCount.mockReturnValue(0);
  mockUseLiveKitViewer.mockReturnValue({
    videoRef: { current: null },
    audioRef: { current: null },
    status: 'idle',
    errorMsg: null,
    hasVideoTrack: false,
    hasAudioTrack: false,
    soundBlocked: false,
    userMuted: false,
    viewerCount: 0,
    unlockSound: vi.fn(),
    toggleUserMute: vi.fn(),
  });
  mockUseLiveKitPublisher.mockReturnValue({
    previewVideoRef: { current: null },
    status: 'idle',
    errorMsg: null,
    wakeLockActive: false,
  });
});

afterEach(() => {
  cleanup();
});

describe('Full link expiration when auction.status is completed', () => {
  it('expires public /watch and team owner /watch?team=... links', () => {
    render(
      <MemoryRouter initialEntries={['/watch/bpl4-r2ki']}>
        <Routes>
          <Route path="/watch/:auctionId" element={<WatchPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Link Expired')).toBeTruthy();
    expect(screen.queryByText('Team Standings')).toBeNull();
    cleanup();

    render(
      <MemoryRouter initialEntries={['/watch/bpl4-r2ki?team=tok-1']}>
        <Routes>
          <Route path="/watch/:auctionId" element={<WatchPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Link Expired')).toBeTruthy();
    expect(screen.getByText(/Team Owner tracker link for SUNRAYS has expired/)).toBeTruthy();
  });

  it('expires /screen and /live links', () => {
    render(
      <MemoryRouter initialEntries={['/screen/bpl4-r2ki']}>
        <Routes>
          <Route path="/screen/:auctionId" element={<ScreenPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Link Expired')).toBeTruthy();
    cleanup();

    render(
      <MemoryRouter initialEntries={['/live/bpl4-r2ki']}>
        <Routes>
          <Route path="/live/:auctionId" element={<LivePlayerPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Link Expired')).toBeTruthy();
  });

  it('expires and disconnects /stream, /stream-cam, and /stream-admin links', () => {
    render(
      <MemoryRouter initialEntries={['/stream/bpl4-r2ki']}>
        <Routes>
          <Route path="/stream/:auctionId" element={<LiveStreamPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Live Stream Ended')).toBeTruthy();
    expect(mockUseLiveKitViewer).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
    cleanup();

    render(
      <MemoryRouter initialEntries={['/stream-cam/bpl4-r2ki']}>
        <Routes>
          <Route path="/stream-cam/:auctionId" element={<StreamCameraPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Link Expired')).toBeTruthy();
    expect(mockUseLiveKitPublisher).toHaveBeenCalledWith(
      expect.objectContaining({ publishing: false })
    );
    cleanup();

    render(
      <MemoryRouter initialEntries={['/stream-admin/bpl4-r2ki']}>
        <Routes>
          <Route path="/stream-admin/:auctionId" element={<StreamDirectorPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Link Expired')).toBeTruthy();
    expect(mockUseLiveKitViewer).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
  });
});
