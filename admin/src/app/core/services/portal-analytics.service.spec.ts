import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PortalAnalyticsService } from './portal-analytics.service';

describe('PortalAnalyticsService', () => {
  let service: PortalAnalyticsService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PortalAnalyticsService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should GET /api/portal/analytics', () => {
    service.getDashboard().subscribe();
    const req = httpTesting.expectOne('/api/portal/analytics?period=30d');
    expect(req.request.method).toBe('GET');
    req.flush({ period: '30d', summary: {} });
  });

  it('should pass period param', () => {
    service.getDashboard('7d').subscribe();
    const req = httpTesting.expectOne('/api/portal/analytics?period=7d');
    expect(req.request.method).toBe('GET');
    req.flush({});
  });

  it('should GET /api/portal/analytics/summary', () => {
    service.getSummary().subscribe();
    const req = httpTesting.expectOne('/api/portal/analytics/summary?period=30d');
    expect(req.request.method).toBe('GET');
    req.flush({});
  });
});
