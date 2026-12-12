export {
  CONTRACT_VERSION,
  type AuthConfig,
  type CapabilityIdentity,
  type ConnectionConfig,
  type Connector,
  type ConnectorDescriptor,
  type ConnectorError,
  type ConnectorErrorCode,
  type ConnectorResult,
  type ErrorRepresentation,
  type ExecutionStatus,
  type HealthStatus,
  type InvocationContext,
  type JsonSchema,
  type OperationDefinition,
  type Permission,
  type ProviderIdentity,
  type Telemetry,
  type TimeoutBehavior,
  type TrustTier,
} from './contract.js';

export { formatIssues, validate, type ValidationIssue } from './schema.js';

export {
  CapabilityRegistry,
  RegistryError,
  type CapabilityRecord,
  type Evidence,
  type Implementation,
  type LiveSmokeResult,
  type RegistrationEntry,
  type ScanVerdict,
} from './registry.js';

export {
  GitHubRepositoryConnector,
  type GitHubConnectorOptions,
} from './adapters/github.js';

export {
  loadRegistryEntries,
  defaultEntryDirectory,
  type ConnectorFactory,
  type LoadedEntry,
  type RefusedEntry,
  type RegistryLoadOptions,
  type RegistryLoadResult,
} from './loader.js';

export {
  RepositoryResearchConnector,
  buildInventory,
  type RepositoryResearchOptions,
  type ResearchInventory,
} from './adapters/research.js';

export {
  RESEARCH_CAPABILITY_ID,
  RESEARCH_CONNECTOR_VERSION,
  buildResearchReport,
  chooseConfidence,
  chooseVerdict,
  planFileReads,
  renderResearchReport,
  type ReadFile,
  type ResearchConfidence,
  type ResearchInput,
  type ResearchReport,
  type ResearchSection,
  type ResearchSubject,
  type ResearchVerdict,
  type TreeFile,
} from './research.js';

export { builtInConnectorFactories } from './factories.js';

export {
  buildConformanceChecks,
  runConformance,
  type ConformanceCase,
  type ConformanceCheck,
  type ConformanceCheckResult,
  type ConformanceHarness,
  type ConformanceProof,
} from './conformance.js';
