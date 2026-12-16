import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Camera,
  Check,
  Coffee,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Gavel,
  Lock,
  Monitor,
  OctagonX,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  SkipForward,
  Smartphone,
  Trash2,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { AvatarBadge } from '../components/AvatarBadge';
import { CountdownBadge } from '../components/CountdownBadge';
import { PlayerPhotoPicker } from '../components/PlayerPhotoPicker';
import { PlayerPortrait } from '../components/PlayerPortrait';
import { PlayerPreviewModal } from '../components/PlayerPreviewModal';
import { RoleBadge } from '../components/RoleBadge';
import { RoleMultiSelect } from '../components/RoleMultiSelect';
import { ShareLinkButton } from '../components/ShareLinkButton';
import { SponsorsEditor } from '../components/SponsorsEditor';
import {
  PRESET_BID_JUMPS,
  buildTeamShareText,
  canTeamBid,
  findCategoryConfig,
  formatCurrency,
  formatPlayerRoles,
  formatScheduledAt,
  getNextBidAmount,
  getPlayerRoles,
  playerHasRole,
} from '../engine/auctionMath';
import type { ExcelParseResult } from '../engine/excelUtils';
import type {
  AuctionBundle,
  CategoryConfig,
  Player,
  PlayerRole,
  PlayerStats,
  WalletMode,
} from '../engine/types';
import { useAuctionBundle } from '../hooks/useAuctionBundle';
import { auctionService } from '../services/auctionService';
import { SOUND_CATALOG, playSound, unlockAudio } from '../utils/soundEffects';

type AdminTab = 'live' | 'teams' | 'players' | 'settings';
type BottomPanelTab = 'all' | 'sold' | 'unsold' | 'bids';

export function AdminPage() {
  const { auctionId } = useParams<{ auctionId: string }>();
  const { bundle, setBundle, loading, error } = useAuctionBundle(auctionId);

  const adminPinStorageKey = auctionId ? `cricbid_admin_pin_${auctionId}` : null;
  const adminTabStorageKey = auctionId ? `cricbid_admin_tab_${auctionId}` : null;

  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [tab, setTab] = useState<AdminTab>(() => {
    try {
      if (typeof sessionStorage !== 'undefined' && adminTabStorageKey) {
        const saved = sessionStorage.getItem(adminTabStorageKey);
        if (saved === 'live' || saved === 'teams' || saved === 'players' || saved === 'settings') {
          return saved;
        }
      }
    } catch {
      // ignore storage access blocks
    }
    return 'live';
  });
  const [bottomTab, setBottomTab] = useState<BottomPanelTab>('all');
  const [toast, setToast] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Inventory filters
  const [invSearch, setInvSearch] = useState('');
  const [invRole, setInvRole] = useState<string>('ALL');
  const [invGrade, setInvGrade] = useState<string>('ALL');
  const [playersSearch, setPlayersSearch] = useState('');

  // Custom bid & per-player jump override
  const [customBidTeamId, setCustomBidTeamId] = useState<string>('');
  const [customBidAmount, setCustomBidAmount] = useState<string>('');
  const [jumpAmount, setJumpAmount] = useState<number | null>(null);
  const [jumpInput, setJumpInput] = useState<string>('');

  // Team form state
  const [teamName, setTeamName] = useState('');
  const [teamCode, setTeamCode] = useState('');
  const [teamOwner, setTeamOwner] = useState('');
  const [teamTshirtColor, setTeamTshirtColor] = useState('');
  const [teamColor, setTeamColor] = useState('#ef4444');
  const [teamPurse, setTeamPurse] = useState<string>('');
  const [teamLogoUrl, setTeamLogoUrl] = useState<string | null>(null);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editTName, setEditTName] = useState('');
  const [editTCode, setEditTCode] = useState('');
  const [editTOwner, setEditTOwner] = useState('');
  const [editTTshirtColor, setEditTTshirtColor] = useState('');
  const [editTColor, setEditTColor] = useState('#ef4444');
  const [editTLogoUrl, setEditTLogoUrl] = useState<string | null>(null);

  // Wallet adjustment state
  const [walletTeamId, setWalletTeamId] = useState<string | null>(null);
  const [walletDelta, setWalletDelta] = useState<number>(500);
  const [walletReason, setWalletReason] = useState('Bonus purse top-up');

  // Player manual add + Excel preview
  const [pName, setPName] = useState('');
  const [pRoles, setPRoles] = useState<PlayerRole[]>(['Batsman']);
  const [pSet, setPSet] = useState('Gold');
  const [pVillage, setPVillage] = useState('');
  const [pAge, setPAge] = useState('');
  const [pMobile, setPMobile] = useState('');
  const [pFormNo, setPFormNo] = useState('');
  const [pPhotoUrl, setPPhotoUrl] = useState<string | null>(null);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editPName, setEditPName] = useState('');
  const [editPRoles, setEditPRoles] = useState<PlayerRole[]>(['Batsman']);
  const [editPSet, setEditPSet] = useState('');
  const [editPVillage, setEditPVillage] = useState('');
  const [editPAge, setEditPAge] = useState('');
  const [editPMobile, setEditPMobile] = useState('');
  const [editPFormNo, setEditPFormNo] = useState('');
  const [editPPhotoUrl, setEditPPhotoUrl] = useState<string | null>(null);
  const [previewPlayer, setPreviewPlayer] = useState<Player | null>(null);
  const [excelPreview, setExcelPreview] = useState<ExcelParseResult | null>(null);

  // Accelerated round
  const [accelDiscount, setAccelDiscount] = useState(0);

  // Category & Wallet Mode editor state
  const [editWalletMode, setEditWalletMode] = useState<WalletMode | null>(null);
  const [editRollover, setEditRollover] = useState<boolean | null>(null);
  const [editCatConfigs, setEditCatConfigs] = useState<CategoryConfig[] | null>(null);
  const [walletCatTarget, setWalletCatTarget] = useState<string>('');
  const [editMainSponsors, setEditMainSponsors] = useState<string | null>(null);
  const [editScheduledAt, setEditScheduledAt] = useState<string | null>(null);
  const [editMinSquad, setEditMinSquad] = useState<string | null>(null);
  const [editMaxSquad, setEditMaxSquad] = useState<string | null>(null);
  const [editDefaultPurse, setEditDefaultPurse] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  const handleMediaUpload = async (
    fieldKey: string,
    file: File | undefined,
    folder: string,
    onUploaded: (url: string) => void | Promise<void>
  ) => {
    if (!file) return;
    setUploadingField(fieldKey);
    try {
      const url = await auctionService.uploadMedia(file, folder);
      await onUploaded(url);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingField((cur) => (cur === fieldKey ? null : cur));
    }
  };

  const bundleRef = useRef<AuctionBundle | null>(bundle);
  bundleRef.current = bundle;
  const actionQueueRef = useRef<Promise<void>>(Promise.resolve());
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const copyLink = async (key: string, path: string) => {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      notify('Link copied to clipboard');
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      notify(url);
    }
  };

  const squadCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (!bundle) return map;
    for (const p of bundle.players) {
      if (p.status === 'sold' && p.soldToTeamId) {
        map.set(p.soldToTeamId, (map.get(p.soldToTeamId) ?? 0) + 1);
      }
    }
    return map;
  }, [bundle]);

  const orderedCategories = useMemo(() => {
    if (!bundle) return [];
    const fromConfig = (bundle.auction.categoryConfigs ?? []).map((c) => c.name);
    const fromPlayers = Array.from(new Set(bundle.players.map((p) => p.categorySet)));
    const combined = [...fromConfig];
    for (const c of fromPlayers) {
      if (!combined.some((x) => x.toLowerCase() === c.toLowerCase())) {
        combined.push(c);
      }
    }
    return combined;
  }, [bundle]);

  const activeCategory = bundle?.state.activeCategory ?? null;
  const activePlayerId = bundle?.state.currentPlayerId ?? null;

  useEffect(() => {
    setInvGrade(activeCategory ?? 'ALL');
  }, [activeCategory]);

  // Reset per-player jump amount whenever moving to a new player or clearing the block
  useEffect(() => {
    setJumpAmount(null);
    setJumpInput('');
  }, [activePlayerId]);

  useEffect(() => {
    try {
      if (typeof sessionStorage !== 'undefined' && adminTabStorageKey) {
        sessionStorage.setItem(adminTabStorageKey, tab);
      }
    } catch {
      // ignore
    }
  }, [adminTabStorageKey, tab]);

  if (loading) {
    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center text-slate-300">
        Loading Organizer Command Center...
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

  let storedAdminPin: string | null = null;
  try {
    if (typeof sessionStorage !== 'undefined' && adminPinStorageKey) {
      storedAdminPin = sessionStorage.getItem(adminPinStorageKey);
    }
  } catch {
    storedAdminPin = null;
  }

  const isSessionUnlocked = unlocked || storedAdminPin === auction.adminPin;

  if (!isSessionUnlocked) {
    const handleUnlock = (e: React.FormEvent) => {
      e.preventDefault();
      if (pinInput.trim() === auction.adminPin) {
        try {
          if (typeof sessionStorage !== 'undefined' && adminPinStorageKey) {
            sessionStorage.setItem(adminPinStorageKey, auction.adminPin);
          }
        } catch {
          // ignore
        }
        setUnlocked(true);
        setPinError('');
      } else {
        setPinError('Incorrect Admin PIN');
      }
    };

    return (
      <div className="min-h-screen broadcast-bg flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm broadcast-panel-crimson rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Organizer Admin Lock</h1>
              <p className="text-xs text-slate-400 truncate">{auction.name}</p>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Enter Admin PIN (Demo default: 1234)
            </label>
            <input
              type="password"
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="PIN"
              className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2.5 text-sm focus:border-red-500 focus:outline-none"
            />
            {pinError && <p className="text-xs text-red-400 mt-1">{pinError}</p>}
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-sm cursor-pointer transition"
          >
            Unlock Console
          </button>
        </form>
      </div>
    );
  }

  const currentPlayer = players.find((p) => p.id === state.currentPlayerId) ?? null;
  const leadingTeam = teams.find((t) => t.id === state.leadingTeamId) ?? null;
  const pendingPlayers = players.filter((p) => p.status === 'pending');
  const soldPlayers = players.filter((p) => p.status === 'sold');
  const unsoldPlayers = players.filter((p) => p.status === 'unsold');

  const totalSpent = soldPlayers.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);
  const avgSold = soldPlayers.length > 0 ? Math.round(totalSpent / soldPlayers.length) : 0;
  const progressPct =
    players.length > 0
      ? Math.round(((soldPlayers.length + unsoldPlayers.length) / players.length) * 100)
      : 0;

  const activeCatPending = activeCategory
    ? pendingPlayers.filter(
        (p) => p.categorySet.trim().toLowerCase() === activeCategory.trim().toLowerCase()
      )
    : pendingPlayers;
  const activeCatUnsold = activeCategory
    ? unsoldPlayers.filter(
        (p) => p.categorySet.trim().toLowerCase() === activeCategory.trim().toLowerCase()
      )
    : unsoldPlayers;

  const activeCatIndex = activeCategory
    ? orderedCategories.findIndex(
        (c) => c.toLowerCase() === activeCategory.toLowerCase()
      )
    : -1;
  const nextCategoryName =
    activeCatIndex >= 0 && activeCatIndex + 1 < orderedCategories.length
      ? orderedCategories[activeCatIndex + 1]
      : null;

  const filteredInventory = pendingPlayers.filter((p) => {
    const matchQ =
      !invSearch.trim() ||
      p.name.toLowerCase().includes(invSearch.toLowerCase()) ||
      formatPlayerRoles(p).toLowerCase().includes(invSearch.toLowerCase());
    const matchRole = invRole === 'ALL' || playerHasRole(p, invRole);
    const effectiveGrade = invGrade !== 'ALL' ? invGrade : activeCategory ?? 'ALL';
    const matchGrade =
      effectiveGrade === 'ALL' ||
      p.categorySet.trim().toLowerCase() === effectiveGrade.trim().toLowerCase();
    return matchQ && matchRole && matchGrade;
  });

  const nextBid = currentPlayer
    ? getNextBidAmount(
        state.currentBid,
        currentPlayer.basePrice,
        state.leadingTeamId !== null,
        auction.incrementRules,
        jumpAmount
      )
    : 0;

  const currentPlayerBids = currentPlayer
    ? bidsLog.filter((b) => b.playerId === currentPlayer.id)
    : [];

  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const applyOptimisticBundle = (next: AuctionBundle) => {
    bundleRef.current = next;
    setBundle(next);
  };

  const handleAction = async (
    fn: (
      latest: AuctionBundle | undefined,
      applyOpt: (b: AuctionBundle) => void
    ) => Promise<AuctionBundle | unknown>,
    successMsg?: string,
    lockKey?: string
  ) => {
    if (lockKey && inFlightKeysRef.current.has(lockKey)) {
      return;
    }
    if (lockKey) {
      inFlightKeysRef.current.add(lockKey);
    }

    const run = actionQueueRef.current.then(async () => {
      const prevBundle = bundleRef.current ?? undefined;
      try {
        const result = await fn(prevBundle, applyOptimisticBundle);
        if (result && typeof result === 'object' && 'auction' in result && 'state' in result) {
          applyOptimisticBundle(result as AuctionBundle);
        }
        if (successMsg) notify(successMsg);
      } catch (err) {
        if (prevBundle) {
          applyOptimisticBundle(prevBundle);
          auctionService.broadcastSnapshot(prevBundle);
        }
        notify(err instanceof Error ? err.message : 'Action failed');
      } finally {
        if (lockKey) {
          inFlightKeysRef.current.delete(lockKey);
        }
      }
    });

    actionQueueRef.current = run.catch(() => {});
    return run;
  };

  const handleCustomBidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tid = customBidTeamId || teams[0]?.id;
    const amt = Number(customBidAmount);
    if (!tid || !Number.isFinite(amt) || amt <= 0) return;
    await handleAction(
      (latest, applyOpt) =>
        auctionService.placeBid(auction.id, tid, amt, latest, applyOpt),
      `Custom bid ${formatCurrency(amt, auction.currencyLabel)} placed`,
      'custom-bid'
    );
    setCustomBidAmount('');
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    await handleAction(
      () =>
        auctionService.upsertTeam(auction.id, {
          name: teamName,
          shortCode: teamCode || teamName.slice(0, 3).toUpperCase(),
          ownerName: teamOwner,
          tshirtColor: teamTshirtColor,
          colorHex: teamColor,
          logoUrl: teamLogoUrl,
          initialPurse: teamPurse ? Number(teamPurse) : auction.defaultPurse,
        }),
      'Team added',
      'add-team'
    );
    setTeamName('');
    setTeamCode('');
    setTeamOwner('');
    setTeamTshirtColor('');
    setTeamPurse('');
    setTeamLogoUrl(null);
  };

  const handleExcelFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { parsePlayerExcelFile } = await import('../engine/excelUtils');
      const res = await parsePlayerExcelFile(file);
      setExcelPreview(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to parse Excel file');
    }
  };

  const handleExportAuction = async () => {
    try {
      const { exportAuctionToExcel } = await import('../engine/excelUtils');
      exportAuctionToExcel(auction, teams, players);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to export Excel');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const { downloadPlayerTemplate } = await import('../engine/excelUtils');
      downloadPlayerTemplate();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate template');
    }
  };

  const handleConfirmExcelImport = async () => {
    if (!excelPreview || excelPreview.validPlayers.length === 0) return;
    await handleAction(
      () => auctionService.importPlayers(auction.id, excelPreview.validPlayers),
      `Imported ${excelPreview.validPlayers.length} players`,
      'confirm-excel-import'
    );
    setExcelPreview(null);
  };

  const buildUpdatedPlayerStats = (
    baseStats: PlayerStats,
    fields: {
      village: string;
      age: string;
      mobile: string;
      formNo: string;
      secondaryRoles?: PlayerRole[];
    }
  ): PlayerStats => {
    const nextStats = { ...baseStats };
    const village = fields.village.trim();
    const mobile = fields.mobile.trim();
    const ageNum = fields.age.trim() ? Number(fields.age.trim()) : undefined;
    const formNum = fields.formNo.trim() ? Number(fields.formNo.trim()) : undefined;

    if (fields.secondaryRoles && fields.secondaryRoles.length > 0) {
      nextStats.secondaryRoles = fields.secondaryRoles;
    } else {
      delete nextStats.secondaryRoles;
    }

    if (village) nextStats.villageName = village;
    else delete nextStats.villageName;

    if (mobile) nextStats.mobileNo = mobile;
    else delete nextStats.mobileNo;

    if (ageNum !== undefined && Number.isFinite(ageNum) && ageNum > 0) nextStats.age = ageNum;
    else delete nextStats.age;

    if (formNum !== undefined && Number.isFinite(formNum) && formNum > 0) nextStats.formNo = formNum;
    else delete nextStats.formNo;

    return nextStats;
  };

  const handleAddPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    const primaryRole = pRoles[0] ?? 'Batsman';
    const secondaryRoles = pRoles.slice(1);
    const groupBase = findCategoryConfig(auction, pSet)?.lowestBasePrice ?? 0;
    await handleAction(
      () =>
        auctionService.upsertPlayer(auction.id, {
          name: pName,
          role: primaryRole,
          categorySet: pSet,
          basePrice: groupBase,
          photoUrl: pPhotoUrl,
          stats: buildUpdatedPlayerStats({}, {
            village: pVillage,
            age: pAge,
            mobile: pMobile,
            formNo: pFormNo,
            secondaryRoles,
          }),
        }),
      'Player added',
      'add-player'
    );
    setPName('');
    setPRoles(['Batsman']);
    setPVillage('');
    setPAge('');
    setPMobile('');
    setPFormNo('');
    setPPhotoUrl(null);
  };

  return (
    <div className="min-h-screen broadcast-bg text-slate-100 pb-10">
      {/* Top Broadcast Navigation Bar */}
      <header className="border-b border-white/10 bg-[#070a10]/90 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AvatarBadge src={auction.logoUrl} name={auction.name} colorHex="#ef4444" size="sm" />
            <div>
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white uppercase">
                {auction.name}
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-400 truncate max-w-lg">
                {auction.tagline || 'Organizer Console'}
                {auction.scheduledAt ? ` • ${formatScheduledAt(auction.scheduledAt)}` : ''}
                {auction.mainSponsors ? ` • Sponsors: ${auction.mainSponsors}` : ''}
              </p>
            </div>
          </div>

          <nav aria-label="Admin sections" className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                ['live', 'Live Auction', Gavel],
                ['teams', `Teams (${teams.length})`, Wallet],
                ['players', `Players (${players.length})`, Users],
                ['settings', 'Settings & Links', Settings],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                  tab === id
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/25'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {auction.status === 'draft' ? 'Upcoming' : auction.status}
            </span>
            {auction.status !== 'draft' && auction.status !== 'completed' && (
              <button
                type="button"
                onClick={() =>
                  handleAction(
                    (latest, applyOpt) =>
                      auctionService.setUpcomingPromoMode(auction.id, latest, applyOpt),
                    'Upcoming Promo Ad is now playing on Big Screen & Player Links',
                    'promo-mode'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run Promo Ad
              </button>
            )}
            <Link
              to={`/screen/${auction.id}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10"
            >
              <Monitor className="w-3.5 h-3.5 text-red-400" />
              Big Screen
            </Link>
            <Link
              to={`/live/${auction.id}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10"
            >
              <Smartphone className="w-3.5 h-3.5 text-amber-400" />
              Player Bids
            </Link>
            <button
              type="button"
              onClick={() => void handleExportAuction()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export
            </button>
            {auction.status !== 'completed' && (
              <button
                type="button"
                onClick={() => {
                  if (
                    !window.confirm(
                      'End this auction? Big Screen and Player Live links will expire.'
                    )
                  ) {
                    return;
                  }
                  handleAction(
                    (latest, applyOpt) =>
                      auctionService.endAuction(auction.id, latest, applyOpt),
                    'Auction ended • Live links expired',
                    'end-auction'
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600/20 border border-red-500/40 text-red-300 hover:bg-red-600 hover:text-white cursor-pointer transition"
              >
                <OctagonX className="w-3.5 h-3.5" />
                End Auction
              </button>
            )}
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl bg-red-600 text-white font-bold text-xs px-4 py-2.5 shadow-2xl border border-red-400/40">
          {toast}
        </div>
      )}

      <main className="max-w-[1440px] mx-auto px-4 pt-4 space-y-4">
        {/* Top KPI / Auction Progress Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          <div className="col-span-2 sm:col-span-4 lg:col-span-2 broadcast-panel rounded-xl p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200">Auction Progress</span>
              <span className="text-slate-400 tabular-nums">
                {soldPlayers.length + unsoldPlayers.length} / {players.length} ({progressPct}%)
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-red-600 to-red-400 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="broadcast-panel rounded-xl p-3 flex items-center gap-2.5">
            <Users className="w-4 h-4 text-slate-400 shrink-0" />
            <div>
              <div className="text-base font-black text-white tabular-nums">{teams.length}</div>
              <div className="text-[10px] text-slate-400 uppercase">Teams</div>
            </div>
          </div>
          <div className="broadcast-panel rounded-xl p-3 flex items-center gap-2.5">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="text-base font-black text-white tabular-nums">{players.length}</div>
              <div className="text-[10px] text-slate-400 uppercase">Total Players</div>
            </div>
          </div>
          <div className="broadcast-panel rounded-xl p-3 flex items-center gap-2.5">
            <Gavel className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-base font-black text-emerald-400 tabular-nums">
                {soldPlayers.length}
              </div>
              <div className="text-[10px] text-slate-400 uppercase">Sold</div>
            </div>
          </div>
          <div className="broadcast-panel rounded-xl p-3 flex items-center gap-2.5">
            <TrendingUp className="w-4 h-4 text-red-400 shrink-0" />
            <div>
              <div className="text-base font-black text-white tabular-nums">
                {formatCurrency(totalSpent, auction.currencyLabel)}
              </div>
              <div className="text-[10px] text-slate-400 uppercase">Total Spent</div>
            </div>
          </div>
          <div className="broadcast-panel rounded-xl p-3 flex items-center gap-2.5">
            <BarChart3 className="w-4 h-4 text-sky-400 shrink-0" />
            <div>
              <div className="text-base font-black text-white tabular-nums">
                {formatCurrency(avgSold, auction.currencyLabel)}
              </div>
              <div className="text-[10px] text-slate-400 uppercase">Avg. Sold</div>
            </div>
          </div>
        </section>

        {/* TAB 1: 3-COLUMN LIVE AUCTION COMMAND CENTER */}
        {tab === 'live' && (
          <div className="space-y-4">
            {/* Sequential Category Flow Bar */}
            {orderedCategories.length > 0 && (
              <div className="broadcast-panel rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                    Category Queue:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleAction(
                        (latest, applyOpt) =>
                          auctionService.setActiveCategory(auction.id, null, latest, applyOpt),
                        undefined,
                        'cat-all'
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      !activeCategory
                        ? 'bg-red-600 text-white'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    All ({pendingPlayers.length})
                  </button>
                  {orderedCategories.map((cat) => {
                    const catPendingCount = pendingPlayers.filter(
                      (p) => p.categorySet.trim().toLowerCase() === cat.toLowerCase()
                    ).length;
                    const isActive =
                      activeCategory?.toLowerCase() === cat.toLowerCase();
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          handleAction(
                            (latest, applyOpt) =>
                              auctionService.setActiveCategory(auction.id, cat, latest, applyOpt),
                            undefined,
                            `cat-${cat}`
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer tabular-nums ${
                          isActive
                            ? 'bg-red-600 text-white'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {cat} ({catPendingCount})
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] font-semibold text-amber-300">
                  Wallet Mode:{' '}
                  {auction.walletMode === 'category' ? 'Category-Wise' : 'Shared Purse'}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT SIDEBAR: Player Inventory */}
            <aside className="lg:col-span-3 broadcast-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Player Inventory</h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600/20 text-red-300 border border-red-500/30 tabular-nums">
                  {filteredInventory.length} Remaining
                </span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Search player, role..."
                  className="w-full rounded-lg bg-[#070a10] border border-white/10 pl-8 pr-3 py-1.5 text-xs focus:border-red-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value)}
                  className="rounded-lg bg-[#070a10] border border-white/10 px-2 py-1.5 text-[11px]"
                >
                  <option value="ALL">All Roles</option>
                  <option value="Batsman">Batsman</option>
                  <option value="Bowler">Bowler</option>
                  <option value="All-Rounder">All-Rounder</option>
                  <option value="Wicketkeeper">Wicketkeeper</option>
                </select>
                <select
                  value={invGrade}
                  onChange={(e) => setInvGrade(e.target.value)}
                  className="rounded-lg bg-[#070a10] border border-white/10 px-2 py-1.5 text-[11px]"
                >
                  <option value="ALL">All Grades</option>
                  {Array.from(new Set(players.map((p) => p.categorySet))).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
                {filteredInventory.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">No matching players.</p>
                ) : (
                  filteredInventory.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl bg-[#090d16] border border-white/8 p-2.5 flex items-center justify-between gap-2 hover:border-red-500/40 transition"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {formatPlayerRoles(p)} • {p.categorySet} •{' '}
                          <span className="text-amber-300 tabular-nums">
                            {formatCurrency(p.basePrice, auction.currencyLabel)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleAction(
                            (latest, applyOpt) =>
                              auctionService.bringPlayerToBlock(auction.id, p.id, latest, applyOpt),
                            undefined,
                            `bring-${p.id}`
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 text-[11px] font-bold cursor-pointer transition shrink-0"
                      >
                        Call
                      </button>
                    </div>
                  ))
                )}
              </div>
            </aside>

            {/* CENTER STAGE: Live Auction + Team Bids + Comparison & Radar */}
            <section className="lg:col-span-6 space-y-4">
              {/* Active Player & Bidding Card */}
              <div className="broadcast-panel-crimson rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-extrabold uppercase tracking-wider">
                      <Gavel className="w-3.5 h-3.5" />
                      Live Auction
                    </span>
                    {currentPlayer && (
                      <span className="text-xs text-slate-300">
                        Current Player • {currentPlayer.categorySet}
                      </span>
                    )}
                  </div>
                  <CountdownBadge timerEndsAt={state.timerEndsAt} />
                </div>

                {!currentPlayer ? (
                  <div className="py-8 text-center space-y-4">
                    {auction.status === 'completed' ? (
                      <>
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-600/20 border border-red-500/40 text-red-300 text-xs font-extrabold uppercase tracking-wider">
                          <OctagonX className="w-4 h-4" />
                          Auction Completed
                        </div>
                        <p className="text-sm text-slate-300">
                          This auction has ended. All shared broadcast, live stream, and owner/squad
                          tracker links are now expired.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => void handleExportAuction()}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                            Export Final Results (.xlsx)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                (latest, applyOpt) =>
                                  auctionService.reopenAuction(auction.id, latest, applyOpt),
                                'Auction reopened',
                                'reopen-auction'
                              )
                            }
                            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs cursor-pointer"
                          >
                            Reopen Auction
                          </button>
                        </div>
                      </>
                    ) : state.hammerStatus === 'break' ? (
                      <>
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
                          <Coffee className="w-4 h-4" />
                          {state.breakMessage || 'Dinner Break'} Active
                        </div>
                        <p className="text-sm text-slate-300">
                          Auction is paused. All screens are showing the Dinner Break notice.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                (latest, applyOpt) =>
                                  auctionService.endBreak(auction.id, latest, applyOpt),
                                'Break ended • Auction live',
                                'end-break'
                              )
                            }
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs cursor-pointer"
                          >
                            Resume Auction
                          </button>
                          <button
                            type="button"
                            disabled={pendingPlayers.length === 0}
                            onClick={() =>
                              handleAction(
                                (latest, applyOpt) =>
                                  auctionService.bringPlayerToBlock(
                                    auction.id,
                                    undefined,
                                    latest,
                                    applyOpt
                                  ),
                                undefined,
                                'bring-next'
                              )
                            }
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs cursor-pointer disabled:opacity-40"
                          >
                            <Play className="w-4 h-4" />
                            Bring Next Player ({pendingPlayers.length} left)
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        {activeCategory && activeCatPending.length === 0 ? (
                          <div className="space-y-3">
                            <div className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-extrabold uppercase">
                              {activeCategory} Complete!
                            </div>
                            <p className="text-sm text-slate-300">
                              All players in <strong>{activeCategory}</strong> have been auctioned.
                            </p>
                            <div className="flex flex-wrap items-center justify-center gap-2.5">
                              {nextCategoryName && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAction(
                                      (latest, applyOpt) =>
                                        auctionService.advanceToNextCategory(
                                          auction.id,
                                          nextCategoryName,
                                          latest,
                                          applyOpt
                                        ),
                                      `Moved to ${nextCategoryName}`,
                                      'advance-cat'
                                    )
                                  }
                                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs cursor-pointer"
                                >
                                  <Play className="w-4 h-4" />
                                  Start Next Category: {nextCategoryName}
                                </button>
                              )}
                              {activeCatUnsold.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAction(
                                      () =>
                                        auctionService.queueAcceleratedRound(
                                          auction.id,
                                          activeCatUnsold.map((u) => u.id),
                                          0
                                        ),
                                      `Re-queued ${activeCatUnsold.length} unsold in ${activeCategory}`
                                    )
                                  }
                                  className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold text-xs cursor-pointer"
                                >
                                  Re-auction Unsold ({activeCatUnsold.length})
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  handleAction(
                                    (latest, applyOpt) =>
                                      auctionService.startBreak(
                                        auction.id,
                                        'Dinner Break',
                                        latest,
                                        applyOpt
                                      ),
                                    'Dinner Break started',
                                    'start-break'
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-slate-200 font-bold text-xs cursor-pointer"
                              >
                                <Coffee className="w-4 h-4" />
                                Dinner Break
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {auction.status === 'draft' && (
                              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
                                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                                Upcoming Promo Ad Playing on Big Screen &amp; Player Links
                              </div>
                            )}
                            <p className="text-sm text-slate-300">
                              No player on the block. {activeCatPending.length} pending players
                              {activeCategory ? ` in ${activeCategory}` : ''} remaining.
                            </p>
                            <div className="flex flex-wrap items-center justify-center gap-2.5">
                              <button
                                type="button"
                                disabled={activeCatPending.length === 0}
                                onClick={() =>
                                  handleAction(
                                    (latest, applyOpt) =>
                                      auctionService.bringPlayerToBlock(
                                        auction.id,
                                        undefined,
                                        latest,
                                        applyOpt
                                      ),
                                    undefined,
                                    'bring-next'
                                  )
                                }
                                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-sm cursor-pointer disabled:opacity-40 shadow-lg shadow-red-600/30"
                              >
                                <Play className="w-4 h-4" />
                                Bring Next Player to Block
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleAction(
                                    (latest, applyOpt) =>
                                      auctionService.startBreak(
                                        auction.id,
                                        'Dinner Break',
                                        latest,
                                        applyOpt
                                      ),
                                    'Dinner Break started',
                                    'start-break'
                                  )
                                }
                                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 font-bold text-sm cursor-pointer"
                              >
                                <Coffee className="w-4 h-4" />
                                Dinner Break
                              </button>
                            </div>
                          </>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Player Row + Current Bid */}
                    <div className="flex flex-col sm:flex-row items-center sm:items-stretch justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <PlayerPortrait src={currentPlayer.photoUrl} name={currentPlayer.name} size="md" />
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <RoleBadge
                              role={currentPlayer.role}
                              secondaryRoles={currentPlayer.stats?.secondaryRoles}
                            />
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              {currentPlayer.categorySet}
                            </span>
                          </div>
                          <h2 className="text-xl sm:text-2xl font-black text-white">
                            {currentPlayer.name}
                          </h2>
                          <p className="text-xs text-slate-400">
                            Base Price:{' '}
                            <strong className="text-amber-300 tabular-nums">
                              {formatCurrency(currentPlayer.basePrice, auction.currencyLabel)}
                            </strong>
                            {currentPlayer.stats?.villageName && (
                              <> • {currentPlayer.stats.villageName}</>
                            )}
                            {currentPlayer.stats?.age !== undefined && (
                              <> • Age {currentPlayer.stats.age}</>
                            )}
                            {currentPlayer.stats?.formNo !== undefined && (
                              <> • Form #{currentPlayer.stats.formNo}</>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="w-full sm:w-44 rounded-xl bg-[#070a10]/90 border border-white/10 p-3.5 flex flex-col justify-center text-center">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {state.leadingTeamId ? 'Current Bid' : 'Base Bid'}
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-emerald-400 tabular-nums mt-1">
                          {formatCurrency(state.currentBid, auction.currencyLabel)}
                        </div>
                        <div className="text-[11px] text-slate-300 mt-1 truncate">
                          {leadingTeam ? `Leading: ${leadingTeam.name}` : 'No bids yet'}
                        </div>
                      </div>
                    </div>

                    {/* Team Bid Buttons */}
                    <div className="grid grid-cols-2 gap-2.5">
                      {teams.map((team) => {
                        const count = squadCounts.get(team.id) ?? 0;
                        const catCfg = findCategoryConfig(auction, currentPlayer.categorySet);
                        const catCount = catCfg
                          ? players.filter(
                              (p) =>
                                p.status === 'sold' &&
                                p.soldToTeamId === team.id &&
                                p.categorySet.trim().toLowerCase() ===
                                  catCfg.name.trim().toLowerCase()
                            ).length
                          : 0;

                        const eligibility = canTeamBid(
                          team,
                          nextBid,
                          state.leadingTeamId,
                          count,
                          auction,
                          currentPlayer.categorySet,
                          catCount
                        );
                        const canClick = state.hammerStatus === 'bidding' && eligibility.allowed;

                        return (
                          <button
                            key={team.id}
                            type="button"
                            disabled={!canClick}
                            onClick={() => {
                              handleAction(
                                (latest, applyOpt) => {
                                  const livePlayer =
                                    latest?.players.find(
                                      (p) => p.id === latest.state.currentPlayerId
                                    ) ?? currentPlayer;
                                  const bidOverride =
                                    latest &&
                                    latest.state.leadingTeamId !== null &&
                                    jumpAmount &&
                                    jumpAmount > 0
                                      ? getNextBidAmount(
                                          latest.state.currentBid,
                                          livePlayer.basePrice,
                                          true,
                                          latest.auction.incrementRules,
                                          jumpAmount
                                        )
                                      : undefined;
                                  return auctionService.placeBid(
                                    auction.id,
                                    team.id,
                                    bidOverride,
                                    latest,
                                    applyOpt
                                  );
                                },
                                undefined,
                                `bid-${team.id}`
                              );
                            }}
                            className={`rounded-xl border p-3 text-left transition ${
                              state.leadingTeamId === team.id
                                ? 'border-emerald-400 bg-emerald-500/15'
                                : canClick
                                  ? 'border-white/12 bg-[#090d16] hover:border-red-500/70 hover:bg-red-950/25 cursor-pointer'
                                  : 'border-white/5 bg-[#090d16]/50 opacity-50 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <AvatarBadge
                                  src={team.logoUrl}
                                  name={team.shortCode}
                                  colorHex={team.colorHex}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-white truncate">
                                    {team.name}
                                  </div>
                                  <div className="text-[10px] text-slate-400 tabular-nums">
                                    {catCfg && auction.walletMode === 'category' ? 'Cat ' : ''}
                                    Purse:{' '}
                                    {formatCurrency(eligibility.effectivePurse, auction.currencyLabel)}{' '}
                                    • Max:{' '}
                                    {formatCurrency(eligibility.maxAllowedBid, auction.currencyLabel)}
                                  </div>
                                </div>
                              </div>
                              <span
                                className="px-2 py-1 rounded-lg text-[11px] font-extrabold tabular-nums shrink-0"
                                style={{
                                  backgroundColor: `${team.colorHex}25`,
                                  color: team.colorHex,
                                }}
                              >
                                {canClick ? `BID ${nextBid}` : eligibility.reason}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Per-Player Bid Jump Override */}
                    {state.hammerStatus === 'bidding' && teams.length > 0 && (
                      <div className="rounded-xl bg-[#070a10]/85 border border-white/10 p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                              Bid Jump:
                            </span>
                            {PRESET_BID_JUMPS.map((preset) => {
                              const active = jumpAmount === preset.amount;
                              return (
                                <button
                                  key={preset.amount}
                                  type="button"
                                  onClick={() => {
                                    setJumpAmount(preset.amount);
                                    setJumpInput(String(preset.amount));
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                                    active
                                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                                      : 'bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              );
                            })}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                              jumpAmount
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'bg-white/5 text-slate-400 border border-white/10'
                            }`}
                          >
                            {jumpAmount
                              ? `Jump: +${formatCurrency(jumpAmount, auction.currencyLabel)}`
                              : 'Default Step'}
                          </span>
                        </div>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const val = Math.round(Number(jumpInput));
                            if (!Number.isFinite(val) || val <= 0) return;
                            setJumpAmount(val);
                          }}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <input
                            type="number"
                            min={1}
                            value={jumpInput}
                            onChange={(e) => setJumpInput(e.target.value)}
                            placeholder="Custom Jump Amount (e.g. 5000)"
                            className="flex-1 min-w-[160px] rounded-lg bg-slate-900 border border-white/12 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                          >
                            Set Jump
                          </button>
                          {jumpAmount !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                setJumpAmount(null);
                                setJumpInput('');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                        </form>
                      </div>
                    )}

                    {/* Custom Bid Row */}
                    {state.hammerStatus === 'bidding' && teams.length > 0 && (
                      <form onSubmit={handleCustomBidSubmit} className="flex flex-wrap gap-2">
                        <select
                          value={customBidTeamId || teams[0]?.id}
                          onChange={(e) => setCustomBidTeamId(e.target.value)}
                          className="rounded-lg bg-[#070a10] border border-white/12 px-2.5 py-2 text-xs"
                        >
                          {teams.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={currentPlayer.basePrice}
                          value={customBidAmount}
                          onChange={(e) => setCustomBidAmount(e.target.value)}
                          placeholder={`Custom Bid (> ${state.currentBid})`}
                          className="flex-1 min-w-[140px] rounded-lg bg-[#070a10] border border-white/12 px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Place Custom Bid
                        </button>
                      </form>
                    )}

                    {/* Hammer & Undo Controls */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      {state.hammerStatus === 'bidding' ? (
                        <>
                          <button
                            type="button"
                            disabled={!state.leadingTeamId}
                            onClick={() =>
                              handleAction(
                                (latest, applyOpt) =>
                                  auctionService.markSold(auction.id, latest, applyOpt),
                                'Player SOLD!',
                                'mark-sold'
                              )
                            }
                            className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-40"
                          >
                            SOLD!
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                (latest, applyOpt) =>
                                  auctionService.markUnsold(auction.id, latest, applyOpt),
                                'Marked UNSOLD',
                                'mark-unsold'
                              )
                            }
                            className="py-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/40 font-bold text-xs cursor-pointer"
                          >
                            UNSOLD
                          </button>
                          <button
                            type="button"
                            disabled={currentPlayerBids.length === 0}
                            onClick={() =>
                              handleAction(
                                (latest, applyOpt) =>
                                  auctionService.undoLastBid(auction.id, latest, applyOpt),
                                'Last bid undone',
                                'undo-bid'
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-40"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Undo Last Bid
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                (latest, applyOpt) =>
                                  auctionService.skipPlayer(auction.id, latest, applyOpt),
                                'Player skipped',
                                'skip-player'
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                            Skip
                          </button>
                        </>
                      ) : (
                        <>
                          {activeCategory && activeCatPending.length === 0 ? (
                            nextCategoryName ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAction(
                                    (latest, applyOpt) =>
                                      auctionService.advanceToNextCategory(
                                        auction.id,
                                        nextCategoryName,
                                        latest,
                                        applyOpt
                                      ),
                                    `${activeCategory} Complete! Started ${nextCategoryName}`,
                                    'advance-cat'
                                  )
                                }
                                className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                              >
                                {activeCategory} Done • Start {nextCategoryName}
                              </button>
                            ) : unsoldPlayers.length > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAction(
                                    () =>
                                      auctionService.queueAcceleratedRound(
                                        auction.id,
                                        unsoldPlayers.map((u) => u.id),
                                        0
                                      ),
                                    `Accelerated Round started (${unsoldPlayers.length} unsold players)`
                                  )
                                }
                                className="py-2.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
                              >
                                Start Accelerated Round ({unsoldPlayers.length} Unsold)
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="py-2.5 rounded-xl bg-white/10 text-slate-400 font-bold text-xs opacity-60"
                              >
                                {activeCategory} Complete
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              disabled={activeCatPending.length === 0}
                              onClick={() =>
                                handleAction(
                                  (latest, applyOpt) =>
                                    auctionService.bringPlayerToBlock(
                                      auction.id,
                                      undefined,
                                      latest,
                                      applyOpt
                                    ),
                                  undefined,
                                  'bring-next'
                                )
                              }
                              className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs cursor-pointer disabled:opacity-40"
                            >
                              Next Player ({activeCatPending.length} left)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                () => auctionService.startBreak(auction.id, 'Dinner Break'),
                                'Dinner Break started'
                              )
                            }
                            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-bold text-xs cursor-pointer"
                          >
                            <Coffee className="w-3.5 h-3.5" />
                            Dinner Break
                          </button>
                          {state.hammerStatus === 'sold' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAction(
                                  (latest, applyOpt) =>
                                    auctionService.undoLastSale(auction.id, latest, applyOpt),
                                  'Last sale refunded & reopened',
                                  'undo-sale'
                                )
                              }
                              className="col-span-2 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-xs font-semibold cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Undo Last Sale (Refund Purse)
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Bottom Panel: Real Player Lists & Live Bid History */}
              <div className="broadcast-panel rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['all', `Player List (${players.length})`],
                        ['sold', `Sold (${soldPlayers.length})`],
                        ['unsold', `Unsold (${unsoldPlayers.length})`],
                        ['bids', `Current Bid Log (${currentPlayerBids.length})`],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setBottomTab(id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          bottomTab === id
                            ? 'bg-white/10 text-white border border-white/15'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {bottomTab === 'bids' ? (
                  <div className="max-h-60 overflow-y-auto space-y-1.5">
                    {currentPlayerBids.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">
                        No bids placed yet for the current player.
                      </p>
                    ) : (
                      currentPlayerBids.map((b, idx) => {
                        const t = teamMap.get(b.teamId);
                        return (
                          <div
                            key={b.id}
                            className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs border ${
                              idx === 0
                                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200 font-bold'
                                : 'bg-[#090d16] border-white/8 text-slate-300'
                            }`}
                          >
                            <span>{t?.name ?? 'Team'}</span>
                            <span className="tabular-nums">
                              {formatCurrency(b.amount, auction.currencyLabel)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-1.5">
                    {(bottomTab === 'all'
                      ? players
                      : bottomTab === 'sold'
                        ? soldPlayers
                        : unsoldPlayers
                    ).map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg bg-[#090d16] border border-white/8 px-3 py-2 text-xs gap-2"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-bold text-white">{p.name}</span>{' '}
                          <span className="text-slate-400">
                            • {formatPlayerRoles(p)} • {p.categorySet} • Base{' '}
                            {formatCurrency(p.basePrice, auction.currencyLabel)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          {p.status === 'sold' && p.soldToTeamId ? (
                            <span className="text-emerald-400 font-bold">
                              {teamMap.get(p.soldToTeamId)?.shortCode} •{' '}
                              {formatCurrency(p.soldPrice ?? 0, auction.currencyLabel)}
                            </span>
                          ) : (
                            <span className="uppercase text-slate-400">{p.status}</span>
                          )}
                          {p.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAction(
                                  (latest, applyOpt) =>
                                    auctionService.bringPlayerToBlock(
                                      auction.id,
                                      p.id,
                                      latest,
                                      applyOpt
                                    ),
                                  undefined,
                                  `bring-${p.id}`
                                )
                              }
                              className="px-2 py-0.5 rounded bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 font-bold cursor-pointer"
                            >
                              Call
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* RIGHT SIDEBAR: Team Purse & Squad + Recent Activity */}
            <aside className="lg:col-span-3 space-y-4">
              {(() => {
                const sidebarCatConfig =
                  auction.walletMode === 'category'
                    ? findCategoryConfig(
                        auction,
                        currentPlayer ? currentPlayer.categorySet : activeCategory,
                      )
                    : undefined;
                const purseColumnLabel = sidebarCatConfig
                  ? `${sidebarCatConfig.name} Purse`
                  : auction.walletMode === 'category'
                    ? 'Common Purse'
                    : 'Purse Left';
                return (
                  <div className="broadcast-panel rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-white">Team Purse &amp; Squad</h2>
                      {auction.walletMode === 'category' && (
                        <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-300">
                          {sidebarCatConfig ? `${sidebarCatConfig.name} Wallet` : 'Common Wallet'}
                        </span>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-white/10 text-[11px] text-slate-400">
                            <th className="pb-2">Team</th>
                            <th className="pb-2 text-right">{purseColumnLabel}</th>
                            <th className="pb-2 text-right">Squad</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 tabular-nums">
                          {teams.map((t) => {
                            const count = squadCounts.get(t.id) ?? 0;
                            const displayedPurse = sidebarCatConfig
                              ? (t.categoryWallets?.[sidebarCatConfig.name]?.remaining ??
                                sidebarCatConfig.budgetPerTeam)
                              : t.remainingPurse;
                            return (
                              <tr key={t.id}>
                                <td className="py-2.5">
                                  <div className="flex items-center gap-2">
                                    <AvatarBadge
                                      src={t.logoUrl}
                                      name={t.shortCode}
                                      colorHex={t.colorHex}
                                      size="sm"
                                    />
                                    <span className="font-semibold text-white truncate max-w-[100px]">
                                      {t.name}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-2.5 text-right">
                                  <div className="font-bold text-emerald-400">
                                    {formatCurrency(displayedPurse, auction.currencyLabel)}
                                  </div>
                                  {sidebarCatConfig && (
                                    <div className="text-[10px] text-slate-500">
                                      Total: {formatCurrency(t.remainingPurse, auction.currencyLabel)}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 text-right text-slate-300">
                                  {count}/{auction.maxSquadSize}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              <div className="broadcast-panel rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-red-400" />
                  <h2 className="text-sm font-bold text-white">Recent Activity</h2>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {soldPlayers.length === 0 && unsoldPlayers.length === 0 ? (
                    <p className="text-xs text-slate-500">No completed lots yet.</p>
                  ) : (
                    [...soldPlayers, ...unsoldPlayers].slice(0, 8).map((p) => {
                      const buyer = p.soldToTeamId ? teamMap.get(p.soldToTeamId) : null;
                      return (
                        <div
                          key={p.id}
                          className="rounded-lg bg-[#090d16] border border-white/8 px-3 py-2 text-xs flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-semibold text-white">{p.name}</span>{' '}
                            {p.status === 'sold' && buyer ? (
                              <span className="text-emerald-400">
                                sold to {buyer.shortCode}
                              </span>
                            ) : (
                              <span className="text-red-400">unsold</span>
                            )}
                          </div>
                          {p.status === 'sold' && (
                            <span className="font-bold text-emerald-400 tabular-nums shrink-0">
                              {formatCurrency(p.soldPrice ?? 0, auction.currencyLabel)}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </aside>
          </div>
        </div>
        )}

        {/* TAB 2: TEAMS & WALLETS */}
        {tab === 'teams' && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddTeam}
              className="broadcast-panel rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Team Name *
                </label>
                <input
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="Team Name *"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Code
                </label>
                <input
                  value={teamCode}
                  onChange={(e) => setTeamCode(e.target.value)}
                  placeholder="Code (e.g. MST)"
                  maxLength={4}
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Owner Name
                </label>
                <input
                  value={teamOwner}
                  onChange={(e) => setTeamOwner(e.target.value)}
                  placeholder="Owner Name"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  T-Shirt Colour
                </label>
                <input
                  value={teamTshirtColor}
                  onChange={(e) => setTeamTshirtColor(e.target.value)}
                  placeholder="e.g. Royal Blue"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Purse ({auction.currencyLabel})
                </label>
                <input
                  type="number"
                  value={teamPurse}
                  onChange={(e) => setTeamPurse(e.target.value)}
                  placeholder={`Purse (${auction.defaultPurse})`}
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Team Logo
                </label>
                <label className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5 cursor-pointer h-[38px]">
                  {uploadingField === 'add-team-logo' ? (
                    <span className="text-amber-300">Uploading...</span>
                  ) : teamLogoUrl ? (
                    <>
                      <img
                        src={teamLogoUrl}
                        alt="Team Logo"
                        className="w-5 h-5 rounded object-cover"
                      />
                      <span className="text-emerald-400">Logo Ready</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5 text-slate-400" />
                      <span>Upload Logo</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingField === 'add-team-logo'}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleMediaUpload('add-team-logo', f, 'teams', setTeamLogoUrl);
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="sm:col-span-2 flex items-center gap-2">
                <input
                  type="color"
                  value={teamColor}
                  onChange={(e) => setTeamColor(e.target.value)}
                  title="Team Theme Color"
                  className="h-[38px] w-11 rounded bg-[#070a10] border border-white/15 cursor-pointer shrink-0"
                />
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-sm cursor-pointer h-[38px]"
                >
                  <Plus className="w-4 h-4" />
                  Add Team
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {teams.map((team) => {
                const count = squadCounts.get(team.id) ?? 0;
                const ownerPath = `/watch/${auction.id}?team=${team.shareToken}`;
                return (
                  <div key={team.id} className="broadcast-panel rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <AvatarBadge
                          src={team.logoUrl}
                          name={team.shortCode}
                          colorHex={team.colorHex}
                          size="md"
                        />
                        <div>
                          <div className="font-bold text-white">{team.name}</div>
                          <div className="text-xs text-slate-400">
                            Owner: {team.ownerName || '—'}
                            {team.tshirtColor ? ` • T-Shirt: ${team.tshirtColor}` : ''} • Squad{' '}
                            {count}/{auction.maxSquadSize}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-black text-emerald-400 tabular-nums">
                          {formatCurrency(team.remainingPurse, auction.currencyLabel)}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          Initial: {formatCurrency(team.initialPurse, auction.currencyLabel)}
                        </div>
                      </div>
                    </div>

                    {auction.walletMode === 'category' && team.categoryWallets && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {Object.entries(team.categoryWallets).map(([cat, bal]) => (
                          <span
                            key={cat}
                            className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[11px] text-slate-300 tabular-nums"
                          >
                            {cat}:{' '}
                            <strong className="text-emerald-400">
                              {formatCurrency(bal.remaining, auction.currencyLabel)}
                            </strong>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => setWalletTeamId(walletTeamId === team.id ? null : team.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        Adjust Wallet
                      </button>
                      <button
                        type="button"
                        onClick={() => copyLink(team.id, ownerPath)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 cursor-pointer"
                      >
                        {copiedKey === team.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy Owner Sublink
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const { exportSingleTeamToExcel } = await import('../engine/excelUtils');
                            exportSingleTeamToExcel(auction, team, players);
                            notify(`Downloaded ${team.shortCode} squad Excel`);
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Failed to export squad');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Squad
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const text = buildTeamShareText(auction, team, players);
                          await navigator.clipboard.writeText(text);
                          notify(`Copied ${team.shortCode} squad summary for sharing`);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Share Text
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingTeamId === team.id) {
                            setEditingTeamId(null);
                          } else {
                            setEditingTeamId(team.id);
                            setEditTName(team.name);
                            setEditTCode(team.shortCode);
                            setEditTOwner(team.ownerName);
                            setEditTTshirtColor(team.tshirtColor ?? '');
                            setEditTColor(team.colorHex);
                            setEditTLogoUrl(team.logoUrl);
                          }
                        }}
                        className="ml-auto p-1.5 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
                        aria-label={`Edit ${team.name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAction(
                            () => auctionService.deleteTeam(auction.id, team.id),
                            `${team.name} deleted`,
                            `del-team-${team.id}`
                          )
                        }
                        className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/15 cursor-pointer"
                        aria-label={`Delete ${team.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {editingTeamId === team.id && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!editTName.trim()) return;
                          await handleAction(
                            () =>
                              auctionService.upsertTeam(auction.id, {
                                id: team.id,
                                name: editTName.trim(),
                                shortCode:
                                  editTCode.trim().toUpperCase().slice(0, 4) ||
                                  editTName.trim().slice(0, 3).toUpperCase(),
                                ownerName: editTOwner.trim(),
                                tshirtColor: editTTshirtColor,
                                colorHex: editTColor,
                                logoUrl: editTLogoUrl,
                                initialPurse: team.initialPurse,
                                remainingPurse: team.remainingPurse,
                              }),
                            'Team updated'
                          );
                          setEditingTeamId(null);
                        }}
                        className="rounded-xl bg-[#070a10] border border-white/10 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
                      >
                        <input
                          required
                          value={editTName}
                          onChange={(e) => setEditTName(e.target.value)}
                          placeholder="Team Name"
                          className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5"
                        />
                        <input
                          value={editTCode}
                          onChange={(e) => setEditTCode(e.target.value)}
                          placeholder="Short Code"
                          maxLength={4}
                          className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5"
                        />
                        <input
                          value={editTOwner}
                          onChange={(e) => setEditTOwner(e.target.value)}
                          placeholder="Owner Name"
                          className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5"
                        />
                        <input
                          value={editTTshirtColor}
                          onChange={(e) => setEditTTshirtColor(e.target.value)}
                          placeholder="T-Shirt Colour (e.g. Royal Blue)"
                          className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5"
                        />
                        <div className="flex items-center gap-2">
                          <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-white/5 cursor-pointer">
                            {uploadingField === `edit-team-${team.id}` ? (
                              <span className="text-amber-300">Uploading...</span>
                            ) : editTLogoUrl ? (
                              <>
                                <img
                                  src={editTLogoUrl}
                                  alt="Logo"
                                  className="w-4 h-4 rounded object-cover"
                                />
                                <span className="text-emerald-400">Change Logo</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5 text-slate-400" />
                                <span>Upload Logo</span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingField === `edit-team-${team.id}`}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                void handleMediaUpload(
                                  `edit-team-${team.id}`,
                                  f,
                                  'teams',
                                  setEditTLogoUrl
                                );
                              }}
                              className="hidden"
                            />
                          </label>
                          <input
                            type="color"
                            value={editTColor}
                            onChange={(e) => setEditTColor(e.target.value)}
                            className="h-8 w-10 rounded bg-slate-900 border border-white/15 cursor-pointer"
                          />
                        </div>
                        <div className="sm:col-span-2 flex gap-2 justify-end pt-1">
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                          >
                            Save Team
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTeamId(null)}
                            className="px-3 py-1.5 rounded-lg bg-white/10 text-slate-200 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {walletTeamId === team.id && (
                      <div className="rounded-xl bg-[#070a10] border border-white/10 p-3 space-y-2">
                        {auction.walletMode === 'category' && team.categoryWallets && (
                          <select
                            value={walletCatTarget}
                            onChange={(e) => setWalletCatTarget(e.target.value)}
                            className="w-full rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Overall Purse Only</option>
                            {Object.keys(team.categoryWallets).map((c) => (
                              <option key={c} value={c}>
                                Category Wallet: {c}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            value={walletDelta}
                            onChange={(e) => setWalletDelta(Number(e.target.value))}
                            placeholder="Amount"
                            className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-xs"
                          />
                          <input
                            value={walletReason}
                            onChange={(e) => setWalletReason(e.target.value)}
                            placeholder="Reason"
                            className="rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                () =>
                                  auctionService.adjustTeamWallet(
                                    auction.id,
                                    team.id,
                                    Math.abs(walletDelta),
                                    walletReason,
                                    walletCatTarget || undefined
                                  ),
                                'Wallet credited'
                              )
                            }
                            className="flex-1 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
                          >
                            + Add Money
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                () =>
                                  auctionService.adjustTeamWallet(
                                    auction.id,
                                    team.id,
                                    -Math.abs(walletDelta),
                                    walletReason,
                                    walletCatTarget || undefined
                                  ),
                                'Wallet deducted'
                              )
                            }
                            className="flex-1 py-1.5 rounded-lg bg-red-600/20 text-red-300 border border-red-500/40 font-bold text-xs cursor-pointer"
                          >
                            - Deduct Money
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: PLAYERS & EXCEL */}
        {tab === 'players' && (
          <div className="space-y-4">
            <div className="broadcast-panel rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                  <div>
                    <h3 className="font-bold text-white text-sm">Bulk Excel / CSV Import</h3>
                    <p className="text-xs text-slate-400">
                      Upload .xlsx or .csv with SR NO, Form No, Group, Player Name, Village Name, Mobile No, Role, Age, Base Price, Player Photo
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadTemplate()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 hover:bg-white/10 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Template
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Excel
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => handleExcelFile(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {excelPreview && (
                <div className="rounded-xl bg-[#070a10] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs">
                      <span className="text-emerald-400 font-bold">
                        {excelPreview.validPlayers.length} valid players
                      </span>{' '}
                      •{' '}
                      <span className="text-red-400 font-bold">
                        {excelPreview.errors.length} errors
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={excelPreview.validPlayers.length === 0}
                      onClick={handleConfirmExcelImport}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-40"
                    >
                      Confirm Import
                    </button>
                  </div>
                  {excelPreview.errors.length > 0 && (
                    <div className="text-[11px] text-red-300/90 space-y-0.5 max-h-28 overflow-y-auto border-t border-white/10 pt-2">
                      {excelPreview.errors.slice(0, 8).map((err, i) => (
                        <div key={i}>
                          Row {err.rowNumber}: {err.message}
                        </div>
                      ))}
                      {excelPreview.errors.length > 8 && (
                        <div className="text-slate-400">
                          +{excelPreview.errors.length - 8} more errors...
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <form
              onSubmit={handleAddPlayer}
              className="broadcast-panel rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Player Name *
                </label>
                <input
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="Player Name *"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Role (Select 1 or more)
                </label>
                <RoleMultiSelect selectedRoles={pRoles} onChange={setPRoles} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Category / Grade
                </label>
                <input
                  value={pSet}
                  onChange={(e) => setPSet(e.target.value)}
                  placeholder="Set (e.g. A, B, C)"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Player Photo
                </label>
                <PlayerPhotoPicker
                  photoUrl={pPhotoUrl}
                  uploading={uploadingField === 'add-player-photo'}
                  onSelectFile={(f) =>
                    void handleMediaUpload('add-player-photo', f, 'players', setPPhotoUrl)
                  }
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Village Name
                </label>
                <input
                  value={pVillage}
                  onChange={(e) => setPVillage(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Age
                </label>
                <input
                  type="number"
                  min={1}
                  value={pAge}
                  onChange={(e) => setPAge(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Mobile No
                </label>
                <input
                  value={pMobile}
                  onChange={(e) => setPMobile(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Form No
                </label>
                <input
                  type="number"
                  min={1}
                  value={pFormNo}
                  onChange={(e) => setPFormNo(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-lg bg-[#070a10] border border-white/15 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={uploadingField === 'add-player-photo'}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-sm cursor-pointer h-[38px] disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                Add Player
              </button>
            </form>

            {unsoldPlayers.length > 0 && (
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-amber-200 text-sm">
                    Accelerated Round ({unsoldPlayers.length} Unsold Players)
                  </h3>
                  <p className="text-xs text-amber-200/70">
                    Re-queue unsold players back into the pending auction pool.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-amber-100">
                    Base Discount %:
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={accelDiscount}
                      onChange={(e) => setAccelDiscount(Number(e.target.value))}
                      className="ml-2 w-16 rounded bg-[#070a10] border border-amber-500/40 px-2 py-1 text-xs"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const ids = unsoldPlayers.map((u) => u.id);
                      handleAction(
                        () => auctionService.queueAcceleratedRound(auction.id, ids, accelDiscount),
                        `Queued ${ids.length} players for Accelerated Round`
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Queue Selected / All
                  </button>
                </div>
              </div>
            )}

            {(() => {
              const q = playersSearch.trim().toLowerCase();
              const filteredManagePlayers = q
                ? players.filter(
                    (p) =>
                      p.name.toLowerCase().includes(q) ||
                      formatPlayerRoles(p).toLowerCase().includes(q) ||
                      p.categorySet.toLowerCase().includes(q) ||
                      (p.stats?.villageName ?? '').toLowerCase().includes(q) ||
                      (p.stats?.mobileNo ?? '').toLowerCase().includes(q) ||
                      String(p.stats?.srNo ?? '').includes(q) ||
                      String(p.stats?.formNo ?? '').includes(q)
                  )
                : players;
              return (
            <div className="space-y-2">
              <div className="broadcast-panel rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={playersSearch}
                    onChange={(e) => setPlayersSearch(e.target.value)}
                    placeholder="Search by player name, SR no, form no, village, group, role..."
                    className="w-full rounded-lg bg-[#070a10] border border-white/15 pl-9 pr-3 py-2 text-sm text-white"
                  />
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>
                    {filteredManagePlayers.length} of {players.length} players
                  </span>
                  {playersSearch && (
                    <button
                      type="button"
                      onClick={() => setPlayersSearch('')}
                      className="px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              {filteredManagePlayers.map((p) => {
                const isEditing = editingPlayerId === p.id;
                return (
                  <div
                    key={p.id}
                    className="broadcast-panel rounded-xl p-3 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <AvatarBadge src={p.photoUrl} name={p.name} size="sm" />
                        <div>
                          <div className="font-semibold text-sm text-white">
                            {p.stats?.srNo !== undefined && (
                              <span className="text-slate-400 font-normal mr-1.5">
                                #{p.stats.srNo}
                              </span>
                            )}
                            {p.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5">
                            <RoleBadge
                              role={p.role}
                              secondaryRoles={p.stats?.secondaryRoles}
                            />
                            <span className="text-xs text-slate-400">
                              {p.categorySet} • Base {formatCurrency(p.basePrice, auction.currencyLabel)}
                              {p.stats?.villageName && ` • ${p.stats.villageName}`}
                              {p.stats?.age !== undefined && ` • Age ${p.stats.age}`}
                              {p.stats?.formNo !== undefined && ` • Form #${p.stats.formNo}`}
                              {p.stats?.mobileNo && ` • ${p.stats.mobileNo}`}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-200">
                          {p.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              const targetSet = editPSet.trim() || p.categorySet || 'General';
                              const groupBase =
                                findCategoryConfig(auction, targetSet)?.lowestBasePrice ??
                                p.basePrice;
                              setPreviewPlayer({
                                ...p,
                                name: editPName.trim() || p.name,
                                role: editPRoles[0] ?? p.role,
                                categorySet: targetSet,
                                basePrice: groupBase,
                                photoUrl: editPPhotoUrl,
                                stats: buildUpdatedPlayerStats(p.stats ?? {}, {
                                  village: editPVillage,
                                  age: editPAge,
                                  mobile: editPMobile,
                                  formNo: editPFormNo,
                                  secondaryRoles: editPRoles.slice(1),
                                }),
                              });
                            } else {
                              setPreviewPlayer(p);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-semibold cursor-pointer transition"
                          aria-label={`Preview ${p.name}`}
                          title="Preview on Screen & Player View"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingPlayerId(null);
                            } else {
                              setEditingPlayerId(p.id);
                              setEditPName(p.name);
                              setEditPRoles(getPlayerRoles(p));
                              setEditPSet(p.categorySet);
                              setEditPVillage(p.stats?.villageName ? String(p.stats.villageName) : '');
                              setEditPAge(p.stats?.age !== undefined ? String(p.stats.age) : '');
                              setEditPMobile(p.stats?.mobileNo ? String(p.stats.mobileNo) : '');
                              setEditPFormNo(p.stats?.formNo !== undefined ? String(p.stats.formNo) : '');
                              setEditPPhotoUrl(p.photoUrl);
                            }
                          }}
                          className="p-1.5 rounded text-slate-300 hover:bg-white/10 cursor-pointer"
                          aria-label={`Edit ${p.name}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleAction(
                              () => auctionService.deletePlayer(auction.id, p.id),
                              `${p.name} deleted`,
                              `del-player-${p.id}`
                            )
                          }
                          className="p-1.5 rounded text-red-400 hover:bg-red-500/15 cursor-pointer"
                          aria-label={`Delete ${p.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!editPName.trim()) return;
                          const targetSet = editPSet.trim() || 'General';
                          const groupBase =
                            findCategoryConfig(auction, targetSet)?.lowestBasePrice ?? p.basePrice;
                          const primaryRole = editPRoles[0] ?? p.role;
                          const secondaryRoles = editPRoles.slice(1);
                          await handleAction(
                            () =>
                              auctionService.upsertPlayer(auction.id, {
                                id: p.id,
                                name: editPName.trim(),
                                role: primaryRole,
                                categorySet: targetSet,
                                basePrice: groupBase,
                                photoUrl: editPPhotoUrl,
                                stats: buildUpdatedPlayerStats(p.stats ?? {}, {
                                  village: editPVillage,
                                  age: editPAge,
                                  mobile: editPMobile,
                                  formNo: editPFormNo,
                                  secondaryRoles,
                                }),
                              }),
                            'Player updated',
                            `edit-player-${p.id}`
                          );
                          setEditingPlayerId(null);
                        }}
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 border-t border-white/10"
                      >
                        <input
                          required
                          value={editPName}
                          onChange={(e) => setEditPName(e.target.value)}
                          placeholder="Player Name"
                          className="rounded-lg bg-[#070a10] border border-white/15 px-2.5 py-1.5 text-xs"
                        />
                        <div className="sm:col-span-2">
                          <RoleMultiSelect
                            compact
                            selectedRoles={editPRoles}
                            onChange={setEditPRoles}
                          />
                        </div>
                        <input
                          value={editPSet}
                          onChange={(e) => setEditPSet(e.target.value)}
                          placeholder="Category"
                          className="rounded-lg bg-[#070a10] border border-white/15 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          value={editPVillage}
                          onChange={(e) => setEditPVillage(e.target.value)}
                          placeholder="Village Name"
                          className="rounded-lg bg-[#070a10] border border-white/15 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          value={editPAge}
                          onChange={(e) => setEditPAge(e.target.value)}
                          placeholder="Age"
                          className="rounded-lg bg-[#070a10] border border-white/15 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          value={editPMobile}
                          onChange={(e) => setEditPMobile(e.target.value)}
                          placeholder="Mobile No"
                          className="rounded-lg bg-[#070a10] border border-white/15 px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          value={editPFormNo}
                          onChange={(e) => setEditPFormNo(e.target.value)}
                          placeholder="Form No"
                          className="rounded-lg bg-[#070a10] border border-white/15 px-2.5 py-1.5 text-xs"
                        />
                        <PlayerPhotoPicker
                          compact
                          photoUrl={editPPhotoUrl}
                          uploading={uploadingField === `edit-player-${p.id}`}
                          onSelectFile={(f) =>
                            void handleMediaUpload(
                              `edit-player-${p.id}`,
                              f,
                              'players',
                              setEditPPhotoUrl
                            )
                          }
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="submit"
                            disabled={uploadingField === `edit-player-${p.id}`}
                            className="flex-1 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPlayerId(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
              );
            })()}

            <PlayerPreviewModal
              player={previewPlayer}
              auction={auction}
              buyerTeam={
                previewPlayer?.soldToTeamId ? teamMap.get(previewPlayer.soldToTeamId) : null
              }
              onClose={() => setPreviewPlayer(null)}
            />
          </div>
        )}

        {/* TAB 4: SETTINGS & SHAREABLE LINKS */}
        {tab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="broadcast-panel rounded-2xl p-5 space-y-4">
              <h3 className="font-bold text-white">Shareable Live Links</h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#070a10] border border-white/10 p-3">
                  <div className="min-w-0">
                    <div className="font-bold text-white">Big Screen / Screen-Share</div>
                    <div className="text-slate-400 truncate">/screen/{auction.id}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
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
                      variant="button"
                    />
                    <button
                      type="button"
                      onClick={() => copyLink('screen', `/screen/${auction.id}`)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#070a10] border border-white/10 p-3">
                  <div className="min-w-0">
                    <div className="font-bold text-white">Team Player Live Bids Link</div>
                    <div className="text-slate-400 truncate">/live/{auction.id}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ShareLinkButton
                      auctionName={auction.name}
                      tagline={auction.tagline}
                      logoUrl={auction.logoUrl}
                      scheduledAt={auction.scheduledAt}
                      auctionStatus={auction.status}
                      hammerStatus={state.hammerStatus}
                      breakMessage={state.breakMessage}
                      linkLabel="Live Player Bids"
                      pathOrUrl={`/live/${auction.id}`}
                      variant="button"
                    />
                    <button
                      type="button"
                      onClick={() => copyLink('live', `/live/${auction.id}`)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#070a10] border border-white/10 p-3">
                  <div className="min-w-0">
                    <div className="font-bold text-white">Public Spectator View</div>
                    <div className="text-slate-400 truncate">/watch/{auction.id}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ShareLinkButton
                      auctionName={auction.name}
                      tagline={auction.tagline}
                      logoUrl={auction.logoUrl}
                      scheduledAt={auction.scheduledAt}
                      auctionStatus={auction.status}
                      hammerStatus={state.hammerStatus}
                      breakMessage={state.breakMessage}
                      linkLabel="Squads & Tracker"
                      pathOrUrl={`/watch/${auction.id}`}
                      variant="button"
                    />
                    <button
                      type="button"
                      onClick={() => copyLink('watch', `/watch/${auction.id}`)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-900/80 border border-rose-500/20 rounded-xl p-3">
                  <div className="min-w-0">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>Public Live Video Stream</span>
                    </div>
                    <div className="text-slate-400 truncate">/stream/{auction.id}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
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
                      variant="button"
                    />
                    <button
                      type="button"
                      onClick={() => copyLink('stream', `/stream/${auction.id}`)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Live Stream Studio Controls (Private — 2nd Laptop &amp; Phone)</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Isolated from Big Screen (/screen), Player Bids (/live), and /admin. PIN-protected with your Admin PIN.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-white/10 rounded-xl p-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>2nd Laptop Stream Director</span>
                    </div>
                    <div className="text-slate-400 truncate">/stream-admin/{auction.id}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={`/stream-admin/${auction.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-bold inline-flex items-center gap-1 hover:bg-emerald-500/30 transition"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyLink('stream-admin', `/stream-admin/${auction.id}`)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-white/10 rounded-xl p-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>Mobile Stage Camera</span>
                    </div>
                    <div className="text-slate-400 truncate">/stream-cam/{auction.id}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={`/stream-cam/${auction.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/30 text-rose-200 font-bold inline-flex items-center gap-1 hover:bg-rose-500/30 transition"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open
                    </Link>
                    <button
                      type="button"
                      onClick={() => copyLink('stream-cam', `/stream-cam/${auction.id}`)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 text-white font-bold cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="broadcast-panel rounded-2xl p-5 space-y-4">
              <h3 className="font-bold text-white">Tournament Rules &amp; Branding</h3>
              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Upload Tournament Logo
                    {uploadingField === 'settings-logo' && (
                      <span className="ml-2 text-amber-300 font-semibold">Uploading...</span>
                    )}
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingField === 'settings-logo'}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleMediaUpload('settings-logo', f, 'logos', (url) =>
                        handleAction(
                          (latest, applyOpt) =>
                            auctionService.updateAuctionSettings(
                              auction.id,
                              { logoUrl: url },
                              latest,
                              applyOpt
                            ),
                          'Tournament logo updated',
                          'settings-logo'
                        )
                      );
                    }}
                    className="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-red-600 file:text-white disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Main Sponsors (Optional)
                  </label>
                  <div className="space-y-2">
                    <SponsorsEditor
                      value={editMainSponsors ?? auction.mainSponsors ?? ''}
                      onChange={(next) => setEditMainSponsors(next)}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleAction(
                          () =>
                            auctionService.updateAuctionSettings(auction.id, {
                              mainSponsors:
                                (editMainSponsors ?? auction.mainSponsors ?? '').trim() ||
                                undefined,
                            }),
                          'Main sponsors updated'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Save Sponsors
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Auction Date &amp; Time (Shown in Upcoming Promo)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="datetime-local"
                      value={editScheduledAt ?? auction.scheduledAt ?? ''}
                      onChange={(e) => setEditScheduledAt(e.target.value)}
                      className="flex-1 min-w-[200px] rounded-lg bg-[#070a10] border border-white/15 px-3 py-1.5 text-xs text-white [color-scheme:dark]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleAction(
                          () =>
                            auctionService.updateAuctionSettings(auction.id, {
                              scheduledAt:
                                (editScheduledAt ?? auction.scheduledAt ?? '').trim() || undefined,
                            }),
                          'Auction date & time saved'
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Save Date
                    </button>
                    {(editScheduledAt ?? auction.scheduledAt) && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditScheduledAt('');
                          void handleAction(
                            () =>
                              auctionService.updateAuctionSettings(auction.id, {
                                scheduledAt: undefined,
                              }),
                            'Auction date & time cleared'
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-300">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Min Squad</label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={editMinSquad ?? String(auction.minSquadSize)}
                        onChange={(e) => setEditMinSquad(e.target.value)}
                        className="w-full rounded-lg bg-[#070a10] px-3 py-1.5 border border-white/15 text-xs font-bold text-white outline-none focus:border-red-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Max Squad</label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={editMaxSquad ?? String(auction.maxSquadSize)}
                        onChange={(e) => setEditMaxSquad(e.target.value)}
                        className="w-full rounded-lg bg-[#070a10] px-3 py-1.5 border border-white/15 text-xs font-bold text-white outline-none focus:border-red-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Default Purse ({auction.currencyLabel})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={editDefaultPurse ?? String(auction.defaultPurse)}
                        onChange={(e) => setEditDefaultPurse(e.target.value)}
                        className="w-full rounded-lg bg-[#070a10] px-3 py-1.5 border border-white/15 text-xs font-bold text-white outline-none focus:border-red-500"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const rawMin = (editMinSquad ?? String(auction.minSquadSize)).trim();
                      const rawMax = (editMaxSquad ?? String(auction.maxSquadSize)).trim();
                      const rawPurse = (editDefaultPurse ?? String(auction.defaultPurse)).trim();
                      const minSquadSize = rawMin ? Math.floor(Number(rawMin)) : NaN;
                      const maxSquadSize = rawMax ? Math.floor(Number(rawMax)) : NaN;
                      const defaultPurse = rawPurse ? Math.floor(Number(rawPurse)) : NaN;
                      if (!Number.isFinite(minSquadSize) || minSquadSize < 1) {
                        notify('Min Squad must be at least 1');
                        return;
                      }
                      if (!Number.isFinite(maxSquadSize) || maxSquadSize < minSquadSize) {
                        notify('Max Squad must be greater than or equal to Min Squad');
                        return;
                      }
                      if (!Number.isFinite(defaultPurse) || defaultPurse < 0) {
                        notify('Default Purse cannot be negative');
                        return;
                      }
                      void handleAction(async (latest, applyOpt) => {
                        const updated = await auctionService.updateAuctionSettings(
                          auction.id,
                          { minSquadSize, maxSquadSize, defaultPurse },
                          latest,
                          applyOpt
                        );
                        setEditMinSquad(null);
                        setEditMaxSquad(null);
                        setEditDefaultPurse(null);
                        return updated;
                      }, 'Tournament rules updated');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Save Rules
                  </button>
                </div>
              </div>
            </div>

            {/* Category & Wallet Mode Rules */}
            <div className="lg:col-span-2 broadcast-panel rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-white">Category &amp; Wallet Mode Rules</h3>
                  <p className="text-xs text-slate-400">
                    Use one shared wallet across all categories, or give each category its own
                    dedicated wallet &amp; squad limits.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const cats = orderedCategories.length > 0 ? orderedCategories : ['Marquee', 'Gold'];
                    const baseConfigs: CategoryConfig[] = cats.map((name) => {
                      const existing = (editCatConfigs ?? auction.categoryConfigs ?? []).find(
                        (c) => c.name.toLowerCase() === name.toLowerCase()
                      );
                      return (
                        existing ?? {
                          name,
                          budgetPerTeam: Math.round(auction.defaultPurse / cats.length),
                          minPlayers: 1,
                          maxPlayers: auction.maxSquadSize,
                          lowestBasePrice: 0,
                        }
                      );
                    });
                    setEditCatConfigs(baseConfigs);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/5 border border-white/10 hover:bg-white/10 cursor-pointer"
                >
                  Auto-Populate from Players
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="walletMode"
                    checked={(editWalletMode ?? auction.walletMode ?? 'shared') === 'shared'}
                    onChange={() => setEditWalletMode('shared')}
                  />
                  <span>Single Shared Wallet</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="walletMode"
                    checked={(editWalletMode ?? auction.walletMode ?? 'shared') === 'category'}
                    onChange={() => setEditWalletMode('category')}
                  />
                  <span>Category-Wise Separate Wallets</span>
                </label>
                {(editWalletMode ?? auction.walletMode ?? 'shared') === 'category' && (
                  <label className="inline-flex items-center gap-2 cursor-pointer text-amber-300">
                    <input
                      type="checkbox"
                      checked={editRollover ?? auction.rolloverCategoryBalance ?? false}
                      onChange={(e) => setEditRollover(e.target.checked)}
                    />
                    <span>Roll over unspent balance to next category</span>
                  </label>
                )}
              </div>

              {(editCatConfigs ?? auction.categoryConfigs ?? []).length > 0 && (
                <div className="space-y-2">
                  <div className="hidden sm:grid sm:grid-cols-6 gap-2 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Category Name</span>
                    <span>Budget / Team</span>
                    <span>Base Price</span>
                    <span>Min Players</span>
                    <span>Max Players</span>
                    <span className="text-right">Action</span>
                  </div>
                  {(editCatConfigs ?? auction.categoryConfigs ?? []).map((cfg, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center rounded-xl bg-[#070a10] border border-white/10 p-3 text-xs"
                    >
                      <div>
                        <span className="sm:hidden block text-[10px] text-slate-400 mb-0.5">
                          Category Name
                        </span>
                        <input
                          value={cfg.name}
                          onChange={(e) => {
                            const list = [...(editCatConfigs ?? auction.categoryConfigs ?? [])];
                            list[idx] = { ...cfg, name: e.target.value };
                            setEditCatConfigs(list);
                          }}
                          placeholder="Category"
                          className="w-full rounded bg-slate-900 border border-white/15 px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <span className="sm:hidden block text-[10px] text-slate-400 mb-0.5">
                          Budget / Team
                        </span>
                        <input
                          type="number"
                          value={cfg.budgetPerTeam}
                          onChange={(e) => {
                            const list = [...(editCatConfigs ?? auction.categoryConfigs ?? [])];
                            list[idx] = { ...cfg, budgetPerTeam: Number(e.target.value) };
                            setEditCatConfigs(list);
                          }}
                          placeholder="Budget/Team"
                          className="w-full rounded bg-slate-900 border border-white/15 px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <span className="sm:hidden block text-[10px] text-slate-400 mb-0.5">
                          Base Price
                        </span>
                        <input
                          type="number"
                          value={cfg.lowestBasePrice}
                          onChange={(e) => {
                            const list = [...(editCatConfigs ?? auction.categoryConfigs ?? [])];
                            list[idx] = { ...cfg, lowestBasePrice: Number(e.target.value) };
                            setEditCatConfigs(list);
                          }}
                          placeholder="Base Price"
                          className="w-full rounded bg-slate-900 border border-white/15 px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <span className="sm:hidden block text-[10px] text-slate-400 mb-0.5">
                          Min Players
                        </span>
                        <input
                          type="number"
                          value={cfg.minPlayers}
                          onChange={(e) => {
                            const list = [...(editCatConfigs ?? auction.categoryConfigs ?? [])];
                            list[idx] = { ...cfg, minPlayers: Number(e.target.value) };
                            setEditCatConfigs(list);
                          }}
                          placeholder="Min Players"
                          className="w-full rounded bg-slate-900 border border-white/15 px-2 py-1.5"
                        />
                      </div>
                      <div>
                        <span className="sm:hidden block text-[10px] text-slate-400 mb-0.5">
                          Max Players
                        </span>
                        <input
                          type="number"
                          value={cfg.maxPlayers}
                          onChange={(e) => {
                            const list = [...(editCatConfigs ?? auction.categoryConfigs ?? [])];
                            list[idx] = { ...cfg, maxPlayers: Number(e.target.value) };
                            setEditCatConfigs(list);
                          }}
                          placeholder="Max Players"
                          className="w-full rounded bg-slate-900 border border-white/15 px-2 py-1.5"
                        />
                      </div>
                      <div className="flex justify-end col-span-2 sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => {
                            const list = (editCatConfigs ?? auction.categoryConfigs ?? []).filter(
                              (_, i) => i !== idx
                            );
                            setEditCatConfigs(list);
                          }}
                          className="p-1.5 rounded text-red-400 hover:bg-red-500/15 cursor-pointer"
                          aria-label={`Remove ${cfg.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  handleAction(
                    () =>
                      auctionService.updateCategorySettings(auction.id, {
                        walletMode: editWalletMode ?? auction.walletMode ?? 'shared',
                        rolloverCategoryBalance:
                          editRollover ?? auction.rolloverCategoryBalance ?? false,
                        categoryConfigs: editCatConfigs ?? auction.categoryConfigs ?? [],
                      }),
                    'Category & wallet rules saved'
                  )
                }
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
              >
                Save Category Rules
              </button>
            </div>

            {/* Sound Effects Preview */}
            <div className="lg:col-span-2 broadcast-panel rounded-2xl p-5 space-y-3">
              <div>
                <h3 className="font-bold text-white">Sound Effects Preview (public/sounds/*.wav)</h3>
                <p className="text-xs text-slate-400">
                  Listen to each sound effect below. To customize any sound, replace the matching{' '}
                  <code>.wav</code> file inside <code>public/sounds/</code>.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {SOUND_CATALOG.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={async () => {
                      await unlockAudio();
                      playSound(s.key);
                    }}
                    className="flex items-center justify-between rounded-xl bg-[#070a10] border border-white/10 px-3 py-2.5 text-left text-xs hover:border-red-500/50 cursor-pointer transition"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-white truncate">{s.label}</div>
                      <div className="text-[10px] text-slate-500 truncate">{s.file}</div>
                    </div>
                    <Play className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
