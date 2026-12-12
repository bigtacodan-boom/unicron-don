#!/usr/bin/env node
/**
 * Startup check: admit every entry in registry/entries and report what loaded.
 *
 * This is the loader's real consumer — without it, entries would only ever be
 * admitted inside tests. Exit codes: 0 all entries admitted, 1 any refusal or
 * nothing loaded, 2 unusable directory.
 */
import { loadRegistryEntries } from '../src/loader.js';
import { builtInConnectorFactories } from '../src/factories.js';

async function main(): Promise<number> {
  let result;
  try {
    result = await loadRegistryEntries({ factories: builtInConnectorFactories() });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }

  console.log(`loaded ${result.loaded.length}, refused ${result.refused.length}`);

  for (const item of result.loaded) {
    const proof = item.record.conformance;
    console.log(
      `  ok      ${item.file}: ${item.record.capabilityId}/${item.record.providerId}@${item.record.connectorVersion}` +
        ` — proof ${proof.checks.length} checks, ${proof.passed ? 'passed' : 'FAILED'}, ran ${proof.ranAt}`,
    );
  }

  for (const item of result.refused) {
    console.error(`  refused ${item.file}:`);
    for (const issue of item.issues) console.error(`    - ${issue}`);
  }

  if (result.refused.length > 0 || result.loaded.length === 0) {
    console.error('registry did not load cleanly');
    return 1;
  }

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
