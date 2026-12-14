import { describe, expect, it } from 'vitest';
import {
  buildAuctionExportWorkbook,
  buildPlayerTemplateWorkbook,
  buildSingleTeamWorkbook,
  buildTeamShareText,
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

  it('builds template and export workbooks with expected sheets', () => {
    const templateWb = buildPlayerTemplateWorkbook();
    expect(templateWb.SheetNames).toContain('Players');

    const demo = createDemoBundle();
    const exportWb = buildAuctionExportWorkbook(demo.auction, demo.teams, demo.players);
    expect(exportWb.SheetNames).toEqual(['Summary', 'Team Squads', 'All Players']);

    const teamWb = buildSingleTeamWorkbook(demo.auction, demo.teams[0], demo.players);
    expect(teamWb.SheetNames).toEqual(['Team Summary', 'Squad Players']);

    const shareText = buildTeamShareText(demo.auction, demo.teams[0], demo.players);
    expect(shareText).toContain(demo.teams[0].name);
    expect(shareText).toContain('Players:');
  });
});
