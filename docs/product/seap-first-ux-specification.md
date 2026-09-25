# COMPASPOT — SEAP-FIRST

# PRODUCT ARCHITECTURE + DETAILED SCREEN UX SPECIFICATION

> Status: **binding UX contract**. The implementation must NOT infer missing UI or UX behavior.
> When a behavior is not specified here: STOP and report `PRODUCT DECISION REQUIRED`.

## 0. PURPOSE

This document is the product and UX contract for the next SEAP-first iteration of CompaSpot.

It is intentionally much more detailed than an architecture document.

The implementation must NOT infer missing UI or UX behavior.

For every screen below, the specification defines:

* page purpose;
* information hierarchy;
* exact section ordering;
* primary and secondary actions;
* controls;
* navigation;
* loading;
* empty;
* error;
* retry;
* disabled;
* processing;
* success;
* validation;
* contextual states;
* responsive behavior;
* what happens when the user leaves and returns;
* what must NOT appear;
* what existing functionality must be reused.

The implementation MUST preserve the existing visual language and design system.

Do not invent a new visual identity.

Do not redesign unrelated Marketplace functionality.

---

# 1. PRODUCT PRINCIPLE

The SEAP product journey is:

> DISCOVER → UNDERSTAND → QUALIFY → PREPARE → VERIFY → SUBMIT

The first implementation only needs to complete:

> DISCOVER → UNDERSTAND

and begin:

> QUALIFY

The first major differentiating capability after Discovery is:

> VERIFIED COMPANY FIT

The product is NOT:

> Search → AI summary → Generate offer

The product is:

> Find the right tender → understand its requirements → verify what the company can actually prove.

---

# 2. GLOBAL APPLICATION SHELL

## 2.1 SEAP-mode shell

When Marketplace is disabled:

### Left navigation

Desktop:

1. **Anunțuri SEAP**
2. **Cont**

Admin users additionally see existing admin navigation.

Bottom:

* user/account area;
* Deconectare.

Do NOT show:

* Acasă Marketplace;
* Cereri;
* Oferte;
* Piața Live;
* Furnizori;
* Oportunități;
* buyer/supplier navigation;
* Marketplace notifications.

The current rail is already close to this structure and should be reused.

---

## 2.2 Header

The SEAP mode header must visually establish:

**CompaSpot**

and the active product context:

**Achiziții publice / SEAP**

Do not use Marketplace-oriented language in the SEAP primary journey.

---

## 2.3 Common page container

Every authenticated SEAP page should follow the same visual hierarchy:

```text
Global shell
│
├── Page header
│   ├── eyebrow / context
│   ├── title
│   └── supporting text
│
├── Primary content
│
└── Secondary/contextual actions
```

Use existing spacing, typography, buttons, cards, colors and responsive conventions.

Do NOT introduce arbitrary new spacing/color systems.

---

# 3. PAGE 1 — PUBLIC LANDING

## Route

`/`

## Purpose

Explain immediately:

> CompaSpot helps Romanian companies discover and prepare public procurement opportunities.

The landing page in SEAP mode is already SEAP-oriented.

---

## 3.1 Desktop layout

### Header

Left:

**CompaSpot**

Right:

* Termeni
* Autentificare

Primary header CTA:

**Începe acum**

---

### Hero

Left side:

Eyebrow:

**ACHIZIȚII PUBLICE**

H1:

> Găsește licitațiile SEAP potrivite pentru firma ta.

Supporting paragraph:

> Descrie ce cauți, iar CompaSpot te ajută să găsești și să înțelegi oportunitățile relevante.

Primary CTA:

**Începe acum**

Secondary:

**Autentificare**

---

### Hero visual

Do NOT build a generic decorative illustration if an existing product visual/system can be reused.

Prefer an actual product preview / tender search visual if already available.

---

### Below hero

Three concise capability blocks:

1. **Descoperă**

   > Caută licitații folosind limbaj natural sau filtre avansate.

2. **Înțelege**

   > Vezi cerințele, documentele și condițiile importante.

3. **Verifică**

   > Compară cerințele cu dovezile firmei tale.

Do NOT promise Submission Copilot or Win Probability yet.

---

### Footer

Existing legal footer.

No Marketplace CTA.

---

## 3.2 Mobile

Order:

1. logo/header;
2. hero title;
3. description;
4. CTA;
5. secondary login;
6. three capabilities stacked.

No horizontal overflow.

---

# 4. PAGE 2 — REGISTRATION

## Route

`/register`

## Purpose

Create the minimum account needed to access CompaSpot.

---

## 4.1 Layout

Desktop:

Centered authentication card.

Above card:

**Creează-ți contul**

Supporting:

> Poți începe să cauți licitații SEAP imediat. Firma se adaugă atunci când vrei să verifici eligibilitatea sau să ofertezi.

---

## 4.2 Form

Fields:

### Email

Label:

`E-mail`

Placeholder:

`nume@firma.ro`

### Password

Label:

`Parolă`

Show/hide password control.

Supporting password requirements only if already exposed by Identity configuration.

---

## 4.3 Primary CTA

**Creează cont**

While submitting:

**Se creează contul…**

Button disabled.

Double submit prevented.

---

## 4.4 Secondary actions

Below form:

> Ai deja cont?

**Autentificare**

---

## 4.5 Error states

### Invalid field

Show error directly below affected field.

### Duplicate email

Display user-friendly message:

> Există deja un cont asociat acestei adrese de e-mail.

CTA:

**Autentificare**

### Server validation

Show an error block above/below form.

### Network error

> Nu am putut crea contul. Verifică conexiunea și încearcă din nou.

Button remains available.

### 429

Display explicit rate-limit message.

Do not expose raw HTTP error.

---

## 4.6 Success state

Do NOT leave the form visible as though submission is still possible.

Replace/lock form with success state:

### Cont creat

> Contul tău a fost creat. Autentifică-te pentru a continua.

Primary:

**Autentificare**

---

## 4.7 Explicit non-goals

Registration MUST NOT ask for:

* Buyer/Supplier role;
* company;
* CUI;
* Marketplace categories;
* delivery counties;
* products;
* RFQ preferences.

---

# 5. PAGE 3 — SIGN IN

## Route

`/sign-in`

## Purpose

Authentication and correct return to the user's intended destination.

---

## 5.1 Layout

Same authentication card as Registration.

Title:

**Autentificare**

Fields:

* E-mail
* Parolă

Actions:

**Autentificare**

**Ai uitat parola?**

**Creează un cont**

---

## 5.2 Loading

Button:

**Se autentifică…**

Disable both submit and duplicate interaction.

---

## 5.3 Error states

Invalid credentials:

> E-mailul sau parola nu sunt corecte.

Network:

> Autentificarea nu a putut fi finalizată.

Do not reveal whether an account exists.

---

## 5.4 Redirect rules

### SEAP mode

No intermediate dashboard.

```text
login
 ↓
/seap/tenders
```

### Marketplace mode

Existing:

```text
login
 ↓
/dashboard
```

---

## 5.5 Deep link

Anonymous user opens:

`/seap/tenders/{id}`

Redirect:

`/sign-in?returnUrl=/seap/tenders/{id}`

After successful login:

return to original URL.

Do not drop the tender.

---

# 6. PAGE 4 — SEAP HOME / DISCOVERY

## Route

`/seap/tenders`

This is the authenticated SEAP home.

---

# 6.1 PAGE ANATOMY

Desktop:

```text
┌──────────────────────────────────────────────────────┐
│ Breadcrumb / context                                 │
│                                                      │
│ Achiziții publice                                   │
│ Anunțuri SEAP                                       │
│ Găsește licitațiile relevante pentru firma ta.     │
│                                                      │
│ ┌──────────────────────────────────────────────────┐ │
│ │ AI SEARCH                                        │ │
│ │ Ce licitații cauți?                              │ │
│ │                                                  │ │
│ │ [ descrie ce te interesează...                ] │ │
│ │                                                  │ │
│ │ [ Caută cu AI ]                                  │ │
│ │ ──────────────────────────────────────────────── │ │
│ │ Coduri CPV / Județe        (the only editor)     │ │
│ │ Perioadă [ Anul curent ]   [ Caută în SEAP ]     │ │
│ └──────────────────────────────────────────────────┘ │
│                                                      │
│ DIRECT HIT                                           │
│ Am deja un anunț — SCN / CN      [ Deschide anunțul ]│
│                                                      │
│ REZULTATE                                            │
│ Active criteria / results                            │
│                                                      │
│ Tender cards                                         │
└──────────────────────────────────────────────────────┘
```

The actual implementation must adapt this hierarchy to the existing component/layout system, but MUST preserve this conceptual ordering.

There is **no separate manual filter block** on this page. The criteria editor (CPV prefixes + counties) and the
on-demand „Caută în SEAP” control (with its „Perioadă” selector, current year by default) live INSIDE the AI panel —
they are rendered exactly once, so the same criteria are never edited twice on one screen. The company's
`MarketRadiusKm` is deliberately NOT part of the SEAP surface: the radius belongs to the marketplace, and a county
criterion already expresses location here.

---

# 6.2 PAGE HEADER

Eyebrow:

**ACHIZIȚII PUBLICE**

Title:

**Anunțuri SEAP**

Supporting copy:

> Găsește licitații relevante pentru activitatea firmei tale.

Do not start the page with "Filtre avansate".

---

# 6.3 FIRST-RUN USER WITHOUT COMPANY

Show a compact contextual panel below the page header and above AI Search:

### Cum începi

**1. Spune ce licitații cauți**
Descrie produsele, serviciile sau lucrările care te interesează.

**2. Verifică oportunitățile**
Vezi cerințele și documentele publicate.

**3. Adaugă firma când vrei să verifici eligibilitatea**
Nu este necesar pentru simpla căutare.

Button:

**Am înțeles**

Dismissible.

Do NOT make this a wizard.

Do NOT block the search.

---

# 7. PAGE 5 — AI SEARCH PANEL

## Location

Embedded at top of `/seap/tenders`.

## Existing backend

Reuse completely.

Do NOT create second AI search backend.

---

## 7.1 Initial state

Title:

**Ce licitații cauți?**

Supporting:

> Descrie în cuvintele tale ce vrei să găsești. Poți menționa domeniul, zona, valoarea sau alte criterii importante.

Textarea:

Placeholder:

> Ex.: Lucrări de renovare și eficientizare energetică în Moldova, peste 500.000 lei.

Primary:

**Caută cu AI**

---

## 7.2 Input state

Textarea:

* minimum existing length;
* visible character limit if existing;
* clear action if text exists.

Primary CTA enabled only when valid.

Do not send incomplete requests.

---

# 7.3 AI interpreting

Replace/augment button state:

**Analizez cerințele…**

Show subtle progress indicator.

Do not show fake percentages.

Do not imply that the tender search itself is already running unless it actually is.

---

# 7.4 Clarification state

Layout:

```text
Ce ai descris
[ original description ]

Întrebare
[ clarification question ]

[ răspuns... ]

[ Continuă ]
```

The system may ask one clarification at a time.

History remains visible.

User must be able to understand what question is being asked.

---

# 7.5 Criteria preview

When interpretation is complete:

Heading:

**Am înțeles că te interesează:**

Chips:

* CPV / categorie;
* județe.

(No radius chip: the SEAP surface has no interest-radius criterion — that setting belongs to the marketplace.)

The same preview doubles as the criteria editor: `Adaugă cod CPV` / `Adaugă județ` edit the criteria the search will
run with, and it is the ONLY criteria editor on the page.

Supporting AI explanation:

> Am identificat aceste criterii din descrierea ta.

Actions:

Primary:

**Caută licitații**

Secondary:

**Modifică**

If company exists:

Tertiary:

**Salvează ca preferințe implicite**

Do NOT automatically save.

Below the criteria, in the same panel, the on-demand import control:

**Perioadă** → *Anul curent (YYYY)* (default) / *Tot istoricul* + **Caută în SEAP**

It searches the active criteria on the live SEAP platform and adds what it finds to the results. It is a secondary
control here („Caută licitații” stays the primary action of this state), and it is the same control the manual
fallback uses.

---

# 7.6 AI result invalid / empty

If AI cannot extract useful criteria:

Message:

> Nu am reușit să identific suficiente criterii pentru această căutare.

Suggestions:

> Încearcă să precizezi domeniul, produsul/serviciul sau zona — sau adaugă direct codurile CPV și județele mai jos.

Action:

**Încearcă din nou**

The criteria editor and the „Perioadă” + „Caută în SEAP” control are displayed right below (there is no separate
„Filtre avansate” block to open, and no shortcut to one).

---

# 7.7 AI unavailable

Do not leave the user blocked.

Display:

> Asistentul de potrivire este indisponibil momentan.

> Caută manual: adaugă codurile CPV și județele, alege perioada, apoi rulează căutarea în SEAP. Rezultatele afișate nu se pierd.

The panel then shows, in the SAME surfaces as the preview state:

* the criteria editor (`Coduri CPV` + `Adaugă cod CPV`, `Județe` + `Adaugă județ`), pre-filled with the criteria the
  page already has active (the company's saved preferences), so what is displayed is what will be searched; the seed
  waits until the page has finished resolving them, so the panel never shows „no filters” while the feed below is
  filtered by those very preferences (and a click can never search with, or overwrite them with, nothing);
* **Perioadă** + **Caută în SEAP** (primary control of this state, current year by default).

Secondary:

**Încearcă din nou**

Manual search remains usable — never a dead end and never a second filter block.

# 8. PAGE 6 — ADVANCED SEARCH

## Location

Inside the AI panel of the same `/seap/tenders` page. There is **no separate collapsed filter block** any more: the
manual path is the panel's own criteria editor, displayed when the AI is unavailable (and reused by the preview).

Header (AI unavailable):

**Asistentul de potrivire este indisponibil momentan.**

Supporting:

> Caută manual: adaugă codurile CPV și județele, alege perioada, apoi rulează căutarea în SEAP.

---

## 8.1 Filter groups

### Domeniu

CPV chips/input.

### Locație

Counties chips/select.

### Perioadă

**Anul curent (YYYY)** (default) / **Tot istoricul** — controls the on-demand „Caută în SEAP” publication window.

### Status

Only statuses actually supported by backend.

### Razã

NOT part of this page. The company's interest radius is a marketplace setting (`Cont → Firma`, visible while the
marketplace flag is on) and is not applied to SEAP results; the `Județe` criterion expresses location.

---

## 8.2 Filter interaction

Changing filter updates result list using existing search engine.

The criteria reach the feed through ONE explicit action: **Caută în SEAP** (live import) — editing the chips alone
does not re-query. No separate search implementation.

---

## 8.3 Saved defaults

Existing company defaults are visually separate from current search.

If current filters differ from defaults:

Show:

> Modificări față de preferințele firmei

Action:

**Salvează ca preferințe implicite**

After success:

**Preferințe salvate**

Do not silently save — and there is exactly ONE save affordance: the panel's „Salvează ca preferințe implicite”
(the former „Salvează filtrele” button was a duplicate and was removed).

---

# 9. PAGE 7 — DIRECT HIT

## Location

Inside `/seap/tenders`.

Composition (directive §15): the inline lookup is the ONE affordance for a notice number — it renders as a labelled
secondary section with a secondary button, directly below the AI panel. The header link „Ai numărul anunțului?” was
removed (it duplicated this control) and the standalone `/seap/direct-hit` route has no in-app entry point any more;
its consolidation is Group 5's decision.

Suggested hierarchy:

```text
Am deja un anunț?
Lipește linkul SEAP sau introdu SCN/CN.

[ __________________________ ]

[ Importă anunțul ]
```

This is secondary to AI Search.

---

## 9.1 Validation

Invalid:

> Introdu un număr SCN/CN valid.

Do not send request.

---

## 9.2 Resolving

Button:

**Se verifică anunțul…**

Disable duplicate action.

---

## 9.3 Processing

If backend returns 202:

```text
Anunțul a fost găsit.

Documentele sunt pregătite în fundal.
```

Show:

**Procesare în curs**

Do not make user manually guess when to retry.

Poll according to existing Retry-After/backoff behavior.

---

## 9.4 Ready

Navigate automatically to:

`/seap/tenders/:id`

---

## 9.5 Partial

Navigate to detail with:

> **Anunțul este disponibil, dar unele documente nu au putut fi pregătite încă.**

User can continue.

---

## 9.6 Retryable failure

Message +:

**Reîncearcă**

---

## 9.7 Permanent failure

Explain actual reason:

* announcement unavailable;
* no published documents;
* no readable documents.

Provide:

**Înapoi la căutare**
# 10. PAGE 8 — RESULTS

Same `/seap/tenders`.

---

## 10.1 Result header

Example:

> **23 licitații găsite**

Below:

Active criteria chips.

Actions:

**Modifică filtrele**

**Caută din nou**

---

## 10.2 Tender card

Every card must have:

### Header

Tender title.

### Buyer line

Authority + county.

### Category

Category + CPV.

### Value

Estimated value.

### Deadline

Absolute date.

Additionally, visually distinguish urgent deadlines.

Do not rely only on color.

### Status

Current procedure state.

### Document signal

When reliable backend information exists:

* documents available;
* partial;
* unavailable.

### Primary interaction

Entire card or explicit:

**Vezi licitația**

Do not create multiple competing primary CTAs.

---

## 10.3 Hover/keyboard

Desktop:

* card focus state;
* clear keyboard navigation;
* no hidden functionality that exists only on hover.

---

# 11. PAGE 9 — RESULTS LOADING / ERROR / EMPTY

## Loading

Show existing skeleton card pattern.

Do not replace entire page with spinner.

---

## Zero results

Heading:

**Nu am găsit licitații care corespund criteriilor.**

Show active criteria.

Primary:

**Caută în SEAP**

Secondary:

**Modifică filtrele**

(„Modifică filtrele” scrolls back to the AI panel — the only place criteria are edited; there is no hidden filter
block to reveal.)

---

## Live search

Keep previous results visible.

Show non-blocking status:

> Căutăm anunțuri noi în SEAP…

Do not blank the page.

---

## Live search failure

Show warning:

> Nu am putut actualiza rezultatele din SEAP.

Keep current results.

Action:

**Reîncearcă**

---

# 12. PAGE 10 — TENDER DETAIL

## Route

`/seap/tenders/:id`

---

# 12.1 Header

Top section:

### Title

Tender title.

### Buyer

Authority.

### Metadata row

* county;
* category;
* CPV;
* publication;
* deadline;
* estimated value;
* procedure state.

Primary navigation:

Back to search/results.

---

## 12.2 Primary product hierarchy

The detail page MUST answer these questions in order:

1. Ce este?
2. Ce cere?
3. Ce documente există?
4. Firma mea poate demonstra cerințele?
5. Merită să pregătesc oferta?
6. Cum o pregătesc?

Do not put Auto-Bid first as if the user already decided to participate.

---

## 12.3 Default tab

Current tabs may be preserved, but the visual hierarchy should become:

1. **Sinteză**
2. **Condiții de calificare**
3. **Detalii achiziție**
4. **Documente originale**
5. **Istoric ofertă** only when relevant.

---

## 12.4 Summary panel

Show:

### Pe scurt

* procurement type;
* estimated value;
* deadline;
* procedure state;
* major requirements;
* important documents.

Use source-grounded information only.

If document analysis has not been performed:

explicitly say:

> Informațiile de mai jos provin din datele publicate ale anunțului; unele condiții pot necesita verificarea documentelor.

Never infer that a condition is absent merely because it has not yet been extracted.
# 13. PAGE 11 — QUALIFICATION

## Purpose

This becomes the bridge to the core differentiator.

Heading:

**Condiții de calificare**

Supporting:

> Verifică ce trebuie să demonstrezi pentru a participa.

---

## 13.1 Requirement groups

Group by functional domain:

* financial;
* technical;
* professional;
* certificates;
* personnel;
* equipment;
* experience;
* guarantees;
* other.

Only groups actually found should render.

---

## 13.2 Each requirement

Card/row:

```text
Requirement
Description

Status
[Not checked / Candidate / Verified / Missing / Review]

Evidence
if available

Source
document + page
```

At this stage, if Verified Company Fit is not implemented yet, use:

> **Verifică față de firma ta**

as CTA.

Do not fake statuses.

---

# 14. PAGE 12 — DOCUMENTS

## Tab

**Documente originale**

The current document table is reused.

Each row:

* document name;
* functional group;
* availability;
* processing status;
* download action.

---

## States

### No documents yet

> Documentele publicate nu sunt încă disponibile local.

Action:

**Încarcă documentele publicate**

or the existing refresh mechanism.

### Partial dossier

Warning:

> Dosarul este parțial. Unele documente nu au putut fi pregătite.

Show exactly what is missing if known.

### Per-file failure

Show user-friendly explanation and retry where supported.

---

# 15. PAGE 13 — VERIFIED COMPANY FIT

This is the first major new product page/experience.

It may initially live inside Tender Detail rather than a standalone route.

---

## 15.1 Entry

Primary CTA from Qualification:

**Verifică eligibilitatea firmei**

---

## 15.2 If no company

Modal/banner/page transition:

> Pentru a verifica eligibilitatea, trebuie să adaugi firma.

Primary:

**Adaugă firma**

Secondary:

**Înapoi la licitație**

After creation:

Return automatically to the originating tender.

---

# 16. PAGE 14 — COMPANY CREATION

## Route

`/account/company/new`

This page MUST work in SEAP mode without Marketplace dependencies.

---

## 16.1 Layout

Title:

**Adaugă firma**

Supporting:

> Datele firmei sunt folosite pentru verificarea eligibilității și pregătirea ofertelor.

---

## 16.2 Sections

### Section 1 — Identitate

* denumire;
* CUI/J-number;
* address;
* city;
* county;
* country.

### Section 2 — Contact

* person;
* email;
* phone.

### Section 3 — SEAP profile

Only SEAP-relevant fields required for current product.

### Section 4 — Marketplace

Do NOT show in SEAP-only mode.

In Marketplace-enabled mode they may remain conditional.

---

## 16.3 Validation

Each field has inline validation.

Submit:

**Salvează firma**

Submitting:

**Se salvează…**

---

## 16.4 Save failure

Keep entered values.

Show error summary.

Allow retry.

Do not send user back to previous page.

---

## 16.5 Success

Message:

> Firma a fost adăugată.

If originated from Tender Fit:

Primary:

**Verifică eligibilitatea**

Return to originating tender.

Otherwise:

**Vezi anunțurile SEAP**

# 17. PAGE 15 — COMPANY DETAILS

## Route

`/account/company/:id`

SEAP mode should present company information in a neutral/SEAP-oriented manner.

---

## Sections

### Firma

Identity/contact.

### Profil SEAP

* CPV preferences;
* counties;
* radius/default search preferences.

### Documente / Dovezi

Entry point to existing Company Vault.

### Qualification context

Existing relevant information.

Do NOT show Marketplace-only links when Marketplace flag is off.

---

# 18. PAGE 16 — ACCOUNT

## Route

`/account`

Must stop sounding like a Marketplace buyer account.

Title:

**Cont**

Sections:

### Date personale

User information.

### Firma

Represented company.

### Securitate

Password / account.

### Activitate

Only show relevant metrics.

Marketplace-specific activity such as:

> cereri publicate / oferte trimise

should not dominate the page in SEAP mode.

---

# 19. PAGE 17 — VERIFIED FIT RESULT

When the qualification engine becomes available:

Top summary:

```text
Eligibilitate

27 / 31 cerințe verificate
```

Breakdown:

### Verified

24

### Needs review

2

### Missing

1

Primary:

**Rezolvă lipsurile**

Secondary:

**Pregătește oferta**

---

## Requirement detail

Click requirement:

```text
CERINȚĂ
↓
STATUS
↓
EVIDENCE
↓
DOCUMENT SURSĂ
↓
PAGINĂ
↓
VALIDITY
↓
CONFIDENCE
```

This is where the Evidence Graph becomes visible to the user.

---

# 20. FUTURE PAGE — BID PREPARATION

Not part of current implementation, but target architecture.

Route can later be:

`/seap/tenders/:id/bid`

Main layout:

```text
Tender
│
├── Compliance
├── Company Evidence
├── Required Documents
├── Proposal
├── Financial
└── Final Review
```

Do not implement now.

---

# 21. FUTURE PAGE — SUBMISSION PRE-FLIGHT

Target:

```text
Submission readiness

Requirements       42/42
Documents          18/18
Required fields    100%
Warnings            2
Errors              0
```

Primary:

**Continuă la depunere**

Do not implement now.

---

# 22. FUTURE — SUBMISSION COPILOT

Target flow:

```text
Ready Bid
 ↓
Open authenticated SEAP workflow
 ↓
Populate fields
 ↓
Upload documents
 ↓
Show every populated/uploaded item
 ↓
User reviews
 ↓
User signs
 ↓
User explicitly confirms submission
```

Never silently submit.

Not current implementation scope.
# 23. FLOW 1 — NEW USER

```text
Landing
 ↓
Register
 ↓
Success
 ↓
Sign In
 ↓
SEAP Home
 ↓
First-run hint
 ↓
AI Search
 ↓
Clarification if necessary
 ↓
Criteria preview
 ↓
Search
 ↓
Results
 ↓
Tender Detail
```

No company required.

---

# 24. FLOW 2 — NEW USER → COMPANY FIT

```text
Search
 ↓
Tender
 ↓
Qualification
 ↓
Verify company eligibility
 ↓
No company
 ↓
Add company
 ↓
Save
 ↓
Return to tender
 ↓
Verified Company Fit
```

The original tender must not be lost.

---

# 25. FLOW 3 — RETURNING USER

```text
Login
 ↓
SEAP Home
 ↓
Saved defaults applied
 ↓
AI or manual refinement
 ↓
Results
 ↓
Tender
```

Search refinement must not overwrite defaults automatically.

---

# 26. FLOW 4 — AI SEARCH

```text
Initial
 ↓
User description
 ↓
AI interpretation
 ↓
Clarification?
 ├── yes → question → answer → interpretation
 └── no
 ↓
Criteria preview
 ↓
User edits?
 ├── yes → modify criteria
 └── no
 ↓
Caută
 ↓
Results
```

---

# 27. FLOW 5 — SEARCH WITHOUT SAVING

```text
AI criteria
 ↓
Caută
 ↓
Results
```

No profile update.

---

# 28. FLOW 6 — SAVE DEFAULT

```text
AI criteria
 ↓
User chooses "Salvează ca preferințe implicite"
 ↓
PUT existing profile
 ↓
Success
 ↓
Saved state shown
```

Never happen automatically.

---

# 29. FLOW 7 — MANUAL SEARCH

```text
AI panel — criteria editor (shown when the AI is unavailable, reused by the preview)
 ↓
Edit CPV / counties
 ↓
Caută în SEAP (one explicit action — editing alone does not re-query)
 ↓
Same SearchCriteria
 ↓
Same backend
 ↓
Results
```

No alternate search pipeline.

---

# 30. FLOW 8 — DIRECT HIT

```text
SCN/CN
 ↓
Validation
 ↓
Resolve
 ├── 200 → Detail
 ├── 202 → Poll
 │          ↓
 │        Ready/Partial → Detail
 ├── 404 → error
 └── 502/transient → Retry
```
# 31. FLOW 9 — NO LOCAL RESULTS

```text
Search
 ↓
0 local
 ↓
Zero-state
 ↓
Caută în SEAP
 ↓
Live import
 ↓
Refresh local results
```

Previous results remain visible during the live operation where applicable.

---

# 32. FLOW 10 — AI UNAVAILABLE

```text
AI Search
 ↓
Unavailable
 ↓
Explanation + criteria editor (same panel, pre-filled with the active criteria)
 ↓
Perioadă + Caută în SEAP
 ↓
Manual search
```

The user is never trapped and never sent to a second filter block.

---

# 33. FLOW 11 — DOCUMENT PROCESSING

```text
Tender
 ↓
Documents requested
 ↓
Processing
 ↓
Ready / Partial / Failed
```

Always show what is happening.

Never show a generic spinner without context.

---

# 34. FLOW 12 — TENDER → VERIFIED EVIDENCE

Future:

```text
Requirement
 ↓
Search company evidence
 ↓
Candidate evidence
 ↓
Validate
 ├── Verified
 ├── Needs Review
 └── Missing
```

User must be able to inspect the source.
# 35. UNIVERSAL UI STATE RULE

Every interactive feature must explicitly implement or consciously reject:

1. initial;
2. loading;
3. success;
4. empty;
5. validation error;
6. server error;
7. network error;
8. retry;
9. disabled;
10. processing;
11. partial;
12. stale;
13. duplicate action;
14. browser refresh;
15. navigation away;
16. back navigation;
17. deep-link;
18. unauthorized;
19. unavailable feature.

A feature is NOT considered specified if only the happy path is defined.

---

# 36. RESPONSIVE BEHAVIOR

Desktop is the primary design reference because the existing application is desktop-first.

Mobile:

* no horizontal scrolling;
* cards stack;
* secondary controls collapse;
* advanced filters use a drawer/sheet;
* AI Search remains primary;
* Direct Hit remains accessible;
* tables become stacked rows/cards where necessary;
* important actions remain reachable without scrolling to the page bottom.

Do not introduce a completely different mobile information architecture.

---

# 37. COPY RULES

Use Romanian throughout the user-facing SEAP experience.

Prefer:

* Licitație
* Anunț SEAP
* Cerință
* Dovadă
* Document
* Firma mea
* Eligibilitate
* Verificat
* Lipsește
* Necesită verificare
* Pregătește oferta
* Verifică dosarul
* Depune

Avoid Marketplace terminology:

* Cerere
* Furnizor
* Cumpărător
* Piață
* Oferte de la furnizori
* Oportunități Marketplace

unless the user is actually inside Marketplace.

---

# 38. WHAT MUST NOT BE IMPLEMENTED BY ASSUMPTION

Do not add:

* recommendations;
* opportunity scoring;
* Win Probability;
* alerts;
* watchlists;
* named saved searches;
* semantic/vector tender search;
* TED expansion;
* Marketplace-SEAP matching;
* supplier matching;
* new Company Vault architecture;
* Bid Pack;
* Submission Copilot;
* analytics dashboards;
* pricing/payment redesign.

These are future product layers.
# 39. EXISTING FUNCTIONALITY TO REUSE

Must reuse unless a concrete technical reason is documented:

* authentication;
* registration;
* company model;
* CompanyMembership;
* SupplierProfile;
* SEAP Tender Match backend;
* OpenAI Responses transport;
* CPV normalization;
* county normalization;
* tender filter model;
* local tender query;
* live SEAP import;
* Tender cards;
* Direct Hit resolve;
* ingestion polling;
* tender detail;
* existing loading/error/skeleton patterns.

Do NOT create parallel versions.

---

# 40. IMPLEMENTATION ORDER

## Sprint/Commit Group 1 — Entry

1. Registration copy.
2. Login redirect.
3. returnUrl.
4. account/company copy.

---

## Sprint/Commit Group 2 — Company on-ramp

1. Remove Marketplace requirements from SEAP-only company creation.
2. Keep Marketplace requirements behind Marketplace flag.
3. Preserve company persistence.
4. Preserve existing validation.

---

## Sprint/Commit Group 3 — AI Search

1. Extract conversation UI into reusable embedded component.
2. Embed in `/seap/tenders`.
3. The standalone `/seap/match` route was **removed**: the embedded panel on `/seap/tenders` is the only AI search
   entry, and a `?description=` deep link (marketplace assisted intake) lands on `/seap/tenders`.
4. Allow no-company search.
5. Keep save-default only for company.
6. Group 3 Part 2 follow-up: the duplicated manual block was removed — the panel's criteria editor is the ONLY
   editor (shown when the AI is unavailable, reused by the preview), and it is one `<ng-template>` rendered once.
7. „Perioadă” + „Caută în SEAP” moved from that block INTO the panel; the current-year default is unchanged and the
   action runs ONE request (the live import replaces the local load for the criteria it carries).
8. The marketplace interest radius is not applied to SEAP and its „Doar anunțurile în raza de …” control was
   removed (a `Județe` criterion already expresses location); the Firma editor now follows the marketplace flag.

---

## Sprint/Commit Group 4 — Search semantics

1. Criteria preview.
2. Ephemeral apply.
3. Explicit save-default.
4. URL criteria.
5. Restore criteria from URL.
6. Preserve saved defaults as fallback.

---

## Sprint/Commit Group 5 — Direct Hit

1. Extract canonical state machine from dedicated page.
2. Reuse inline.
3. Fix 202 behavior.
4. Keep dedicated route.

---

## Sprint/Commit Group 6 — Result/Detail decision UX

Only after the above is validated:

1. decision facts on result cards;
2. qualification emphasis;
3. Auto-Bid CTA reordering.

---

# 41. REVIEW RULE BEFORE EACH IMPLEMENTATION

Before Cline starts a feature, produce:

### Feature Execution Contract

containing:

* exact existing files;
* exact target files;
* page screenshot/reference if available;
* page hierarchy;
* component tree;
* every user action;
* every state;
* every error;
* every navigation;
* persistence semantics;
* API behavior;
* tests;
* explicit non-goals.

Cline must NOT infer missing UI.

When a behavior is not specified:

> STOP and report `PRODUCT DECISION REQUIRED`.

Do not silently choose a happy-path implementation.

---

# 42. DEFINITION OF SUCCESS

The user experience after the first implementation group must feel like one coherent product:

```text
CompaSpot
   ↓
Public procurement
   ↓
Anunțuri SEAP
   ↓
"Ce licitații cauți?"
   ↓
AI Search
   ↓
Results
   ↓
Tender
   ↓
"Pot participa?"
   ↓
Company
   ↓
Evidence
   ↓
Verified Fit
```

The user must never need to understand CompaSpot's internal architecture.

They should never encounter Marketplace concepts while following the SEAP journey.

---

# 43. FINAL PRODUCT MODEL

The product surface should eventually feel like:

```text
                    COMPASPOT
                        │
                      SEAP
                        │
       ┌────────────────┼────────────────┐
       │                │                │
    DISCOVER         UNDERSTAND       QUALIFY
       │                │                │
    AI Search        Summary        Company Fit
    Manual Search    Requirements   Evidence
    Direct Hit       Documents      Verification
       │                │                │
       └────────────────┼────────────────┘
                        │
                    PREPARE
                        │
                   Bid Pack
                        │
                    VERIFY
                        │
                 Submission
                  Pre-flight
                        │
                    SUBMIT
                        │
              Submission Copilot
```

The next major product milestone after Discovery is therefore NOT another search feature.

It is:

# VERIFIED COMPANY FIT

That is the layer that should turn CompaSpot from a tender discovery tool into a bid-execution product.

