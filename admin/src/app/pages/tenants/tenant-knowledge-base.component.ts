import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { NavbarComponent } from '../../shared/components/navbar.component';
import { KnowledgeBaseService } from '../../core/services/knowledge-base.service';
import { KBEntry } from '../../core/models/tenant.model';

@Component({
  selector: 'app-tenant-knowledge-base',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    DatePipe,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatFormFieldModule,
    MatInputModule,
    MatCheckboxModule,
    MatChipsModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    NavbarComponent,
  ],
  template: `
    <app-navbar />
    <div class="page-container">
      <div class="header-row">
        <h1>Knowledge Base</h1>
        <button mat-button [routerLink]="['/tenants', tenantId]">
          <mat-icon>arrow_back</mat-icon> Back to Tenant
        </button>
      </div>

      <!-- Add/Edit Form -->
      <mat-card>
        <mat-card-header>
          <mat-card-title>{{ editingId() ? 'Edit Entry' : 'Add Entry' }}</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <form [formGroup]="form" (ngSubmit)="saveEntry()">
            <mat-form-field appearance="outline" class="full-width">
              <mat-label>Question</mat-label>
              <textarea matInput formControlName="question" rows="2"
                        placeholder="What question does this answer?"></textarea>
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
              <textarea matInput formControlName="answer" rows="3"
                        placeholder="The answer the AI should give"></textarea>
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

            <div class="form-actions">
              <button mat-raised-button color="primary" type="submit"
                      [disabled]="form.invalid || saving()">
                @if (saving()) {
                  <mat-spinner diameter="20"></mat-spinner>
                } @else {
                  {{ editingId() ? 'Update' : 'Add Entry' }}
                }
              </button>
              @if (editingId()) {
                <button mat-button type="button" (click)="cancelEdit()">Cancel</button>
              }
            </div>
          </form>
        </mat-card-content>
      </mat-card>

      <!-- Search -->
      <mat-form-field appearance="outline" class="full-width" style="margin-bottom: 8px;">
        <mat-label>Search entries</mat-label>
        <input matInput [value]="searchTerm()" (input)="onSearch($event)" placeholder="Search...">
        <mat-icon matSuffix>search</mat-icon>
      </mat-form-field>

      <!-- Entries Table -->
      <mat-card>
        <mat-card-header><mat-card-title>Entries</mat-card-title></mat-card-header>
        <mat-card-content>
          @if (loading()) {
            <div class="center"><mat-spinner diameter="40"></mat-spinner></div>
          } @else if (entries().length === 0) {
            <p class="hint">No knowledge base entries yet.</p>
          } @else {
            <table mat-table [dataSource]="entries()" class="full-width">
              <ng-container matColumnDef="question">
                <th mat-header-cell *matHeaderCellDef>Question</th>
                <td mat-cell *matCellDef="let e">{{ e.question }}</td>
              </ng-container>

              <ng-container matColumnDef="answer">
                <th mat-header-cell *matHeaderCellDef>Answer</th>
                <td mat-cell *matCellDef="let e">{{ truncate(e.answer, 80) }}</td>
              </ng-container>

              <ng-container matColumnDef="keywords">
                <th mat-header-cell *matHeaderCellDef>Keywords</th>
                <td mat-cell *matCellDef="let e">
                  <mat-chip-set>
                    @for (kw of e.keywords; track kw) {
                      <mat-chip>{{ kw }}</mat-chip>
                    }
                  </mat-chip-set>
                </td>
              </ng-container>

              <ng-container matColumnDef="is_active">
                <th mat-header-cell *matHeaderCellDef>Active</th>
                <td mat-cell *matCellDef="let e">
                  <mat-icon [style.color]="e.is_active ? '#4caf50' : '#9e9e9e'">
                    {{ e.is_active ? 'check_circle' : 'cancel' }}
                  </mat-icon>
                </td>
              </ng-container>

              <ng-container matColumnDef="usage_count">
                <th mat-header-cell *matHeaderCellDef>Used</th>
                <td mat-cell *matCellDef="let e">{{ e.usage_count }}</td>
              </ng-container>

              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef>Actions</th>
                <td mat-cell *matCellDef="let e">
                  <button mat-icon-button (click)="editEntry(e)" title="Edit">
                    <mat-icon>edit</mat-icon>
                  </button>
                  <button mat-icon-button (click)="toggleActive(e)" title="Toggle active">
                    <mat-icon>{{ e.is_active ? 'pause' : 'play_circle' }}</mat-icon>
                  </button>
                  <button mat-icon-button color="warn" (click)="deleteEntry(e)" title="Delete">
                    <mat-icon>delete</mat-icon>
                  </button>
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: displayedColumns;"></tr>
            </table>
          }
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    .header-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .full-width { width: 100%; }
    .form-actions { margin-top: 8px; display: flex; gap: 8px; }
    mat-card { margin-bottom: 16px; }
    .center { display: flex; justify-content: center; padding: 32px; }
    .hint { color: #999; font-style: italic; }
  `],
})
export class TenantKnowledgeBaseComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private kbService = inject(KnowledgeBaseService);
  private fb = inject(FormBuilder);
  private snackBar = inject(MatSnackBar);

  tenantId = '';
  entries = signal<KBEntry[]>([]);
  loading = signal(true);
  saving = signal(false);
  editingId = signal<string | null>(null);
  searchTerm = signal('');
  displayedColumns = ['question', 'answer', 'keywords', 'is_active', 'usage_count', 'actions'];

  form: FormGroup = this.fb.group({
    question: ['', [Validators.required, Validators.maxLength(5000)]],
    answer: ['', [Validators.required, Validators.maxLength(5000)]],
    keywords: [''],
  });

  // For from-escalation flow
  private fromEscalationId: string | null = null;

  ngOnInit(): void {
    this.tenantId = this.route.snapshot.paramMap.get('id') || '';

    // Check if coming from escalation
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('fromEscalation')) {
      this.fromEscalationId = qp.get('fromEscalation');
      this.form.patchValue({ question: qp.get('question') || '' });
    }

    if (this.tenantId) this.loadEntries();
  }

  truncate(text: string, max: number): string {
    return text.length > max ? text.substring(0, max) + '...' : text;
  }

  onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchTerm.set(value);
    this.loadEntries();
  }

  saveEntry(): void {
    if (this.form.invalid) return;

    this.saving.set(true);
    const raw = this.form.getRawValue();
    const keywords = raw.keywords ? raw.keywords.split(',').map((k: string) => k.trim()).filter(Boolean) : [];
    const input = { question: raw.question, answer: raw.answer, keywords };

    if (this.editingId()) {
      this.kbService.updateEntry(this.tenantId, this.editingId()!, input).subscribe({
        next: (updated) => {
          this.entries.update(list => list.map(e => e.id === updated.id ? updated : e));
          this.resetForm();
          this.saving.set(false);
          this.snackBar.open('Entry updated', 'OK', { duration: 3000 });
        },
        error: () => {
          this.saving.set(false);
          this.snackBar.open('Failed to update entry', 'OK', { duration: 3000 });
        },
      });
    } else if (this.fromEscalationId) {
      this.kbService.createFromEscalation(this.tenantId, this.fromEscalationId, input).subscribe({
        next: (entry) => {
          this.entries.update(list => [entry, ...list]);
          this.fromEscalationId = null;
          this.resetForm();
          this.saving.set(false);
          this.snackBar.open('Entry created from escalation', 'OK', { duration: 3000 });
        },
        error: () => {
          this.saving.set(false);
          this.snackBar.open('Failed to create entry', 'OK', { duration: 3000 });
        },
      });
    } else {
      this.kbService.createEntry(this.tenantId, input).subscribe({
        next: (entry) => {
          this.entries.update(list => [entry, ...list]);
          this.resetForm();
          this.saving.set(false);
          this.snackBar.open('Entry added', 'OK', { duration: 3000 });
        },
        error: () => {
          this.saving.set(false);
          this.snackBar.open('Failed to add entry', 'OK', { duration: 3000 });
        },
      });
    }
  }

  editEntry(entry: KBEntry): void {
    this.editingId.set(entry.id);
    this.form.patchValue({
      question: entry.question,
      answer: entry.answer,
      keywords: entry.keywords.join(', '),
    });
  }

  cancelEdit(): void {
    this.resetForm();
  }

  toggleActive(entry: KBEntry): void {
    this.kbService.updateEntry(this.tenantId, entry.id, { is_active: !entry.is_active }).subscribe({
      next: (updated) => {
        this.entries.update(list => list.map(e => e.id === updated.id ? updated : e));
        this.snackBar.open(`Entry ${updated.is_active ? 'activated' : 'deactivated'}`, 'OK', { duration: 3000 });
      },
      error: () => {
        this.snackBar.open('Failed to update entry', 'OK', { duration: 3000 });
      },
    });
  }

  deleteEntry(entry: KBEntry): void {
    if (!confirm(`Delete entry "${entry.question}"?`)) return;

    this.kbService.deleteEntry(this.tenantId, entry.id).subscribe({
      next: () => {
        this.entries.update(list => list.filter(e => e.id !== entry.id));
        this.snackBar.open('Entry deleted', 'OK', { duration: 3000 });
      },
      error: () => {
        this.snackBar.open('Failed to delete entry', 'OK', { duration: 3000 });
      },
    });
  }

  private resetForm(): void {
    this.editingId.set(null);
    this.form.reset();
  }

  private loadEntries(): void {
    this.loading.set(true);
    const search = this.searchTerm() || undefined;
    this.kbService.getEntries(this.tenantId, search).subscribe({
      next: (entries) => {
        this.entries.set(entries);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.snackBar.open('Failed to load entries', 'OK', { duration: 3000 });
      },
    });
  }
}
