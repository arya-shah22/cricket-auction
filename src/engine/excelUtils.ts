import * as XLSX from 'xlsx';
import type { Auction, Player, PlayerRole, Team } from './types';

export interface ParsedPlayerInput {
  name: string;
  role: PlayerRole;
  categorySet: string;
  basePrice: number;
  photoUrl: string | null;
  stats: {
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
    const role: PlayerRole | null = rawRoleStr === '' ? 'All-Rounder' : normalizeRole(rawRoleStr);
    if (!role) {
      errors.push({
        rowNumber,
        message: `Invalid Role "${rawRoleStr}" (use Batsman, Bowler, All-Rounder, or Wicketkeeper)`,
      });
      return;
    }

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

export function buildAuctionExportWorkbook(
  _auction: Auction,
  teams: Team[],
  players: Player[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const summaryRows = teams.map((team) => {
    const squad = players.filter((p) => p.status === 'sold' && p.soldToTeamId === team.id);
    const spent = squad.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);
    return {
      Team: team.name,
      Code: team.shortCode,
      Owner: team.ownerName,
      'Initial Purse': team.initialPurse,
      Spent: spent,
      'Remaining Purse': team.remainingPurse,
      'Players Bought': squad.length,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

  const squadRows: Record<string, unknown>[] = [];
  for (const team of teams) {
    const squad = players.filter((p) => p.status === 'sold' && p.soldToTeamId === team.id);
    for (const p of squad) {
      squadRows.push({
        Team: team.name,
        Player: p.name,
        Role: p.role,
        Category: p.categorySet,
        'Base Price': p.basePrice,
        'Sold Price': p.soldPrice ?? 0,
      });
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(squadRows), 'Team Squads');

  const allPlayerRows = players.map((p) => ({
    'SR NO': p.stats?.srNo ?? '',
    'FORM NO': p.stats?.formNo ?? '',
    GROUP: p.categorySet,
    'PLAYER NAME': p.name,
    'VILLAGE NAME': p.stats?.villageName ?? p.stats?.city ?? '',
    'MOBILE NO': p.stats?.mobileNo ?? '',
    Role: p.role,
    Age: p.stats?.age ?? '',
    'Base Price': p.basePrice,
    Status: p.status.toUpperCase(),
    'Sold To': p.soldToTeamId ? (teamMap.get(p.soldToTeamId)?.name ?? '') : '',
    'Sold Price': p.soldPrice ?? '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allPlayerRows), 'All Players');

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

  const summaryRows = [
    {
      Tournament: auction.name,
      Team: team.name,
      Code: team.shortCode,
      Owner: team.ownerName || '-',
      'Initial Purse': team.initialPurse,
      'Total Spent': spent,
      'Remaining Purse': team.remainingPurse,
      'Players Bought': squad.length,
    },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Team Summary');

  const squadRows = squad.map((p, idx) => ({
    '#': idx + 1,
    'FORM NO': p.stats?.formNo ?? '',
    Player: p.name,
    'VILLAGE NAME': p.stats?.villageName ?? p.stats?.city ?? '',
    'MOBILE NO': p.stats?.mobileNo ?? '',
    Role: p.role,
    Age: p.stats?.age ?? '',
    Group: p.categorySet,
    'Base Price': p.basePrice,
    'Sold Price': p.soldPrice ?? 0,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      squadRows.length > 0 ? squadRows : [{ Info: 'No players bought yet' }]
    ),
    'Squad Players'
  );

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

export function buildTeamShareText(
  auction: Auction,
  team: Team,
  players: Player[]
): string {
  const squad = players.filter((p) => p.status === 'sold' && p.soldToTeamId === team.id);
  const spent = squad.reduce((sum, p) => sum + (p.soldPrice ?? 0), 0);
  const cur = auction.currencyLabel ? `${auction.currencyLabel} ` : '';
  const lines = [
    `*${auction.name}*`,
    `Team: *${team.name} (${team.shortCode})*`,
    `Owner: ${team.ownerName || '-'}`,
    `Squad: ${squad.length}/${auction.maxSquadSize} | Spent: ${cur}${spent.toLocaleString('en-IN')} | Remaining: ${cur}${team.remainingPurse.toLocaleString('en-IN')}`,
    '',
    '*Players:*',
    ...(squad.length > 0
      ? squad.map(
          (p, i) =>
            `${i + 1}. ${p.name} (${p.role}) - ${cur}${(p.soldPrice ?? 0).toLocaleString('en-IN')}`
        )
      : ['No players bought yet.']),
  ];
  return lines.join('\n');
}
