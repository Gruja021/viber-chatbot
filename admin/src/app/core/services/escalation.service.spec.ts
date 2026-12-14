import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EscalationService } from './escalation.service';

function makeEscalation(overrides: Record<string, unknown> = {}) {
  return {
    id: 'e-1',
    tenant_id: 'tenant-1',
    conversation_id: 'conv-1',
    escalation_type: 'ai_escalation',
    reason: 'Cannot answer',
    user_message: 'What is your return policy?',
    resolved: false,
    resolved_at: null,
    knowledge_base_entry_id: null,
    created_at: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('EscalationService', () => {
  let service: EscalationService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EscalationService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should GET escalations for a tenant', () => {
    const escalations = [makeEscalation()];
    service.getEscalations('tenant-1').subscribe((result) => {
      expect(result.length).toBe(1);
    });
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations');
    expect(req.request.method).toBe('GET');
    req.flush(escalations);
  });

  it('should pass resolved filter', () => {
    service.getEscalations('tenant-1', { resolved: false }).subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations?resolved=false');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should pass pagination params', () => {
    service.getEscalations('tenant-1', { limit: 10, offset: 20 }).subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations?limit=10&offset=20');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should GET stats', () => {
    const stats = { total: 10, unresolved: 3, by_type: [], top_reasons: [] };
    service.getStats('tenant-1').subscribe((result) => {
      expect(result.total).toBe(10);
    });
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats');
    expect(req.request.method).toBe('GET');
    req.flush(stats);
  });

  it('should PATCH to mark resolved', () => {
    const resolved = makeEscalation({ resolved: true });
    service.markResolved('tenant-1', 'e-1').subscribe((result) => {
      expect(result.resolved).toBeTrue();
    });
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1');
    expect(req.request.method).toBe('PATCH');
    req.flush(resolved);
  });

  it('should pass knowledge_base_entry_id when marking resolved', () => {
    service.markResolved('tenant-1', 'e-1', 'kb-1').subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1');
    expect(req.request.body).toEqual({ knowledge_base_entry_id: 'kb-1' });
    req.flush(makeEscalation({ resolved: true }));
  });

  it('should propagate error on getEscalations failure', () => {
    let errorCaught = false;
    service.getEscalations('tenant-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush(
      { error: 'Server error' },
      { status: 500, statusText: 'Internal Server Error' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should propagate error on getStats failure', () => {
    let errorCaught = false;
    service.getStats('tenant-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should propagate error on markResolved failure', () => {
    let errorCaught = false;
    service.markResolved('tenant-1', 'e-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1').flush(
      { error: 'Not found' },
      { status: 404, statusText: 'Not Found' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should pass resolved=true filter', () => {
    service.getEscalations('tenant-1', { resolved: true }).subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations?resolved=true');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should combine resolved filter with pagination', () => {
    service.getEscalations('tenant-1', { resolved: false, limit: 5, offset: 10 }).subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations?resolved=false&limit=5&offset=10');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should not include resolved param when undefined', () => {
    service.getEscalations('tenant-1', {}).subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations');
    expect(req.request.url).toBe('/api/tenants/tenant-1/escalations');
    req.flush([]);
  });

  it('should not include knowledge_base_entry_id when not provided', () => {
    service.markResolved('tenant-1', 'e-1').subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1');
    expect(req.request.body).toEqual({});
    req.flush(makeEscalation({ resolved: true }));
  });

  it('should handle empty escalations list', () => {
    service.getEscalations('tenant-1').subscribe((result) => {
      expect(result.length).toBe(0);
    });
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
  });

  it('should use correct URL for different tenant IDs', () => {
    service.getEscalations('abc-123').subscribe();
    const req = httpTesting.expectOne('/api/tenants/abc-123/escalations');
    expect(req.request.url).toBe('/api/tenants/abc-123/escalations');
    req.flush([]);
  });

  it('should DELETE single escalation', () => {
    service.deleteEscalation('tenant-1', 'e-1').subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('should DELETE resolved escalations', () => {
    service.deleteResolved('tenant-1').subscribe(r => expect(r.deleted).toBe(5));
    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations/resolved');
    expect(req.request.method).toBe('DELETE');
    req.flush({ deleted: 5 });
  });

  it('should propagate error on deleteEscalation failure', () => {
    let errorCaught = false;
    service.deleteEscalation('tenant-1', 'e-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1').flush(
      { error: 'Not found' },
      { status: 404, statusText: 'Not Found' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should propagate error on deleteResolved failure', () => {
    let errorCaught = false;
    service.deleteResolved('tenant-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/resolved').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );
    expect(errorCaught).toBeTrue();
  });
});
