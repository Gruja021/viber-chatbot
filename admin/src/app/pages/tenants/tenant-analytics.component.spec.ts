import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TenantAnalyticsComponent } from './tenant-analytics.component';

const mockDashboard = {
  period: '30d',
  summary: {
    total_conversations: 100,
    ai_resolved: 80,
    escalated: 20,
    ai_resolution_rate: 80,
    avg_ai_messages_per_conversation: 3.5,
    total_credits_used: 500,
  },
  daily_volumes: [
    { date: '2024-01-01', conversations: 5, messages: 20, escalations: 1 },
    { date: '2024-01-02', conversations: 3, messages: 10, escalations: 0 },
  ],
  platform_breakdown: [
    { platform: 'viber', count: 60, percentage: 60 },
    { platform: 'telegram', count: 40, percentage: 40 },
  ],
  escalation_breakdown: [
    { escalation_type: 'ai_escalation', count: 15 },
  ],
  top_escalation_reasons: [
    { reason: 'Cannot answer pricing', count: 10 },
  ],
};

describe('TenantAnalyticsComponent', () => {
  let component: TenantAnalyticsComponent;
  let fixture: ComponentFixture<TenantAnalyticsComponent>;
  let httpTesting: HttpTestingController;
  let snackBar: MatSnackBar;

  function setup(routeId: string | null = 'tenant-1') {
    TestBed.configureTestingModule({
      imports: [TenantAnalyticsComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: () => routeId } },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TenantAnalyticsComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');
  }

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  beforeEach(() => {
    localStorage.clear();
  });

  it('should create', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);
    expect(component).toBeTruthy();
  });

  it('should load dashboard on init', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.dashboard()?.summary.total_conversations).toBe(100);
    expect(component.loading()).toBeFalse();
  });

  it('should change period', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    component.setPeriod('7d');

    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=7d').flush({ ...mockDashboard, period: '7d' });
    expect(component.period()).toBe('7d');
  });

  it('should show error on load failure', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush('', { status: 500, statusText: 'Error' });

    expect(component.loading()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to load analytics', 'OK', jasmine.any(Object));
  });

  it('should not load when route id is empty', () => {
    setup(null);
    fixture.detectChanges();
    httpTesting.expectNone('/api/tenants/null/analytics');
  });

  it('should calculate max conversations', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.maxConversations()).toBe(5);
  });

  it('should calculate max messages', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.maxMessages()).toBe(20);
  });

  it('should calculate bar height', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.getBarHeight(10, 20)).toBe(55);
    expect(component.getBarHeight(0, 0)).toBe(2);
    expect(component.getBarHeight(20, 20)).toBe(110);
  });

  it('should format date', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.formatDate('2024-01-15')).toBe('1/15');
    expect(component.formatDate('2024-12-01')).toBe('12/1');
  });

  it('should format escalation types', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.formatType('ai_escalation')).toBe('AI Escalation');
    expect(component.formatType('credit_limit')).toBe('Credit Limit');
    expect(component.formatType('unknown_type')).toBe('unknown_type');
  });

  it('should default period to 30d', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.period()).toBe('30d');
  });

  it('should handle empty dashboard data', () => {
    setup();
    fixture.detectChanges();

    const emptyDashboard = {
      ...mockDashboard,
      daily_volumes: [],
      platform_breakdown: [],
      escalation_breakdown: [],
      top_escalation_reasons: [],
    };
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(emptyDashboard);

    expect(component.dashboard()?.daily_volumes.length).toBe(0);
    expect(component.maxConversations()).toBe(1);
  });

  it('should change to 90d period', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    component.setPeriod('90d');

    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=90d').flush({ ...mockDashboard, period: '90d' });
    expect(component.period()).toBe('90d');
  });

  it('should return 1 for maxConversations when no dashboard', () => {
    setup();
    // Before loading
    expect(component.maxConversations()).toBe(1);
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);
  });

  it('should return 1 for maxMessages when no dashboard', () => {
    setup();
    expect(component.maxMessages()).toBe(1);
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);
  });

  it('should handle bar height with zero max', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.getBarHeight(0, 0)).toBe(2);
    expect(component.getBarHeight(5, 0)).toBe(2);
  });

  it('should format all escalation types', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.formatType('handover_keyword')).toBe('Handover Keyword');
    expect(component.formatType('off_hours')).toBe('Off Hours');
  });

  it('should return type as-is for unknown types', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.formatType('some_other_type')).toBe('some_other_type');
  });

  it('should handle dashboard with zero values', () => {
    setup();
    fixture.detectChanges();

    const zeroDashboard = {
      ...mockDashboard,
      summary: {
        total_conversations: 0,
        ai_resolved: 0,
        escalated: 0,
        ai_resolution_rate: 0,
        avg_ai_messages_per_conversation: 0,
        total_credits_used: 0,
      },
    };
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(zeroDashboard);

    expect(component.dashboard()?.summary.total_conversations).toBe(0);
    expect(component.dashboard()?.summary.ai_resolution_rate).toBe(0);
  });

  it('should set loading to true during period change', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.loading()).toBeFalse();
    component.setPeriod('7d');
    expect(component.loading()).toBeTrue();

    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=7d').flush({ ...mockDashboard, period: '7d' });
    expect(component.loading()).toBeFalse();
  });

  it('should handle maxMessages with daily volume data', () => {
    setup();
    fixture.detectChanges();

    const dashWithVolumes = {
      ...mockDashboard,
      daily_volumes: [
        { date: '2024-01-01', conversations: 2, messages: 50, escalations: 0 },
        { date: '2024-01-02', conversations: 1, messages: 10, escalations: 0 },
        { date: '2024-01-03', conversations: 5, messages: 100, escalations: 2 },
      ],
    };
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(dashWithVolumes);

    expect(component.maxMessages()).toBe(100);
    expect(component.maxConversations()).toBe(5);
  });

  it('should format date with single digit month and day', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(mockDashboard);

    expect(component.formatDate('2024-01-01')).toBe('1/1');
    expect(component.formatDate('2024-11-25')).toBe('11/25');
  });
});
