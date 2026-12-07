import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AnalyticsService } from './analytics.service';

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
  daily_volumes: [],
  platform_breakdown: [],
  escalation_breakdown: [],
  top_escalation_reasons: [],
};

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AnalyticsService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should GET dashboard with default period', () => {
    service.getDashboard('tenant-1').subscribe((result) => {
      expect(result.period).toBe('30d');
    });
    const req = httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d');
    expect(req.request.method).toBe('GET');
    req.flush(mockDashboard);
  });

  it('should GET dashboard with custom period', () => {
    service.getDashboard('tenant-1', '7d').subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=7d');
    expect(req.request.method).toBe('GET');
    req.flush({ ...mockDashboard, period: '7d' });
  });

  it('should GET summary', () => {
    service.getSummary('tenant-1', '90d').subscribe((result) => {
      expect(result.total_conversations).toBe(100);
    });
    const req = httpTesting.expectOne('/api/tenants/tenant-1/analytics/summary?period=90d');
    expect(req.request.method).toBe('GET');
    req.flush(mockDashboard.summary);
  });

  it('should propagate error on getDashboard failure', () => {
    let errorCaught = false;
    service.getDashboard('tenant-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should use correct URL for different tenant IDs', () => {
    service.getDashboard('abc-123').subscribe();
    const req = httpTesting.expectOne('/api/tenants/abc-123/analytics?period=30d');
    expect(req.request.url).toBe('/api/tenants/abc-123/analytics');
    req.flush(mockDashboard);
  });

  it('should propagate error on getSummary failure', () => {
    let errorCaught = false;
    service.getSummary('tenant-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/analytics/summary?period=30d').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should GET summary with default 30d period', () => {
    service.getSummary('tenant-1').subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/analytics/summary?period=30d');
    expect(req.request.method).toBe('GET');
    req.flush(mockDashboard.summary);
  });

  it('should GET dashboard with 90d period', () => {
    service.getDashboard('tenant-1', '90d').subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=90d');
    expect(req.request.method).toBe('GET');
    req.flush({ ...mockDashboard, period: '90d' });
  });

  it('should return full dashboard structure', () => {
    const fullDashboard = {
      ...mockDashboard,
      daily_volumes: [{ date: '2024-01-01', conversations: 5, messages: 20, escalations: 1 }],
      platform_breakdown: [{ platform: 'viber', count: 60, percentage: 100 }],
    };
    service.getDashboard('tenant-1').subscribe((result) => {
      expect(result.daily_volumes.length).toBe(1);
      expect(result.platform_breakdown.length).toBe(1);
    });
    httpTesting.expectOne('/api/tenants/tenant-1/analytics?period=30d').flush(fullDashboard);
  });

  it('should use correct URL for getSummary with different tenant', () => {
    service.getSummary('xyz-456', '7d').subscribe();
    const req = httpTesting.expectOne('/api/tenants/xyz-456/analytics/summary?period=7d');
    expect(req.request.url).toBe('/api/tenants/xyz-456/analytics/summary');
    req.flush(mockDashboard.summary);
  });
});
