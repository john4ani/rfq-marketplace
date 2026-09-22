import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let component: RegisterComponent;
  let response: Subject<void>;
  let registerCalls: number;

  beforeEach(async () => {
    localStorage.setItem('compaspot.language', 'ro');
    response = new Subject<void>();
    registerCalls = 0;
    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            register: () => {
              registerCalls += 1;
              return response.asObservable();
            }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    component.form.setValue({ email: 'new@example.test', password: 'password123' });
    fixture.detectChanges();
  });

  afterEach(() => localStorage.removeItem('compaspot.language'));

  it('submits only once while registration is in progress', () => {
    component.submit();
    component.submit();
    fixture.detectChanges();

    expect(registerCalls).toBe(1);
    expect(component.submitting()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Se creează contul…');
  });

  it('replaces the form with the success state and offers sign-in', () => {
    component.submit();
    response.next();
    response.complete();
    fixture.detectChanges();
    component.submit();

    expect(registerCalls).toBe(1);
    expect(component.registrationSucceeded()).toBe(true);
    expect(component.form.controls.password.value).toBe('');
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Cont creat');
    expect(text).toContain('Contul tău a fost creat. Autentifică-te pentru a continua.');
    expect(text).not.toContain('Creează cont');
    expect(fixture.nativeElement.querySelector('a.button-link')?.getAttribute('href')).toBe('/sign-in');
  });

  it('promises a SEAP-first start instead of a marketplace request', () => {
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Poți începe să cauți licitații SEAP imediat. Firma se adaugă atunci când vrei să verifici eligibilitatea sau să ofertezi.');
    expect(text).not.toContain('Poți începe o cerere imediat');
    expect(text).not.toContain('Vreau să vând');
  });

  it('shows the field error below the affected field and never calls the API for an invalid form', () => {
    component.form.setValue({ email: 'not-an-email', password: 'short' });
    component.submit();
    fixture.detectChanges();

    expect(registerCalls).toBe(0);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Introdu o adresă de e-mail validă.');
    expect(text).toContain('Parola trebuie să aibă cel puțin 8 caractere.');
  });

  it('offers sign-in when the e-mail already has an account', () => {
    component.submit();
    response.error(new HttpErrorResponse({ status: 409 }));
    fixture.detectChanges();

    expect(component.duplicateEmail()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Există deja un cont asociat acestei adrese de e-mail.');
    expect(fixture.nativeElement.querySelector('a.button-link')?.getAttribute('href')).toBe('/sign-in');
  });

  it('maps server field validation onto the field it belongs to', () => {
    component.submit();
    response.error(new HttpErrorResponse({ status: 400, error: { errors: { Email: ['Adresa este invalidă.'] } } }));
    fixture.detectChanges();

    expect(component.emailError()).toBe('Adresa este invalidă.');
    expect(component.message()).toBe('');
  });

  it('reports a network failure without exposing raw HTTP details', () => {
    component.submit();
    response.error(new HttpErrorResponse({ status: 0 }));
    fixture.detectChanges();

    expect(component.message()).toBe('Nu am putut crea contul. Verifică conexiunea și încearcă din nou.');
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
  });
});
