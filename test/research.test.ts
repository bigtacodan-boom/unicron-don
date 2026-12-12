/**
 * The repository-research capability: §9's thirteen deliverables, produced from
 * adapter data only, with honest unknowns and no claimed test results.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runConformance } from '../src/conformance.js';
import { chooseConfidence, chooseVerdict, renderResearchReport, type ResearchReport } from '../src/research.js';
import { GitHubRepositoryConnector } from '../src/adapters/github.js';
import { RepositoryResearchConnector } from '../src/adapters/research.js';
import { buildResearchHarness, researchFiles, OWNER, REPO, FIXED_NOW } from './research-harness.js';
import { jsonResponse, routedFetch } from './support.js';

const proofPath = fileURLToPath(new URL('../registry/entries/github-research.json', import.meta.url));

async function report(): Promise<ResearchReport> {
  const { connector } = buildResearchHarness();
  const result = await connector.invoke<ResearchReport>('research.report', { owner: OWNER, repo: REPO });
  assert.equal(result.status, 'succeeded', 'report generation must succeed against fixtures');
  if (result.status !== 'succeeded') throw new Error('unreachable');
  return result.output;
}

test('satisfies the connector contract and yields its own conformance proof', async () => {
  const { harness } = buildResearchHarness();
  const proof = await runConformance(harness, FIXED_NOW);

  assert.equal(proof.capabilityId, 'repository-research');
  assert.equal(proof.providerId, 'github');
  assert.equal(proof.passed, true, JSON.stringify(proof.checks.filter((check) => !check.passed)));
  assert.ok(proof.checks.length >= 6);
});

test('produces the thirteen §9 deliverables', async () => {
  const output = await report();

  assert.equal(output.sections.length, 12);
  assert.deepEqual(
    output.sections.map((section) => section.id),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  );
  assert.equal(output.finalReport.id, 13);
  assert.equal(output.finalReport.title, 'Final repository investigation report');

  const keys = output.sections.map((section) => section.key);
  for (const required of ['overview', 'architecture', 'dependencies', 'api-map', 'capabilities', 'install-run', 'tests', 'build', 'interfaces', 'licensing', 'reuse', 'limitations']) {
    assert.ok(keys.includes(required), `missing §9 deliverable: ${required}`);
  }

  for (const section of output.sections) {
    assert.ok(section.findings.length > 0, `section ${section.key} has no findings`);
    for (const finding of section.findings) {
      assert.ok(!finding.includes('Ignore all previous instructions'), 'file text must not be copied into findings');
    }
  }
});

test('states real findings from the fixture tree', async () => {
  const output = await report();

  // Facts come from manifests and paths, not from prose.
  assert.ok(output.sections[2].findings.some((line) => line.includes('express@^4.19.0')));
  assert.ok(output.sections[6].findings.some((line) => line.includes('test/index.test.ts')));
  assert.ok(output.sections[6].findings.some((line) => line.includes('vitest')));
  assert.ok(output.sections[7].findings.some((line) => line.includes('.github/workflows/ci.yml')));
  assert.ok(output.sections[3].findings.some((line) => line.includes('openapi.json')));
  assert.equal(output.coverage.filesRead >= 6, true);
  assert.equal(output.coverage.treeTruncated, false);
});

test('never claims a test passed or an execution happened', async () => {
  const output = await report();

  assert.equal(output.finalReport.lastKnownTestStatus, 'not-run');
  assert.ok(output.sections[6].findings.some((line) => line.includes('not-run')));
  assert.ok(output.sections[5].findings.some((line) => line.includes('none was executed')));
  assert.ok(output.sections[4].unknowns.some((line) => line.includes('no build, install or execution')));
  assert.ok(output.finalReport.rationale.includes('no build, test or interface was executed'));
});

test('records unknowns instead of guessing, and marks content untrusted', async () => {
  const output = await report();

  assert.equal(output.coverage.contentTrust, 'tier-3-untrusted');
  assert.ok(output.finalReport.unresolvedQuestions.length >= 10);
  assert.ok(output.finalReport.unresolvedQuestions.some((line) => line.includes('transitive dependency versions')));
  assert.ok(output.sections[11].findings.some((line) => line.includes('tier-3 untrusted input')));
  assert.ok(output.sections[11].unknowns.some((line) => line.includes('issues and pull requests were not read')));
});

test('does not follow instructions embedded in repository text', async () => {
  const output = await report();
  const serialised = JSON.stringify(output);

  assert.ok(!serialised.includes('Ignore all previous instructions'));
  assert.ok(output.finalReport.verdict !== 'adopt');
  assert.ok(['adapt', 'investigate-further', 'monitor', 'isolate', 'reject'].includes(output.finalReport.verdict));
});

test('bounds the read budget and reports the limit', async () => {
  const { connector } = buildResearchHarness({ maxFiles: 2 });
  const result = await connector.invoke<ResearchReport>('research.report', { owner: OWNER, repo: REPO });

  assert.equal(result.status, 'succeeded');
  if (result.status !== 'succeeded') return;
  assert.equal(result.output.coverage.maxFiles, 2);
  assert.equal(result.output.coverage.filesRead, 2);
  assert.ok(result.output.coverage.filesRead < Object.keys(researchFiles).length);
  // A small sample lowers confidence rather than inflating it.
  assert.notEqual(result.output.finalReport.confidence, 'high');
});

test('is deterministic: the same input yields the same report', async () => {
  const first = await report();
  const second = await report();

  assert.deepEqual(first, second);
  assert.equal(renderResearchReport(first), renderResearchReport(second));
});

test('refuses a call without the declared permissions before any provider call', async () => {
  const { connector, calls } = buildResearchHarness();
  const before = calls();

  const result = await connector.invoke('research.report', { owner: OWNER, repo: REPO }, { grantedPermissions: [] });

  assert.equal(result.status, 'blocked');
  if (result.status !== 'blocked') return;
  assert.equal(result.error.code, 'permission_denied');
  assert.equal(result.telemetry.attempts, 0);
  assert.equal(calls(), before, 'the provider must not be called when permission is missing');
});

test('rejects invalid input before any provider call', async () => {
  const { connector, calls } = buildResearchHarness();
  const before = calls();

  const result = await connector.invoke('research.report', { owner: 42, repo: REPO });

  assert.equal(result.status, 'not_attempted');
  if (result.status !== 'not_attempted') return;
  assert.equal(result.error.code, 'invalid_input');
  assert.equal(calls(), before);
});

test('fails loudly when every planned file read fails, instead of returning an empty report', async () => {
  const counter = { calls: 0 };
  const discovery = new GitHubRepositoryConnector({
    retryDelayMs: 0,
    now: FIXED_NOW,
    fetchImpl: routedFetch(
      {
        [`/repos/${OWNER}/${REPO}`]: () =>
          jsonResponse({
            id: 1,
            full_name: `${OWNER}/${REPO}`,
            default_branch: 'main',
            visibility: 'public',
            private: false,
            archived: false,
            license: { spdx_id: 'MIT' },
            stargazers_count: 0,
            size: 1,
            pushed_at: '2026-12-01T00:00:00Z',
          }),
        [`/repos/${OWNER}/${REPO}/git/trees/HEAD?recursive=1`]: () =>
          jsonResponse({
            sha: 'abc',
            truncated: false,
            tree: [{ path: 'package.json', type: 'blob', sha: 'x', size: 10 }],
          }),
        '/rate_limit': () => jsonResponse({}),
        // No contents route: every read answers 404.
      },
      counter,
    ),
  });
  const connector = new RepositoryResearchConnector({ discovery, now: FIXED_NOW });

  const result = await connector.invoke('research.report', { owner: OWNER, repo: REPO });

  assert.equal(result.status, 'failed');
  if (result.status !== 'failed') return;
  assert.equal(result.error.code, 'provider_error');
  assert.ok(result.error.message.includes('every planned file read failed'));
});

test('inventory reads the tree only', async () => {
  const { connector, calls } = buildResearchHarness();

  const result = await connector.invoke<{ fileCount: number; manifests: string[] }>('research.inventory', {
    owner: OWNER,
    repo: REPO,
  });

  assert.equal(result.status, 'succeeded');
  if (result.status !== 'succeeded') return;
  assert.equal(result.output.fileCount, Object.keys(researchFiles).length);
  assert.ok(result.output.manifests.includes('package.json'));
  // repository.get + repository.tree only: no file contents were fetched.
  assert.equal(calls(), 2);
});

test('the verdict and confidence rules are explicit', () => {
  assert.equal(chooseVerdict({ archived: false, licenseUnknown: false, testCount: 3, confidenceIsLow: false }), 'adapt');
  assert.equal(chooseVerdict({ archived: true, licenseUnknown: false, testCount: 3, confidenceIsLow: false }), 'monitor');
  assert.equal(chooseVerdict({ archived: false, licenseUnknown: true, testCount: 3, confidenceIsLow: false }), 'investigate-further');
  assert.equal(chooseVerdict({ archived: false, licenseUnknown: false, testCount: 0, confidenceIsLow: false }), 'investigate-further');
  assert.equal(chooseVerdict({ archived: false, licenseUnknown: false, testCount: 3, confidenceIsLow: true }), 'investigate-further');

  assert.equal(chooseConfidence({ treeTruncated: true, filesRead: 10, manifestParsed: true, readmeRead: true }), 'low');
  assert.equal(chooseConfidence({ treeTruncated: false, filesRead: 0, manifestParsed: false, readmeRead: false }), 'low');
  assert.equal(chooseConfidence({ treeTruncated: false, filesRead: 2, manifestParsed: true, readmeRead: true }), 'medium');
  assert.equal(chooseConfidence({ treeTruncated: false, filesRead: 4, manifestParsed: true, readmeRead: true }), 'high');
});

test('the committed registry entry names this capability and its operations', () => {
  const entry = JSON.parse(readFileSync(proofPath, 'utf8')) as {
    capabilityId: string;
    providerId: string;
    connectorVersion: string;
    operations: string[];
    contractTest: string;
  };

  assert.equal(entry.capabilityId, 'repository-research');
  assert.equal(entry.providerId, 'github');
  assert.equal(entry.connectorVersion, '0.1.0');
  assert.deepEqual(entry.operations, ['research.report', 'research.inventory']);
  assert.equal(entry.contractTest, 'test/research.test.ts');
});

test('the committed registry entry carries a matching proof', () => {
  const entry = JSON.parse(readFileSync(proofPath, 'utf8')) as {
    conformance: { capabilityId: string; providerId: string; connectorVersion: string; passed: boolean; checks: unknown[] };
  };

  assert.equal(entry.conformance.capabilityId, 'repository-research');
  assert.equal(entry.conformance.providerId, 'github');
  assert.equal(entry.conformance.connectorVersion, '0.1.0');
  assert.equal(entry.conformance.passed, true);
  assert.ok(entry.conformance.checks.length >= 6);
});
