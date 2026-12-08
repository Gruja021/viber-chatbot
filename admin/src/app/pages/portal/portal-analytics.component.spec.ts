import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { PortalAnalyticsComponent } from './portal-analytics.component';
import { AuthService } from '../../core/services/auth.service';

describe('PortalAnalyticsComponent', () => {
  let component: PortalAnalyticsComponent;
  let fixture: ComponentFixture<PortalAnalyticsComponent>;
  let httpTesting: HttpTestingController;

  const mockDashboard = {
    period: '30d',
    summary: {
      total_conversations: 100,
      ai_resolved: 80,
      escalated: 20,
      ai_resolution_rate: 80,
      avg_ai_messages_per_conversation: 3,
      total_credits_used: 500,
    },
    daily_volumes: [],
    platform_breakdown: [],
    escalation_breakdown: [],
    top_escalation_reasons: [],
  };

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PortalAnalyticsComponent],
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
    fixture = TestBed.createComponent(PortalAnalyticsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpTesting.expectOne('/api/portal/analytics?period=30d').flush(mockDashboard);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load dashboard on init', () => {
    expect(component.loading()).toBeFalse();
    expect(component.dashboard()!.summary.total_conversations).toBe(100);
  });

  it('should change period and reload', () => {
    component.setPeriod('7d');
    expect(component.period()).toBe('7d');
    httpTesting.expectOne('/api/portal/analytics?period=7d').flush(mockDashboard);
  });

  it('should format escalation type', () => {
    expect(component.formatType('ai_escalation')).toBe('AI Escalation');
  });

  it('should format date', () => {
    const result = component.formatDate('2024-03-15');
    expect(result).toContain('/');
  });
});
