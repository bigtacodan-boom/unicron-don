/**
 * The composition root: where a providerId becomes a live connector.
 *
 * Kept apart from the loader so the loader stays provider-agnostic, and apart
 * from the adapter so a new provider is one line here rather than a change to
 * the admission logic.
 */
import { GitHubRepositoryConnector } from './adapters/github.js';
import { RepositoryResearchConnector } from './adapters/research.js';
import type { ConnectorFactory } from './loader.js';
import type { Connector } from './contract.js';

/**
 * One provider can offer several capabilities, so the factory chooses on the
 * entry's capabilityId. An unknown pair is a configuration error with a named
 * reason, which the loader reports against the file.
 */
function githubConnector(capabilityId: string): Connector {
  if (capabilityId === 'repository-discovery') return new GitHubRepositoryConnector();
  if (capabilityId === 'repository-research') {
    return new RepositoryResearchConnector({ discovery: new GitHubRepositoryConnector() });
  }
  throw new Error(`provider "github" has no connector for capability "${capabilityId}"`);
}

/** Returns a fresh map each call; factories are cheap and hold no shared state. */
export function builtInConnectorFactories(): Record<string, ConnectorFactory> {
  return {
    github: (entry) => githubConnector(entry.capabilityId),
  };
}
