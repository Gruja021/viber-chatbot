import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PortalKnowledgeBaseComponent } from './portal-knowledge-base.component';
import { AuthService } from '../../core/services/auth.service';

const mockEntry = {
  id: 'kb-1', tenant_id: 't-1', question: 'What is the return policy?',
  answer: 'You can return within 30 days.', keywords: ['return', 'refund'],
  is_active: true, usage_count: 5, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
};

describe('PortalKnowledgeBaseComponent', () => {
  let component: PortalKnowledgeBaseComponent;
  let fixture: ComponentFixture<PortalKnowledgeBaseComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PortalKnowledgeBaseComponent],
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
    fixture = TestBed.createComponent(PortalKnowledgeBaseComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpTesting.expectOne('/api/portal/knowledge-base').flush([]);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load entries on init', () => {
    expect(component.loading()).toBeFalse();
    expect(component.entries().length).toBe(0);
  });

  it('should truncate text', () => {
    expect(component.truncate('short', 10)).toBe('short');
    expect(component.truncate('a very long text that should be truncated', 10)).toBe('a very lon...');
  });

  it('should have empty form initially', () => {
    expect(component.form.value.question).toBeFalsy();
    expect(component.editingId()).toBeNull();
  });

  // --- maxLength validation ---
  it('should be invalid when question exceeds 5000 characters', () => {
    component.form.patchValue({ question: 'x'.repeat(5001), answer: 'A' });
    expect(component.form.invalid).toBeTrue();
    expect(component.form.get('question')?.hasError('maxlength')).toBeTrue();
  });

  it('should be invalid when answer exceeds 5000 characters', () => {
    component.form.patchValue({ question: 'Q', answer: 'x'.repeat(5001) });
    expect(component.form.invalid).toBeTrue();
    expect(component.form.get('answer')?.hasError('maxlength')).toBeTrue();
  });

  // --- saveEntry: create ---
  it('should create entry on saveEntry', () => {
    component.form.patchValue({ question: 'Q', answer: 'A', keywords: 'k1, k2' });
    component.saveEntry();

    expect(component.saving()).toBeTrue();
    const req = httpTesting.expectOne('/api/portal/knowledge-base');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ question: 'Q', answer: 'A', keywords: ['k1', 'k2'] });
    req.flush({ ...mockEntry, id: 'kb-new', question: 'Q', answer: 'A' });

    expect(component.saving()).toBeFalse();
    expect(component.entries().length).toBe(1);
    expect(component.form.value.question).toBeFalsy();
  });

  it('should show snackbar on create success', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    component.form.patchValue({ question: 'Q', answer: 'A' });
    component.saveEntry();
    httpTesting.expectOne('/api/portal/knowledge-base').flush(mockEntry);

    expect(snackBar.open).toHaveBeenCalledWith('Entry added', 'OK', { duration: 3000 });
  });

  it('should show snackbar on create error', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    component.form.patchValue({ question: 'Q', answer: 'A' });
    component.saveEntry();
    httpTesting.expectOne('/api/portal/knowledge-base').flush('err', { status: 500, statusText: 'Error' });

    expect(component.saving()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to add entry', 'OK', { duration: 3000 });
  });

  it('should not save when form is invalid', () => {
    component.saveEntry();
    httpTesting.expectNone('/api/portal/knowledge-base');
  });

  // --- saveEntry: update ---
  it('should update entry on saveEntry when editing', () => {
    component.entries.set([mockEntry as any]);
    component.editEntry(mockEntry as any);

    expect(component.editingId()).toBe('kb-1');
    expect(component.form.value.question).toBe('What is the return policy?');

    component.form.patchValue({ answer: 'Updated answer' });
    component.saveEntry();

    const req = httpTesting.expectOne('/api/portal/knowledge-base/kb-1');
    expect(req.request.method).toBe('PUT');
    req.flush({ ...mockEntry, answer: 'Updated answer' });

    expect(component.editingId()).toBeNull();
    expect(component.saving()).toBeFalse();
  });

  it('should show snackbar on update success', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    component.editEntry(mockEntry as any);
    component.form.patchValue({ answer: 'Updated' });
    component.saveEntry();
    httpTesting.expectOne('/api/portal/knowledge-base/kb-1').flush({ ...mockEntry, answer: 'Updated' });

    expect(snackBar.open).toHaveBeenCalledWith('Entry updated', 'OK', { duration: 3000 });
  });

  it('should show snackbar on update error', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    component.editEntry(mockEntry as any);
    component.saveEntry();
    httpTesting.expectOne('/api/portal/knowledge-base/kb-1').flush('err', { status: 500, statusText: 'Error' });

    expect(component.saving()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to update entry', 'OK', { duration: 3000 });
  });

  // --- editEntry / cancelEdit ---
  it('should populate form on editEntry', () => {
    component.editEntry(mockEntry as any);

    expect(component.editingId()).toBe('kb-1');
    expect(component.form.value.question).toBe('What is the return policy?');
    expect(component.form.value.answer).toBe('You can return within 30 days.');
    expect(component.form.value.keywords).toBe('return, refund');
  });

  it('should reset form on cancelEdit', () => {
    component.editEntry(mockEntry as any);
    component.cancelEdit();

    expect(component.editingId()).toBeNull();
    expect(component.form.value.question).toBeFalsy();
  });

  // --- toggleActive ---
  it('should toggle active status', () => {
    component.entries.set([mockEntry as any]);
    component.toggleActive(mockEntry as any);

    const req = httpTesting.expectOne('/api/portal/knowledge-base/kb-1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ is_active: false });
    req.flush({ ...mockEntry, is_active: false });

    expect(component.entries()[0].is_active).toBeFalse();
  });

  it('should show snackbar on toggle active success', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    component.entries.set([mockEntry as any]);
    component.toggleActive(mockEntry as any);
    httpTesting.expectOne('/api/portal/knowledge-base/kb-1').flush({ ...mockEntry, is_active: false });

    expect(snackBar.open).toHaveBeenCalledWith('Entry deactivated', 'OK', { duration: 3000 });
  });

  it('should show snackbar on toggle active error', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    component.toggleActive(mockEntry as any);
    httpTesting.expectOne('/api/portal/knowledge-base/kb-1').flush('err', { status: 500, statusText: 'Error' });

    expect(snackBar.open).toHaveBeenCalledWith('Failed to update entry', 'OK', { duration: 3000 });
  });

  // --- deleteEntry ---
  it('should delete entry when confirmed', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    component.entries.set([mockEntry as any]);

    component.deleteEntry(mockEntry as any);

    const req = httpTesting.expectOne('/api/portal/knowledge-base/kb-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(component.entries().length).toBe(0);
  });

  it('should not delete entry when cancelled', () => {
    spyOn(window, 'confirm').and.returnValue(false);

    component.deleteEntry(mockEntry as any);

    httpTesting.expectNone('/api/portal/knowledge-base/kb-1');
  });

  it('should show snackbar on delete success', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');
    spyOn(window, 'confirm').and.returnValue(true);

    component.entries.set([mockEntry as any]);
    component.deleteEntry(mockEntry as any);
    httpTesting.expectOne('/api/portal/knowledge-base/kb-1').flush(null, { status: 204, statusText: 'No Content' });

    expect(snackBar.open).toHaveBeenCalledWith('Entry deleted', 'OK', { duration: 3000 });
  });

  it('should show snackbar on delete error', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');
    spyOn(window, 'confirm').and.returnValue(true);

    component.deleteEntry(mockEntry as any);
    httpTesting.expectOne('/api/portal/knowledge-base/kb-1').flush('err', { status: 500, statusText: 'Error' });

    expect(snackBar.open).toHaveBeenCalledWith('Failed to delete entry', 'OK', { duration: 3000 });
  });

  // --- onSearch ---
  it('should debounce search and reload entries', fakeAsync(() => {
    const event = { target: { value: 'test' } } as any;
    component.onSearch(event);

    expect(component.searchTerm()).toBe('test');
    tick(300);

    const req = httpTesting.expectOne('/api/portal/knowledge-base?search=test');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  }));

  it('should cancel previous search timeout on new search', fakeAsync(() => {
    component.onSearch({ target: { value: 'first' } } as any);
    tick(100);
    component.onSearch({ target: { value: 'second' } } as any);
    tick(300);

    // Only the second search should fire
    const req = httpTesting.expectOne('/api/portal/knowledge-base?search=second');
    req.flush([]);
    httpTesting.expectNone('/api/portal/knowledge-base?search=first');
  }));

  // --- loadEntries error ---
  it('should show snackbar on loadEntries error', () => {
    const snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');

    // Trigger a manual reload by toggling search
    component.searchTerm.set('fail');
    // Call onSearch to trigger debounced load — but we can also just call saveEntry trick
    // Easier: re-init
    component['loadEntries']();
    httpTesting.expectOne('/api/portal/knowledge-base?search=fail').flush('err', { status: 500, statusText: 'Error' });

    expect(component.loading()).toBeFalse();
    expect(snackBar.open).toHaveBeenCalledWith('Failed to load entries', 'OK', { duration: 3000 });
  });
});
