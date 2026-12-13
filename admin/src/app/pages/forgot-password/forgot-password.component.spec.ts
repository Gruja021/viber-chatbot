import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, ActivatedRoute } from '@angular/router';
import { ForgotPasswordComponent } from './forgot-password.component';

function makeRoute(slug: string | null = null) {
  return {
    snapshot: {
      queryParamMap: {
        get: (key: string) => key === 'slug' ? slug : null,
      },
    },
  };
}

describe('ForgotPasswordComponent', () => {
  let component: ForgotPasswordComponent;
  let fixture: ComponentFixture<ForgotPasswordComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPasswordComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: makeRoute() },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ForgotPasswordComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have loading false initially', () => {
    expect(component.loading()).toBeFalse();
  });

  it('should have sent false initially', () => {
    expect(component.sent()).toBeFalse();
  });

  it('should not submit with empty fields', () => {
    component.slug = '';
    component.email = '';
    component.onSubmit();
    expect(component.loading()).toBeFalse();
  });

  it('should set loading on submit', () => {
    component.slug = 'test';
    component.email = 'a@b.com';
    component.onSubmit();
    expect(component.loading()).toBeTrue();

    httpTesting.expectOne('/api/portal/forgot-password').flush({ message: 'ok' });
  });

  it('should show success after submit', () => {
    component.slug = 'test';
    component.email = 'a@b.com';
    component.onSubmit();

    httpTesting.expectOne('/api/portal/forgot-password').flush({ message: 'ok' });

    expect(component.sent()).toBeTrue();
    expect(component.loading()).toBeFalse();
  });

  it('should send correct payload', () => {
    component.slug = 'my-slug';
    component.email = 'user@test.com';
    component.onSubmit();

    const req = httpTesting.expectOne('/api/portal/forgot-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ slug: 'my-slug', email: 'user@test.com' });
    req.flush({ message: 'ok' });
  });

  it('should set error on failure', () => {
    component.slug = 'test';
    component.email = 'a@b.com';
    component.onSubmit();

    httpTesting.expectOne('/api/portal/forgot-password').flush('', { status: 500, statusText: 'Error' });

    expect(component.error()).toContain('Something went wrong');
    expect(component.loading()).toBeFalse();
    expect(component.sent()).toBeFalse();
  });

  it('should contain back to login link', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Back to Login');
  });

  it('should not submit with only slug filled', () => {
    component.slug = 'test';
    component.email = '';
    component.onSubmit();
    expect(component.loading()).toBeFalse();
  });

  it('should not submit with only email filled', () => {
    component.slug = '';
    component.email = 'a@b.com';
    component.onSubmit();
    expect(component.loading()).toBeFalse();
  });

  it('should hide form and show success message after submit', () => {
    component.slug = 'test';
    component.email = 'a@b.com';
    component.onSubmit();
    httpTesting.expectOne('/api/portal/forgot-password').flush({ message: 'ok' });

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('.success-box')).toBeTruthy();
    expect(el.textContent).toContain('reset link has been sent');
  });

  it('should clear error on successful retry after previous error', () => {
    component.slug = 'test';
    component.email = 'a@b.com';

    // First attempt: fails
    component.onSubmit();
    httpTesting.expectOne('/api/portal/forgot-password').flush('', { status: 500, statusText: 'Error' });
    expect(component.error()).toBeTruthy();

    // Second attempt: succeeds
    component.onSubmit();
    expect(component.error()).toBe(''); // cleared before request
    httpTesting.expectOne('/api/portal/forgot-password').flush({ message: 'ok' });
    expect(component.sent()).toBeTrue();
  });

  it('should not double-submit while loading', () => {
    component.slug = 'test';
    component.email = 'a@b.com';
    component.onSubmit();
    expect(component.loading()).toBeTrue();

    // Second call should be blocked
    component.onSubmit();
    // Only one HTTP request should exist
    httpTesting.expectOne('/api/portal/forgot-password').flush({ message: 'ok' });
  });

  it('should always show generic error regardless of backend error body', () => {
    component.slug = 'test';
    component.email = 'a@b.com';
    component.onSubmit();

    httpTesting.expectOne('/api/portal/forgot-password').flush(
      { error: 'No tenant found with slug test' },
      { status: 429, statusText: 'Too Many Requests' }
    );

    expect(component.error()).toBe('Something went wrong. Please try again later.');
    expect(component.loading()).toBeFalse();
    expect(component.sent()).toBeFalse();
  });

  it('should validate email contains @', () => {
    component.slug = 'test';
    component.email = 'notanemail';
    component.onSubmit();
    expect(component.error()).toContain('valid email');
    expect(component.loading()).toBeFalse();
  });

  it('should reject invalid slug format', () => {
    component.slug = 'INVALID SLUG!';
    component.email = 'a@b.com';
    component.onSubmit();
    expect(component.error()).toContain('Invalid tenant slug');
    expect(component.loading()).toBeFalse();
  });

  it('should reject slug with uppercase letters', () => {
    component.slug = 'MyCompany';
    component.email = 'a@b.com';
    component.onSubmit();
    expect(component.error()).toContain('Invalid tenant slug');
  });

  it('should accept valid slug with hyphens', () => {
    component.slug = 'my-company-slug';
    component.email = 'a@b.com';
    component.onSubmit();
    expect(component.error()).toBe('');
    expect(component.loading()).toBeTrue();
    httpTesting.expectOne('/api/portal/forgot-password').flush({ message: 'ok' });
  });
});

describe('ForgotPasswordComponent slug pre-fill', () => {
  it('should pre-fill slug from query params', () => {
    TestBed.configureTestingModule({
      imports: [ForgotPasswordComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: makeRoute('my-slug') },
      ],
    }).compileComponents();

    const f = TestBed.createComponent(ForgotPasswordComponent);
    const c = f.componentInstance;
    f.detectChanges();

    expect(c.slug).toBe('my-slug');
    TestBed.inject(HttpTestingController).verify();
  });

  it('should ignore malformed slug from query params', () => {
    TestBed.configureTestingModule({
      imports: [ForgotPasswordComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: makeRoute('INVALID SLUG!') },
      ],
    }).compileComponents();

    const f = TestBed.createComponent(ForgotPasswordComponent);
    const c = f.componentInstance;
    f.detectChanges();

    expect(c.slug).toBe('');
    TestBed.inject(HttpTestingController).verify();
  });
});
