# Copilot Coding Instructions

## Project overview

This is a **Node.js ESM project** that ships both as a GitHub Action (`action.yml`) and as an npm CLI package (`@devops-actions/github-copilot-pr-analysis`).

It analyzes pull requests across GitHub organizations or user accounts and reports Copilot, Claude, and Codex usage patterns with weekly breakdown, a time to merge comparison and optional Mermaid chart generation.

## Tech stack

- **Runtime**: Node.js ≥ 24, ES Modules (`"type": "module"`)
- **Key dependencies**: `axios` (HTTP), `node-cache` (caching), `commander` (CLI), `csv-writer`, `glob`
- **Testing**: Jest with `--experimental-vm-modules` — run with `npm test`
- **Linting**: ESLint — run with `npm run lint`

## File layout

| Path | Purpose |
|------|---------|
| `src/index.js` | GitHub Action / `npm run analyze` entry point |
| `src/cli.js` | npm CLI entry (`copilot-pr-analysis` binary) |
| `src/pr-analyzer.js` | Core `GitHubPRAnalyzer` class |
| `src/mermaid-generator.js` | Mermaid chart generation |
| `src/ai-tools.js` | The detected AI tools, their chart colors and totals table |
| `src/time-to-merge.js` | Time to merge of AI-assisted and manual PRs |
| `src/constants.js` | Shared constants (e.g. `REPORT_FOLDER`) |
| `tests/` | Jest test suites |
| `action.yml` | GitHub Action definition |
| `skipped_orgs.txt` | Default org-skip config |

## Coding conventions

- Use `export` / `import` (ESM) — never `require`.
- All user-visible log/status output goes to `console.log` (or `console.error` for errors). In the CLI (`src/cli.js`) these are redirected to `stderr` so stdout remains clean JSON.
- The `GitHubPRAnalyzer` constructor signature: `(token, owner, repo = null, isOrg = null)`.  
  Pass `isOrg: true` to use the `/orgs/{org}/repos` GitHub API endpoint. With `null` the account type is looked up, and repositories come from `/users/{owner}/repos`.
- For an organization all PRs are counted; for a user only the PRs they are involved in.
- Cache keys follow the pattern `<resource>_<owner>_<page>`.
- Retry logic with exponential backoff is centralised in `_makeApiRequestWithRetry`.
- Private repository names, PR titles and URLs, and workflow names are masked in CI environments (see `maskPrivateRepoName`, `maskPullRequestDetails` and `maskMessage`).

## Running locally

```bash
GH_PAT=ghp_xxx npm run analyze          # full analysis, writes to report/
GH_PAT=ghp_xxx npm run charts           # generate Mermaid charts

# CLI (after npm install -g or via npx)
copilot-pr-analysis my-org --token ghp_xxx
```

## Testing

```bash
npm test
```

## Releasing

The action and the npm package share one version. Set it in `package.json` with `npm version <x.y.z> --no-git-tag-version`, merge that, then push the matching full tag (`v1.2.3`). `release.yml` stops before creating a release when the two differ. It publishes to npm with trusted publishing (OIDC): the package on npmjs.com is linked to `release.yml`, so renaming that file breaks publishing.
