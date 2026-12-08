import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { portalGuard } from './portal.guard';
import { AuthService } from '../services/auth.service';

describe('portalGuard', () => {
  let authService: AuthService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: Router,
          useValue: {
            createUrlTree: jasmine.createSpy('createUrlTree').and.callFake(
              (commands: string[]) => ({ toString: () => commands.join('/') } as unknown as UrlTree)
            ),
          },
        },
      ],
    });
    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should return true when user is tenant', () => {
    authService.loginTenant('jwt', {
      tenantId: 't-1', tenantSlug: 'test', firmName: 'Test',
      userId: 'u-1', email: 'a@b.com', name: 'User',
    });
    const result = TestBed.runInInjectionContext(() => portalGuard({} as any, {} as any));
    expect(result).toBeTrue();
  });

  it('should redirect to /login when not logged in', () => {
    const result = TestBed.runInInjectionContext(() => portalGuard({} as any, {} as any));
    expect(result).not.toBeTrue();
    expect(router.createUrlTree).toHaveBeenCalledWith(['/login']);
  });

  it('should redirect to /dashboard when logged in as admin', () => {
    authService.loginAdmin('token');
    const result = TestBed.runInInjectionContext(() => portalGuard({} as any, {} as any));
    expect(result).not.toBeTrue();
    expect(router.createUrlTree).toHaveBeenCalledWith(['/dashboard']);
  });
});
