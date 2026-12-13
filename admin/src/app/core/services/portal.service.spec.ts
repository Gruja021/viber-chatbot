import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PortalService } from './portal.service';

describe('PortalService', () => {
  let service: PortalService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PortalService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should POST to /api/portal/login', () => {
    const resp = { token: 'jwt', tenant_id: 't-1', tenant_slug: 'test', firm_name: 'Test', user_id: 'u-1', email: 'a@b.com', name: 'User' };
    service.login({ slug: 'test', email: 'a@b.com', password: 'pass' }).subscribe(r => {
      expect(r.token).toBe('jwt');
    });
    const req = httpTesting.expectOne('/api/portal/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ slug: 'test', email: 'a@b.com', password: 'pass' });
    req.flush(resp);
  });

  it('should GET /api/portal/me', () => {
    service.getMe().subscribe(r => {
      expect(r.user.email).toBe('a@b.com');
    });
    const req = httpTesting.expectOne('/api/portal/me');
    expect(req.request.method).toBe('GET');
    req.flush({ user: { id: 'u-1', email: 'a@b.com', name: 'User' }, tenant: { id: 't-1', slug: 'test', firm_name: 'Test' } });
  });

  it('should POST to /api/portal/forgot-password', () => {
    service.forgotPassword('test', 'a@b.com').subscribe(r => {
      expect(r.message).toBeTruthy();
    });
    const req = httpTesting.expectOne('/api/portal/forgot-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ slug: 'test', email: 'a@b.com' });
    req.flush({ message: 'ok' });
  });

  it('should POST to /api/portal/reset-password', () => {
    service.resetPassword('token123', 'newpass').subscribe(r => {
      expect(r.message).toBeTruthy();
    });
    const req = httpTesting.expectOne('/api/portal/reset-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ token: 'token123', password: 'newpass' });
    req.flush({ message: 'ok' });
  });
});
