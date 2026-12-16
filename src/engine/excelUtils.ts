import * as XLSX from 'xlsx';
import { formatPlayerRoles } from './auctionMath';
import type { Auction, Player, PlayerRole, Team } from './types';

export interface ParsedPlayerInput {
  name: string;
  role: PlayerRole;
  categorySet: string;
  basePrice: number;
  photoUrl: string | null;
  stats: {
    secondaryRoles?: PlayerRole[];
    srNo?: number;
    formNo?: number;
    villageName?: string;
    mobileNo?: string;
    age?: number;
    battingStyle?: string;
    bowlingStyle?: string;
    matches?: number;
    runs?: number;
    wickets?: number;
    city?: string;
  };
}

export interface ExcelParseResult {
  validPlayers: ParsedPlayerInput[];
  errors: { rowNumber: number; message: string }[];
}

const ROLE_MAP: Record<string, PlayerRole> = {
  batsman: 'Batsman',
  batter: 'Batsman',
  bat: 'Batsman',
  bowler: 'Bowler',
  bowl: 'Bowler',
  'all-rounder': 'All-Rounder',
  'all rounder': 'All-Rounder',
  allrounder: 'All-Rounder',
  ar: 'All-Rounder',
  wicketkeeper: 'Wicketkeeper',
  'wicket keeper': 'Wicketkeeper',
  'wicket-keeper': 'Wicketkeeper',
  wk: 'Wicketkeeper',
  keeper: 'Wicketkeeper',
};

export function normalizeRole(raw: unknown): PlayerRole | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase();
  return ROLE_MAP[key] ?? null;
}

const DUAL_ROLE_ALIASES: Record<string, PlayerRole[]> = {
  'wk-bat': ['Batsman', 'Wicketkeeper'],
  'wk bat': ['Batsman', 'Wicketkeeper'],
  'wk-batsman': ['Batsman', 'Wicketkeeper'],
  'wk batsman': ['Batsman', 'Wicketkeeper'],
  'wicketkeeper-batsman': ['Batsman', 'Wicketkeeper'],
  'wicketkeeper batsman': ['Batsman', 'Wicketkeeper'],
  'wicket keeper batsman': ['Batsman', 'Wicketkeeper'],
  'batsman-wk': ['Batsman', 'Wicketkeeper'],
  'batsman-wicketkeeper': ['Batsman', 'Wicketkeeper'],
  'batting wicketkeeper': ['Batsman', 'Wicketkeeper'],
};

/**
 * Parses single or combined role strings (e.g. "Batsman + Wicketkeeper", "WK-Batsman")
 * into a primary role and optional deduplicated secondaryRoles.
 */
export function parsePlayerRoles(
  raw: unknown
): { role: PlayerRole; secondaryRoles?: PlayerRole[] } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const single = normalizeRole(trimmed);
  if (single) return { role: single };

  const alias = DUAL_ROLE_ALIASES[trimmed.toLowerCase()];
  if (alias) {
    return { role: alias[0], secondaryRoles: alias.slice(1) };
  }

  const parts = trimmed
    .split(/\s*(?:\+|\/|&|,|\||\band\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length < 2) return null;

  const collected: PlayerRole[] = [];
  for (const part of parts) {
    const parsed = normalizeRole(part);
    if (!parsed) return null;
    if (!collected.includes(parsed)) collected.push(parsed);
  }

  return collected.length > 0
    ? {
        role: collected[0],
        ...(collected.length > 1 ? { secondaryRoles: collected.slice(1) } : {}),
      }
    : null;
}

function getField(row: Record<string, unknown>, keys: string[]): unknown {
  const rowKeys = Object.keys(row);
  for (const k of keys) {
    const found = rowKeys.find((rk) => rk.trim().toLowerCase() === k.toLowerCase());
    if (found !== undefined && row[found] !== undefined && row[found] !== '') {
      return row[found];
    }
  }
  return undefined;
}

function toOptionalNumber(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(String(val).replace(/,/g, '').trim());
  return Number.isFinite(num) ? num : undefined;
}

export function parsePlayerRows(
  rows: Record<string, unknown>[],
  headerRowNumber = 1
): ExcelParseResult {
  const validPlayers: ParsedPlayerInput[] = [];
  const errors: { rowNumber: number; message: string }[] = [];

  rows.forEach((row, index) => {
    const hasAnyValue = Object.entries(row).some(
      ([k, v]) => !k.startsWith('__EMPTY') && v !== undefined && v !== null && String(v).trim() !== ''
    );
    if (!hasAnyValue) return;

    const rowNumber = index + headerRowNumber + 1;
    const rawName = getField(row, ['Player Name', 'Name', 'Player']);
    const name = typeof rawName === 'string' ? rawName.trim() : String(rawName ?? '').trim();

    if (!name) {
      errors.push({ rowNumber, message: 'Missing player Name' });
      return;
    }

    const rawRole = getField(row, ['Role', 'Player Role', 'Type']);
    const rawRoleStr = rawRole === undefined || rawRole === null ? '' : String(rawRole).trim();
    const parsedRoles =
      rawRoleStr === ''
        ? { role: 'All-Rounder' as PlayerRole, secondaryRoles: undefined }
        : parsePlayerRoles(rawRoleStr);
    if (!parsedRoles) {
      errors.push({
        rowNumber,
        message: `Invalid Role "${rawRoleStr}" (use Batsman, Bowler, All-Rounder, Wicketkeeper, or combinations like Batsman + Wicketkeeper)`,
      });
      return;
    }
    const { role, secondaryRoles } = parsedRoles;

    const rawBasePrice = getField(row, ['Base Price', 'BasePrice', 'Base']);
    const rawBaseStr =
      rawBasePrice === undefined || rawBasePrice === null ? '' : String(rawBasePrice).trim();
    const basePrice = rawBaseStr === '' ? 0 : toOptionalNumber(rawBasePrice);
    if (basePrice === undefined || basePrice < 0) {
      errors.push({ rowNumber, message: 'Invalid Base Price' });
      return;
    }

    const rawCategory = getField(row, ['Group', 'Category', 'Set', 'Category/Set', 'Tier', 'Grade']);
    const categorySet = rawCategory ? String(rawCategory).trim() : 'General';

    const rawPhoto = getField(row, ['Player Photo', 'Photo URL', 'Photo', 'Image URL', 'Image']);
    const photoUrl = rawPhoto ? String(rawPhoto).trim() : null;

    const srNo = toOptionalNumber(getField(row, ['SR NO', 'SR NO.', 'SR. NO.', 'SR', 'S.NO', 'S NO']));
    const formNo = toOptionalNumber(getField(row, ['FORM NO', 'FORM NO.', 'FORM']));
    const rawVillage = getField(row, ['Village Name', 'Village', 'City', 'Location', 'Home']);
    const villageName = rawVillage ? String(rawVillage).trim() : undefined;
    const rawMobile = getField(row, ['Mobile No', 'Mobile No.', 'Mobile', 'Phone', 'Contact']);
    const mobileNo = rawMobile !== undefined ? String(rawMobile).trim() : undefined;
    const age = toOptionalNumber(getField(row, ['Age']));

    const battingStyle = getField(row, ['Batting Style', 'Batting']);
    const bowlingStyle = getField(row, ['Bowling Style', 'Bowling']);

    validPlayers.push({
      name,
      role,
      categorySet,
      basePrice,
      photoUrl,
      stats: {
        ...(secondaryRoles?.length ? { secondaryRoles } : {}),
        srNo,
        formNo,
        villageName,
        mobileNo: mobileNo || undefined,
        age,
        battingStyle: battingStyle ? String(battingStyle).trim() : undefined,
        bowlingStyle: bowlingStyle ? String(bowlingStyle).trim() : undefined,
        matches: toOptionalNumber(getField(row, ['Matches', 'Mat'])),
        runs: toOptionalNumber(getField(row, ['Runs'])),
        wickets: toOptionalNumber(getField(row, ['Wickets', 'Wkts'])),
        city: villageName,
      },
    });
  });

  return { validPlayers, errors };
}

export function extractSheetRowsWithHeader(sheet: XLSX.WorkSheet): {
  rows: Record<string, unknown>[];
  headerRowNumber: number;
} {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  const headerTargets = new Set(['player name', 'name', 'player']);
  let headerIdx = 0;

  for (let i = 0; i < Math.min(matrix.length, 15); i++) {
    const row = matrix[i];
    if (!Array.isArray(row)) continue;
    const hasPlayerHeader = row.some(
      (cell) => typeof cell === 'string' && headerTargets.has(cell.trim().toLowerCase())
    );
    if (hasPlayerHeader) {
      headerIdx = i;
      break;
    }
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    range: headerIdx,
    defval: '',
  });
  return { rows, headerRowNumber: headerIdx + 1 };
}

export async function parsePlayerExcelFile(file: File): Promise<ExcelParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    return { validPlayers: [], errors: [{ rowNumber: 1, message: 'Workbook has no sheets' }] };
  }
  const sheet = workbook.Sheets[firstSheet];
  const { rows, headerRowNumber } = extractSheetRowsWithHeader(sheet);
  return parsePlayerRows(rows, headerRowNumber);
}

export function buildPlayerTemplateWorkbook(): XLSX.WorkBook {
  const sampleRows = [
    {
      'SR NO': 1,
      'FORM NO': 29,
      GROUP: 'A',
      'PLAYER NAME': 'Aarav Sharma',
      'VILLAGE NAME': 'Moriya',
      'MOBILE NO': '9876543210',
      Role: 'Batsman',
      Age: 24,
      'Base Price': 500,
      'Player Photo': '',
    },
    {
      'SR NO': 2,
      'FORM NO': 14,
      GROUP: 'B',
      'PLAYER NAME': 'Rohan Verma',
      'VILLAGE NAME': 'Mengal',
      'MOBILE NO': '9876543211',
      Role: 'All-Rounder',
      Age: 26,
      'Base Price': 400,
      'Player Photo': '',
    },
    {
      'SR NO': 3,
      'FORM NO': 72,
      GROUP: 'C',
      'PLAYER NAME': 'Vikram Patel',
      'VILLAGE NAME': 'Salemkot',
      'MOBILE NO': '9876543212',
      Role: 'Bowler',
      Age: 22,
      'Base Price': 300,
      'Player Photo': '',
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'FULL LIST');
  return wb;
}

export function downloadPlayerTemplate(): void {
  const wb = buildPlayerTemplateWorkbook();
  XLSX.writeFile(wb, 'cricket_auction_players_template.xlsx');
}

const SQUAD_SHEET_HEADERS = [
  '#',
  'FORM NO',
  'PLAYER NAME',
  'CATEGORY',
  'AGE',
  'MOBILE NO',
  'VILLAGE NAME',
  'ROLE',
  'PTS (PURCHASE)',
];

function formatExportCategory(categorySet: string): string {
  const cleaned = categorySet.replace(/\s*\(Accelerated\)\s*/gi, '').trim();
  return cleaned || categorySet;
}

function buildSquadWorksheet(teams: Team[], players: Player[]): XLSX.WorkSheet {
  const aoa: unknown[][] = [];
  const merges: XLSX.Range[] = [];

  teams.forEach((team, tIdx) => {
    const squad = players.filter((p) => p.status === 'sold' && p.soldToTeamId === team.id);
    const tshirtText = team.tshirtColor?.trim() || 'Not Set';
    const headingRowIdx = aoa.length;
    aoa.push([`${team.name} (${team.shortCode}) — T-Shirt Colour: ${tshirtText}`]);
    merges.push({
      s: { r: headingRowIdx, c: 0 },
      e: { r: headingRowIdx, c: SQUAD_SHEET_HEADERS.length - 1 },
    });

    aoa.push([...SQUAD_SHEET_HEADERS]);

    if (squad.length === 0) {
      aoa.push(['-', '', 'No players bought yet', '', '', '', '', '', '']);
    } else {
      squad.forEach((p, idx) => {
        aoa.push([
          idx + 1,
          p.stats?.formNo ?? '',
          p.name,
          formatExportCategory(p.categorySet),
          p.stats?.age ?? '',
          p.stats?.mobileNo ? String(p.stats.mobileNo) : '',
          p.stats?.villageName ?? p.stats?.city ?? '',
          formatPlayerRoles(p),
          p.soldPrice ?? 0,
        ]);
      });
    }

    if (tIdx + 1 < teams.length) {
      aoa.push([]);
    }
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  if (merges.length > 0) {
    ws['!merges'] = merges;
  }
  ws['!cols'] = [
    { wch: 5 },
    { wch: 10 },
    { wch: 26 },
    { wch: 12 },
    { wch: 7 },
    { wch: 15 },
    { wch: 16 },
    { wch: 24 },
    { wch: 16 },
  ];
  return ws;
}

export function buildAuctionExportWorkbook(
  _auction: Auction,
  teams: Team[],
  players: Player[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const squadWs = buildSquadWorksheet(teams, players);
  XLSX.utils.book_append_sheet(wb, squadWs, 'Team Squads');

  const allPlayerRows = players.map((p) => {
    const soldTeam = p.soldToTeamId ? teamMap.get(p.soldToTeamId) : undefined;
    return {
      'SR NO': p.stats?.srNo ?? '',
      'FORM NO': p.stats?.formNo ?? '',
      'PLAYER NAME': p.name,
      CATEGORY: formatExportCategory(p.categorySet),
      AGE: p.stats?.age ?? '',
      'MOBILE NO': p.stats?.mobileNo ? String(p.stats.mobileNo) : '',
      'VILLAGE NAME': p.stats?.villageName ?? p.stats?.city ?? '',
      ROLE: formatPlayerRoles(p),
      'BASE PRICE': p.basePrice,
      STATUS: p.status.toUpperCase(),
      TEAM: soldTeam?.name ?? '',
      'T-SHIRT COLOUR': soldTeam?.tshirtColor ?? '',
      'PTS (PURCHASE)': p.soldPrice ?? '',
    };
  });
  const allWs = XLSX.utils.json_to_sheet(allPlayerRows);
  allWs['!cols'] = [
    { wch: 8 },
    { wch: 10 },
    { wch: 26 },
    { wch: 12 },
    { wch: 7 },
    { wch: 15 },
    { wch: 16 },
    { wch: 24 },
    { wch: 12 },
    { wch: 10 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, allWs, 'All Players');

  const summaryRows = teams.map((team) => {
    const squad = players.filter((p) => p.status === 'sold' && p.soldToTeamId === team.id);
    const spent = squad.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);
    return {
      Team: team.name,
      Code: team.shortCode,
      'T-Shirt Colour': team.tshirtColor?.trim() || '-',
      Owner: team.ownerName,
      'Initial Purse': team.initialPurse,
      Spent: spent,
      'Remaining Purse': team.remainingPurse,
      'Players Bought': squad.length,
    };
  });
  const summaryWs = XLSX.utils.json_to_sheet(summaryRows);
  summaryWs['!cols'] = [
    { wch: 24 },
    { wch: 8 },
    { wch: 18 },
    { wch: 32 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');

  return wb;
}

export function exportAuctionToExcel(
  auction: Auction,
  teams: Team[],
  players: Player[]
): void {
  const wb = buildAuctionExportWorkbook(auction, teams, players);
  const safeName = auction.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  XLSX.writeFile(wb, `${safeName}_results.xlsx`);
}

export function buildSingleTeamWorkbook(
  auction: Auction,
  team: Team,
  players: Player[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const squad = players.filter((p) => p.status === 'sold' && p.soldToTeamId === team.id);
  const spent = squad.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);

  const squadWs = buildSquadWorksheet([team], players);
  XLSX.utils.book_append_sheet(wb, squadWs, 'Squad Players');

  const summaryRows = [
    {
      Tournament: auction.name,
      Team: team.name,
      Code: team.shortCode,
      'T-Shirt Colour': team.tshirtColor?.trim() || '-',
      Owner: team.ownerName || '-',
      'Initial Purse': team.initialPurse,
      'Total Spent': spent,
      'Remaining Purse': team.remainingPurse,
      'Players Bought': squad.length,
    },
  ];
  const teamSummaryWs = XLSX.utils.json_to_sheet(summaryRows);
  teamSummaryWs['!cols'] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 8 },
    { wch: 18 },
    { wch: 32 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, teamSummaryWs, 'Team Summary');

  return wb;
}

export function exportSingleTeamToExcel(
  auction: Auction,
  team: Team,
  players: Player[]
): void {
  const wb = buildSingleTeamWorkbook(auction, team, players);
  const safeTeam = team.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  XLSX.writeFile(wb, `${safeTeam}_squad.xlsx`);
}

export { buildTeamShareText } from './auctionMath';
