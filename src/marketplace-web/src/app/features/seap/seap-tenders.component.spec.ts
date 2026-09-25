import { registerLocaleData } from '@angular/common';
import localeRo from '@angular/common/locales/ro';
import { Component, computed } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { By } from '@angular/platform-browser';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { CompanyVaultService, SpecificationBidResult } from '../../core/companies/company-vault.service';
import { ProfileService } from '../../core/profiles/profile.service';
import { SeapService, SeapTender, SeapTenderMatchResult } from '../../core/seap/seap.service';
import { SeapMatchAssistantComponent } from './seap-match-assistant.component';
import { SupplierSettingsService } from '../../core/suppliers/supplier-settings.service';
import { SeapTendersComponent } from './seap-tenders.component';

registerLocaleData(localeRo);

/**
 * Router host for the deep-link test: the feed reads `?description=` while the route activates, which only
 * happens when the router itself creates the component.
 */
@Component({ selector: 'app-feed-host', template: '<router-outlet />', imports: [RouterOutlet] })
class FeedHostComponent {}

describe('SeapTendersComponent', () => {
  beforeEach(() => localStorage.setItem('compaspot.language', 'ro'));
  beforeEach(() => {
    // The assistant's availability mock is shared by every test that spreads `assistantSeapCalls`: reset it so the
    // AI-unavailable tests never leak into the next test.
    assistantSeapCalls.matchTenderAvailability.mockReturnValue(of({ enabled: true, modelAvailable: true }));
  });
  afterEach(() => localStorage.removeItem('compaspot.language'));

  const company = { id: 'company-1', name: 'SC Test', role: 'Proprietar' as const };
  const constructii = { id: 'cat-constructii', verticalId: 'v1', parentId: null, name: 'Construcții', slug: 'constructii' };
  const transport = { id: 'cat-transport', verticalId: 'v1', parentId: null, name: 'Transport și logistică', slug: 'transport-logistica' };
  const usableDoc = {
    id: 'd1', fileName: 'certificari.pdf', documentType: 'PDF',
    extracted: true, pageCount: 5, chunkCount: 18, uploadedAt: '2026-08-01T10:00:00Z'
  };

  const tender: SeapTender = {
    id: 'tender-1', seapExternalId: 'CN-1', title: 'Lucrări de construcții', description: null,
    cpvCodes: ['45200000-1'], cpvNames: ['Montare de garduri'], county: 'Cluj',
    categoryId: 'cat-constructii', category: { id: 'cat-constructii', name: 'Construcții' },
    estimatedValue: 1000, currency: 'RON', buyerName: 'Primăria Cluj',
    publicationDate: '2026-08-01T10:00:00Z', deadline: '2026-09-01T10:00:00Z',
    status: 'ReadyForBidding', proposalTitle: null, technicalProposalUrl: null, billOfQuantitiesUrl: null, attachments: []
  };

  /** Group 3: the embedded AI assistant calls the match endpoints, so every SeapService mock spreads these. */
  const assistantSeapCalls = {
    matchTenderAvailability: vi.fn().mockReturnValue(of({ enabled: true, modelAvailable: true })),
    matchTenders: vi.fn(),
    saveMatchProfile: vi.fn()
  };

  const profiles = {
    getMyCompanies: vi.fn().mockReturnValue(of([company])),
    getSupplier: vi.fn().mockReturnValue(of({ county: 'Cluj', marketRadiusKm: 30 }))
  };
  const settings = {
    getSupplierCategories: vi.fn().mockReturnValue(of({ categoryIds: [constructii.id, transport.id] })),
    getCategories: vi.fn().mockReturnValue(of([constructii, transport]))
  };
  const specResult: SpecificationBidResult = {
    documentId: 'spec-1', fileName: 'caiet.pdf', documentUrl: '/storage/specs/caiet.pdf', markdown: '# Cerințe',
    proposalTitle: 'Ofertă tehnică — Lucrări de construcții', technicalProposalUrl: '/storage/bids/propunere.docx',
    billOfQuantitiesUrl: '/storage/bids/deviz.xlsx', shadowMode: true, generatedAt: '2026-08-26T16:00:00Z'
  };

  function setup(listTenders: ReturnType<typeof vi.fn>, isAdmin = true) {
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => isAdmin) } },
        { provide: CompanyVaultService, useValue: { list: vi.fn().mockReturnValue(of([])), uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    return TestBed.createComponent(SeapTendersComponent);
  }

  /**
   * Group 3 Part 2: the manual criteria editor + the „Caută în SEAP” control live INSIDE the AI panel, and the
   * editor is displayed when the AI is unavailable. These helpers reach them the way a user would.
   */
  function withoutAssistant() {
    assistantSeapCalls.matchTenderAvailability.mockReturnValue(of({ enabled: true, modelAvailable: false }));
  }

  const assistantOf = (fixture: ComponentFixture<SeapTendersComponent>) =>
    fixture.debugElement.query(By.directive(SeapMatchAssistantComponent)).componentInstance as SeapMatchAssistantComponent;

  const buttonWith = (fixture: ComponentFixture<SeapTendersComponent>, label: string) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.trim().includes(label))!;

  const textOf = (fixture: ComponentFixture<SeapTendersComponent>) => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('renders one SEAP search surface — the marketplace Category filter and the duplicated manual block are gone', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const fixture = setup(listTenders);
    fixture.detectChanges();

    const text = textOf(fixture);
    // The SEAP page is isolated from the B2B Category entity: no product-category checkboxes.
    expect(text).not.toContain('Categoriile firmei');
    expect(text).not.toContain('Filtrează după categoriile firmei');
    // The duplicated manual block („Filtre SEAP” + its own CPV/county editor + „Salvează filtrele”) was removed:
    // criteria are edited in the AI panel only, and the marketplace radius filter is not part of SEAP any more.
    expect((fixture.nativeElement as HTMLElement).querySelector('details.filters')).toBeNull();
    expect(text).not.toContain('Filtre SEAP');
    expect(text).not.toContain('Salvează filtrele');
    expect(text).not.toContain('Doar anunțurile în raza de');
    // The tender card shows the derived county and category.
    expect(text).toContain('Cluj');
    expect(text).toContain('Montare de garduri');
    // The first fetch carries ONLY SEAP criteria — no radius, no supplier county.
    expect(listTenders).toHaveBeenCalledWith({ cpvPrefixes: [], counties: [], status: 'ReadyForBidding' });
  });

  it('searches the criteria edited in the panel through the single feed pipeline', () => {
    withoutAssistant();
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const fixture = setup(listTenders);
    fixture.detectChanges();
    listTenders.mockClear();

    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[aria-label="Adaugă prefix CPV"]')!;
    input.value = '45233000';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const cpvRow = input.closest('.criteria-add') as HTMLElement;
    (Array.from(cpvRow.querySelectorAll('button')).find(button => !button.disabled)!).click();
    fixture.detectChanges();
    // Editing alone changes nothing: the criteria reach the feed on the explicit search action.
    expect(listTenders).not.toHaveBeenCalled();
    expect(textOf(fixture)).toContain('45233000');

    buttonWith(fixture, 'Caută în SEAP').click();
    fixture.detectChanges();

    // ONE request carries the edited criteria: the live import, not a second criteria pipeline.
    expect(listTenders).toHaveBeenCalledTimes(1);
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({
      search: true, cpvPrefixes: ['45233000'], counties: []
    }));
  });

  it('never sends the marketplace radius filter to the SEAP feed', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const fixture = setup(listTenders);
    fixture.detectChanges();

    expect(listTenders).toHaveBeenLastCalledWith({ cpvPrefixes: [], counties: [], status: 'ReadyForBidding' });
    buttonWith(fixture, 'Caută în SEAP').click();
    fixture.detectChanges();

    expect(listTenders).toHaveBeenLastCalledWith(expect.not.objectContaining({ radiusKm: expect.anything() }));
    expect(listTenders).toHaveBeenLastCalledWith(expect.not.objectContaining({ county: expect.anything() }));
  });

  it('still lists tenders when the user has no company (no filters shown)', () => {
    const profilesWithoutCompany = { getMyCompanies: vi.fn().mockReturnValue(of([])) };
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profilesWithoutCompany },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => true) } },
        { provide: CompanyVaultService, useValue: { uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain('Lucrări de construcții');
    expect(listTenders).toHaveBeenCalled();
  });

  it('shows the Caiet de sarcini upload section to administrators', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const admin = setup(listTenders, true);
    admin.detectChanges();
    expect((admin.nativeElement as HTMLElement).textContent ?? '').toContain('Caiet de sarcini');
  });

  it('hides the Caiet de sarcini upload section from non-administrators', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const regular = setup(listTenders, false);
    regular.detectChanges();
    expect((regular.nativeElement as HTMLElement).textContent ?? '').not.toContain('Caiet de sarcini');
  });

  it('uploads a Caiet de sarcini and downloads the generated proposal files', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const uploadSpecification = vi.fn().mockReturnValue(of(specResult));
    const generateFromSpecification = vi.fn();
    const getSpecificationProgress = vi.fn().mockReturnValue(of({ stage: 'Generating', message: 'Etapa 2/3 — Claude redactează…' }));
    const downloadGeneratedFile = vi.fn().mockReturnValue(of(new Blob(['content'])));
    // jsdom does not implement object URLs or crypto.randomUUID; stub them so the download path is exercised.
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock'), configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    Object.defineProperty(crypto, 'randomUUID', { value: vi.fn(() => 'req-1234'), configurable: true });
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => true) } },
        { provide: CompanyVaultService, useValue: { uploadSpecification, generateFromSpecification, getSpecificationProgress, downloadGeneratedFile } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.onSpecFileSelected(new File(['pdf'], 'caiet.pdf', { type: 'application/pdf' }));
    fixture.detectChanges();

    let buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'));
    buttons.find(button => button.textContent?.includes('Încarcă'))?.click();
    fixture.detectChanges();

    expect(uploadSpecification).toHaveBeenCalledWith(company.id, expect.any(File), 'req-1234');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Ofertă tehnică');
    expect(text).toContain('Descarcă propunerea tehnică (.docx)');
    expect(text).toContain('Descarcă lista de cantități (.xlsx)');

    buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons.find(button => button.textContent?.includes('Descarcă propunerea tehnică'))?.disabled).toBe(true);

    const acceptance = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.acceptance input');
    acceptance!.click();
    fixture.detectChanges();

    buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'));
    buttons.find(button => button.textContent?.includes('Descarcă propunerea tehnică'))?.click();
    expect(downloadGeneratedFile).toHaveBeenCalledWith(company.id, specResult.documentId, 'TechnicalProposal');
    buttons.find(button => button.textContent?.includes('Descarcă lista de cantități'))?.click();
    expect(downloadGeneratedFile).toHaveBeenCalledWith(company.id, specResult.documentId, 'BillOfQuantities');
  });

  it('shows a friendly error when the pipeline fails with a backend ProblemDetails detail', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const errorResponse = { error: { detail: 'PDF-ul pare scanat ilizibil sau protejat (textul extras este insuficient).' } };
    const uploadSpecification = vi.fn().mockReturnValue(throwError(() => errorResponse));
    const getSpecificationProgress = vi.fn().mockReturnValue(of({ stage: 'Failed', message: 'PDF-ul pare scanat ilizibil sau protejat.' }));
    Object.defineProperty(crypto, 'randomUUID', { value: vi.fn(() => 'req-fail'), configurable: true });
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => true) } },
        { provide: CompanyVaultService, useValue: { uploadSpecification, generateFromSpecification: vi.fn(), getSpecificationProgress, downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.onSpecFileSelected(new File(['pdf'], 'scan.pdf', { type: 'application/pdf' }));
    fixture.detectChanges();

    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'));
    buttons.find(button => button.textContent?.includes('Încarcă'))?.click();
    fixture.detectChanges();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('scanat ilizibil sau protejat');
    expect(uploadSpecification).toHaveBeenCalledWith(company.id, expect.any(File), 'req-fail');
  });


  it('loads saved SEAP profile filters and passes them to the first fetch', async () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const profilesWithFilters = {
      getMyCompanies: vi.fn().mockReturnValue(of([company])),
      getSupplier: vi.fn().mockReturnValue(of({ county: 'Cluj', marketRadiusKm: 30, seapCpvPrefixes: ['45233000'], seapCounties: ['Cluj'] }))
    };
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profilesWithFilters },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    // Saved profile filters are active from the very first fetch (no re-entry into the chat).
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ cpvPrefixes: ['45233000'], counties: ['Cluj'] }));
    // …and they are handed to the AI panel as the starting point of its manual editor.
    expect(assistantOf(fixture).hostCpvPrefixes()).toEqual(['45233000']);
    expect(assistantOf(fixture).hostCounties()).toEqual(['Cluj']);
    expect((fixture.nativeElement as HTMLElement).querySelector('app-seap-match-assistant')).toBeTruthy();
  });

  it('has no second save path — the AI panel is the only place that persists preferences', async () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const saveMatchProfile = vi.fn().mockReturnValue(of({ companyId: company.id, cpvPrefixes: ['45233000'], counties: ['Cluj'] }));
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { ...assistantSeapCalls, listTenders, saveMatchProfile } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    // The feed owns no PUT of its own any more: „Salvează ca preferințe implicite” exists only in the panel.
    expect(textOf(fixture)).not.toContain('Salvează filtrele');
    buttonWith(fixture, 'Caută în SEAP').click();
    fixture.componentInstance.applyAiCriteria({ cpvPrefixes: ['45233000'], counties: ['Cluj'] });
    fixture.detectChanges();
    expect(saveMatchProfile).not.toHaveBeenCalled();
  });


  it('explains the active filters in the empty state', async () => {
    const listTenders = vi.fn().mockReturnValue(of([]));
    const profilesWithFilters = {
      getMyCompanies: vi.fn().mockReturnValue(of([company])),
      getSupplier: vi.fn().mockReturnValue(of({ county: 'Cluj', marketRadiusKm: 30, seapCpvPrefixes: [], seapCounties: ['Cluj'] }))
    };
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profilesWithFilters },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Nu există anunțuri potrivite.');
    expect(text).toContain('Filtre active: județe: Cluj');
  });

  it('adds a county in the panel editor and does not offer already-selected ones in the dropdown', async () => {
    withoutAssistant();
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const profilesWithFilters = {
      getMyCompanies: vi.fn().mockReturnValue(of([company])),
      getSupplier: vi.fn().mockReturnValue(of({ county: 'Cluj', marketRadiusKm: 30, seapCpvPrefixes: [], seapCounties: ['Cluj'] }))
    };
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profilesWithFilters },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select[aria-label="Alege județul de adăugat"]')!;
    const optionsBefore = Array.from(select.options).map(option => option.textContent?.trim());
    expect(optionsBefore).not.toContain('Cluj');
    expect(optionsBefore).toContain('Vâlcea');

    select.value = 'Iași';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const countyRow = select.closest('.criteria-add') as HTMLElement;
    (Array.from(countyRow.querySelectorAll('button')).find(button => !button.disabled)!).click();
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Iași');
    const optionsAfter = Array.from(select.options).map(option => option.textContent?.trim());
    expect(optionsAfter).not.toContain('Iași');

    buttonWith(fixture, 'Caută în SEAP').click();
    fixture.detectChanges();
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({
      search: true, counties: ['Cluj', 'Iași'], cpvPrefixes: []
    }));
  });

  it('removes a chip in the panel editor and searches with the remaining criteria', async () => {
    withoutAssistant();
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const profilesWithFilters = {
      getMyCompanies: vi.fn().mockReturnValue(of([company])),
      getSupplier: vi.fn().mockReturnValue(of({ county: 'Cluj', marketRadiusKm: 30, seapCpvPrefixes: [], seapCounties: ['Cluj'] }))
    };
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profilesWithFilters },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    const removeButton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.getAttribute('aria-label') === 'Șterge Cluj')!;
    removeButton.click();
    fixture.detectChanges();
    buttonWith(fixture, 'Caută în SEAP').click();
    fixture.detectChanges();

    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ counties: [], cpvPrefixes: [], search: true }));
  });

  it('searches SEAP with the active parameters, the discovery status and the current-year window', async () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const fixture = setup(listTenders);
    fixture.detectChanges();

    buttonWith(fixture, 'Caută în SEAP').click();
    fixture.detectChanges();

    const year = new Date().getFullYear();
    expect(listTenders).toHaveBeenLastCalledWith({
      search: true,
      from: `${year}-01-01`,
      to: `${year}-12-31`,
      status: 'ReadyForBidding',
      cpvPrefixes: [],
      counties: []
    });
  });

  it('does not render the top-of-page vault prompt — the CTA moved into the offer tab', async () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => true) } },
        { provide: CompanyVaultService, useValue: { list: vi.fn().mockReturnValue(of([])), uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    const searchButton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Caută în SEAP'))!;
    searchButton.click();
    fixture.detectChanges();

    // The old top-of-page banner is gone (even with an empty vault); the search itself still runs.
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Pentru a asigura că ofertarea are cele mai mari șanse de reușită');
    expect(text).not.toContain('Link la Depozit de Documente');
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ search: true }));
  });

  it('switches between the discovery and history tabs and re-fetches with the matching status', async () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const fixture = setup(listTenders);
    fixture.detectChanges();

    // Default tab: „Caută anunțuri SEAP" — the discovery feed requests only ready-to-bid tenders.
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'ReadyForBidding' }));

    const historyTab = Array.from(fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Oferte Generate'))!;
    expect(historyTab).toBeTruthy();
    historyTab.click();
    fixture.detectChanges();

    // „Oferte Generate" is the company history — the feed requests only tenders with a generated offer.
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'BidGenerated' }));
    expect(historyTab.getAttribute('aria-selected')).toBe('true');

    const searchTab = Array.from(fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Caută anunțuri SEAP'))!;
    searchTab.click();
    fixture.detectChanges();
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'ReadyForBidding' }));
  });

  it('keeps the list visible and shows non-blocking skeleton rows while a search is in flight', async () => {
    const search$ = new Subject<SeapTender[]>();
    const listTenders = vi.fn()
      .mockReturnValueOnce(of([tender]))
      .mockReturnValue(search$);
    const fixture = setup(listTenders);
    fixture.detectChanges();

    buttonWith(fixture, 'Caută în SEAP').click();
    fixture.detectChanges();

    // The previous results stay rendered (no page blanking) and skeleton rows + a status note give feedback.
    expect(fixture.nativeElement.querySelectorAll('.skeleton-card').length).toBeGreaterThan(0);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Căutăm în SEAP');
    expect(text).toContain('Lucrări de construcții');

    search$.next([tender]);
    search$.complete();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.skeleton-card').length).toBe(0);
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain('Căutarea în SEAP s-a încheiat');
  });

  it('opens a notice straight from its SEAP number via the direct-hit lookup', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const getTenderByExternalId = vi.fn().mockReturnValue(of({ ...tender, id: 'tender-1', seapExternalId: 'SCN1179200' }));
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, getTenderByExternalId, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { list: vi.fn().mockReturnValue(of([])), uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const input = fixture.nativeElement.querySelector('input[aria-label="Număr anunț SEAP (SCN sau CN)"]') as HTMLInputElement;
    input.value = 'SCN1179200';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(item => item.textContent?.includes('Deschide anunțul'))!;
    button.click();
    fixture.detectChanges();

    expect(getTenderByExternalId).toHaveBeenCalledWith('SCN1179200');
    expect(navigate).toHaveBeenCalledWith(['/seap/tenders', 'tender-1']);
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain('Anunțul SCN1179200 a fost găsit');
  });

  it('rejects a direct-hit input that is not a SEAP notice number without calling the API', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const getTenderByExternalId = vi.fn();
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, getTenderByExternalId, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { list: vi.fn().mockReturnValue(of([])), uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[aria-label="Număr anunț SEAP (SCN sau CN)"]') as HTMLInputElement;
    input.value = 'not-a-notice';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(item => item.textContent?.includes('Deschide anunțul'))!;
    button.click();
    fixture.detectChanges();

    expect(getTenderByExternalId).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain('Format neacceptat');
  });

  it('surfaces the backend 404/502 message when the direct-hit lookup fails', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const getTenderByExternalId = vi.fn().mockReturnValue(throwError(() => ({
      error: { detail: 'Anunțul SCN9999999 nu a fost găsit pe SEAP. Verifică numărul și încearcă din nou.' }
    })));
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, getTenderByExternalId, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { list: vi.fn().mockReturnValue(of([])), uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input[aria-label="Număr anunț SEAP (SCN sau CN)"]') as HTMLInputElement;
    input.value = 'SCN9999999';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(item => item.textContent?.includes('Deschide anunțul'))!;
    button.click();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain('nu a fost găsit pe SEAP');
    expect(getTenderByExternalId).toHaveBeenCalledWith('SCN9999999');
  });

  it('places the AI assistant before the direct-hit lookup and the results', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    const html = (fixture.nativeElement as HTMLElement).innerHTML;
    const assistant = html.indexOf('app-seap-match-assistant');
    const directHit = html.indexOf('Număr anunț SEAP (SCN sau CN)');
    const results = html.indexOf('id="results-title"');

    expect(assistant).toBeGreaterThan(-1);
    expect(assistant).toBeLessThan(directHit);
    expect(directHit).toBeLessThan(results);
  });

  it('applies the assistant criteria through the single feed pipeline without writing the profile', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const saveMatchProfile = vi.fn();
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        {
          provide: SeapService,
          useValue: {
            listTenders, saveMatchProfile,
            matchTenderAvailability: vi.fn().mockReturnValue(of({ enabled: true, modelAvailable: true })),
            matchTenders: vi.fn()
          }
        },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { list: vi.fn().mockReturnValue(of([])), uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();
    listTenders.mockClear();

    fixture.componentInstance.applyAiCriteria({ cpvPrefixes: ['45233000', '45233000'], counties: ['Cluj-Napoca', 'Cluj'] });
    fixture.detectChanges();

    // Same signals → same effect → same load() → same listTenders(), normalized and de-duplicated.
    expect(listTenders).toHaveBeenCalledTimes(1);
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ cpvPrefixes: ['45233000'], counties: ['Cluj'] }));
    // „Caută licitații” must never write the company profile.
    expect(saveMatchProfile).not.toHaveBeenCalled();
  });

  it('renders exactly one criteria editor — inside the AI panel, and only when it is needed', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    // AI available, nothing described yet: the panel shows the description box only — no editor anywhere.
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('input[aria-label="Adaugă prefix CPV"]').length).toBe(0);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('app-seap-match-assistant').length).toBe(1);
  });

  it('shows the manual criteria editor in the panel when the AI is unavailable', () => {
    withoutAssistant();
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    // The manual fallback is the panel's own editor: displayed once, with no separate „Filtre SEAP” block.
    expect(host.querySelectorAll('input[aria-label="Adaugă prefix CPV"]').length).toBe(1);
    expect(host.querySelectorAll('select[aria-label="Alege județul de adăugat"]').length).toBe(1);
    expect(host.querySelector('details.filters')).toBeNull();
    expect(textOf(fixture)).toContain('Asistentul de potrivire este indisponibil momentan.');
    // …and its live SEAP search is the primary control of that state (never a second page-level block).
    expect(host.querySelector('.seap-live-search button.approve')).toBeTruthy();
  });

  it('shows Cum începi only to a first-run user without a company and remembers the dismissal', () => {
    localStorage.removeItem('compaspot.seap.firstRunHintDismissed');
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: { getMyCompanies: vi.fn().mockReturnValue(of([])) } },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { list: vi.fn().mockReturnValue(of([])), uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();

    let text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Cum începi');
    expect(text).toContain('Adaugă firma când vrei să verifici eligibilitatea');
    expect(text).toContain('Nu este necesar pentru simpla căutare.');
    // The hint never blocks discovery: the AI assistant stays rendered and usable.
    expect((fixture.nativeElement as HTMLElement).querySelector('app-seap-match-assistant')).toBeTruthy();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.first-run button')!.click();
    fixture.detectChanges();

    expect(localStorage.getItem('compaspot.seap.firstRunHintDismissed')).toBe('1');
    text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Cum începi');
    localStorage.removeItem('compaspot.seap.firstRunHintDismissed');
  });

  it('hides Cum începi for a user who already has a company', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent ?? '').not.toContain('Cum începi');
  });

  it('explains an AI search with no matches and offers both recovery actions', () => {
    const listTenders = vi.fn().mockReturnValue(of<SeapTender[]>([]));
    const fixture = setup(listTenders, false);
    fixture.detectChanges();

    fixture.componentInstance.applyAiCriteria({ cpvPrefixes: ['45233000'], counties: ['Cluj'] });
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('Nu am găsit licitații care corespund criteriilor.');
    expect(text).toContain('Filtre active: județe: Cluj');

    const actions = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.state-actions button'));
    expect(actions.map(button => button.textContent?.trim())).toEqual(['Caută în SEAP', 'Modifică filtrele']);

    // „Modifică filtrele” scrolls back to the ONE search surface (the AI panel) — there is no second block.
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    actions[1].click();
    fixture.detectChanges();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    delete (Element.prototype as Partial<Element>).scrollIntoView;
    expect((fixture.nativeElement as HTMLElement).querySelector('details.filters')).toBeNull();

    actions[0].click();
    fixture.detectChanges();
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ search: true }));
  });

  it('lets a user without any company search with AI criteria', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    TestBed.configureTestingModule({
      imports: [SeapTendersComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: { getMyCompanies: vi.fn().mockReturnValue(of([])) } },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { listTenders, ...assistantSeapCalls } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { list: vi.fn().mockReturnValue(of([])), uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SeapTendersComponent);
    fixture.detectChanges();
    listTenders.mockClear();

    fixture.componentInstance.applyAiCriteria({ cpvPrefixes: ['45233000'], counties: ['Cluj'] });
    fixture.detectChanges();

    expect(fixture.componentInstance.companyId()).toBeNull();
    expect(listTenders).toHaveBeenCalledWith(expect.objectContaining({ cpvPrefixes: ['45233000'], counties: ['Cluj'] }));
  });

  it('discards a stale live-search response when newer criteria start their own request', () => {
    const pendingSearch = new Subject<SeapTender[]>();
    const listTenders = vi.fn()
      .mockReturnValueOnce(of<SeapTender[]>([tender]))
      .mockReturnValueOnce(pendingSearch.asObservable())
      .mockReturnValue(of<SeapTender[]>([tender]));
    const fixture = setup(listTenders, false);
    fixture.detectChanges();

    const searchButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.includes('Caută în SEAP'))!;
    searchButton.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.searching()).toBe(true);

    // The user applies new AI criteria while the live SEAP search is still in flight.
    fixture.componentInstance.applyAiCriteria({ cpvPrefixes: ['45233000'], counties: [] });
    fixture.detectChanges();
    expect(fixture.componentInstance.searching()).toBe(false);

    // The older request answers last: it must not overwrite the newer criteria result.
    pendingSearch.next([{ ...tender, id: 'stale-tender', title: 'Rezultat vechi' }]);
    pendingSearch.complete();
    fixture.detectChanges();

    expect(fixture.componentInstance.tenders().some(item => item.id === 'stale-tender')).toBe(false);
  });

  it('forwards the ?description= intake deep link into the embedded assistant', async () => {
    const description = 'Căutăm licitații pentru lucrări de drumuri și poduri în zona Moldovei.';
    const matchResult: SeapTenderMatchResult = {
      clarificationNeeded: false, clarificationQuestion: null,
      extractedCpvPrefixes: ['90910000'], extractedCountyCodes: ['IS'], extractedCounties: ['Iași'],
      summaryText: 'Am identificat interes pentru lucrări de drumuri.',
      provider: 'OpenAI', model: 'test', promptVersion: 'test', inputTokens: 1, outputTokens: 1
    };
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const matchTenders = vi.fn().mockReturnValue(of(matchResult));
    TestBed.configureTestingModule({
      imports: [FeedHostComponent],
      providers: [
        provideRouter([{ path: 'seap/tenders', component: SeapTendersComponent }]),
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { ...assistantSeapCalls, matchTenders, listTenders } },
        { provide: AuthService, useValue: { isAdministrator: computed(() => false) } },
        { provide: CompanyVaultService, useValue: { list: vi.fn().mockReturnValue(of([])), uploadSpecification: vi.fn(), generateFromSpecification: vi.fn(), downloadGeneratedFile: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(FeedHostComponent);
    await TestBed.inject(Router).navigate(['/seap/tenders'], { queryParams: { description } });
    fixture.detectChanges();

    const component = fixture.debugElement.query(By.directive(SeapTendersComponent)).componentInstance as SeapTendersComponent;
    const assistant = fixture.debugElement.query(By.directive(SeapMatchAssistantComponent)).componentInstance as SeapMatchAssistantComponent;
    expect(component.initialDescription()).toBe(description);
    expect(assistant.initialDescription()).toBe(description);

    // The description auto-starts the interpretation (same as the removed /seap/match deep link) and the preview
    // shows the extracted criteria — the feed only applies them when the user confirms with „Caută licitații”.
    expect(matchTenders).toHaveBeenCalledWith(description, []);
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain('90910000');
  });

  it('renders the directive composition: AI Search (with the live SEAP search) → Direct Hit → Rezultate', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const html = host.innerHTML;
    const order = [
      'Găsește licitații relevante pentru activitatea firmei tale',
      'app-seap-match-assistant',
      'seap-live-search',
      'id="direct-hit-title"',
      'id="results-title"'
    ].map(anchor => html.indexOf(anchor));

    expect(order.every(index => index > -1)).toBe(true);
    expect([...order].sort((left, right) => left - right)).toEqual(order);
    // ONE AI surface with the live search inside it, and no duplicated manual block underneath.
    expect(host.querySelectorAll('app-seap-match-assistant').length).toBe(1);
    expect(host.querySelector('details.filters')).toBeNull();
    expect(host.querySelectorAll('.seap-live-search').length).toBe(1);
  });

  it('gives the initial page exactly one primary action and keeps the fast paths secondary', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    // Only the AI CTA is primary while the description is empty (directive §21) …
    expect(host.querySelectorAll('button.approve').length).toBe(1);
    // … the duplicated „Filtre avansate” button next to it is gone (§7 mock) …
    expect(host.querySelector('.actions button.approve + button.secondary')).toBeNull();
    // … the live SEAP search sits inside the panel as a secondary control, not as a page-level primary …
    expect(host.querySelectorAll('.seap-live-search button.secondary').length).toBe(1);
    expect(host.querySelectorAll('.seap-live-search button.approve').length).toBe(0);
    // … and Direct Hit renders as a secondary control, not a second primary CTA (§15).
    expect(host.querySelector('.direct-hit-row button.secondary')).toBeTruthy();
    expect(host.querySelectorAll('.direct-hit-row button.approve').length).toBe(0);
  });
});
