#!/usr/bin/env node
/**
 * Generate a repository research report (§9) and print it.
 *
 * Usage: npm run research -- <owner> <repo> [--ref <ref>] [--max-files N] [--json]
 *
 * Live use needs GITHUB_TOKEN for a usable rate limit; the command reports the
 * provider's refusal instead of inventing a report when data cannot be read.
 * Exit codes: 0 report produced, 1 the connector failed, 2 bad arguments.
 */
import { GitHubRepositoryConnector } from '../src/adapters/github.js';
import { RepositoryResearchConnector } from '../src/adapters/research.js';
import { renderResearchReport, type ResearchReport } from '../src/research.js';

function parseArgs(argv: readonly string[]): {
  owner: string;
  repo: string;
  ref?: string;
  maxFiles?: number;
  json: boolean;
} | null {
  const positional: string[] = [];
  let ref: string | undefined;
  let maxFiles: number | undefined;
  let json = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') {
      json = true;
    } else if (arg === '--ref') {
      ref = argv[index + 1];
      index += 1;
    } else if (arg === '--max-files') {
      const raw = Number(argv[index + 1]);
      if (!Number.isInteger(raw) || raw < 1) return null;
      maxFiles = raw;
      index += 1;
    } else if (arg.startsWith('--')) {
      return null;
    } else {
      positional.push(arg);
    }
  }

  const [owner, repo] = positional;
  if (!owner || !repo || positional.length > 2) return null;
  return { owner, repo, ref, maxFiles, json };
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    console.error(
      'usage: npm run research -- <owner> <repo> [--ref <ref>] [--max-files N] [--json]',
    );
    return 2;
  }

  const connector = new RepositoryResearchConnector({
    discovery: new GitHubRepositoryConnector(),
    maxFiles: args.maxFiles,
  });

  const input: Record<string, unknown> = { owner: args.owner, repo: args.repo };
  if (args.ref) input.ref = args.ref;
  if (args.maxFiles) input.maxFiles = args.maxFiles;

  const result = await connector.invoke<ResearchReport>('research.report', input);

  if (result.status !== 'succeeded') {
    console.error(`report generation failed: ${result.status} ${result.error.code}`);
    console.error(`  ${result.error.message}`);
    if (result.error.code === 'rate_limited') {
      console.error('  set GITHUB_TOKEN to raise the rate limit');
    }
    return 1;
  }

  process.stdout.write(
    args.json ? `${JSON.stringify(result.output, null, 2)}\n` : renderResearchReport(result.output),
  );
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  },
);
