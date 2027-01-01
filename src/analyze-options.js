/**
 * Combine the command line options with the environment variables. An option wins from its variable.
 * @param {Object} options - Parsed options of the analyze command
 * @param {Object} env - Environment variables
 * @returns {{repo: string|null, analyzeAll: boolean, outputFormat: string, cleanCache: boolean}}
 */
export function resolveAnalyzeOptions(options = {}, env = process.env) {
    let analyzeAll = (env.ANALYZE_ALL_REPOS || 'true').toLowerCase() === 'true';
    if (options.repo) {
        analyzeAll = false;
    } else if (options.allRepos) {
        analyzeAll = true;
    }

    // Without a name, a run in GitHub Actions analyzes the repository of the workflow
    const currentRepo = env.GITHUB_REPOSITORY?.split('/')[1];
    const repo = options.repo || env.GITHUB_REPOSITORY_NAME || currentRepo || null;

    return {
        repo: analyzeAll ? null : repo,
        analyzeAll,
        outputFormat: options.format || env.OUTPUT_FORMAT || 'json',
        cleanCache: options.cleanCache || (env.CLEAN_CACHE || 'false').toLowerCase() === 'true'
    };
}
