import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FeaturesService } from './features.service';

describe('FeaturesService', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ providers: [provideHttpClient()] }).compileComponents();
  });

  it('defaults to marketplace enabled (fail-open) until the flag endpoint responds', () => {
    const service = TestBed.inject(FeaturesService);
    expect(service.marketplaceEnabled()).toBe(true);
  });

  it('keeps the marketplace enabled when the flag endpoint is unavailable', async () => {
    const service = TestBed.inject(FeaturesService);
    await service.initialize();
    expect(service.marketplaceEnabled()).toBe(true);
  });

  it('can override the flag through the test seam', () => {
    const service = TestBed.inject(FeaturesService);
    service.setMarketplaceEnabledForTest(false);
    expect(service.marketplaceEnabled()).toBe(false);
  });

  it('sends the authenticated user to Anunțuri SEAP while the marketplace is off', () => {
    const service = TestBed.inject(FeaturesService);
    expect(service.authenticatedHomePath()).toBe('/dashboard');
    service.setMarketplaceEnabledForTest(false);
    expect(service.authenticatedHomePath()).toBe('/seap/tenders');
  });
});

describe('FeaturesService flag load', () => {
  it('shares one flag request across every awaiting caller', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(FeaturesService);
    const http = TestBed.inject(HttpTestingController);

    const first = service.initialize();
    const second = service.initialize();
    // Guards and the post-login redirect await the SAME in-flight load — they never decide on the
    // fail-open default while the real flags are still on the wire.
    expect(second).toBe(first);

    http.expectOne('/api/v1/features').flush({
      marketplaceEnabled: false,
      autoBiddingEnabled: true,
      seapDirectHitEnabled: true,
      seapIngestionWorkerEnabled: false
    });
    await first;

    expect(service.marketplaceEnabled()).toBe(false);
    expect(service.authenticatedHomePath()).toBe('/seap/tenders');
    expect(service.seapDirectHitAvailable()).toBe(false); // surface on but worker off → never shown
    http.verify();
  });
});
