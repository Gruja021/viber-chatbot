import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { KnowledgeBaseService } from './knowledge-base.service';

function makeEntry(overrides: Record<string, unknown> = {}) {
  return {
    id: 'kb-1',
    tenant_id: 'tenant-1',
    question: 'What is your return policy?',
    answer: '30 day returns.',
    keywords: ['return', 'refund'],
    is_active: true,
    usage_count: 5,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('KnowledgeBaseService', () => {
  let service: KnowledgeBaseService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(KnowledgeBaseService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should GET entries', () => {
    service.getEntries('tenant-1').subscribe((result) => {
      expect(result.length).toBe(1);
    });
    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base');
    expect(req.request.method).toBe('GET');
    req.flush([makeEntry()]);
  });

  it('should pass search param', () => {
    service.getEntries('tenant-1', 'return').subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base?search=return');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should POST to create entry', () => {
    service.createEntry('tenant-1', { question: 'q', answer: 'a' }).subscribe((result) => {
      expect(result.question).toBe('What is your return policy?');
    });
    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.question).toBe('q');
    req.flush(makeEntry());
  });

  it('should POST to create from escalation', () => {
    service.createFromEscalation('tenant-1', 'e-1', { question: 'q', answer: 'a' }).subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/from-escalation');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.escalation_id).toBe('e-1');
    req.flush(makeEntry());
  });

  it('should PUT to update entry', () => {
    service.updateEntry('tenant-1', 'kb-1', { answer: 'updated' }).subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1');
    expect(req.request.method).toBe('PUT');
    req.flush(makeEntry({ answer: 'updated' }));
  });

  it('should DELETE entry', () => {
    service.deleteEntry('tenant-1', 'kb-1').subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('should propagate error on getEntries failure', () => {
    let errorCaught = false;
    service.getEntries('tenant-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should propagate error on createEntry failure', () => {
    let errorCaught = false;
    service.createEntry('tenant-1', { question: 'q', answer: 'a' }).subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush(
      { error: 'Error' },
      { status: 400, statusText: 'Bad Request' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should propagate error on createFromEscalation failure', () => {
    let errorCaught = false;
    service.createFromEscalation('tenant-1', 'e-1', { question: 'q', answer: 'a' }).subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/from-escalation').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should propagate error on updateEntry failure', () => {
    let errorCaught = false;
    service.updateEntry('tenant-1', 'kb-1', { answer: 'updated' }).subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1').flush(
      { error: 'Not found' },
      { status: 404, statusText: 'Not Found' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should propagate error on deleteEntry failure', () => {
    let errorCaught = false;
    service.deleteEntry('tenant-1', 'kb-1').subscribe({
      error: () => { errorCaught = true; },
    });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );
    expect(errorCaught).toBeTrue();
  });

  it('should pass keywords in createEntry body', () => {
    service.createEntry('tenant-1', { question: 'q', answer: 'a', keywords: ['k1', 'k2'] }).subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base');
    expect(req.request.body.keywords).toEqual(['k1', 'k2']);
    req.flush(makeEntry());
  });

  it('should pass input fields in createFromEscalation body', () => {
    service.createFromEscalation('tenant-1', 'e-1', { question: 'q', answer: 'a', keywords: ['kw'] }).subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/from-escalation');
    expect(req.request.body.escalation_id).toBe('e-1');
    expect(req.request.body.question).toBe('q');
    expect(req.request.body.answer).toBe('a');
    expect(req.request.body.keywords).toEqual(['kw']);
    req.flush(makeEntry());
  });

  it('should handle empty entries list', () => {
    service.getEntries('tenant-1').subscribe((result) => {
      expect(result.length).toBe(0);
    });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);
  });

  it('should not pass search param when not provided', () => {
    service.getEntries('tenant-1').subscribe();
    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base');
    expect(req.request.url).toBe('/api/tenants/tenant-1/knowledge-base');
    req.flush([]);
  });

  it('should use correct URL for different tenant IDs', () => {
    service.getEntries('abc-123').subscribe();
    const req = httpTesting.expectOne('/api/tenants/abc-123/knowledge-base');
    expect(req.request.url).toBe('/api/tenants/abc-123/knowledge-base');
    req.flush([]);
  });
});
