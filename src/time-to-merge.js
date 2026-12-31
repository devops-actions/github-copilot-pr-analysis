import createCsvWriter from 'csv-writer';

// Below this number of merged PRs a median says little, so the group is marked
export const SMALL_GROUP_LIMIT = 10;

const HOUR_IN_MS = 60 * 60 * 1000;

const GROUPS = [
    { key: 'aiAssisted', label: 'AI-assisted' },
    { key: 'manual', label: 'Manual' }
];

function median(values) {
    if (values.length === 0) {
        return null;
    }
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function summarizeGroup(pullRequests) {
    const hours = pullRequests.map(pr => (new Date(pr.mergedAt) - new Date(pr.createdAt)) / HOUR_IN_MS);
    const medianHours = median(hours);
    return {
        mergedPRs: hours.length,
        medianHours: medianHours === null ? null : Math.round(medianHours * 100) / 100,
        smallGroup: hours.length < SMALL_GROUP_LIMIT
    };
}

/**
 * Compare the time from creation to merge of AI-assisted and manual PRs.
 * Uses the PR details of the report, which do not include Dependabot PRs.
 */
export function calculateTimeToMerge(weeklyData) {
    const merged = Object.values(weeklyData)
        .flatMap(week => week.pullRequests || [])
        .filter(pr => pr.mergedAt && !pr.dependabotPr);

    return {
        smallGroupLimit: SMALL_GROUP_LIMIT,
        aiAssisted: summarizeGroup(merged.filter(pr => pr.aiAssisted)),
        manual: summarizeGroup(merged.filter(pr => !pr.aiAssisted))
    };
}

/**
 * Format a number of hours as minutes, hours or days, whichever reads best.
 */
export function formatDuration(hours) {
    if (hours === null || hours === undefined) {
        return '-';
    }
    if (hours < 1) {
        return `${Math.round(hours * 60)} min`;
    }
    const [value, unit] = hours < 48 ? [hours, 'hours'] : [hours / 24, 'days'];
    // Decimal comma, like the other numbers in the step summary
    return `${String(Math.round(value * 10) / 10).replace('.', ',')} ${unit}`;
}

/**
 * Generate the markdown table for the step summary.
 */
export function generateTimeToMergeTable(timeToMerge) {
    const lines = [
        '| PRs | Merged PRs | Median time to merge |',
        '|-----|------------|----------------------|'
    ];
    for (const { key, label } of GROUPS) {
        const { mergedPRs, medianHours, smallGroup } = timeToMerge[key];
        lines.push(`| ${label} | ${mergedPRs}${smallGroup ? ' ⚠️' : ''} | ${formatDuration(medianHours)} |`);
    }
    lines.push('');
    if (GROUPS.some(({ key }) => timeToMerge[key].smallGroup)) {
        lines.push(`⚠️ Fewer than ${timeToMerge.smallGroupLimit} merged PRs: too few to compare the groups.`);
        lines.push('');
    }
    lines.push('*From creation to merge, for PRs created in the analysis period. Open, closed and Dependabot PRs are not counted. A difference does not show that AI caused it: size and type of the changes also play a role.*');
    return lines.join('\n');
}

/**
 * Write the comparison to a CSV file with one row per group.
 */
export async function writeTimeToMergeCsv(path, timeToMerge) {
    const writer = createCsvWriter.createObjectCsvWriter({
        path,
        header: [
            { id: 'label', title: 'Group' },
            { id: 'mergedPRs', title: 'Merged PRs' },
            { id: 'medianHours', title: 'Median Hours To Merge' },
            { id: 'smallGroup', title: 'Small Group' }
        ]
    });
    await writer.writeRecords(GROUPS.map(({ key, label }) => ({ label, ...timeToMerge[key] })));
}
