import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { PortalDashboardComponent } from './portal-dashboard.component';
import { AuthService } from '../../core/services/auth.service';

describe('PortalDashboardComponent', () => {
  let component: PortalDashboardComponent;
  let fixture: ComponentFixture<PortalDashboardComponent>;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PortalDashboardComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
      ],
    }).compileComponents();

    const auth = TestBed.inject(AuthService);
    auth.loginTenant('jwt', {
      tenantId: 't-1', tenantSlug: 'test', firmName: 'Test Firm',
      userId: 'u-1', email: 'a@b.com', name: 'John',
    });

    fixture = TestBed.createComponent(PortalDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display firm name', () => {
    expect(component.firmName()).toBe('Test Firm');
  });

  it('should display user name', () => {
    expect(component.userName()).toBe('John');
  });
});
