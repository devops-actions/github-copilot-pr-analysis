# [![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/devops-actions/github-copilot-pr-analysis/badge)](https://api.securityscorecards.dev/projects/github.com/devops-actions/github-copilot-pr-analysis)

# AI PR Analysis

A GitHub Action and CLI that show how much of your pull request work is done with AI. It detects GitHub Copilot, Claude and Codex, and compares how long AI-assisted and manual PRs take to merge.

The repository and package names still say Copilot, as that was the first tool it could detect.

## Features

- **AI Tool Detection**: Detects PRs assisted by GitHub Copilot, Claude or Codex, and shows for each tool:
  - Review: the tool reviewed the PR
  - Agent: the tool wrote code for the PR
- **Time to Merge**: Compares the median time from creation to merge of AI-assisted and manual PRs
- **Multi-Repository Analysis**: Analyze all repositories or specific ones across your account or organization
- **Dependabot Detection**: Identifies and categorizes Dependabot PRs separately
- **Comprehensive Metrics**: Track commits, line changes (additions/deletions), file modifications
- **GitHub Actions Usage**: Monitor Actions runs and minutes consumed by Copilot-triggered workflows
- **Weekly Aggregation**: Automatic weekly grouping with trend analysis over 3-month period (configurable)
- **Mermaid Charts**: Generate beautiful visualizations including:
  - PR trends over time (total, Copilot, Claude and Codex)
  - Usage percentage per AI tool
  - Distribution over the AI tools, when more than one is detected
  - Copilot only: assistance types and commit counts
  - Detailed data tables
- **Privacy-First**: Automatic masking of private repository names, PR titles and PR URLs in CI environments
- **Performance Optimized**: Built-in HTTP caching with 20-hour TTL and API retry logic with exponential backoff
- **Multiple Output Formats**: JSON and CSV exports for further analysis
- **Organization Filtering**: Include or exclude specific organizations/repositories via configuration file

## Usage

### CLI (npm package)

Run directly against any GitHub organization or user without a workflow. The CLI needs Node.js 24 or higher:

```bash
# Using npx (no install required)
GH_PAT=ghp_yourtoken npx @devops-actions/github-copilot-pr-analysis my-org

# Or install globally
npm install -g @devops-actions/github-copilot-pr-analysis
copilot-pr-analysis my-org --token ghp_yourtoken

# Analyze a user account instead of an org
copilot-pr-analysis rajbos --type user --token ghp_yourtoken

# Analyze a single repository
copilot-pr-analysis my-org --repo my-repo --token ghp_yourtoken

# Pipe JSON output for further processing
copilot-pr-analysis my-org --token ghp_yourtoken > results.json
copilot-pr-analysis my-org --token ghp_yourtoken | jq '.totalPRs'
```

All progress and status messages are written to `stderr`; only the raw JSON result is written to `stdout`.

**Options:**

| Option | Description | Default |
|--------|-------------|---------|
| `--token, -t` | GitHub PAT (or set `GH_PAT` / `GITHUB_TOKEN` env var) | — |
| `--repo, -r` | Analyze a single repository | all repos |
| `--type` | Account type: `org` or `user` | `org` |

**Which PRs are counted:** for an organization, all PRs except those from Dependabot. For a user, only the PRs where that user is the author, an assignee or a reviewer.

### Basic Usage (GitHub Actions)

Add this action to your workflow to analyze all repositories:

```yaml
name: Analyze Pull Requests

on:
  schedule:
    - cron: '0 9 * * 1'  # Run every Monday at 9 AM UTC
  workflow_dispatch:
    inputs:
      output_format:
        description: 'Output format (json or csv)'
        required: false
        default: 'json'
      clean_cache:
        description: 'Clean cache and start fresh'
        required: false
        default: 'false'

jobs:
  analyze:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
      
      - name: Run PR analysis with charts
        uses: devops-actions/github-copilot-pr-analysis@v1.1.1
        with:
          github_token: ${{ secrets.GH_PAT }}
          output_format: ${{ inputs.output_format || 'json' }}
          analyze_all_repos: 'true'
          clean_cache: ${{ inputs.clean_cache || 'false' }}
      
      - name: Upload analysis results
        uses: actions/upload-artifact@v4
        with:
          name: pr-analysis-results
          path: report/
          retention-days: 30
```

### With HTTP Caching

To persist the HTTP cache between workflow runs and improve performance:

```yaml
      - name: Restore HTTP cache
        uses: actions/cache@v4
        with:
          path: .http_cache
          key: http-cache-${{ github.run_id }}
          restore-keys: |
            http-cache-
      
      - name: Run PR analysis
        uses: devops-actions/github-copilot-pr-analysis@v1.1.1
        with:
          github_token: ${{ secrets.GH_PAT }}
```

### Single Repository Analysis

To analyze only a specific repository:

```yaml
      - name: Run PR analysis
        uses: devops-actions/github-copilot-pr-analysis@v1.1.1
        with:
          github_token: ${{ secrets.GH_PAT }}
          analyze_all_repos: 'false'
        env:
          GITHUB_REPOSITORY_NAME: 'my-repo'
```

### Using Sub-Actions Separately

The action is composed of two sub-actions that can be used independently:

#### Analysis Only

Run only the PR analysis without generating charts:

```yaml
      - name: Run PR analysis only
        uses: devops-actions/github-copilot-pr-analysis/analyze@v1.1.1
        with:
          github_token: ${{ secrets.GH_PAT }}
          output_format: 'json'
          analyze_all_repos: 'true'
```

#### Charts Only

Generate charts from existing analysis results:

```yaml
      - name: Generate charts from existing analysis
        uses: devops-actions/github-copilot-pr-analysis/charts@v1.1.1
        with:
          github_token: ${{ secrets.GH_PAT }}
```

This is useful when you want to:
- Run analysis and charts in separate jobs
- Re-generate charts without re-running the analysis
- Customize the workflow between analysis and chart generation

## Inputs

| Input | Description | Required | Default |
|-------|-------------|----------|---------|
| `github_token` | GitHub Personal Access Token with `repo` and pull request read permissions | Yes | - |
| `output_format` | Output format for results: `json` or `csv` | No | `json` |
| `analyze_all_repos` | Analyze all repositories for the user/organization | No | `true` |
| `clean_cache` | Clean the cache and start with fresh data | No | `false` |
| `skipped_orgs` | Organizations to skip during analysis. Multiline input with one entry per line. Supports simple format (skip entire org) or selective format (`org-name:include:repo1,repo2`) | No | `''` |

## Outputs

The action generates several outputs in the `report/` directory of the workspace:

- **`pr_analysis_YYYYMMDD_HHMMSS.json`**: Comprehensive JSON analysis with all metrics
- **`pr_analysis_YYYYMMDD_HHMMSS.csv`**: CSV format for spreadsheet analysis (when `output_format: 'csv'`)
- **`time_to_merge_YYYYMMDD_HHMMSS.csv`**: Time to merge per group (when `output_format: 'csv'`)
- **GitHub Actions Step Summary**: Beautiful charts and tables directly in the workflow run summary

### JSON Output Structure

```json
{
  "analyzedAt": "2024-12-01T10:30:00.000Z",
  "analyzedUser": "username",
  "analyzedRepository": "all_repositories",
  "totalRepositories": 25,
  "totalPRs": 145,
  "totalAIAssistedPRs": 112,
  "totalCopilotPRs": 98,
  "totalClaudePRs": 11,
  "totalCodexPRs": 3,
  "totalActionsRuns": 1250,
  "totalActionsMinutes": 3420,
  "timeToMerge": {
    "smallGroupLimit": 10,
    "aiAssisted": { "mergedPRs": 91, "medianHours": 5.25, "smallGroup": false },
    "manual": { "mergedPRs": 8, "medianHours": 20.5, "smallGroup": true }
  },
  "weeklyAnalysis": {
    "2024-W48": {
      "totalPRs": 12,
      "copilotAssistedPRs": 8,
      "copilotPercentage": 66.67,
      "copilotReviewPRs": 5,
      "copilotAgentPRs": 3,
      "claudeAssistedPRs": 1,
      "codexAssistedPRs": 0,
      "aiAssistedPRs": 9,
      "uniqueCollaborators": 4,
      "collaborators": ["user1", "user2"],
      "repositories": ["repo1", "repo2"],
      "actionsUsage": {
        "totalRuns": 85,
        "totalMinutes": 245
      },
      "pullRequests": [...]
    }
  }
}
```

### Time to Merge

The report compares the median time from creation to merge of AI-assisted and manual PRs. It uses the PRs that are already loaded, so it needs no extra API calls.

- Only merged PRs that were created in the analysis period count. Dependabot PRs are left out.
- `medianHours` is `null` when a group has no merged PRs.
- A group with fewer than 10 merged PRs is marked as small (`smallGroup`, ⚠️ in the step summary). Do not draw conclusions from it.
- A difference does not show that AI caused it. The size and type of the changes also play a role.

## Requirements

### Node.js

The action installs Node.js 24 itself. The CLI and local development need Node.js 24 or higher.

### GitHub Token Permissions

Your GitHub Personal Access Token needs the following permissions:

- `repo` scope (for private repositories) or `public_repo` (for public only)
- Read access to pull requests
- Read access to repository metadata
- Read access to Actions (for Actions usage metrics)

### Creating a PAT

1. Go to GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Generate new token with required scopes
3. Store as a repository secret named `GH_PAT`

## Configuration

### Organization Filtering

You can control which organizations and repositories to analyze using the `skipped_orgs` input. This is a multiline input where each line specifies an organization filtering rule:

```yaml
      - name: Run PR analysis with charts
        uses: devops-actions/github-copilot-pr-analysis@v1.1.1
        with:
          github_token: ${{ secrets.GH_PAT }}
          skipped_orgs: |
            # Skip entire organization
            unwanted-org
            # Include only specific repos from an org
            my-org:include:repo1,repo2,repo3
```

#### Supported Formats

- **Simple format** - Skip entire organization: `org-name`
- **Selective format** - Skip organization except for specific repositories: `org-name:include:repo1,repo2,repo3`

Lines starting with `#` are treated as comments and ignored.

#### Legacy File-Based Configuration

For backwards compatibility, you can also create a `skipped_orgs.txt` file in your repository root. The file uses the same format as the `skipped_orgs` input. If both the input and file are present, the input takes precedence.

## Advanced Features

### Privacy & Security

- In CI environments the names of private repositories, the titles and URLs of their PRs, and the names of their workflows are masked in the logs and the report
- Only displays analysis messages for public repositories in CI
- User names, PR numbers, dates and line counts are not masked, also for private repositories. Keep that in mind when you publish the report

### Performance Optimization

- **HTTP Caching**: 20-hour in-memory cache for API responses
- **API Retry Logic**: Exponential backoff with jitter for transient failures
- **Rate Limit Handling**: Automatic detection and waiting for rate limit reset
- **Pagination**: Efficient handling of large result sets

### Detection Capabilities

The action can detect:
- **Agent PRs**: PRs created by, assigned to, or with commits co-authored by Copilot, Claude or Codex
- **Review PRs**: PRs reviewed by the Copilot, Claude or Codex bot
- **Copilot mentions**: PRs that mention Copilot or "AI-assisted" in the title, description or a commit message count as Copilot
- **Dependabot PRs**: PRs by Dependabot, and all other PRs with `bump`, `update` or `build(deps)` in the title. They are left out of the analysis
- **Commit Patterns**: User vs AI commit counts in AI-assisted PRs
- **Line Changes**: Additions, deletions, and files modified

Each PR counts for one AI tool, the first one that is detected. AI use that leaves no trace in the PR is not detected, so that PR counts as manual.

## Documentation

For more detailed information, see:

- **[Feature Documentation](docs/pr-analysis.md)**: Comprehensive guide to all features and capabilities
- **[JavaScript Usage Guide](docs/javascript-usage.md)**: How to use the tool as a Node.js CLI

## Local Development & Testing

### Prerequisites

- Node.js 24 or higher
- npm

### Setup

```bash
# Clone the repository
git clone https://github.com/devops-actions/github-copilot-pr-analysis.git
cd github-copilot-pr-analysis

# Install dependencies
npm install

# Run tests
npm test

# Run linting
npm run lint
```

### Running Locally

```bash
# Set required environment variables
export GH_PAT="your-github-token"
export GITHUB_REPOSITORY_OWNER="username"

# Run analysis
npm run analyze

# Generate charts
npm run charts
```

## Examples

### Chart Examples

The action generates several types of Mermaid charts:

**PR Trend Chart**: Shows total PRs and the PRs assisted by Copilot, Claude and Codex over time

**Usage Percentage Chart**: Tracks the adoption rate of each AI tool over time

**Copilot Types Chart**: Breakdown of Coding Review vs Coding Agent assistance by Copilot

### Data Tables

Detailed tables with European metric formatting (e.g., 101.891 for thousands):

- Weekly repository activity
- Percentage breakdowns
- Commit statistics
- Line change aggregations

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

- **Issues**: [Report bugs or request features](https://github.com/devops-actions/github-copilot-pr-analysis/issues)
- **Documentation**: Check the [docs/](docs/) folder for detailed guides

## Credits

Originally developed by [@rajbos](https://github.com/rajbos) and extracted into a standalone action for broader community use.

## Version History

- **v1.1.1** - Updates the `glob` and `minimatch` packages to versions without known security alerts
- **v1.1.0** - Time to merge and a fix for private repositories
  - Compares the time to merge of AI-assisted and manual PRs
  - Shows the results as AI PR analysis, with Copilot, Claude and Codex next to each other
  - Masks the details of a private repository in CI when only that repository is analyzed
- **v1.0.1** - Masks PR titles, PR URLs and workflow names of private repositories in CI
- **v1.0.0** - First stable release
  - Runs on Node.js 24
  - npm CLI with JSON output
  - Counts all PRs of an organization (earlier versions reported 0)
  - Detected AI tool breakdown
  - Multi-repository analysis
  - Copilot detection (Review & Agent)
  - Mermaid chart generation
  - JSON/CSV output formats
  - HTTP caching and retry logic
  - Privacy features for CI environments
