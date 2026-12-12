/**
 * Registry entry loader (§14 Phase 1, §13 evidence).
 *
 * Reads `registry/entries/*.json`, builds the connector each entry names, and
 * admits it through the registry. Admission is the registry's job, not the
 * loader's: an entry with a missing or stale proof is refused by
 * `CapabilityRegistry.register` and its issues are reported here against the
 * file that carried them.
 *
 * Refusal is a result, not an exception — a startup should be able to say
 * "one of two entries loaded, here is why the other did not" — but a directory
 * with no entries at all is a configuration error and throws.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  CapabilityRegistry,
  RegistryError,
  type CapabilityRecord,
  type RegistrationEntry,
} from './registry.js';
import type { Connector } from './contract.js';

/** providerId → connector constructor. */
export type ConnectorFactory = (entry: RegistrationEntry) => Connector;

export type RegistryLoadOptions = {
  /** Directory of entry files. Defaults to `registry/entries` under the working directory. */
  directory?: string;
  /** Constructors keyed by providerId; an entry with no factory is refused. */
  factories: Record<string, ConnectorFactory>;
  /** Admit into an existing registry instead of a fresh one. */
  registry?: CapabilityRegistry;
  now?: () => Date;
};

export type LoadedEntry = {
  file: string;
  record: CapabilityRecord;
  connector: Connector;
};

export type RefusedEntry = {
  file: string;
  issues: readonly string[];
};

export type RegistryLoadResult = {
  registry: CapabilityRegistry;
  loaded: readonly LoadedEntry[];
  refused: readonly RefusedEntry[];
};

export function defaultEntryDirectory(): string {
  return join(process.cwd(), 'registry', 'entries');
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function loadRegistryEntries(
  options: RegistryLoadOptions,
): Promise<RegistryLoadResult> {
  const registry = options.registry ?? new CapabilityRegistry();
  const directory = options.directory ?? defaultEntryDirectory();
  const now = options.now ?? (() => new Date());
  const loaded: LoadedEntry[] = [];
  const refused: RefusedEntry[] = [];

  let files: string[];
  try {
    // Sorted so two runs admit in the same order and report the same refusals.
    files = readdirSync(directory)
      .filter((name) => name.endsWith('.json'))
      .sort();
  } catch (error) {
    throw new Error(`registry entry directory is unreadable: ${directory} (${messageOf(error)})`);
  }

  if (files.length === 0) {
    throw new Error(`no registry entries found in ${directory}`);
  }

  for (const file of files) {
    const path = join(directory, file);

    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(path, 'utf8'));
    } catch (error) {
      refused.push({ file, issues: [`not valid JSON: ${messageOf(error)}`] });
      continue;
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      refused.push({ file, issues: ['entry is not a JSON object'] });
      continue;
    }

    const entry = parsed as RegistrationEntry;
    if (typeof entry.providerId !== 'string' || entry.providerId.length === 0) {
      refused.push({ file, issues: ['entry has no providerId'] });
      continue;
    }

    const factory = options.factories[entry.providerId];
    if (!factory) {
      refused.push({ file, issues: [`no connector factory registered for provider "${entry.providerId}"`] });
      continue;
    }

    let connector: Connector;
    try {
      connector = factory(entry);
    } catch (error) {
      refused.push({
        file,
        issues: [`connector factory for "${entry.providerId}" threw: ${messageOf(error)}`],
      });
      continue;
    }

    try {
      const record = registry.register(entry, connector, now);
      loaded.push({ file, record, connector });
    } catch (error) {
      refused.push({
        file,
        issues: error instanceof RegistryError ? error.issues : [messageOf(error)],
      });
    }
  }

  return { registry, loaded, refused };
}
