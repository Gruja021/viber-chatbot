import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PortalEscalationsComponent } from './portal-escalations.component';
import { AuthService } from '../../core/services/auth.service';

describe('PortalEscalationsComponent', () => {
  let component: PortalEscalationsComponent;
  let fixture: ComponentFixture<PortalEscalationsComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PortalEscalationsComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();

    TestBed.inject(AuthService).loginTenant('jwt', {
      tenantId: 't-1', tenantSlug: 'test', firmName: 'Test',
      userId: 'u-1', email: 'a@b.com', name: 'User',
    });

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PortalEscalationsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    // Flush initial requests
    httpTesting.expectOne('/api/portal/escalations').flush([]);
    httpTesting.expectOne('/api/portal/escalations/stats').flush({
      total: 5, unresolved: 2, by_type: [], top_reasons: [],
    });
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load escalations on init', () => {
    expect(component.loading()).toBeFalse();
    expect(component.escalations().length).toBe(0);
  });

  it('should load stats on init', () => {
    expect(component.stats()!.total).toBe(5);
  });

  it('should format escalation type', () => {
    expect(component.formatType('ai_escalation')).toBe('AI Escalation');
    expect(component.formatType('credit_limit')).toBe('Credit Limit');
  });

  it('should change filter and reload', () => {
    component.setFilter('unresolved');
    expect(component.filter()).toBe('unresolved');
    httpTesting.expectOne('/api/portal/escalations?resolved=false').flush([]);
  });
});
