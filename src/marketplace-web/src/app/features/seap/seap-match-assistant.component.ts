import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, OnInit, Output, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SeapClarificationTurn, SeapService, SeapTenderMatchResult } from '../../core/seap/seap.service';
import { normalizeCounty, normalizeCpvPrefix } from '../../shared/seap-filters';
import { ROMANIAN_COUNTIES } from '../../shared/romanian-counties';

/** Criteria accepted in the preview. The host applies them to its own search state — never to a second engine. */
export interface SeapAiCriteria { cpvPrefixes: string[]; counties: string[]; }

/** Publication-date window of the on-demand „Caută în SEAP” import (defaults to the current year). */
export type SeapSearchPeriod = 'current-year' | 'all';

/**
 * „Caută în SEAP” request handed to the host by the panel.
 *
 * `criteria` carries the criteria the panel is SHOWING (criteria editor on screen): the host writes them into its
 * own search state and runs the live import for them. It is null when the panel shows no criteria at all (the
 * describe state) — then the host keeps the criteria it already has active (company preferences / last search).
 */
export interface SeapLiveSearchRequest { period: SeapSearchPeriod; criteria: SeapAiCriteria | null; }

/**
 * SEAP AI search assistant (architecture §P3/§P7, UX spec §6.1, §6.3, §7).
 *
 * Single source of truth for the describe → clarify → preview → edit workflow. It owns the interpretation
 * state and the PANEL-LOCAL criteria; it never loads tenders and never writes the company profile implicitly:
 * `searchRequested` hands the accepted criteria to the host, which owns the one and only discovery engine
 * (host `load()` → SeapTenderFilter → listTenders). `liveSearchRequested` hands over the panel's criteria plus
 * the publication period for the host's pre-existing on-demand SEAP import — still not a second engine.
 *
 * The panel is also the ONE place where criteria are edited manually: the editor is rendered exactly once, and it
 * is shown when the AI is unavailable (the manual fallback) or when a preview exists. The „Perioadă” +
 * „Caută în SEAP” control lives here too (moved out of the removed „Filtre SEAP” block) — never a second copy.
 */
@Component({
  selector: 'app-seap-match-assistant',
  imports: [FormsModule, RouterLink, NgTemplateOutlet],
  template: `<section class="assistant" aria-label="Căutarea asistată AI">
    @if (checkingAvailability()) {
      <p class="status" role="status" aria-live="polite">Se pregătește asistentul…</p>
    } @else if (aiUnavailable()) {
      <div class="unavailable" role="status">
        <h2>Asistentul de potrivire este indisponibil momentan.</h2>
        <p class="muted">Caută manual: adaugă codurile CPV și județele, alege perioada, apoi rulează căutarea în SEAP. Rezultatele afișate nu se pierd.</p>
        <div class="actions">
          <button type="button" class="secondary" (click)="retryAvailability()">Încearcă din nou</button>
        </div>
      </div>
      <ng-container [ngTemplateOutlet]="criteriaEditor" />
    } @else if (!result()) {
      <h2 id="seap-ai-question">Ce licitații cauți?</h2>
      <p class="assistant-lead">Descrie în cuvintele tale ce vrei să găsești. Poți menționa domeniul, zona, valoarea sau alte criterii importante.</p>
      <textarea id="seap-ai-search-input" aria-labelledby="seap-ai-question" [(ngModel)]="input" rows="4" [attr.maxlength]="maxDescriptionLength"
        placeholder="Ex.: Lucrări de renovare și eficientizare energetică în Moldova, peste 500.000 lei."></textarea>
      <div class="actions">
        <button type="button" class="approve" (click)="start()" [disabled]="busy() || input.trim().length < minDescriptionLength">{{ busy() ? 'Analizez cerințele…' : 'Caută cu AI' }}</button>
      </div>
    } @else {
      <div class="workspace" [class.reviewing]="previewReady()">
        <section class="conversation" aria-label="Descrierea ta">
          <div class="user-message"><span>Ai descris:</span><p>{{ input }}</p></div>
          @for (entry of turns(); track $index) {
            <div class="history"><span>Clarificare {{ $index + 1 }}</span><p class="history-question">{{ entry.question }}</p><p><strong>Răspunsul tău:</strong> {{ entry.answer }}</p></div>
          }
          @if (clarificationQuestion()) {
            <div class="question"><span>Întrebare</span><h2>{{ clarificationQuestion() }}</h2>
              <label class="answer-label" for="seap-ai-answer">Răspunsul tău:</label>
              <div class="answer">
                <input id="seap-ai-answer" #answerInput [(ngModel)]="answer" (keyup.enter)="clarify()" placeholder="Scrie răspunsul" aria-label="Răspunsul tău">
                <button type="button" (click)="clarify()" [disabled]="busy() || !answer.trim()">{{ busy() ? 'Analizez cerințele…' : 'Răspunde' }}</button>
              </div>
            </div>
          }
        </section>
        <aside class="understanding">
          <div class="understanding-heading"><span aria-hidden="true">✓</span><div><p class="eyebrow">Interpretare AI</p><h2>Am înțeles că te interesează:</h2></div></div>
          @if (insufficientCriteria()) {
            <p class="review-note"><strong>Nu am reușit să identific suficiente criterii pentru această căutare.</strong></p>
            <p class="muted">Încearcă să precizezi domeniul, produsul/serviciul sau zona — sau adaugă direct codurile CPV și județele mai jos.</p>
            <div class="actions">
              <button type="button" class="approve" (click)="modify()">Încearcă din nou</button>
            </div>
            <ng-container [ngTemplateOutlet]="criteriaEditor" />
          } @else {
            <p class="review-note">{{ aiSummary() }}</p>
            <ng-container [ngTemplateOutlet]="criteriaEditor" />
            <div class="approval-actions">
              <button type="button" class="approve" (click)="requestSearch()" [disabled]="busy()">Caută licitații</button>
              <button type="button" class="secondary" (click)="modify()" [disabled]="busy()">Modifică</button>
            </div>
            <div class="save-default">
              <p class="save-title">Salvează pentru căutările viitoare</p>
              <div class="actions">
                <button type="button" class="link" (click)="saveDefaults()" [disabled]="saving()">{{ saving() ? 'Se salvează…' : 'Salvează ca preferințe implicite' }}</button>
                @if (!companyId()) { <a class="link" routerLink="/account/company/new">Adaugă firma pentru a salva preferințele</a> }
              </div>
              <p class="muted">Nu le salvăm automat — rămân doar în această căutare până apeși Salvează.</p>
            </div>
          }
        </aside>
      </div>
    }

    @if (showLiveSearch()) {
      <div class="seap-live-search" role="group" aria-label="Căutare în SEAP">
        <div class="live-search-heading"><strong>Caută anunțuri noi în SEAP</strong>
          <span>Verifică anunțurile publicate în perioada aleasă și le adaugă la rezultate.</span></div>
        <div class="live-search-row">
          <label for="seap-live-search-period">Perioadă</label>
          <select id="seap-live-search-period" [value]="period()" (change)="onPeriodChange($any($event.target).value)" aria-label="Perioada căutării în SEAP">
            <option value="current-year">Anul curent ({{ currentYear }})</option>
            <option value="all">Tot istoricul</option>
          </select>
          <button type="button" class="secondary" [class.approve]="aiUnavailable()" (click)="requestLiveSearch()" [disabled]="liveSearching() || searchBusy()">
            {{ liveSearching() ? 'Se caută în SEAP…' : 'Caută în SEAP' }}
          </button>
        </div>
        @if (!editorVisible()) {
          <p class="muted">@if (activeCriteriaLabel(); as label) { Filtre active: {{ label }} } @else { Fără filtre active — se caută toate anunțurile din perioada aleasă. }</p>
        }
        @if (liveSearchMessage()) { <p class="message" [class.error]="liveSearchError()" role="status">{{ liveSearchMessage() }}</p> }
      </div>
    }

    @if (message()) { <p class="message error" role="alert">{{ message() }}</p> }
    @if (savedMessage()) { <p class="message" role="status">{{ savedMessage() }}</p> }

    <!-- The ONE criteria editor of the page: the AI review, the “not enough criteria” result and the manual
         fallback (AI unavailable) all render this same block, and only one of those states is ever on screen. -->
    <ng-template #criteriaEditor>
      <section class="preview-group"><h3>Coduri CPV <span>{{ cpvPrefixes().length }}</span></h3>
        @if (cpvPrefixes().length) {
          <div class="chips">@for (prefix of cpvPrefixes(); track prefix) { <span class="chip">{{ prefix }}<button type="button" class="chip-remove" (click)="removeCpvPrefix(prefix)" [attr.aria-label]="'Șterge ' + prefix">×</button></span> }</div>
        } @else { <p class="muted">Niciun prefix CPV — toate domeniile.</p> }
        <p class="add-label">Adaugă cod CPV</p>
        <div class="criteria-add">
          <input [value]="cpvInput()" (input)="cpvInput.set($any($event.target).value)" (keyup.enter)="addCpvPrefix()" placeholder="ex. 45233000" aria-label="Adaugă prefix CPV">
          <button type="button" (click)="addCpvPrefix()" [disabled]="!canAddCpv()">Adaugă</button>
        </div>
      </section>
      <section class="preview-group"><h3>Județe <span>{{ counties().length }}</span></h3>
        @if (counties().length) {
          <div class="chips">@for (county of counties(); track county) { <span class="chip">{{ county }}<button type="button" class="chip-remove" (click)="removeCounty(county)" [attr.aria-label]="'Șterge ' + county">×</button></span> }</div>
        } @else { <p class="muted">Toată țara.</p> }
        <p class="add-label">Adaugă județ</p>
        <div class="criteria-add">
          <select [value]="countyDraft()" (change)="countyDraft.set($any($event.target).value)" aria-label="Alege județul de adăugat">
            <option value="">Alege județul</option>@for (county of availableCounties(); track county) { <option [value]="county">{{ county }}</option> }
          </select>
          <button type="button" (click)="addCounty()" [disabled]="!countyDraft()">Adaugă</button>
        </div>
      </section>
    </ng-template>
  </section>`,
  styleUrl: './seap-match-assistant.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SeapMatchAssistantComponent implements OnInit {
  private readonly service = inject(SeapService);
  private readonly host = inject(ElementRef<HTMLElement>);

  /** Company that owns the saved preferences. Resolved by the HOST — the assistant never fetches companies
   *  (architecture §8: no new companies[0] usage is introduced). */
  readonly companyId = input<string | null>(null);
  /** Deep-link text (`/seap/tenders?description=…`): at least minDescriptionLength auto-starts interpretation. */
  readonly initialDescription = input('');
  /** Criteria the host currently has active (saved preferences / last search). Used to SEED the manual editor
   *  when the AI is unavailable, so the chips on screen are exactly what „Caută în SEAP” will search. */
  readonly hostCpvPrefixes = input<string[]>([]);
  readonly hostCounties = input<string[]>([]);
  /** True once the host has finished resolving those criteria. The manual editor refuses to seed before that:
   *  seeding an unresolved (still empty) set would show „no filters” while the feed below is filtered. */
  readonly hostCriteriaLoaded = input(false);
  /** Human-readable summary of the host's active filters — shown by the live-search control when the panel shows
   *  no editor (describe state), so the user always knows what will be searched. */
  readonly activeCriteriaLabel = input<string | null>(null);
  /** Live on-demand SEAP import state, owned by the host (single-request pipeline). */
  readonly liveSearching = input(false);
  readonly searchBusy = input(false);
  readonly liveSearchMessage = input('');
  readonly liveSearchError = input(false);
  /** Criteria accepted by the user. The host applies them to its own state — there is no second search path. */
  @Output() readonly searchRequested = new EventEmitter<SeapAiCriteria>();
  /** „Caută în SEAP”: the panel's criteria (or null when it shows none) + the publication period, handed to the
   *  host's pre-existing on-demand import. */
  @Output() readonly liveSearchRequested = new EventEmitter<SeapLiveSearchRequest>();

  readonly minDescriptionLength = 10;
  readonly maxDescriptionLength = 4000;
  readonly currentYear = new Date().getFullYear();
  readonly countiesList = ROMANIAN_COUNTIES;
  readonly checkingAvailability = signal(true);
  readonly aiUnavailable = signal(false);
  readonly busy = signal(false);
  readonly saving = signal(false);
  readonly message = signal('');
  readonly hasError = signal(false);
  readonly savedMessage = signal('');
  readonly turns = signal<SeapClarificationTurn[]>([]);
  readonly result = signal<SeapTenderMatchResult | null>(null);
  /** Publication period of the live SEAP import — current year by default (pre-existing behaviour, kept). */
  readonly period = signal<SeapSearchPeriod>('current-year');
  /** Panel-local criteria: seeded from the interpretation, editable, applied only on „Caută licitații”. */
  readonly cpvPrefixes = signal<string[]>([]);
  readonly counties = signal<string[]>([]);
  readonly cpvInput = signal('');
  readonly countyDraft = signal('');
  input = '';
  answer = '';
  /** True once the manual editor was seeded from the host's active criteria (never seeds twice, never clobbers). */
  private manualSeedDone = false;
  /** True as soon as the user edits the manual editor — a late-arriving seed must never overwrite that edit. */
  private manualTouched = false;

  constructor() {
    // Manual fallback (AI unavailable): start the editor from the criteria the host already has active, so the
    // visible chips and the search that runs are the same thing. An AI interpretation (`result()`) always wins, and
    // the seed waits for `hostCriteriaLoaded` — the host resolves saved preferences asynchronously, and seeding
    // before that would display „no filters” while the feed below is filtered (and a click would clear them).
    effect(() => {
      const loaded = this.hostCriteriaLoaded();
      const cpvPrefixes = this.hostCpvPrefixes();
      const counties = this.hostCounties();
      if (!loaded || this.manualSeedDone || this.manualTouched || this.result() || !this.aiUnavailable()) return;
      this.cpvPrefixes.set([...cpvPrefixes]);
      this.counties.set([...counties]);
      this.manualSeedDone = true;
    });
  }

  private readonly answerInput = viewChild<ElementRef<HTMLInputElement>>('answerInput');
  readonly availableCounties = computed(() => this.countiesList.filter(county => !this.counties().includes(county)));
  readonly canAddCpv = computed(() => normalizeCpvPrefix(this.cpvInput()) !== null);
  /** The single question of the current turn, or '' when the interpretation is complete. */
  readonly clarificationQuestion = computed(() => {
    const result = this.result();
    return result?.clarificationNeeded ? result.clarificationQuestion ?? '' : '';
  });
  readonly previewReady = computed(() => { const result = this.result(); return !!result && !result.clarificationNeeded; });
  /** The AI extracted nothing usable (UX spec §7.6) — derived from the extraction, never from later user edits. */
  readonly insufficientCriteria = computed(() => {
    const result = this.result();
    return !!result && !result.clarificationNeeded
      && result.extractedCpvPrefixes.length === 0 && result.extractedCounties.length === 0;
  });
  readonly aiSummary = computed(() => this.result()?.summaryText ?? 'Am identificat aceste criterii din descrierea ta.');
  /** The criteria editor is on screen exactly once: the manual fallback (AI unavailable) or an AI preview. */
  readonly editorVisible = computed(() => this.aiUnavailable() || !!this.result());
  /** The live-search control is hidden only while the panel is busy or asking its one clarification question. */
  readonly showLiveSearch = computed(() => !this.checkingAvailability() && !this.busy() && !this.clarificationQuestion());

  ngOnInit(): void { this.checkAvailability(); }

  start(): void {
    const description = this.input.trim();
    if (description.length < this.minDescriptionLength || this.busy()) return;
    this.busy.set(true);
    this.clearFeedback();
    this.service.matchTenders(description, this.turns()).subscribe({
      next: value => this.apply(value),
      error: error => this.fail(error)
    });
  }

  clarify(): void {
    const question = this.clarificationQuestion();
    const answer = this.answer.trim();
    if (!question || !answer || this.busy()) return;
    this.turns.update(turns => [...turns, { question, answer }]);
    this.answer = '';
    this.busy.set(true);
    this.clearFeedback();
    this.service.matchTenders(this.input.trim(), this.turns()).subscribe({
      next: value => this.apply(value),
      error: error => this.fail(error)
    });
  }

  /** „Modifică” (UX spec §7.5): back to the description editor, keeping the text and the clarification history. */
  modify(): void { this.result.set(null); this.clearFeedback(); }

  addCpvPrefix(): void {
    const value = normalizeCpvPrefix(this.cpvInput());
    if (!value) return;
    this.manualTouched = true;
    this.cpvPrefixes.update(prefixes => prefixes.includes(value) ? prefixes : [...prefixes, value]);
    this.cpvInput.set('');
  }

  removeCpvPrefix(prefix: string): void {
    this.manualTouched = true;
    this.cpvPrefixes.update(prefixes => prefixes.filter(item => item !== prefix));
  }

  addCounty(): void {
    const value = normalizeCounty(this.countyDraft());
    if (!value) return;
    this.manualTouched = true;
    this.counties.update(counties => counties.includes(value) ? counties : [...counties, value]);
    this.countyDraft.set('');
  }

  removeCounty(county: string): void {
    this.manualTouched = true;
    this.counties.update(counties => counties.filter(item => item !== county));
  }

  /**
   * „Caută licitații”. Hands the accepted criteria to the host and stops there: no HTTP call, no profile write,
   * no result loading. The host writes them into the SAME state `load()` consumes, so the discovery engine stays
   * single (host `load()` → SeapTenderFilter → listTenders).
   */
  requestSearch(): void {
    if (!this.previewReady() || this.busy()) return;
    this.searchRequested.emit({ cpvPrefixes: [...this.cpvPrefixes()], counties: [...this.counties()] });
  }

  /** „Salvează ca preferințe implicite” — always an explicit action; without a company it only explains (UX §5C). */
  saveDefaults(): void {
    if (!this.previewReady() || this.saving()) return;
    this.savedMessage.set('');
    const companyId = this.companyId();
    if (!companyId) { this.savedMessage.set('Adaugă firma pentru a salva preferințele.'); return; }
    this.saving.set(true);
    this.clearFeedback();
    this.service.saveMatchProfile(companyId, this.cpvPrefixes(), this.counties()).subscribe({
      next: () => { this.saving.set(false); this.savedMessage.set('Preferințe salvate'); },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        const problem = error.error;
        this.message.set(problem?.errors?.match?.[0] ?? problem?.detail ?? 'Filtrele nu au putut fi salvate.');
        this.hasError.set(true);
        this.scrollError();
      }
    });
  }

  onPeriodChange(value: string): void { this.period.set(value === 'all' ? 'all' : 'current-year'); }

  /**
   * „Caută în SEAP”. Hands over the criteria the panel is showing (null in the describe state, where the panel
   * shows no criteria) plus the chosen publication period. The host owns the live import and runs exactly one
   * request for it — the panel never calls the API for results itself.
   */
  requestLiveSearch(): void {
    if (this.liveSearching() || this.searchBusy()) return;
    this.liveSearchRequested.emit({
      period: this.period(),
      criteria: this.editorVisible() ? { cpvPrefixes: [...this.cpvPrefixes()], counties: [...this.counties()] } : null
    });
  }

  retryAvailability(): void {
    this.checkingAvailability.set(true);
    this.aiUnavailable.set(false);
    this.checkAvailability();
  }

  private checkAvailability(): void {
    this.service.matchTenderAvailability().subscribe({
      next: value => {
        this.checkingAvailability.set(false);
        if (!value.enabled || !value.modelAvailable) { this.aiUnavailable.set(true); return; }
        const description = this.initialDescription().trim();
        if (description.length >= this.minDescriptionLength) { this.input = description; this.start(); }
      },
      error: () => { this.checkingAvailability.set(false); this.aiUnavailable.set(true); }
    });
  }

  private apply(value: SeapTenderMatchResult): void {
    this.result.set(value);
    this.cpvPrefixes.set([...value.extractedCpvPrefixes]);
    this.counties.set([...value.extractedCounties]);
    this.cpvInput.set('');
    this.countyDraft.set('');
    this.busy.set(false);
    if (value.clarificationNeeded) setTimeout(() => this.answerInput()?.nativeElement.focus());
  }

  private fail(error: HttpErrorResponse): void {
    this.busy.set(false);
    if (error.status === 503) { this.aiUnavailable.set(true); return; }
    const problem = error.error;
    this.message.set(problem?.errors?.match?.[0] ?? problem?.detail ?? 'Nu am putut procesa descrierea. Încearcă din nou.');
    this.hasError.set(true);
    this.scrollError();
  }

  private clearFeedback(): void { this.message.set(''); this.hasError.set(false); this.savedMessage.set(''); }

  private scrollError(): void {
    setTimeout(() => {
      const target = this.host.nativeElement.querySelector('[role="alert"]');
      // jsdom (unit tests) does not implement scrollIntoView — never assume it exists.
      if (target instanceof HTMLElement && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }
}