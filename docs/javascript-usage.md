# PR Analysis Tool

A JavaScript/Node.js tool for analyzing GitHub pull requests to track the use of AI tools (GitHub Copilot, Claude and Codex) and compare the time to merge of AI-assisted and manual PRs.

## Features

- **AI Tool Detection**: Automatically detects GitHub Copilot, Claude and Codex in PRs with categorization:
  - `agent`: Code generation/development assistance
  - `review`: Code review assistance  
  - `none`: No AI tool detected
- **Time to Merge**: Median time from creation to merge for AI-assisted and manual PRs

- **Multiple Output Formats**: Supports both JSON and CSV output
- **Flexible Analysis**: Analyze single repositories or all user repositories
- **Visualization**: Generate Mermaid charts for GitHub Actions step summaries
- **Privacy-Aware**: Masks private repository information in CI environments
- **Caching**: HTTP request caching to reduce API calls and improve performance

## Installation

```bash
npm install
```

## Usage

### Environment Variables

Set these environment variables before running:

```bash
export GITHUB_TOKEN="your_github_personal_access_token"
export GITHUB_REPOSITORY_OWNER="username" 
export OUTPUT_FORMAT="json"  # or "csv"
export ANALYZE_ALL_REPOS="true"  # or "false" for single repo
export GITHUB_REPOSITORY_NAME="repo_name"  # if analyzing single repo
```

### Command Line Interface

The tool supports two main modes of operation:

#### Analyze Pull Requests

```bash
# Analyze all repositories for a user
npm run analyze

# Or use the direct command
node src/index.js analyze --all-repos

# Analyze a specific repository
node src/index.js analyze --repo my-repo

# Use CSV output format
node src/index.js analyze --format csv --all-repos
```

An option wins from its environment variable. `--all-repos` and `--repo` can't be combined.

#### Generate Charts

```bash
# Generate Mermaid charts from analysis results
npm run charts

# Or use the direct command  
node src/index.js charts
```

#### Mode Parameter

You can also use the `--mode` parameter for backward compatibility:

```bash
node src/index.js --mode=analyze
node src/index.js --mode=charts
```

### Available Commands

- `npm run start` - Interactive mode (prompts for mode selection)
- `npm run analyze` - Run PR analysis
- `npm run charts` - Generate Mermaid charts
- `npm test` - Run unit tests
- `npm run lint` - Run ESLint (when configured)

## Output

### JSON Format
The tool generates comprehensive JSON files with weekly breakdowns including:
- Total PRs per week
- Copilot, Claude and Codex assisted PRs (by type)
- Time to merge of AI-assisted and manual PRs, for the whole period
- Collaborator statistics
- Repository information
- Individual PR details

### CSV Format
Simplified CSV output with weekly summary data suitable for spreadsheet analysis. The time to merge comparison is in its own file, `time_to_merge_*.csv`, with one row per group.

### Mermaid Charts
When run in GitHub Actions, generates visual charts showing:
- PR trends over time
- Usage percentage of Copilot, Claude and Codex
- Distribution over the AI tools
- Copilot assistance type breakdowns

## Testing

Run the comprehensive test suite:

```bash
npm test
```

The test suite includes 10 test cases covering:
- Real-world PR detection scenarios
- Edge cases for reviewer name patterns
- Dependabot detection
- All Copilot collaboration types

## Architecture

The tool is modular with separate concerns:

- `src/pr-analyzer.js` - Core analysis logic and GitHub API integration
- `src/ai-tools.js` - The detected AI tools
- `src/time-to-merge.js` - Time to merge comparison
- `src/mermaid-generator.js` - Chart generation and visualization
- `src/index.js` - Command-line interface and orchestration
- `tests/` - Comprehensive test suite

## GitHub Actions Integration

The tool is designed to work seamlessly in GitHub Actions workflows with:
- Environment detection for CI/CD contexts
- Privacy protection for private repositories
- Step summary integration for chart display
- Efficient caching to respect rate limits

## AI Tool Detection Logic

The first match decides the tool (`copilot`, `claude` or `codex`) and the type:

1. **Author**: PR created by the bot of a tool → `agent`
2. **Assignee**: The bot is an assignee → `agent`
3. **Reviewer**: The bot reviewed the PR → `review`
4. **Commits**: A `Co-authored-by` trailer with the tool → `agent`. For Copilot, a mention in the commit message also counts → context-based
5. **Title and description**: Copilot only, a mention of Copilot or "AI-assisted" → context-based

## Rate Limiting

The tool includes built-in rate limit monitoring and efficient caching to minimize GitHub API usage while providing comprehensive analysis.