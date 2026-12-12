# To Kill a Jarvis — Product and Visual Architecture

Window 01 deliverable. Defines what the product is, how it is navigated, what each screen contains, how it looks, and how it is built — **without choosing a UI framework and without writing UI code**. Stack selection is a separate, explicit decision (see §10).

Companion documents: `docs/HEADQUARTERS_BINDING.md` (how visuals bind to backend identifiers), `docs/IMPLEMENTATION_CHECKLIST.md` (traceable status), `MASTER_ENGINEERING_SPEC.md` (engineering contract).

---

## 1. Product definition

To Kill a Jarvis is an **autonomous business operating environment** with a human at the top of the authority chain. It is not a dashboard over a chatbot: it is an organisation with departments, workers under supervision, real work with deadlines, and money that only moves with approval.

Three layers, with a hard rule between them:

| Layer | Responsibility | Exists today |
|---|---|---|
| **Control plane** | Identities, permissions, approvals, budgets, audit | Partially — permission and trust types, evidence records |
| **Operations** | Agents, tasks, workflows, workflows' outputs | **No** — no agent, task, workflow or approval model |
| **Presentation** | Navigation, command center, headquarters, operational screens | **No** — no front end at all |

**The truth law.** Every value rendered on screen must come from a named backend source, or be explicitly marked as simulated. No screen may invent a number to look complete. This is the product's central integrity constraint and it has a document: `docs/HEADQUARTERS_BINDING.md`.

**Authority model.** Four roles, in descending authority: **Owner** (spends money, signs agreements, publishes, approves), **Supervisor** (reviews and returns work, reassigns, approves departmental deliverables), **Worker agent** (executes tasks inside its granted permissions), **System** (schedules, routes, records — never approves). The UI must never present an agent's output as an owner decision, and must distinguish *prepared* from *authorised* at every financial surface.

---

## 2. Navigation map

Twelve top-level sections. Six are operational (daily use), four are analytical, two are administrative.

```
Root
├── Command Center            overview, always the entry point
├── Headquarters              spatial view of the organisation
├── Agent Operations          workforce, tasks, handoffs
├── Research                  discoveries, evidence, reverse-API work
├── Marketplace               sourcing, listings, commerce
├── Automation                workflows, schedules, triggers
├── Crypto and Finance        wallets, accounts, trading research
├── Revenue Engine            opportunities, margins, outcomes
├── Security                  permissions, scans, audit trail
├── System Monitor            capabilities, connectors, proofs, health
├── Evolution                 self-improvement proposals and history
└── Settings                  owner preferences, limits, integrations
```

**Global elements on every screen:** environment indicator (real / simulation), owner-approval badge with pending count, global search, activity ticker, and connection-health dot. A visible simulation banner is mandatory whenever any simulated data is on screen.

**Hierarchy and depth.** Each section has at most two levels below it (list → detail). Depth is capped deliberately: the headquarters view is the only place with spatial depth, and it collapses back to the list it came from. Breadcrumbs always show the full path; the back action never loses the list's filters or scroll position.

**Deep links.** Every entity is addressable (`/agents/<id>`, `/tasks/<id>`, `/workflows/<id>/runs/<id>`, `/hq/<department>/<office>`, `/approvals/<id>`). A link from a headquarters office must open the same panel as a link from Agent Operations — one route, not two.

**Keyboard.** All actions reachable without a pointer; visible focus; `Esc` zooms out one level in the headquarters and closes dialogs; `?` opens a shortcut sheet.

---

## 3. Screen inventory

Column "Data today" uses the binding vocabulary: **live** (a real backend value exists), **empty** (the source is defined but the entity does not exist yet — the screen must say so), **simulated** (demo data, only with the banner on).

| # | Section | Purpose | Primary objects | Key panels | Data today |
|---|---|---|---|---|---|
| 1 | **Command Center** | Answer "what is the organisation doing right now" in one screen | system, agents, tasks, approvals, revenue | system status · active agents · business performance · revenue · pending approvals · live activity · workflow queue · resource utilisation | mostly **empty**; system status and capability counts **live** |
| 2 | **Headquarters** | Locate work spatially; see departments and workers | department, office, station, agent, task | building view · department view · office view · station view · activity overlay | **empty** for agents/tasks; department set **live** once defined |
| 3 | **Agent Operations** | Manage the workforce and its work | agent, task, handoff, review | roster · agent detail · task board · handoff log · performance | **empty** until AGT-001 |
| 4 | **Research** | Evidence-backed discovery | repository report, capability finding, API contract | discovery queue · report viewer · evidence browser · interface inventory | **live** for registry capabilities; reports **empty** (RAP-002 partial) |
| 5 | **Marketplace** | Sourcing and commerce | opportunity, listing, comparable, order | sourcing board · valuation view · listing preview · order tracking | **empty** (REV-010+) |
| 6 | **Automation** | Author and inspect workflows | workflow, step, run, schedule, trigger | workflow list · graph editor · run viewer · schedule calendar | **empty** (WFL-001+) |
| 7 | **Crypto and Finance** | Money surfaces and limits | account, wallet, balance, transaction, trade proposal | accounts · balances · transaction builder · limits · trading research | **empty** (FIN-001+) |
| 8 | **Revenue Engine** | Opportunity economics | opportunity, cost model, projection, outcome | opportunities · margin calculator · evidence · actuals vs estimates | **empty** (REV-001+) |
| 9 | **Security** | Authority and evidence | permission grant, scan verdict, security event, audit entry | permission matrix · scan results · event log · audit trail | partial **live** (scan verdicts and permissions exist as records) |
| 10 | **System Monitor** | Prove the machine works | capability, provider, conformance proof, health check | capability registry · connector health · proof history · CI status | **live** — the only fully real screen today |
| 11 | **Evolution** | Govern self-improvement | proposal, change, evaluation, rollback | proposals · diff review · evaluation results · history | **empty** |
| 12 | **Settings** | Configure limits and integrations | owner preferences, spend limits, credentials metadata | profile · limits · integrations · simulation toggle · audit export | partial **live** (registry config), rest **empty** |

**Per-screen requirements** (all twelve): loading state, empty state that names the missing capability and links to its checklist ID, error state that distinguishes "unavailable" from "no data", and a simulation badge when simulated values are present.

**Command Center composition.** Top band: system status, capability count, live connection health. Second band: pending approvals and workflow queue (the two things that need a human). Third band: active agents and business performance (empty until the workforce exists). Fourth band: revenue and resource utilisation, both marked empty with an explanation rather than zeroes. Live activity streams on the right, fed by the event envelope in the binding document.

**System Monitor is the anchor screen.** Because it is the only surface with real data today, it ships first and defines the visual language: proof history, connector health, capability table, and CI status. If the design cannot make real data legible, the rest of the product is decoration.

---

## 4. Headquarters model

The headquarters is a navigable organisation, not an illustration. It has four zoom levels:

| Level | Shows | Entry | Exit |
|---|---|---|---|
| 0 — Building | Floors, departments, aggregate load, alerts | Default | — |
| 1 — Department | Offices, supervisors, department metrics | Select department | `Esc` or "building" |
| 2 — Office | Workstations, occupants, current tasks | Select office | `Esc` |
| 3 — Workstation | Agent identity, task detail, history, controls | Select station | `Esc` |

**Departments (ten, from the contract pack):** Research, Finance, Crypto, E-commerce, Automation, Development, Marketing, Sales, Security, Operations. Each department owns a floor region; each region contains offices; each office contains stations.

**Geometry is parametric, not hand-drawn.** A department occupies a rectangular region in a floor plan generated from `{id, label, floor, region}`; offices divide the region; stations are placed on a grid with per-office capacity. This means the building can grow by adding data, not by adding art, and it keeps the layout independent of whichever rendering approach is chosen later.

**Expansion rules.** Adding a department adds a region; adding an office subdivides a region; adding a station fills the next slot in its office. When an office exceeds capacity the layout reflows at level 2 and level 0 shows a density indicator — never an overlapping pile.

**What a location must carry.** Every clickable location has: a stable id, a type, a label, a status, and a binding to real or explicitly simulated state. Selecting an empty office must say "no staff assigned" — not show a placeholder person.

**Reference image.** The contract pack refers to a supplied headquarters image. **No such image exists in the repository, and none was attached to the request.** The abstract geometry above is deliberately independent of it; when the image arrives it supplies the visual constants (camera angle, palette, materials, floor-plan proportions), which are recorded in `docs/HEADQUARTERS_BINDING.md` §9 as pending values.

---

## 5. Binding rule (summary)

Full contract in `docs/HEADQUARTERS_BINDING.md`. In short:

1. Every rendered value declares a source: a query over an entity, or an event from the envelope.
2. Entity ids are namespaced and owned by the backend (`agent:`, `dept:`, `task:`, `wf:`, `run:`, `approval:`, `opp:`, `acct:`, `cap:`, `prov:`).
3. Anything without a real source renders as an **empty state** naming the missing component, never as invented data.
4. Demo data is possible only with a global `simulated: true` mode, a persistent banner, and a hard block that prevents simulated values from reaching approvals, finance actions, or audit records.
5. Staleness is visible: a panel older than its declared freshness window shows an age chip rather than silently showing yesterday's number.

---

## 6. Visual specification

Framework-agnostic. Values are design tokens, not implementation.

**Layout.** 12-column grid, 8 px spacing base, max content width 1600 px with fluid margins. Persistent left navigation (240 px expanded, 64 px collapsed), 56 px top bar, content area scrolls independently. Panels are cards with 8 px radius, 1 px border, no drop shadows except for overlays.

**Typography.** One family, two weights (400/600). Scale: 12 / 14 / 16 / 20 / 28 / 40 px; line height 1.4 for body, 1.2 for headings. Numerals tabular in tables and counters so figures do not jitter.

**Colour semantics.** Status is conveyed by **icon + text + colour**, never colour alone (colour-vision safety). Five semantic states with fixed meanings across the product:

| Token | Meaning | Use |
|---|---|---|
| `nominal` | operating normally | healthy connector, completed task |
| `info` | neutral progress | running, queued |
| `attention` | needs a human soon | deadline approaching, review requested |
| `critical` | blocked or failing | failed task, rejected approval, unhealthy connector |
| `unknown` | no data | empty panel, stale source, unreachable provider |

`unknown` must look visually distinct from `nominal`. A blank panel is never styled like a healthy one.

**Lighting.** Three ambient presets (day / dusk / night) applied to the headquarters only, driven by a `timeOfDay` token. Lighting is decorative: it must not alter text contrast (minimum 4.5:1 in every preset) and must never encode status.

**Motion.** Micro-interactions ≤ 200 ms; view transitions ≤ 400 ms; zoom between headquarters levels is a single continuous transform, not a cut. `prefers-reduced-motion` replaces transforms with opacity changes. No looping animation on any panel that carries a number.

**Responsive.** ≥1440 px: full headquarters with side panels. 1024–1439 px: headquarters plus collapsible inspector. <1024 px: list-first — the headquarters becomes a department map with drill-down, and the workstation level is list-only. No horizontal scrolling for primary content.

**Performance budgets.** Headquarters must stay interactive with **200 stations and 200 agents**: level-of-detail (labels and detail suppressed below a zoom threshold), culling of off-screen offices, and virtualised lists. Targets: first meaningful paint < 2.5 s on a mid-tier laptop over broadband; interaction response < 100 ms; zoom transition steady, no layout shift. Exceeding budget is a defect, not a tuning task.

**Accessibility.** Every headquarters location is reachable and operable by keyboard and exposed as a named region; the spatial view is an *enhancement* over an always-available list view; focus order follows the department → office → station hierarchy; all controls have accessible names; no information exists only in the 3D view.

---

## 7. Empty, loading and simulation states (product rules)

- **Empty** names the missing capability and its checklist ID ("Agent roster appears once AGT-001 lands"). It is a first-class screen, designed — not a spinner that resolves to nothing.
- **Loading** shows structure (skeleton) and never a fabricated zero.
- **Stale** shows the true value with its age ("as of 14:02"), plus a refresh affordance.
- **Simulation** is a global mode with a persistent banner and a distinct panel treatment; it cannot be enabled per panel, and it is disabled in production by policy.

---

## 8. Screen-to-capability map

Which checklist area must exist before each screen can show real data:

| Screen | Blocking capability |
|---|---|
| System Monitor | *already available* (CORE-*, SEC-002/003) |
| Security | permissions live; audit event log needs SEC-008 |
| Research | RAP-002 report generator |
| Command Center | AGT-001 + WFL-003 for the operational bands |
| Headquarters | AGT-001 (agents/stations) + VIS-010 (rendering approach) |
| Agent Operations | AGT-001 … AGT-016 |
| Automation | WFL-001 … WFL-007 |
| Revenue Engine | REV-001 … REV-007 |
| Marketplace | REV-010 … REV-016 |
| Crypto and Finance | FIN-001 … FIN-016 |
| Evolution | WFL-006 (history) + MDL-004 (cost data) |
| Settings | ACC-005 (credential store) for the integrations panel |

---

## 9. Implementation plan (documentation phase complete)

Phases are gated; each produces something verifiable.

| Phase | Delivers | Gate | Blocked by |
|---|---|---|---|
| **V0** | This document, the binding contract, updated checklist | Docs reviewed; no code written | — *(complete)* |
| **V1** | Application shell: navigation, routing, layout tokens, empty/loading/error states, simulation banner | All twelve routes reachable; every screen shows an honest empty state; no fabricated values | UI stack decision |
| **V2** | System Monitor against real data (capabilities, proofs, connector health) | Capability list matches `registry/entries`; proof history matches recorded proofs; panel freshness shown | V1 |
| **V3** | Command Center with live system bands and empty business bands | Every band declares its source; operational bands read "awaiting AGT-001" | V1, V2 |
| **V4** | Headquarters geometry with departments and empty stations | Building → department → office navigation works with zero agents; no placeholder people | V1, department model |
| **V5** | Headquarters bound to live agents/tasks | Selecting a station opens the same task detail as the list view | AGT-001, V4 |
| **V6** | Expansion, performance and accessibility audit | 200-station budget met; keyboard path complete; reduced-motion honoured | V5 |

V1 cannot start without a stack decision; V2 is the first phase that can prove the design against reality.

---

## 10. Open inputs and decisions

1. **UI stack — not chosen.** The repository has no front end. This document deliberately names no framework. The decision needs, at minimum: rendering approach for the headquarters (canvas/WebGL vs DOM/isometric vs a hybrid), routing and state-management needs, server-side requirements (none today), build integration with the existing TypeScript/ESM setup, and long-term maintenance cost. *(This is decision D-010, pending.)*
2. **Headquarters reference image — not supplied.** Needed for visual constants; the geometry model does not depend on it.
3. **Entity contracts for agents, tasks and workflows — not implemented.** The binding document specifies them; the workforce windows implement them.
4. **Twenty-four-hour clock, ISO-8601 timestamps, locale-formatted display** — assumed globally; state it in the stack decision if different.

---

## 11. Window 01 acceptance

- [x] Product defined as an autonomous business operating environment with an explicit authority chain
- [x] Twelve-section navigation defined, with depth, deep links, keyboard and breadcrumb rules
- [x] Screen inventory with purpose, objects, panels and honest data availability per screen
- [x] Command Center composition specified, including which bands are empty today and why
- [x] Headquarters model: departments, offices, stations, four zoom levels, expansion rules
- [x] Binding rule stated and delegated to a concrete contract document
- [x] Visual specification: layout, type, colour semantics, lighting, motion, responsive, performance, accessibility
- [x] Implementation plan with gates and prerequisites
- [ ] Reference image incorporated — **pending input**
- [ ] UI stack selected — **pending decision, intentionally out of scope here**
