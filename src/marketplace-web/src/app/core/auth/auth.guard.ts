import { inject } from '@angular/core';
import { CanActivateFn, Router, RouterStateSnapshot } from '@angular/router';
import { AuthService } from './auth.service';
import { FeaturesService } from '../features/features.service';

/** Sign-in URL that preserves the deep link the user was trying to open. SignInComponent re-validates the
 *  value (internal, single-slash path only) before navigating, so the guard can pass the router URL verbatim. */
const signInUrl = (router: Router, state: RouterStateSnapshot) =>
  router.createUrlTree(['/sign-in'], { queryParams: { returnUrl: state.url } });

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.initialize();
  return auth.isAuthenticated() || signInUrl(router, state);
};

export const guestOnlyGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const features = inject(FeaturesService);
  const router = inject(Router);
  await auth.initialize();
  if (!auth.isAuthenticated()) return true;
  await features.initialize();
  return router.createUrlTree([features.authenticatedHomePath()]);
};

/**
 * Blocks every marketplace route (live market, RFQs, offers, profiles, dashboard) when the
 * MarketPlace:Enabled feature flag is false (MVP: only Anunțuri SEAP + Admin remain). The route
 * owner decides the fallback: marketplace routes redirect to Anunțuri SEAP; the public landing stays.
 */
export const marketplaceGuard: CanActivateFn = async () => {
  const features = inject(FeaturesService);
  const router = inject(Router);
  await features.initialize();
  return features.marketplaceEnabled() || router.createUrlTree(['/seap/tenders']);
};

export const administratorGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const features = inject(FeaturesService);
  const router = inject(Router);
  await auth.initialize();
  if (!auth.isAuthenticated()) return signInUrl(router, state);
  if (auth.isAdministrator()) return true;
  await features.initialize();
  return router.createUrlTree([features.authenticatedHomePath()]);
};

export const buyerGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.initialize();
  return auth.isAuthenticated() || signInUrl(router, state);
};
