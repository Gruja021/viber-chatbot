import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { Location } from '@angular/common';
import { ResetPasswordComponent } from './reset-password.component';

function makeRoute(token: string | null) {
  return {
    snapshot: {
      queryParamMap: {
        get: (key: string) => key === 'token' ? token : null,
      },
    },
  };
}

describe('ResetPasswordComponent', () => {
  let component: ResetPasswordComponent;
  let fixture: ComponentFixture<ResetPasswordComponent>;
  let httpTesting: HttpTestingController;

  function setup(token: string | null = 'valid-token') {
    TestBed.configureTestingModule({
      imports: [ResetPasswordComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: makeRoute(token) },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ResetPasswordComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  }

  afterEach(() => {
    httpTesting.verify();
  });

  it('should create', () => {
    setup();
    expect(component).toBeTruthy();
  });

  it('should read token from query params', () => {
    setup('my-token');
    expect(component.token()).toBe('my-token');
  });

  it('should have empty token when not provided', () => {
    setup(null);
    expect(component.token()).toBe('');
  });

  it('should not submit with empty fields', () => {
    setup();
    component.password = '';
    component.confirmPassword = '';
    component.onSubmit();
    expect(component.loading()).toBeFalse();
  });

  it('should validate minimum password length', () => {
    setup();
    component.password = 'short';
    component.confirmPassword = 'short';
    component.onSubmit();
    expect(component.error()).toContain('8 characters');
  });

  it('should validate password match', () => {
    setup();
    component.password = 'password123';
    component.confirmPassword = 'different123';
    component.onSubmit();
    expect(component.error()).toContain('do not match');
  });

  it('should send reset request with valid input', () => {
    setup('my-token');
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();
    expect(component.loading()).toBeTrue();

    const req = httpTesting.expectOne('/api/portal/reset-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ token: 'my-token', password: 'newpassword123' });
    req.flush({ message: 'ok' });
  });

  it('should show success on successful reset', () => {
    setup();
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();

    httpTesting.expectOne('/api/portal/reset-password').flush({ message: 'ok' });

    expect(component.success()).toBeTrue();
    expect(component.loading()).toBeFalse();
  });

  it('should show error on failed reset and clear password fields', () => {
    setup();
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();

    httpTesting.expectOne('/api/portal/reset-password').flush(
      { error: 'Invalid or expired reset token' },
      { status: 400, statusText: 'Bad Request' }
    );

    expect(component.error()).toContain('Invalid or expired');
    expect(component.loading()).toBeFalse();
    expect(component.success()).toBeFalse();
    expect(component.password).toBe('');
    expect(component.confirmPassword).toBe('');
  });

  it('should contain back to login link', () => {
    setup();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Back to Login');
  });

  it('should accept exactly 8 character password', () => {
    setup();
    component.password = '12345678';
    component.confirmPassword = '12345678';
    component.onSubmit();
    // Should not set error — means it proceeds to HTTP call
    expect(component.error()).toBe('');
    expect(component.loading()).toBeTrue();
    httpTesting.expectOne('/api/portal/reset-password').flush({ message: 'ok' });
  });

  it('should reject 7 character password', () => {
    setup();
    component.password = '1234567';
    component.confirmPassword = '1234567';
    component.onSubmit();
    expect(component.error()).toContain('8 characters');
    expect(component.loading()).toBeFalse();
  });

  it('should be case sensitive when comparing passwords', () => {
    setup();
    component.password = 'Password123';
    component.confirmPassword = 'password123';
    component.onSubmit();
    expect(component.error()).toContain('do not match');
  });

  it('should show generic error when server returns no error body', () => {
    setup();
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();

    httpTesting.expectOne('/api/portal/reset-password').flush(
      null,
      { status: 500, statusText: 'Server Error' }
    );

    expect(component.error()).toContain('request a new one');
    expect(component.loading()).toBeFalse();
  });

  it('should show error UI when token is missing', () => {
    setup(null);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.error-box')).toBeTruthy();
    expect(el.textContent).toContain('Invalid reset link');
    expect(el.querySelector('form')).toBeNull();
  });

  it('should hide form and show success message after reset', () => {
    setup();
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();
    httpTesting.expectOne('/api/portal/reset-password').flush({ message: 'ok' });

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('.success-box')).toBeTruthy();
    expect(el.textContent).toContain('reset successfully');
  });

  it('should show Go to Login button after successful reset', () => {
    setup();
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();
    httpTesting.expectOne('/api/portal/reset-password').flush({ message: 'ok' });

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const loginBtn = el.querySelector('a.login-btn');
    expect(loginBtn).toBeTruthy();
    expect(loginBtn?.textContent).toContain('Go to Login');
  });

  it('should clear previous error when resubmitting', () => {
    setup();
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';

    // First attempt: fails
    component.onSubmit();
    httpTesting.expectOne('/api/portal/reset-password').flush(
      { error: 'Token expired' },
      { status: 400, statusText: 'Bad Request' }
    );
    expect(component.error()).toBeTruthy();
    // Passwords are cleared on error, re-enter them
    expect(component.password).toBe('');

    // Second attempt: re-enter password
    component.password = 'newpassword456';
    component.confirmPassword = 'newpassword456';
    component.onSubmit();
    expect(component.error()).toBe('');
    httpTesting.expectOne('/api/portal/reset-password').flush({ message: 'ok' });
  });

  it('should not submit when token is empty', () => {
    setup(null);
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();
    expect(component.loading()).toBeFalse();
  });

  it('should not double-submit while loading', () => {
    setup();
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();
    expect(component.loading()).toBeTrue();

    // Second call should be blocked
    component.onSubmit();
    // Only one HTTP request should exist
    httpTesting.expectOne('/api/portal/reset-password').flush({ message: 'ok' });
  });

  it('should clear password fields after successful reset', () => {
    setup();
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();
    httpTesting.expectOne('/api/portal/reset-password').flush({ message: 'ok' });

    expect(component.password).toBe('');
    expect(component.confirmPassword).toBe('');
  });

  it('should show link to forgot-password when token is missing', () => {
    setup(null);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const link = el.querySelector('.error-box a');
    expect(link).toBeTruthy();
    expect(link?.textContent).toContain('Request a new password reset');
  });

  it('should forward long password to backend (no frontend max-length validation)', () => {
    setup();
    const longPassword = 'x'.repeat(200);
    component.password = longPassword;
    component.confirmPassword = longPassword;
    component.onSubmit();
    expect(component.loading()).toBeTrue();

    const req = httpTesting.expectOne('/api/portal/reset-password');
    expect(req.request.body.password).toBe(longPassword);
    // Backend rejects with 400, frontend shows generic error
    req.flush({ error: 'Password too long' }, { status: 400, statusText: 'Bad Request' });
    expect(component.error()).toContain('Invalid or expired');
  });

  it('should clear token signal after successful reset', () => {
    setup();
    component.password = 'newpassword123';
    component.confirmPassword = 'newpassword123';
    component.onSubmit();
    httpTesting.expectOne('/api/portal/reset-password').flush({ message: 'ok' });

    expect(component.token()).toBe('');
  });
});

describe('ResetPasswordComponent URL stripping', () => {
  it('should strip token from URL via Location.replaceState on init', () => {
    TestBed.configureTestingModule({
      imports: [ResetPasswordComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: makeRoute('my-token') },
      ],
    }).compileComponents();

    const loc = TestBed.inject(Location);
    spyOn(loc, 'replaceState');

    const f = TestBed.createComponent(ResetPasswordComponent);
    f.detectChanges();

    expect(loc.replaceState).toHaveBeenCalledWith('/reset-password');
    TestBed.inject(HttpTestingController).verify();
  });

  it('should not strip URL when token is empty', () => {
    TestBed.configureTestingModule({
      imports: [ResetPasswordComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: makeRoute(null) },
      ],
    }).compileComponents();

    const loc = TestBed.inject(Location);
    spyOn(loc, 'replaceState');

    const f = TestBed.createComponent(ResetPasswordComponent);
    f.detectChanges();

    expect(loc.replaceState).not.toHaveBeenCalled();
    TestBed.inject(HttpTestingController).verify();
  });
});
