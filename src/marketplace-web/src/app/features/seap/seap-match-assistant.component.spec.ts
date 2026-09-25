import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { SeapService, SeapTenderMatchResult } from '../../core/seap/seap.service';
import { SeapLiveSearchRequest, SeapMatchAssistantComponent } from './seap-match-assistant.component';

describe('SeapMatchAssistantComponent', () => {
  const ready: SeapTenderMatchResult = {
    clarificationNeeded: false, clarificationQuestion: null,
    extractedCpvPrefixes: ['45233000'], extractedCountyCodes: ['IS'], extractedCounties: ['Iași'],
    summaryText: 'Am identificat interes pentru lucrări de drumuri.',
    provider: 'OpenAI', model: 'test', promptVersion: 'test', inputTokens: 1, outputTokens: 1
  };
  const clarifying: SeapTenderMatchResult = {
    ...ready, clarificationNeeded: true, clarificationQuestion: 'În ce județe cauți licitații?',
    extractedCpvPrefixes: [], extractedCountyCodes: [], extractedCounties: [], summaryText: null
  };
  const empty: SeapTenderMatchResult = { ...ready, extractedCpvPrefixes: [], extractedCountyCodes: [], extractedCounties: [] };
  const description = 'Căutăm licitații pentru lucrări de drumuri și poduri în zona Moldovei.';

  function setup(options: { availability?: ReturnType<typeof vi.fn>; matchTenders?: ReturnType<typeof vi.fn>; saveMatchProfile?: ReturnType<typeof vi.fn> } = {}) {
    const availability = options.availability ?? vi.fn().mockReturnValue(of({ enabled: true, modelAvailable: true }));
    const matchTenders = options.matchTenders ?? vi.fn().mockReturnValue(of(ready));
    const saveMatchProfile = options.saveMatchProfile ?? vi.fn().mockReturnValue(of({ companyId: 'company-1', cpvPrefixes: ['45233000'], counties: ['Iași'] }));
    TestBed.configureTestingModule({
      imports: [SeapMatchAssistantComponent],
      providers: [
        provideRouter([]),
        { provide: SeapService, useValue: { matchTenderAvailability: availability, matchTenders, saveMatchProfile } }
      ]
    });
    const fixture = TestBed.createComponent(SeapMatchAssistantComponent);
    return { fixture, component: fixture.componentInstance, matchTenders, saveMatchProfile, availability };
  }

  const buttonWith = (fixture: ReturnType<typeof setup>['fixture'], label: string) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.trim().includes(label))!;

  const textOf = (fixture: ReturnType<typeof setup>['fixture']) => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('shows the manual criteria editor once when the AI is unavailable', () => {
    const { fixture } = setup({ availability: vi.fn().mockReturnValue(of({ enabled: true, modelAvailable: false })) });
    fixture.componentRef.setInput('hostCpvPrefixes', ['45233000']);
    fixture.componentRef.setInput('hostCounties', ['Suceava']);
    fixture.componentRef.setInput('hostCriteriaLoaded', true);
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Asistentul de potrivire este indisponibil momentan.');
    // The manual fallback IS the criteria editor — displayed exactly once, seeded from the host's active criteria
    // (never twice, and never a separate collapsed filter block).
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('input[aria-label="Adaugă prefix CPV"]').length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('select[aria-label="Alege județul de adăugat"]').length).toBe(1);
    expect(textOf(fixture)).toContain('45233000');
    expect(textOf(fixture)).toContain('Suceava');
    // The live SEAP search is that state's primary control and keeps the current-year default.
    const period = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select[aria-label="Perioada căutării în SEAP"]')!;
    expect(period.options[period.selectedIndex].textContent).toContain(String(new Date().getFullYear()));
    expect((fixture.nativeElement as HTMLElement).querySelector('.seap-live-search button.approve')).toBeTruthy();
    expect(buttonWith(fixture, 'Încearcă din nou')).toBeTruthy();
  });

  it('hands „Caută în SEAP” to the host with the criteria it shows and the chosen period', () => {
    const { fixture, component } = setup({ availability: vi.fn().mockReturnValue(of({ enabled: true, modelAvailable: false })) });
    const requests: SeapLiveSearchRequest[] = [];
    component.liveSearchRequested.subscribe(request => requests.push(request));
    fixture.componentRef.setInput('hostCpvPrefixes', ['45233000']);
    fixture.componentRef.setInput('hostCounties', ['Suceava']);
    fixture.componentRef.setInput('hostCriteriaLoaded', true);
    fixture.detectChanges();

    component.cpvInput.set('90910000');
    component.addCpvPrefix();
    fixture.detectChanges();
    buttonWith(fixture, 'Caută în SEAP').click();

    expect(requests).toEqual([{
      period: 'current-year',
      criteria: { cpvPrefixes: ['45233000', '90910000'], counties: ['Suceava'] }
    }]);

    const period = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select[aria-label="Perioada căutării în SEAP"]')!;
    period.value = 'all';
    period.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    buttonWith(fixture, 'Caută în SEAP').click();

    expect(requests[1].period).toBe('all');
    expect(requests[1].criteria?.cpvPrefixes).toEqual(['45233000', '90910000']);
  });

  it('seeds the manual editor only once the host reports its criteria as loaded (no empty-criteria race)', () => {
    const { fixture } = setup({ availability: vi.fn().mockReturnValue(of({ enabled: true, modelAvailable: false })) });
    fixture.componentRef.setInput('hostCpvPrefixes', ['45233000']);
    fixture.componentRef.setInput('hostCounties', ['Suceava']);
    fixture.detectChanges();

    // The host has not resolved its saved preferences yet: the editor must NOT claim „no filters” (the feed below
    // is filtered) — it stays unseeded until the host says the criteria are loaded.
    expect(textOf(fixture)).not.toContain('45233000');
    expect(textOf(fixture)).toContain('Niciun prefix CPV — toate domeniile.');

    fixture.componentRef.setInput('hostCriteriaLoaded', true);
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('45233000');
    expect(textOf(fixture)).toContain('Suceava');
  });

  it('shows no criteria editor while the AI is available and asks the host for its active filters', () => {
    const { fixture, component } = setup();
    const requests: SeapLiveSearchRequest[] = [];
    component.liveSearchRequested.subscribe(request => requests.push(request));
    fixture.componentRef.setInput('activeCriteriaLabel', 'județe: Suceava');
    fixture.detectChanges();

    // Describe state: the criteria editor is not rendered at all (one editor for the whole page).
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('input[aria-label="Adaugă prefix CPV"]').length).toBe(0);
    expect(textOf(fixture)).toContain('Filtre active: județe: Suceava');
    buttonWith(fixture, 'Caută în SEAP').click();

    // No criteria are handed over: the host keeps whatever it already has active.
    expect(requests).toEqual([{ period: 'current-year', criteria: null }]);
  });

  it('auto-starts from a deep-linked description, asks one clarification then shows the preview', () => {
    const matchTenders = vi.fn().mockReturnValueOnce(of(clarifying)).mockReturnValueOnce(of(ready));
    const { fixture, component } = setup({ matchTenders });
    fixture.componentRef.setInput('initialDescription', description);
    fixture.detectChanges();

    expect(matchTenders).toHaveBeenCalledWith(expect.stringContaining('drumuri'), []);
    expect(textOf(fixture)).toContain('Ai descris:');
    expect(textOf(fixture)).toContain('În ce județe cauți licitații?');

    const answer = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[aria-label="Răspunsul tău"]')!;
    answer.value = 'În Moldova.';
    answer.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    buttonWith(fixture, 'Răspunde').click();
    fixture.detectChanges();

    expect(matchTenders).toHaveBeenLastCalledWith(expect.stringContaining('drumuri'),
      [{ question: 'În ce județe cauți licitații?', answer: 'În Moldova.' }]);
    expect(component.turns()).toHaveLength(1);
    expect(textOf(fixture)).toContain('Am înțeles că te interesează:');
    expect(textOf(fixture)).toContain('45233000');
    expect(textOf(fixture)).toContain('Iași');
    expect(component.previewReady()).toBe(true);
  });

  it('lets the user edit the criteria and normalizes what is added', () => {
    const { fixture, component } = setup();
    fixture.componentRef.setInput('initialDescription', description);
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-label="Șterge Iași"]')!.click();
    fixture.detectChanges();
    expect(component.counties()).toEqual([]);

    component.countyDraft.set('Cluj-Napoca');
    component.addCounty();
    component.cpvInput.set('45.233.000');
    component.addCpvPrefix();
    fixture.detectChanges();

    expect(component.counties()).toEqual(['Cluj']);
    expect(component.cpvPrefixes()).toEqual(['45233000']);
  });

  it('emits the criteria for the host engine and never writes the profile implicitly', () => {
    const { fixture, component, saveMatchProfile } = setup();
    const requested = vi.fn();
    component.searchRequested.subscribe(requested);
    fixture.componentRef.setInput('initialDescription', description);
    fixture.detectChanges();

    component.countyDraft.set('Cluj');
    component.addCounty();
    buttonWith(fixture, 'Caută licitații').click();

    expect(requested).toHaveBeenCalledWith({ cpvPrefixes: ['45233000'], counties: ['Iași', 'Cluj'] });
    expect(saveMatchProfile).not.toHaveBeenCalled();
  });

  it('returns to the description editor on Modifică, keeping the text and the turns', () => {
    const matchTenders = vi.fn().mockReturnValueOnce(of(clarifying)).mockReturnValueOnce(of(ready));
    const { fixture, component } = setup({ matchTenders });
    fixture.componentRef.setInput('initialDescription', description);
    fixture.detectChanges();
    component.answer = 'În Moldova.';
    component.clarify();
    fixture.detectChanges();

    buttonWith(fixture, 'Modifică').click();
    fixture.detectChanges();

    expect(component.result()).toBeNull();
    expect(component.previewReady()).toBe(false);
    expect(component.turns()).toHaveLength(1);
    expect(component.input).toContain('drumuri');
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>('textarea')).toBeTruthy();
  });

  it('saves the criteria as company preferences only on an explicit action', () => {
    const saveMatchProfile = vi.fn().mockReturnValue(of({ companyId: 'company-1', cpvPrefixes: ['45233000'], counties: ['Iași'] }));
    const { fixture, component } = setup({ saveMatchProfile });
    fixture.componentRef.setInput('companyId', 'company-1');
    fixture.componentRef.setInput('initialDescription', description);
    fixture.detectChanges();

    component.saveDefaults();
    fixture.detectChanges();

    expect(saveMatchProfile).toHaveBeenCalledWith('company-1', ['45233000'], ['Iași']);
    expect(textOf(fixture)).toContain('Preferințe salvate');
  });

  it('explains that a company is needed to save preferences and still allows searching', () => {
    const { fixture, component, saveMatchProfile } = setup();
    const requested = vi.fn();
    component.searchRequested.subscribe(requested);
    fixture.componentRef.setInput('initialDescription', description);
    fixture.detectChanges();

    component.saveDefaults();
    fixture.detectChanges();

    expect(saveMatchProfile).not.toHaveBeenCalled();
    expect(component.savedMessage()).toBe('Adaugă firma pentru a salva preferințele.');
    expect(textOf(fixture)).toContain('Adaugă firma pentru a salva preferințele.');
    component.requestSearch();
    expect(requested).toHaveBeenCalledTimes(1);
  });

  it('reports when the AI could not extract enough criteria', () => {
    const { fixture } = setup({ matchTenders: vi.fn().mockReturnValue(of(empty)) });
    fixture.componentRef.setInput('initialDescription', description);
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Nu am reușit să identific suficiente criterii pentru această căutare.');
    expect(textOf(fixture)).toContain('Încearcă să precizezi domeniul, produsul/serviciul sau zona');
    expect(textOf(fixture)).not.toContain('Caută licitații');
    // The editor is displayed right here instead of a „Filtre avansate” shortcut to a separate block.
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('input[aria-label="Adaugă prefix CPV"]').length).toBe(1);
  });

  it('switches to the unavailable state when the interpretation answers with 503', () => {
    const { fixture, component } = setup({ matchTenders: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 }))) });
    fixture.componentRef.setInput('initialDescription', description);
    fixture.detectChanges();

    expect(component.aiUnavailable()).toBe(true);
  });

  it('surfaces the API rule message when the interpretation is rejected', () => {
    const { fixture, component } = setup({
      matchTenders: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { errors: { match: ['Descrierea este prea vagă.'] } } })))
    });
    fixture.componentRef.setInput('initialDescription', description);
    fixture.detectChanges();

    expect(component.message()).toBe('Descrierea este prea vagă.');
    expect(component.busy()).toBe(false);
  });

  it('never sends two concurrent interpretations', () => {
    const pending = new Subject<SeapTenderMatchResult>();
    const matchTenders = vi.fn().mockReturnValue(pending.asObservable());
    const { fixture, component } = setup({ matchTenders });
    fixture.detectChanges();

    component.input = description;
    component.start();
    component.start();

    expect(matchTenders).toHaveBeenCalledTimes(1);
  });

  it('keeps the AI button disabled for a short description and never submits from the textarea', () => {
    const { fixture, matchTenders } = setup();
    fixture.detectChanges();

    const button = buttonWith(fixture, 'Caută cu AI');
    expect(button.disabled).toBe(true);

    const textarea = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>('textarea')!;
    textarea.value = description;
    textarea.dispatchEvent(new Event('input'));
    textarea.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    fixture.detectChanges();

    expect(matchTenders).not.toHaveBeenCalled();
    expect(button.disabled).toBe(false);
  });
});