import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PortalEscalationService } from './portal-escalation.service';

describe('PortalEscalationService', () => {
  let service: PortalEscalationService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PortalEscalationService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should GET /api/portal/escalations', () => {
    service.getEscalations().subscribe(r => expect(r.length).toBe(0));
    const req = httpTesting.expectOne('/api/portal/escalations');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should pass resolved filter', () => {
    service.getEscalations({ resolved: false }).subscribe();
    const req = httpTesting.expectOne('/api/portal/escalations?resolved=false');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should GET /api/portal/escalations/stats', () => {
    service.getStats().subscribe(r => expect(r.total).toBe(5));
    const req = httpTesting.expectOne('/api/portal/escalations/stats');
    req.flush({ total: 5, unresolved: 2, by_type: [], top_reasons: [] });
  });

  it('should pass types as comma-separated param', () => {
    service.getEscalations({ types: ['ai_escalation', 'off_hours'] }).subscribe();
    const req = httpTesting.expectOne('/api/portal/escalations?types=ai_escalation,off_hours');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should combine types with resolved param', () => {
    service.getEscalations({ resolved: false, types: ['ai_escalation', 'off_hours'] }).subscribe();
    const req = httpTesting.expectOne('/api/portal/escalations?resolved=false&types=ai_escalation,off_hours');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should not include types param when empty', () => {
    service.getEscalations({ types: [] }).subscribe();
    const req = httpTesting.expectOne('/api/portal/escalations');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should pass limit and offset params', () => {
    service.getEscalations({ limit: 10, offset: 20 }).subscribe();
    const req = httpTesting.expectOne('/api/portal/escalations?limit=10&offset=20');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should PATCH /api/portal/escalations/:id', () => {
    service.markResolved('e-1').subscribe();
    const req = httpTesting.expectOne('/api/portal/escalations/e-1');
    expect(req.request.method).toBe('PATCH');
    req.flush({ id: 'e-1', resolved: true });
  });

  it('should PATCH with knowledge_base_entry_id in body', () => {
    service.markResolved('e-1', 'kb-99').subscribe();
    const req = httpTesting.expectOne('/api/portal/escalations/e-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ knowledge_base_entry_id: 'kb-99' });
    req.flush({ id: 'e-1', resolved: true });
  });

  it('should DELETE /api/portal/escalations/:id', () => {
    service.deleteEscalation('e-1').subscribe();
    const req = httpTesting.expectOne('/api/portal/escalations/e-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('should DELETE /api/portal/escalations/resolved', () => {
    service.deleteResolved().subscribe(r => expect(r.deleted).toBe(3));
    const req = httpTesting.expectOne('/api/portal/escalations/resolved');
    expect(req.request.method).toBe('DELETE');
    req.flush({ deleted: 3 });
  });

  it('should propagate error on deleteEscalation failure', () => {
    let errorCaught = false;
    service.deleteEscalation('e-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/portal/escalations/e-1').flush(
      { error: 'Not found' },
      { status: 404, statusText: 'Not Found' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should propagate error on deleteResolved failure', () => {
    let errorCaught = false;
    service.deleteResolved().subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/portal/escalations/resolved').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );
    expect(errorCaught).toBeTrue();
  });
});
