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
| `SeapOnboardingChatComponent` (`/seap/match`, rewritten) | thin wrapper: page chrome, `?description=` forwarding, `companies[0]` context, transient handoff, navigation |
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

## 7. Handoff and criteria semantics
* `/seap/match` → feed: strictly transient and single-consumption (`SeapCriteriaHandoffService`): **no persistence, no
  URL, no profile write**. **Disclosed deviation from the pre-coding contract:** `NavigationExtras.state` is not
  readable while a route activates in this router version (instrumented: `getCurrentNavigation()?.extras` is `null` at
  construction and the state entry is absent from `history` in tests). The read of `extras.state` / `history.state`
  stays in the code as a fallback, and the holder preserves the agreed semantics (in-memory, lost on refresh).
  Group 4 replaces it with URL criteria.
* AI criteria are **ephemeral** (feed state only). Manual chip/radius edits clear the “came from AI” flag, which only
  drives the zero-results copy. Saved defaults remain an explicit PUT.
* Refresh/back: AI criteria are lost on refresh (documented Group-3 behaviour; Group 4 brings URL criteria).

## 8. Hint dismissal semantics (explicit, not inferred)
`localStorage` key `compaspot.seap.firstRunHintDismissed`, global (not per user). Rendered iff
`profileLoaded() && !companyId() && !dismissed`. `Am înțeles` sets it; clearing storage brings it back; a user with a
company never sees it; it never hides or disables the AI panel.

## 9. Files
**New:** `features/seap/seap-match-assistant.component.ts|.scss|.spec.ts`, `features/seap/seap-tenders.component.scss`,
`core/seap/seap-criteria-handoff.service.ts`.
**Modified:** `features/seap/seap-tenders.component.ts|.spec.ts`, `features/seap/seap-onboarding-chat.component.ts|.scss|.spec.ts`
(rewritten as a wrapper; the three legacy files were removed and recreated under the same names).
**Explicitly untouched:** `core/seap/seap.service.ts`, `shared/seap-filters.ts`, `shared/romanian-counties.ts`,
`core/features/features.service.ts`, `core/i18n/translations.ts` (the SEAP surfaces stay RO-only, as before),
`seap-direct-hit.component.ts` + spec, `seap-tender-detail.component.ts` + spec, all Group-1/2 profile files,
Marketplace surfaces, all backend code and the router configuration.

## 10. Test matrix (this commit)
Migrated/kept: assistant unavailable → manual fallback; deep-link auto-start → one clarification → preview.
New assistant (12 total): criteria editing + normalization; search emits and never PUTs; save-default with and without
company; §7.6; 503; 400 rule message; single-flight; disabled button + textarea Enter.
Wrapper (3): assistant receives company + `?description=`; transient handoff, single consumption, no profile write;
manual fallback navigates.
Feed (29 total, +8): ordering; criteria → single pipeline + no PUT; collapsed filters + reveal; hint show/hide/persist;
AI zero-results copy + both actions; company-less AI search; stale-response discard; `/seap/match` handoff seeds the
first fetch and is consumed once. Existing filter tests now open the collapsed section first.

## 11. Non-goals (unchanged)
URL criteria / restore-from-URL / defaults-vs-current comparison (Group 4); Direct Hit consolidation + 202 handling
(Group 5); result-card decision facts, qualification checkpoint and Auto-Bid CTA reordering (Group 6); Verified Company
Fit; tender-detail redesign; bid preparation; no scoring/recommendations/watchlists; no second search pipeline; no new
AI backend; no i18n expansion; no Marketplace change.

