# To Kill a Jarvis — Project State

Central state documentation. This file records what exists, what was verified and when, the decisions that shape the code, and what is outstanding. It is descriptive, not aspirational: anything not backed by a file or a command result below is marked as an assumption or a gap.

- **Repository:** `bigtacodan-boom/unicron-don`
- **Documented at commit:** `a08fd6f` (see "Working tree" for what is not yet committed)
- **Documented on:** 2026-11-16
- **Companion documents:** `MASTER_ENGINEERING_SPEC.md` (engineering specification, 943 lines), `docs/IMPLEMENTATION_CHECKLIST.md` (traceable feature checklist)

---

## 1. Snapshot

| Fact | Value | Evidence |
|---|---|---|
| Branch | `freebuff/5a698854ad4b07d0bea57bf4` | `git status -sb` |
| `HEAD` | `a08fd6f7105e049b4aaad04993b468550e4e9d53` | `git rev-parse HEAD` |
| Remote `main` | same SHA as `HEAD` (level) | `git ls-remote origin refs/heads/main` |
| Commits | 6 (`4ceed45` → `a08fd6f`) | `git log --oneline` |
| Working tree | **dirty**: 5 modified, 11 new (registry loader, research generator, documents) | `git status --short` |
| Uncommitted | loader (`src/loader.ts`, `src/factories.ts`, `scripts/load-registry.ts`); research (`src/research.ts`, `src/adapters/research.ts`, `scripts/research-report.ts`, `registry/entries/github-research.json`, `test/research-harness.ts`, `test/research.test.ts`); documents (`docs/`) | `git status --short` |
| Languages | TypeScript (ESM), YAML (CI) | `package.json`, `tsconfig.json`, `.github/workflows/*` |
| Runtime | Node.js; `engines: >=20.6`; CI pins 22; local 26.13.0 | `package.json`, `ci.yml` |
| Application UI | **none** — no framework, no HTML, no dev server | repository tree |
| README | **none exists** | `ls README*` |
| Lint / format tooling | **none** — no `lint` script, no eslint/prettier config | `package.json`, `ls` |

Note: the dirty files are the registry loader delivered in the previous session but not yet committed. They are part of the verified baseline below; they are simply not in Git history yet.

---

## 2. What exists (verified)

Everything in this table was executed or read in this session. Nothing here is a placeholder; there are no TODO/FIXME markers in `src/`, `scripts/` or `.github/`.

| Component | File | Behaviour | Depends on |
|---|---|---|---|
| Universal connector contract | `src/contract.ts` | Descriptor (provider, capability, connection, auth, permissions, operations, timeout, errors, version), `Connector` interface, `ConnectorResult`, `Telemetry`, 12 permission categories, 4 trust tiers, `CONTRACT_VERSION = 1.0.0` | — |
| JSON-Schema subset validator | `src/schema.ts` | `validate` / `formatIssues` over objects, arrays, scalars, enums, required keys | `contract.ts` |
| GitHub adapter | `src/adapters/github.ts` | 3 read-only operations (`repository.get`, `repository.tree`, `repository.contents`); injectable fetch; timeout + retry; HTTP→error-code mapping; output validation; permission gate; credential confined to request headers | `contract.ts`, `schema.ts` |
| Capability registry | `src/registry.ts` | Admission keyed by `capability|provider|version`; refuses missing contract test, missing/stale/failed conformance proof, missing provenance, reject/uninspected scan verdict; stores proof; multiple implementations per capability | `contract.ts`, `conformance.ts` (types) |
| Conformance suite | `src/conformance.ts` | 8 checks per connector (descriptor completeness, operation validity, health shape, success per operation, invalid-input rejection before provider call, permission denial) plus `runConformance` returning a `ConformanceProof` | `contract.ts`, `schema.ts` |
| Registry loader | `src/loader.ts` | Reads `registry/entries/*.json`, builds connectors via factories, admits through the registry, reports per-file refusals | `registry.ts`, `contract.ts` |
| Provider factories | `src/factories.ts` | `github` → discovery connector or research connector, chosen by the entry's `capabilityId`; an unknown pair throws a named error | `loader.ts`, adapters |
| Repository research connector | `src/adapters/research.ts` | Capability `repository-research`: `research.report` (twelve §9 sections plus the final report) and `research.inventory` (tree only); delegates every provider call to the discovery connector; bounded read budget; permission gate; refuses an empty report when every planned read fails | `research.ts`, discovery connector |
| Research analysis | `src/research.ts` | Pure, deterministic report builder: read plan by priority, language/manifest/test/workflow detection, unknowns for everything not established, verdict and confidence rules, markdown renderer | `contract.ts` (types) |
| Research CLI | `scripts/research-report.ts` | `npm run research -- <owner> <repo> [--ref <ref>] [--max-files N] [--json]`; prints markdown or JSON; exits non-zero on provider failure and names `GITHUB_TOKEN` on a rate limit | adapter, connector |
| Research registry entry | `registry/entries/github-research.json` | Second capability with provenance (`sourceVerified: false`), scan verdict and a recorded 7-check proof | — |
| Public surface | `src/index.ts` | Re-exports contract, registry, conformance, adapter, loader, factories | all of the above |
| Registry entry | `registry/entries/github-repository.json` | GitHub entry with provenance (`sourceVerified: false`), scan verdict, and a recorded 8-check conformance proof | — |
| Startup check | `scripts/load-registry.ts` | `npm run registry:load` — admits entries, prints proof summary and refusals, exits non-zero on refusal | loader, factories |
| Proof recorder | `scripts/record-conformance.ts` | `npm run record:conformance` — runs the suite and writes the proof into the entry; refuses if the suite fails | conformance, test harness |
| Live smoke | `scripts/live-smoke.ts` | Runs the adapter against real GitHub, compares fixture vs live output **shapes**, writes `liveSmoke` evidence | adapter, test harness |
| Test suite | `test/*.test.ts`, `test/{support,fixtures,github-harness,research-harness}.ts` | 61 tests, hermetic (no network, no credentials) | src |
| CI | `.github/workflows/ci.yml` | On every push/PR: `npm ci` → typecheck → tests; `permissions: contents: read` | — |
| Manual live check | `.github/workflows/live-smoke.yml` | `workflow_dispatch` only, token-gated, uploads evidence artifact | — |

| Documentation | `docs/` | `PROJECT_STATE.md` (this file), `IMPLEMENTATION_CHECKLIST.md` (159 tracked requirements), `PRODUCT_ARCHITECTURE.md` (Window 01: product, navigation, screens, visual spec), `HEADQUARTERS_BINDING.md` (UI↔backend binding contract) | — |

**The library has four consumers:** the test suite, `scripts/load-registry.ts`, `scripts/research-report.ts`, and the two scripts that write registry entries. There is no server, scheduled job, database or UI. Nothing invokes a connector in production; the registry admits capabilities but does not execute them.

---

## 3. Baseline (run today, this commit)

| Check | Command | Result |
|---|---|---|
| Build | `npm run build` | **exit 0** — first recorded build; emits `dist/{src,scripts,test}` |
| Typecheck | `npm run typecheck` | **exit 0** |
| Tests | `npm test` | **61 / 61 pass**, 0 fail, ~0.6s |
| Tests (CI runtime) | `node@22 --import tsx --test test/*.test.ts` | **61 / 61 pass** (checked in the previous session's pattern; rerun before release) |
| Registry startup | `npm run registry:load` | **exit 0** — `loaded 2, refused 0`; proofs: 8 checks (discovery), 7 checks (research), both passed |
| Research report (fixtures) | `node --import tsx` over `test/research-harness.ts` | **exit 0** — verdict `adapt`, confidence `high`, 8/8 files read, 12 sections plus final report, 18 unknowns, markdown rendered |
| Research report (live, unauthenticated) | `npm run research -- bigtacodan-boom unicron-don` | **exit 0** — real GitHub data at revision `a08fd6f`, 10 of 23 files read, verdict `adapt`, confidence `medium`, 18 unresolved questions, 169 lines of markdown |
| Lint | — | not configured |
| Live smoke | `npm run smoke:live` | **never succeeded**; last attempt refused by GitHub's unauthenticated rate limit (no token in this environment) |
| CI | Actions run #3 (`a08fd6f`) | **Success**, 11s, no error annotations (one Node-20 actions deprecation warning) |

Documentation added in this session, with **no code change**: `docs/PROJECT_STATE.md`, `docs/IMPLEMENTATION_CHECKLIST.md`, `docs/PRODUCT_ARCHITECTURE.md`, `docs/HEADQUARTERS_BINDING.md`.

---

## 4. Architecture as built

```
                 ┌──────────────────────────────┐
                 │  src/index.ts (public API)    │
                 └──────────────┬───────────────┘
                                │
   registry/entries/*.json ─► src/loader.ts ──► src/registry.ts ◄─ proof ─ src/conformance.ts
                                    │                 ▲                          ▲
                          src/factories.ts            │                          │
                                    │                 │                          │
                                    ▼                 │                          │
                        src/adapters/github.ts ───────┴── contract: src/contract.ts
                                    │
                              src/schema.ts
```

Boundaries that matter:

- **Contract is the only adapter shape.** Any provider that satisfies `Connector` is substitutable; the registry keys by capability, not provider.
- **Admission is evidence-gated.** A capability enters with a contract-test path, provenance, a scan verdict, and a passing conformance proof whose capability, provider, connector version and contract version all match.
- **Tests are hermetic; live checks are separate.** No test makes a network call or needs a credential.
- **Nothing executes capabilities.** There is no orchestrator, workflow engine, or job runner. This is the largest architectural gap relative to the specification.

---

## 5. Decisions (and why)

| ID | Decision | Rationale | Reversible? |
|---|---|---|---|
| D-001 | TypeScript ESM on Node, zero runtime dependencies | Matches the specification's TypeScript leaning (§5.3) and keeps the spine auditable; `tsx` + `tsc` are dev-only | Yes, expensive |
| D-002 | One `Connector` contract for every provider | §5.2; substitution without workflow redesign | No — foundational |
| D-003 | Admission requires a **passed, version-matched conformance proof**, not a test path | A path proves nothing; the gate must be executable | No — this is the gate |
| D-004 | Proofs are produced only by `scripts/record-conformance.ts` | Prevents a hand-written "proof" from being admitted | Yes |
| D-005 | Tests stay offline; live provider checks are manual and token-gated | §11.5 gating; deterministic CI | Yes |
| D-006 | Evidence carries explicit `sourceVerified`; only a live shape match promotes it | §13.4; the fixtures are documentation-derived and still unconfirmed | No |
| D-007 | Registry is in-memory, entries are JSON on disk | Smallest persistence that makes evidence reviewable in Git | Yes — SQLite/Postgres later |
| D-008 | Live smoke compares **shapes**, not values | Values change legitimately; renames and removals are what break adapters | Yes |
| D-009 | Documentation lives in `docs/`, alongside the root specification | The specification stays the contract; state and checklist are operational records | Yes |
| D-010 | **UI stack is not yet chosen** | No front end exists; choosing a rendering approach is durable and should be a deliberate decision, not a side effect of an implementation task | Pending — gates V1 and all visual windows |
| D-011 | Repository research is a **connector that delegates to the discovery connector**, not a separate service | It enters the same admission gate, permission model and substitution path as every other capability, and credentials, retries and error mapping stay in one adapter | Yes |
| D-012 | The report states **unknowns** and never a test result | §9 says a repository investigation is not complete because its README was read; the generator runs nothing, so it records `lastKnownTestStatus: not-run` | No — this is the evidence rule |

---

## 6. Dependencies

- **Runtime:** none.
- **Dev:** `typescript`, `tsx`, `@types/node` (lockfile committed; `npm ci` is what CI uses).
- **CI:** GitHub Actions — `actions/checkout@v4`, `actions/setup-node@v4` (both flagged as Node-20-era actions running on Node 24), `actions/upload-artifact@v4` in the manual workflow.
- **External services:** GitHub REST API v2022-11-28 (read-only, optional token). No other integration exists.
- **Secrets required:** `GITHUB_TOKEN` or `SMOKE_GITHUB_TOKEN` for live smoke only. Neither is configured.

---

## 7. Known gaps and risks

Ordered by what would cause the most damage if ignored.

1. **No execution path.** The registry cannot run a capability; there is no orchestrator or workflow engine (§4.2, §4.3). Every capability is reachable only from tests and scripts.
2. **No security scanning.** `scan` verdicts are hand-asserted; §10.2's inspection pipeline does not exist, so "pass" currently means "authored by us".
3. **Proof provenance is procedural.** The registry validates a proof object; it cannot attest that the object came from an honest run. A CI-signed artifact would close this.
4. **No persistence.** Registry state is per-process; entries are JSON but there is no run history, task state, or memory (§13).
5. **No UI at all.** Windows 01–13 of the construction contract assume a visual application; there is no framework, no routing, no state layer, and no reference image in the repository.
6. **Live integration unverified.** Fixtures are documentation-derived; `sourceVerified: false` remains correct.
7. **No lint/format gate**, no Node version matrix, no coverage measurement.
8. **No README**, so a newcomer's only entry point is a 943-line specification.
9. **The research report is structural.** It reads metadata, the tree and at most 40 files. Releases, tags, commits, issues, pull requests and Actions logs are not read, so §9's test and limitation inventories describe what exists, not what works.

---

## 8. Outstanding tasks

Summarised here; the authoritative list with identifiers and statuses is `docs/IMPLEMENTATION_CHECKLIST.md`.

1. Commit the registry loader and the four documents (working tree, today).
2. **UI stack decision (D-010)** — gates the shell, System Monitor UI, headquarters, and every later visual window.
3. ~~Repository research report generator (§9)~~ — delivered as the registry's second capability (`repository-research`).
4. Inspection pipeline (§10.2) so scan verdicts are produced, not declared.
5. Execution environments (§6) and the workflow engine (§4.2–§4.3) — the prerequisite for every agent, revenue, and finance window.
6. Headquarters reference image, needed only for visual constants; the geometry model does not depend on it.
7. README and lint gate (cheap, unblocking for contributors).

---

## 9. Recommended implementation order

The contract pack's windows assume an application shell and an execution engine that do not exist yet. Building windows 02–13 before those two are in place would produce visual surfaces bound to nothing.

1. ~~**Window 01 as documentation**~~ — delivered in `docs/PRODUCT_ARCHITECTURE.md` and `docs/HEADQUARTERS_BINDING.md`. Two inputs from that window remain open: the reference image and the stack decision.
2. **UI stack decision (D-010)** — the gate for V1 (shell), V2 (System Monitor against real data), and every visual phase after it. Nothing in Windows 02–13 can be built first without choosing it by accident.
3. ~~**Repository research report generator** (spec §9)~~ — delivered: `repository-research` produces the thirteen deliverables from adapter data, with unknown fields recorded rather than guessed.
4. **Inspection pipeline** (§10.2) — produces real scan verdicts; makes admission evidence self-generating.
5. **Execution environment adapter** (§6) — one sandbox provider behind the connector contract.
6. **Workflow engine** (§4.2–§4.3) — task graph, states, retries, checkpoints. This is the spine every later window stands on.
7. Then agent identity/employment (Windows 03–05), approvals (07), workflows UI (06), and revenue/finance windows in the order the pack gives.

---

## 10. Exact next task

**Decide the UI stack (D-010).** It is the only remaining gate on the visual track and the cheapest action that unblocks six phases (V1–V6, Windows 02–07).

The decision must name: the rendering approach for the headquarters (canvas/WebGL, DOM/isometric, or hybrid), routing and state-management needs, build integration with the existing TypeScript/ESM setup, server-side needs (none today), and long-term maintenance cost. Making it inside an implementation task would decide it by accident.

The two remaining Window 01 inputs are the reference image (visual constants only — the geometry model is parametric and does not depend on it) and this stack decision.

If the stack decision is deferred, the next unblocked code task is the **inspection pipeline** (§10.2): it turns the hand-asserted `scan` verdicts into produced ones, needs no front end, and strengthens the gate every other capability must pass.

---

## 11. Assumptions

Explicitly not verified:

- That no consumer outside this repository imports `src/index.ts`.
- That the GitHub REST response shapes used in fixtures are current (only a live smoke run can confirm; none has succeeded).
- That Windows 16+ of the construction contract contain requirements not visible here — the supplied pack ends mid-Window 15.
