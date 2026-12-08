import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(AuthService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should have isLoggedIn false when no token', () => {
    expect(service.isLoggedIn()).toBeFalse();
  });

  it('should have isAdmin false when no token', () => {
    expect(service.isAdmin()).toBeFalse();
  });

  it('should have isTenant false when no token', () => {
    expect(service.isTenant()).toBeFalse();
  });

  describe('loginAdmin', () => {
    it('should set isLoggedIn and isAdmin to true', () => {
      service.loginAdmin('my-token');
      expect(service.isLoggedIn()).toBeTrue();
      expect(service.isAdmin()).toBeTrue();
      expect(service.isTenant()).toBeFalse();
    });

    it('should store token in localStorage', () => {
      service.loginAdmin('test-token');
      expect(localStorage.getItem('auth_token')).toBe('test-token');
      expect(localStorage.getItem('auth_role')).toBe('admin');
    });

    it('should return token via getToken', () => {
      service.loginAdmin('abc-123');
      expect(service.getToken()).toBe('abc-123');
    });
  });

  describe('loginTenant', () => {
    const session = {
      tenantId: 't-1',
      tenantSlug: 'test',
      firmName: 'Test Firm',
      userId: 'u-1',
      email: 'user@test.com',
      name: 'Test User',
    };

    it('should set isLoggedIn and isTenant to true', () => {
      service.loginTenant('jwt-token', session);
      expect(service.isLoggedIn()).toBeTrue();
      expect(service.isTenant()).toBeTrue();
      expect(service.isAdmin()).toBeFalse();
    });

    it('should store session in localStorage', () => {
      service.loginTenant('jwt-token', session);
      expect(localStorage.getItem('auth_token')).toBe('jwt-token');
      expect(localStorage.getItem('auth_role')).toBe('tenant');
      expect(localStorage.getItem('tenant_session')).toBeTruthy();
    });

    it('should return session via tenantSession', () => {
      service.loginTenant('jwt-token', session);
      expect(service.tenantSession()?.firmName).toBe('Test Firm');
      expect(service.tenantSession()?.tenantId).toBe('t-1');
    });
  });

  describe('login (deprecated)', () => {
    it('should work as loginAdmin', () => {
      service.login('admin-token');
      expect(service.isAdmin()).toBeTrue();
    });
  });

  describe('logout', () => {
    it('should clear all state', () => {
      service.loginAdmin('token');
      service.logout();
      expect(service.isLoggedIn()).toBeFalse();
      expect(service.isAdmin()).toBeFalse();
      expect(service.isTenant()).toBeFalse();
      expect(service.getToken()).toBeNull();
      expect(service.tenantSession()).toBeNull();
      expect(localStorage.getItem('auth_token')).toBeNull();
      expect(localStorage.getItem('auth_role')).toBeNull();
      expect(localStorage.getItem('tenant_session')).toBeNull();
    });
  });

  describe('role', () => {
    it('should return admin for admin login', () => {
      service.loginAdmin('token');
      expect(service.role()).toBe('admin');
    });

    it('should return tenant for tenant login', () => {
      service.loginTenant('token', {
        tenantId: 't-1', tenantSlug: 'test', firmName: 'Test',
        userId: 'u-1', email: 'a@b.com', name: 'User',
      });
      expect(service.role()).toBe('tenant');
    });

    it('should return null when not logged in', () => {
      expect(service.role()).toBeNull();
    });
  });
});
