import { Component, inject } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';

export interface CreateKBEntryDialogData {
  escalationId: string;
  reason: string;
  userMessage: string;
}

export interface CreateKBEntryDialogResult {
  escalationId: string;
  question: string;
  answer: string;
  keywords: string[];
}

@Component({
  selector: 'app-create-kb-entry-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>Create Knowledge Base Entry</h2>
    <mat-dialog-content>
      @if (data.userMessage) {
        <div class="context-box">
          <strong>User message:</strong> {{ data.userMessage }}
        </div>
      }
      <div class="context-box">
        <strong>AI escalation reason:</strong> {{ data.reason }}
      </div>
      <form [formGroup]="form">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Question</mat-label>
          <textarea matInput formControlName="question" rows="2"></textarea>
          @if (form.get('question')?.hasError('required')) {
            <mat-error>Question is required</mat-error>
          }
          @if (form.get('question')?.hasError('maxlength')) {
            <mat-error>Question must be at most 5000 characters</mat-error>
          }
          <mat-hint align="end">{{ form.get('question')?.value?.length || 0 }} / 5000</mat-hint>
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Answer</mat-label>
          <textarea matInput formControlName="answer" rows="3"></textarea>
          @if (form.get('answer')?.hasError('required')) {
            <mat-error>Answer is required</mat-error>
          }
          @if (form.get('answer')?.hasError('maxlength')) {
            <mat-error>Answer must be at most 5000 characters</mat-error>
          }
          <mat-hint align="end">{{ form.get('answer')?.value?.length || 0 }} / 5000</mat-hint>
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Keywords (comma-separated)</mat-label>
          <input matInput formControlName="keywords" placeholder="return, refund, exchange">
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">Cancel</button>
      <button mat-raised-button color="primary" (click)="save()" [disabled]="form.invalid">Save</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .full-width { width: 100%; }
    mat-dialog-content { min-width: 400px; }
    .context-box { margin-bottom: 12px; padding: 8px 12px; background: #f5f5f5; border-radius: 4px; font-size: 13px; color: #555; }
  `],
})
export class CreateKBEntryDialogComponent {
  private dialogRef = inject(MatDialogRef<CreateKBEntryDialogComponent>);
  data: CreateKBEntryDialogData = inject(MAT_DIALOG_DATA);
  private fb = inject(FormBuilder);

  form = this.fb.group({
    question: [this.data.userMessage || '', [Validators.required, Validators.maxLength(5000)]],
    answer: ['', [Validators.required, Validators.maxLength(5000)]],
    keywords: [''],
  });

  cancel(): void {
    this.dialogRef.close(null);
  }

  save(): void {
    if (this.form.invalid) return;
    const raw = this.form.getRawValue();
    const keywords = raw.keywords ? raw.keywords.split(',').map(k => k.trim()).filter(Boolean) : [];
    this.dialogRef.close({
      escalationId: this.data.escalationId,
      question: raw.question,
      answer: raw.answer,
      keywords,
    } as CreateKBEntryDialogResult);
  }
}
