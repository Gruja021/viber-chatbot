import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { CreateKBEntryDialogComponent } from './create-kb-entry-dialog.component';

describe('CreateKBEntryDialogComponent', () => {
  let component: CreateKBEntryDialogComponent;
  let fixture: ComponentFixture<CreateKBEntryDialogComponent>;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<CreateKBEntryDialogComponent>>;

  beforeEach(async () => {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);

    await TestBed.configureTestingModule({
      imports: [CreateKBEntryDialogComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: { escalationId: 'e-1', reason: 'Cannot answer', userMessage: 'What is the return policy?' } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CreateKBEntryDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should pre-fill question from userMessage', () => {
    expect(component.form.get('question')?.value).toBe('What is the return policy?');
  });

  it('should expose reason from data', () => {
    expect(component.data.reason).toBe('Cannot answer');
  });

  it('should have empty answer initially', () => {
    expect(component.form.get('answer')?.value).toBe('');
  });

  it('should close with null on cancel', () => {
    component.cancel();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(null);
  });

  it('should not save when form is invalid', () => {
    component.save();
    expect(dialogRefSpy.close).not.toHaveBeenCalled();
  });

  it('should close with result on save', () => {
    component.form.patchValue({ answer: 'You can return within 30 days.' });
    component.save();
    expect(dialogRefSpy.close).toHaveBeenCalledWith({
      escalationId: 'e-1',
      question: 'What is the return policy?',
      answer: 'You can return within 30 days.',
      keywords: [],
    });
  });

  it('should parse keywords from comma-separated string', () => {
    component.form.patchValue({ answer: 'Answer', keywords: 'return, refund, exchange' });
    component.save();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(jasmine.objectContaining({
      keywords: ['return', 'refund', 'exchange'],
    }));
  });

  it('should trim and filter empty keywords', () => {
    component.form.patchValue({ answer: 'Answer', keywords: ' return ,, refund , ' });
    component.save();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(jasmine.objectContaining({
      keywords: ['return', 'refund'],
    }));
  });

  it('should require question', () => {
    component.form.patchValue({ question: '', answer: 'Answer' });
    expect(component.form.invalid).toBeTrue();
  });

  it('should require answer', () => {
    component.form.patchValue({ question: 'Q', answer: '' });
    expect(component.form.invalid).toBeTrue();
  });

  it('should be invalid when question exceeds 5000 characters', () => {
    component.form.patchValue({ question: 'x'.repeat(5001), answer: 'Answer' });
    expect(component.form.invalid).toBeTrue();
    expect(component.form.get('question')?.hasError('maxlength')).toBeTrue();
  });

  it('should be invalid when answer exceeds 5000 characters', () => {
    component.form.patchValue({ question: 'Q', answer: 'x'.repeat(5001) });
    expect(component.form.invalid).toBeTrue();
    expect(component.form.get('answer')?.hasError('maxlength')).toBeTrue();
  });

  it('should be valid at exactly 5000 characters', () => {
    component.form.patchValue({ question: 'x'.repeat(5000), answer: 'x'.repeat(5000) });
    expect(component.form.valid).toBeTrue();
  });

  it('should return empty keywords array when keywords field is empty', () => {
    component.form.patchValue({ answer: 'Answer', keywords: '' });
    component.save();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(jasmine.objectContaining({
      keywords: [],
    }));
  });
});
