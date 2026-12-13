import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { LoginComponent } from './login.component';
import { AuthService } from '../../core/services/auth.service';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authService: AuthService;
  let router: Router;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should default to admin mode', () => {
    expect(component.mode()).toBe('admin');
  });

  it('should have loading false initially', () => {
    expect(component.loading()).toBeFalse();
  });

  it('should have empty error initially', () => {
    expect(component.error()).toBe('');
  });

  it('should switch modes', () => {
    component.setMode('tenant');
    expect(component.mode()).toBe('tenant');
    component.setMode('admin');
    expect(component.mode()).toBe('admin');
  });

  it('should clear error when switching modes', () => {
    component.error.set('Some error');
    component.setMode('tenant');
    expect(component.error()).toBe('');
  });

  // Admin login
  describe('admin login', () => {
    it('should not do anything with empty token', () => {
      component.token = '';
      component.onAdminLogin();
      expect(component.loading()).toBeFalse();
    });

    it('should set loading to true on admin login attempt', () => {
      component.token = 'test-token';
      component.onAdminLogin();
      expect(component.loading()).toBeTrue();
      httpTesting.expectOne('/api/tenants').flush([]);
    });

    it('should navigate to /dashboard on admin success', () => {
      component.token = 'valid-token';
      component.onAdminLogin();
      httpTesting.expectOne('/api/tenants').flush([]);
      expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
    });

    it('should set error on admin failure without storing token', () => {
      component.token = 'bad-token';
      component.onAdminLogin();
      httpTesting.expectOne('/api/tenants').flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
      expect(component.error()).toBe('Invalid API token. Please check and try again.');
      expect(localStorage.getItem('auth_token')).toBeNull();
    });

    it('should not store token before verification', () => {
      component.token = 'test-token';
      component.onAdminLogin();
      expect(localStorage.getItem('auth_token')).toBeNull();
      httpTesting.expectOne('/api/tenants').flush([]);
    });

    it('should store token in localStorage only after successful verification', () => {
      component.token = 'test-token';
      component.onAdminLogin();
      httpTesting.expectOne('/api/tenants').flush([]);
      expect(localStorage.getItem('auth_token')).toBe('test-token');
    });

    it('should not store token on failed verification', () => {
      component.token = 'bad-token';
      component.onAdminLogin();
      httpTesting.expectOne('/api/tenants').flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
      expect(localStorage.getItem('auth_token')).toBeNull();
    });

    it('should not double-submit while loading', () => {
      component.token = 'test-token';
      component.onAdminLogin();
      expect(component.loading()).toBeTrue();

      component.onAdminLogin();
      httpTesting.expectOne('/api/tenants').flush([]);
    });
  });

  // Tenant portal login
  describe('tenant login', () => {
    it('should not do anything with empty fields', () => {
      component.slug = '';
      component.email = '';
      component.password = '';
      component.onTenantLogin();
      expect(component.loading()).toBeFalse();
    });

    it('should set loading to true on tenant login attempt', () => {
      component.slug = 'test';
      component.email = 'user@test.com';
      component.password = 'password123';
      component.onTenantLogin();
      expect(component.loading()).toBeTrue();

      httpTesting.expectOne('/api/portal/login').flush({
        token: 'jwt', tenant_id: 't-1', tenant_slug: 'test',
        firm_name: 'Test', user_id: 'u-1', email: 'user@test.com', name: 'User',
      });
    });

    it('should navigate to /portal/dashboard on tenant success', () => {
      component.slug = 'test';
      component.email = 'user@test.com';
      component.password = 'correct';
      component.onTenantLogin();

      httpTesting.expectOne('/api/portal/login').flush({
        token: 'jwt', tenant_id: 't-1', tenant_slug: 'test',
        firm_name: 'Test', user_id: 'u-1', email: 'user@test.com', name: 'User',
      });

      expect(router.navigate).toHaveBeenCalledWith(['/portal/dashboard']);
    });

    it('should set error on tenant login failure', () => {
      component.slug = 'test';
      component.email = 'user@test.com';
      component.password = 'wrong';
      component.onTenantLogin();

      httpTesting.expectOne('/api/portal/login').flush('', { status: 401, statusText: 'Unauthorized' });

      expect(component.error()).toBe('Invalid credentials. Check your slug, email, and password.');
      expect(component.loading()).toBeFalse();
    });

    it('should store tenant session on success', () => {
      component.slug = 'test';
      component.email = 'user@test.com';
      component.password = 'correct';
      component.onTenantLogin();

      httpTesting.expectOne('/api/portal/login').flush({
        token: 'jwt-token', tenant_id: 't-1', tenant_slug: 'test',
        firm_name: 'Test Firm', user_id: 'u-1', email: 'user@test.com', name: 'User',
      });

      expect(authService.isTenant()).toBeTrue();
      expect(authService.tenantSession()?.firmName).toBe('Test Firm');
    });

    it('should display forgot password link in tenant mode', () => {
      component.setMode('tenant');
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      const forgotLink = el.querySelector('.forgot-link a');
      expect(forgotLink).toBeTruthy();
      expect(forgotLink?.textContent).toContain('Forgot your password?');
    });

    it('should carry slug to forgot-password link', () => {
      component.setMode('tenant');
      component.slug = 'my-company';
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      const forgotLink = el.querySelector('.forgot-link a') as HTMLAnchorElement;
      expect(forgotLink).toBeTruthy();
      expect(forgotLink?.href).toContain('slug=my-company');
    });

    it('should not double-submit while loading', () => {
      component.slug = 'test';
      component.email = 'user@test.com';
      component.password = 'password123';
      component.onTenantLogin();
      expect(component.loading()).toBeTrue();

      component.onTenantLogin();
      httpTesting.expectOne('/api/portal/login').flush({
        token: 'jwt', tenant_id: 't-1', tenant_slug: 'test',
        firm_name: 'Test', user_id: 'u-1', email: 'user@test.com', name: 'User',
      });
    });

    it('should not display forgot password link in admin mode', () => {
      component.setMode('admin');
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      const forgotLink = el.querySelector('.forgot-link a');
      expect(forgotLink).toBeNull();
    });
  });
});
