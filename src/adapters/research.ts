/**
 * Repository research connector — the registry's second capability (§9).
 *
 * It is a connector, not a service: it exposes operations through the same
 * §5.2 contract as every other adapter, so the orchestration layer can call it,
 * substitute it, and gate it on permissions exactly like repository discovery.
 *
 * It delegates all provider access to a discovery connector (the GitHub
 * adapter) instead of calling HTTP itself. That keeps one place where
 * credentials, retries and error mapping live, and it means the report cannot
 * claim a fact the adapter did not return.
 */
import {
  CONTRACT_VERSION,
  type Connector,
  type ConnectorDescriptor,
  type ConnectorError,
  type ConnectorResult,
  type HealthStatus,
  type InvocationContext,
  type JsonSchema,
  type Permission,
  type Telemetry,
  type TrustTier,
} from '../contract.js';
import { formatIssues, validate } from '../schema.js';
import { GitHubRepositoryConnector } from './github.js';
import {
  RESEARCH_CAPABILITY_ID,
  RESEARCH_CONNECTOR_VERSION,
  buildResearchReport,
  planFileReads,
  type ReadFile,
  type ResearchReport,
  type ResearchSubject,
  type TreeFile,
} from '../research.js';

const READ_PERMISSIONS = ['read-only-access', 'network-access'] as const;
const DEFAULT_MAX_FILES = 12;
const MAX_MAX_FILES = 40;
const MAX_FILE_BYTES = 64 * 1024;

const subjectKeys = {
  owner: { type: 'string' as const, description: 'Repository owner (user or organisation).' },
  repo: { type: 'string' as const, description: 'Repository name.' },
};

const reportInput: JsonSchema = {
  type: 'object',
  required: ['owner', 'repo'],
  properties: {
    ...subjectKeys,
    ref: { type: 'string', description: 'Branch, tag or commit SHA. Defaults to the default branch.' },
    maxFiles: {
      type: 'integer',
      description: `Maximum file texts to read (1–${MAX_MAX_FILES}). Defaults to ${DEFAULT_MAX_FILES}.`,
    },
  },
  additionalProperties: false,
};

const researchSection: JsonSchema = {
  type: 'object',
  required: ['id', 'key', 'title', 'findings', 'evidence', 'unknowns'],
  properties: {
    id: { type: 'number' },
    key: { type: 'string' },
    title: { type: 'string' },
    findings: { type: 'array', items: { type: 'string' } },
    evidence: { type: 'array', items: { type: 'string' } },
    unknowns: { type: 'array', items: { type: 'string' } },
  },
};

const reportOutput: JsonSchema = {
  type: 'object',
  required: ['capabilityId', 'version', 'generatedAt', 'subject', 'coverage', 'sections', 'finalReport'],
  properties: {
    capabilityId: { type: 'string' },
    version: { type: 'string' },
    generatedAt: { type: 'string' },
    subject: {
      type: 'object',
      required: ['owner', 'repo', 'fullName', 'ref', 'revision'],
      properties: {
        owner: { type: 'string' },
        repo: { type: 'string' },
        fullName: { type: 'string' },
        ref: { type: 'string' },
        revision: { type: 'string' },
        licenseSpdxId: { type: 'string' },
      },
    },
    coverage: {
      type: 'object',
      required: ['filesInTree', 'filesRead', 'maxFiles', 'treeTruncated', 'contentTrust'],
      properties: {
        filesInTree: { type: 'number' },
        filesRead: { type: 'number' },
        bytesRead: { type: 'number' },
        maxFiles: { type: 'number' },
        treeTruncated: { type: 'boolean' },
        contentTrust: { type: 'string' },
      },
    },
    sections: { type: 'array', items: researchSection },
    finalReport: {
      type: 'object',
      required: ['verdict', 'rationale', 'confidence', 'unresolvedQuestions', 'lastKnownTestStatus'],
      properties: {
        verdict: {
          type: 'string',
          enum: ['adopt', 'adapt', 'isolate', 'monitor', 'reject', 'investigate-further'],
        },
        rationale: { type: 'string' },
        confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
        unresolvedQuestions: { type: 'array', items: { type: 'string' } },
        lastKnownTestStatus: { type: 'string' },
      },
    },
  },
};

const inventoryOutput: JsonSchema = {
  type: 'object',
  required: ['capabilityId', 'version', 'generatedAt', 'subject', 'fileCount', 'languages'],
  properties: {
    capabilityId: { type: 'string' },
    version: { type: 'string' },
    generatedAt: { type: 'string' },
    subject: { type: 'object', required: ['fullName', 'ref', 'revision'], properties: { fullName: { type: 'string' } } },
    fileCount: { type: 'number' },
    truncated: { type: 'boolean' },
    languages: {
      type: 'array',
      items: {
        type: 'object',
        required: ['language', 'count'],
        properties: { language: { type: 'string' }, count: { type: 'number' } },
      },
    },
    manifests: { type: 'array', items: { type: 'string' } },
    tests: { type: 'array', items: { type: 'string' } },
    workflows: { type: 'array', items: { type: 'string' } },
  },
};

export type ResearchInventory = {
  capabilityId: string;
  version: string;
  generatedAt: string;
  subject: { fullName: string; ref: string; revision: string };
  fileCount: number;
  truncated: boolean;
  languages: { language: string; count: number }[];
  manifests: string[];
  tests: string[];
  workflows: string[];
};

const OPERATIONS = [
  {
    name: 'research.report',
    summary:
      'Produce the thirteen §9 deliverables for one repository from metadata, its tree and a bounded file sample.',
    input: reportInput,
    output: reportOutput,
    requiredPermissions: [...READ_PERMISSIONS],
    timeoutMs: 120_000,
    idempotent: true,
  },
  {
    name: 'research.inventory',
    summary: 'Tree-only inventory: file counts, languages, manifests, tests and CI workflows.',
    input: reportInput,
    output: inventoryOutput,
    requiredPermissions: [...READ_PERMISSIONS],
    timeoutMs: 60_000,
    idempotent: true,
  },
] as const;

type FailureStatus = 'failed' | 'timeout' | 'blocked' | 'not_attempted';

type RepositoryMetadata = {
  fullName: string;
  defaultBranch: string;
  visibility: string;
  archived: boolean;
  licenseSpdxId: string;
  stars: number;
  sizeKb: number;
  pushedAt: string;
};

type RepositoryTree = { sha: string; truncated: boolean; entries: TreeFile[] };
type RepositoryContents = { path: string; type: string; sha: string; size: number; text?: string };

export type RepositoryResearchOptions = {
  /** The connector used for all provider access. Defaults to a new GitHub adapter. */
  discovery?: Connector;
  now?: () => Date;
  maxFiles?: number;
};

function clampMaxFiles(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(Math.trunc(value), MAX_MAX_FILES));
}

export class RepositoryResearchConnector implements Connector {
  readonly descriptor: ConnectorDescriptor;

  readonly #discovery: Connector;
  readonly #clock: () => Date;
  readonly #maxFiles: number;

  constructor(options: RepositoryResearchOptions = {}) {
    this.#clock = options.now ?? (() => new Date());
    this.#maxFiles = clampMaxFiles(options.maxFiles, DEFAULT_MAX_FILES);

    // Any discovery provider works; GitHub is the default because it is the one
    // adapter that exists today (§9 names the GitHub API as the source).
    this.#discovery = options.discovery ?? new GitHubRepositoryConnector();

    this.descriptor = {
      provider: { id: 'github', name: 'GitHub', homepage: 'https://docs.github.com/en/rest' },
      capability: {
        id: RESEARCH_CAPABILITY_ID,
        version: RESEARCH_CONNECTOR_VERSION,
        summary:
          'Produce an evidence-backed repository investigation report (§9) from metadata, trees and a bounded file sample.',
      },
      connection: {
        baseUrl: this.#discovery.descriptor.connection.baseUrl,
        transport: this.#discovery.descriptor.connection.transport,
        configKeys: this.#discovery.descriptor.connection.configKeys,
      },
      auth: this.#discovery.descriptor.auth,
      permissions: [...READ_PERMISSIONS],
      operations: OPERATIONS,
      timeout: {
        defaultTimeoutMs: 120_000,
        maxTimeoutMs: 300_000,
        onTimeout: 'fail',
        maxAttempts: 1,
      },
      errors: {
        codes: [
          'invalid_input',
          'permission_denied',
          'unauthorized',
          'forbidden',
          'not_found',
          'rate_limited',
          'timeout',
          'network_error',
          'provider_error',
          'output_invalid',
          'unavailable',
        ],
        detailPolicy: 'redacted',
      },
      version: { connector: RESEARCH_CONNECTOR_VERSION, contract: CONTRACT_VERSION },
    };
  }

  async healthCheck(ctx: Partial<InvocationContext> = {}): Promise<HealthStatus> {
    return this.#discovery.healthCheck(ctx);
  }

  async invoke<T = unknown>(
    operation: string,
    input: unknown,
    ctx: Partial<InvocationContext> = {},
  ): Promise<ConnectorResult<T>> {
    const startedAt = this.#clock();
    const trustTier: TrustTier = ctx.trustTier ?? 'tier-3-untrusted';
    const definition = OPERATIONS.find((candidate) => candidate.name === operation);

    if (!definition) {
      return this.#fail('not_attempted', operation, startedAt, trustTier, 0, {
        code: 'invalid_input',
        message: `unknown operation: ${operation}`,
        retryable: false,
      });
    }

    const inputIssues = validate(input, definition.input);
    if (inputIssues.length > 0) {
      return this.#fail('not_attempted', operation, startedAt, trustTier, 0, {
        code: 'invalid_input',
        message: `invalid input: ${formatIssues(inputIssues)}`,
        retryable: false,
      });
    }

    const granted = new Set<Permission>(ctx.grantedPermissions ?? this.descriptor.permissions);
    const missing = definition.requiredPermissions.filter((permission) => !granted.has(permission));
    if (missing.length > 0) {
      return this.#fail('blocked', operation, startedAt, trustTier, 0, {
        code: 'permission_denied',
        message: `missing permissions: ${missing.join(', ')}`,
        retryable: false,
      });
    }

    const params = input as { owner: string; repo: string; ref?: string; maxFiles?: number };
    const owner = params.owner;
    const repo = params.repo;

    try {
      const metadata = await this.#discovery.invoke<RepositoryMetadata>(
        'repository.get',
        { owner, repo },
        ctx,
      );
      if (metadata.status !== 'succeeded') {
        return this.#delegatedFailure(metadata, operation, startedAt, trustTier, metadata.telemetry.attempts);
      }

      const treeInput: Record<string, unknown> = { owner, repo, recursive: true };
      if (params.ref) treeInput.ref = params.ref;
      const tree = await this.#discovery.invoke<RepositoryTree>('repository.tree', treeInput, ctx);
      if (tree.status !== 'succeeded') {
        return this.#delegatedFailure(tree, operation, startedAt, trustTier, tree.telemetry.attempts);
      }

      const ref = params.ref ?? metadata.output.defaultBranch;
      const attempts = metadata.telemetry.attempts + tree.telemetry.attempts;

      if (operation === 'research.inventory') {
        const inventory = buildInventory(metadata.output, tree.output, ref, this.#clock().toISOString());
        return {
          status: 'succeeded',
          output: inventory as T,
          telemetry: this.#telemetry(operation, startedAt, trustTier, attempts, metadata, tree),
        };
      }

      const maxFiles = clampMaxFiles(params.maxFiles, this.#maxFiles);
      const plan = planFileReads(tree.output.entries, maxFiles, MAX_FILE_BYTES);

      const files: ReadFile[] = [];
      const skippedReads = [...plan.skipped];
      const failedReads: { path: string; reason: string }[] = [];
      let attemptsUsed = attempts;

      for (const path of plan.read) {
        if (ctx.signal?.aborted) break;
        const contents = await this.#discovery.invoke<RepositoryContents>(
          'repository.contents',
          { owner, repo, path, ref },
          ctx,
        );
        attemptsUsed += contents.telemetry.attempts;

        if (contents.status !== 'succeeded') {
          failedReads.push({ path, reason: contents.error.code });
          continue;
        }
        if (typeof contents.output.text !== 'string') {
          skippedReads.push({ path, reason: 'provider returned no decodable text' });
          continue;
        }
        files.push({ path, bytes: contents.output.size, text: contents.output.text });
      }

      if (plan.read.length > 0 && files.length === 0 && failedReads.length > 0) {
        return this.#fail('failed', operation, startedAt, trustTier, attemptsUsed, {
          code: 'provider_error',
          message: `every planned file read failed (${failedReads[0].path}: ${failedReads[0].reason})`,
          retryable: false,
        });
      }

      const subject: ResearchSubject = {
        owner,
        repo,
        fullName: metadata.output.fullName,
        defaultBranch: metadata.output.defaultBranch,
        ref,
        revision: tree.output.sha,
        visibility: metadata.output.visibility,
        archived: metadata.output.archived,
        licenseSpdxId: metadata.output.licenseSpdxId,
        stars: metadata.output.stars,
        sizeKb: metadata.output.sizeKb,
        pushedAt: metadata.output.pushedAt,
      };

      const report: ResearchReport = buildResearchReport({
        subject,
        entries: tree.output.entries,
        treeSha: tree.output.sha,
        treeTruncated: tree.output.truncated,
        files,
        failedReads,
        skippedReads,
        generatedAt: this.#clock().toISOString(),
        maxFiles,
      });

      return {
        status: 'succeeded',
        output: report as T,
        telemetry: this.#telemetry(operation, startedAt, trustTier, attemptsUsed, metadata, tree),
      };
    } catch (error) {
      return this.#fail('failed', operation, startedAt, trustTier, 1, {
        code: 'provider_error',
        message: error instanceof Error ? error.message.split('\n')[0] : 'research failed',
        retryable: false,
      });
    }
  }

  #delegatedFailure(
    result: { status: FailureStatus; error: ConnectorError },
    operation: string,
    startedAt: Date,
    trustTier: TrustTier,
    attempts: number,
  ): ConnectorResult<never> {
    const status: FailureStatus =
      result.status === 'timeout' ? 'timeout' : result.status === 'blocked' ? 'blocked' : 'failed';
    return this.#fail(status, operation, startedAt, trustTier, attempts, result.error);
  }

  #telemetry(
    operation: string,
    startedAt: Date,
    trustTier: TrustTier,
    attempts: number,
    ...results: { telemetry: Telemetry }[]
  ): Telemetry {
    const telemetry: Telemetry = {
      providerId: this.descriptor.provider.id,
      capabilityId: this.descriptor.capability.id,
      operation,
      startedAt: startedAt.toISOString(),
      durationMs: Math.max(0, this.#clock().getTime() - startedAt.getTime()),
      attempts: Math.max(1, attempts),
      trustTier,
    };
    const last = results[results.length - 1]?.telemetry;
    if (last?.providerRequestId) telemetry.providerRequestId = last.providerRequestId;
    if (last?.quota) telemetry.quota = last.quota;
    if (last?.httpStatus !== undefined) telemetry.httpStatus = last.httpStatus;
    return telemetry;
  }

  #fail(
    status: FailureStatus,
    operation: string,
    startedAt: Date,
    trustTier: TrustTier,
    attempts: number,
    error: ConnectorError,
  ): ConnectorResult<never> {
    const telemetry: Telemetry = {
      providerId: this.descriptor.provider.id,
      capabilityId: this.descriptor.capability.id,
      operation,
      startedAt: startedAt.toISOString(),
      durationMs: Math.max(0, this.#clock().getTime() - startedAt.getTime()),
      attempts,
      trustTier,
    };
    if (error.httpStatus !== undefined) telemetry.httpStatus = error.httpStatus;
    return { status, error, telemetry };
  }
}

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'TypeScript',
  tsx: 'TypeScript',
  js: 'JavaScript',
  jsx: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  py: 'Python',
  go: 'Go',
  rs: 'Rust',
  java: 'Java',
  kt: 'Kotlin',
  rb: 'Ruby',
  php: 'PHP',
  cs: 'C#',
  cpp: 'C++',
  c: 'C',
  swift: 'Swift',
  sh: 'Shell',
  sql: 'SQL',
  sol: 'Solidity',
};

const MANIFEST_NAMES = new Set([
  'package.json',
  'pyproject.toml',
  'requirements.txt',
  'go.mod',
  'Cargo.toml',
  'composer.json',
  'Gemfile',
  'pom.xml',
  'build.gradle',
  'Makefile',
]);

/** Tree-only inventory: cheap enough to list before spending the read budget. */
export function buildInventory(
  metadata: RepositoryMetadata,
  tree: RepositoryTree,
  ref: string,
  generatedAt: string,
): ResearchInventory {
  const blobs = tree.entries.filter((entry) => entry.type === 'blob');
  const counts = new Map<string, number>();
  for (const entry of blobs) {
    const extension = entry.path.split('.').pop()?.toLowerCase() ?? '';
    const language = LANGUAGE_BY_EXTENSION[extension];
    if (!language) continue;
    counts.set(language, (counts.get(language) ?? 0) + 1);
  }

  return {
    capabilityId: RESEARCH_CAPABILITY_ID,
    version: RESEARCH_CONNECTOR_VERSION,
    generatedAt,
    subject: { fullName: metadata.fullName, ref, revision: tree.sha },
    fileCount: blobs.length,
    truncated: tree.truncated,
    languages: [...counts.entries()]
      .map(([language, count]) => ({ language, count }))
      .sort((left, right) => right.count - left.count || left.language.localeCompare(right.language)),
    manifests: blobs
      .map((entry) => entry.path)
      .filter((path) => MANIFEST_NAMES.has(path.split('/').pop() ?? ''))
      .sort(),
    tests: blobs
      .map((entry) => entry.path)
      .filter((path) => /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[tj]sx?$/.test(path))
      .sort(),
    workflows: blobs
      .map((entry) => entry.path)
      .filter((path) => /^\.github\/workflows\/[^/]+\.(yml|yaml)$/.test(path))
      .sort(),
  };
}
