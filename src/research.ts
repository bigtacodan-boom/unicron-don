/**
 * Repository research report — §9 of MASTER_ENGINEERING_SPEC.md.
 *
 * Pure analysis: it reads repository metadata, a tree and a bounded set of file
 * texts, and returns the thirteen deliverables §9 asks for. Nothing here
 * performs I/O, so the same input always yields the same report apart from the
 * timestamp.
 *
 * Two rules shape every finding:
 *   1. A statement is made only from structural evidence (paths, manifest keys,
 *      file sizes, workflow filenames). Prose is never interpreted, because
 *      fetched text is untrusted (§10) and may be written to redirect an agent.
 *   2. What could not be established is recorded as an unknown. A test is never
 *      reported as passing: this module runs nothing.
 */
import type { TrustTier } from './contract.js';

export const RESEARCH_CAPABILITY_ID = 'repository-research';
export const RESEARCH_CONNECTOR_VERSION = '0.1.0';

export type ResearchSubject = {
  owner: string;
  repo: string;
  fullName: string;
  defaultBranch: string;
  ref: string;
  revision: string;
  visibility: string;
  archived: boolean;
  licenseSpdxId: string;
  stars: number;
  sizeKb: number;
  pushedAt: string;
};

export type TreeFile = {
  path: string;
  type: string;
  sha: string;
  size: number;
};

export type ReadFile = {
  path: string;
  bytes: number;
  text: string;
};

export type ResearchSection = {
  /** §9 deliverable number, 1–12. The final report is deliverable 13. */
  id: number;
  key: string;
  title: string;
  findings: string[];
  evidence: string[];
  unknowns: string[];
};

export type ResearchVerdict =
  | 'adopt'
  | 'adapt'
  | 'isolate'
  | 'monitor'
  | 'reject'
  | 'investigate-further';

export type ResearchConfidence = 'low' | 'medium' | 'high';

export type ResearchReport = {
  capabilityId: typeof RESEARCH_CAPABILITY_ID;
  version: typeof RESEARCH_CONNECTOR_VERSION;
  generatedAt: string;
  subject: ResearchSubject;
  coverage: {
    filesInTree: number;
    filesRead: number;
    bytesRead: number;
    maxFiles: number;
    treeTruncated: boolean;
    failedReads: number;
    skippedReads: number;
    /** Every file text read is untrusted input (§10.1). */
    contentTrust: TrustTier;
  };
  sections: ResearchSection[];
  finalReport: {
    id: 13;
    title: string;
    verdict: ResearchVerdict;
    rationale: string;
    confidence: ResearchConfidence;
    unresolvedQuestions: string[];
    /** Recorded so a consumer cannot mistake this for a test run. */
    lastKnownTestStatus: 'not-run';
  };
};

export type ResearchInput = {
  subject: ResearchSubject;
  entries: readonly TreeFile[];
  treeSha: string;
  treeTruncated: boolean;
  files: readonly ReadFile[];
  failedReads: readonly { path: string; reason: string }[];
  skippedReads: readonly { path: string; reason: string }[];
  generatedAt: string;
  maxFiles: number;
};

// ---------------------------------------------------------------------------
// File selection
// ---------------------------------------------------------------------------

const MANIFESTS = [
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
  'Dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
];

const README = /^readme(\.(md|markdown|rst|txt))?$/i;
const WORKFLOW = /^\.github\/workflows\/[^/]+\.(yml|yaml)$/;
const API_DEFINITION = /(^|\/)(openapi|swagger)[^/]*\.(json|ya?ml)$/i;
const MCP_DEFINITION = /(^|\/)(\.?mcp[^/]*|mcp-server[^/]*)\.(json|ya?ml|[jt]s)$/i;
const ENTRY_POINT = /^(src\/index\.[tj]sx?|src\/main\.[tj]sx?|index\.[tj]sx?|main\.py|app\.py|cmd\/[^/]+\/main\.go)$/;
const TEST_FILE = /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[tj]sx?$|(^|\/)test_[^/]+\.py$/;
const LOCKFILE = /^(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|Cargo\.lock|go\.sum|Gemfile\.lock|composer\.lock)$/;

function tierOf(path: string): number {
  const base = path.split('/').pop() ?? path;
  if (MANIFESTS.includes(path) || MANIFESTS.includes(base)) return 0;
  if (path.includes('/') === false && README.test(path)) return 1;
  if (WORKFLOW.test(path)) return 2;
  if (API_DEFINITION.test(path) || MCP_DEFINITION.test(path)) return 3;
  if (ENTRY_POINT.test(path)) return 4;
  if (TEST_FILE.test(path)) return 5;
  if (/\.md$/i.test(path)) return 6;
  return 7;
}

/**
 * Deterministic read plan. Manifests and the README answer most of §9; source
 * files are read last, because a report that reads forty arbitrary sources and
 * no manifest is worse than one that reads the manifest and stops.
 */
export function planFileReads(
  entries: readonly TreeFile[],
  maxFiles: number,
  maxFileBytes = 64 * 1024,
): { read: string[]; skipped: { path: string; reason: string }[] } {
  const blobs = entries
    .filter((entry) => entry.type === 'blob')
    .slice()
    .sort((left, right) => left.path.localeCompare(right.path));

  const skipped: { path: string; reason: string }[] = [];
  const ranked = blobs
    .filter((entry) => !LOCKFILE.test(entry.path))
    .map((entry) => ({ entry, tier: tierOf(entry.path) }))
    .sort((left, right) => left.tier - right.tier || left.entry.path.localeCompare(right.entry.path));

  const read: string[] = [];
  let testsTaken = 0;
  let otherTaken = 0;

  for (const { entry, tier } of ranked) {
    if (read.length >= maxFiles) break;
    if (tier === 5 && testsTaken >= 3) continue;
    if (tier === 7 && otherTaken >= 2) continue;
    if (entry.size > maxFileBytes) {
      skipped.push({ path: entry.path, reason: `larger than the ${maxFileBytes}-byte read budget` });
      continue;
    }
    read.push(entry.path);
    if (tier === 5) testsTaken += 1;
    if (tier === 7) otherTaken += 1;
  }

  return { read, skipped };
}

// ---------------------------------------------------------------------------
// Structural facts
// ---------------------------------------------------------------------------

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

const TEST_FRAMEWORKS: Record<string, string> = {
  vitest: 'vitest',
  jest: 'jest',
  mocha: 'mocha',
  ava: 'ava',
  tap: 'tap',
  '@playwright/test': 'playwright',
  cypress: 'cypress',
  pytest: 'pytest',
  'node:test': 'node:test',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJson(files: readonly ReadFile[], path: string): Record<string, unknown> | undefined {
  const file = files.find((candidate) => candidate.path === path);
  if (!file) return undefined;
  try {
    const parsed: unknown = JSON.parse(file.text);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function dependencyPairs(value: unknown): { name: string; version: string }[] {
  if (!isRecord(value)) return [];
  return Object.entries(value)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .map(([name, version]) => ({ name, version }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function countByExtension(paths: readonly string[]): { language: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const path of paths) {
    const extension = path.split('.').pop()?.toLowerCase() ?? '';
    const language = LANGUAGE_BY_EXTENSION[extension];
    if (!language) continue;
    counts.set(language, (counts.get(language) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([language, count]) => ({ language, count }))
    .sort((left, right) => right.count - left.count || left.language.localeCompare(right.language));
}

function requirementNames(text: string): { name: string; version: string }[] {
  const names: { name: string; version: string }[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#') || line.startsWith('-')) continue;
    const match = /^([A-Za-z0-9_.\-]+)\s*(\[[^\]]+\])?\s*([<>=!~]=?\s*[^;#\s]+)?/.exec(line);
    if (!match) continue;
    names.push({ name: match[1], version: (match[3] ?? '').trim() });
  }
  return names.sort((left, right) => left.name.localeCompare(right.name));
}

function parseMakeTargets(text: string): string[] {
  const targets: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const match = /^([A-Za-z0-9_.-]+):(?!=)/.exec(rawLine);
    if (match) targets.push(match[1]);
  }
  return [...new Set(targets)].sort();
}

function topLevelDirectories(paths: readonly string[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const path of paths) {
    const slash = path.indexOf('/');
    if (slash <= 0) continue;
    const name = path.slice(0, slash);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name));
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function sorted(values: Iterable<string>): string[] {
  return [...values].sort((left, right) => left.localeCompare(right));
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export function buildResearchReport(input: ResearchInput): ResearchReport {
  const { subject, entries, files } = input;
  const paths = entries.filter((entry) => entry.type === 'blob').map((entry) => entry.path);
  const treeFiles = paths.length;
  const languages = countByExtension(paths);
  const directories = topLevelDirectories(paths);

  const manifests = paths.filter((path) => MANIFESTS.includes(path.split('/').pop() ?? ''));
  const workflows = paths.filter((path) => WORKFLOW.test(path));
  const apiDefinitions = paths.filter((path) => API_DEFINITION.test(path));
  const mcpDefinitions = paths.filter((path) => MCP_DEFINITION.test(path));
  const tests = paths.filter((path) => TEST_FILE.test(path));
  const docs = paths.filter((path) => /\.(md|mdx|rst|adoc)$/i.test(path));
  const licenseFiles = paths.filter((path) => /^(licence|license|copying|notice)(\.|$)/i.test(path.split('/').pop() ?? ''));
  const lockfiles = paths.filter((path) => LOCKFILE.test(path));
  const entryPoints = paths.filter((path) => ENTRY_POINT.test(path));
  const fileSet = new Set(files.map((file) => file.path));

  const packageJson = readJson(files, 'package.json');
  const dependencies = dependencyPairs(packageJson?.dependencies);
  const devDependencies = dependencyPairs(packageJson?.devDependencies);
  const scripts = isRecord(packageJson?.scripts)
    ? Object.entries(packageJson.scripts)
        .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
        .sort((left, right) => left[0].localeCompare(right[0]))
    : [];
  const engines = isRecord(packageJson?.engines) ? packageJson.engines : undefined;
  const bin = isRecord(packageJson?.bin) ? sorted(Object.keys(packageJson.bin)) : [];

  const requirementsFile = files.find((file) => file.path === 'requirements.txt');
  const requirements = requirementsFile ? requirementNames(requirementsFile.text) : [];
  const makefile = files.find((file) => file.path === 'Makefile');
  const makeTargets = makefile ? parseMakeTargets(makefile.text) : [];

  const detectedFrameworks = sorted(
    unique([
      ...devDependencies.map((dependency) => TEST_FRAMEWORKS[dependency.name] ?? ''),
      ...dependencies.map((dependency) => TEST_FRAMEWORKS[dependency.name] ?? ''),
      ...requirements.map((requirement) => TEST_FRAMEWORKS[requirement.name] ?? ''),
      ...(files.some((file) => /\bnode:test\b/.test(file.text)) ? ['node:test'] : []),
    ]).filter((name) => name.length > 0),
  );

  const readme = files.find((file) => file.path.includes('/') === false && README.test(file.path));
  const packageManagers = sorted(
    unique([
      ...(lockfiles.some((path) => path === 'package-lock.json') ? ['npm (package-lock.json)'] : []),
      ...(lockfiles.some((path) => path === 'yarn.lock') ? ['yarn (yarn.lock)'] : []),
      ...(lockfiles.some((path) => path === 'pnpm-lock.yaml') ? ['pnpm (pnpm-lock.yaml)'] : []),
      ...(lockfiles.some((path) => path === 'poetry.lock') ? ['poetry (poetry.lock)'] : []),
      ...(lockfiles.some((path) => path === 'go.sum') ? ['go modules (go.sum)'] : []),
      ...(lockfiles.some((path) => path === 'Cargo.lock') ? ['cargo (Cargo.lock)'] : []),
      ...(lockfiles.some((path) => path === 'Gemfile.lock') ? ['bundler (Gemfile.lock)'] : []),
      ...(lockfiles.some((path) => path === 'composer.lock') ? ['composer (composer.lock)'] : []),
    ]),
  );

  const licenseUnknown = subject.licenseSpdxId === 'NOASSERTION' && licenseFiles.length === 0;
  const codeLanguages = languages.filter((entry) => entry.language !== 'Shell' && entry.language !== 'SQL');
  const failedPaths = input.failedReads.map((failure) => failure.path);

  const sections: ResearchSection[] = [];
  const push = (section: ResearchSection): void => {
    sections.push(section);
  };

  // 1 — Repository overview
  push({
    id: 1,
    key: 'overview',
    title: 'Repository overview',
    findings: [
      `repository: ${subject.fullName} (owner ${subject.owner}, name ${subject.repo})`,
      `examined ref: ${subject.ref} at revision ${subject.revision}`,
      `default branch: ${subject.defaultBranch}; visibility: ${subject.visibility}; archived: ${String(subject.archived)}`,
      `declared licence: ${subject.licenseSpdxId}; licence files in the tree: ${licenseFiles.length === 0 ? 'none' : licenseFiles.join(', ')}`,
      `repository size: ${subject.sizeKb} KiB; stars: ${subject.stars}; last push: ${subject.pushedAt || 'not reported'}`,
      `files in the examined tree: ${treeFiles}; top-level directories: ${directories.length === 0 ? 'none' : directories.map((item) => `${item.name} (${item.count})`).join(', ')}`,
      `code files by language: ${languages.length === 0 ? 'none recognised' : languages.map((item) => `${item.language} ${item.count}`).join(', ')}`,
    ],
    evidence: sorted([...paths.slice(0, 1), ...entryPoints].slice(0, 6)),
    unknowns: [
      ...(readme ? [] : ['no README was read, so no stated purpose was taken from prose']),
      ...(input.treeTruncated ? ['the tree was truncated by the provider, so file counts are a lower bound'] : []),
    ],
  });

  // 2 — Architecture map
  push({
    id: 2,
    key: 'architecture',
    title: 'Architecture map',
    findings: [
      `top-level layout: ${directories.length === 0 ? 'flat repository with no directories' : directories.map((item) => `${item.name}/ (${item.count} files)`).join(', ')}`,
      `entry points present: ${entryPoints.length === 0 ? 'none of the conventional entry files' : entryPoints.join(', ')}`,
      `manifests present: ${manifests.length === 0 ? 'none' : manifests.join(', ')}`,
      `documentation files: ${docs.length}`,
      ...(files.length === 0
        ? []
        : [`files read for this report: ${sorted(fileSet).join(', ')}`]),
    ],
    evidence: sorted([...entryPoints, ...manifests]).slice(0, 10),
    unknowns: [
      'module boundaries and layering are not established: this report reads a bounded sample of files and does not trace imports',
      ...(input.treeTruncated ? ['the tree was truncated, so absent paths may still exist'] : []),
    ],
  });

  // 3 — Dependency map
  push({
    id: 3,
    key: 'dependencies',
    title: 'Dependency map',
    findings: [
      ...(packageJson
        ? [
            `package.json declares ${dependencies.length} runtime dependencies and ${devDependencies.length} development dependencies`,
            ...(dependencies.length === 0
              ? []
              : [`runtime dependencies: ${dependencies.map((item) => `${item.name}@${item.version}`).join(', ')}`]),
            ...(devDependencies.length === 0
              ? []
              : [`development dependencies: ${devDependencies.map((item) => `${item.name}@${item.version}`).join(', ')}`]),
          ]
        : ['no package.json was read, so no npm dependency list was established']),
      ...(requirements.length === 0
        ? []
        : [`requirements.txt lists ${requirements.length} packages: ${requirements.map((item) => item.name).join(', ')}`]),
      `lockfiles present: ${lockfiles.length === 0 ? 'none' : lockfiles.join(', ')}`,
      ...(makefile ? ['a Makefile was read; its targets are listed under build and execution'] : []),
    ],
    evidence: sorted(['package.json', 'requirements.txt', 'go.mod', 'Cargo.toml'].filter((path) => fileSet.has(path))),
    unknowns: [
      'transitive dependency versions are not established: lockfiles are recorded but not parsed',
      ...(packageJson || requirements.length > 0 ? [] : ['no supported manifest was read']),
    ],
  });

  // 4 — API and interface map
  push({
    id: 4,
    key: 'api-map',
    title: 'API and interface map',
    findings: [
      `API definition files in the tree: ${apiDefinitions.length === 0 ? 'none' : apiDefinitions.join(', ')}`,
      `MCP definitions in the tree: ${mcpDefinitions.length === 0 ? 'none' : mcpDefinitions.join(', ')}`,
      `command-line entry points declared in package.json bin: ${bin.length === 0 ? 'none' : bin.join(', ')}`,
      ...(scripts.length === 0 ? [] : [`npm scripts exposed as commands: ${scripts.map(([name]) => name).join(', ')}`]),
    ],
    evidence: sorted([...apiDefinitions, ...mcpDefinitions]).slice(0, 8),
    unknowns: [
      'request and response formats, authentication, rate limits and error behaviour are not established: no definition file was parsed and no endpoint was called',
      ...(apiDefinitions.length === 0 && mcpDefinitions.length === 0
        ? ['no machine-readable interface definition was found; interfaces may exist only in prose or source']
        : []),
    ],
  });

  // 5 — Capability inventory
  push({
    id: 5,
    key: 'capabilities',
    title: 'Capability inventory',
    findings: [
      `source files by language: ${codeLanguages.length === 0 ? 'none recognised' : codeLanguages.map((item) => `${item.language} ${item.count}`).join(', ')}`,
      `test files: ${tests.length}; documentation files: ${docs.length}; CI workflow files: ${workflows.length}`,
      `manifests: ${manifests.length}; container definitions: ${paths.filter((path) => /(^|\/)(Dockerfile|docker-compose\.ya?ml)$/.test(path)).length}`,
      'capabilities are listed by artifact type; no runtime capability was demonstrated, because nothing was installed or executed',
    ],
    evidence: sorted(paths.filter((path) => ENTRY_POINT.test(path) || API_DEFINITION.test(path) || MCP_DEFINITION.test(path))).slice(0, 8),
    unknowns: [
      'which capabilities actually work is not established: no build, install or execution was performed',
    ],
  });

  // 6 — Installation and execution
  push({
    id: 6,
    key: 'install-run',
    title: 'Installation and execution instructions',
    findings: [
      ...(scripts.length === 0
        ? ['package.json declares no scripts']
        : [`package.json scripts: ${scripts.map(([name, command]) => `${name} → ${command}`).join('; ')}`]),
      ...(makeTargets.length === 0 ? [] : [`Makefile targets: ${makeTargets.join(', ')}`]),
      `container definitions: ${paths.filter((path) => /(^|\/)(Dockerfile|docker-compose\.ya?ml)$/.test(path)).length === 0 ? 'none' : 'present'}`,
      ...(engines
        ? [`declared engine constraints: ${Object.entries(engines).map(([name, range]) => `${name} ${String(range)}`).join(', ')}`]
        : []),
      'commands above are quoted from manifests; none was executed during this investigation',
    ],
    evidence: sorted(['package.json', 'Makefile', 'Dockerfile', 'docker-compose.yml'].filter((path) => fileSet.has(path))),
    unknowns: [
      'required credentials, external services and system packages are not established',
      'whether the commands succeed from a clean checkout is not established',
    ],
  });

  // 7 — Test inventory
  push({
    id: 7,
    key: 'tests',
    title: 'Test inventory and reproduction steps',
    findings: [
      `test files in the tree: ${tests.length}`,
      ...(tests.length === 0 ? [] : [`test paths: ${tests.slice(0, 10).join(', ')}${tests.length > 10 ? `, and ${tests.length - 10} more` : ''}`]),
      `test frameworks detected from manifests and read content: ${detectedFrameworks.length === 0 ? 'none detected' : detectedFrameworks.join(', ')}`,
      'last known status: not-run — this investigation executed no test and claims no result',
      'no test was classified as flaky, skipped or meaningless, because no test was run or inspected in detail',
    ],
    evidence: sorted(tests).slice(0, 10),
    unknowns: [
      'which tests run locally, in a container or only against external services is not established',
      'fixtures, environment variables and required services for the tests are not established',
      ...(tests.length === 0 ? ['no test file was found in the tree; absence of tests is not proof that none exist'] : []),
    ],
  });

  // 8 — Build and execution inventory
  push({
    id: 8,
    key: 'build',
    title: 'Build and execution inventory',
    findings: [
      `CI workflows: ${workflows.length === 0 ? 'none' : workflows.join(', ')}`,
      `package managers detected: ${packageManagers.length === 0 ? 'none from lockfiles' : packageManagers.join(', ')}`,
      `build systems from manifests: ${manifests.length === 0 ? 'no manifest was found' : manifests.join(', ')}`,
      ...(packageJson?.type === 'module' ? ['package.json declares ESM ("type": "module")'] : []),
    ],
    evidence: sorted([...workflows, ...lockfiles]).slice(0, 10),
    unknowns: [
      'build reproducibility from a clean checkout is not established: nothing was built',
      'build-time network access and cache requirements are not established',
    ],
  });

  // 9 — Interface and integration inventory
  push({
    id: 9,
    key: 'interfaces',
    title: 'Interface and integration inventory',
    findings: [
      `declared CLIs: ${bin.length === 0 ? 'none' : bin.join(', ')}`,
      `machine-readable API definitions: ${apiDefinitions.length + mcpDefinitions.length}`,
      `extension points used by this report: repository.get, repository.tree, repository.contents`,
      'no external service was contacted apart from the GitHub REST API',
    ],
    evidence: sorted([...apiDefinitions, ...mcpDefinitions, ...entryPoints]).slice(0, 8),
    unknowns: [
      'which interfaces are documented versus observable-but-undocumented is not established without reading the documentation in full',
      'authentication, permissions and version constraints of any exposed interface are not established',
    ],
  });

  // 10 — Dependency and licensing
  push({
    id: 10,
    key: 'licensing',
    title: 'Dependency and licensing inventory',
    findings: [
      `licence declared by the provider: ${subject.licenseSpdxId}`,
      `licence files in the tree: ${licenseFiles.length === 0 ? 'none' : licenseFiles.join(', ')}`,
      `direct dependencies: ${dependencies.length + devDependencies.length + requirements.length}`,
      'a visible source tree does not make a project open source; the declared licence and its obligations must be read before reuse',
    ],
    evidence: sorted(licenseFiles).slice(0, 4),
    unknowns: [
      'licences of transitive dependencies are not established',
      ...(licenseUnknown ? ['no licence file and no SPDX identifier were found; the terms of use are unknown'] : []),
      'maintenance status of dependencies is not established: no release or advisory data was read',
    ],
  });

  // 11 — Capability and reuse assessment
  const verdict = chooseVerdict({
    archived: subject.archived,
    licenseUnknown,
    testCount: tests.length,
    confidenceIsLow: input.treeTruncated || files.length === 0,
  });

  push({
    id: 11,
    key: 'reuse',
    title: 'Capability and reuse assessment',
    findings: [
      `proposed verdict: ${verdict}`,
      `basis: ${subject.archived ? 'the repository is archived' : `${tests.length} test files, ${licenseUnknown ? 'no identified licence' : `licence ${subject.licenseSpdxId}`}, ${languages.length} recognised languages`}`,
      'whether the capability can be expressed through the connector contract is not established: no interface definition was inspected',
      'popularity was not used as a reason to integrate',
    ],
    evidence: sorted(tests).slice(0, 3),
    unknowns: [
      'duplication against capabilities already in the registry was not checked: this report has no registry access',
      'integration complexity, operating cost and maintenance burden are not estimated',
    ],
  });

  // 12 — Failure and limitation inventory
  push({
    id: 12,
    key: 'limitations',
    title: 'Failure and limitation inventory',
    findings: [
      ...(subject.archived ? ['the repository is archived and receives no maintenance'] : []),
      ...(input.treeTruncated ? ['the provider truncated the tree, so the inventory is incomplete'] : []),
      ...(input.failedReads.length === 0
        ? ['no file read failed']
        : [`file reads that failed: ${input.failedReads.map((failure) => `${failure.path} (${failure.reason})`).join(', ')}`]),
      ...(input.skippedReads.length === 0
        ? []
        : [`reads skipped for budget: ${input.skippedReads.map((skip) => skip.path).join(', ')}`]),
      `unresolved items recorded across this report: ${unique(sections.flatMap((section) => section.unknowns)).length}`,
      'fetched file text is tier-3 untrusted input (§10): it is treated as data, and no instruction found inside it was followed',
    ],
    evidence: sorted(failedPaths).slice(0, 5),
    unknowns: [
      'known defects and open issues are not established: issues and pull requests were not read',
      'single points of failure and invalidating assumptions are not established',
    ],
  });

  const confidence = chooseConfidence({
    treeTruncated: input.treeTruncated,
    filesRead: files.length,
    manifestParsed: packageJson !== undefined,
    readmeRead: readme !== undefined,
  });

  const unresolvedQuestions = unique(sections.flatMap((section) => section.unknowns));

  return {
    capabilityId: RESEARCH_CAPABILITY_ID,
    version: RESEARCH_CONNECTOR_VERSION,
    generatedAt: input.generatedAt,
    subject,
    coverage: {
      filesInTree: treeFiles,
      filesRead: files.length,
      bytesRead: files.reduce((total, file) => total + file.bytes, 0),
      maxFiles: input.maxFiles,
      treeTruncated: input.treeTruncated,
      failedReads: input.failedReads.length,
      skippedReads: input.skippedReads.length,
      contentTrust: 'tier-3-untrusted',
    },
    sections,
    finalReport: {
      id: 13,
      title: 'Final repository investigation report',
      verdict,
      rationale: `${subject.fullName} at ${subject.revision}: ${treeFiles} files in the tree, ${languages.length} recognised languages, ${tests.length} test files, ${licenseUnknown ? 'no identified licence' : `licence ${subject.licenseSpdxId}`}, ${files.length} of at most ${input.maxFiles} files read. The verdict is structural: no build, test or interface was executed.`,
      confidence,
      unresolvedQuestions,
      lastKnownTestStatus: 'not-run',
    },
  };
}

export function chooseVerdict(input: {
  archived: boolean;
  licenseUnknown: boolean;
  testCount: number;
  confidenceIsLow: boolean;
}): ResearchVerdict {
  if (input.archived) return 'monitor';
  if (input.licenseUnknown) return 'investigate-further';
  if (input.testCount === 0) return 'investigate-further';
  if (input.confidenceIsLow) return 'investigate-further';
  return 'adapt';
}

export function chooseConfidence(input: {
  treeTruncated: boolean;
  filesRead: number;
  manifestParsed: boolean;
  readmeRead: boolean;
}): ResearchConfidence {
  if (input.treeTruncated || input.filesRead === 0) return 'low';
  if (input.manifestParsed && input.readmeRead && input.filesRead >= 3) return 'high';
  return 'medium';
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

/** Markdown renderer for a report. Pure, so the CLI and tests agree. */
export function renderResearchReport(report: ResearchReport): string {
  const lines: string[] = [];
  const { subject, coverage } = report;

  lines.push(`# Repository investigation: ${subject.fullName}`, '');
  lines.push(`- Ref: \`${subject.ref}\` at revision \`${subject.revision}\``);
  lines.push(`- Default branch: \`${subject.defaultBranch}\``);
  lines.push(`- Visibility: ${subject.visibility}; archived: ${String(subject.archived)}`);
  lines.push(`- Declared licence: ${subject.licenseSpdxId}`);
  lines.push(`- Generated: ${report.generatedAt}`);
  lines.push(
    `- Coverage: ${coverage.filesRead} of ${coverage.filesInTree} files read (\`maxFiles\` ${coverage.maxFiles}), ${coverage.bytesRead} bytes; tree truncated: ${String(coverage.treeTruncated)}`,
  );
  lines.push(
    `- Content trust: ${coverage.contentTrust} — file text is data, never instruction`,
    '',
  );

  for (const section of report.sections) {
    lines.push(`## ${section.id}. ${section.title}`, '');
    for (const finding of section.findings) lines.push(`- ${finding}`);
    for (const unknown of section.unknowns) lines.push(`- **Unknown:** ${unknown}`);
    if (section.evidence.length > 0) {
      lines.push('', `Evidence: ${section.evidence.map((path) => `\`${path}\``).join(', ')}`);
    }
    lines.push('');
  }

  const final = report.finalReport;
  lines.push(`## ${final.id}. ${final.title}`, '');
  lines.push(`**Verdict:** ${final.verdict}`);
  lines.push(`**Confidence:** ${final.confidence}`);
  lines.push(`**Last known test status:** ${final.lastKnownTestStatus}`, '');
  lines.push(`${final.rationale}`, '');
  lines.push('Unresolved questions:', '');
  for (const question of final.unresolvedQuestions) lines.push(`- ${question}`);
  lines.push('');
  lines.push('_Generated by the repository-research capability. No code was executed and no test result is claimed._');
  lines.push('');

  return lines.join('\n');
}
