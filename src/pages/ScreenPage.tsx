import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Gavel, Lock, Sparkles, Trophy } from 'lucide-react';
import { AvatarBadge } from '../components/AvatarBadge';
import { BroadcastTransition } from '../components/BroadcastTransition';
import { CountdownBadge } from '../components/CountdownBadge';
import { PlayerPortrait } from '../components/PlayerPortrait';
import { RoleBadge } from '../components/RoleBadge';
import { ShareLinkButton } from '../components/ShareLinkButton';
import { SoundToggleButton } from '../components/SoundToggleButton';
import { parseSponsorList } from '../components/SponsorsEditor';
import { UpcomingAuctionPromo } from '../components/UpcomingAuctionPromo';
import { formatCurrency } from '../engine/auctionMath';
import { useAuctionBundle } from '../hooks/useAuctionBundle';
import { useAuctionSounds } from '../hooks/useAuctionSounds';
import { usePlayerPhotoPreload } from '../hooks/usePlayerPhotoPreload';

export function ScreenPage() {
  const { auctionId } = useParams<{ auctionId: string }>();
  const { bundle, loading, error } = useAuctionBundle(auctionId, {
    skipBidsLog: true,
    skipWalletTransactions: true,
  });
  const [soundEnabled, setSoundEnabled] = useState(true);

  useAuctionSounds(bundle, soundEnabled, true);
  const resolvePhotoUrl = usePlayerPhotoPreload(bundle);

  if (loading) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-slate-300">
        Loading broadcast stage...
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-red-400">
        {error || 'Auction not found'}
      </div>
    );
  }

  const { auction, teams, players, state } = bundle;
  const currentPlayer = players.find((p) => p.id === state.currentPlayerId) ?? null;
  const leadingTeam = teams.find((t) => t.id === state.leadingTeamId) ?? null;

  if (auction.status === 'completed') {
    return (
      <div className="min-h-screen broadcast-bg text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="broadcast-panel-crimson rounded-3xl p-10 max-w-xl w-full space-y-4">
          <div className="flex justify-center">
            <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="lg" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-300 text-xs font-extrabold uppercase tracking-widest">
            <Lock className="w-3.5 h-3.5" />
            Link Expired
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white">{auction.name}</h1>
          <p className="text-sm sm:text-base text-slate-300">
            This Big Screen broadcast link has expired because the auction has ended. Thank you for
            joining!
          </p>
        </div>
      </div>
    );
  }

  const isBreakScreen = !currentPlayer && state.hammerStatus === 'break';
  if (isBreakScreen || (auction.status === 'draft' && !currentPlayer)) {
    return (
      <UpcomingAuctionPromo
        auction={auction}
        teams={teams}
        players={players}
        soundEnabled={soundEnabled}
        onToggleSound={setSoundEnabled}
        variant="screen"
        mode={isBreakScreen ? 'break' : 'upcoming'}
        breakMessage={state.breakMessage}
      />
    );
  }

  return (
    <div className="min-h-screen broadcast-bg text-white flex flex-col justify-between p-5 sm:p-8 select-none overflow-x-hidden">
      <BroadcastTransition
        playerId={state.currentPlayerId}
        tournamentName={auction.name}
        tagline={auction.tagline}
        logoUrl={auction.logoUrl}
      />
      {/* Minimal Tournament Header */}
      <header className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 sm:gap-4 border-b border-white/10 pb-3 sm:pb-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="md" />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-3xl font-black tracking-tight text-white truncate">
              {auction.name}
            </h1>
            <p className="hidden sm:block text-xs sm:text-sm text-slate-400">
              {auction.tagline || 'Live Player Auction'}
            </p>
            {parseSponsorList(auction.mainSponsors).length > 0 && (
              <div className="hidden sm:flex flex-wrap items-center gap-1.5 mt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Main Sponsors:
                </span>
                {parseSponsorList(auction.mainSponsors).map((s, idx) => (
                  <span
                    key={`${s}-${idx}`}
                    className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30"
                  >
                    {s}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
          <ShareLinkButton
            auctionName={auction.name}
            tagline={auction.tagline}
            logoUrl={auction.logoUrl}
            scheduledAt={auction.scheduledAt}
            auctionStatus={auction.status}
            hammerStatus={state.hammerStatus}
            breakMessage={state.breakMessage}
            linkLabel="Live Big Screen"
            pathOrUrl={`/screen/${auction.id}`}
          />
          <SoundToggleButton enabled={soundEnabled} onToggle={setSoundEnabled} />
          {currentPlayer && (
            <span className="px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35">
              Set: {currentPlayer.categorySet}
            </span>
          )}
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold uppercase bg-red-600/25 text-red-300 border border-red-500/50">
            <span className="h-2 w-2 rounded-full bg-red-400 animate-pulse" />
            LIVE AUCTION
          </span>
        </div>
      </header>

      {/* Focused Center Stage: Current Player + Current Bid + Leading Team + Hammer Result */}
      <main className="max-w-6xl w-full mx-auto flex-1 flex items-center justify-center py-8">
        {!currentPlayer ? (
          <div className="broadcast-panel rounded-3xl p-12 text-center max-w-2xl w-full space-y-4">
            <Trophy className="w-16 h-16 text-red-400 mx-auto" />
            <h2 className="text-3xl sm:text-4xl font-black">
              Waiting for Next Player on the Block
            </h2>
            <p className="text-base text-slate-400">
              The auctioneer is preparing the next player. Stay tuned!
            </p>
          </div>
        ) : (
          <div
            key={currentPlayer.id}
            className="broadcast-panel-crimson rounded-3xl p-6 sm:p-10 w-full relative overflow-hidden animate-player-enter"
          >
            {/* Hammer Result Overlay: SOLD */}
            {state.hammerStatus === 'sold' && leadingTeam && (
              <div className="absolute inset-0 z-20 bg-[#070a10]/90 backdrop-blur-md flex flex-col items-center justify-center text-center p-8 animate-hammer">
                <div className="px-8 py-2.5 rounded-2xl bg-emerald-500 text-slate-950 text-4xl sm:text-6xl font-black tracking-widest uppercase shadow-2xl">
                  SOLD!
                </div>
                <div className="mt-6 text-3xl sm:text-5xl font-black text-white">
                  {currentPlayer.name}
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <AvatarBadge
                    src={leadingTeam.logoUrl}
                    name={leadingTeam.shortCode}
                    colorHex={leadingTeam.colorHex}
                    size="md"
                  />
                  <span
                    className="text-2xl sm:text-4xl font-black"
                    style={{ color: leadingTeam.colorHex }}
                  >
                    {leadingTeam.name}
                  </span>
                </div>
                <div className="mt-5 text-4xl sm:text-6xl font-black text-emerald-400 tabular-nums">
                  {formatCurrency(state.currentBid, auction.currencyLabel)}
                </div>
              </div>
            )}

            {/* Hammer Result Overlay: UNSOLD */}
            {state.hammerStatus === 'unsold' && (
              <div className="absolute inset-0 z-20 bg-[#070a10]/90 backdrop-blur-md flex flex-col items-center justify-center text-center p-8 animate-hammer">
                <div className="px-8 py-2.5 rounded-2xl bg-red-600 text-white text-4xl sm:text-6xl font-black tracking-widest uppercase shadow-2xl">
                  UNSOLD
                </div>
                <div className="mt-6 text-3xl sm:text-4xl font-bold text-slate-200">
                  {currentPlayer.name}
                </div>
              </div>
            )}

            <div className="flex flex-col items-center text-center space-y-5 max-w-3xl mx-auto">
              {/* 1. Large Centered Player Photo */}
              <PlayerPortrait
                src={resolvePhotoUrl(currentPlayer.photoUrl)}
                name={currentPlayer.name}
                size="xl"
              />

              {/* 2. Full Player Name */}
              <div className="space-y-2.5">
                <h2 className="text-4xl sm:text-6xl font-black text-white leading-tight tracking-tight">
                  {currentPlayer.name}
                </h2>

                {/* 3. Role & Group/Category */}
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <RoleBadge
                    role={currentPlayer.role}
                    secondaryRoles={currentPlayer.stats?.secondaryRoles}
                    size="lg"
                  />
                  <span className="px-4 py-1 rounded-full text-base sm:text-lg font-bold bg-white/10 text-slate-200 border border-white/10">
                    {currentPlayer.categorySet}
                  </span>
                  <span className="text-base sm:text-lg text-slate-300 tabular-nums">
                    Base:{' '}
                    <strong className="text-amber-300">
                      {formatCurrency(currentPlayer.basePrice, auction.currencyLabel)}
                    </strong>
                  </span>
                </div>
                {(currentPlayer.stats?.villageName ||
                  currentPlayer.stats?.age !== undefined ||
                  currentPlayer.stats?.formNo !== undefined) && (
                  <div className="flex flex-wrap items-center justify-center gap-3 text-sm sm:text-base text-slate-300">
                    {currentPlayer.stats.villageName && (
                      <span>{currentPlayer.stats.villageName}</span>
                    )}
                    {currentPlayer.stats.age !== undefined && (
                      <span>• Age {currentPlayer.stats.age}</span>
                    )}
                    {currentPlayer.stats.formNo !== undefined && (
                      <span>• Form #{currentPlayer.stats.formNo}</span>
                    )}
                  </div>
                )}
              </div>

              {/* 4. Big Fonts: Current Bid & Leading Team */}
              <div className="w-full rounded-2xl bg-[#070a10]/90 border border-white/10 p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-center gap-3">
                  <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-400">
                    <Gavel className="w-4 h-4" />
                    {state.leadingTeamId ? 'Current Bid' : 'Base Bid'}
                  </span>
                  <CountdownBadge timerEndsAt={state.timerEndsAt} soundEnabled={soundEnabled} />
                </div>

                <div
                  key={state.currentBid}
                  className="text-5xl sm:text-7xl font-black text-emerald-400 tabular-nums tracking-tight animate-bid-pop"
                >
                  {formatCurrency(state.currentBid, auction.currencyLabel)}
                </div>

                <div
                  className="rounded-xl border px-5 py-4 inline-flex items-center justify-center gap-3.5 min-w-[260px] max-w-full"
                  style={{
                    borderColor: leadingTeam ? `${leadingTeam.colorHex}80` : 'rgba(255,255,255,0.1)',
                    backgroundColor: leadingTeam ? `${leadingTeam.colorHex}18` : 'rgba(255,255,255,0.03)',
                  }}
                >
                  {leadingTeam ? (
                    <>
                      <AvatarBadge
                        src={leadingTeam.logoUrl}
                        name={leadingTeam.shortCode}
                        colorHex={leadingTeam.colorHex}
                        size="md"
                      />
                      <div className="text-left min-w-0">
                        <div className="text-[11px] uppercase tracking-wider text-slate-400">
                          Current Bid By
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-white truncate">
                          {leadingTeam.name}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-slate-400">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      Awaiting opening bid...
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="max-w-6xl w-full mx-auto text-center text-xs text-slate-500 pt-2">
        {auction.name} • Live Broadcast Stage
      </footer>
    </div>
  );
}
