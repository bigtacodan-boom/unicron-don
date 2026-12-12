# To Kill a Jarvis — Headquarters and Panel Binding Contract

Window 01 companion. Defines exactly how a visual element or panel obtains its value, so that no screen can display an unsourced number. This is a contract for the backend and the presentation layer to implement against — **not** an implementation, and not a choice of rendering technology.

Read with `docs/PRODUCT_ARCHITECTURE.md` (§4 headquarters model, §5 binding rule).

---

## 1. The truth law

1. **Every rendered value has a declared source.** A panel, counter, badge or office must name a query over an entity, or an event type from §5, or be rendered in the `unknown` state.
2. **No derived guesses in the UI.** The presentation layer renders; it does not infer business state by diffing responses, guessing from timestamps, or filling gaps with plausible values.
3. **Missing is not zero.** A missing metric renders as `unknown` with a reason ("awaiting AGT-001"), never as `0`, `—`, or an empty chart that reads as healthy.
4. **Simulation is global and visible.** Demo data requires an explicit `simulated: true` mode, a persistent banner, and a distinct panel treatment. Simulation cannot be enabled for a single panel, and it is forbidden in production by policy.
5. **Simulated values never cross into authority.** No simulated value may appear in an approval, a financial action, an audit record, or a security decision. The backend must reject a simulated value at those boundaries rather than trusting the UI.
6. **Staleness is shown.** Every panel declares a freshness window; beyond it the value is shown with its age and an `attention`/`unknown` treatment.

---

## 2. Identifier namespaces

The backend owns every identifier. The UI may display them but never mint them, and never uses array position or display name as identity.

| Prefix | Entity | Owner component | Exists today |
|---|---|---|---|
| `cap:` | capability | `CapabilityRegistry` (`capabilityId`) | **yes** |
| `prov:` | provider | adapter descriptor (`providerId`) | **yes** |
| `prf:` | conformance proof | `ConformanceProof` | **yes** (one per entry, stored in the record) |
| `dept:` | department | workforce model | no |
| `agent:` | agent | workforce model | no |
| `station:` | workstation | workforce model | no |
| `task:` | task | task lifecycle | no |
| `wf:` | workflow | workflow engine | no |
| `run:` | workflow run | workflow engine | no |
| `handoff:` | task handoff | task lifecycle | no |
| `approval:` | owner approval | approval desk | no |
| `opp:` | revenue opportunity | revenue engine | no |
| `acct:` | financial account | finance subsystem | no |
| `svc:` | external service | accounts subsystem | no |

`cap:` and `prov:` are the only namespaces in use today; the rest are commitments. A UI surface that needs a missing namespace must render its empty state.

---

## 3. Entity contracts the UI depends on

Minimal fields required for the screens in `docs/PRODUCT_ARCHITECTURE.md` §3. These are contracts to implement, not implemented types.

**Department** — `id`, `label`, `floor`, `region {x, y, w, h}`, `supervisorId | null`, `status`.

**Agent** — `id`, `name`, `role`, `specialisation`, `model`, `capabilities[]`, `departmentId`, `stationId | null`, `supervisorId | null`, `status` (`available | working | waiting | reviewing | blocked | recovering | paused | offline`), `currentTaskId | null`, `createdAt`, `taskHealth { remainingMs, errorRate, dependencyState, resourcePressure, progress }`.

**Station** — `id`, `departmentId`, `officeId`, `capacityIndex`, `agentId | null`, `state`.

**Task** — `id`, `objective`, `requiredCapabilities[]`, `priority`, `deadlineAt`, `timeBudgetMs`, `dependencies[]`, `status` (`queued | running | blocked | reviewing | completed | failed | cancelled`), `assigneeId`, `progress`, `attempt`, `checkpointRef | null`, `handoffRef | null`.

**Workflow / Run** — `id`, `objective`, `state` (`draft | approved | queued | running | blocked | reviewing | completed | failed | cancelled`), `steps[]` with `kind`, `dependsOn[]`, `assigneeId`, `state`; run records `startedAt`, `finishedAt`, `cost`, `validation`.

**Approval** — `id`, `subjectRef` (task/workflow/opportunity), `kind` (`deliverable | spend | publish | contract`), `evidence[]`, `costEstimate`, `expectedBenefit`, `requestedBy`, `state` (`pending | accepted | rejected | changes_requested | more_research`), `decidedBy`, `decidedAt`. **`kind: spend` requires an owner decision; no agent state can substitute for it.**

**Capability record (exists today)** — from `src/registry.ts`: `capabilityId`, `providerId`, `connectorVersion`, `operations[]`, `permissions[]`, `contractTest`, `conformance { ranAt, passed, checks[] }`, `evidence { sourceUrl, retrievedAt, revision, sourceVerified, liveSmoke? }`, `scan { verdict, ruleSetVersion, trustTier }`, `registeredAt`.

---

## 4. Event envelope

State changes are announced by the component that owns the state. The UI subscribes; it does not poll for truth and reconcile.

```json
{
  "id": "evt_01J...",
  "type": "task.assigned",
  "at": "2026-11-16T13:24:16.519Z",
  "sequence": 42,
  "actor": { "kind": "agent", "id": "agent:researcher-1" },
  "subject": { "kind": "task", "id": "task:01J..." },
  "departmentId": "dept:research",
  "correlationId": "wf:01J.../run:01J...",
  "simulated": false,
  "source": "task-lifecycle",
  "payload": { "...event specific..." }
}
```

Rules: `sequence` is monotonic per subject so out-of-order delivery is detectable; `correlationId` links a task to its workflow run so the workflow viewer can reconstruct handoffs; `simulated` is set by the producer, not the UI; `actor` is always present (a human, an agent, or `system`).

---

## 5. Event catalogue

Only the first four rows are producible today.

| Type | Subject | Producer | Required payload | Consumed by |
|---|---|---|---|---|
| `capability.admitted` | `cap:` | registry | `providerId`, `connectorVersion`, `proofSummary` | System Monitor, Research |
| `capability.proof_recorded` | `cap:` | proof recorder | `ranAt`, `passed`, `checkCount` | System Monitor |
| `connector.health_changed` | `prov:` | adapter health check | `status`, `detail`, `checkedAt` | System Monitor, Command Center status band |
| `security.scan_recorded` | `cap:` | scan pipeline *(missing)* | `verdict`, `ruleSetVersion`, `evidenceRefs` | Security |
| `agent.hired` | `agent:` | workforce | `role`, `departmentId`, `stationId` | Agent Operations, HQ |
| `agent.state_changed` | `agent:` | workforce | `from`, `to`, `reason` | HQ, Command Center, Agent Operations |
| `agent.replaced` | `agent:` | task lifecycle | `replacedBy`, `handoffId`, `reason` | Agent Operations, HQ |
| `task.assigned` | `task:` | task lifecycle | `assigneeId`, `deadlineAt`, `priority` | HQ, Agent Operations, Command Center |
| `task.progressed` | `task:` | task lifecycle | `progress`, `elapsedMs` | Agent Operations |
| `task.blocked` | `task:` | task lifecycle | `reason`, `kind` (`dependency | resource | error`) | Command Center attention band |
| `task.checkpointed` | `task:` | task lifecycle | `checkpointRef`, `progress` | Agent Operations, recovery |
| `task.handed_off` | `handoff:` | task lifecycle | `fromAgentId`, `toAgentId`, `verifiedPriorWork` | Agent Operations, HQ |
| `task.completed` | `task:` | task lifecycle | `deliverableRef`, `durationMs`, `cost` | Approvals, Command Center |
| `workflow.state_changed` | `wf:` | workflow engine | `from`, `to`, `stepId` | Automation, Command Center queue |
| `run.started` / `run.finished` | `run:` | workflow engine | `outcome`, `cost`, `durationMs` | Automation, Evolution |
| `approval.requested` | `approval:` | approval desk | `kind`, `subjectRef`, `costEstimate` | Owner badge on every screen |
| `approval.decided` | `approval:` | approval desk | `decision`, `decidedBy`, `reason` | Workflow resume, audit |

---

## 6. View → source mapping

The mapping the UI must implement. "Query" means a read of an entity collection; "stream" means the event envelope; "empty" means the panel renders its empty state today.

| Surface | Query / stream | Entity | Today |
|---|---|---|---|
| System Monitor · capability table | query registry entries | `cap:` | **live** |
| System Monitor · proof history | query record `conformance` | `prf:` | **live** |
| System Monitor · connector health | adapter `healthCheck` | `prov:` | **live** (real HTTP, may be `degraded`) |
| System Monitor · evidence flags | query `evidence.sourceVerified`, `liveSmoke` | `cap:` | **live** (`false` today — must display as `unknown`, not as healthy) |
| Command Center · pending approvals | query approvals `state=pending` | `approval:` | **empty** (APR-001) |
| Command Center · active agents | query agents `status != offline` | `agent:` | **empty** (AGT-001) |
| Command Center · workflow queue | query workflows `state in (queued, running)` | `wf:` | **empty** (WFL-003) |
| Command Center · revenue | query revenue outcomes | `opp:` | **empty** (REV-001) |
| Command Center · live activity | stream all events | any | **live** for capability/proof events only |
| Headquarters · building | query departments + agents | `dept:`, `agent:` | **empty** (departments not modelled) |
| Headquarters · office/station | query stations + agents | `station:`, `agent:` | **empty** |
| Agent Operations · roster | query agents | `agent:` | **empty** |
| Automation · run viewer | stream `run.*`, query steps | `run:`, `wf:` | **empty** |
| Security · permission matrix | query connector permissions | `cap:`, `prov:` | **partial live** (declared permissions exist) |
| Security · audit trail | query security events | `evt` | **empty** (SEC-008) |

---

## 7. Freshness and degradation

| Source | Freshness window | Beyond the window |
|---|---|---|
| Adapter health check | 60 s | show age chip, re-check on focus, `attention` |
| Capability registry | session | re-read on navigation |
| Proof record | immutable | never stale; show `ranAt` |
| Live event stream | connection-based | `degraded` banner + "reconnecting"; values remain but are marked with last-seen time |
| Any future agent/task state | 10 s | age chip; no silent freeze |

Error states are distinct: **unavailable** (source unreachable, `critical`), **unknown** (no data exists yet, `unknown`), **unauthorised** (permission missing, `attention`). The UI must not collapse these into one "no data" message.

---

## 8. Rules for the presentation layer

- One route per entity; a headquarters station opens the same route as the list row.
- Counters aggregate client-side only from entities the user is authorised to see; no global totals that bypass permission scoping.
- A panel subscribes to at most one stream and one query; a second source must be modelled as a new panel, not merged silently.
- Nothing in the UI computes money. Prices, fees, margins, balances and totals arrive as backend values with their currency and timestamp; the UI formats only.
- Simulation mode is a single global flag; panels read it, they never set it.

---

## 9. Pending values (blocked inputs)

| Value | Depends on | Status |
|---|---|---|
| Camera angle, projection and material palette | headquarters reference image | not supplied |
| Rendering approach (canvas/WebGL, DOM/isometric, hybrid) | UI stack decision (D-010) | not decided |
| Department floor-plan regions | department model (AGT-001 prerequisite) | not defined |
| Typography family | UI stack decision | not decided |

The geometry model in `docs/PRODUCT_ARCHITECTURE.md` §4 is parametric, so these values can arrive later without redesigning the binding.

---

## 10. Acceptance tests for this contract

The binding is correct when all of these hold:

1. Every panel in §6 declares a source; a panel with no source fails review.
2. With the registry populated, System Monitor shows exactly the entries in `registry/entries/*.json`, and each proof's `ranAt` matches the recorded proof.
3. With `evidence.sourceVerified: false`, the capability's verification row renders `unknown` — not `nominal`.
4. An agent/task/revenue panel on an empty backend renders its empty state naming the blocking checklist ID, and no numeric zero anywhere.
5. Enabling simulation turns on the global banner and marks every simulated panel; disabling it removes both, with no residual simulated value.
6. A simulated value presented at an approval or financial boundary is rejected by the backend, and the rejection is recorded.
7. A station click opens the identical route as the corresponding roster row.
8. Killing the event stream produces a `degraded` banner within one freshness window, with values aged rather than blanked.
