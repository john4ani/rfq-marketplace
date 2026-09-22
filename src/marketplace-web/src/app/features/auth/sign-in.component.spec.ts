import { Component, computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { FeaturesService } from '../../core/features/features.service';
import { SignInComponent } from './sign-in.component';

@Component({ template: '' })
class DestinationStub {}

describe('SignInComponent', () => {
  function mount(options: { marketplaceEnabled: boolean; returnUrl?: string }) {
    localStorage.setItem('compaspot.language', 'ro');
    TestBed.configureTestingModule({
      imports: [SignInComponent],
      providers: [
        provideRouter([
          { path: 'dashboard', component: DestinationStub },
          { path: 'seap/tenders', component: DestinationStub },
          { path: 'seap/tenders/:id', component: DestinationStub },
          { path: 'register', component: DestinationStub },
          { path: 'forgot-password', component: DestinationStub }
        ]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(options.returnUrl ? { returnUrl: options.returnUrl } : {})
            }
          }
        },
        {
          provide: AuthService,
          useValue: { login: vi.fn().mockReturnValue(of({ accessToken: 'access-token', expiresAt: new Date().toISOString() })) }
        },
        {
          provide: FeaturesService,
          useValue: {
            initialize: () => Promise.resolve(),
            marketplaceEnabled: computed(() => options.marketplaceEnabled),
            authenticatedHomePath: computed(() => (options.marketplaceEnabled ? '/dashboard' : '/seap/tenders'))
          }
        }
      ]
    });
    const fixture = TestBed.createComponent(SignInComponent);
    fixture.componentInstance.form.setValue({ email: 'user@example.test', password: 'password123' });
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => localStorage.removeItem('compaspot.language'));

  it('lands on Anunțuri SEAP after login while the marketplace is off', async () => {
    const fixture = mount({ marketplaceEnabled: false });
    fixture.componentInstance.submit();

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/seap/tenders'));
  });

  it('keeps the marketplace dashboard as the destination while the marketplace is on', async () => {
    const fixture = mount({ marketplaceEnabled: true });
    fixture.componentInstance.submit();

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/dashboard'));
  });

  it('returns to the preserved deep link instead of the flag destination', async () => {
    const fixture = mount({ marketplaceEnabled: true, returnUrl: '/seap/tenders/t-42' });
    fixture.componentInstance.submit();

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/seap/tenders/t-42'));
  });

  it('ignores an external returnUrl (no open redirect)', async () => {
    const fixture = mount({ marketplaceEnabled: true, returnUrl: '//evil.example.test' });
    fixture.componentInstance.submit();

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/dashboard'));
  });
});