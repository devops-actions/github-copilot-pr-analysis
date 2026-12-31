import { generatePercentageChart, generatePercentageDataTable, generateTrendChart } from '../src/mermaid-generator.js';

const weeklyData = {
    '2026-W01': {
        totalPRs: 10,
        copilotAssistedPRs: 1, copilotPercentage: 10,
        claudeAssistedPRs: 5, claudePercentage: 50,
        codexAssistedPRs: 2, codexPercentage: 20
    },
    // A report from before the Claude and Codex fields existed
    '2026-W02': { totalPRs: 4, copilotAssistedPRs: 1, copilotPercentage: 25 }
};

test('the trend chart has a line for every AI tool', () => {
    const chart = generateTrendChart(weeklyData);
    expect(chart).toContain('line "Total Pull Requests" [10, 4]');
    expect(chart).toContain('line "GitHub Copilot Assisted" [1, 1]');
    expect(chart).toContain('line "Claude Assisted" [5, 0]');
    expect(chart).toContain('line "Codex Assisted" [2, 0]');
});

test('the percentage chart and table have every AI tool', () => {
    const chart = generatePercentageChart(weeklyData);
    expect(chart).toContain('line "GitHub Copilot %" [10, 25]');
    expect(chart).toContain('line "Claude %" [50, 0]');
    expect(chart).toContain('line "Codex %" [20, 0]');

    const table = generatePercentageDataTable(weeklyData);
    expect(table).toContain('| 2026-W01 | 10 | 10% | 0% | 0% | 50% | 20% |');
    expect(table).toContain('| 2026-W02 | 4 | 25% | 0% | 0% | 0% | 0% |');
});
