import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronUp, Coffee, Gavel, Search, Users, Wallet } from 'lucide-react';
import { AvatarBadge } from '../components/AvatarBadge';
import { ExpiredLinkScreen } from '../components/ExpiredLinkScreen';
import { PlayerPortrait } from '../components/PlayerPortrait';
import { RoleBadge } from '../components/RoleBadge';
import { SoundToggleButton } from '../components/SoundToggleButton';
import {
  calculateMaxAllowedBid,
  findCategoryConfig,
  formatCurrency,
  formatPlayerRoles,
} from '../engine/auctionMath';
import { useAuctionBundle } from '../hooks/useAuctionBundle';
import { useAuctionSounds } from '../hooks/useAuctionSounds';
import { usePlayerPhotoPreload } from '../hooks/usePlayerPhotoPreload';

type WatchTab = 'squad' | 'teams' | 'players';

export function WatchPage() {
  const { auctionId } = useParams<{ auctionId: string }>();
  const [searchParams] = useSearchParams();
  const teamToken = searchParams.get('team');

  const { bundle, loading, error } = useAuctionBundle(auctionId, {
    skipBidsLog: true,
    skipWalletTransactions: true,
  });
  const [soundEnabled, setSoundEnabled] = useState(true);
  useAuctionSounds(bundle, Boolean(soundEnabled && bundle?.auction.status !== 'completed'));
  const resolvePhotoUrl = usePlayerPhotoPreload(bundle);
  const [activeTab, setActiveTab] = useState<WatchTab>(teamToken ? 'squad' : 'teams');
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'sold' | 'unsold'>('all');

  const myTeam = useMemo(() => {
    if (!bundle || !teamToken) return null;
    return bundle.teams.find((t) => t.shareToken === teamToken) ?? null;
  }, [bundle, teamToken]);

  if (loading) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-slate-300">
        Loading auction dashboard...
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
  if (auction.status === 'completed') {
    return (
      <ExpiredLinkScreen
        auctionName={auction.name}
        logoUrl={auction.logoUrl}
        subtitle={myTeam ? `Owner Sublink • ${myTeam.name}` : undefined}
        message={
          myTeam
            ? `The Team Owner tracker link for ${myTeam.name} has expired because the auction has ended. Thank you for participating!`
            : 'This Squads & Spectator Tracker link has expired because the auction has ended. Thank you for joining!'
        }
      />
    );
  }

  const currentPlayer = players.find((p) => p.id === state.currentPlayerId) ?? null;
  const leadingTeam = teams.find((t) => t.id === state.leadingTeamId) ?? null;

  const getTeamSquad = (teamId: string) =>
    players.filter((p) => p.status === 'sold' && p.soldToTeamId === teamId);

  const mySquad = myTeam ? getTeamSquad(myTeam.id) : [];
  const activeCatKey = currentPlayer?.categorySet ?? state.activeCategory ?? null;
  const activeCatCfg =
    auction.walletMode === 'category' ? findCategoryConfig(auction, activeCatKey) : undefined;
  const myDisplayedPurse =
    myTeam && activeCatCfg
      ? (myTeam.categoryWallets?.[activeCatCfg.name]?.remaining ?? activeCatCfg.budgetPerTeam)
      : (myTeam?.remainingPurse ?? 0);
  const myActiveCatSquadCount =
    myTeam && activeCatCfg
      ? mySquad.filter(
          (p) => p.categorySet.trim().toLowerCase() === activeCatCfg.name.trim().toLowerCase()
        ).length
      : mySquad.length;
  const myMaxBid = myTeam
    ? activeCatCfg
      ? calculateMaxAllowedBid(
          myDisplayedPurse,
          myActiveCatSquadCount,
          activeCatCfg.minPlayers,
          activeCatCfg.lowestBasePrice
        )
      : calculateMaxAllowedBid(
          myTeam.remainingPurse,
          mySquad.length,
          auction.minSquadSize,
          auction.lowestBasePrice
        )
    : 0;
  const mySlotsNeeded = myTeam
    ? activeCatCfg
      ? Math.max(0, activeCatCfg.minPlayers - myActiveCatSquadCount)
      : Math.max(0, auction.minSquadSize - mySquad.length)
    : 0;

  const filteredPlayers = players.filter((p) => {
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.categorySet.toLowerCase().includes(searchQuery.toLowerCase()) ||
      formatPlayerRoles(p).toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const teamMap = new Map(teams.map((t) => [t.id, t]));

  return (
    <div className="min-h-screen broadcast-bg text-slate-100 pb-12">
      <header className="border-b border-white/10 bg-[#070a10]/90 px-4 py-3 sticky top-0 z-10 backdrop-blur-md">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="sm" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold uppercase tracking-tight truncate text-white">
                {auction.name}
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                {myTeam ? `Owner Sublink • ${myTeam.name}` : 'Public Spectator View'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SoundToggleButton enabled={soundEnabled} onToggle={setSoundEnabled} />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase whitespace-nowrap bg-red-600/20 text-red-300 border border-red-500/40">
              <span className="h-1.5 w-1.5 rounded-full bg-red-400 animate-pulse" />
              {auction.status}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5 space-y-5">
        {myTeam && (
          <section className="broadcast-panel-crimson rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <AvatarBadge
                  src={myTeam.logoUrl}
                  name={myTeam.shortCode}
                  colorHex={myTeam.colorHex}
                  size="md"
                />
                <div>
                  <h2 className="text-lg font-black text-white">{myTeam.name}</h2>
                  <p className="text-xs text-slate-300">Owner: {myTeam.ownerName || '—'}</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#070a10] border border-white/15 text-slate-200 tabular-nums">
                Squad {mySquad.length} / {auction.maxSquadSize}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#070a10]/85 border border-white/10 p-3">
                <div className="text-[11px] text-slate-400">
                  {activeCatCfg ? `${activeCatCfg.name} Purse` : 'Remaining Purse'}
                </div>
                <div className="text-base sm:text-lg font-black text-emerald-400 tabular-nums">
                  {formatCurrency(myDisplayedPurse, auction.currencyLabel)}
                </div>
              </div>
              <div className="rounded-xl bg-[#070a10]/85 border border-white/10 p-3">
                <div className="text-[11px] text-slate-400">Max Allowed Bid</div>
                <div className="text-base sm:text-lg font-black text-amber-300 tabular-nums">
                  {formatCurrency(myMaxBid, auction.currencyLabel)}
                </div>
              </div>
              <div className="rounded-xl bg-[#070a10]/85 border border-white/10 p-3">
                <div className="text-[11px] text-slate-400">Min Needed</div>
                <div className="text-base sm:text-lg font-black text-white tabular-nums">
                  {mySlotsNeeded} more
                </div>
              </div>
            </div>

            {auction.walletMode === 'category' && myTeam.categoryWallets && (
              <div className="flex flex-wrap gap-2 pt-1">
                {Object.entries(myTeam.categoryWallets).map(([cat, bal]) => (
                  <span
                    key={cat}
                    className="px-2.5 py-1 rounded-lg bg-[#070a10]/80 border border-white/10 text-xs text-slate-200 tabular-nums"
                  >
                    {cat}:{' '}
                    <strong className="text-emerald-400">
                      {formatCurrency(bal.remaining, auction.currencyLabel)}
                    </strong>
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Live on the Block */}
        <section className="broadcast-panel rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-red-400">
              <Gavel className="w-3.5 h-3.5" />
              Live on the Block
            </span>
            {state.hammerStatus !== 'idle' && (
              <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-white/10 text-slate-200">
                {state.hammerStatus}
              </span>
            )}
          </div>
          {!currentPlayer ? (
            state.hammerStatus === 'break' ? (
              <div className="flex items-center gap-3 text-amber-300 text-sm font-semibold py-1">
                <Coffee className="w-4 h-4 shrink-0" />
                <span>
                  {state.breakMessage || 'Dinner Break'} — Auction is currently paused and will
                  resume shortly.
                </span>
              </div>
            ) : (
              <p className="text-sm text-slate-400">Waiting for next player...</p>
            )
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <PlayerPortrait
                  src={resolvePhotoUrl(currentPlayer.photoUrl)}
                  name={currentPlayer.name}
                  size="sm"
                />
                <div>
                  <div className="font-bold text-white text-base">{currentPlayer.name}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <RoleBadge
                      role={currentPlayer.role}
                      secondaryRoles={currentPlayer.stats?.secondaryRoles}
                    />
                    <span className="text-xs text-slate-400">{currentPlayer.categorySet}</span>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl sm:text-3xl font-black text-emerald-400 tabular-nums">
                  {formatCurrency(state.currentBid, auction.currencyLabel)}
                </div>
                <div className="text-xs text-slate-300">
                  {leadingTeam ? `Leading: ${leadingTeam.name}` : 'Base Price'}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Owner views"
          className="flex gap-2 border-b border-white/10 pb-2 overflow-x-auto"
        >
          {myTeam && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'squad'}
              onClick={() => setActiveTab('squad')}
              className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                activeTab === 'squad'
                  ? 'bg-red-600 text-white'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              My Squad ({mySquad.length})
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'teams'}
            onClick={() => setActiveTab('teams')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
              activeTab === 'teams'
                ? 'bg-red-600 text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            All Teams &amp; Wallets ({teams.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'players'}
            onClick={() => setActiveTab('players')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
              activeTab === 'players'
                ? 'bg-red-600 text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Player Pool ({players.length})
          </button>
        </div>

        {/* Tab: My Squad */}
        {activeTab === 'squad' && myTeam && (
          <section className="space-y-3">
            {mySquad.length === 0 ? (
              <div className="broadcast-panel rounded-xl p-8 text-center text-sm text-slate-400">
                No players bought yet for {myTeam.name}.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {mySquad.map((p) => (
                  <div
                    key={p.id}
                    className="broadcast-panel rounded-xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarBadge src={p.photoUrl} name={p.name} size="sm" />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-white truncate">{p.name}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <RoleBadge
                            role={p.role}
                            secondaryRoles={p.stats?.secondaryRoles}
                          />
                          <span className="text-[11px] text-slate-400">{p.categorySet}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-sm font-extrabold text-emerald-400 tabular-nums shrink-0">
                      {formatCurrency(p.soldPrice ?? 0, auction.currencyLabel)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab: All Teams & Wallets */}
        {activeTab === 'teams' && (
          <section className="space-y-3">
            {teams.map((team) => {
              const squad = getTeamSquad(team.id);
              const maxBid = calculateMaxAllowedBid(
                team.remainingPurse,
                squad.length,
                auction.minSquadSize,
                auction.lowestBasePrice
              );
              const isExpanded = expandedTeamId === team.id;

              return (
                <div key={team.id} className="broadcast-panel rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedTeamId(isExpanded ? null : team.id)}
                    className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-white/5 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <AvatarBadge
                        src={team.logoUrl}
                        name={team.shortCode}
                        colorHex={team.colorHex}
                        size="md"
                      />
                      <div>
                        <div className="font-bold text-white flex items-center gap-2">
                          {team.name}
                          {myTeam?.id === team.id && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-red-600/25 text-red-300 border border-red-500/40">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">
                          Owner: {team.ownerName || '—'} • Squad {squad.length}/{auction.maxSquadSize}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-sm font-extrabold text-emerald-400 tabular-nums">
                          {formatCurrency(team.remainingPurse, auction.currencyLabel)}
                        </div>
                        <div className="text-[11px] text-amber-300 tabular-nums">
                          Max Bid: {formatCurrency(maxBid, auction.currencyLabel)}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-white/10 bg-[#070a10] p-4">
                      {squad.length === 0 ? (
                        <p className="text-xs text-slate-500">No players bought yet.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {squad.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center justify-between rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-semibold text-white truncate">{p.name}</span>
                                <RoleBadge
                                  role={p.role}
                                  secondaryRoles={p.stats?.secondaryRoles}
                                />
                              </div>
                              <span className="font-bold text-emerald-400 tabular-nums shrink-0">
                                {formatCurrency(p.soldPrice ?? 0, auction.currencyLabel)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Tab: Player Pool */}
        {activeTab === 'players' && (
          <section className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search player, role, or set..."
                  className="w-full rounded-lg bg-[#090d16] border border-white/10 pl-9 pr-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="rounded-lg bg-[#090d16] border border-white/10 px-3 py-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="pending">Upcoming</option>
                <option value="sold">Sold</option>
                <option value="unsold">Unsold</option>
              </select>
            </div>

            <div className="space-y-2">
              {filteredPlayers.map((p) => {
                const buyer = p.soldToTeamId ? teamMap.get(p.soldToTeamId) : null;
                return (
                  <div
                    key={p.id}
                    className="broadcast-panel rounded-xl p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarBadge src={p.photoUrl} name={p.name} size="sm" />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-white truncate">{p.name}</div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <RoleBadge
                            role={p.role}
                            secondaryRoles={p.stats?.secondaryRoles}
                          />
                          <span className="text-xs text-slate-400">{p.categorySet}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-xs">
                      {p.status === 'sold' && buyer ? (
                        <div>
                          <div className="font-bold text-emerald-400 tabular-nums">
                            SOLD • {formatCurrency(p.soldPrice ?? 0, auction.currencyLabel)}
                          </div>
                          <div className="text-slate-400">to {buyer.name}</div>
                        </div>
                      ) : (
                        <div>
                          <div className="font-semibold text-slate-200 uppercase">{p.status}</div>
                          <div className="text-slate-400 tabular-nums">
                            Base: {formatCurrency(p.basePrice, auction.currencyLabel)}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
