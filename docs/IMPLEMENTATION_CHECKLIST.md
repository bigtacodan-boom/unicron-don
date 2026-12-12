# To Kill a Jarvis — Implementation Checklist

Traceable inventory of the full vision, derived from `MASTER_ENGINEERING_SPEC.md` (§) and the Construction Contract Pack windows (W00–W15). Every item has a stable identifier and a status; nothing is marked `DONE` without a file or command that proves it.

- **Recorded at:** commit `a08fd6f` plus the uncommitted registry-loader and research-generator work
- **Last verified:** 2026-12-12 — `npm run build` exit 0, `npm run typecheck` exit 0, `npm test` 61/61, `npm run registry:load` 2 loaded / 0 refused, fixture report and a live unauthenticated report produced (12 sections + final, 18 unknowns)

## Status legend

| Status | Meaning |
|---|---|
| `DONE` | Implemented and verified by a command, test or CI run — or, for a documentation deliverable, written and accepted |
| `SPECIFIED` | Defined in an architecture or contract document; not implemented |
| `PARTIAL` | Implemented for a subset of the requirement |
| `MISSING` | No implementation exists |
| `BLOCKED` | Cannot proceed without an input or decision that is not available |

**Traceability:** `W00`–`W15` are the pack's windows; `§n` is a section of `MASTER_ENGINEERING_SPEC.md`. Where a window implies several requirements, each has its own row.

---

## OPS — Repository, build and operations

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| OPS-001 | Inspect repository state before changing anything | `DONE` | `docs/PROJECT_STATE.md` §1–§2 |
| OPS-002 | Central state documentation (architecture, status, decisions, dependencies, tasks) | `DONE` | `docs/PROJECT_STATE.md` |
| OPS-003 | Traceable checklist for the whole vision | `DONE` | this file |
| OPS-004 | README entry point | `MISSING` | No README exists; new contributors land on a 943-line spec |
| OPS-005 | Build, typecheck and test scripts | `DONE` | `package.json`; `npm run build` / `typecheck` / `test` |
| OPS-006 | CI on every push and pull request | `DONE` | `.github/workflows/ci.yml`; run #3 Success |
| OPS-007 | Lint and format gate | `MISSING` | No `lint` script, no eslint/prettier config |
| OPS-008 | Node version matrix in CI | `MISSING` | `engines >=20.6`, CI pins 22 only; a real defect was version-sensitive |
| OPS-009 | Coverage measurement | `MISSING` | — |
| OPS-010 | Commit pending work | `PARTIAL` | Verified locally; loader, research generator and documents are uncommitted |

## CORE — Engineering spine already built (W00, §5.2, §14 Phase 1)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| CORE-001 | Universal connector contract type | `DONE` | `src/contract.ts` |
| CORE-002 | One real adapter end to end | `DONE` | `src/adapters/github.ts` — GitHub, read-only, 3 operations |
| CORE-003 | Capability registry with provider substitution | `DONE` | `src/registry.ts`; substitution test |
| CORE-004 | Conformance suite any adapter must pass | `DONE` | `src/conformance.ts` — 8 checks |
| CORE-005 | Admission requires a passed, version-matched proof | `DONE` | `src/registry.ts`; refusal tests |
| CORE-006 | Proof recorder (no hand-written proofs) | `DONE` | `scripts/record-conformance.ts` |
| CORE-007 | Entry loader at startup | `DONE` | `src/loader.ts`, `scripts/load-registry.ts` |
| CORE-008 | Provider factories / composition root | `DONE` | `src/factories.ts` |
| CORE-009 | Evidence provenance with `sourceVerified` | `DONE` | `registry/entries/github-repository.json` |
| CORE-010 | Registry entry for the adapter | `DONE` | same file, 8-check proof |
| CORE-011 | Credential never leaves request headers | `DONE` | redaction test in `test/github-adapter.test.ts` |
| CORE-012 | Registry executes capabilities | `MISSING` | No invocation path in `src/registry.ts` |

## VIS — Product and visual architecture (W01, W02)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| VIS-001 | Autonomous business operating environment defined | `DONE` | `docs/PRODUCT_ARCHITECTURE.md` §1 (authority model, truth law) |
| VIS-002 | Primary navigation (12 named sections) | `SPECIFIED` | `docs/PRODUCT_ARCHITECTURE.md` §2 — defined, not built |
| VIS-003 | Command center (status, agents, revenue, approvals, queues) | `SPECIFIED` | `docs/PRODUCT_ARCHITECTURE.md` §3 (band composition, honest empty states) |
| VIS-004 | Headquarters as navigable building with departments/offices | `SPECIFIED` | `docs/PRODUCT_ARCHITECTURE.md` §4 (four zoom levels, parametric geometry) |
| VIS-005 | Visual activity bound to real backend state, simulations labelled | `SPECIFIED` | `docs/HEADQUARTERS_BINDING.md` (truth law, event envelope, view→source map) |
| VIS-006 | Visual specification (layout, zoom, responsive, colour, type, light) | `DONE` | `docs/PRODUCT_ARCHITECTURE.md` §6 |
| VIS-007 | Navigation map and screen inventory | `DONE` | `docs/PRODUCT_ARCHITECTURE.md` §2–§3 |
| VIS-008 | Preserve existing UI components where they satisfy requirements | `DONE` | Vacuously satisfied: no UI components exist, so none were replaced |
| VIS-010 | Interactive headquarters (3D/isometric or equivalent) | `MISSING` | Blocked on UI stack decision |
| VIS-011 | Ten expandable departments | `MISSING` | W02 |
| VIS-012 | Offices, desks, workstations, agent representations | `MISSING` | W02 |
| VIS-013 | Zoom: HQ → department → office → workstation | `MISSING` | W02 |
| VIS-014 | Expansion as the organisation grows | `MISSING` | W02 |
| VIS-015 | Locations bound to agent/department/task identifiers | `MISSING` | Depends on AGT items |
| VIS-016 | Loading, empty states, performance with many agents | `MISSING` | W02 |

## AGT — Workforce, work lifecycle and management (W03, W04, W05)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| AGT-001 | Persistent agent identity (id, role, model, department, status) | `MISSING` | No agent model or storage |
| AGT-002 | Workstation, current task, supervisor, history, resources | `MISSING` | — |
| AGT-003 | Defined agent roles (researcher … reviewer) | `MISSING` | — |
| AGT-004 | Agent states (available … offline) | `MISSING` | — |
| AGT-005 | Task-health indicator (time, error rate, dependencies, progress) | `MISSING` | — |
| AGT-006 | Hire/configure/pause/retire/reassign with history preserved | `MISSING` | — |
| AGT-007 | Workforce state flows to HQ and Agent Operations | `MISSING` | Depends on VIS + AGT |
| AGT-010 | Task assignment (objective, capabilities, priority, deadline, dependencies) | `MISSING` | — |
| AGT-011 | Time budgets from complexity, resources, history | `MISSING` | — |
| AGT-012 | Progress, errors, retries, blocked state, resource use | `MISSING` | — |
| AGT-013 | Extension request / blocker report / checkpoint near deadline | `MISSING` | — |
| AGT-014 | Preserve failed agent's task state, files, evidence, logs | `MISSING` | — |
| AGT-015 | Replacement agent reads handoff and verifies prior work | `MISSING` | — |
| AGT-016 | Retry limits, escalation, reassignment, recovery, reasons recorded | `MISSING` | — |
| AGT-020 | Department managers, supervisors, reviewers, owner role | `MISSING` | — |
| AGT-021 | Reporting structure for completed work | `MISSING` | — |
| AGT-022 | Cross-department delegation | `MISSING` | — |
| AGT-023 | Supervisor inspect / correct / return / reassign / approve | `MISSING` | — |
| AGT-024 | Record of handoffs, decisions, corrections, approvals | `MISSING` | Partially modelled by `Evidence`, not for tasks |
| AGT-025 | Department performance, workload, bottlenecks, availability | `MISSING` | — |
| AGT-026 | Owner override controls | `MISSING` | — |

## WFL — Workflow engine (W06, §4.2–§4.3)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| WFL-001 | Sequential, parallel, conditional, dependent, scheduled, event-triggered steps | `MISSING` | No engine; §4.3 evaluation not performed |
| WFL-002 | Agent-proposed workflow from a business objective | `MISSING` | — |
| WFL-003 | Workflow states (draft … cancelled) | `MISSING` | — |
| WFL-004 | Persistent checkpoints and resume | `MISSING` | No persistence layer |
| WFL-005 | Call agents, models, APIs, browser tools, execution environments | `PARTIAL` | Adapter invocation only; no engine to call it |
| WFL-006 | Execution history: inputs, outputs, timing, cost, errors, validation | `MISSING` | Telemetry exists per call, nothing stores it |
| WFL-007 | Workflow viewer showing real progress and handoffs | `MISSING` | — |
| WFL-008 | Capability graph with typed edges (§4.2) | `MISSING` | Registry is flat, not a graph |

## APR — Owner approval desk (W07, §12.3)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| APR-001 | Central approval inbox fed by validated deliverables | `MISSING` | — |
| APR-002 | Submission carries objective, result, evidence, cost, agents, history | `MISSING` | — |
| APR-003 | Preview for documents, images, code, listings, analyses, purchases | `MISSING` | — |
| APR-004 | Accept / Reject / Request changes / Return for research | `MISSING` | — |
| APR-005 | Preparation approval distinct from spend/transfer/sign authority | `PARTIAL` | `financial-action` and `deploy` permissions exist as categories; nothing enforces them |
| APR-006 | Decisions recorded and connected to workflows | `MISSING` | — |
| APR-007 | Unapproved deliverables cannot become transactions | `PARTIAL` | Only by the permission gate in one adapter; no transaction path exists |

## REV — Revenue, assets and commerce (W08, W09, W10, §12)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| REV-001 | Opportunity database with costs, revenue, risk, confidence | `MISSING` | — |
| REV-002 | Research across marketplaces, catalogs, public data, documented APIs | `MISSING` | Only GitHub adapter exists |
| REV-003 | Opportunity classes (resale, arbitrage, digital, services, dropship) | `MISSING` | §12.1 lists them as prose |
| REV-004 | Margin, working capital, fees, fulfilment, break-even | `MISSING` | — |
| REV-005 | Ranking by evidence, profit, difficulty, capital, downside | `MISSING` | Scoring dimensions documented in §12.5, not implemented |
| REV-006 | Historic estimates vs actuals | `MISSING` | No memory layer |
| REV-007 | Revenue Engine display with route to approval | `MISSING` | — |
| REV-010 | Marketplace / supplier / listing connectors | `MISSING` | — |
| REV-011 | Product analysis (images, models, condition, specs) | `MISSING` | — |
| REV-012 | Comparable listings, historical pricing, demand | `MISSING` | — |
| REV-013 | Resale valuation net of fees, shipping, tax, time | `MISSING` | — |
| REV-014 | Undervalued asset identification | `MISSING` | — |
| REV-015 | Sourcing report with evidence | `MISSING` | — |
| REV-016 | Acquisition workflow with authorised approval and outcome recording | `MISSING` | — |
| REV-020 | E-commerce product/supplier/market research | `MISSING` | — |
| REV-021 | Platform and supplier API adapters | `MISSING` | — |
| REV-022 | Listing content generation | `MISSING` | — |
| REV-023 | Full cost and profit calculation | `MISSING` | — |
| REV-024 | Inventory / order / fulfilment / tracking / support integration | `MISSING` | — |
| REV-025 | Listing preview and approval before publishing or ordering | `MISSING` | — |
| REV-026 | Actual orders, returns, profit tracking | `MISSING` | — |

## FIN — Crypto, wallets, trading (W11, W12, §12.3)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| FIN-001 | Wallet library / network / custody research with licensing and fees | `MISSING` | No research artefact exists |
| FIN-002 | Wallet creation, addresses, balances, history, tokens | `MISSING` | — |
| FIN-003 | Encrypted key storage outside logs and prompts | `MISSING` | — |
| FIN-004 | Prepare, estimate, simulate, sign, submit, confirm transactions | `MISSING` | — |
| FIN-005 | Financial account registry with scopes | `MISSING` | — |
| FIN-006 | Spending limits, allowlists, approval requirements | `PARTIAL` | `financial-action` permission category only |
| FIN-007 | Testnet-first with verified end-to-end before real funds | `MISSING` | — |
| FIN-010 | Market data adapters | `MISSING` | — |
| FIN-011 | Historical and current market collection | `MISSING` | — |
| FIN-012 | Strategy research agents with evidence | `MISSING` | — |
| FIN-013 | Backtesting with fees, slippage, drawdown | `MISSING` | — |
| FIN-014 | Paper trading before live | `MISSING` | — |
| FIN-015 | Trade proposals with entry/exit/risk | `MISSING` | — |
| FIN-016 | Portfolio limits, authorisation, monitoring, audit | `MISSING` | — |

## ACC — Accounts and service registration (W13)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| ACC-001 | Supported-service registry | `MISSING` | — |
| ACC-002 | Per-service signup, docs, pricing, auth, eligibility | `MISSING` | — |
| ACC-003 | Registration assistance via real interfaces | `MISSING` | — |
| ACC-004 | OAuth / API key / token / webhook support | `PARTIAL` | Bearer token only, in one adapter |
| ACC-005 | Secrets in a credential store with scoped access | `MISSING` | Env var only |
| ACC-006 | Onboarding workflow with verification and integration test | `MISSING` | — |
| ACC-007 | Owner-only identity verification, agreements, legal actions | `MISSING` | — |

## RAP — Reverse API engineering (W14, §3.2)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| RAP-001 | REA integration for investigation | `MISSING` | — |
| RAP-002 | GitHub discovery and source inspection | `PARTIAL` | Adapter provides metadata/tree/contents and `repository-research` consumes them; releases, tags, commits, issues and pull requests are still not read |
| RAP-003 | Authorised traffic capture workflow (mitmproxy / HTTP Toolkit) | `MISSING` | — |
| RAP-004 | ShadowAPI / mitmproxy2swagger evaluation for OpenAPI extraction | `MISSING` | — |
| RAP-005 | Endpoint records: methods, params, auth, schemas, errors, limits | `PARTIAL` | `OperationDefinition` models the shape; nothing populates it from captures |
| RAP-006 | Evidence classes: documentation / source / runtime / test verified | `PARTIAL` | `sourceVerified` boolean + `liveSmoke.result` only |
| RAP-007 | Convert discoveries into connector specs, tests, registry entries | `PARTIAL` | Manual path exists; no generator |
| RAP-008 | Thirteen-deliverable repository report generated from adapter data (§9) | `DONE` | `src/research.ts`, `src/adapters/research.ts`; `npm test` 61/61; registry entry with a recorded 7-check proof; released/issue/PR data excluded by design |

## CON — Universal connectors (W15, §5.1)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| CON-001 | Common connector interface | `DONE` | `src/contract.ts` |
| CON-002 | GitHub connector | `DONE` | `src/adapters/github.ts` |
| CON-003 | AI model provider connectors | `MISSING` | — |
| CON-004 | Wallet / marketplace / e-commerce / financial data connectors | `MISSING` | — |
| CON-005 | Browser automation and workflow tool connectors | `MISSING` | — |
| CON-006 | Remaining W15 requirements | `BLOCKED` | **The supplied pack ends mid-Window 15**; requirements after "OAuth, webhoo…" are unknown |

## SEC — Security and repository protection (§10)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| SEC-001 | Trust tiers on content | `PARTIAL` | `TrustTier` exists in `src/contract.ts` and is carried in telemetry; nothing enforces it |
| SEC-002 | Permission categories per component | `DONE` | `Permission` union; enforced in the adapter |
| SEC-003 | Permission declared, never inherited | `DONE` | Adapter gate; registry subset check |
| SEC-004 | Inspection pipeline (instruction patterns, concealment) | `MISSING` | §10.2 |
| SEC-005 | Execution containment (no credentials, egress allowlist) | `MISSING` | No execution path exists yet |
| SEC-006 | Supply chain: pinned deps, SBOM, vulnerability scan | `PARTIAL` | Lockfile committed; no SBOM or scanner |
| SEC-007 | Secret redaction from captured traffic | `MISSING` | No capture pipeline |
| SEC-008 | Security event records, tamper-evident | `MISSING` | §10.8 |

## MEM — Persistent research memory (§13)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| MEM-001 | Record types (reports, contracts, capabilities, benchmarks, failures, decisions) | `PARTIAL` | Capability records + evidence in JSON |
| MEM-002 | Relational store (SQLite/Postgres) | `MISSING` | Registry is an in-memory `Map` |
| MEM-003 | Artifact store (captures, OpenAPI, logs, manifests) | `MISSING` | — |
| MEM-004 | Retrieval and cache-before-research discipline | `MISSING` | — |
| MEM-005 | Contradiction tracking, verification flags | `PARTIAL` | `sourceVerified` + `liveSmoke` only |

## MDL — Model and inference routing (§7)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| MDL-001 | Replaceable model providers | `MISSING` | — |
| MDL-002 | Local runtimes (Ollama, llama.cpp, vLLM, SGLang) evaluated | `MISSING` | — |
| MDL-003 | Model discovery / metadata separation | `MISSING` | — |
| MDL-004 | Router with fallbacks, budgets, spend tracking | `MISSING` | — |
| MDL-005 | Tiered policy with measured quality bar | `MISSING` | §7.3 prose only |

## EXE — Execution environments (§6)

| ID | Requirement | Status | Evidence / next step |
|---|---|---|---|
| EXE-001 | Local execution evaluation (Docker, Podman, Firecracker, WSL) | `MISSING` | — |
| EXE-002 | Cloud execution adapter (E2B, Daytona, Vercel Sandbox) | `MISSING` | — |
| EXE-003 | Provider selection by cost, startup, hardware, persistence | `MISSING` | — |
| EXE-004 | Snapshot/resume, volumes, port forwarding | `MISSING` | — |
| EXE-005 | Workload identity and observability | `MISSING` | — |

## TST — Verification and build integrity (§11, §15)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| TST-001 | Contract tests per adapter, replayed from fixtures | `DONE` | `test/github-*.test.ts` |
| TST-002 | Capability tests (real behaviour asserted) | `DONE` | adapter suite |
| TST-003 | Composition/edge tests between capabilities | `MISSING` | No graph or workflow to test |
| TST-004 | Regression suite across the registry | `PARTIAL` | One capability only |
| TST-005 | Baseline benchmarks (latency, cost, tokens) | `MISSING` | Telemetry recorded, never compared |
| TST-006 | Integrity check: unauthorised file changes detected | `MISSING` | §11.1 item 6 |
| TST-007 | Reproducibility manifest per run | `MISSING` | — |
| TST-008 | Independent verification of live provider behaviour | `PARTIAL` | `live-smoke` exists, never succeeded |

---

## Summary

Counted mechanically from the status column: **160 tracked requirements**.

| Status | Count |
|---|---|
| `DONE` | 27 |
| `SPECIFIED` | 4 |
| `PARTIAL` | 16 |
| `MISSING` | 112 |
| `BLOCKED` | 1 — CON-006 (the supplied contract pack ends mid-Window 15) |

Window 01 changed six rows: VIS-001, VIS-006 and VIS-007 became `DONE` (product definition, visual specification, navigation map and screen inventory); VIS-002 to VIS-005 became `SPECIFIED` (navigation, command center, headquarters model, binding contract defined but not built). VIS-010 remains `MISSING` because it cannot start until a front-end stack is chosen — that decision gates the rest of the rendering work.

The verified core is the connector/registry spine plus its proofs and CI. Of the 27 `DONE` rows, 23 are OPS/CORE engineering requirements, one is the vacuous UI-preservation item, three are the Window 01 documentation deliverables, and one is the §9 report generator. The generator produces the twelve sectioned deliverables and the final report, with a recorded proof as the registry's second capability. Everything from the workforce, workflow, revenue, finance and security-scanning windows remains absent, and the two prerequisites for those windows — an execution engine and a front-end stack — are still not chosen.

## How to keep this honest

1. Change a status only with evidence: a file path, a command result, or a CI run link.
2. Never move an item to `DONE` because the code compiles; it is `DONE` when a test or command exercises the behaviour.
3. When a window is completed, record the commit SHA next to its rows.
4. When new requirements arrive (for example the rest of Window 15), append rows rather than renumbering existing identifiers.
