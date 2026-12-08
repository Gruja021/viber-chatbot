import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { PortalNavbarComponent } from './portal-navbar.component';
import { AuthService } from '../../core/services/auth.service';

describe('PortalNavbarComponent', () => {
  let component: PortalNavbarComponent;
  let fixture: ComponentFixture<PortalNavbarComponent>;
  let authService: AuthService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PortalNavbarComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
      ],
    }).compileComponents();

    authService = TestBed.inject(AuthService);
    authService.loginTenant('jwt', {
      tenantId: 't-1', tenantSlug: 'test', firmName: 'My Company',
      userId: 'u-1', email: 'a@b.com', name: 'User',
    });

    fixture = TestBed.createComponent(PortalNavbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display firm name', () => {
    expect(component.firmName()).toBe('My Company');
  });

  it('should logout on button click', () => {
    spyOn(authService, 'logout');
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    component.logout();
    expect(authService.logout).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });
});
