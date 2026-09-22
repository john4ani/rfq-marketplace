import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CanActivateFn, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AuthService } from './auth.service';
import { FeaturesService } from '../features/features.service';
import { administratorGuard, authGuard, buyerGuard, guestOnlyGuard } from './auth.guard';

describe('authentication guards', () => {
  function configure(options: { authenticated: boolean; administrator?: boolean; marketplaceEnabled?: boolean }): void {
    const marketplaceEnabled = options.marketplaceEnabled ?? true;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            initialize: () => Promise.resolve(),
            isAuthenticated: () => options.authenticated,
            isAdministrator: () => options.administrator ?? false
          }
        },
        {
          provide: FeaturesService,
          useValue: {
            initialize: () => Promise.resolve(),
            marketplaceEnabled: computed(() => marketplaceEnabled),
            authenticatedHomePath: computed(() => (marketplaceEnabled ? '/dashboard' : '/seap/tenders'))
          }
        }
      ]
    });
  }

  const state = (url: string): RouterStateSnapshot => ({ url }) as unknown as RouterStateSnapshot;
  const run = (guard: CanActivateFn, url = '/seap/tenders/t-1') =>
    TestBed.runInInjectionContext(() => guard({} as never, state(url)));

  /** The contract: allow (true) or redirect to an internal URL, optionally carrying the preserved deep link. */
  function expectRedirect(result: unknown, path: string, returnUrl?: string): void {
    const parsed = TestBed.inject(Router).parseUrl((result as UrlTree).toString());
    expect(parsed.toString().split('?')[0]).toBe(path);
    if (returnUrl !== undefined) expect(parsed.queryParams['returnUrl']).toBe(returnUrl);
  }

  it('sends an anonymous user to sign in and preserves the deep link', async () => {
    configure({ authenticated: false });
    expectRedirect(await run(authGuard), '/sign-in', '/seap/tenders/t-1');
  });

  it('lets an authenticated user through the auth guard', async () => {
    configure({ authenticated: true });
    expect(await run(authGuard)).toBe(true);
  });

  it('preserves the deep link (with its query string) for the buyer guard', async () => {
    configure({ authenticated: false });
    expectRedirect(await run(buyerGuard, '/opportunities?companyId=c-1'), '/sign-in', '/opportunities?companyId=c-1');
  });

  it('keeps an anonymous user on the guest-only routes', async () => {
    configure({ authenticated: false });
    expect(await run(guestOnlyGuard)).toBe(true);
  });

  it('sends an authenticated user to Anunțuri SEAP while the marketplace is off', async () => {
    configure({ authenticated: true, marketplaceEnabled: false });
    expectRedirect(await run(guestOnlyGuard), '/seap/tenders');
  });

  it('sends an authenticated user to the marketplace dashboard while the marketplace is on', async () => {
    configure({ authenticated: true, marketplaceEnabled: true });
    expectRedirect(await run(guestOnlyGuard), '/dashboard');
  });

  it('preserves the deep link when an administrator route is opened anonymously', async () => {
    configure({ authenticated: false });
    expectRedirect(await run(administratorGuard, '/admin/companies'), '/sign-in', '/admin/companies');
  });

  it('lets an administrator through the administrator guard', async () => {
    configure({ authenticated: true, administrator: true });
    expect(await run(administratorGuard)).toBe(true);
  });

  it('sends a non-administrator to Anunțuri SEAP while the marketplace is off', async () => {
    configure({ authenticated: true, administrator: false, marketplaceEnabled: false });
    expectRedirect(await run(administratorGuard), '/seap/tenders');
  });
});
