import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProfileService } from '../../core/profiles/profile.service';
import { SeapCriteriaHandoffService } from '../../core/seap/seap-criteria-handoff.service';
import { SeapAiCriteria, SeapMatchAssistantComponent } from './seap-match-assistant.component';

/**
 * `/seap/match` — the standalone AI search page, kept for deep links and compatibility.
 *
 * Group 3 turns it into a thin wrapper around SeapMatchAssistantComponent, so this route and the embedded panel
 * in Anunțuri SEAP share ONE implementation. The wrapper owns only the page chrome, the company context and the
 * navigation handoff: it never interprets, never loads tenders and never writes the profile.
 */
@Component({
  selector: 'app-seap-onboarding-chat',
  imports: [RouterLink, SeapMatchAssistantComponent],
  template: `<main class="intake-shell">
    <a class="back" routerLink="/seap/tenders">← Anunțuri SEAP</a>
    <header><div class="assistant-title"><span aria-hidden="true">⚑</span><div><p class="eyebrow">Potrivire anunțuri</p><h1>Descrie ce licitații cauți</h1></div></div>
      <p>Spune în cuvinte simple ce anunțuri te interesează (domeniu, zonă). Transformăm descrierea în filtre: coduri CPV și județe.</p></header>
    <app-seap-match-assistant [companyId]="companyId()" [initialDescription]="description()"
      (searchRequested)="openResults($event)" (manualSearchRequested)="openFeed()" />
  </main>`,
  styleUrl: './seap-onboarding-chat.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SeapOnboardingChatComponent {
  private readonly profiles = inject(ProfileService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly handoff = inject(SeapCriteriaHandoffService);
  /** Deep link support: /seap/match?description=… prefills and auto-starts the assistant. */
  readonly description = signal(this.route.snapshot.queryParamMap.get('description') ?? '');
  /** MVP single-company semantics: the first represented company owns the saved preferences. */
  readonly companyId = signal<string | null>(null);

  constructor() {
    this.profiles.getMyCompanies().subscribe({
      next: companies => this.companyId.set(companies[0]?.id ?? null),
      error: () => this.companyId.set(null)
    });
  }

  /**
   * Hands the accepted criteria to the feed through the transient, single-consumption holder — nothing is written
   * to the profile and nothing is persisted — then opens Anunțuri SEAP, where the feed applies them to the SAME
   * search state the manual filters use. Group 4 replaces this with URL criteria.
   */
  openResults(criteria: SeapAiCriteria): void {
    this.handoff.provide(criteria);
    void this.router.navigate(['/seap/tenders']);
  }

  /** The AI path is closed or the user prefers manual control: open the feed with its manual filters. */
  openFeed(): void {
    void this.router.navigate(['/seap/tenders']);
  }
}