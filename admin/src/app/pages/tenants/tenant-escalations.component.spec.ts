import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TenantEscalationsComponent } from './tenant-escalations.component';
import { Escalation } from '../../core/models/tenant.model';

function makeEscalation(overrides: Partial<Escalation> = {}): Escalation {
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

describe('TenantEscalationsComponent', () => {
  let component: TenantEscalationsComponent;
  let fixture: ComponentFixture<TenantEscalationsComponent>;
  let httpTesting: HttpTestingController;
  let snackBar: MatSnackBar;

  function setup(routeId: string | null = 'tenant-1') {
    TestBed.configureTestingModule({
      imports: [TenantEscalationsComponent],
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

    fixture = TestBed.createComponent(TenantEscalationsComponent);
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
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });
    expect(component).toBeTruthy();
  });

  it('should load escalations on init', () => {
    setup();
    fixture.detectChanges();

    const escalations = [makeEscalation()];
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush(escalations);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 1, by_type: [], top_reasons: [] });

    expect(component.escalations()).toEqual(escalations);
    expect(component.loading()).toBeFalse();
  });

  it('should load stats on init', () => {
    setup();
    fixture.detectChanges();

    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    const stats = { total: 10, unresolved: 3, by_type: [{ escalation_type: 'ai_escalation', count: 7 }], top_reasons: [] };
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush(stats);

    expect(component.stats()?.total).toBe(10);
    expect(component.stats()?.unresolved).toBe(3);
  });

  it('should filter by resolved status', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    component.setFilter('unresolved');

    httpTesting.expectOne('/api/tenants/tenant-1/escalations?resolved=false').flush([]);
    expect(component.filter()).toBe('unresolved');
  });

  it('should resolve escalation', () => {
    setup();
    fixture.detectChanges();

    const esc = makeEscalation();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([esc]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 1, by_type: [], top_reasons: [] });

    component.resolve(esc as any);

    const patchReq = httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1');
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush({ ...esc, resolved: true });

    // Stats reload
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 0, by_type: [], top_reasons: [] });

    expect(component.escalations()[0].resolved).toBeTrue();
    expect(snackBar.open).toHaveBeenCalledWith('Escalation resolved', 'OK', jasmine.any(Object));
  });

  it('should show error on load failure', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush('', { status: 500, statusText: 'Error' });
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    expect(component.loading()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to load escalations', 'OK', jasmine.any(Object));
  });

  it('should not load when route id is empty', () => {
    setup(null);
    fixture.detectChanges();
    httpTesting.expectNone('/api/tenants/null/escalations');
  });

  it('should format escalation types', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    expect(component.formatType('ai_escalation')).toBe('AI Escalation');
    expect(component.formatType('credit_limit')).toBe('Credit Limit');
    expect(component.formatType('handover_keyword')).toBe('Handover Keyword');
    expect(component.formatType('off_hours')).toBe('Off Hours');
    expect(component.formatType('unknown')).toBe('unknown');
  });

  it('should have correct displayed columns', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });
    expect(component.displayedColumns).toContain('reason');
    expect(component.displayedColumns).toContain('actions');
  });

  it('should filter by resolved status', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    component.setFilter('resolved');

    httpTesting.expectOne('/api/tenants/tenant-1/escalations?resolved=true').flush([]);
    expect(component.filter()).toBe('resolved');
  });

  it('should load all when filter is "all"', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    component.setFilter('all');

    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    expect(component.filter()).toBe('all');
  });

  it('should show error on resolve failure', () => {
    setup();
    fixture.detectChanges();

    const esc = makeEscalation();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([esc]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 1, by_type: [], top_reasons: [] });

    component.resolve(esc as any);

    httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1').flush(
      { error: 'Error' },
      { status: 500, statusText: 'Error' }
    );

    expect(snackBar.open).toHaveBeenCalledWith('Failed to resolve escalation', 'OK', jasmine.any(Object));
  });

  it('should handle empty escalation list', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    expect(component.escalations()).toEqual([]);
    expect(component.loading()).toBeFalse();
  });

  it('should have reasonColumns for top reasons table', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });
    expect(component.reasonColumns).toContain('reason');
    expect(component.reasonColumns).toContain('count');
    expect(component.reasonColumns).toContain('escalation_type');
  });

  it('should handle stats with by_type data', () => {
    setup();
    fixture.detectChanges();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    const stats = {
      total: 20,
      unresolved: 10,
      by_type: [
        { escalation_type: 'ai_escalation', count: 15 },
        { escalation_type: 'handover_keyword', count: 5 },
      ],
      top_reasons: [
        { reason: 'Cannot answer', count: 10, escalation_type: 'ai_escalation' },
      ],
    };
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush(stats);

    expect(component.stats()?.by_type.length).toBe(2);
    expect(component.stats()?.top_reasons.length).toBe(1);
  });

  it('should update escalation in list after resolve', () => {
    setup();
    fixture.detectChanges();

    const esc = makeEscalation();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([esc]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 1, by_type: [], top_reasons: [] });

    expect(component.escalations()[0].resolved).toBeFalse();

    component.resolve(esc as any);
    const patchReq = httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1');
    patchReq.flush({ ...esc, resolved: true });
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 0, by_type: [], top_reasons: [] });

    expect(component.escalations()[0].resolved).toBeTrue();
  });

  it('should delete single escalation after confirm', () => {
    setup();
    fixture.detectChanges();

    const esc = makeEscalation();
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([esc]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 1, by_type: [], top_reasons: [] });

    spyOn(window, 'confirm').and.returnValue(true);
    component.deleteEscalation(esc as any);

    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    expect(component.escalations().find(e => e.id === 'e-1')).toBeUndefined();
    expect(snackBar.open).toHaveBeenCalledWith('Escalation deleted', 'OK', jasmine.any(Object));
  });

  it('should not delete when confirm is cancelled', () => {
    setup();
    fixture.detectChanges();

    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    spyOn(window, 'confirm').and.returnValue(false);
    component.deleteEscalation({ id: 'e-1' } as any);

    httpTesting.expectNone('/api/tenants/tenant-1/escalations/e-1');
  });

  it('should show error on delete failure', () => {
    setup();
    fixture.detectChanges();

    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    spyOn(window, 'confirm').and.returnValue(true);
    component.deleteEscalation({ id: 'e-fail' } as any);

    httpTesting.expectOne('/api/tenants/tenant-1/escalations/e-fail').flush('error', { status: 500, statusText: 'Error' });

    expect(snackBar.open).toHaveBeenCalledWith('Failed to delete escalation', 'OK', jasmine.any(Object));
  });

  it('should delete all resolved escalations after confirm', () => {
    setup();
    fixture.detectChanges();

    const resolved = makeEscalation({ resolved: true });
    const unresolved = makeEscalation({ id: 'e-2', resolved: false });
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([resolved, unresolved]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 2, unresolved: 1, by_type: [], top_reasons: [] });

    spyOn(window, 'confirm').and.returnValue(true);
    component.deleteAllResolved();

    const req = httpTesting.expectOne('/api/tenants/tenant-1/escalations/resolved');
    expect(req.request.method).toBe('DELETE');
    req.flush({ deleted: 1 });

    // Reload
    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([unresolved]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 1, by_type: [], top_reasons: [] });

    expect(snackBar.open).toHaveBeenCalledWith('1 resolved escalation(s) deleted', 'OK', jasmine.any(Object));
  });

  it('should not delete all resolved when confirm is cancelled', () => {
    setup();
    fixture.detectChanges();

    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([makeEscalation({ resolved: true })]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 0, by_type: [], top_reasons: [] });

    spyOn(window, 'confirm').and.returnValue(false);
    component.deleteAllResolved();

    httpTesting.expectNone('/api/tenants/tenant-1/escalations/resolved');
  });

  it('should show error on delete all resolved failure', () => {
    setup();
    fixture.detectChanges();

    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([makeEscalation({ resolved: true })]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 1, unresolved: 0, by_type: [], top_reasons: [] });

    spyOn(window, 'confirm').and.returnValue(true);
    component.deleteAllResolved();

    httpTesting.expectOne('/api/tenants/tenant-1/escalations/resolved').flush('error', { status: 500, statusText: 'Error' });

    expect(snackBar.open).toHaveBeenCalledWith('Failed to delete resolved escalations', 'OK', jasmine.any(Object));
  });

  it('should compute hasResolved correctly', () => {
    setup();
    fixture.detectChanges();

    httpTesting.expectOne('/api/tenants/tenant-1/escalations').flush([]);
    httpTesting.expectOne('/api/tenants/tenant-1/escalations/stats').flush({ total: 0, unresolved: 0, by_type: [], top_reasons: [] });

    expect(component.hasResolved()).toBeFalse();

    component.escalations.set([makeEscalation({ resolved: false })]);
    expect(component.hasResolved()).toBeFalse();

    component.escalations.set([makeEscalation({ resolved: true })]);
    expect(component.hasResolved()).toBeTrue();
  });
});
