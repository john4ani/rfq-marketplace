import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { FeaturesService } from '../../core/features/features.service';
import { ProfileService, SupplierProfile } from '../../core/profiles/profile.service';
import { SeapService } from '../../core/seap/seap.service';
import { SupplierSettingsService } from '../../core/suppliers/supplier-settings.service';
import { CompanyRegistrationComponent } from './company-registration.component';

describe('CompanyRegistrationComponent', () => {
  const company: SupplierProfile = {
    id: '11111111-1111-1111-1111-111111111111', tradingName: 'Firma Nouă SRL',
    companyRegistrationNumber: 'J33/1/2026', taxIdentifier: null, contactPerson: 'Ion Popescu',
    contactEmail: 'ion@example.test', phoneNumber: '0712345678', website: null,
    address: 'Strada Principală 1', city: 'Suceava', county: 'Suceava', country: 'România', latitude: null,
    longitude: null, marketRadiusKm: 30, description: null, approvalStatus: 'Pending', isActive: true
  };

  /** Mounts the page for one marketplace-flag state; returns the mocks the assertions need. */
  function mount(marketplaceEnabled: boolean) {
    const profiles = { saveSupplier: vi.fn().mockReturnValue(of(company)), getMyCompanies: vi.fn().mockReturnValue(of([])), getSupplier: vi.fn().mockReturnValue(of(company)) };
    const settings = {
      getCategories: vi.fn().mockReturnValue(of([{ id: 'timber', verticalId: 'general', parentId: null, name: 'Lemn și produse din lemn', slug: 'lemn' }])),
      saveSupplierCategories: vi.fn().mockReturnValue(of({ categoryIds: ['timber'] })),
      saveDeliverySettings: vi.fn().mockReturnValue(of({ normalDeliveryRadiusKm: 50, maximumDeliveryRadiusKm: 100, minimumOrderValue: null, nationwideDelivery: false, counties: ['Suceava'] })),
      getSupplierCategories: vi.fn().mockReturnValue(of({ supplierId: company.id, categoryIds: [] })),
      getDeliverySettings: vi.fn().mockReturnValue(of({ normalDeliveryRadiusKm: 50, maximumDeliveryRadiusKm: 100, minimumOrderValue: null, nationwideDelivery: false, counties: [] }))
    };
    TestBed.configureTestingModule({
      imports: [CompanyRegistrationComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            identity: () => ({ userId: company.id, email: 'ion@example.test', roles: [] }),
            session: () => ({ userId: company.id, email: 'ion@example.test', roles: [], accountType: 'Buyer' })
          }
        },
        { provide: ProfileService, useValue: profiles },
        { provide: SupplierSettingsService, useValue: settings },
        { provide: SeapService, useValue: { saveMatchProfile: vi.fn() } },
        { provide: FeaturesService, useValue: { marketplaceEnabled: computed(() => marketplaceEnabled) } }
      ]
    });
    const fixture = TestBed.createComponent(CompanyRegistrationComponent);
    fixture.componentInstance.form.patchValue({
      tradingName: company.tradingName, companyRegistrationNumber: company.companyRegistrationNumber,
      contactPerson: company.contactPerson, contactEmail: company.contactEmail, phoneNumber: company.phoneNumber,
      address: company.address, city: company.city, county: company.county
    });
    return { fixture, profiles, settings };
  }

  const submitButton = (fixture: ReturnType<typeof mount>['fixture']) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type="submit"]')!;

  it('creates the company for the authenticated User without adding a Supplier account', () => {
    const { fixture, profiles, settings } = mount(true);
    fixture.componentInstance.toggleCategory('timber');
    fixture.componentInstance.toggleCounty('Suceava');

    fixture.componentInstance.createCompany();
    fixture.detectChanges();

    expect(profiles.saveSupplier).toHaveBeenCalledWith(company.id, expect.objectContaining({ tradingName: company.tradingName }));
    expect(settings.saveSupplierCategories).toHaveBeenCalledWith(company.id, ['timber']);
    expect(settings.saveDeliverySettings).toHaveBeenCalledWith(company.id, expect.objectContaining({ counties: ['Suceava'], nationwideDelivery: false }));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Firma a fost adăugată.');
    expect(text).toContain('Produse și servicii');
    expect(text).toContain('Zonă de lucru');
  });

  it('presents the SEAP company sections in order with SEAP-first copy', () => {
    const { fixture } = mount(false);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Datele firmei sunt folosite pentru verificarea eligibilității și pregătirea ofertelor.');
    expect(text.indexOf('Identitate')).toBeLessThan(text.indexOf('Profil SEAP'));
    expect(text.indexOf('Profil SEAP')).toBeLessThan(text.indexOf('Raza de interes'));
    expect(text).toContain('Persoană de contact');
    expect((fixture.nativeElement as HTMLElement).querySelector('input[formControlName="taxIdentifier"]')).toBeTruthy();
    expect(fixture.componentInstance.form.controls.taxIdentifier.valid).toBe(true);
    expect(submitButton(fixture).textContent).toContain('Salvează firma');
  });

  it('keeps the marketplace setup requirements while the marketplace is on', () => {
    const { fixture } = mount(true);
    fixture.detectChanges();

    expect(submitButton(fixture).disabled).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Alege cel puțin o categorie de produse sau servicii.');

    fixture.componentInstance.toggleCategory('timber');
    fixture.componentInstance.toggleCounty('Suceava');
    fixture.detectChanges();

    expect(submitButton(fixture).disabled).toBe(false);
  });

  it('creates a SEAP company with identity data only — no marketplace categories or delivery counties', () => {
    const { fixture, profiles, settings } = mount(false);
    fixture.detectChanges();

    // A SEAP-only session never requests the marketplace catalogue, so an outage cannot block creation.
    expect(settings.getCategories).not.toHaveBeenCalled();
    expect(submitButton(fixture).disabled).toBe(false);

    fixture.componentInstance.createCompany();
    fixture.detectChanges();

    expect(profiles.saveSupplier).toHaveBeenCalledWith(company.id, expect.objectContaining({ tradingName: company.tradingName }));
    expect(settings.saveSupplierCategories).not.toHaveBeenCalled();
    expect(settings.saveDeliverySettings).not.toHaveBeenCalled();
    expect(settings.getSupplierCategories).not.toHaveBeenCalled();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Firma a fost adăugată.');
    expect(text).toContain('Vezi anunțurile SEAP');
    expect(text).not.toContain('Vezi oportunitățile');
    expect(text).not.toContain('Categorii de produse');
    expect(text).not.toContain('Județe deservite');
  });
});
