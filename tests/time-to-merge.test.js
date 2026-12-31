import { jest } from '@jest/globals';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { GitHubPRAnalyzer } from '../src/pr-analyzer.js';
import { generateMermaidCharts } from '../src/mermaid-generator.js';
import { SMALL_GROUP_LIMIT, calculateTimeToMerge, formatDuration, generateTimeToMergeTable } from '../src/time-to-merge.js';

const CREATED = '2026-01-01T00:00:00Z';
const after = (hours, start = CREATED) => new Date(new Date(start).getTime() + hours * 60 * 60 * 1000).toISOString();
const pr = (aiAssisted, hours) => ({ aiAssisted, createdAt: CREATED, mergedAt: hours === null ? null : after(hours) });

describe('calculateTimeToMerge', () => {
    test('takes the median per group over all weeks', () => {
        const result = calculateTimeToMerge({
            '2026-W01': { pullRequests: [pr(true, 1), pr(true, 100), pr(false, 4)] },
            '2026-W02': { pullRequests: [pr(true, 3), pr(false, 7)] }
        });
        expect(result.aiAssisted).toMatchObject({ mergedPRs: 3, medianHours: 3 });
        expect(result.manual).toMatchObject({ mergedPRs: 2, medianHours: 5.5 });
    });

    test('leaves out PRs that are not merged and Dependabot PRs', () => {
        const result = calculateTimeToMerge({
            '2026-W01': { pullRequests: [pr(true, null), pr(false, 2), { ...pr(false, 90), dependabotPr: true }] }
        });
        expect(result.aiAssisted).toEqual({ mergedPRs: 0, medianHours: null, smallGroup: true });
        expect(result.manual).toMatchObject({ mergedPRs: 1, medianHours: 2 });
    });

    test('marks a group below the limit as small', () => {
        const result = calculateTimeToMerge({
            '2026-W01': {
                pullRequests: [
                    ...Array(SMALL_GROUP_LIMIT).fill(pr(true, 1)),
                    ...Array(SMALL_GROUP_LIMIT - 1).fill(pr(false, 1))
                ]
            }
        });
        expect(result.aiAssisted.smallGroup).toBe(false);
        expect(result.manual.smallGroup).toBe(true);
    });

    test('handles weeks without PRs', () => {
        expect(calculateTimeToMerge({ '2026-W01': {} }).manual.mergedPRs).toBe(0);
    });
});

test.each([[null, '-'], [0.5, '30 min'], [26.52, '26,5 hours'], [72, '3 days']])('formatDuration(%p) is %s', (hours, expected) => {
    expect(formatDuration(hours)).toBe(expected);
});

describe('generateTimeToMergeTable', () => {
    const group = (mergedPRs, medianHours, smallGroup) => ({ mergedPRs, medianHours, smallGroup });

    test('marks only the small group and explains the mark', () => {
        const table = generateTimeToMergeTable({ smallGroupLimit: 10, aiAssisted: group(12, 5, false), manual: group(2, 60, true) });
        expect(table).toContain('| AI-assisted | 12 | 5 hours |');
        expect(table).toContain('| Manual | 2 ⚠️ | 2,5 days |');
        expect(table).toContain('Fewer than 10 merged PRs');
    });

    test('has no warning when both groups are large enough', () => {
        const table = generateTimeToMergeTable({ smallGroupLimit: 10, aiAssisted: group(12, 5, false), manual: group(20, 6, false) });
        expect(table).not.toContain('⚠️');
    });
});

describe('time to merge in the reports', () => {
    const PRIVATE = 'some-org/secret-repo';
    const created = after(-240, new Date());
    const variables = ['CI', 'GITHUB_ACTIONS', 'GITHUB_STEP_SUMMARY', 'OUTPUT_TO_STEP_SUMMARY'];
    const saved = {};
    const startFolder = process.cwd();
    let folder;
    let analyzer;

    const pullRequest = (number, login, hours) => ({
        number,
        title: `Title in ${PRIVATE}`,
        body: '',
        user: { login },
        assignees: [],
        created_at: created,
        merged_at: hours === null ? null : after(hours, created),
        html_url: `https://github.com/${PRIVATE}/pull/${number}`,
        base: { repo: { full_name: PRIVATE } }
    });

    beforeEach(async () => {
        for (const name of variables) {
            saved[name] = process.env[name];
            delete process.env[name];
        }
        process.env.CI = 'true';
        jest.spyOn(console, 'log').mockImplementation(() => {});
        folder = await fs.mkdtemp(path.join(os.tmpdir(), 'time-to-merge-'));
        process.chdir(folder);

        analyzer = new GitHubPRAnalyzer('test_token', 'some-org', null, true);
        jest.spyOn(analyzer, 'loadSkippedOrganizations').mockResolvedValue({ fullySkipped: [], partiallySkipped: {} });
        analyzer.api.get = jest.fn(async (url, { params } = {}) => {
            const firstPage = !params?.page || params.page === 1;
            if (url === '/orgs/some-org/repos') {
                return { data: firstPage ? [{ full_name: PRIVATE, private: true }] : [] };
            }
            if (url.endsWith('/pulls')) {
                return { data: firstPage ? [
                    pullRequest(1, 'claude[bot]', 2),
                    pullRequest(2, 'someone', 6),
                    pullRequest(3, 'someone', null),
                    pullRequest(4, 'dependabot[bot]', 1)
                ] : [] };
            }
            return { data: url.endsWith('/actions/runs') ? { workflow_runs: [] } : [] };
        });
    });

    afterEach(async () => {
        jest.restoreAllMocks();
        process.chdir(startFolder);
        await fs.rm(folder, { recursive: true, force: true });
        for (const name of variables) {
            if (saved[name] === undefined) {
                delete process.env[name];
            } else {
                process.env[name] = saved[name];
            }
        }
    });

    test('uses the PR list that is already loaded and names no private repository', async () => {
        const results = await analyzer.analyzePullRequests();

        expect(results.timeToMerge.aiAssisted).toEqual({ mergedPRs: 1, medianHours: 2, smallGroup: true });
        expect(results.timeToMerge.manual).toEqual({ mergedPRs: 1, medianHours: 6, smallGroup: true });
        expect(JSON.stringify(results)).not.toContain('secret-repo');
        // No request for a single PR, which would be needed if merged_at was not in the list
        expect(analyzer.api.get.mock.calls.filter(([url]) => /\/pulls\/\d+$/.test(url))).toEqual([]);
    });

    test('the CSV output has a file with one row per group', async () => {
        const filename = await analyzer.saveResults(await analyzer.analyzePullRequests(), 'csv');
        const files = await fs.readdir('report');
        const csv = await fs.readFile(path.join('report', files.find(file => file.startsWith('time_to_merge_'))), 'utf8');

        expect(csv.trim().split('\n')).toEqual([
            'Group,Merged PRs,Median Hours To Merge,Small Group',
            'AI-assisted,1,2,true',
            'Manual,1,6,true'
        ]);
        expect(filename).toContain('pr_analysis_');
        expect(files).toHaveLength(2);
    });

    test('the step summary shows the comparison and all three AI tools', async () => {
        process.env.GITHUB_STEP_SUMMARY = path.join(folder, 'summary.md');
        await analyzer.saveResults(await analyzer.analyzePullRequests());
        await generateMermaidCharts();
        const summary = await fs.readFile('summary.md', 'utf8');

        expect(summary).toContain('| AI-assisted | 1 ⚠️ | 2 hours |');
        expect(summary).toContain('| GitHub Copilot | 0 | 0% | 0 | 0 |');
        expect(summary).toContain('| Claude | 1 | 33.33% | 0 | 1 |');
        expect(summary).toContain('| Codex | 0 | 0% | 0 | 0 |');
        expect(summary).not.toContain('secret-repo');
    });
});
