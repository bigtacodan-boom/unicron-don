/**
 * The loader is where entries on disk meet the gate: it must admit what the
 * registry accepts and report, per file, why anything else was refused.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRegistryEntries } from '../src/loader.js';
import { builtInConnectorFactories } from '../src/factories.js';

const ENTRIES = fileURLToPath(new URL('../registry/entries', import.meta.url));

// The real factories: one provider, two capabilities. Building a connector makes
// no network call, so this stays offline.
const factories = builtInConnectorFactories();

function committedEntry(): Record<string, unknown> {
  return JSON.parse(readFileSync(join(ENTRIES, 'github-repository.json'), 'utf8')) as Record<
    string,
    unknown
  >;
}

async function withTempDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'tokj-registry-'));
  try {
    await run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function writeEntry(dir: string, name: string, entry: unknown): void {
  writeFileSync(join(dir, name), JSON.stringify(entry, null, 2), 'utf8');
}

test('admits both committed capability entries through the loader', async () => {
  const result = await loadRegistryEntries({ directory: ENTRIES, factories });

  assert.deepEqual(result.refused, []);
  assert.equal(result.loaded.length, 2);
  assert.deepEqual(
    result.loaded.map((item) => item.file),
    ['github-repository.json', 'github-research.json'],
  );

  const discovery = result.loaded.find((item) => item.file === 'github-repository.json');
  assert.equal(discovery?.record.capabilityId, 'repository-discovery');
  assert.equal(discovery?.record.providerId, 'github');
  assert.equal(discovery?.record.conformance.passed, true);
  assert.ok((discovery?.record.conformance.checks.length ?? 0) >= 8);
  assert.equal(result.registry.has('repository-discovery'), true);
  assert.ok(result.registry.operation('repository-discovery', 'repository.tree'));

  const research = result.loaded.find((item) => item.file === 'github-research.json');
  assert.equal(research?.record.capabilityId, 'repository-research');
  assert.equal(research?.record.conformance.passed, true);
  assert.deepEqual(research?.record.operations, ['research.report', 'research.inventory']);
  assert.ok(result.registry.operation('repository-research', 'research.report'));
  assert.equal(result.registry.implementations('repository-discovery').length, 1);
  assert.equal(result.registry.implementations('repository-research').length, 1);
});

test('refuses an entry whose conformance proof is missing', async () => {
  await withTempDir(async (dir) => {
    const entry = committedEntry();
    delete entry.conformance;
    writeEntry(dir, 'github-repository.json', entry);

    const result = await loadRegistryEntries({ directory: dir, factories });

    assert.equal(result.loaded.length, 0);
    assert.equal(result.refused.length, 1);
    assert.equal(result.refused[0].file, 'github-repository.json');
    assert.ok(
      result.refused[0].issues.some((issue) => issue.includes('conformance proof is required')),
      `unexpected issues: ${result.refused[0].issues.join(' | ')}`,
    );
  });
});

test('refuses an entry whose conformance proof is stale', async () => {
  await withTempDir(async (dir) => {
    const entry = committedEntry();
    const proof = entry.conformance as Record<string, unknown>;
    proof.connectorVersion = '0.0.9';
    writeEntry(dir, 'github-repository.json', entry);

    const result = await loadRegistryEntries({ directory: dir, factories });

    assert.equal(result.loaded.length, 0);
    assert.ok(
      result.refused[0].issues.some((issue) => issue.includes('conformance proof is stale')),
      `unexpected issues: ${result.refused[0].issues.join(' | ')}`,
    );
  });
});

test('refuses an entry whose provider has no factory, without constructing anything', async () => {
  await withTempDir(async (dir) => {
    writeEntry(dir, 'github-repository.json', committedEntry());

    const result = await loadRegistryEntries({ directory: dir, factories: {} as typeof factories });

    assert.equal(result.loaded.length, 0);
    assert.ok(
      result.refused[0].issues.some((issue) =>
        issue.includes('no connector factory registered for provider "github"'),
      ),
    );
  });
});

test('reports a malformed entry against its file instead of throwing', async () => {
  await withTempDir(async (dir) => {
    writeFileSync(join(dir, 'broken.json'), '{ this is not json', 'utf8');

    const result = await loadRegistryEntries({ directory: dir, factories });

    assert.equal(result.loaded.length, 0);
    assert.equal(result.refused[0].file, 'broken.json');
    assert.ok(result.refused[0].issues[0].startsWith('not valid JSON'));
  });
});

test('admits in filename order and refuses a duplicate registration', async () => {
  await withTempDir(async (dir) => {
    writeEntry(dir, 'a-first.json', committedEntry());
    writeEntry(dir, 'b-second.json', committedEntry());

    const result = await loadRegistryEntries({ directory: dir, factories });

    assert.equal(result.loaded.length, 1);
    assert.equal(result.loaded[0].file, 'a-first.json');
    assert.equal(result.refused.length, 1);
    assert.equal(result.refused[0].file, 'b-second.json');
    assert.ok(result.refused[0].issues.some((issue) => issue.includes('already registered')));
  });
});

test('treats an empty entry directory as a configuration error', async () => {
  await withTempDir(async (dir) => {
    await assert.rejects(
      () => loadRegistryEntries({ directory: dir, factories }),
      /no registry entries found/,
    );
  });
});

test('treats an unreadable directory as a configuration error', async () => {
  await assert.rejects(
    () => loadRegistryEntries({ directory: join(tmpdir(), 'tokj-registry-missing-dir'), factories }),
    /registry entry directory is unreadable/,
  );
});
