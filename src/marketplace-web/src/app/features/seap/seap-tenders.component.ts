import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { timer } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { FeaturesService } from '../../core/features/features.service';
import { CompanyVaultService, SpecificationBidResult, PIPELINE_STAGE_LABELS } from '../../core/companies/company-vault.service';
import { ProfileService } from '../../core/profiles/profile.service';
import { SeapCriteriaHandoffService } from '../../core/seap/seap-criteria-handoff.service';
import { SeapTender, SeapService } from '../../core/seap/seap.service';
import { ROMANIAN_COUNTIES } from '../../shared/romanian-counties';
import { normalizeCounty, normalizeCpvPrefix } from '../../shared/seap-filters';
import { SeapAiCriteria, SeapMatchAssistantComponent } from './seap-match-assistant.component';

/** SEAP external notice numbers look like SCN1179200 / CN1010518 — the direct-hit lookup input format. */
const NOTICE_NUMBER_PATTERN = /^(SCN|CN)\d+$/i;

/** One-time UX hint (§6.3). Not business state: clearing browser storage simply brings it back. */
const FIRST_RUN_HINT_KEY = 'compaspot.seap.firstRunHintDismissed';

@Component({
  selector: 'app-seap-tenders',
  imports: [RouterLink, DatePipe, DecimalPipe, SeapMatchAssistantComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`:host{display:block}.page{display:grid;gap:1.2rem;max-width:76rem}.back-link{display:inline-flex;align-items:center;gap:.4rem;width:fit-content;color:var(--forest);font-weight:750;text-decoration:none;font-size:.92rem}.eyebrow{margin:0;color:var(--forest-light);font-size:.76rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase}h1{margin:.15rem 0;font-size:clamp(1.9rem,4vw,2.8rem);letter-spacing:-.04em}.page>p{margin:0;color:var(--muted);line-height:1.5}.card,.state,.filters{padding:1.15rem 1.25rem;border:1px solid var(--border);border-radius:1rem;background:var(--surface);box-shadow:var(--shadow-soft)}.card{display:flex;justify-content:space-between;gap:1.25rem;align-items:center;text-decoration:none;color:inherit;transition:border-color .15s}.card:hover{border-color:color-mix(in srgb,var(--forest) 45%,var(--border))}.card h2{margin:0;font-size:1.1rem}.card p{margin:.2rem 0 0;color:var(--muted);font-size:.9rem}.pill{display:inline-flex;align-items:center;padding:.3rem .72rem;border-radius:999px;font-size:.78rem;font-weight:800}.pill.ready{color:#176b52;background:#e3f2ea}.pill.done{color:var(--forest);background:color-mix(in srgb,var(--sand) 60%,white)}.arrow{flex:0 0 auto;color:var(--forest);font-weight:800}.state{justify-items:center;padding:2rem;text-align:center;color:var(--muted)}.state strong{color:var(--ink)}.state button{min-height:2.6rem;padding:.6rem 1.05rem;border:0;border-radius:.6rem;color:#fff;background:var(--forest);font:inherit;font-weight:800;cursor:pointer}.filters{display:grid;gap:.7rem}.filters-header{display:flex;align-items:baseline;gap:.6rem;flex-wrap:wrap}.filters-header strong{font-size:.95rem}.filters-header .company{color:var(--forest);font-weight:750;font-size:.85rem}.checks{display:flex;flex-wrap:wrap;gap:.5rem}.check{display:inline-flex;align-items:center;gap:.4rem;padding:.42rem .8rem;border:1px solid var(--border);border-radius:999px;background:var(--warm-white);font-size:.86rem;font-weight:650;cursor:pointer}.check input{accent-color:var(--forest)}.check.radius{border-style:dashed}.check:has(input:disabled){opacity:.6;cursor:not-allowed}.radius-hint{display:block;margin-top:.25rem;font-size:.74rem;color:var(--muted);font-weight:500}.hint{margin:0;color:var(--muted);font-size:.82rem;line-height:1.45}.upload{display:flex;gap:.7rem;flex-wrap:wrap;align-items:center}.upload input{flex:1 1 18rem}.upload button{min-height:2.6rem;padding:.6rem 1.05rem;border:0;border-radius:.6rem;color:#fff;background:var(--forest);font:inherit;font-weight:800;cursor:pointer}.upload button:disabled{opacity:.55;cursor:not-allowed}.spec-result{display:grid;gap:.6rem;padding:.85rem .95rem;border:1px solid var(--border);border-radius:.8rem;background:var(--warm-white)}.spec-result strong{font-size:.95rem}.downloads{display:flex;flex-wrap:wrap;gap:.6rem}.downloads button{display:inline-flex;padding:.5rem .85rem;border:0;border-radius:.6rem;color:var(--forest);background:color-mix(in srgb,var(--sand) 45%,white);font:inherit;font-weight:800;text-decoration:none;font-size:.85rem;cursor:pointer}.spec-result button{min-height:2.3rem;padding:.4rem .8rem;border:0;border-radius:.6rem;color:var(--forest);background:var(--sand);font:inherit;font-weight:800;cursor:pointer;width:fit-content}.pipeline-progress{display:grid;gap:.45rem;padding:.75rem .95rem;border:1px solid var(--border);border-radius:.7rem;background:var(--warm-white)}.pipeline-progress p{margin:0;color:var(--forest);font-size:.86rem;font-weight:650}.progress-track{height:.5rem;border-radius:999px;background:color-mix(in srgb,var(--sand) 70%,white);overflow:hidden}.progress-bar{height:100%;width:100%;border-radius:999px;background:var(--forest-light);transform-origin:0 50%;animation:pipeline-slide 1.6s ease-in-out infinite}@keyframes pipeline-slide{0%{transform:scaleX(.15)}50%{transform:scaleX(.65)}100%{transform:scaleX(.15)}}.note{padding:.75rem .95rem;border-radius:.7rem;line-height:1.5;font-size:.86rem}.note:not(.error){background:#edf6f1;color:#315947}.note.error{background:#fff0f0;color:#8b2222}.no-company{display:flex;justify-content:space-between;gap:1.1rem;align-items:center;padding:1.05rem 1.25rem;border:1px solid color-mix(in srgb,var(--warm-amber) 55%,var(--border));border-radius:1rem;background:color-mix(in srgb,var(--warm-amber) 12%,var(--surface));box-shadow:var(--shadow-soft)}.no-company strong{display:block;font-size:.98rem}.no-company p{margin:.25rem 0 0;color:var(--muted);font-size:.88rem;line-height:1.5}.no-company a{flex:0 0 auto;display:inline-flex;padding:.6rem 1rem;border-radius:.6rem;color:#fff;background:var(--forest);font-weight:800;text-decoration:none}.list-tabs{display:flex;flex-wrap:wrap;gap:.4rem;padding:.35rem;border:1px solid var(--border);border-radius:1rem;background:var(--surface);box-shadow:var(--shadow-soft);width:fit-content;max-width:100%}.list-tab{padding:.6rem 1rem;border:0;border-radius:.7rem;color:var(--muted);background:transparent;font:inherit;font-size:.9rem;font-weight:750;cursor:pointer;transition:background-color .15s,color .15s}.list-tab:hover,.list-tab:focus-visible{background:color-mix(in srgb,var(--sand) 55%,white)}.list-tab.active,.list-tab[aria-selected="true"]{color:#fff;background:var(--forest)}.search-status{margin:0}.skeleton-rows{display:grid;gap:.7rem}.skeleton-card{pointer-events:none;align-items:center}.sk-block{display:grid;gap:.45rem;flex:1;min-width:0}.sk{display:block;height:.85rem;border-radius:999px;background:linear-gradient(90deg,var(--border) 25%,color-mix(in srgb,var(--sand) 60%,white) 50%,var(--border) 75%);background-size:200% 100%;animation:list-shimmer 1.4s ease-in-out infinite}.sk-title{height:1.05rem;width:58%}.sk-line{width:88%}.sk-line.short{width:62%}.sk-pill{width:7.5rem;height:1.35rem;border-radius:999px;flex:0 0 auto}@keyframes list-shimmer{from{background-position:200% 0}to{background-position:-200% 0}}`, `:host{display:block}.advanced{margin-top:1rem;display:grid;gap:.7rem}.advanced-header{display:flex;align-items:baseline;justify-content:space-between;gap:.6rem;flex-wrap:wrap}.advanced-header strong{font-size:.95rem}.advanced-header a{color:var(--forest);font-weight:750;font-size:.85rem}.advanced-editor{display:grid;gap:.8rem}.advanced-field{display:grid;gap:.45rem}.advanced-field label{font-weight:750;font-size:.86rem}.chips{display:flex;flex-wrap:wrap;gap:.45rem}.chip{display:inline-flex;align-items:center;gap:.35rem;padding:.32rem .6rem;border-radius:999px;color:var(--forest);background:color-mix(in srgb,var(--sand) 60%,white);font-size:.8rem;font-weight:750}.chip-remove{border:0;background:transparent;color:inherit;font:inherit;font-weight:900;cursor:pointer;padding:.05rem .15rem;line-height:1}.chip-empty{color:var(--muted);font-size:.82rem}.chip-input{display:flex;gap:.5rem;align-items:center}.chip-input input,.chip-input select{flex:1;min-width:0;padding:.5rem .7rem;border:1px solid var(--border);border-radius:.55rem;font:inherit;background:#fff}.chip-input button,.advanced-actions .save{min-height:2.4rem;padding:.45rem .9rem;border:0;border-radius:.55rem;color:#fff;background:var(--forest);font:inherit;font-weight:800;cursor:pointer}.chip-input button:disabled,.advanced-actions .save:disabled{opacity:.55;cursor:not-allowed}.advanced-actions{display:flex;align-items:center;gap:.8rem;flex-wrap:wrap}.advanced-actions .save{min-height:2.6rem}.advanced-actions .hint{color:var(--muted);font-size:.82rem}.filter-summary{margin:.5rem 0 0;padding:.55rem .8rem;border-radius:.6rem;color:#7a5206;background:#faf0d8;font-size:.8rem;line-height:1.45}`],
  template: `<section class="page">
    <a class="back-link" [routerLink]="features.marketplaceEnabled() ? ['/dashboard'] : ['/account']">← Înapoi</a>
    <header><p class="eyebrow">Achiziții publice</p><h1>Anunțuri SEAP</h1>
      <p>Găsește licitații relevante pentru activitatea firmei tale.</p>
      @if (features.seapDirectHitAvailable()) {
        <p><a routerLink="/seap/direct-hit" style="color:var(--forest);font-weight:800;font-size:.92rem">Ai numărul anunțului? Importă-l direct (SCN/CN)</a></p>
      }</header>

    @if (showFirstRunHint()) {
      <section class="first-run" role="status" aria-labelledby="first-run-title">
        <div><strong id="first-run-title">Cum începi</strong>
          <ol>
            <li><strong>Spune ce licitații cauți</strong><span>Descrie produsele, serviciile sau lucrările care te interesează.</span></li>
            <li><strong>Verifică oportunitățile</strong><span>Vezi cerințele și documentele publicate.</span></li>
            <li><strong>Adaugă firma când vrei să verifici eligibilitatea</strong><span>Nu este necesar pentru simpla căutare.</span></li>
          </ol>
        </div>
        <button type="button" (click)="dismissFirstRunHint()">Am înțeles</button>
      </section>
    }

    <app-seap-match-assistant [companyId]="companyId()"
      (searchRequested)="applyAiCriteria($event)" (manualSearchRequested)="revealAdvancedFilters()" />

    <nav class="list-tabs" role="tablist" aria-label="Anunțuri SEAP">
      <button type="button" class="list-tab" role="tab" [id]="'list-tab-search'" [attr.aria-selected]="listMode() === 'search'" [class.active]="listMode() === 'search'" aria-controls="list-panel-search" (click)="switchListMode('search')">Caută anunțuri SEAP</button>
      <button type="button" class="list-tab" role="tab" [id]="'list-tab-history'" [attr.aria-selected]="listMode() === 'history'" [class.active]="listMode() === 'history'" aria-controls="list-panel-history" (click)="switchListMode('history')">Oferte Generate</button>
    </nav>

    <section class="direct-hit" aria-label="Caută direct după numărul anunțului" style="display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;padding:.8rem 1rem;border:1px solid var(--border);border-radius:1rem;background:var(--surface);box-shadow:var(--shadow-soft)">
      <span style="font-size:.88rem;font-weight:800;color:var(--forest)">Caută direct după număr de anunț:</span>
      <input #noticeNoInput [value]="noticeNumberInput()" (input)="noticeNumberInput.set($any($event.target).value)" (keyup.enter)="lookupNoticeNumber()"
        placeholder="ex. SCN1179200" aria-label="Număr anunț SEAP (SCN sau CN)"
        style="flex:1 1 14rem;min-width:0;padding:.55rem .8rem;border:1px solid var(--border);border-radius:.6rem;font:inherit;background:#fff" />
      <button type="button" [disabled]="directHitBusy() || !noticeNumberInput().trim()" (click)="lookupNoticeNumber()"
        style="min-height:2.6rem;padding:.6rem 1.05rem;border:0;border-radius:.6rem;color:#fff;background:var(--forest);font:inherit;font-weight:800;cursor:pointer;flex:0 0 auto"
        [style.opacity]="noticeNumberInput().trim() && !directHitBusy() ? '1' : '0.55'">
        {{ directHitBusy() ? 'Se descarcă și se analizează…' : 'Deschide anunțul' }}
      </button>
      @if (directHitBusy()) {
        <p class="note info" style="flex:1 1 100%;margin:0" role="status">Se descarcă și se analizează documentele de pe SEAP — poate dura până la un minut…</p>
      }
      @if (directHitMessage()) {
        <p class="note" [class.error]="directHitError()" style="flex:1 1 100%;margin:0" role="status">{{ directHitMessage() }}</p>
      }
    </section>

    @if (isAdmin()) {
      <section class="filters" aria-label="Caiet de sarcini — test admin">
        <div class="filters-header"><strong>Caiet de sarcini — pipeline auto-bid</strong><span class="company">test admin</span></div>
        @if (companyId(); as companyId) {
          <div class="upload"><input type="file" accept="application/pdf" (change)="onSpecFileSelected($any($event.target).files?.[0])" aria-label="Alege PDF-ul Caietului de sarcini">
            <button type="button" [disabled]="!specFile() || specBusy()" (click)="uploadSpecification()">{{ specBusy() ? 'Se procesează…' : 'Încarcă Caietul de sarcini și generează oferta' }}</button></div>
          <p class="hint">Upload PDF → Azure Document Intelligence → Markdown → propunere tehnică (.docx) + listă de cantități (.xlsx). Procesarea durează de obicei 30–60 de secunde.</p>
          @if (specBusy()) {
            <div class="pipeline-progress" role="status" aria-live="polite">
              <div class="progress-track"><div class="progress-bar"></div></div>
              <p>{{ specStageLabel() }}</p>
            </div>
          }
          @if (specMessage()) { <p class="note" [class.error]="specError()" role="alert">{{ specMessage() }}</p> }
          @if (specResult(); as result) {
            <div class="spec-result">
              <strong>{{ result.proposalTitle }}</strong>
              <div class="downloads">
                <button type="button" [disabled]="!acceptsSpecResponsibility()" (click)="downloadSpecFile('TechnicalProposal')">Descarcă propunerea tehnică (.docx)</button>
                <button type="button" [disabled]="!acceptsSpecResponsibility()" (click)="downloadSpecFile('BillOfQuantities')">Descarcă lista de cantități (.xlsx)</button>
              </div>
              <label class="acceptance"><input type="checkbox" [checked]="acceptsSpecResponsibility()" (change)="acceptsSpecResponsibility.set($any($event.target).checked)" />
                <span>Îmi asum responsabilitatea verificării și asumării conținutului înainte de semnarea electronică și depunerea în SEAP. CompaSpot este un instrument software de redactare asistată, nu consultanță juridică sau tehnică.</span></label>
              <button type="button" [disabled]="specBusy()" (click)="regenerateSpecification(companyId)">Regenerează propunerea</button>
            </div>
          }
        } @else {
          <p class="hint">Admin: pentru testul pipeline-ului ai nevoie de o firmă în cont. Creează/configurează firma din secțiunea „Firma mea".</p>
        }
      </section>
    }

    @if (profileLoaded()) {
      <section class="filters" aria-label="Filtre anunțuri">
        <div class="filters-header"><strong>Filtre SEAP</strong>
          @if (companyName(); as name) { <span class="company">{{ name }}</span> }</div>
        <label class="check radius">
          <input type="checkbox" [checked]="radiusActive()" [disabled]="!county()" (change)="toggleRadius()" />
          {{ county() ? 'Doar anunțurile în raza de ' + radiusKm() + ' km de ' + county() : 'Filtru pe rază indisponibil — firma nu are județ configurat' }}
          <small class="radius-hint">Raza se editează din Cont → Firma → setările firmei.</small>
        </label>
        <details class="advanced" #advancedFilters [open]="advancedFiltersOpen()" (toggle)="onAdvancedToggle($any($event.target).open)">
          <summary>
            <strong>Filtre avansate</strong>
            <span class="hint">Folosește filtrele manual când vrei control complet asupra căutării.</span>
          </summary>
          <div class="advanced-header"><a routerLink="/seap/match">Configurează-ți potrivirea cu AI</a></div>
          @if (companyId(); as companyId) {
            <div class="advanced-editor">
              <div class="advanced-field"><label>Coduri CPV</label>
                <div class="chips">
                  @for (prefix of cpvPrefixes(); track prefix) {
                    <span class="chip">{{ prefix }}<button type="button" class="chip-remove" (click)="removeCpvPrefix(prefix)" [attr.aria-label]="'Șterge ' + prefix">×</button></span>
                  }
                  @if (cpvPrefixes().length === 0) { <span class="chip-empty">Niciun prefix — toate domeniile</span> }
                </div>
                <div class="chip-input"><input [value]="cpvInput()" (input)="cpvInput.set($any($event.target).value)" placeholder="ex. 45233000" aria-label="Adaugă prefix CPV">
                  <button type="button" (click)="addCpvPrefix()" [disabled]="!normalizeCpvPrefix(cpvInput())">Adaugă</button></div>
              </div>
              <div class="advanced-field"><label>Județe</label>
                <div class="chips">
                  @for (county of counties(); track county) {
                    <span class="chip">{{ county }}<button type="button" class="chip-remove" (click)="removeCounty(county)" [attr.aria-label]="'Șterge ' + county">×</button></span>
                  }
                  @if (counties().length === 0) { <span class="chip-empty">Toată țara</span> }
                </div>
                <div class="chip-input"><select [value]="countyDraft()" (change)="countyDraft.set($any($event.target).value)" aria-label="Alege județul de adăugat">
                    <option value="">Alege județul</option>@for (county of availableCounties(); track county) { <option [value]="county">{{ county }}</option> }</select>
                  <button type="button" (click)="addCounty()" [disabled]="!countyDraft()">Adaugă</button></div>
              </div>
              <div class="advanced-actions">
                <button type="button" class="save" [disabled]="advancedSaving()" (click)="saveAdvancedFilters()">{{ advancedSaving() ? 'Se salvează…' : 'Salvează filtrele' }}</button>
                <span class="hint">Salvate pe profilul firmei și folosite ca implicit la fiecare vizită.</span>
              </div>
              @if (advancedMessage()) { <p class="note" [class.error]="advancedError()" role="alert">{{ advancedMessage() }}</p> }
            </div>
          } @else {
            <p class="hint">Adaugă o firmă pentru a salva filtre avansate.</p>
          }
          <div style="display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;margin-top:1rem">
            <label for="seap-search-period" style="font-weight:700;font-size:.88rem">Perioadă</label>
            <select id="seap-search-period" [value]="searchPeriod()" (change)="searchPeriod.set($any($event.target).value)" aria-label="Perioada căutării în SEAP">
              <option value="current-year">Anul curent ({{ currentYear() }})</option>
              <option value="all">Tot istoricul</option>
            </select>
            <button type="button" class="save" (click)="searchInSeap()" [disabled]="searching() || loading()">{{ searching() ? 'Se caută în SEAP…' : 'Caută în SEAP' }}</button>
          </div>
          @if (searchMessage()) { <p class="note" [class.error]="searchError()" role="status">{{ searchMessage() }}</p> }
        </details>
      </section>
    }

    @if (loading()) {
      <div class="skeleton-rows" role="status" aria-label="Se încarcă anunțurile">
        @for (row of skeletonRows(); track row) {
          <div class="card skeleton-card" aria-hidden="true">
            <div class="sk-block"><span class="sk sk-title"></span><span class="sk sk-line"></span><span class="sk sk-line short"></span></div>
            <span class="sk sk-pill"></span>
          </div>
        }
      </div>
    } @else {
      @if (searching()) {
        <p class="note info search-status" role="status">Căutăm în SEAP — verificăm anunțuri noi potrivite. Poți continua să folosești filtrele.</p>
      }
      @if (error() && !searching()) {
        <section class="state" role="alert"><strong>Anunțurile nu au putut fi încărcate.</strong><button type="button" (click)="load()">Încearcă din nou</button></section>
      } @else if (tenders().length === 0 && !searching()) {
        @if (aiEmptyState()) {
          <section class="state" role="status">
            <strong>Nu am găsit licitații care corespund criteriilor.</strong>
            @if (activeFilterSummary(); as summary) { <p class="filter-summary">Filtre active: {{ summary }}</p> }
            <div class="state-actions">
              <button type="button" (click)="searchInSeap()" [disabled]="searching()">Caută în SEAP</button>
              <button type="button" (click)="revealAdvancedFilters()">Modifică filtrele</button>
            </div>
          </section>
        } @else {
          <section class="state"><strong>{{ emptyStateTitle() }}</strong><p>{{ emptyStateHint() }}</p>@if (activeFilterSummary(); as summary) { <p class="filter-summary">Filtre active: {{ summary }}</p> }</section>
        }
      } @else if (tenders().length > 0) {
        @for (tender of tenders(); track tender.id) {
          <a class="card" [routerLink]="['/seap/tenders', tender.id]">
            <div><h2>{{ tender.title }}</h2>
              <p>{{ tender.buyerName }}{{ tender.county ? ' · ' + tender.county : '' }}{{ tender.category?.name ? ' · ' + tender.category?.name : '' }}</p>
              <p>{{ tender.cpvNames[0] || tender.cpvCodes.join(', ') || 'fără CPV' }}{{ tender.estimatedValue !== null ? ' · ' + (tender.estimatedValue | number:'1.0-0':'ro') + ' ' + (tender.currency ?? 'RON') : '' }}</p>
              <p>Termen: {{ tender.deadline | date:'dd.MM.yyyy, HH:mm' }}</p></div>
            <span class="pill" [class.ready]="tender.status === 'ReadyForBidding'" [class.done]="tender.status === 'BidGenerated'">{{ statusLabel(tender.status) }}</span>
          </a>
        }
      }
      @if (searching()) {
        <div class="skeleton-rows" role="status" aria-label="Se caută în SEAP">
          @for (row of skeletonRows(); track row) {
            <div class="card skeleton-card" aria-hidden="true">
              <div class="sk-block"><span class="sk sk-title"></span><span class="sk sk-line"></span><span class="sk sk-line short"></span></div>
              <span class="sk sk-pill"></span>
            </div>
          }
        </div>
      }
    }
  </section>`,
  styleUrl: './seap-tenders.component.scss'
})
export class SeapTendersComponent {
  private readonly service = inject(SeapService);
  private readonly profiles = inject(ProfileService);
  private readonly auth = inject(AuthService);
  readonly features = inject(FeaturesService);
  private readonly vault = inject(CompanyVaultService);
  private readonly router = inject(Router);
  private readonly handoff = inject(SeapCriteriaHandoffService);

  readonly tenders = signal<SeapTender[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly profileLoaded = signal(false);
  readonly isAdmin = computed(() => this.auth.isAdministrator());
  readonly companyId = signal<string | null>(null);
  readonly companyName = signal<string | null>(null);
  readonly county = signal<string | null>(null);
  readonly radiusKm = signal(0);
  readonly radiusActive = signal(false);
  readonly cpvPrefixes = signal<string[]>([]);
  readonly counties = signal<string[]>([]);
  readonly cpvInput = signal('');
  readonly countyDraft = signal('');
  readonly advancedSaving = signal(false);
  readonly advancedMessage = signal('');
  readonly advancedError = signal(false);
  readonly searchPeriod = signal<'current-year' | 'all'>('current-year');
  readonly currentYear = computed(() => new Date().getFullYear());
  readonly searching = signal(false);
  readonly searchMessage = signal('');
  readonly searchError = signal(false);
  /** Direct-hit lookup by SEAP notice number: input value, busy flag and inline status/error message. */
  readonly noticeNumberInput = signal('');
  readonly directHitBusy = signal(false);
  readonly directHitMessage = signal('');
  readonly directHitError = signal(false);
  /** Active feed tab: „Caută anunțuri SEAP" (discovery, only ReadyForBidding) or „Oferte Generate"
   *  (company history, only BidGenerated — includes closed tenders). */
  readonly listMode = signal<'search' | 'history'>('search');
  /** Placeholder row count for the non-blocking skeleton while the feed/search loads. */
  readonly skeletonRows = signal([0, 1, 2, 3, 4]);
  /** Advanced (manual) filters are collapsed by default (UX spec §8) — the AI assistant is the primary entry. */
  readonly advancedFiltersOpen = signal(false);
  /** True while the ACTIVE criteria came from the AI assistant; drives the §11 zero-results copy. */
  readonly aiCriteriaApplied = signal(false);
  /** „Cum începi” (§6.3): shown only to a first-run user without a company, dismissible once. */
  readonly firstRunHintDismissed = signal(this.readHintDismissed());
  readonly showFirstRunHint = computed(() => this.profileLoaded() && !this.companyId() && !this.firstRunHintDismissed());
  /**
   * Stale-response guard. Exactly one feed request may commit its result: whichever started last wins, so a slow
   * live SEAP search can never overwrite a newer criteria-driven load (and vice versa).
   */
  private requestGeneration = 0;
  /** Criteria handed over by /seap/match through navigation state (transient, never persisted). */
  private readonly incomingCriteria = this.handoff.consume() ?? this.readIncomingCriteria();
  private incomingCriteriaApplied = false;
  private readonly advancedElement = viewChild<ElementRef<HTMLDetailsElement>>('advancedFilters');
  readonly normalizeCpvPrefix = normalizeCpvPrefix;
  readonly countiesList = ROMANIAN_COUNTIES;
  readonly availableCounties = computed(() => this.countiesList.filter(county => !this.counties().includes(county)));
  readonly activeFilterSummary = computed<string | null>(() => {
    const parts: string[] = [];
    if (this.counties().length) parts.push(`județe: ${this.counties().join(', ')}`);
    if (this.cpvPrefixes().length) parts.push(`CPV: ${this.cpvPrefixes().join(', ')}`);
    if (this.radiusActive()) parts.push(`rază: ${this.radiusKm()} km`);
    return parts.length ? parts.join('; ') : null;
  });
  /** Per-tab empty state: the discovery tab is a live feed, the history tab is the company activity log. */
  readonly emptyStateTitle = computed(() => this.listMode() === 'history'
    ? 'Nu există încă oferte generate.'
    : 'Nu există anunțuri potrivite.');
  readonly emptyStateHint = computed(() => this.listMode() === 'history'
    ? 'Ofertele generate vor apărea aici, inclusiv după expirarea termenului anunțului.'
    : 'Schimbă filtrele sau caută în SEAP pentru a aduce anunțuri noi.');
  readonly specFile = signal<File | null>(null);
  readonly specBusy = signal(false);
  readonly specMessage = signal('');
  readonly specError = signal(false);
  readonly acceptsSpecResponsibility = signal(false);
  readonly specResult = signal<SpecificationBidResult | null>(null);
  readonly specStage = signal<string>('Se trimite fișierul…');
  private progressRequestId: string | null = null;
  private readonly destroyRef = inject(DestroyRef);

  readonly specStageLabel = computed(() => this.specStage());

  constructor() {
    this.loadProfile();
    // Reactive feed: any filter change (CPV/county chips, radius toggle, saved profile) re-fetches the
    // tenders with the current query params. profileLoaded gates the initial fetch so the saved SEAP
    // Tender Match filters (CPV prefixes + counties) apply from the very first request.
    effect(() => {
      if (!this.profileLoaded()) return;
      this.load();
    });
  }

  private loadProfile(): void {
    this.profiles.getMyCompanies().subscribe({
      next: companies => {
        const company = companies[0];
        if (!company) { this.applyIncomingCriteria(); this.profileLoaded.set(true); return; }
        this.companyName.set(company.name);
        this.companyId.set(company.id);
        this.profiles.getSupplier(company.id).subscribe({
          next: profile => {
            this.county.set(profile.county || null);
            this.radiusKm.set(profile.marketRadiusKm);
            this.cpvPrefixes.set(profile.seapCpvPrefixes ?? []);
            this.counties.set(profile.seapCounties ?? []);
            // The AI criteria of the /seap/match handoff win over the saved profile filters, and they seed the
            // very first fetch (the same pipeline — no separate AI request).
            this.applyIncomingCriteria();
            this.profileLoaded.set(true);
          },
          error: () => { this.applyIncomingCriteria(); this.profileLoaded.set(true); }
        });
      },
      error: () => { this.applyIncomingCriteria(); this.profileLoaded.set(true); }
    });
  }

  toggleRadius(): void {
    this.radiusActive.set(!this.radiusActive());
    this.aiCriteriaApplied.set(false);
  }

  /**
   * Applies the criteria produced by the AI assistant.
   *
   * ARCHITECTURAL RULE: there is exactly one tender-result loading pipeline. The assistant produces criteria and
   * never calls listTenders(). This method writes only the SAME signals the manual filters write; the existing
   * effect() then re-runs load(), which stays the only place that builds the criteria-driven SeapTenderFilter and
   * the only caller of listTenders() for that pipeline. searchInSeap() is the pre-existing, user-triggered live
   * SEAP import on the same endpoint (guarded by the same generation token) — not a second criteria pipeline.
   * No HTTP call and no profile write happens here — „Caută licitații” never saves anything.
   */
  applyAiCriteria(criteria: SeapAiCriteria): void {
    this.cpvPrefixes.set(this.normalizeValues(criteria.cpvPrefixes, normalizeCpvPrefix));
    this.counties.set(this.normalizeValues(criteria.counties, normalizeCounty));
    this.aiCriteriaApplied.set(true);
    this.advancedMessage.set('');
    this.advancedError.set(false);
  }

  /** Reveals the manual filters (assistant fallback: AI unavailable, no useful criteria, or „Modifică filtrele”). */
  revealAdvancedFilters(): void {
    this.advancedFiltersOpen.set(true);
    setTimeout(() => {
      const target = this.advancedElement()?.nativeElement;
      // jsdom (unit tests) does not implement scrollIntoView — never assume it exists.
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  /** Mirrors the native <details> toggle back into the signal so the panel state has one owner. */
  onAdvancedToggle(open: boolean): void {
    this.advancedFiltersOpen.set(open);
  }

  /** True when an empty feed is the result of AI criteria (UX spec §11 copy + actions instead of the tab copy). */
  readonly aiEmptyState = computed(() => this.aiCriteriaApplied() && this.listMode() === 'search');

  dismissFirstRunHint(): void {
    this.firstRunHintDismissed.set(true);
    this.writeHintDismissed();
  }

  private normalizeValues(values: string[], normalize: (value: string) => string | null): string[] {
    const normalized = values.map(normalize).filter((value): value is string => !!value);
    return [...new Set(normalized)];
  }

  /** Applies the /seap/match handoff once the saved profile filters are in (they must not overwrite the AI ones). */
  private applyIncomingCriteria(): void {
    if (this.incomingCriteriaApplied || !this.incomingCriteria) return;
    this.incomingCriteriaApplied = true;
    this.applyAiCriteria(this.incomingCriteria);
  }

  private readIncomingCriteria(): SeapAiCriteria | null {
    // The router exposes extras.state on the in-flight navigation; the same payload is also written to the
    // history entry of the new route. Reading both keeps the transient handoff reliable while the route activates.
    const navigationState = this.router.getCurrentNavigation()?.extras.state as { seapAiCriteria?: SeapAiCriteria } | undefined;
    const historyState = (typeof history === 'undefined' ? null : history.state) as { seapAiCriteria?: SeapAiCriteria } | null;
    return navigationState?.seapAiCriteria ?? historyState?.seapAiCriteria ?? null;
  }

  private readHintDismissed(): boolean {
    try { return localStorage.getItem(FIRST_RUN_HINT_KEY) === '1'; } catch { return false; }
  }

  private writeHintDismissed(): void {
    try { localStorage.setItem(FIRST_RUN_HINT_KEY, '1'); } catch { /* storage unavailable — the hint stays hidden for this session */ }
  }

  /** Switches between the discovery tab („Caută anunțuri SEAP") and the generated-offers history
   *  („Oferte Generate") and re-fetches the feed with the matching status filter. */
  switchListMode(mode: 'search' | 'history'): void {
    if (this.listMode() === mode) return;
    this.listMode.set(mode);
    this.load();
  }

  load(): void {
    const generation = ++this.requestGeneration;
    this.searching.set(false);
    this.searchMessage.set('');
    this.loading.set(true);
    this.error.set(false);
    this.service.listTenders({
      radiusKm: this.radiusActive() ? this.radiusKm() : null,
      county: this.county(),
      cpvPrefixes: this.cpvPrefixes(),
      counties: this.counties(),
      status: this.listMode() === 'history' ? 'BidGenerated' : 'ReadyForBidding'
    }).subscribe({
      next: value => {
        if (generation !== this.requestGeneration) return;
        this.tenders.set(value);
        this.loading.set(false);
      },
      error: () => {
        if (generation !== this.requestGeneration) return;
        this.loading.set(false);
        this.error.set(true);
      }
    });
  }

  addCpvPrefix(): void {
    const value = this.normalizeCpvPrefix(this.cpvInput());
    if (!value) return;
    this.cpvPrefixes.update(prefixes => prefixes.includes(value) ? prefixes : [...prefixes, value]);
    this.cpvInput.set('');
    this.advancedMessage.set(`Prefixul CPV ${value} a fost adăugat la filtrele active.`);
    this.advancedError.set(false);
    this.aiCriteriaApplied.set(false);
  }

  removeCpvPrefix(prefix: string): void {
    this.cpvPrefixes.update(prefixes => prefixes.filter(item => item !== prefix));
    this.aiCriteriaApplied.set(false);
  }

  addCounty(): void {
    const value = normalizeCounty(this.countyDraft());
    if (!value) return;
    this.counties.update(counties => counties.includes(value) ? counties : [...counties, value]);
    this.countyDraft.set('');
    this.advancedMessage.set(`Județul „${value}” a fost adăugat la filtrele active.`);
    this.advancedError.set(false);
    this.aiCriteriaApplied.set(false);
  }

  removeCounty(county: string): void {
    this.counties.update(counties => counties.filter(item => item !== county));
    this.aiCriteriaApplied.set(false);
  }

  saveAdvancedFilters(): void {
    const companyId = this.companyId();
    if (!companyId || this.advancedSaving()) return;
    this.advancedSaving.set(true);
    this.advancedMessage.set('');
    this.advancedError.set(false);
    this.service.saveMatchProfile(companyId, this.cpvPrefixes(), this.counties()).subscribe({
      next: saved => {
        this.cpvPrefixes.set(saved.cpvPrefixes);
        this.counties.set(saved.counties);
        this.advancedSaving.set(false);
        this.advancedMessage.set('Filtrele avansate au fost salvate pe profilul firmei.');
      },
      error: () => {
        this.advancedSaving.set(false);
        this.advancedError.set(true);
        this.advancedMessage.set('Filtrele nu au putut fi salvate.');
      }
    });
  }

  /** „Caută în SEAP": takes the active filter parameters and the chosen period, fetches matching notices
   * straight from the live e-licitatie.ro search, imports them, and shows the refreshed feed. Defaults to
   * the current year; "Tot istoricul" leaves the date window open (older notices). The request runs in the
   * background — the current list stays visible and skeleton rows + a status note keep the UI responsive. */
  searchInSeap(): void {
    if (this.searching() || this.loading()) return;
    const generation = ++this.requestGeneration;
    this.searching.set(true);
    this.searchError.set(false);
    this.searchMessage.set('');
    const year = new Date().getFullYear();
    const currentYearOnly = this.searchPeriod() === 'current-year';
    this.service.listTenders({
      radiusKm: this.radiusActive() ? this.radiusKm() : null,
      county: this.county(),
      cpvPrefixes: this.cpvPrefixes(),
      counties: this.counties(),
      status: this.listMode() === 'history' ? 'BidGenerated' : 'ReadyForBidding',
      search: true,
      from: currentYearOnly ? `${year}-01-01` : undefined,
      to: currentYearOnly ? `${year}-12-31` : undefined
    }).subscribe({
      next: value => {
        if (generation !== this.requestGeneration) return;
        this.searching.set(false);
        this.tenders.set(value);
        this.loading.set(false);
        this.searchMessage.set(`Căutarea în SEAP s-a încheiat — ${value.length} anunțuri potrivite.`);
      },
      error: () => {
        if (generation !== this.requestGeneration) return;
        this.searching.set(false);
        this.loading.set(false);
        this.searchError.set(true);
        this.searchMessage.set('Căutarea în SEAP nu a putut rula. Încearcă din nou.');
      }
    });
  }

  /** Direct-hit lookup after SEAP notice number (SCN…/CN…): the backend serves a local grounded hit or —
   *  on a miss — imports the notice live, resolves its published documents and runs the grounded AI
   *  extraction, returning the fully hydrated detail DTO. On success the page navigates straight to the
   *  detail view; failures (404 unknown number, 502 SEAP down, malformed input) stay on the page with a
   *  clear message instead of an endless loading state. */
  lookupNoticeNumber(): void {
    const noticeNo = this.noticeNumberInput().trim().toUpperCase();
    if (!noticeNo || this.directHitBusy()) return;
    if (!NOTICE_NUMBER_PATTERN.test(noticeNo)) {
      this.directHitError.set(true);
      this.directHitMessage.set('Format neacceptat. Folosește numărul anunțului afișat în SEAP (ex. SCN1179200 sau CN1010518).');
      return;
    }
    this.directHitBusy.set(true);
    this.directHitError.set(false);
    this.directHitMessage.set('');
    this.service.getTenderByExternalId(noticeNo).subscribe({
      next: tender => {
        this.directHitBusy.set(false);
        this.directHitMessage.set(`Anunțul ${tender.seapExternalId} a fost găsit — deschidem detaliile complete (documente + analiză AI).`);
        void this.router.navigate(['/seap/tenders', tender.id]);
      },
      error: error => {
        this.directHitBusy.set(false);
        this.directHitError.set(true);
        const problem = (error as { error?: { message?: string; detail?: string } })?.error;
        this.directHitMessage.set(problem?.detail ?? problem?.message
          ?? 'Anunțul nu a putut fi găsit sau SEAP nu a răspuns. Verifică numărul și încearcă din nou.');
      }
    });
  }

  onSpecFileSelected(file: File | undefined): void {
    this.specFile.set(file && file.size > 0 ? file : null);
    this.specMessage.set('');
  }

  uploadSpecification(): void {
    const companyId = this.companyId();
    const file = this.specFile();
    if (!companyId || !file || this.specBusy()) return;
    this.specBusy.set(true);
    this.specMessage.set('');
    this.specError.set(false);
    this.specStage.set('Etapa 1/3 — se trimite fișierul și se extrag tabelele din Caietul de Sarcini…');
    this.progressRequestId = crypto.randomUUID();
    this.startProgressPolling(companyId);
    this.vault.uploadSpecification(companyId, file, this.progressRequestId).subscribe({
      next: result => {
        this.stopProgressPolling();
        this.specBusy.set(false);
        this.specFile.set(null);
        this.specResult.set(result);
        this.specError.set(false);
        this.specMessage.set('Pipeline-ul a rulat cu succes' + (result.shadowMode ? ' (Shadow Mode — fără plată).' : '.'));
      },
      error: error => {
        this.stopProgressPolling();
        this.specBusy.set(false);
        this.specError.set(true);
        this.specMessage.set(this.pipelineErrorMessage(error));
      }
    });
  }

  regenerateSpecification(companyId: string): void {
    const result = this.specResult();
    if (!result || this.specBusy()) return;
    this.specBusy.set(true);
    this.specMessage.set('');
    this.specError.set(false);
    this.specStage.set('Etapa 1/3 — se pregătește regenerarea…');
    this.progressRequestId = crypto.randomUUID();
    this.startProgressPolling(companyId);
    this.vault.generateFromSpecification(companyId, result.documentId, this.progressRequestId).subscribe({
      next: updated => {
        this.stopProgressPolling();
        this.specBusy.set(false);
        this.specResult.set(updated);
        this.specError.set(false);
        this.specMessage.set('Propunerea a fost regenerată.');
      },
      error: error => {
        this.stopProgressPolling();
        this.specBusy.set(false);
        this.specError.set(true);
        this.specMessage.set(this.pipelineErrorMessage(error));
      }
    });
  }

  /** Polls the real per-stage pipeline progress while the upload/generate request is in flight. */
  private startProgressPolling(companyId: string): void {
    const requestId = this.progressRequestId;
    if (!requestId) return;
    timer(0, 2000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.vault.getSpecificationProgress(companyId, requestId).subscribe({
          next: progress => {
            const label = PIPELINE_STAGE_LABELS[progress.stage];
            if (label) this.specStage.set(label);
            if (progress.stage === 'Failed') {
              this.specStage.set(progress.message || 'Pipeline-ul a eșuat.');
            }
          },
          // Polling a not-yet-registered key is expected at t=0; keep waiting until the request settles.
          error: () => undefined
        });
      });
  }

  private stopProgressPolling(): void {
    this.progressRequestId = null;
  }

  /** Turns an HTTP/API failure into a friendly, specific message (backend ProblemDetails.detail wins). */
  private pipelineErrorMessage(error: unknown): string {
    const problem = (error as { error?: { detail?: string; errors?: { document?: string[] } } })?.error;
    const detail = problem?.detail ?? problem?.errors?.document?.[0];
    if (detail) return detail;
    return 'Pipeline-ul nu a putut rula. Verifică dacă serviciile Azure Document Intelligence și Claude sunt configurate în acest mediu, apoi încearcă din nou.';
  }

  /** Downloads a generated proposal file (technical .docx or bill of quantities .xlsx) with the auth header. */
  downloadSpecFile(kind: 'TechnicalProposal' | 'BillOfQuantities'): void {
    const companyId = this.companyId();
    const result = this.specResult();
    if (!companyId || !result || this.specBusy() || !this.acceptsSpecResponsibility()) return;
    this.vault.downloadGeneratedFile(companyId, result.documentId, kind).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = kind === 'TechnicalProposal' ? 'OfertaTehnica.docx' : 'Deviz.xlsx';
        anchor.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.specMessage.set('Fișierul nu a putut fi descărcat. Regenerează propunerea și încearcă din nou.')
    });
  }

  statusLabel(status: SeapTender['status']): string {
    return ({ Imported: 'Importat', ReadyForBidding: 'Gata de ofertare', BidGenerated: 'Ofertă generată', Failed: 'Eroare' })[status];
  }
}
