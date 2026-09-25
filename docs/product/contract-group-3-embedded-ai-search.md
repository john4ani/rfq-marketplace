# Feature Execution Contract — Group 3 “Embedded AI Search”
**Status:** implemented (this commit) · approved by the product owner before coding
**Scope:** architecture plan §10 Phase 2 / §12 Commit 3 · UX specification §6.1, §6.2, §6.3, §7 (+ 7.1–7.7), §8, §11, §36, §37, §41
**Precedence rule:** where the two documents describe the same control, the **UX specification wins** (screen contract); the architecture plan governs intent and boundary.

## 1. Architectural rule (binding)
> **There is exactly one tender-result loading pipeline.** The AI assistant produces criteria; it must never call
> `listTenders()`. `SeapTendersComponent` remains the sole owner of feed criteria and tender loading.

Encoded as: `SeapMatchAssistantComponent` has no `listTenders` call and emits `searchRequested`; the feed’s
`applyAiCriteria()` writes only the SAME signals the manual filters write (`cpvPrefixes`, `counties`), the existing
`effect()` re-runs `load()`, and `load()` stays the only place that builds the criteria-driven `SeapTenderFilter` and
the only caller of `listTenders()` for that pipeline. `searchInSeap()` is the pre-existing, user-triggered live SEAP
import on the same endpoint (same generation token) — not a second criteria pipeline.

## 2. Audit (baseline `714eeb7`)
`SeapOnboardingChatComponent` (176 + 62 lines, route `/seap/match`) was the only AI-search UI: page chrome +
availability check + description + one clarification per turn + read-only criteria preview + “Salvează filtrele”
(PUT → navigate). It never queried tenders. The feed (`seap-tenders`, 518 lines) owned the criteria signals, the
advanced filter editor, the live SEAP search, the inline Direct Hit and the results states. `shared/seap-filters.ts`
was already shared by both. The AI backend (`/api/v1/seap/tender-match`: availability, interpret, profile) was reused
unchanged.

## 3. Single source of truth
| Component | Responsibility |
|---|---|
| `SeapMatchAssistantComponent` (new) | describe → clarify → preview → **edit** → search. Owns the interpretation state and the panel-local criteria; emits `searchRequested` / `manualSearchRequested`; inputs `companyId`, `initialDescription`. No router navigation, no company fetching |
| ~~`SeapOnboardingChatComponent`~~ (`/seap/match`) | **removed** after the Group-3 review: the embedded panel is the only AI search entry and a `?description=` deep link lands on `/seap/tenders` |
| `SeapTendersComponent` | sole owner of the feed criteria and of the single loading pipeline; hosts the assistant above Direct Hit and the manual filters |

## 4. Delivered against the approved guardrails
1. Assistant embedded in `/seap/tenders`.
2. Panel placed **before** the Direct Hit strip and `Filtre SEAP` (asserted by markup order).
3. `Cum începi` (§6.3 verbatim) for a first-run user without a company; it **replaces** the old auto-bid
   “Înregistrează firma…” banner (removed — its remaining function, adding the company, stays reachable from the rail
   and from the assistant’s no-company save path) and never blocks discovery.
4. Manual filters collapsed by default in a native `<details>` whose `[open]` is driven by one signal;
   `revealAdvancedFilters()` opens them (assistant fallback and `Modifică filtrele`).
5. `applyAiCriteria()` → same signals → same `load()` → same `listTenders()`.
6. No PUT on “Caută licitații” (asserted); the assistant performs no search HTTP call at all.
7. PUT only on “Salvează ca preferințe implicite” (existing `saveMatchProfile`), confirmation `Preferințe salvate`.
8. AI search works fully without a company (criteria still applied; saving explains `Adaugă firma pentru a salva preferințele.`).
9. Stale-response protection: a per-request generation token; only the newest feed request commits results, so a slow
   live SEAP search can no longer overwrite newer criteria and vice versa.
10. Zero results after an AI search → UX §11 copy `Nu am găsit licitații care corespund criteriilor.` with
    `Caută în SEAP` + `Modifică filtrele` (the per-tab copy is kept for non-AI criteria).
11. Contract test matrix added/updated; build and all tests green.
12. One commit for Group 3.

## 5. Page anatomy after Group 3 (`/seap/tenders`)
`back link + header (eyebrow ACHIZIȚII PUBLICE, H1 Anunțuri SEAP, §6.2 support line)` → `Cum începi` (no company and
not dismissed) → **AI SEARCH panel** → tabs → inline Direct Hit → `Filtre SEAP` (radius + collapsed advanced editor +
live search) → admin Caiet de sarcini → results / skeleton / empty / error.

## 6. Assistant states (implemented + tested)
availability (`Se pregătește asistentul…`) · unavailable (§7.7 copy + `Folosește filtrele avansate` + `Încearcă din
nou`) · input (`Ce licitații cauți?`, `maxlength=4000`, CTA disabled under 10 characters, Enter in the textarea never
submits) · interpreting (`Analizez cerințele…`, single-flight) · clarification (§7.4: one question, history kept,
`Continuă`, focus moves to the answer field) · preview (§7.5 heading + editable CPV/county chips using
`normalizeCpvPrefix` / `normalizeCounty`) · insufficient criteria (§7.6) · `Modifică` (back to the editor, text and
turns preserved) · save-default (company vs no company) · errors (400 `errors.match[0]`, 503 → unavailable, network
and other failures → friendly message; no client timeout was added).

## 7. Entry points and criteria semantics
* The assistant is embedded in `/seap/tenders` only. The former `/seap/match` route, its wrapper component and the
  transient `SeapCriteriaHandoffService` were **removed** (product-owner ruling): with the panel on the page there is
  nothing left to hand over between routes.
* The marketplace assisted intake still deep-links a description:
  `routerLink="/seap/tenders" [queryParams]="{description: input}"`. The feed reads `?description=` once and passes it
  to the assistant, which pre-fills the textarea and auto-starts the interpretation. Nothing is persisted by the deep link.
* AI criteria are **ephemeral** (feed state only). Manual chip/radius edits clear the “came from AI” flag, which only
  drives the zero-results copy. Saved defaults remain an explicit PUT.
* Refresh/back: AI criteria are lost on refresh (documented Group-3 behaviour; Group 4 brings URL criteria).

## 8. Hint dismissal semantics (explicit, not inferred)
`localStorage` key `compaspot.seap.firstRunHintDismissed`, global (not per user). Rendered iff
`profileLoaded() && !companyId() && !dismissed`. `Am înțeles` sets it; clearing storage brings it back; a user with a
company never sees it; it never hides or disables the AI panel.

## 9. Files
**New:** `features/seap/seap-match-assistant.component.ts|.scss|.spec.ts`, `features/seap/seap-tenders.component.scss`.
**Modified:** `features/seap/seap-tenders.component.ts|.spec.ts`, `app.routes.ts`,
`features/rfqs/assisted-intake.component.ts`, `e2e/seap-search.spec.ts`, `e2e/README.md`, plus the living docs
(`docs/architecture.md`, `docs/product/seap-first-product-architecture.md`, `docs/product/seap-first-ux-specification.md`).
**Removed:** `features/seap/seap-onboarding-chat.component.ts|.scss|.spec.ts` (the former `/seap/match` page),
`core/seap/seap-criteria-handoff.service.ts` (its transient handoff became dead code once the panel moved in-page).
**Explicitly untouched:** `core/seap/seap.service.ts`, `shared/seap-filters.ts`, `shared/romanian-counties.ts`,
`core/features/features.service.ts`, `core/i18n/translations.ts` (the SEAP surfaces stay RO-only, as before),
`seap-direct-hit.component.ts` + spec, `seap-tender-detail.component.ts` + spec, all Group-1/2 profile files,
Marketplace surfaces, all backend code and the router configuration.

## 10. Test matrix (this commit)
Migrated/kept: assistant unavailable → manual fallback; deep-link auto-start → one clarification → preview.
New assistant (12 total): criteria editing + normalization; search emits and never PUTs; save-default with and without
company; §7.6; 503; 400 rule message; single-flight; disabled button + textarea Enter.
Deep link (1): `/seap/tenders?description=…` reaches the embedded assistant, which auto-starts the interpretation.
Feed (29 total, +8): ordering; criteria → single pipeline + no PUT; collapsed filters + reveal; hint show/hide/persist;
AI zero-results copy + both actions; company-less AI search; stale-response discard. Existing filter tests now open the
collapsed section first.

## 11. Non-goals (unchanged)
URL criteria / restore-from-URL / defaults-vs-current comparison (Group 4); Direct Hit consolidation + 202 handling
(Group 5); result-card decision facts, qualification checkpoint and Auto-Bid CTA reordering (Group 6); Verified Company
Fit; tender-detail redesign; bid preparation; no scoring/recommendations/watchlists; no second search pipeline; no new
AI backend; no i18n expansion; no Marketplace change.

## 12. Post-review change (product-owner ruling)
The redundant “Configurează-ți potrivirea cu AI” link inside the manual filter block and the standalone `/seap/match`
route were removed — the embedded panel on `/seap/tenders` is the single AI search entry (the capability was
“replaced / moved”), and the only remaining deep link (`?description=` from the marketplace assisted intake) now
targets `/seap/tenders`. The wrapper component and the transient handoff service were deleted with the route: no second
entry point, no dead code. The staging Playwright smoke test was updated for the collapsed manual-filters block it now
has to open before touching the manual filters (that block became „Filtre SEAP” in §13).

The header line „Ai numărul anunțului? Importă-l direct (SCN/CN)” — a second entry to the same Direct Hit capability —
was removed as well: the inline „Caută direct după număr de anunț:” lookup below the AI panel is the one affordance
for a notice number. The standalone `/seap/direct-hit` route/page therefore has no in-app entry point any more; its
consolidation (delete vs. re-link) belongs to Group 5 (Direct Hit consolidation).

## 13. UI/UX composition directive (Group 3 Part 2) — binding
The product owner issued a **mandatory** composition directive for `/seap/tenders`. It is the binding screen contract
for the page; where it differs from the older §6.x/§7.x/§8 of the UX specification, the UX specification was updated
(§7.7 unavailable copy, §8 collapsed block header/support line, §9 Direct Hit placement) and this section is
authoritative for the rest.

### One guided discovery page
`/seap/tenders` is the SEAP discovery home — one vertical flow, not a filter dashboard:

```
header → Cum începi (only without a company) → AI SEARCH → DIRECT HIT → FILTRE SEAP (collapsed) → REZULTATE
```

Visual weight is part of the contract: the AI panel is the **only elevated card**; Direct Hit and the manual filters
are hairline-separated, chrome-less sections; the results keep their existing cards untouched. Composition changes
made to honour it:

* the results tab switcher moved out of the middle of the page — it now sits inside `REZULTATE` above the list and is
  styled as underline navigation, never as a third primary CTA;
* the manual block is ONE collapsed `<details>` (summary = „Filtre SEAP” + supporting line + company name); radius,
  CPV, counties, „Salvează filtrele” and the live SEAP search live inside it;
* Direct Hit renders as a labelled secondary section with a secondary button (`Deschide anunțul`);
* the header link „Ai numărul anunțului? Importă-l direct (SCN/CN)” was removed — it duplicated the inline lookup;
* the admin-only „Caiet de sarcini” test surface moved **below** the results so it never interrupts the discovery flow.

### Assistant: one coherent panel
The assistant is ONE panel whose content changes by state (A description → B interpreting → C clarification →
D criteria review → E handoff). The conversation and the review sections **stack inside** that panel (no side-by-side
cards, identical on mobile), the description stays visible in B/C, and `Modifică` returns to A preserving the
description, the clarification history and the criteria without calling the API again.

Copy/structure as directed: State A keeps only the description + `Caută cu AI` (the duplicate visible field label and
the `Filtre avansate` shortcut were removed); State C labels `Ai descris:` / `Clarificare N` / `Răspunsul tău:` with
`Răspunde`; State D is summary → criteria → inline edit (`Adaugă cod CPV` / `Adaugă județ`) → `Caută licitații`
(primary) + `Modifică` (secondary) → `Salvează pentru căutările viitoare` (tertiary, never a second filled primary);
AI unavailable shows „Asistentul de potrivire este indisponibil momentan.” with `Folosește filtrele avansate`
(reveals the collapsed block, never navigates away) + `Încearcă din nou`. **One primary action per state** — asserted
by the feed spec for the initial state.

### Verification (§27)
Beyond the unit suite, the page was rendered in real Chromium through a **temporary** mocked-API harness (dev server +
API interception) and inspected at 1440px in the first-run, with-company and criteria-preview states and at 390px on
mobile. The harness was deleted before committing (no harness code, no screenshots in the repo). It caught and fixed
three composition defects that all tests had passed: an empty conversation column in the criteria state, stacked
full-width review actions instead of the directed inline `[Caută licitații] [Modifică]` pair, and the results tabs
reading as a filled primary CTA.

### Follow-up ruling (Group 3 Part 2) — one criteria editor, live search in the panel, no SEAP radius
The product owner ruled on the duplication between the AI panel and the manual block:

* **One criteria editor.** `Coduri CPV` + `Adaugă cod CPV` and `Județe` + `Adaugă județ` exist in exactly ONE place:
  a single `<ng-template #criteriaEditor>` inside the assistant, rendered by whichever state is on screen (AI preview,
  „not enough criteria”, or the AI-unavailable fallback). The duplicated `Filtre SEAP` `<details>` block — its own
  chips, its own „Salvează filtrele” PUT, its own radius toggle — was **deleted from the feed**, which keeps only the
  criteria signals and performs no write of its own.
* **„Perioadă” + „Caută în SEAP” moved INTO the panel** (`.seap-live-search`), current-year default preserved. The
  panel hands the host the criteria it is showing (or `null` in the describe state, where it shows none — the host
  then keeps its active criteria) plus the period; `runLiveSearch()` writes them through `writeCriteria()` and the
  criteria effect routes the SAME effect run to the live import (`pendingLiveSearch`, called via `untracked()` so the
  import's own busy signals cannot re-trigger the effect). An action that changes criteria still produces exactly ONE
  request; the panel never calls the API for results itself.
* **No SEAP radius.** „Doar anunțurile în raza de X km de județ” and the `radiusKm`/`county` request params were
  removed from the SEAP surface: the company's `MarketRadiusKm` is marketplace functionality and is duplicated by the
  `Județe` criterion. `load()`/`searchInSeap()` send only `cpvPrefixes`, `counties`, `status` (+ `search`/`from`/`to`);
  the API keeps its optional params (unused by this surface), and the Firma „Rază de interes” editor now follows the
  marketplace flag (§49).
* **Assistant API change**: `manualSearchRequested` (the handoff to a second block) was removed;
  `liveSearchRequested: SeapLiveSearchRequest` was added, together with the `hostCpvPrefixes`/`hostCounties`,
  `hostCriteriaLoaded`, `activeCriteriaLabel`, `liveSearching`, `searchBusy`, `liveSearchMessage` and
  `liveSearchError` inputs.
* **The manual fallback seeds only loaded criteria.** `hostCriteriaLoaded` is the host's `profileLoaded()` signal and
  the one-shot seed ignores the host criteria until it is true: the feed resolves the company's saved preferences
  asynchronously, and seeding before that would display „Niciun prefix CPV / Toată țara” while the feed below is
  filtered by those very preferences — a click would then have searched (and rewritten the criteria) with nothing.

Page flow after the follow-up:
`header → Cum începi (only without a company) → AI SEARCH (describe | criteria | manual fallback, with Perioadă +
Caută în SEAP) → DIRECT HIT → REZULTATE`; the AI panel stays the only elevated card.

Tests: the feed spec asserts the composition order (assistant → live search → Direct Hit → results), the absence of
`details.filters`, the single criteria editor, `listTenders()` payloads **without** radius/county, and the one-request
live search; the assistant spec asserts the AI-unavailable editor (seeded from the host criteria), the
`hostCriteriaLoaded` gate (no seed, hence no false „no filters”, before the host resolved them), the live-search
payload (criteria + period) and the describe state (`criteria: null`). 40 files / 246 tests green; `pnpm build` clean.

Verification (§27, follow-up): the new composition was rendered again in real Chromium through a **temporary**
mocked-API harness (dev server + API interception) — 1440px and 390px in the first-run, with-company, AI-unavailable
and criteria-preview states — and the harness was deleted before committing. It confirmed one panel with the live
search inside it, one criteria editor, one primary action per state, no `details.filters` and no horizontal overflow
at 390px; it also caught the seeding race described above, which the unit suite had passed because its mocks resolve
synchronously.

