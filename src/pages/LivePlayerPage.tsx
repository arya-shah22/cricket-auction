import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Coffee, Gavel, Lock, Sparkles, Trophy } from 'lucide-react';
import { AvatarBadge } from '../components/AvatarBadge';
import { BidTimeline } from '../components/BidTimeline';
import { BroadcastTransition } from '../components/BroadcastTransition';
import { CountdownBadge } from '../components/CountdownBadge';
import { PlayerPortrait } from '../components/PlayerPortrait';
import { RoleBadge } from '../components/RoleBadge';
import { SoundToggleButton } from '../components/SoundToggleButton';
import { parseSponsorList } from '../components/SponsorsEditor';
import { UpcomingAuctionPromo } from '../components/UpcomingAuctionPromo';
import { formatCurrency } from '../engine/auctionMath';
import { useAuctionBundle } from '../hooks/useAuctionBundle';
import { useAuctionSounds } from '../hooks/useAuctionSounds';

/**
 * Team Player Live Bids Link (/live/:auctionId)
 * Strictly read-only, mobile-friendly view showing only the live auction bids.
 */
export function LivePlayerPage() {
  const { auctionId } = useParams<{ auctionId: string }>();
  const { bundle, loading, error } = useAuctionBundle(auctionId);
  const [soundEnabled, setSoundEnabled] = useState(true);

  useAuctionSounds(bundle, soundEnabled);

  if (loading) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-slate-300">
        Loading live auction bids...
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

  const { auction, teams, players, state, bidsLog } = bundle;
  const currentPlayer = players.find((p) => p.id === state.currentPlayerId) ?? null;
  const leadingTeam = teams.find((t) => t.id === state.leadingTeamId) ?? null;

  if (auction.status === 'completed') {
    return (
      <div className="min-h-screen broadcast-bg text-slate-100 flex flex-col items-center justify-center p-6 text-center">
        <div className="broadcast-panel-crimson rounded-2xl p-8 max-w-md w-full space-y-4">
          <div className="flex justify-center">
            <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="md" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-300 text-[11px] font-extrabold uppercase tracking-wider">
            <Lock className="w-3.5 h-3.5" />
            Link Expired
          </div>
          <h1 className="text-2xl font-black text-white">{auction.name}</h1>
          <p className="text-sm text-slate-300">
            This Player Live Bids link has expired because the auction has been completed.
          </p>
        </div>
      </div>
    );
  }

  if (auction.status === 'draft' && !currentPlayer && state.hammerStatus !== 'break') {
    return (
      <UpcomingAuctionPromo
        auction={auction}
        teams={teams}
        players={players}
        soundEnabled={soundEnabled}
        onToggleSound={setSoundEnabled}
        variant="mobile"
      />
    );
  }

  return (
    <div className="min-h-screen broadcast-bg text-slate-100 flex flex-col">
      <BroadcastTransition
        playerId={state.currentPlayerId}
        tournamentName={auction.name}
        tagline={auction.tagline}
        logoUrl={auction.logoUrl}
      />
      <header className="border-b border-white/10 bg-[#070a10]/90 px-4 py-3 backdrop-blur-md">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="sm" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold uppercase truncate text-white">
                {auction.name}
              </h1>
              <p className="text-[11px] text-slate-400">
                Player Live Bids View (Read-Only)
                {parseSponsorList(auction.mainSponsors).length > 0
                  ? ` • Sponsors: ${parseSponsorList(auction.mainSponsors).join(' • ')}`
                  : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SoundToggleButton enabled={soundEnabled} onToggle={setSoundEnabled} />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-red-600/20 text-red-300 border border-red-500/40">
              <span className="h-1.5 w-1.5 rounded-full bg-red-400 animate-pulse" />
              {auction.status}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-6 space-y-4">
        {!currentPlayer ? (
          state.hammerStatus === 'break' ? (
            <div className="broadcast-panel-crimson rounded-2xl p-8 text-center space-y-3">
              <Coffee className="w-12 h-12 text-amber-400 mx-auto" />
              <div className="inline-block px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
                Auction Paused
              </div>
              <h2 className="text-2xl font-black text-white">
                {state.breakMessage || 'Dinner Break'}
              </h2>
              <p className="text-sm text-slate-300">
                The auction is currently on a break and will resume shortly.
              </p>
            </div>
          ) : (
            <div className="broadcast-panel rounded-2xl p-8 text-center space-y-3">
              <Trophy className="w-12 h-12 text-red-400 mx-auto" />
              <h2 className="text-xl font-bold">Waiting for Next Player</h2>
              <p className="text-sm text-slate-400">
                Live bids will appear here automatically as soon as the auctioneer brings the next
                player on the block.
              </p>
            </div>
          )
        ) : (
          <>
            {state.hammerStatus === 'sold' && leadingTeam && (
              <div className="rounded-2xl border-2 border-emerald-400/60 bg-emerald-500/15 p-4 text-center space-y-1 animate-hammer">
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                  Hammer Dropped • SOLD!
                </div>
                <div className="text-xl font-black text-white">
                  {currentPlayer.name} → {leadingTeam.name}
                </div>
                <div className="text-2xl font-black text-emerald-400 tabular-nums">
                  {formatCurrency(state.currentBid, auction.currencyLabel)}
                </div>
              </div>
            )}

            {state.hammerStatus === 'unsold' && (
              <div className="rounded-2xl border-2 border-red-500/50 bg-red-500/15 p-4 text-center space-y-1 animate-hammer">
                <div className="text-xs font-bold uppercase tracking-widest text-red-300">
                  Hammer Dropped • UNSOLD
                </div>
                <div className="text-xl font-black text-white">{currentPlayer.name}</div>
              </div>
            )}

            <div
              key={currentPlayer.id}
              className="broadcast-panel-crimson rounded-2xl p-5 space-y-4 text-center flex flex-col items-center animate-player-enter"
            >
              {/* 1. Centered Player Photo */}
              <PlayerPortrait src={currentPlayer.photoUrl} name={currentPlayer.name} size="lg" />

              {/* 2. Full Player Name */}
              <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                {currentPlayer.name}
              </h2>

              {/* 3. Role & Group/Category */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <RoleBadge role={currentPlayer.role} size="lg" />
                <span className="px-3.5 py-1 rounded-full text-sm sm:text-base font-semibold bg-white/10 text-slate-200">
                  {currentPlayer.categorySet}
                </span>
                <span className="text-sm sm:text-base text-slate-300 tabular-nums">
                  Base:{' '}
                  <strong className="text-amber-300">
                    {formatCurrency(currentPlayer.basePrice, auction.currencyLabel)}
                  </strong>
                </span>
              </div>
              {(currentPlayer.stats?.villageName ||
                currentPlayer.stats?.age !== undefined ||
                currentPlayer.stats?.formNo !== undefined) && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-slate-300">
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

              {/* 4. Big Fonts: Current Bid & Leading Team */}
              <div className="w-full rounded-xl bg-[#070a10]/90 border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                    <Gavel className="w-3.5 h-3.5" />
                    {state.leadingTeamId ? 'Current Bid' : 'Opening Bid'}
                  </span>
                  <CountdownBadge timerEndsAt={state.timerEndsAt} />
                </div>
                <div
                  key={state.currentBid}
                  className="text-4xl sm:text-5xl font-black text-emerald-400 tabular-nums animate-bid-pop"
                >
                  {formatCurrency(state.currentBid, auction.currencyLabel)}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0b0f18] p-3 flex items-center justify-center gap-3">
                  {leadingTeam ? (
                    <>
                      <AvatarBadge
                        src={leadingTeam.logoUrl}
                        name={leadingTeam.shortCode}
                        colorHex={leadingTeam.colorHex}
                        size="sm"
                      />
                      <div className="text-left min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Current Bid By
                        </div>
                        <div className="text-lg sm:text-xl font-black text-white truncate">
                          {leadingTeam.name}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      Awaiting first bid...
                    </div>
                  )}
                </div>
              </div>
            </div>

            <BidTimeline
              player={currentPlayer}
              state={state}
              bidsLog={bidsLog}
              teams={teams}
              currencyLabel={auction.currencyLabel}
            />
          </>
        )}
      </main>
    </div>
  );
}
