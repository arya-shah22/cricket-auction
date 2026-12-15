import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Gavel,
  Lock,
  Monitor,
  PlusCircle,
  ShieldCheck,
  Smartphone,
  Trash2,
  Trophy,
  Unlock,
  Users,
} from 'lucide-react';
import { SponsorsEditor } from '../components/SponsorsEditor';
import { DEFAULT_INCREMENT_RULES, formatScheduledAt } from '../engine/auctionMath';
import type { Auction } from '../engine/types';
import { auctionService } from '../services/auctionService';

const MASTER_PASSCODE =
  (import.meta.env.VITE_ORGANIZER_PASSCODE as string | undefined)?.trim() || 'admin1234';
const ORG_SESSION_KEY = 'cricbid_organizer_unlocked';

export function HomePage({ initialPrompt = false }: { initialPrompt?: boolean }) {
  const navigate = useNavigate();
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [organizerUnlocked, setOrganizerUnlocked] = useState<boolean>(
    () => typeof sessionStorage !== 'undefined' && sessionStorage.getItem(ORG_SESSION_KEY) === '1'
  );
  const [showPasscodeBox, setShowPasscodeBox] = useState<boolean>(initialPrompt);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('Season 1 • Live Player Auction');
  const [mainSponsors, setMainSponsors] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [currencyLabel, setCurrencyLabel] = useState('Pts');
  const [defaultPurse, setDefaultPurse] = useState(10000);
  const [minSquadSize, setMinSquadSize] = useState(11);
  const [maxSquadSize, setMaxSquadSize] = useState(15);
  const [adminPin, setAdminPin] = useState('1234');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    auctionService.listLocalAuctions().then(setAuctions).catch((e) => {
      setActionError(e instanceof Error ? e.message : 'Failed to load auctions');
    });
  }, []);

  const handleLaunchDemo = async () => {
    setActionError(null);
    try {
      const demo = await auctionService.ensureDemoAuction();
      navigate(`/admin/${demo.auction.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to launch demo auction');
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    setActionError(null);
    setUploadingLogo(true);
    try {
      const url = await auctionService.uploadMedia(file, 'logos');
      setLogoUrl(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Logo upload failed');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setActionError(null);
    setCreating(true);
    try {
      const created = await auctionService.createAuction({
        name,
        tagline,
        mainSponsors,
        scheduledAt,
        logoUrl,
        currencyLabel,
        defaultPurse: Number(defaultPurse),
        minSquadSize: Number(minSquadSize),
        maxSquadSize: Number(maxSquadSize),
        lowestBasePrice: 0,
        adminPin,
      });
      navigate(`/admin/${created.auction.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create auction');
    } finally {
      setCreating(false);
    }
  };

  const handleUnlockOrganizer = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcodeInput.trim() === MASTER_PASSCODE) {
      sessionStorage.setItem(ORG_SESSION_KEY, '1');
      setOrganizerUnlocked(true);
      setShowPasscodeBox(false);
      setPasscodeInput('');
      setPasscodeError('');
    } else {
      setPasscodeError('Incorrect Organizer Passcode');
    }
  };

  const handleLockOrganizer = () => {
    sessionStorage.removeItem(ORG_SESSION_KEY);
    setOrganizerUnlocked(false);
    setShowCreate(false);
  };

  return (
    <div className="min-h-screen broadcast-bg text-slate-100">
      <header className="border-b border-white/10 bg-[#070a10]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400">
              <Gavel className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight uppercase">CricBid Pro</h1>
              <p className="text-xs text-slate-400">
                Broadcast Cricket Auction Suite •{' '}
                {auctionService.isCloudMode() ? 'Supabase Cloud' : 'Local Realtime Mode'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {organizerUnlocked ? (
              <>
                <button
                  type="button"
                  onClick={handleLaunchDemo}
                  className="px-3.5 py-2 rounded-lg text-sm font-bold bg-white/5 hover:bg-white/10 border border-white/10 transition cursor-pointer"
                >
                  Launch Demo Auction
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreate((v) => !v)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer shadow-lg shadow-red-600/25"
                >
                  <PlusCircle className="w-4 h-4" />
                  New Auction
                </button>
                <button
                  type="button"
                  onClick={handleLockOrganizer}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowPasscodeBox((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5 text-amber-400" />
                Organizer Portal
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        {actionError && (
          <div className="rounded-xl border border-red-500/50 bg-red-500/15 px-4 py-3 text-sm text-red-200">
            {actionError}
          </div>
        )}
        {!organizerUnlocked && showPasscodeBox && (
          <section className="broadcast-panel-crimson rounded-2xl p-6 max-w-md mx-auto">
            <form onSubmit={handleUnlockOrganizer} className="space-y-4">
              <div className="flex items-center gap-2.5">
                <Lock className="w-5 h-5 text-red-400" />
                <div>
                  <h2 className="text-base font-bold text-white">Organizer Portal</h2>
                  <p className="text-xs text-slate-400">
                    Enter your Master Organizer Passcode to create or manage auctions.
                  </p>
                </div>
              </div>
              <input
                type="password"
                autoFocus
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Organizer Passcode"
                className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2.5 text-sm focus:border-red-500 focus:outline-none"
              />
              {passcodeError && <p className="text-xs text-red-400">{passcodeError}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs cursor-pointer"
                >
                  Unlock Organizer
                </button>
                <button
                  type="button"
                  onClick={() => setShowPasscodeBox(false)}
                  className="px-4 py-2 rounded-lg bg-white/5 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}
        <section className="broadcast-panel-crimson rounded-2xl p-6 sm:p-10">
          <div className="max-w-3xl space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-600/20 text-red-300 border border-red-500/40">
              <Trophy className="w-3.5 h-3.5" />
              Pro Stadium Broadcast Engine
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              Run IPL-Grade Cricket Auctions on Big Screens &amp; Mobile
            </h2>
            <p className="text-slate-300 text-base leading-relaxed">
              Control every bid, wallet, Excel player import, and hammer drop from your Organizer
              command center while projecting a clean broadcast stage and sharing live sublinks with
              Team Owners and Players.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="rounded-xl bg-[#070a10]/80 border border-white/10 p-3.5 flex items-start gap-3">
                <Monitor className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold">Big Screen (/screen)</div>
                  <div className="text-xs text-slate-400">Zero admin buttons for screen-share</div>
                </div>
              </div>
              <div className="rounded-xl bg-[#070a10]/80 border border-white/10 p-3.5 flex items-start gap-3">
                <Users className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold">Owner Sublinks (/watch)</div>
                  <div className="text-xs text-slate-400">Wallets, max bid &amp; all team squads</div>
                </div>
              </div>
              <div className="rounded-xl bg-[#070a10]/80 border border-white/10 p-3.5 flex items-start gap-3">
                <Smartphone className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold">Player Link (/live)</div>
                  <div className="text-xs text-slate-400">Read-only live bids feed for players</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {organizerUnlocked && showCreate && (
          <section className="broadcast-panel rounded-2xl p-6">
            <h3 className="text-xl font-bold mb-4">Create New Tournament Auction</h3>
            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Tournament Name *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Corporate Premier League"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Tagline</label>
                <input
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Main Sponsors (Optional)
                </label>
                <SponsorsEditor value={mainSponsors} onChange={setMainSponsors} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Auction Date &amp; Time (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm text-white [color-scheme:dark] focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Currency / Points Label
                </label>
                <input
                  value={currencyLabel}
                  onChange={(e) => setCurrencyLabel(e.target.value)}
                  placeholder="Pts or ₹"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Default Team Purse
                </label>
                <input
                  type="number"
                  min={1}
                  value={defaultPurse}
                  onChange={(e) => setDefaultPurse(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Min Squad
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={minSquadSize}
                    onChange={(e) => setMinSquadSize(Number(e.target.value))}
                    className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Max Squad
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={maxSquadSize}
                    onChange={(e) => setMaxSquadSize(Number(e.target.value))}
                    className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Organizer Admin PIN
                </label>
                <input
                  required
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Tournament Logo (Optional)
                  {uploadingLogo && <span className="ml-2 text-amber-300">Uploading...</span>}
                </label>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingLogo}
                  onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
                  className="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-red-600 file:text-white disabled:opacity-50"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={creating || uploadingLogo}
                  className="w-full py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-sm transition cursor-pointer disabled:opacity-50"
                >
                  {creating ? 'Creating...' : uploadingLogo ? 'Uploading Logo...' : 'Create & Open Admin Console'}
                </button>
              </div>
            </form>
            <p className="mt-3 text-xs text-slate-400">
              Default increment tiers:{' '}
              {DEFAULT_INCREMENT_RULES.map((t) =>
                t.upTo ? `< ${t.upTo}: +${t.increment}` : `Above: +${t.increment}`
              ).join(' • ')}
            </p>
          </section>
        )}

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold">
              {organizerUnlocked ? 'Your Auctions' : 'Live Auctions'}
            </h3>
            <span className="text-xs text-slate-400">{auctions.length} available</span>
          </div>
          {auctions.length === 0 ? (
            <div className="broadcast-panel rounded-xl p-8 text-center text-slate-400 text-sm">
              {organizerUnlocked ? (
                <>
                  No auctions yet. Click <strong>New Auction</strong> or{' '}
                  <strong>Launch Demo Auction</strong> to get started.
                </>
              ) : (
                'No live auctions available right now.'
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {auctions.map((a) => (
                <div
                  key={a.id}
                  className="broadcast-panel rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-base text-white">{a.name}</h4>
                      <p className="text-xs text-slate-400 mt-0.5">{a.tagline}</p>
                      {a.scheduledAt && (
                        <p className="text-[11px] text-amber-300 font-semibold mt-0.5">
                          {formatScheduledAt(a.scheduledAt)}
                        </p>
                      )}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-red-600/20 text-red-300 border border-red-500/40">
                      {a.status === 'draft' ? 'Upcoming' : a.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {organizerUnlocked && (
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/${a.id}`)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Admin
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate(`/screen/${a.id}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      Big Screen
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/watch/${a.id}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Owner / Watch
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/live/${a.id}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      Player Live Bids
                    </button>
                    {organizerUnlocked && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Delete "${a.name}"? This cannot be undone.`)) return;
                          try {
                            await auctionService.deleteAuction(a.id);
                            setAuctions((prev) => prev.filter((item) => item.id !== a.id));
                          } catch (err) {
                            setActionError(
                              err instanceof Error ? err.message : 'Failed to delete auction'
                            );
                          }
                        }}
                        className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 cursor-pointer"
                        aria-label={`Delete ${a.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
