// The AI tools the analyzer detects, with the prefix of their fields in the report.
// Colors are readable on the light and dark background of GitHub.
export const AI_TOOLS = [
    { name: 'GitHub Copilot', key: 'copilot', color: '#2a78d6', colorName: 'blue' },
    { name: 'Claude', key: 'claude', color: '#d95926', colorName: 'orange' },
    { name: 'Codex', key: 'codex', color: '#199e70', colorName: 'green' }
];

/**
 * Mermaid directive that sets the colors of the series in an xychart, in order.
 */
export function chartColors(colors) {
    return `%%{init: {"themeVariables": {"xyChart": {"plotColorPalette": "${colors.join(', ')}"}}}}%%`;
}

/**
 * Generate a markdown table with the totals of every tool, also the ones without PRs.
 */
export function generateAIToolsTable(results) {
    const lines = [
        '| AI tool | PRs | % of all PRs | Review PRs | Agent PRs |',
        '|---------|-----|--------------|------------|-----------|'
    ];
    for (const { name, key } of AI_TOOLS) {
        const tool = key[0].toUpperCase() + key.slice(1);
        const count = results[`total${tool}PRs`] || 0;
        const percentage = results.totalPRs > 0 ? Math.round(count / results.totalPRs * 10000) / 100 : 0;
        lines.push(`| ${name} | ${count} | ${percentage}% | ${results[`total${tool}ReviewPRs`] || 0} | ${results[`total${tool}AgentPRs`] || 0} |`);
    }
    return lines.join('\n');
}
