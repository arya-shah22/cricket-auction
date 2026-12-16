import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import {
  buildAuctionExportWorkbook,
  buildPlayerTemplateWorkbook,
  buildSingleTeamWorkbook,
  buildTeamShareText,
  extractSheetRowsWithHeader,
  parsePlayerRows,
} from '../excelUtils';
import { createDemoBundle } from '../../services/demoData';

describe('excelUtils', () => {
  it('parses valid player rows and reports invalid rows', () => {
    const rows = [
      { Name: 'Virat K', Role: 'Batsman', Category: 'Marquee', 'Base Price': 1000, Runs: 1500 },
      { Name: 'Jasprit B', Role: 'bowl', Category: 'Platinum', 'Base Price': 800, Wickets: 45 },
      { Name: '', Role: 'Batsman', 'Base Price': 200 },
      { Name: 'Bad Role', Role: 'Coach', 'Base Price': 200 },
    ];

    const res = parsePlayerRows(rows);
    expect(res.validPlayers).toHaveLength(2);
    expect(res.validPlayers[0].role).toBe('Batsman');
    expect(res.validPlayers[1].role).toBe('Bowler');
    expect(res.errors).toHaveLength(2);
    expect(res.errors[0].rowNumber).toBe(4);
    expect(res.errors[1].rowNumber).toBe(5);
  });

  it('extracts BPL-style sheet with title banner rows above header and maps all 10 columns', () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ['', 'BARGAM PREMIER LEAGUE - 2027 (BPL 4)'],
      [],
      ['', 'SR NO', 'FORM NO', 'GROUP', 'PLAYER NAME', 'VILLAGE NAME', 'MOBILE NO', 'Role', 'Age', 'Base Price', 'Player Photo'],
      ['', 1, 29, 'A', 'NEEL S MEHTA', 'MENGAL', '9173382314', 'All-Rounder', 25, 500, 'https://example.com/neel.jpg'],
      ['', 2, 3, 'B', 'AVI GANDHI', 'MORIYA', '8866207831', 'Batsman', 22, 300, ''],
    ]);

    const { rows, headerRowNumber } = extractSheetRowsWithHeader(sheet);
    expect(headerRowNumber).toBe(3);

    const res = parsePlayerRows(rows, headerRowNumber);
    expect(res.errors).toHaveLength(0);
    expect(res.validPlayers).toHaveLength(2);
    expect(res.validPlayers[0]).toMatchObject({
      name: 'NEEL S MEHTA',
      role: 'All-Rounder',
      categorySet: 'A',
      basePrice: 500,
      photoUrl: 'https://example.com/neel.jpg',
      stats: {
        srNo: 1,
        formNo: 29,
        villageName: 'MENGAL',
        mobileNo: '9173382314',
        age: 25,
      },
    });
    expect(res.validPlayers[1].categorySet).toBe('B');
    expect(res.validPlayers[1].photoUrl).toBeNull();
  });

  it('allows importing 6-column BPL sheet with pending Role and Base Price columns', () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ['', 'BARGAM PREMIER LEAGUE - 2027 (BPL 4)'],
      [],
      ['', 'SR NO', 'FORM NO', 'GROUP', 'PLAYER NAME', 'VILLAGE NAME', 'MOBILE NO'],
      ['', 1, 29, 'A', 'NEEL S MEHTA', 'MENGAL', '9173382314'],
      ['', 77, 77, 'C', 'VIRAG MANISHBHAI MEHTA', 'SALEMKOT', ''],
    ]);

    const { rows, headerRowNumber } = extractSheetRowsWithHeader(sheet);
    const res = parsePlayerRows(rows, headerRowNumber);
    expect(res.errors).toHaveLength(0);
    expect(res.validPlayers).toHaveLength(2);
    expect(res.validPlayers[0]).toMatchObject({
      name: 'NEEL S MEHTA',
      role: 'All-Rounder',
      categorySet: 'A',
      basePrice: 0,
      photoUrl: null,
    });
    expect(res.validPlayers[1].stats.mobileNo).toBeUndefined();
  });

  it('builds template and export workbooks with expected sheets', () => {
    const templateWb = buildPlayerTemplateWorkbook();
    expect(templateWb.SheetNames).toContain('FULL LIST');

    const demo = createDemoBundle();
    const exportWb = buildAuctionExportWorkbook(demo.auction, demo.teams, demo.players);
    expect(exportWb.SheetNames).toEqual(['Team Squads', 'All Players', 'Summary']);

    const teamWb = buildSingleTeamWorkbook(demo.auction, demo.teams[0], demo.players);
    expect(teamWb.SheetNames).toEqual(['Squad Players', 'Team Summary']);

    const shareText = buildTeamShareText(demo.auction, demo.teams[0], demo.players);
    expect(shareText).toContain(demo.teams[0].name);
    expect(shareText).toContain('Players:');
  });

  it('parses multi-role combinations like Batsman + Wicketkeeper and WK-Batsman cleanly', () => {
    const res = parsePlayerRows([
      { Name: 'KL Rahul', Role: 'Batsman + Wicketkeeper', Category: 'A', 'Base Price': 1000 },
      { Name: 'Rishabh Pant', Role: 'WK-Batsman', Category: 'A', 'Base Price': 1000 },
      { Name: 'Multi Skill', Role: 'Bowler / Batsman', Category: 'B', 'Base Price': 500 },
      { Name: 'Invalid Combo', Role: 'Batsman + Coach', Category: 'B', 'Base Price': 500 },
    ]);
    expect(res.validPlayers).toHaveLength(3);
    expect(res.validPlayers[0].role).toBe('Batsman');
    expect(res.validPlayers[0].stats.secondaryRoles).toEqual(['Wicketkeeper']);
    expect(res.validPlayers[1].role).toBe('Batsman');
    expect(res.validPlayers[1].stats.secondaryRoles).toEqual(['Wicketkeeper']);
    expect(res.validPlayers[2].role).toBe('Bowler');
    expect(res.validPlayers[2].stats.secondaryRoles).toEqual(['Batsman']);
    expect(res.errors).toHaveLength(1);
  });

  it('exports team heading with T-Shirt Colour, full player details, PTS (PURCHASE), and excludes photos', () => {
    const demo = createDemoBundle();
    demo.teams[0].tshirtColor = 'Royal Blue';
    demo.players[0] = {
      ...demo.players[0],
      status: 'sold',
      soldToTeamId: demo.teams[0].id,
      soldPrice: 250000,
      photoUrl: 'https://example.com/secret-photo.jpg',
      stats: {
        ...demo.players[0].stats,
        srNo: 1,
        formNo: 29,
        age: 26,
        mobileNo: '9876543210',
        villageName: 'MORIYA',
      },
    };

    const exportWb = buildAuctionExportWorkbook(demo.auction, demo.teams, demo.players);
    const squadAoa = XLSX.utils.sheet_to_json<unknown[]>(exportWb.Sheets['Team Squads'], {
      header: 1,
    });
    expect(String(squadAoa[0][0])).toContain(demo.teams[0].name);
    expect(String(squadAoa[0][0])).toContain('T-Shirt Colour: Royal Blue');
    expect(squadAoa[1]).toEqual([
      '#',
      'FORM NO',
      'PLAYER NAME',
      'CATEGORY',
      'AGE',
      'MOBILE NO',
      'VILLAGE NAME',
      'ROLE',
      'PTS (PURCHASE)',
    ]);
    expect(squadAoa[2]).toEqual([
      1,
      29,
      demo.players[0].name,
      demo.players[0].categorySet,
      26,
      '9876543210',
      'MORIYA',
      demo.players[0].role,
      250000,
    ]);

    const allRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(exportWb.Sheets['All Players']);
    expect(allRows).toHaveLength(demo.players.length);
    expect(allRows[0]).toMatchObject({
      'SR NO': 1,
      'FORM NO': 29,
      'PLAYER NAME': demo.players[0].name,
      CATEGORY: demo.players[0].categorySet,
      AGE: 26,
      'MOBILE NO': '9876543210',
      TEAM: demo.teams[0].name,
      'T-SHIRT COLOUR': 'Royal Blue',
      'PTS (PURCHASE)': 250000,
    });

    // Ensure no photo URL or photo column exists in any exported sheet
    for (const sheetName of exportWb.SheetNames) {
      const sheetJson = JSON.stringify(XLSX.utils.sheet_to_json(exportWb.Sheets[sheetName]));
      expect(sheetJson).not.toContain('secret-photo.jpg');
      expect(sheetJson.toLowerCase()).not.toContain('photo');
    }

    const singleWb = buildSingleTeamWorkbook(demo.auction, demo.teams[0], demo.players);
    const singleAoa = XLSX.utils.sheet_to_json<unknown[]>(singleWb.Sheets['Squad Players'], {
      header: 1,
    });
    expect(String(singleAoa[0][0])).toContain('T-Shirt Colour: Royal Blue');
    expect(singleAoa[2][8]).toBe(250000);
  });

  it('strips (Accelerated) suffix from CATEGORY in Excel exports so only base groups A, B, C appear', () => {
    const demo = createDemoBundle();
    demo.players[0] = {
      ...demo.players[0],
      categorySet: 'A (Accelerated)',
      status: 'sold',
      soldToTeamId: demo.teams[0].id,
      soldPrice: 500,
    };
    demo.players[1] = {
      ...demo.players[1],
      categorySet: 'B (Accelerated)',
      status: 'unsold',
      soldToTeamId: null,
      soldPrice: null,
    };
    demo.players[2] = {
      ...demo.players[2],
      categorySet: 'C (Accelerated)',
      status: 'pending',
    };

    const exportWb = buildAuctionExportWorkbook(demo.auction, demo.teams, demo.players);
    const squadAoa = XLSX.utils.sheet_to_json<unknown[]>(exportWb.Sheets['Team Squads'], {
      header: 1,
    });
    expect(squadAoa[2][3]).toBe('A');

    const allRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(exportWb.Sheets['All Players']);
    expect(allRows[0].CATEGORY).toBe('A');
    expect(allRows[1].CATEGORY).toBe('B');
    expect(allRows[2].CATEGORY).toBe('C');

    const singleWb = buildSingleTeamWorkbook(demo.auction, demo.teams[0], demo.players);
    const singleAoa = XLSX.utils.sheet_to_json<unknown[]>(singleWb.Sheets['Squad Players'], {
      header: 1,
    });
    expect(singleAoa[2][3]).toBe('A');
  });
});
