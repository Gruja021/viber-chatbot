import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TenantKnowledgeBaseComponent } from './tenant-knowledge-base.component';
import { KBEntry } from '../../core/models/tenant.model';

function makeEntry(overrides: Partial<KBEntry> = {}): KBEntry {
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

describe('TenantKnowledgeBaseComponent', () => {
  let component: TenantKnowledgeBaseComponent;
  let fixture: ComponentFixture<TenantKnowledgeBaseComponent>;
  let httpTesting: HttpTestingController;
  let snackBar: MatSnackBar;

  function setup(routeId: string | null = 'tenant-1', queryParams: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [TenantKnowledgeBaseComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: () => routeId },
              queryParamMap: { get: (key: string) => queryParams[key] || null },
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TenantKnowledgeBaseComponent);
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
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);
    expect(component).toBeTruthy();
  });

  it('should load entries on init', () => {
    setup();
    fixture.detectChanges();

    const entries = [makeEntry()];
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush(entries);

    expect(component.entries()).toEqual(entries);
    expect(component.loading()).toBeFalse();
  });

  it('should show error on load failure', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush('', { status: 500, statusText: 'Error' });

    expect(component.loading()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to load entries', 'OK', jasmine.any(Object));
  });

  it('should add entry', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    component.form.patchValue({ question: 'q', answer: 'a', keywords: 'kw1, kw2' });
    component.saveEntry();

    expect(component.saving()).toBeTrue();

    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.keywords).toEqual(['kw1', 'kw2']);
    req.flush(makeEntry());

    expect(component.saving()).toBeFalse();
    expect(component.entries().length).toBe(1);
    expect(snackBar.open).toHaveBeenCalledWith('Entry added', 'OK', jasmine.any(Object));
  });

  it('should not save when form is invalid', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    component.form.patchValue({ question: '', answer: '' });
    component.saveEntry();
    // No POST request should be made
  });

  it('should edit entry', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([makeEntry()]);

    component.editEntry(makeEntry());
    expect(component.editingId()).toBe('kb-1');
    expect(component.form.get('question')?.value).toBe('What is your return policy?');

    component.form.patchValue({ answer: 'Updated answer' });
    component.saveEntry();

    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1');
    expect(req.request.method).toBe('PUT');
    req.flush(makeEntry({ answer: 'Updated answer' }));

    expect(component.editingId()).toBeNull();
    expect(snackBar.open).toHaveBeenCalledWith('Entry updated', 'OK', jasmine.any(Object));
  });

  it('should cancel edit', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    component.editEntry(makeEntry());
    expect(component.editingId()).toBe('kb-1');

    component.cancelEdit();
    expect(component.editingId()).toBeNull();
  });

  it('should toggle active', () => {
    setup();
    fixture.detectChanges();

    const entry = makeEntry({ is_active: true });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([entry]);

    component.toggleActive(entry);

    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ is_active: false });
    req.flush({ ...entry, is_active: false });

    expect(component.entries()[0].is_active).toBeFalse();
  });

  it('should delete entry on confirm', () => {
    setup();
    spyOn(window, 'confirm').and.returnValue(true);
    fixture.detectChanges();

    const entry = makeEntry();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([entry]);

    component.deleteEntry(entry);

    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(component.entries().length).toBe(0);
    expect(snackBar.open).toHaveBeenCalledWith('Entry deleted', 'OK', jasmine.any(Object));
  });

  it('should not delete when user cancels', () => {
    setup();
    spyOn(window, 'confirm').and.returnValue(false);
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([makeEntry()]);

    component.deleteEntry(makeEntry());
    // No DELETE request
  });

  it('should truncate text', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    expect(component.truncate('short', 80)).toBe('short');
    expect(component.truncate('a'.repeat(100), 80)).toBe('a'.repeat(80) + '...');
  });

  it('should pre-fill form from escalation query params', () => {
    setup('tenant-1', { fromEscalation: 'e-1', question: 'Why is this?' });
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    expect(component.form.get('question')?.value).toBe('Why is this?');
  });

  it('should not load when route id is empty', () => {
    setup(null);
    fixture.detectChanges();
    httpTesting.expectNone('/api/tenants/null/knowledge-base');
  });

  it('should have correct displayed columns', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);
    expect(component.displayedColumns).toContain('question');
    expect(component.displayedColumns).toContain('usage_count');
  });

  it('should show error on add failure', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    component.form.patchValue({ question: 'q', answer: 'a' });
    component.saveEntry();

    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );

    expect(component.saving()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to add entry', 'OK', jasmine.any(Object));
  });

  it('should show error on update failure', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([makeEntry()]);

    component.editEntry(makeEntry());
    component.form.patchValue({ answer: 'Updated' });
    component.saveEntry();

    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );

    expect(component.saving()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to update entry', 'OK', jasmine.any(Object));
  });

  it('should show error on toggle active failure', () => {
    setup();
    fixture.detectChanges();

    const entry = makeEntry({ is_active: true });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([entry]);

    component.toggleActive(entry);

    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );

    expect(snackBar.open).toHaveBeenCalledWith('Failed to update entry', 'OK', jasmine.any(Object));
  });

  it('should show error on delete failure', () => {
    setup();
    spyOn(window, 'confirm').and.returnValue(true);
    fixture.detectChanges();

    const entry = makeEntry();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([entry]);

    component.deleteEntry(entry);

    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );

    expect(snackBar.open).toHaveBeenCalledWith('Failed to delete entry', 'OK', jasmine.any(Object));
  });

  it('should save from escalation when fromEscalationId is set', () => {
    setup('tenant-1', { fromEscalation: 'e-1', question: 'Why is this?' });
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    component.form.patchValue({ answer: 'Because of that.' });
    component.saveEntry();

    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/from-escalation');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.escalation_id).toBe('e-1');
    expect(req.request.body.question).toBe('Why is this?');
    expect(req.request.body.answer).toBe('Because of that.');
    req.flush(makeEntry({ question: 'Why is this?', answer: 'Because of that.' }));

    expect(snackBar.open).toHaveBeenCalledWith('Entry created from escalation', 'OK', jasmine.any(Object));
  });

  it('should show error on from-escalation save failure', () => {
    setup('tenant-1', { fromEscalation: 'e-1', question: 'Why?' });
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    component.form.patchValue({ answer: 'Because.' });
    component.saveEntry();

    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/from-escalation').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );

    expect(component.saving()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to create entry', 'OK', jasmine.any(Object));
  });

  it('should parse keywords from comma-separated string', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    component.form.patchValue({ question: 'q', answer: 'a', keywords: 'return, refund, exchange' });
    component.saveEntry();

    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base');
    expect(req.request.body.keywords).toEqual(['return', 'refund', 'exchange']);
    req.flush(makeEntry());
  });

  it('should handle empty keywords string', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    component.form.patchValue({ question: 'q', answer: 'a', keywords: '' });
    component.saveEntry();

    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base');
    expect(req.request.body.keywords).toEqual([]);
    req.flush(makeEntry());
  });

  it('should toggle inactive entry to active', () => {
    setup();
    fixture.detectChanges();

    const entry = makeEntry({ is_active: false });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([entry]);

    component.toggleActive(entry);

    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1');
    expect(req.request.body).toEqual({ is_active: true });
    req.flush({ ...entry, is_active: true });

    expect(component.entries()[0].is_active).toBeTrue();
    expect(snackBar.open).toHaveBeenCalledWith('Entry activated', 'OK', jasmine.any(Object));
  });

  it('should show deactivated message when toggling active to inactive', () => {
    setup();
    fixture.detectChanges();

    const entry = makeEntry({ is_active: true });
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([entry]);

    component.toggleActive(entry);

    const req = httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base/kb-1');
    req.flush({ ...entry, is_active: false });

    expect(snackBar.open).toHaveBeenCalledWith('Entry deactivated', 'OK', jasmine.any(Object));
  });

  it('should reset form after successful add', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    component.form.patchValue({ question: 'q', answer: 'a' });
    component.saveEntry();

    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush(makeEntry());

    expect(component.form.get('question')?.value).toBeFalsy();
    expect(component.form.get('answer')?.value).toBeFalsy();
  });

  it('should populate keywords in form when editing', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([makeEntry()]);

    component.editEntry(makeEntry({ keywords: ['a', 'b', 'c'] }));
    expect(component.form.get('keywords')?.value).toBe('a, b, c');
  });

  it('should handle truncate with exact max length', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/knowledge-base').flush([]);

    const text = 'a'.repeat(80);
    expect(component.truncate(text, 80)).toBe(text); // exactly 80, no truncation
  });
});
