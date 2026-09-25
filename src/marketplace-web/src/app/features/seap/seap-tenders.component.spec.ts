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
   * Group 3: the manual filters are collapsed by default (UX spec §8), so every test that inspects or drives
   * them opens the section first — exactly like a user would.
   */
  function openAdvancedEditing(fixture: ComponentFixture<SeapTendersComponent>) {
    fixture.componentInstance.advancedFiltersOpen.set(true);
    fixture.detectChanges();
  }

  it('shows SEAP filters only — the marketplace Category filter is not rendered', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const fixture = setup(listTenders);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    // The SEAP page is isolated from the B2B Category entity: no product-category checkboxes.
    expect(text).not.toContain('Categoriile firmei');
    expect(text).not.toContain('Filtrează după categoriile firmei');
    expect(text).toContain('Filtre SEAP');
    expect(text).toContain('Doar anunțurile în raza de 30 km de Cluj');
    // The tender card shows the derived county and category.
    expect(text).toContain('Cluj');
    expect(text).toContain('Montare de garduri');
    // The first fetch carries only SEAP filter params (radius inactive, profile county resolved).
    expect(listTenders).toHaveBeenCalledWith(expect.objectContaining({ radiusKm: null, county: 'Cluj', cpvPrefixes: [], counties: [], status: 'ReadyForBidding' }));
  });

  it('refetches with the new CPV prefix as soon as a prefix chip is added', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const fixture = setup(listTenders);
    fixture.detectChanges();

    openAdvancedEditing(fixture);
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[aria-label="Adaugă prefix CPV"]')!;
    input.value = '45233000';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const addButton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Adaugă') && !button.disabled)!;
    addButton.click();
    fixture.detectChanges();

    // The feed is re-fetched immediately with the new query param.
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ cpvPrefixes: ['45233000'], counties: [] }));
  });

  it('refetches with the profile radius when the radius filter is enabled', () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const fixture = setup(listTenders);
    fixture.detectChanges();

    const radiusCheck = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    const last = radiusCheck[radiusCheck.length - 1];
    last.click();
    fixture.detectChanges();

    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ radiusKm: 30, county: 'Cluj', cpvPrefixes: [], counties: [], status: 'ReadyForBidding' }));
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
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Filtre SEAP');
    expect(text).toContain('Filtrează manual licitațiile după criterii specifice');
    expect(text).toContain('45233000');
  });

  it('persists advanced filter chip edits to the company profile', async () => {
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

    openAdvancedEditing(fixture);
    const saveButton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Salvează filtrele'))!;
    saveButton.click();
    fixture.detectChanges();

    expect(saveMatchProfile).toHaveBeenCalledWith(company.id, [], []);
    // Saving re-applies the persisted filters and re-fetches the feed immediately.
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ cpvPrefixes: ['45233000'], counties: ['Cluj'] }));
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

  it('adds a county to the active filters and does not offer already-selected ones in the dropdown', async () => {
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
    openAdvancedEditing(fixture);
    const addButton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Adaugă') && !button.disabled)!;
    addButton.click();
    fixture.detectChanges();

    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ counties: ['Cluj', 'Iași'] }));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Județul „Iași” a fost adăugat la filtrele active.');
    const optionsAfter = Array.from(select.options).map(option => option.textContent?.trim());
    expect(optionsAfter).not.toContain('Iași');
  });

  it('refetches immediately when a saved county chip is removed', async () => {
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

    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({ counties: [], cpvPrefixes: [] }));
  });

  it('searches SEAP with the active parameters, the discovery status and the current-year window', async () => {
    const listTenders = vi.fn().mockReturnValue(of([tender]));
    const fixture = setup(listTenders);
    fixture.detectChanges();

    openAdvancedEditing(fixture);
    const searchButton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Caută în SEAP'))!;
    expect(searchButton).toBeTruthy();
    searchButton.click();
    fixture.detectChanges();

    const year = new Date().getFullYear();
    expect(listTenders).toHaveBeenLastCalledWith(expect.objectContaining({
      search: true,
      from: `${year}-01-01`,
      to: `${year}-12-31`,
      status: 'ReadyForBidding',
      cpvPrefixes: [],
      counties: []
    }));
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

    openAdvancedEditing(fixture);
    const searchButton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Caută în SEAP'))!;
    searchButton.click();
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

  it('places the AI assistant before the direct-hit lookup and the manual filters', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    const html = (fixture.nativeElement as HTMLElement).innerHTML;
    const assistant = html.indexOf('app-seap-match-assistant');
    const directHit = html.indexOf('Număr anunț SEAP (SCN sau CN)');
    const filters = html.indexOf('aria-label="Filtre anunțuri"');

    expect(assistant).toBeGreaterThan(-1);
    expect(assistant).toBeLessThan(directHit);
    expect(directHit).toBeLessThan(filters);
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

  it('keeps the manual filters collapsed until they are revealed', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    const details = (fixture.nativeElement as HTMLElement).querySelector<HTMLDetailsElement>('details.filters')!;
    expect(details).toBeTruthy();
    expect(details.open).toBe(false);

    fixture.componentInstance.revealAdvancedFilters();
    fixture.detectChanges();

    expect(details.open).toBe(true);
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

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Nu am găsit licitații care corespund criteriilor.');
    expect(text).toContain('Filtre active: județe: Cluj');

    const actions = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.state-actions button'));
    expect(actions.map(button => button.textContent?.trim())).toEqual(['Caută în SEAP', 'Modifică filtrele']);

    actions[1].click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLDetailsElement>('details.filters')!.open).toBe(true);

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

  it('renders the directive composition: AI Search → Direct Hit → Filtre SEAP → Rezultate', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    const html = (fixture.nativeElement as HTMLElement).innerHTML;
    const order = [
      'Găsește licitații relevante pentru activitatea firmei tale.',
      'app-seap-match-assistant',
      'id="direct-hit-title"',
      'aria-label="Filtre anunțuri"',
      'id="results-title"'
    ].map(anchor => html.indexOf(anchor));

    expect(order.every(index => index > -1)).toBe(true);
    expect([...order].sort((left, right) => left - right)).toEqual(order);
  });

  it('gives the initial page exactly one primary action and keeps the fast paths secondary', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    // Only the AI CTA is primary while the description is empty (directive §21) …
    expect(host.querySelectorAll('button.approve').length).toBe(1);
    // … the duplicated „Filtre avansate” button next to it is gone (§7 mock) …
    expect(host.querySelector('.actions button.approve + button.secondary')).toBeNull();
    // … and Direct Hit renders as a secondary control, not a second primary CTA (§15).
    expect(host.querySelector('.direct-hit-row button.secondary')).toBeTruthy();
    expect(host.querySelectorAll('.direct-hit-row button.approve').length).toBe(0);
  });

  it('reveals the manual filters when the assistant delegates to them', () => {
    const fixture = setup(vi.fn().mockReturnValue(of([tender])), false);
    fixture.detectChanges();
    const assistant = fixture.debugElement.query(By.directive(SeapMatchAssistantComponent))
      .componentInstance as SeapMatchAssistantComponent;

    assistant.manualSearchRequested.emit();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLDetailsElement>('details.filters')!.open).toBe(true);
  });
});
