import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TenantUserService } from './tenant-user.service';

describe('TenantUserService', () => {
  let service: TenantUserService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TenantUserService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should GET /api/tenants/:id/users', () => {
    service.getUsers('t-1').subscribe(r => expect(r.length).toBe(1));
    httpTesting.expectOne('/api/tenants/t-1/users').flush([{ id: 'u-1' }]);
  });

  it('should POST /api/tenants/:id/users', () => {
    service.createUser('t-1', { email: 'a@b.com', password: 'pass', name: 'User' }).subscribe();
    const req = httpTesting.expectOne('/api/tenants/t-1/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.email).toBe('a@b.com');
    req.flush({ id: 'u-1' });
  });

  it('should DELETE /api/tenants/:id/users/:userId', () => {
    service.deleteUser('t-1', 'u-1').subscribe();
    const req = httpTesting.expectOne('/api/tenants/t-1/users/u-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
