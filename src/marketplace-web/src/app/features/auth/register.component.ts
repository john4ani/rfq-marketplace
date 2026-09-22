import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { HttpErrorResponse } from '@angular/common/http';
import { LanguageService } from '../../core/i18n/language.service';

@Component({
  selector: 'app-register', imports: [ReactiveFormsModule, RouterLink],
  template: `<section class="auth-card">@if (registrationSucceeded()) {
    <h1>{{ i18n.t('Cont creat') }}</h1>
    <p class="auth-intro">{{ i18n.t('Contul tău a fost creat. Autentifică-te pentru a continua.') }}</p>
    <a class="button-link" routerLink="/sign-in" [queryParams]="returnUrl?{returnUrl}:null">{{ i18n.t('Autentificare') }}</a>
  } @else {
    <h1>{{ i18n.t('Creează-ți contul') }}</h1>
    <form [formGroup]="form" (ngSubmit)="submit()">
    <p class="auth-intro">{{ i18n.t('Poți începe să cauți licitații SEAP imediat. Firma se adaugă atunci când vrei să verifici eligibilitatea sau să ofertezi.') }}</p>
    <label>{{ i18n.t('E-mail') }}<input type="email" formControlName="email" autocomplete="email" placeholder="nume@firma.ro" [readonly]="submitting()"><small>{{ i18n.t('Folosește o adresă de e-mail pe care o poți reține.') }}</small></label>
    @if (emailError()) { <p class="error" role="alert">{{ emailError() }}</p> }
    <label>{{ i18n.t('Parolă') }}<input [type]="showPassword() ? 'text' : 'password'" formControlName="password" autocomplete="new-password" [readonly]="submitting()"><small>{{ i18n.t('Folosește cel puțin 8 caractere. Nu sunt obligatorii simboluri sau litere mari.') }}</small></label>
    @if (passwordError()) { <p class="error" role="alert">{{ passwordError() }}</p> }
    <label class="checkbox-label"><input type="checkbox" [disabled]="submitting()" [checked]="showPassword()" (change)="showPassword.set(!showPassword())">{{ i18n.t('Arată parola') }}</label>
    @if (message()) { <p class="error" role="alert">{{ message() }}</p> }
    @if (duplicateEmail()) { <a class="button-link" routerLink="/sign-in" [queryParams]="returnUrl?{returnUrl}:null">{{ i18n.t('Autentificare') }}</a> }
    <button type="submit" [disabled]="form.invalid || submitting()">{{ i18n.t(submitting() ? 'Se creează contul…' : 'Creează cont') }}</button>
  </form>
  <p>{{ i18n.t('Ai deja cont?') }} <a routerLink="/sign-in">{{ i18n.t('Autentificare') }}</a></p>
  }</section>`,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RegisterComponent {
  private readonly auth = inject(AuthService); readonly message = signal(''); readonly emailError = signal(''); readonly passwordError = signal(''); readonly duplicateEmail = signal(false); readonly showPassword = signal(false);
  readonly i18n = inject(LanguageService);
  private readonly route=inject(ActivatedRoute);
  readonly returnUrl=this.safeReturnUrl(this.route.snapshot.queryParamMap.get('supplierInvite'));
  readonly submitting = signal(false); readonly registrationSucceeded = signal(false);
  readonly form = new FormGroup({ email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }), password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(8)] }) });
  submit(): void {
    if (this.submitting() || this.registrationSucceeded()) return;
    this.emailError.set(''); this.passwordError.set(''); this.duplicateEmail.set(false); this.message.set('');
    // Field validation stays next to the field it belongs to (SEAP-first UX spec §4.5).
    if (this.form.controls.email.invalid) this.emailError.set(this.i18n.t('Introdu o adresă de e-mail validă.'));
    if (this.form.controls.password.invalid) this.passwordError.set(this.i18n.t('Parola trebuie să aibă cel puțin 8 caractere.'));
    if (this.form.invalid) return;
    this.submitting.set(true);
    this.auth.register(this.form.controls.email.value, this.form.controls.password.value).subscribe({
      next: () => {
        this.submitting.set(false);
        this.registrationSucceeded.set(true);
        this.form.controls.password.reset();
      },
      error: (response: HttpErrorResponse) => { this.submitting.set(false); this.applyServerError(response); }
    });
  }

  /** Server validation errors land on their own field; every other failure lands in the form-level block. */
  private applyServerError(response: HttpErrorResponse): void {
    const problem = this.problemDetails(response.error);
    const errors = problem?.errors ?? {};
    const fieldError = (field: string) => Object.entries(errors)
      .find(([name]) => name.toLowerCase() === field)?.[1]
      ?.find(message => message.trim().length > 0) ?? '';
    this.emailError.set(fieldError('email'));
    this.passwordError.set(fieldError('password'));
    this.duplicateEmail.set(response.status === 409);
    const otherMessages = Object.entries(errors)
      .filter(([name]) => !['email', 'password'].includes(name.toLowerCase()))
      .flatMap(([, messages]) => messages)
      .filter(message => message.trim().length > 0);
    this.message.set(otherMessages[0] ?? this.registrationMessage(response, problem));
  }

  private registrationMessage(response: HttpErrorResponse, problem: ProblemDetails | null): string {
    if (typeof response.error === 'string' &&
        (response.error.trimStart().startsWith('<!DOCTYPE html') ||
         response.error.trimStart().startsWith('<html')))
      return this.i18n.t('Contul nu poate fi creat momentan. Încearcă din nou peste câteva minute.');
    if (this.emailError() || this.passwordError()) return '';
    if (response.status === 0)
      return this.i18n.t('Nu am putut crea contul. Verifică conexiunea și încearcă din nou.');
    if (response.status === 409)
      return this.i18n.t('Există deja un cont asociat acestei adrese de e-mail.');
    if (response.status === 429)
      return this.i18n.t('Au fost prea multe încercări. Așteaptă un minut și încearcă din nou.');
    if (response.status === 400)
      return problem?.title ?? this.i18n.t('Datele contului sunt invalide. Verifică e-mailul și cerințele parolei.');
    if (response.status >= 500)
      return this.i18n.t('Contul nu a putut fi creat momentan. Încearcă din nou peste câteva minute.');
    return problem?.detail ?? this.i18n.t('Înregistrarea nu a putut fi finalizată. Încearcă din nou.');
  }

  private problemDetails(value: unknown): ProblemDetails | null {
    if (typeof value === 'string') {
      if (value.trimStart().startsWith('<!DOCTYPE html') || value.trimStart().startsWith('<html'))
        return null;
      try {
        return JSON.parse(value) as ProblemDetails;
      } catch {
        return value.trim() ? { detail: value } : null;
      }
    }
    return value && typeof value === 'object' ? value as ProblemDetails : null;
  }
  private safeReturnUrl(value:string|null):string|null{return value?.startsWith('/supplier-invitations/')?value:null;}
}

interface ProblemDetails {
  title?: string;
  detail?: string;
  errors?: Record<string, string[]>;
}
