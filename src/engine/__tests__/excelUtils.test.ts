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
    expect(exportWb.SheetNames).toEqual(['Summary', 'Team Squads', 'All Players']);

    const teamWb = buildSingleTeamWorkbook(demo.auction, demo.teams[0], demo.players);
    expect(teamWb.SheetNames).toEqual(['Team Summary', 'Squad Players']);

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
});
