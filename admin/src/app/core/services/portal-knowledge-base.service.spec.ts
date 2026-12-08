import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PortalKnowledgeBaseService } from './portal-knowledge-base.service';

describe('PortalKnowledgeBaseService', () => {
  let service: PortalKnowledgeBaseService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PortalKnowledgeBaseService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should GET /api/portal/knowledge-base', () => {
    service.getEntries().subscribe(r => expect(r.length).toBe(0));
    httpTesting.expectOne('/api/portal/knowledge-base').flush([]);
  });

  it('should pass search param', () => {
    service.getEntries('test').subscribe();
    httpTesting.expectOne('/api/portal/knowledge-base?search=test').flush([]);
  });

  it('should POST /api/portal/knowledge-base', () => {
    service.createEntry({ question: 'Q', answer: 'A' }).subscribe();
    const req = httpTesting.expectOne('/api/portal/knowledge-base');
    expect(req.request.method).toBe('POST');
    req.flush({ id: 'kb-1' });
  });

  it('should POST /api/portal/knowledge-base/from-escalation', () => {
    service.createFromEscalation('e-1', { question: 'Q', answer: 'A' }).subscribe();
    const req = httpTesting.expectOne('/api/portal/knowledge-base/from-escalation');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.escalation_id).toBe('e-1');
    req.flush({ id: 'kb-1' });
  });

  it('should PUT /api/portal/knowledge-base/:id', () => {
    service.updateEntry('kb-1', { answer: 'Updated' }).subscribe();
    const req = httpTesting.expectOne('/api/portal/knowledge-base/kb-1');
    expect(req.request.method).toBe('PUT');
    req.flush({ id: 'kb-1' });
  });

  it('should DELETE /api/portal/knowledge-base/:id', () => {
    service.deleteEntry('kb-1').subscribe();
    const req = httpTesting.expectOne('/api/portal/knowledge-base/kb-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});
