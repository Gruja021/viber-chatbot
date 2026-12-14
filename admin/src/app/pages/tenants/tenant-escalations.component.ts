import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { NavbarComponent } from '../../shared/components/navbar.component';
import { EscalationService } from '../../core/services/escalation.service';
import { Escalation, EscalationStats } from '../../core/models/tenant.model';

@Component({
  selector: 'app-tenant-escalations',
  standalone: true,
  imports: [
    RouterLink,
    DatePipe,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatChipsModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatButtonToggleModule,
    NavbarComponent,
  ],
  template: `
    <app-navbar />
    <div class="page-container">
      <div class="header-row">
        <h1>Unanswered Questions</h1>
        <button mat-button [routerLink]="['/tenants', tenantId]">
          <mat-icon>arrow_back</mat-icon> Back to Tenant
        </button>
      </div>

      <!-- Stats Cards -->
      @if (stats()) {
        <div class="stats-grid">
          <mat-card class="stat-card">
            <mat-card-content>
              <div class="stat-value">{{ stats()!.total }}</div>
              <div class="stat-label">Total Escalations</div>
            </mat-card-content>
          </mat-card>
          <mat-card class="stat-card warn">
            <mat-card-content>
              <div class="stat-value">{{ stats()!.unresolved }}</div>
              <div class="stat-label">Unresolved</div>
            </mat-card-content>
          </mat-card>
          @for (bt of stats()!.by_type; track bt.escalation_type) {
            <mat-card class="stat-card">
              <mat-card-content>
                <div class="stat-value">{{ bt.count }}</div>
                <div class="stat-label">{{ formatType(bt.escalation_type) }}</div>
              </mat-card-content>
            </mat-card>
          }
        </div>
      }

      <!-- Filter -->
      <div class="filter-row">
        <mat-button-toggle-group [value]="filter()" (change)="setFilter($event.value)">
          <mat-button-toggle value="all">All</mat-button-toggle>
          <mat-button-toggle value="unresolved">Unresolved</mat-button-toggle>
          <mat-button-toggle value="resolved">Resolved</mat-button-toggle>
        </mat-button-toggle-group>
        @if (hasResolved()) {
          <button mat-stroked-button color="warn" (click)="deleteAllResolved()">
            <mat-icon>delete_sweep</mat-icon> Delete All Resolved
          </button>
        }
      </div>

      <!-- Escalations Table -->
      <mat-card style="margin-top: 16px;">
        <mat-card-content>
          @if (loading()) {
            <div class="center"><mat-spinner diameter="40"></mat-spinner></div>
          } @else if (escalations().length === 0) {
            <p class="hint">No escalations found.</p>
          } @else {
            <table mat-table [dataSource]="escalations()" class="full-width">
              <ng-container matColumnDef="escalation_type">
                <th mat-header-cell *matHeaderCellDef>Type</th>
                <td mat-cell *matCellDef="let e">
                  <mat-chip>{{ formatType(e.escalation_type) }}</mat-chip>
                </td>
              </ng-container>

              <ng-container matColumnDef="reason">
                <th mat-header-cell *matHeaderCellDef>Reason</th>
                <td mat-cell *matCellDef="let e">{{ e.reason }}</td>
              </ng-container>

              <ng-container matColumnDef="user_message">
                <th mat-header-cell *matHeaderCellDef>User Message</th>
                <td mat-cell *matCellDef="let e">{{ e.user_message || '—' }}</td>
              </ng-container>

              <ng-container matColumnDef="created_at">
                <th mat-header-cell *matHeaderCellDef>Date</th>
                <td mat-cell *matCellDef="let e">{{ e.created_at | date:'short' }}</td>
              </ng-container>

              <ng-container matColumnDef="resolved">
                <th mat-header-cell *matHeaderCellDef>Status</th>
                <td mat-cell *matCellDef="let e">
                  <mat-icon [style.color]="e.resolved ? '#4caf50' : '#ff9800'">
                    {{ e.resolved ? 'check_circle' : 'pending' }}
                  </mat-icon>
                </td>
              </ng-container>

              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef>Actions</th>
                <td mat-cell *matCellDef="let e">
                  @if (!e.resolved) {
                    <button mat-icon-button (click)="resolve(e)" title="Mark Resolved">
                      <mat-icon>check</mat-icon>
                    </button>
                    <button mat-icon-button [routerLink]="['/tenants', tenantId, 'knowledge-base']"
                            [queryParams]="{fromEscalation: e.id, question: e.reason}"
                            title="Create KB Entry">
                      <mat-icon>library_add</mat-icon>
                    </button>
                  }
                  <button mat-icon-button color="warn" (click)="deleteEscalation(e)" title="Delete">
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

      <!-- Top Reasons -->
      @if (stats() && stats()!.top_reasons.length) {
        <mat-card>
          <mat-card-header><mat-card-title>Top Escalation Reasons</mat-card-title></mat-card-header>
          <mat-card-content>
            <table mat-table [dataSource]="stats()!.top_reasons" class="full-width">
              <ng-container matColumnDef="reason">
                <th mat-header-cell *matHeaderCellDef>Reason</th>
                <td mat-cell *matCellDef="let r">{{ r.reason }}</td>
              </ng-container>
              <ng-container matColumnDef="count">
                <th mat-header-cell *matHeaderCellDef>Count</th>
                <td mat-cell *matCellDef="let r">{{ r.count }}</td>
              </ng-container>
              <ng-container matColumnDef="escalation_type">
                <th mat-header-cell *matHeaderCellDef>Type</th>
                <td mat-cell *matCellDef="let r">{{ formatType(r.escalation_type) }}</td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="reasonColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: reasonColumns;"></tr>
            </table>
          </mat-card-content>
        </mat-card>
      }
    </div>
  `,
  styles: [`
    .header-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .filter-row { display: flex; align-items: center; gap: 16px; }
    .stats-grid { display: flex; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; }
    .stat-card { min-width: 140px; text-align: center; }
    .stat-card.warn .stat-value { color: #ff9800; }
    .stat-value { font-size: 28px; font-weight: 700; }
    .stat-label { font-size: 13px; color: #666; margin-top: 4px; }
    .full-width { width: 100%; }
    .center { display: flex; justify-content: center; padding: 32px; }
    .hint { color: #999; font-style: italic; }
    mat-card { margin-bottom: 16px; }
  `],
})
export class TenantEscalationsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private escalationService = inject(EscalationService);
  private snackBar = inject(MatSnackBar);

  tenantId = '';
  escalations = signal<Escalation[]>([]);
  stats = signal<EscalationStats | null>(null);
  loading = signal(true);
  filter = signal<string>('all');
  hasResolved = computed(() => this.escalations().some(e => e.resolved));
  displayedColumns = ['escalation_type', 'reason', 'user_message', 'created_at', 'resolved', 'actions'];
  reasonColumns = ['reason', 'count', 'escalation_type'];

  ngOnInit(): void {
    this.tenantId = this.route.snapshot.paramMap.get('id') || '';
    if (this.tenantId) {
      this.loadEscalations();
      this.loadStats();
    }
  }

  formatType(type: string): string {
    const labels: Record<string, string> = {
      ai_escalation: 'AI Escalation',
      credit_limit: 'Credit Limit',
      handover_keyword: 'Handover Keyword',
      off_hours: 'Off Hours',
    };
    return labels[type] || type;
  }

  setFilter(value: string): void {
    this.filter.set(value);
    this.loadEscalations();
  }

  deleteEscalation(escalation: Escalation): void {
    if (!confirm('Are you sure you want to delete this escalation?')) return;

    this.escalationService.deleteEscalation(this.tenantId, escalation.id).subscribe({
      next: () => {
        this.escalations.update(list => list.filter(e => e.id !== escalation.id));
        this.loadStats();
        this.snackBar.open('Escalation deleted', 'OK', { duration: 3000 });
      },
      error: () => {
        this.snackBar.open('Failed to delete escalation', 'OK', { duration: 3000 });
      },
    });
  }

  deleteAllResolved(): void {
    const resolvedCount = this.escalations().filter(e => e.resolved).length;
    if (!confirm(`Delete ${resolvedCount} resolved escalation(s)?`)) return;

    this.escalationService.deleteResolved(this.tenantId).subscribe({
      next: (result) => {
        this.loadEscalations();
        this.loadStats();
        this.snackBar.open(`${result.deleted} resolved escalation(s) deleted`, 'OK', { duration: 3000 });
      },
      error: () => {
        this.snackBar.open('Failed to delete resolved escalations', 'OK', { duration: 3000 });
      },
    });
  }

  resolve(escalation: Escalation): void {
    this.escalationService.markResolved(this.tenantId, escalation.id).subscribe({
      next: (updated) => {
        this.escalations.update(list => list.map(e => e.id === updated.id ? updated : e));
        this.loadStats();
        this.snackBar.open('Escalation resolved', 'OK', { duration: 3000 });
      },
      error: () => {
        this.snackBar.open('Failed to resolve escalation', 'OK', { duration: 3000 });
      },
    });
  }

  private loadEscalations(): void {
    this.loading.set(true);
    const options: { resolved?: boolean } = {};
    if (this.filter() === 'unresolved') options.resolved = false;
    if (this.filter() === 'resolved') options.resolved = true;

    this.escalationService.getEscalations(this.tenantId, options).subscribe({
      next: (escalations) => {
        this.escalations.set(escalations);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.snackBar.open('Failed to load escalations', 'OK', { duration: 3000 });
      },
    });
  }

  private loadStats(): void {
    this.escalationService.getStats(this.tenantId).subscribe({
      next: (stats) => this.stats.set(stats),
      error: () => { /* silently ignore */ },
    });
  }
}
