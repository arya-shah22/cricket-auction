import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  CameraOff,
  Gavel,
  Lock,
  Radio,
  Sparkles,
  Trophy,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AuctionScreenStage } from '../components/AuctionScreenStage';
import { AvatarBadge } from '../components/AvatarBadge';
import { PlayerPortrait } from '../components/PlayerPortrait';
import { RoleBadge } from '../components/RoleBadge';
import { ShareLinkButton } from '../components/ShareLinkButton';
import { UpcomingAuctionPromo } from '../components/UpcomingAuctionPromo';
import { ViewerCountBadge } from '../components/ViewerCountBadge';
import { formatCurrency } from '../engine/auctionMath';
import { useAuctionBundle } from '../hooks/useAuctionBundle';
import { useLiveKitViewer } from '../hooks/useLiveKitBroadcast';
import { usePlayerPhotoPreload } from '../hooks/usePlayerPhotoPreload';
import { useStreamState } from '../hooks/useStreamState';
import { useStreamViewerCount } from '../hooks/useStreamViewerCount';

/**
 * Isolated public Live Video Stream viewer (/stream/:auctionId).
 * Switches dynamically between Live Stage Camera (+ bottom Bid Bar), Screen View, and Dinner Break
 * under Director control without ever affecting /admin, /screen, /live, or /watch.
 */
export function LiveStreamPage() {
  const { auctionId } = useParams<{ auctionId: string }>();
  const { bundle, loading, error } = useAuctionBundle(auctionId, {
    skipBidsLog: true,
    skipWalletTransactions: true,
  });
  const { streamState, streamLoading } = useStreamState(auctionId);
  const [screenSoundEnabled, setScreenSoundEnabled] = useState(true);

  const resolvePhotoUrl = usePlayerPhotoPreload(bundle);

  const shouldConnectVideo = Boolean(
    bundle &&
      bundle.auction.status !== 'completed' &&
      streamState.viewMode === 'live' &&
      streamState.cameraLive
  );

  const {
    videoRef,
    audioRef,
    status: lkStatus,
    errorMsg: lkError,
    hasVideoTrack,
    hasAudioTrack,
    soundBlocked,
    userMuted,
    viewerCount: lkViewerCount,
    unlockSound,
    toggleUserMute,
  } = useLiveKitViewer({
    auctionId,
    enabled: shouldConnectVideo,
    role: 'viewer',
  });

  const viewerCount = useStreamViewerCount({
    auctionId,
    trackSelf: true,
    enabled: Boolean(bundle && bundle.auction.status !== 'completed' && streamState.viewMode !== 'ended'),
    liveKitViewerCount: lkViewerCount,
  });

  if (loading || streamLoading) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-slate-300">
        Loading live broadcast stream...
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-red-400">
        {error || 'Auction stream not found'}
      </div>
    );
  }

  const { auction, teams, players, state } = bundle;
  const currentPlayer = players.find((p) => p.id === state.currentPlayerId) ?? null;
  const leadingTeam = teams.find((t) => t.id === state.leadingTeamId) ?? null;

  if (auction.status === 'completed' || streamState.viewMode === 'ended') {
    return (
      <div className="min-h-screen broadcast-bg text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="broadcast-panel-crimson rounded-3xl p-8 sm:p-10 max-w-lg w-full space-y-4">
          <div className="flex justify-center">
            <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="lg" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-300 text-xs font-extrabold uppercase tracking-widest">
            <Lock className="w-3.5 h-3.5" />
            Live Stream Ended
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">{auction.name}</h1>
          <p className="text-sm text-slate-300">
            This live broadcast stream has ended. Thank you for watching!
          </p>
        </div>
      </div>
    );
  }

  if (streamState.viewMode === 'break') {
    return (
      <UpcomingAuctionPromo
        auction={auction}
        teams={teams}
        players={players}
        soundEnabled={screenSoundEnabled}
        onToggleSound={setScreenSoundEnabled}
        variant="screen"
        mode="break"
        breakMessage={streamState.breakMessage}
        viewerCount={viewerCount}
      />
    );
  }

  if (streamState.viewMode === 'screen') {
    return (
      <AuctionScreenStage
        bundle={bundle}
        soundEnabled={screenSoundEnabled}
        onToggleSound={setScreenSoundEnabled}
        resolvePhotoUrl={resolvePhotoUrl}
        shareRoutePath={`/stream/${auction.id}`}
        shareLinkLabel="Live Video Stream"
        stageFooterLabel="Live Stream • Display Screen View"
        viewerCount={viewerCount}
      />
    );
  }

  return (
    <div className="min-h-screen broadcast-bg text-white flex flex-col justify-between select-none overflow-x-hidden">
      {/* Stream Header */}
      <header className="border-b border-white/10 bg-[#070a10]/90 px-4 sm:px-6 py-3 backdrop-blur-md">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="sm" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-black uppercase tracking-tight text-white truncate">
                {auction.name}
              </h1>
              <p className="hidden sm:block text-xs text-slate-400 truncate">
                {auction.tagline || 'Official Live Video Broadcast'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            <ShareLinkButton
              auctionName={auction.name}
              tagline={auction.tagline}
              logoUrl={auction.logoUrl}
              scheduledAt={auction.scheduledAt}
              auctionStatus={auction.status}
              hammerStatus={state.hammerStatus}
              breakMessage={state.breakMessage}
              linkLabel="Live Video Stream"
              pathOrUrl={`/stream/${auction.id}`}
            />
            <ViewerCountBadge count={viewerCount} tone="highlight" />
            <button
              type="button"
              onClick={() => void toggleUserMute()}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap cursor-pointer transition ${
                userMuted || soundBlocked
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 animate-pulse'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              }`}
            >
              {userMuted || soundBlocked ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>{soundBlocked ? 'Tap for Sound' : 'Muted'}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Audio On</span>
                </>
              )}
            </button>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase bg-red-600/25 text-red-300 border border-red-500/50">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              LIVE VIDEO
            </span>
          </div>
        </div>
      </header>

      {/* Main Responsive Stage Camera Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 flex flex-col gap-3 justify-center">
        <div className="relative w-full aspect-video max-h-[68vh] rounded-2xl overflow-hidden border border-white/10 bg-[#05070e] shadow-2xl flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            className={`w-full h-full object-contain transition-opacity duration-200 ${
              hasVideoTrack ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <audio ref={audioRef} autoPlay />

          {!streamState.cameraLive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 space-y-3 bg-[#060913]/95">
              <div className="h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-300">
                <CameraOff className="w-7 h-7" />
              </div>
              <h2 className="text-lg sm:text-2xl font-black text-white">
                Waiting for Stage Camera
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md">
                The director switched to Live Video mode. Stage camera will appear automatically as
                soon as the broadcaster starts streaming.
              </p>
            </div>
          )}

          {streamState.cameraLive && !hasVideoTrack && lkStatus !== 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 space-y-3 bg-[#060913]/90">
              <Video className="w-10 h-10 text-red-400 animate-pulse" />
              <div className="text-sm sm:text-base font-bold text-slate-200">
                {lkStatus === 'connecting'
                  ? 'Connecting to live stage camera...'
                  : 'Stage camera connected — waiting for video frames...'}
              </div>
            </div>
          )}

          {lkStatus === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 space-y-2 bg-[#060913]/95">
              <CameraOff className="w-8 h-8 text-red-400" />
              <div className="text-sm font-bold text-red-300">
                {lkError || 'Unable to connect to live video'}
              </div>
              <div className="text-xs text-slate-400">
                Live bid updates below continue normally.
              </div>
            </div>
          )}

          {/* Floating Mobile Unmute Overlay if autoplay audio needs 1 tap */}
          {hasVideoTrack && hasAudioTrack && soundBlocked && (
            <button
              type="button"
              onClick={() => void unlockSound()}
              className="absolute bottom-4 right-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg shadow-amber-500/30 cursor-pointer animate-bounce"
            >
              <Volume2 className="w-4 h-4" />
              Tap for Live Audio
            </button>
          )}
        </div>

        {/* Compact Pinned Live Bid Ticker Bar */}
        <section
          aria-label="Live auction bid status"
          className="broadcast-panel-crimson rounded-2xl p-3.5 sm:p-4"
        >
          {!currentPlayer ? (
            <div className="flex items-center justify-center gap-2.5 text-sm text-slate-300 py-1">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Auction Stage Ready • Waiting for next player on the block</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <PlayerPortrait
                  src={resolvePhotoUrl(currentPlayer.photoUrl)}
                  name={currentPlayer.name}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base sm:text-lg font-black text-white truncate">
                      {currentPlayer.name}
                    </span>
                    {state.hammerStatus === 'sold' && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-black uppercase">
                        SOLD!
                      </span>
                    )}
                    {state.hammerStatus === 'unsold' && (
                      <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-black uppercase">
                        UNSOLD
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <RoleBadge
                      role={currentPlayer.role}
                      secondaryRoles={currentPlayer.stats?.secondaryRoles}
                      size="sm"
                    />
                    <span className="text-xs font-bold text-slate-300">
                      Set {currentPlayer.categorySet}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-5 ml-auto">
                <div className="text-right">
                  <div className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-emerald-400">
                    <Gavel className="w-3 h-3" />
                    {state.leadingTeamId ? 'Current Bid' : 'Base Bid'}
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-emerald-400 tabular-nums leading-none">
                    {formatCurrency(state.currentBid, auction.currencyLabel)}
                  </div>
                </div>

                {leadingTeam ? (
                  <div
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl border"
                    style={{
                      borderColor: `${leadingTeam.colorHex}70`,
                      backgroundColor: `${leadingTeam.colorHex}18`,
                    }}
                  >
                    <AvatarBadge
                      src={leadingTeam.logoUrl}
                      name={leadingTeam.shortCode}
                      colorHex={leadingTeam.colorHex}
                      size="sm"
                    />
                    <span className="text-xs sm:text-sm font-black text-white max-w-[120px] truncate">
                      {leadingTeam.name}
                    </span>
                  </div>
                ) : (
                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Awaiting bid
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
