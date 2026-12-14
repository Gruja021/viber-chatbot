import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { PortalEscalationsComponent } from './portal-escalations.component';
import { AuthService } from '../../core/services/auth.service';

describe('PortalEscalationsComponent', () => {
  let component: PortalEscalationsComponent;
  let fixture: ComponentFixture<PortalEscalationsComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PortalEscalationsComponent],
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
    fixture = TestBed.createComponent(PortalEscalationsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    // Flush initial requests (default types filter applied)
    httpTesting.expectOne('/api/portal/escalations?types=ai_escalation,off_hours').flush([]);
    httpTesting.expectOne('/api/portal/escalations/stats').flush({
      total: 5, unresolved: 2, by_type: [], top_reasons: [],
    });
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load escalations on init', () => {
    expect(component.loading()).toBeFalse();
    expect(component.escalations().length).toBe(0);
  });

  it('should load stats on init', () => {
    expect(component.stats()!.total).toBe(5);
  });

  it('should format escalation type', () => {
    expect(component.formatType('ai_escalation')).toBe('AI Escalation');
    expect(component.formatType('credit_limit')).toBe('Credit Limit');
  });

  it('should change filter to unresolved and reload with default types', () => {
    component.setFilter('unresolved');
    expect(component.filter()).toBe('unresolved');
    httpTesting.expectOne('/api/portal/escalations?resolved=false&types=ai_escalation,off_hours').flush([]);
  });

  it('should change filter to resolved and reload with default types', () => {
    component.setFilter('resolved');
    expect(component.filter()).toBe('resolved');
    httpTesting.expectOne('/api/portal/escalations?resolved=true&types=ai_escalation,off_hours').flush([]);
  });

  it('should default to showAllTypes false', () => {
    expect(component.showAllTypes()).toBeFalse();
  });

  it('should toggle showAllTypes and reload without types filter', () => {
    component.toggleShowAllTypes();
    expect(component.showAllTypes()).toBeTrue();
    httpTesting.expectOne('/api/portal/escalations').flush([]);
  });

  it('should combine showAllTypes with unresolved filter', () => {
    component.toggleShowAllTypes(); // show all
    httpTesting.expectOne('/api/portal/escalations').flush([]);

    component.setFilter('unresolved');
    httpTesting.expectOne('/api/portal/escalations?resolved=false').flush([]);
  });

  it('should toggle showAllTypes back and reload with types filter', () => {
    component.toggleShowAllTypes(); // true
    httpTesting.expectOne('/api/portal/escalations').flush([]);

    component.toggleShowAllTypes(); // false again
    httpTesting.expectOne('/api/portal/escalations?types=ai_escalation,off_hours').flush([]);
  });

  it('should open dialog and handle KB entry creation', () => {
    const dialog = fixture.debugElement.injector.get(MatDialog);
    const mockResult = {
      escalationId: 'e-1',
      question: 'Q',
      answer: 'A',
      keywords: ['test'],
    };
    spyOn(dialog, 'open').and.returnValue({ afterClosed: () => of(mockResult) } as any);

    const escalation = { id: 'e-1', reason: 'Cannot answer', resolved: false } as any;
    component.openCreateKBDialog(escalation);

    // KB creation request
    const kbReq = httpTesting.expectOne('/api/portal/knowledge-base/from-escalation');
    expect(kbReq.request.method).toBe('POST');
    kbReq.flush({ id: 'kb-1', question: 'Q', answer: 'A' });

    // Mark resolved request
    const resolveReq = httpTesting.expectOne('/api/portal/escalations/e-1');
    expect(resolveReq.request.method).toBe('PATCH');
    resolveReq.flush({ id: 'e-1', resolved: true });

    // Stats reload
    httpTesting.expectOne('/api/portal/escalations/stats').flush({
      total: 5, unresolved: 1, by_type: [], top_reasons: [],
    });
  });

  it('should resolve escalation and reload stats', () => {
    const escalation = { id: 'e-2', resolved: false } as any;
    component.escalations.set([escalation]);

    component.resolve(escalation);

    const req = httpTesting.expectOne('/api/portal/escalations/e-2');
    expect(req.request.method).toBe('PATCH');
    req.flush({ id: 'e-2', resolved: true });

    httpTesting.expectOne('/api/portal/escalations/stats').flush({
      total: 5, unresolved: 1, by_type: [], top_reasons: [],
    });

    expect(component.escalations().find(e => e.id === 'e-2')?.resolved).toBeTrue();
  });

  it('should show snackbar on resolve error', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    const escalation = { id: 'e-3', resolved: false } as any;
    component.resolve(escalation);

    httpTesting.expectOne('/api/portal/escalations/e-3').flush('error', { status: 500, statusText: 'Server Error' });

    expect(snackBar.open).toHaveBeenCalledWith('Failed to resolve escalation', 'OK', { duration: 3000 });
  });

  it('should pass correct data to dialog', () => {
    const dialog = fixture.debugElement.injector.get(MatDialog);
    const openSpy = spyOn(dialog, 'open').and.returnValue({ afterClosed: () => of(null) } as any);

    const escalation = { id: 'e-5', reason: 'Cannot find product', user_message: 'Where is product X?' } as any;
    component.openCreateKBDialog(escalation);

    expect(openSpy).toHaveBeenCalledWith(jasmine.any(Function), {
      data: { escalationId: 'e-5', reason: 'Cannot find product', userMessage: 'Where is product X?' },
    });
  });

  it('should show snackbar when KB creation fails in dialog flow', () => {
    const dialog = fixture.debugElement.injector.get(MatDialog);
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    const mockResult = { escalationId: 'e-4', question: 'Q', answer: 'A', keywords: [] };
    spyOn(dialog, 'open').and.returnValue({ afterClosed: () => of(mockResult) } as any);

    component.openCreateKBDialog({ id: 'e-4', reason: 'Q' } as any);

    httpTesting.expectOne('/api/portal/knowledge-base/from-escalation').flush('error', { status: 500, statusText: 'Server Error' });

    expect(snackBar.open).toHaveBeenCalledWith('Failed to create KB entry', 'OK', { duration: 3000 });
  });

  it('should show snackbar when resolve fails after KB creation in dialog flow', () => {
    const dialog = fixture.debugElement.injector.get(MatDialog);
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    const mockResult = { escalationId: 'e-6', question: 'Q', answer: 'A', keywords: [] };
    spyOn(dialog, 'open').and.returnValue({ afterClosed: () => of(mockResult) } as any);

    component.openCreateKBDialog({ id: 'e-6', reason: 'Q' } as any);

    httpTesting.expectOne('/api/portal/knowledge-base/from-escalation').flush({ id: 'kb-1' });
    httpTesting.expectOne('/api/portal/escalations/e-6').flush('error', { status: 500, statusText: 'Server Error' });

    expect(snackBar.open).toHaveBeenCalledWith('KB entry created but failed to resolve escalation', 'OK', { duration: 3000 });
  });

  it('should show snackbar on loadEscalations error', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    component.setFilter('unresolved');
    httpTesting.expectOne('/api/portal/escalations?resolved=false&types=ai_escalation,off_hours')
      .flush('error', { status: 500, statusText: 'Server Error' });

    expect(component.loading()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to load escalations', 'OK', { duration: 3000 });
  });

  it('should show success snackbar on resolve', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    const escalation = { id: 'e-10', resolved: false } as any;
    component.escalations.set([escalation]);
    component.resolve(escalation);

    httpTesting.expectOne('/api/portal/escalations/e-10').flush({ id: 'e-10', resolved: true });
    httpTesting.expectOne('/api/portal/escalations/stats').flush({
      total: 5, unresolved: 1, by_type: [], top_reasons: [],
    });

    expect(snackBar.open).toHaveBeenCalledWith('Escalation resolved', 'OK', { duration: 3000 });
  });

  it('should show success snackbar on dialog KB creation', () => {
    const dialog = fixture.debugElement.injector.get(MatDialog);
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    const mockResult = { escalationId: 'e-11', question: 'Q', answer: 'A', keywords: [] };
    spyOn(dialog, 'open').and.returnValue({ afterClosed: () => of(mockResult) } as any);

    component.openCreateKBDialog({ id: 'e-11', reason: 'Q' } as any);

    httpTesting.expectOne('/api/portal/knowledge-base/from-escalation').flush({ id: 'kb-1' });
    httpTesting.expectOne('/api/portal/escalations/e-11').flush({ id: 'e-11', resolved: true });
    httpTesting.expectOne('/api/portal/escalations/stats').flush({
      total: 5, unresolved: 1, by_type: [], top_reasons: [],
    });

    expect(snackBar.open).toHaveBeenCalledWith('KB entry created and escalation resolved', 'OK', { duration: 3000 });
  });

  it('should pass empty userMessage when user_message is null', () => {
    const dialog = fixture.debugElement.injector.get(MatDialog);
    const openSpy = spyOn(dialog, 'open').and.returnValue({ afterClosed: () => of(null) } as any);

    const escalation = { id: 'e-9', reason: 'Cannot find info', user_message: null } as any;
    component.openCreateKBDialog(escalation);

    expect(openSpy).toHaveBeenCalledWith(jasmine.any(Function), {
      data: { escalationId: 'e-9', reason: 'Cannot find info', userMessage: '' },
    });
  });

  it('should handle dialog cancel', () => {
    const dialog = fixture.debugElement.injector.get(MatDialog);
    spyOn(dialog, 'open').and.returnValue({ afterClosed: () => of(null) } as any);

    const escalation = { id: 'e-1', reason: 'Cannot answer', resolved: false } as any;
    component.openCreateKBDialog(escalation);

    // No HTTP requests should be made after cancel
    httpTesting.expectNone('/api/portal/knowledge-base/from-escalation');
  });

  it('should delete single escalation after confirm', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');
    spyOn(window, 'confirm').and.returnValue(true);

    const escalation = { id: 'e-del', resolved: false } as any;
    component.escalations.set([escalation]);

    component.deleteEscalation(escalation);

    const req = httpTesting.expectOne('/api/portal/escalations/e-del');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    httpTesting.expectOne('/api/portal/escalations/stats').flush({
      total: 4, unresolved: 1, by_type: [], top_reasons: [],
    });

    expect(component.escalations().find(e => e.id === 'e-del')).toBeUndefined();
    expect(snackBar.open).toHaveBeenCalledWith('Escalation deleted', 'OK', { duration: 3000 });
  });

  it('should not delete when confirm is cancelled', () => {
    spyOn(window, 'confirm').and.returnValue(false);

    const escalation = { id: 'e-cancel', resolved: false } as any;
    component.deleteEscalation(escalation);

    httpTesting.expectNone('/api/portal/escalations/e-cancel');
  });

  it('should show error on delete failure', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');
    spyOn(window, 'confirm').and.returnValue(true);

    component.deleteEscalation({ id: 'e-fail' } as any);

    httpTesting.expectOne('/api/portal/escalations/e-fail').flush('error', { status: 500, statusText: 'Error' });

    expect(snackBar.open).toHaveBeenCalledWith('Failed to delete escalation', 'OK', { duration: 3000 });
  });

  it('should delete all resolved escalations after confirm', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');
    spyOn(window, 'confirm').and.returnValue(true);

    component.escalations.set([
      { id: 'e-1', resolved: true } as any,
      { id: 'e-2', resolved: false } as any,
    ]);

    component.deleteAllResolved();

    const req = httpTesting.expectOne('/api/portal/escalations/resolved');
    expect(req.request.method).toBe('DELETE');
    req.flush({ deleted: 1 });

    // Reload escalations and stats
    httpTesting.expectOne('/api/portal/escalations?types=ai_escalation,off_hours').flush([]);
    httpTesting.expectOne('/api/portal/escalations/stats').flush({
      total: 1, unresolved: 1, by_type: [], top_reasons: [],
    });

    expect(snackBar.open).toHaveBeenCalledWith('1 resolved escalation(s) deleted', 'OK', { duration: 3000 });
  });

  it('should not delete all resolved when confirm is cancelled', () => {
    spyOn(window, 'confirm').and.returnValue(false);

    component.escalations.set([{ id: 'e-1', resolved: true } as any]);
    component.deleteAllResolved();

    httpTesting.expectNone('/api/portal/escalations/resolved');
  });

  it('should show error on delete all resolved failure', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');
    spyOn(window, 'confirm').and.returnValue(true);

    component.escalations.set([{ id: 'e-1', resolved: true } as any]);
    component.deleteAllResolved();

    httpTesting.expectOne('/api/portal/escalations/resolved').flush('error', { status: 500, statusText: 'Error' });

    expect(snackBar.open).toHaveBeenCalledWith('Failed to delete resolved escalations', 'OK', { duration: 3000 });
  });

  it('should compute hasResolved correctly', () => {
    component.escalations.set([]);
    expect(component.hasResolved()).toBeFalse();

    component.escalations.set([{ id: 'e-1', resolved: false } as any]);
    expect(component.hasResolved()).toBeFalse();

    component.escalations.set([{ id: 'e-1', resolved: true } as any]);
    expect(component.hasResolved()).toBeTrue();
  });
});
