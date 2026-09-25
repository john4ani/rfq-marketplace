# COMPASPOT

# Product Architecture Plan — SEAP-First

**Status:** Target Product Architecture
**Scope:** Registration → Authentication → Company → SEAP Discovery → Tender Understanding → Verified Company Fit → Bid Preparation → Submission
**Current implementation baseline:** repository HEAD `f900206`, Angular 21 + .NET 10, PostgreSQL 17. Existing SEAP infrastructure is reused wherever possible.

---

# 1. PRODUCT DIRECTION

## 1.1 Core product proposition

CompaSpot SEAP nu este proiectat ca un „SEAP search + AI generator” generic.

Fluxul principal este:

> **Discover → Understand → Qualify → Prepare → Verify → Submit**

sau, într-o formulare orientată spre utilizator:

> **Găsește licitația → Înțelege ce cere → Verifică dacă firma poate demonstra că se califică → Pregătește oferta → Verifică dosarul → Depune asistat**

Obiectivul imediat nu este să reconstruim toate capabilitățile competitorilor.

Obiectivul este să facem foarte bine un flow vertical complet și verificabil.

---

# 2. PRINCIPII ARHITECTURALE DE PRODUS

## P1 — SEAP este entry experience-ul principal

În SEAP mode:

`/seap/tenders` = authenticated home.

Nu introducem o pagină Home nouă doar pentru a înlocui dashboard-ul Marketplace.

Auditul confirmă că `/dashboard` este deja ocolit în flag-off mode și userul ajunge la `/seap/tenders`.

---

## P2 — Marketplace rămâne în produs, dar nu poluează SEAP

Marketplace:

* nu este șters;
* rămâne disponibil când flag-ul este ON;
* păstrează propriile routes/components;
* nu trebuie să determine onboarding-ul unui user SEAP.

În operating mode actual, Marketplace navigation este deja ascunsă, ceea ce păstrăm.

---

## P3 — AI Search este metoda implicită de discovery

Userul nu începe cu un formular de 20 de filtre.

Începe cu:

> **„Ce licitații cauți?”**

și descrie în limbaj natural ce îl interesează.

AI interpretează și transformă inputul în criterii structurate.

---

## P4 — Manual Search este fallback și power-user mode

Manual search nu este alt produs.

AI Search și Manual Search folosesc:

> **același criteriu structurat → același search engine → aceeași listă de rezultate.**

Acest lucru există deja în arhitectură și trebuie păstrat.

---

## P5 — Direct Hit este secondary entry point

Userul care are deja un SCN/CN sau un link SEAP poate intra direct.

Direct Hit nu devine homepage și nu primește un al treilea flow separat.

Există un singur state machine pentru resolve/polling.

---

## P6 — Search ≠ company defaults

O căutare normală:

> „Vreau HVAC în Moldova”

nu trebuie să modifice automat preferințele firmei.

Doar:

> **„Salvează ca preferințe implicite”**

modifică profilul firmei.

Auditul confirmă că aceasta este schimbarea minimă necesară și nu cere schema nouă.

---

## P7 — Company este necesară pentru qualification, nu pentru discovery

Userul trebuie să poată:

* căuta;
* vedea rezultate;
* deschide tenderul;

fără să fi creat încă o firmă.

Firma devine necesară când facem:

> **„Verifică dacă firma mea se califică.”**

Acest lucru elimină problema actuală în care AI Search este ascuns pentru userul fără firmă.

---

## P8 — Evidence este diferențiatorul principal

Nucleul nou al produsului este:

> **Tender Requirement ↔ Company Evidence**

nu simplul:

> Tender Requirement ↔ LLM answer.

CompaSpot trebuie să ajungă să spună:

> „Cerința este satisfăcută și pot arăta exact documentul/pagina care o dovedește.”

---

# 3. TOP-LEVEL PRODUCT ARCHITECTURE

```text
PUBLIC
│
├── Landing
│
├── Register
│
├── Sign In
│
└── Forgot / Reset / Verify
        │
        ▼
AUTHENTICATED SEAP MODE
│
├── /seap/tenders                 ← HOME
│   │
│   ├── AI Search                 ← PRIMARY
│   ├── Advanced Search           ← SECONDARY
│   ├── Direct Hit                ← SECONDARY
│   └── Tender Results
│          │
│          ▼
│     /seap/tenders/:id
│          │
│          ├── Understand
│          ├── Qualification
│          ├── Documents
│          └── Prepare Bid
│
├── /account
│
├── /account/company/new
│
└── /account/company/:id
```

Marketplace rămâne în afara principalului SEAP journey și este activat prin feature flag când va reveni.

---

# 4. PAGE-BY-PAGE ARCHITECTURE

---

# PAGE 1 — Public Landing

## Route

`/`

## Purpose

Să răspundă imediat la:

> „Ce este CompaSpot și ce pot face acum?”

În SEAP mode, landing-ul este deja orientat spre SEAP.

## Primary CTA

> **Începe acum**

→ `/register`

## Secondary CTA

> **Autentificare**

→ `/sign-in`

Pentru user autentificat:

> **Deschide Anunțuri SEAP**

→ `/seap/tenders`

## Nu facem acum

* Marketplace hero;
* „Cumpărător/Furnizor”;
* RFQ;
* request creation.

---

# PAGE 2 — Registration

## Route

`/register`

## Purpose

Crearea unui cont minim.

## Fields

* Email
* Password

Atât.

Auditul confirmă că acesta este deja modelul real; vechile roluri Buyer/Supplier au dispărut din registration.

## Copy target

Actualul text cu „cerere” este rezidual Marketplace.

Target:

> **Creează un cont CompaSpot. Poți căuta licitații publice SEAP imediat. Firma se adaugă când vrei să ofertezi.**

## Primary CTA

> **Creează cont**

## Success

> Cont creat.

> **Autentifică-te pentru a continua.**

---

# PAGE 3 — Sign In

## Route

`/sign-in`

## Purpose

Login și redirect corect.

## Important behavior

### SEAP mode

Successful login:

```text
/sign-in
   ↓
/seap/tenders
```

nu:

```text
/sign-in
   ↓
/dashboard
   ↓
guard
   ↓
/seap/tenders
```

### Deep link

Dacă userul a venit inițial la:

`/seap/tenders/123`

dar nu este autentificat:

```text
/seap/tenders/123
       ↓
/sign-in?returnUrl=/seap/tenders/123
       ↓
login
       ↓
/seap/tenders/123
```

Auditul identifică explicit această problemă actuală.

---

# PAGE 4 — First Entry / SEAP Home

## Route

`/seap/tenders`

## Purpose

Este pagina principală autenticată a produsului SEAP.

Userul trebuie să poată începe fără onboarding wizard.

---

# PAGE 4A — First Run State

Pentru user nou fără firmă:

nu wizard.

Un mic contextual hint:

> **Începe cu licitațiile care te interesează.**
>
> 1. Descrie ce cauți
> 2. CompaSpot găsește anunțurile relevante
> 3. Adaugă firma când vrei să verifici eligibilitatea

Dismissible.

Important:

**userul poate continua fără firmă.**

---

# PAGE 5 — AI Search

## Route

NU introducem route nou.

AI Search este embedded în:

`/seap/tenders`

Route-ul existent `/seap/match` a fost eliminat (Group 3): panoul embedded de pe `/seap/tenders` este singura
intrare AI, iar deep link-ul cu `?description=` ajunge tot pe `/seap/tenders`.

## Purpose

Răspunde la:

> **„Ce licitații mă interesează?”**

## Main UI

```text
Ce licitații cauți?

[ Descrie în cuvintele tale... ]

Ex:
„Lucrări de renovare și eficientizare energetică
în Moldova, peste 500.000 lei.”

[ Caută cu AI ]
```

## Existing architecture reused

* `SeapTenderMatchService`
* `ISeapTenderMatchInterpreter`
* OpenAI Responses transport
* structured output
* CPV normalization
* county normalization

Nu se creează al doilea AI search backend. Auditul confirmă că backend-ul existent este deja reutilizabil.

---

# PAGE 5A — AI Clarification State

Dacă inputul este ambiguu:

```text
Tu ai spus:
„Lucrări de renovare în Moldova”

CompaSpot:
„Te interesează toate județele din Moldova
sau doar anumite județe?”

[ răspuns user ]
```

Una dintre întrebările existente per turn poate fi păstrată.

---

# PAGE 5B — AI Criteria Preview

După interpretare:

> **Am înțeles că te interesează:**

`Construcții`
`CPV 45...`
`Suceava`
`Iași`
`Botoșani`

User poate:

* modifica;
* elimina;
* continua.

Primary:

> **Caută**

Secondary:

> **Folosește aceste criterii ca preferințe implicite**

doar dacă există firmă.

---

# PAGE 5C — AI Search Without Company

Allowed:

> AI interpretare
> criterii
> rezultate

Not allowed:

> save company defaults.

Dacă apasă save:

> **Adaugă firma pentru a salva preferințele.**

Dar nu blochează căutarea.

---

# 5. COMPLETE FLOW ARCHITECTURE

---

# FLOW A — BRAND NEW SEAP USER

```text
Landing
 ↓
Register
 ↓
Register success
 ↓
Sign In
 ↓
/seap/tenders
 ↓
First-run contextual hint
 ↓
AI Search
 ↓
Clarification if necessary
 ↓
Criteria preview
 ↓
Apply search
 ↓
Results
 ↓
Tender Detail
```

Important:

**No company required.**

---

# FLOW B — BRAND NEW USER → ELIGIBILITY

```text
Landing
 ↓
Register
 ↓
Sign In
 ↓
SEAP Search
 ↓
Tender
 ↓
"Verifică dacă firma ta se califică"
 ↓
Add Company
 ↓
Company created
 ↓
Company Evidence / Vault available
 ↓
Verified Company Fit
```

---

# FLOW C — RETURNING USER

```text
Login
 ↓
SEAP Home
 ↓
Saved default filters applied
 ↓
Refine using AI or Manual
 ↓
Results
 ↓
Tender
```

Saved defaults are read-only input to initial search.

Changing search does not overwrite them.

---

# FLOW D — SEARCH WITHOUT SAVING

```text
AI query
 ↓
AI interpretation
 ↓
criteria preview
 ↓
Search
 ↓
results
```

No profile PUT.

---

# FLOW E — SAVE DEFAULT

```text
AI query
 ↓
criteria preview
 ↓
Search
 ↓
user chooses:
"Salvează ca preferințe implicite"
 ↓
PUT existing profile endpoint
 ↓
Saved
```

---

# FLOW F — USER ALREADY HAS TENDER

```text
SEAP Home
 ↓
"Am deja un anunț"
 ↓
SCN/CN
 ↓
Resolve
 ↓
202?
 ↓
Poll
 ↓
Ready/Partial
 ↓
Tender Detail
```

---

# FLOW G — AI UNAVAILABLE

```text
AI Search
 ↓
availability/error
 ↓
"AI Search indisponibil momentan"
 ↓
Advanced Search
 ↓
Manual filters
 ↓
Results
```

Manual search remains fully functional.

---

# FLOW H — NO LOCAL RESULTS

```text
AI / Manual Search
 ↓
Local results = 0
 ↓
"Caută și în SEAP"
 ↓
Live SEAP import
 ↓
Local refresh
 ↓
Results / still 0
```

---

# FLOW I — COMPANY MISSING

```text
User finds tender
 ↓
Try Verified Company Fit
 ↓
No company
 ↓
"Adaugă firma"
 ↓
Company creation
 ↓
Return to tender
 ↓
Verified Fit
```

Target behavior should preserve the originating tender whenever practical.

---

# FLOW J — COMPANY EVIDENCE MISSING

```text
Tender requirement
 ↓
Evidence lookup
 ↓
Missing
 ↓
User uploads/adds evidence
 ↓
Evidence indexed
 ↓
Requirement re-evaluated
 ↓
Verified / Review
```

This is future architecture, not immediate implementation.

---

# FLOW K — TENDER CHANGES

Future:

```text
Tender update / clarification
 ↓
Requirement diff
 ↓
Affected requirements
 ↓
Affected evidence
 ↓
Affected bid sections
 ↓
Invalidate selectively
 ↓
Regenerate affected parts
```

This becomes a major moat later.
# PAGE 6 — Advanced / Manual Search

## Route

same:

`/seap/tenders`

## Purpose

Power-user mode.

Collapsed by default:

> **Filtre avansate**

## Existing controls

* CPV;
* județe;
* rază;
* perioadă;
* status where applicable.

Folosesc exact engine-ul existent.

## Behavior

Orice modificare:

```text
Manual filter
    ↓
SeapTenderFilter
    ↓
ListTendersAsync
```

Nu există al doilea search engine.

---

# PAGE 7 — Direct Hit

## Route

Inline:

`/seap/tenders`

Dedicated route:

`/seap/direct-hit`

Ambele trebuie să folosească același component/state machine.

## UI

> **Ai deja un anunț?**

> Lipește linkul SEAP sau introdu SCN/CN

[________]

> **Importă anunțul**

## Accepted input

* SCN
* CN
* ulterior URL SEAP

## State flow

```text
Initial
 ↓
Validating
 ↓
Resolving
 ↓
202 Processing
 ↓
Polling
 ↓
Ready / Partial
 ↓
Tender Detail
```

Retryable failure:

> **Reîncearcă**

Permanent:

> mesaj explicativ + return la search.

Auditul confirmă că actualele implementări diferă la 202 și trebuie consolidate într-un singur flow.

---

# PAGE 8 — Search Results

## Route

`/seap/tenders`

## Purpose

Să răspundă:

> „Ce oportunități merită deschise?”

## Existing card content

Păstrăm:

* titlu;
* autoritate;
* județ;
* categorie;
* CPV;
* valoare;
* deadline;
* status.

Auditul confirmă că acestea există deja.

## Potential low-cost additions

După validarea flow-ului de bază:

* procedure state;
* deadline urgency;
* document availability.

Nu introducem încă:

* opportunity score;
* Win Probability;
* AI recommendation.

---

# PAGE 8A — Zero Results

## Local zero

> Nu am găsit anunțuri care corespund criteriilor.

CTA:

> **Caută și în SEAP**

Secondary:

> Modifică filtrele

---

# PAGE 8B — Live SEAP Search

Existing behavior:

```text
current results stay visible
+
status
+
loading
```

Userul poate continua să navigheze.

La succes:

> **Au fost găsite X anunțuri noi.**

La failure:

> **Căutarea în SEAP nu a putut fi finalizată.**

> Reîncearcă.

Acest pattern există deja și trebuie păstrat.

---

# PAGE 9 — Tender Detail

## Route

`/seap/tenders/:id`

## Purpose

Să răspundă în ordine:

1. Ce este această licitație?
2. Este relevantă?
3. Ce cere?
4. Firma mea poate demonstra că îndeplinește cerințele?
5. Merită să pregătesc oferta?
6. Cum o pregătesc?

---

# PAGE 9A — Header

Show:

* title;
* authority;
* location;
* value;
* CPV;
* deadline;
* procedure state.

Acestea există deja.

---

# PAGE 9B — Tender Summary

Default tab should answer:

> **Ce este licitația?**

Include:

* concise summary;
* source-grounded facts;
* important deadlines;
* major requirements;
* document availability.

Nu facem încă „AI essay”.

---

# PAGE 9C — Qualification

## Current problem

Astăzi există tab-ul de calificare, dar Auto-Bid este CTA dominant înainte ca userul să treacă prin eligibility. Auditul identifică explicit acest lucru ca P10.

## Target

Qualification devine pas explicit:

> **Verifică dacă firma ta se califică**
# PAGE 10 — Verified Company Fit

Aceasta este **prima capabilitate nouă majoră și principalul diferențiator CompaSpot**.

## Entry

Din Tender Detail:

> **Verifică eligibilitatea firmei**

Dacă nu există firmă:

> **Adaugă firma pentru a verifica eligibilitatea**

→ `/account/company/new`

---

# PAGE 10A — Requirement List

Pentru fiecare requirement:

```text
Cerință:
Experiență similară ≥ X RON

Status:
✅ VERIFIED

Dovadă:
Contract ABC.pdf
pagina 17
```

sau:

```text
❌ MISSING
Nu am găsit o dovadă suficientă.
```

sau:

```text
⚠ NEEDS REVIEW
Există documente candidate,
dar informația nu poate fi confirmată sigur.
```

---

# PAGE 10B — Evidence Detail

Click pe requirement:

```text
Requirement
      ↓
Evidence
      ↓
Source document
      ↓
Page
      ↓
Validity
      ↓
Confidence
```

Target conceptual:

```text
Requirement
   ↕
Evidence
   ↕
Source
   ↕
Validity
   ↕
Confidence
```

Acesta este nucleul Evidence Graph.

---

# PAGE 10C — Company Completeness

La nivel de tender:

```text
VERIFIED

27 / 31 requirements

✅ 24 verified
⚠ 2 review
❌ 1 missing
```

Primary CTA:

> **Rezolvă lipsurile**

Secondary:

> **Continuă spre pregătirea ofertei**

---

# PAGE 11 — Company / Firm

## Routes

`/account/company/new`

`/account/company/:id`

## Purpose

Să captureze doar informația necesară pentru:

* identity;
* SEAP profile;
* qualification;
* evidence.

## Important change

Marketplace requirements devin condiționale.

Auditul arată că în prezent categoriile Marketplace și județele de livrare pot bloca chiar crearea firmei pentru SEAP.

### SEAP mode

Required:

* company identity;
* CUI / J-number;
* contact;
* address;
* county;
* SEAP niche/preferences where relevant.

Not required:

* Marketplace product categories;
* delivery counties.

---

# PAGE 12 — Company Vault / Evidence

Nu construim acum un nou Vault.

Folosim infrastructura existentă.

Purpose:

> „Ce dovezi despre compania mea avem deja?”

Documents:

* certificates;
* contracts;
* CVs;
* financial evidence;
* authorizations;
* equipment;
* other qualification evidence.

Tender Fit consumă acest Evidence Store.

---

# PAGE 13 — Bid Preparation

Acesta este următorul mare nivel.

După:

> Verified Company Fit

userul poate:

> **Pregătește oferta**

Va deveni ulterior:

```text
Tender
 ↓
Requirements
 ↓
Company Evidence
 ↓
Compliance Matrix
 ↓
Missing items
 ↓
Bid documents
 ↓
Draft offer
```

## NU îl implementăm acum.

Doar arhitectura îl rezervă.

---

# PAGE 14 — Bid Verification / Pre-flight

După Bid Preparation:

> **Este dosarul complet?**

Exemplu:

```text
42 requirements
39 satisfied
2 missing
1 unresolved

Documents:
18/18 present

Warnings:
⚠ Certificate expires before contract period
```

## NU implementăm acum.

Dar produsul este proiectat să ajungă aici.

---

# PAGE 15 — Submission Copilot

Future flow:

```text
Verified Bid
      ↓
Submission Pre-flight
      ↓
SEAP browser/session
      ↓
Fill fields
      ↓
Upload documents
      ↓
User reviews
      ↓
User signs
      ↓
User confirms submission
```

CompaSpot nu trebuie să preia controlul legal final.

## NU implementăm acum.

---

# 6. CROSS-PAGE UX CONSISTENCY

Every SEAP page must use the same vocabulary.

## Preferred terms

**Licitație / anunț SEAP**
**Firma mea**
**Cerință**
**Dovadă**
**Document sursă**
**Verificat**
**Lipsește**
**Necesită verificare**
**Pregătește oferta**
**Verifică dosarul**
**Depune**

Avoid Marketplace terms inside SEAP:

* cumpără;
* cerere;
* furnizor;
* ofertă de la furnizor;
* piață;
* oportunități Marketplace.

---

# 7. GLOBAL NAVIGATION

## SEAP mode

```text
Anunțuri SEAP
Cont
Deconectare
```

Admin remains according to authorization.

Marketplace items remain hidden.

Audit confirms that this rail is already close to target.

---

# 8. ACTIVE COMPANY MODEL

Current technical reality:

* one company per account enforced in UI;
* `CompanyMembership` already supports plurality;
* several SEAP surfaces currently use `companies[0]`.

For current MVP:

> continue with single-company semantics.

But architecture must not introduce more `companies[0]` usages.

Future abstraction:

```text
ActiveCompanyContext
```

which eventually resolves:

```text
User
 ↓
CompanyContext
 ↓
SEAP
 / Vault
 / Qualification
 / Marketplace
```

Do not introduce multi-company behavior now.

---

# 9. WHAT IS NEW VS WHAT ALREADY EXISTS

## Mostly existing

* authentication;
* registration;
* company entity;
* company membership;
* SEAP feed;
* manual search;
* AI Match backend;
* CPV normalization;
* county normalization;
* live SEAP import;
* Direct Hit;
* ingestion polling;
* tender detail;
* documents.

## Adapt existing

* registration copy;
* post-login routing;
* company registration requirements;
* AI Match frontend;
* Direct Hit frontend;
* feed layout;
* saved-search semantics;
* deep-link handling.

## New major capability

> **Verified Company Fit**

This is the first substantial new product surface.

## Later

* Bid Pack;
* Compliance Pre-flight;
* Submission Copilot;
* Change-aware bidding;
* Win Probability.

---

# 10. IMPLEMENTATION PHASES

## Phase 1 — Entry Experience

1. Registration copy.
2. Login redirect.
3. returnUrl/deep-link.
4. Company onboarding decoupling from Marketplace.

Goal:

> **New user can reach SEAP cleanly and search without Marketplace baggage.**

---

## Phase 2 — Discovery Consolidation

1. Embed AI Search.
2. AI Search visible without company.
3. AI → ephemeral search.
4. Explicit save-as-default.
5. URL-shareable criteria.
6. Direct Hit consolidation.

Goal:

> **SEAP discovery is one coherent experience.**

---

## Phase 3 — Tender Decision

1. Tender cards decision facts.
2. Tender detail ordering.
3. Qualification checkpoint.

Goal:

> **User can understand the tender before generating an offer.**

---

## Phase 4 — Verified Company Fit

1. Requirement extraction.
2. Requirement normalization.
3. Company Evidence retrieval.
4. Evidence citation.
5. Status:

   * Verified
   * Missing
   * Needs Review.
6. Completeness.

Goal:

> **CompaSpot tells the company what it can actually prove.**

This is the first major monetization/differentiation phase.

---

## Phase 5 — Bid Preparation

1. Compliance matrix.
2. Missing evidence.
3. Document checklist.
4. Proposal generation.
5. Bid package.

Goal:

> **Tender → submission-ready package.**

---

## Phase 6 — Submission

1. Submission pre-flight.
2. SEAP browser/session integration.
3. upload assistance.
4. user sign/confirm.

Goal:

> **Prepared → Submitted.**

---

## Phase 7 — Intelligence / Moat

1. Change-aware bidding.
2. historical outcome data.
3. Win Probability.
4. Expected Value.
5. Bid/No-Bid optimization.

Goal:

> **Should we participate, and what is the expected economic return?**

---

# 11. WHAT WE ARE NOT BUILDING NOW

Explicitly out of current scope:

* recommendation engine;
* opportunity scoring;
* Win Probability;
* alerts;
* watchlists;
* named saved searches;
* semantic/vector tender search;
* TED expansion;
* Marketplace-SEAP integration;
* supplier/subcontractor matching;
* new Company Vault architecture;
* Bid Pack;
* Submission Copilot;
* analytics dashboard;
* payment/pricing redesign.

These remain downstream capabilities.

---

# 12. FIRST IMPLEMENTATION BOUNDARY

The first implementation work should cover ONLY:

### Commit 1

**Registration / Login / Deep-link semantics**

### Commit 2

**SEAP company on-ramp**

### Commit 3

**Embedded AI Search**

### Commit 4

**Search vs Saved Default**

### Commit 5

**Direct Hit consolidation**

Do not begin Verified Company Fit in the same implementation batch.

Do not redesign Tender Detail at the same time.

Do not touch Marketplace internals except where the SEAP mode boundary requires it.

---

# 13. DEFINITION OF DONE FOR PHASE 1–2

A new user should be able to perform this entire flow:

```text
Landing
 ↓
Register
 ↓
Login
 ↓
SEAP
 ↓
"Spune-mi ce licitații cauți"
 ↓
Describe
 ↓
Clarification
 ↓
Criteria
 ↓
Search
 ↓
Results
 ↓
Tender Detail
```

without:

* Marketplace terminology;
* Marketplace category setup;
* Marketplace dashboard;
* company creation;
* manual CPV setup.

A returning user should be able to:

```text
Login
 ↓
SEAP
 ↓
Saved defaults
 ↓
AI/manual refinement
 ↓
Results
```

A user with an existing notice should be able to:

```text
SEAP
 ↓
SCN/CN
 ↓
Resolve
 ↓
Poll
 ↓
Detail
```

without divergent Direct Hit behavior.

---

# 14. THE PRODUCT ARCHITECTURE IN ONE DIAGRAM

```text
                    COMPASPOT
                        │
               ┌────────┴────────┐
               │                 │
             SEAP            Marketplace
          current core       future/secondary
               │
               ▼
        ┌───────────────┐
        │   DISCOVERY   │
        └───────┬───────┘
                │
       ┌────────┼─────────┐
       │        │         │
       ▼        ▼         ▼
     AI       Manual    Direct Hit
   Search     Search
       │        │         │
       └────────┼─────────┘
                ▼
          Tender Results
                │
                ▼
          Tender Detail
                │
       ┌────────┼──────────────┐
       ▼        ▼              ▼
   Understand Qualification Documents
                 │
                 ▼
       ┌────────────────────┐
       │ VERIFIED COMPANY   │
       │       FIT          │
       └─────────┬──────────┘
                 │
                 ▼
          Bid Preparation
                 │
                 ▼
          Compliance Check
                 │
                 ▼
          Submission Copilot
                 │
                 ▼
             SUBMITTED

       Company Evidence Graph
       sits underneath qualification,
       preparation and verification.
```

---

# 15. MOST IMPORTANT PRODUCT DECISION

The architecture is deliberately **not**:

> Search → AI summary → Generate offer.

It is:

> **Search → Understand → Prove eligibility → Prepare → Verify → Submit.**

The new value layer is the transition:

> **Tender Requirement → Company Evidence → Verified status**

That is where CompaSpot stops being another tender-analysis UI and starts becoming an actual **bid execution system**.

---

# 16. IMMEDIATE NEXT DOCUMENT

Before Cline receives any implementation task, each implementation phase must get its own:

### Feature Execution Contract

containing:

* current code audit;
* exact affected files;
* page layouts;
* component hierarchy;
* user flows;
* all states;
* edge cases;
* business rules;
* API changes;
* persistence;
* tests;
* non-goals;
* commit boundaries.

No feature is passed to Cline based solely on a prose feature description.
