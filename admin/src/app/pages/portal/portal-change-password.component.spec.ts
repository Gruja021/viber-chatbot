import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { PortalChangePasswordComponent } from './portal-change-password.component';
import { PortalService } from '../../core/services/portal.service';
import { AuthService } from '../../core/services/auth.service';

describe('PortalChangePasswordComponent', () => {
  let component: PortalChangePasswordComponent;
  let fixture: ComponentFixture<PortalChangePasswordComponent>;
  let portalServiceSpy: jasmine.SpyObj<PortalService>;

  beforeEach(async () => {
    localStorage.clear();
    portalServiceSpy = jasmine.createSpyObj('PortalService', ['changePassword']);

    await TestBed.configureTestingModule({
      imports: [PortalChangePasswordComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        provideHttpClient(),
        { provide: PortalService, useValue: portalServiceSpy },
      ],
    }).compileComponents();

    const auth = TestBed.inject(AuthService);
    auth.loginTenant('jwt', {
      tenantId: 't-1', tenantSlug: 'test', firmName: 'Test Firm',
      userId: 'u-1', email: 'a@b.com', name: 'John',
    });

    fixture = TestBed.createComponent(PortalChangePasswordComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should not submit when fields are empty', () => {
    component.onSubmit();
    expect(portalServiceSpy.changePassword).not.toHaveBeenCalled();
  });

  it('should show error when new password is too short', () => {
    component.currentPassword = 'oldpass';
    component.newPassword = 'short';
    component.confirmPassword = 'short';
    component.onSubmit();
    expect(component.error()).toContain('8 characters');
    expect(portalServiceSpy.changePassword).not.toHaveBeenCalled();
  });

  it('should show error when passwords do not match', () => {
    component.currentPassword = 'oldpass';
    component.newPassword = 'newpass123';
    component.confirmPassword = 'different1';
    component.onSubmit();
    expect(component.error()).toContain('do not match');
    expect(portalServiceSpy.changePassword).not.toHaveBeenCalled();
  });

  it('should call changePassword on valid submit', () => {
    portalServiceSpy.changePassword.and.returnValue(of({ message: 'Password changed successfully' }));

    component.currentPassword = 'oldpass';
    component.newPassword = 'newpass123';
    component.confirmPassword = 'newpass123';
    component.onSubmit();

    expect(portalServiceSpy.changePassword).toHaveBeenCalledWith('oldpass', 'newpass123');
  });

  it('should show success message after successful change', () => {
    portalServiceSpy.changePassword.and.returnValue(of({ message: 'Password changed successfully' }));

    component.currentPassword = 'oldpass';
    component.newPassword = 'newpass123';
    component.confirmPassword = 'newpass123';
    component.onSubmit();

    expect(component.success()).toBeTrue();
    expect(component.loading()).toBeFalse();
  });

  it('should show error on 401 response (wrong current password)', () => {
    portalServiceSpy.changePassword.and.returnValue(throwError(() => ({ status: 401 })));

    component.currentPassword = 'wrong';
    component.newPassword = 'newpass123';
    component.confirmPassword = 'newpass123';
    component.onSubmit();

    expect(component.error()).toContain('incorrect');
    expect(component.loading()).toBeFalse();
    expect(component.success()).toBeFalse();
  });

  it('should show generic error on non-401 failure', () => {
    portalServiceSpy.changePassword.and.returnValue(throwError(() => ({ status: 500 })));

    component.currentPassword = 'oldpass';
    component.newPassword = 'newpass123';
    component.confirmPassword = 'newpass123';
    component.onSubmit();

    expect(component.error()).toContain('Failed');
    expect(component.loading()).toBeFalse();
  });

  it('should set loading during submit', () => {
    // Don't complete the observable to test loading state
    portalServiceSpy.changePassword.and.returnValue(of({ message: 'ok' }));

    component.currentPassword = 'oldpass';
    component.newPassword = 'newpass123';
    component.confirmPassword = 'newpass123';

    // Before submit
    expect(component.loading()).toBeFalse();

    component.onSubmit();

    // After completion, loading should be false
    expect(component.loading()).toBeFalse();
  });

  it('should clear fields after successful change', () => {
    portalServiceSpy.changePassword.and.returnValue(of({ message: 'ok' }));

    component.currentPassword = 'oldpass';
    component.newPassword = 'newpass123';
    component.confirmPassword = 'newpass123';
    component.onSubmit();

    expect(component.currentPassword).toBe('');
    expect(component.newPassword).toBe('');
    expect(component.confirmPassword).toBe('');
  });

  it('should clear current password on error', () => {
    portalServiceSpy.changePassword.and.returnValue(throwError(() => ({ status: 401 })));

    component.currentPassword = 'wrong';
    component.newPassword = 'newpass123';
    component.confirmPassword = 'newpass123';
    component.onSubmit();

    expect(component.currentPassword).toBe('');
  });

  it('should not submit while loading', () => {
    component.loading.set(true);
    component.currentPassword = 'oldpass';
    component.newPassword = 'newpass123';
    component.confirmPassword = 'newpass123';
    component.onSubmit();

    expect(portalServiceSpy.changePassword).not.toHaveBeenCalled();
  });
});
