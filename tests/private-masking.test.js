import { jest } from '@jest/globals';
import { GitHubPRAnalyzer } from '../src/pr-analyzer.js';

const PRIVATE = 'some-org/secret-repo';
const PUBLIC = 'some-org/public-repo';
const CI_VARIABLES = ['CI', 'GITHUB_ACTIONS'];

function pullRequest(repo) {
    return {
        number: 7,
        title: `Title in ${repo}`,
        body: '',
        user: { login: 'someone' },
        assignees: [],
        created_at: new Date().toISOString(),
        html_url: `https://github.com/${repo}/pull/7`,
        base: { repo: { full_name: repo } }
    };
}

function createAnalyzer(failingPath = null, singleRepo = null) {
    const analyzer = new GitHubPRAnalyzer('test_token', 'some-org', singleRepo, true);
    jest.spyOn(analyzer, '_sleep').mockResolvedValue();
    jest.spyOn(analyzer, 'loadSkippedOrganizations').mockResolvedValue({ fullySkipped: [], partiallySkipped: {} });
    jest.spyOn(analyzer, 'isCopilotTriggeredRun').mockReturnValue(true);
    analyzer.api.get = jest.fn(async (path, { params } = {}) => {
        if (failingPath && path.endsWith(failingPath)) {
            throw Object.assign(new Error('Server error'), { response: { status: 500, headers: {} } });
        }
        const firstPage = !params?.page || params.page === 1;
        const repo = path.includes(PRIVATE) ? PRIVATE : PUBLIC;
        if (path === '/orgs/some-org/repos') {
            return { data: firstPage ? [{ full_name: PRIVATE, private: true }, { full_name: PUBLIC, private: false }] : [] };
        }
        if (path === `/repos/${repo}`) {
            return { data: { full_name: repo, private: repo === PRIVATE } };
        }
        if (path.endsWith('/pulls')) {
            return { data: firstPage ? [pullRequest(repo)] : [] };
        }
        if (path.endsWith('/actions/runs')) {
            return { data: { workflow_runs: firstPage ? [{ id: 1, name: `Workflow of ${repo}`, created_at: new Date().toISOString() }] : [] } };
        }
        if (path.endsWith('/jobs')) {
            return { data: { jobs: [] } };
        }
        return { data: [] };
    });
    return analyzer;
}

describe('GitHubPRAnalyzer - masking of private repositories', () => {
    const saved = {};
    let output;

    beforeEach(() => {
        output = [];
        for (const method of ['log', 'warn', 'error']) {
            jest.spyOn(console, method).mockImplementation((...args) => output.push(args.join(' ')));
        }
        for (const name of CI_VARIABLES) {
            saved[name] = process.env[name];
            delete process.env[name];
        }
    });

    afterEach(() => {
        jest.restoreAllMocks();
        for (const name of CI_VARIABLES) {
            if (saved[name] === undefined) {
                delete process.env[name];
            } else {
                process.env[name] = saved[name];
            }
        }
    });

    test('the report holds nothing that names a private repository in CI', async () => {
        process.env.GITHUB_ACTIONS = 'true';
        const results = await createAnalyzer().analyzePullRequests();
        const [week] = Object.values(results.weeklyAnalysis);

        expect(JSON.stringify(results)).not.toContain('secret-repo');
        expect(week.pullRequests[0]).toMatchObject({ number: 7, title: '<private-pr>', url: null, repository: '<private-repo>' });
        expect(week.actionsUsage.runDetails[0]).toMatchObject({ name: '<private-workflow>', repository: '<private-repo>' });
        // Public repositories keep their details
        expect(week.pullRequests[1]).toMatchObject({ title: `Title in ${PUBLIC}`, url: `https://github.com/${PUBLIC}/pull/7` });
        expect(week.actionsUsage.runDetails[1].name).toBe(`Workflow of ${PUBLIC}`);
        expect(output.join('\n')).not.toContain('secret-repo');
    });

    test.each(['/pulls', '/actions/runs', '/jobs', '/files', '/reviews'])('errors on %s do not name a private repository in CI', async failingPath => {
        process.env.CI = 'true';
        await createAnalyzer(failingPath).analyzePullRequests();

        expect(output.join('\n')).toContain('Server error');
        expect(output.join('\n')).not.toContain('secret-repo');
    });

    test('a single private repository is not named in CI', async () => {
        process.env.GITHUB_ACTIONS = 'true';
        const results = await createAnalyzer(null, 'secret-repo').analyzePullRequests();
        const [week] = Object.values(results.weeklyAnalysis);

        expect(results.totalPRs).toBe(1);
        expect(results.analyzedRepository).toBe('<private-repo>');
        expect(week.pullRequests[0]).toMatchObject({ title: '<private-pr>', url: null, repository: '<private-repo>' });
        expect(JSON.stringify(results)).not.toContain('secret-repo');
        expect(output.join('\n')).not.toContain('secret-repo');
    });

    test.each(['/secret-repo', '/pulls', '/actions/runs', '/jobs', '/files', '/reviews'])('errors on %s do not name a single private repository in CI', async failingPath => {
        process.env.CI = 'true';
        const results = await createAnalyzer(failingPath, 'secret-repo').analyzePullRequests();

        expect(output.join('\n')).toContain('Server error');
        expect(output.join('\n')).not.toContain('secret-repo');
        expect(JSON.stringify(results)).not.toContain('secret-repo');
    });

    test('a single public repository keeps its details in CI', async () => {
        process.env.GITHUB_ACTIONS = 'true';
        const results = await createAnalyzer(null, 'public-repo').analyzePullRequests();
        const [week] = Object.values(results.weeklyAnalysis);

        expect(results.analyzedRepository).toBe('public-repo');
        expect(week.pullRequests[0]).toMatchObject({ title: `Title in ${PUBLIC}`, url: `https://github.com/${PUBLIC}/pull/7`, repository: PUBLIC });
        expect(output.join('\n')).toContain(`Starting PR analysis for ${PUBLIC}`);
    });

    test('a single private repository is not masked outside CI', async () => {
        const results = await createAnalyzer(null, 'secret-repo').analyzePullRequests();

        expect(results.analyzedRepository).toBe('secret-repo');
    });

    test('nothing is masked outside CI', async () => {
        const results = await createAnalyzer().analyzePullRequests();
        const [week] = Object.values(results.weeklyAnalysis);

        expect(week.pullRequests[0]).toMatchObject({ title: `Title in ${PRIVATE}`, url: `https://github.com/${PRIVATE}/pull/7`, repository: PRIVATE });
    });
});
