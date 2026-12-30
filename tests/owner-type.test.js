import { jest } from '@jest/globals';
import { GitHubPRAnalyzer } from '../src/pr-analyzer.js';

const REPO = 'some-owner/some-repo';

function pullRequest(number, author, assignees = []) {
    return {
        number,
        title: `PR ${number}`,
        body: '',
        user: { login: author },
        assignees: assignees.map(login => ({ login })),
        created_at: new Date().toISOString(),
        html_url: `https://github.com/${REPO}/pull/${number}`,
        base: { repo: { full_name: REPO } }
    };
}

function createAnalyzer(isOrg, accountType) {
    const analyzer = new GitHubPRAnalyzer('test_token', 'some-owner', 'some-repo', isOrg);
    analyzer.api.get = jest.fn().mockResolvedValue({ data: { type: accountType } });
    jest.spyOn(analyzer, 'loadSkippedOrganizations').mockResolvedValue({ fullySkipped: [], partiallySkipped: {} });
    jest.spyOn(analyzer, 'getRepositoryPullRequests').mockResolvedValue([
        pullRequest(1, 'some-owner'),
        pullRequest(2, 'someone-else', ['some-owner']),
        pullRequest(3, 'someone-else'), // reviewed by the owner
        pullRequest(4, 'someone-else'), // owner not involved
        pullRequest(5, 'dependabot[bot]')
    ]);
    jest.spyOn(analyzer, 'getPRReviews').mockImplementation(async (repo, number) =>
        number === 3 ? [{ user: { login: 'some-owner' } }] : []);
    jest.spyOn(analyzer, 'getPRCommits').mockResolvedValue([]);
    jest.spyOn(analyzer, 'getPRFiles').mockResolvedValue([]);
    jest.spyOn(analyzer, 'analyzeActionsUsage').mockResolvedValue({ totalRuns: 0, totalMinutes: 0, runDetails: [] });
    return analyzer;
}

function countedPRs(results) {
    return Object.values(results.weeklyAnalysis)
        .flatMap(week => week.pullRequests.map(pr => pr.number))
        .sort();
}

describe('GitHubPRAnalyzer - organization and user owners', () => {
    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    test.each([
        ['given by the caller', true],
        ['looked up', null]
    ])('counts all PRs except Dependabot for an organization (%s)', async (_, isOrg) => {
        const results = await createAnalyzer(isOrg, 'Organization').analyzePullRequests();

        expect(countedPRs(results)).toEqual([1, 2, 3, 4]);
        expect(results.totalPRs).toBe(4);
        expect(results.totalDependabotPRs).toBe(1);
    });

    test.each([
        ['given by the caller', false],
        ['looked up', null]
    ])('counts only PRs the user is involved in for a user (%s)', async (_, isOrg) => {
        const results = await createAnalyzer(isOrg, 'User').analyzePullRequests();

        expect(countedPRs(results)).toEqual([1, 2, 3]);
        expect(results.totalPRs).toBe(3);
        expect(results.totalDependabotPRs).toBe(1);
    });

    test('looks up the account type only when it is not given', async () => {
        const given = createAnalyzer(true, 'User');
        expect(await given.isOrganizationOwner()).toBe(true);
        expect(given.api.get).not.toHaveBeenCalled();

        const lookedUp = createAnalyzer(null, 'Organization');
        expect(await lookedUp.isOrganizationOwner()).toBe(true);
        expect(lookedUp.api.get).toHaveBeenCalledWith('/users/some-owner');
    });

    test('a looked up organization does not switch to the endpoint with private repositories', async () => {
        const analyzer = createAnalyzer(null, 'Organization');
        await analyzer.isOrganizationOwner();
        analyzer.api.get = jest.fn().mockResolvedValue({ data: [] });

        await analyzer.getUserRepositories();

        expect(analyzer.api.get.mock.calls[0][0]).toBe('/users/some-owner/repos');
    });
});
