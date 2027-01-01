import { execFile } from 'child_process';
import { fileURLToPath } from 'url';
import { resolveAnalyzeOptions } from '../src/analyze-options.js';

const INDEX = fileURLToPath(new URL('../src/index.js', import.meta.url));

describe('resolveAnalyzeOptions', () => {
    test('defaults to all repositories as json', () => {
        expect(resolveAnalyzeOptions({}, {})).toEqual({ repo: null, analyzeAll: true, outputFormat: 'json', cleanCache: false });
    });

    test('uses the environment variables when there are no options', () => {
        const env = { ANALYZE_ALL_REPOS: 'false', GITHUB_REPOSITORY_NAME: 'env-repo', OUTPUT_FORMAT: 'csv', CLEAN_CACHE: 'true' };

        expect(resolveAnalyzeOptions({}, env)).toEqual({ repo: 'env-repo', analyzeAll: false, outputFormat: 'csv', cleanCache: true });
    });

    test('options win from the environment variables', () => {
        const env = { ANALYZE_ALL_REPOS: 'true', GITHUB_REPOSITORY_NAME: 'env-repo', GITHUB_REPOSITORY: 'owner/current', OUTPUT_FORMAT: 'csv' };

        expect(resolveAnalyzeOptions({ repo: 'my-repo', format: 'json', cleanCache: true }, env))
            .toEqual({ repo: 'my-repo', analyzeAll: false, outputFormat: 'json', cleanCache: true });
    });

    test('--all-repos wins from ANALYZE_ALL_REPOS', () => {
        const env = { ANALYZE_ALL_REPOS: 'false', GITHUB_REPOSITORY_NAME: 'env-repo' };

        expect(resolveAnalyzeOptions({ allRepos: true }, env)).toMatchObject({ repo: null, analyzeAll: true });
    });

    test.each([
        ['the given name', { GITHUB_REPOSITORY_NAME: 'my-repo' }, 'my-repo'],
        ['the repository of the workflow', {}, 'current'],
    ])('a single repository in GitHub Actions uses %s', (_, extra, expected) => {
        const env = { ANALYZE_ALL_REPOS: 'false', GITHUB_REPOSITORY: 'owner/current', ...extra };

        expect(resolveAnalyzeOptions({}, env).repo).toBe(expected);
    });

    test('has no repository when none is given', () => {
        expect(resolveAnalyzeOptions({}, { ANALYZE_ALL_REPOS: 'false' })).toMatchObject({ repo: null, analyzeAll: false });
    });
});

describe('analyze command', () => {
    test.each([
        ['an unknown format', ['--format', 'xml'], 'Allowed choices are json, csv'],
        ['--all-repos together with --repo', ['--all-repos', '--repo', 'my-repo'], 'cannot be used with option']
    ])('rejects %s', async (_, args, message) => {
        const { error, stderr } = await new Promise(resolve =>
            execFile(process.execPath, [INDEX, 'analyze', ...args], (error, stdout, stderr) => resolve({ error, stderr })));

        expect(error.code).toBe(1);
        expect(stderr).toContain(message);
    });
});
