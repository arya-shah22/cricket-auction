// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuctionBundle, StreamState } from '../../engine/types';
import { DEVELOPER_CREDIT_NAME, DEVELOPER_CREDIT_NAME_GU, DeveloperCreditBar } from '../DeveloperCreditBar';
import { LiveStreamPage } from '../../pages/LiveStreamPage';

const mockUseAuctionBundle = vi.fn();
const mockUseStreamState = vi.fn();
const mockUseLiveKitViewer = vi.fn();
const mockUseStreamViewerCount = vi.fn();

vi.mock('../../hooks/useAuctionBundle', () => ({
  useAuctionBundle: (...args: unknown[]) => mockUseAuctionBundle(...args),
}));

vi.mock('../../hooks/useStreamState', () => ({
  useStreamState: (...args: unknown[]) => mockUseStreamState(...args),
}));

vi.mock('../../hooks/useLiveKitBroadcast', () => ({
  useLiveKitViewer: (...args: unknown[]) => mockUseLiveKitViewer(...args),
}));

vi.mock('../../hooks/useStreamViewerCount', () => ({
  useStreamViewerCount: (...args: unknown[]) => mockUseStreamViewerCount(...args),
}));

vi.mock('../../hooks/usePlayerPhotoPreload', () => ({
  usePlayerPhotoPreload: () => (url: string | null | undefined) => url ?? null,
}));

const BASE_BUNDLE: AuctionBundle = {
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
    status: 'live',
    walletMode: 'shared',
    rolloverCategoryBalance: false,
    categoryConfigs: [],
    adminPin: '1234',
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
  players: [
    {
      id: 'player-1',
      auctionId: 'bpl4-r2ki',
      name: 'AVI GANDHI',
      role: 'All-Rounder',
      categorySet: 'A',
      basePrice: 100000,
      photoUrl: null,
      stats: { villageName: 'MORIYA', formNo: 3 },
      status: 'active',
      soldPrice: null,
      soldToTeamId: null,
      sortOrder: 1,
    },
  ],
  state: {
    auctionId: 'bpl4-r2ki',
    currentPlayerId: 'player-1',
    currentBid: 500000,
    leadingTeamId: 'team-1',
    hammerStatus: 'bidding',
    activeCategory: 'A',
    breakMessage: null,
    timerEndsAt: null,
    updatedAt: '2026-12-16T19:05:00Z',
  },
  bidsLog: [],
  walletTransactions: [],
};

function setupViewerHook(overrides: Record<string, unknown> = {}) {
  mockUseLiveKitViewer.mockReturnValue({
    videoRef: { current: null },
    audioRef: { current: null },
    status: 'connected',
    errorMsg: '',
    hasVideoTrack: true,
    hasAudioTrack: true,
    soundBlocked: true,
    userMuted: false,
    viewerCount: 24,
    unlockSound: vi.fn(),
    toggleUserMute: vi.fn(),
    ...overrides,
  });
}

function renderStreamRoute() {
  return render(
    <MemoryRouter initialEntries={['/stream/bpl4-r2ki']}>
      <DeveloperCreditBar />
      <Routes>
        <Route path="/stream/:auctionId" element={<LiveStreamPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuctionBundle.mockReturnValue({ bundle: BASE_BUNDLE, loading: false, error: '' });
  mockUseStreamViewerCount.mockReturnValue(24);
  setupViewerHook();
});

afterEach(() => {
  cleanup();
});

describe('LiveStreamPage mode switching & DeveloperCreditBar persistence', () => {
  it('connects LiveKit and renders pinned Bid Bar + DeveloperCreditBar in Live Video mode', () => {
    const liveStreamState: StreamState = {
      auctionId: 'bpl4-r2ki',
      viewMode: 'live',
      cameraLive: true,
      micEnabled: true,
      breakMessage: 'Dinner Break — Live Stream Resumes Shortly',
      updatedAt: '2026-12-16T19:10:00Z',
    };
    mockUseStreamState.mockReturnValue({ streamState: liveStreamState, streamLoading: false });

    renderStreamRoute();

    expect(mockUseLiveKitViewer).toHaveBeenCalledWith(
      expect.objectContaining({ auctionId: 'bpl4-r2ki', enabled: true, role: 'viewer' })
    );
    expect(screen.getByText('LIVE VIDEO')).toBeTruthy();
    expect(screen.getByLabelText('24 watching live stream')).toBeTruthy();
    expect(screen.getByText('AVI GANDHI')).toBeTruthy();
    expect(screen.getByText('SUNRAYS')).toBeTruthy();
    expect(screen.getByText('Tap for Live Audio')).toBeTruthy();
    expect(screen.getAllByText(DEVELOPER_CREDIT_NAME).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(DEVELOPER_CREDIT_NAME_GU).length).toBeGreaterThanOrEqual(1);
  });

  it('disconnects LiveKit and renders Screen View when Director switches to screen mode', () => {
    const screenStreamState: StreamState = {
      auctionId: 'bpl4-r2ki',
      viewMode: 'screen',
      cameraLive: true,
      micEnabled: true,
      breakMessage: 'Dinner Break — Live Stream Resumes Shortly',
      updatedAt: '2026-12-16T19:11:00Z',
    };
    mockUseStreamState.mockReturnValue({ streamState: screenStreamState, streamLoading: false });

    renderStreamRoute();

    expect(mockUseLiveKitViewer).toHaveBeenCalledWith(
      expect.objectContaining({ auctionId: 'bpl4-r2ki', enabled: false, role: 'viewer' })
    );
    expect(screen.getByText(/Live Stream • Display Screen View/)).toBeTruthy();
    expect(screen.getByLabelText('24 watching live stream')).toBeTruthy();
    expect(screen.getByText('AVI GANDHI')).toBeTruthy();
    expect(screen.getAllByText(DEVELOPER_CREDIT_NAME).length).toBeGreaterThanOrEqual(1);
  });

  it('disconnects LiveKit and renders Dinner Break promo when Director switches to break mode', () => {
    const breakStreamState: StreamState = {
      auctionId: 'bpl4-r2ki',
      viewMode: 'break',
      cameraLive: false,
      micEnabled: false,
      breakMessage: 'Dinner Break — Resuming at 9:30 PM',
      updatedAt: '2026-12-16T19:15:00Z',
    };
    mockUseStreamState.mockReturnValue({ streamState: breakStreamState, streamLoading: false });

    renderStreamRoute();

    expect(mockUseLiveKitViewer).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false })
    );
    expect(screen.getByText('Dinner Break — Resuming at 9:30 PM')).toBeTruthy();
    expect(screen.getByLabelText('24 watching live stream')).toBeTruthy();
    expect(screen.getByText(/Dinner Break — Resuming at 9:30 PM • Resuming Shortly/)).toBeTruthy();
    expect(screen.getAllByText(DEVELOPER_CREDIT_NAME).length).toBeGreaterThanOrEqual(1);
  });

  it('disconnects LiveKit and renders ended notice when Director ends stream', () => {
    const endedStreamState: StreamState = {
      auctionId: 'bpl4-r2ki',
      viewMode: 'ended',
      cameraLive: false,
      micEnabled: false,
      breakMessage: 'Dinner Break — Live Stream Resumes Shortly',
      updatedAt: '2026-12-16T22:00:00Z',
    };
    mockUseStreamState.mockReturnValue({ streamState: endedStreamState, streamLoading: false });

    renderStreamRoute();

    expect(mockUseLiveKitViewer).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false })
    );
    expect(screen.getByText('Live Stream Ended')).toBeTruthy();
  });
});
