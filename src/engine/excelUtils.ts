import * as XLSX from 'xlsx';
import type { Auction, Player, PlayerRole, Team } from './types';

export interface ParsedPlayerInput {
  name: string;
  role: PlayerRole;
  categorySet: string;
  basePrice: number;
  photoUrl: string | null;
  stats: {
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

export function parsePlayerRows(rows: Record<string, unknown>[]): ExcelParseResult {
  const validPlayers: ParsedPlayerInput[] = [];
  const errors: { rowNumber: number; message: string }[] = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 2; // 1-indexed + header row
    const rawName = getField(row, ['Name', 'Player Name', 'Player']);
    const name = typeof rawName === 'string' ? rawName.trim() : String(rawName ?? '').trim();

    if (!name) {
      errors.push({ rowNumber, message: 'Missing player Name' });
      return;
    }

    const rawRole = getField(row, ['Role', 'Player Role', 'Type']);
    const role = normalizeRole(rawRole);
    if (!role) {
      errors.push({
        rowNumber,
        message: `Invalid Role "${String(rawRole ?? '')}" (use Batsman, Bowler, All-Rounder, or Wicketkeeper)`,
      });
      return;
    }

    const rawBasePrice = getField(row, ['Base Price', 'BasePrice', 'Base']);
    const basePrice = toOptionalNumber(rawBasePrice);
    if (basePrice === undefined || basePrice < 0) {
      errors.push({ rowNumber, message: 'Invalid or missing Base Price' });
      return;
    }

    const rawCategory = getField(row, ['Category', 'Set', 'Category/Set', 'Tier']);
    const categorySet = rawCategory ? String(rawCategory).trim() : 'General';

    const rawPhoto = getField(row, ['Photo URL', 'Photo', 'Image URL', 'Image']);
    const photoUrl = rawPhoto ? String(rawPhoto).trim() : null;

    const battingStyle = getField(row, ['Batting Style', 'Batting']);
    const bowlingStyle = getField(row, ['Bowling Style', 'Bowling']);
    const city = getField(row, ['City', 'Location', 'Home']);

    validPlayers.push({
      name,
      role,
      categorySet,
      basePrice,
      photoUrl,
      stats: {
        battingStyle: battingStyle ? String(battingStyle).trim() : undefined,
        bowlingStyle: bowlingStyle ? String(bowlingStyle).trim() : undefined,
        matches: toOptionalNumber(getField(row, ['Matches', 'Mat'])),
        runs: toOptionalNumber(getField(row, ['Runs'])),
        wickets: toOptionalNumber(getField(row, ['Wickets', 'Wkts'])),
        city: city ? String(city).trim() : undefined,
      },
    });
  });

  return { validPlayers, errors };
}

export async function parsePlayerExcelFile(file: File): Promise<ExcelParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    return { validPlayers: [], errors: [{ rowNumber: 1, message: 'Workbook has no sheets' }] };
  }
  const sheet = workbook.Sheets[firstSheet];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  return parsePlayerRows(rows);
}

export function buildPlayerTemplateWorkbook(): XLSX.WorkBook {
  const sampleRows = [
    {
      Name: 'Aarav Sharma',
      Role: 'Batsman',
      Category: 'Platinum',
      'Base Price': 500,
      'Photo URL': '',
    },
    {
      Name: 'Rohan Verma',
      Role: 'All-Rounder',
      Category: 'Platinum',
      'Base Price': 500,
      'Photo URL': '',
    },
    {
      Name: 'Vikram Patel',
      Role: 'Bowler',
      Category: 'Gold',
      'Base Price': 300,
      'Photo URL': '',
    },
    {
      Name: 'Kabir Nair',
      Role: 'Wicketkeeper',
      Category: 'Gold',
      'Base Price': 300,
      'Photo URL': '',
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Players');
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
    Name: p.name,
    Role: p.role,
    Category: p.categorySet,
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
    Player: p.name,
    Role: p.role,
    Category: p.categorySet,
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
