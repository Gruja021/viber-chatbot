import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { NavbarComponent } from '../../shared/components/navbar.component';
import { AnalyticsService } from '../../core/services/analytics.service';
import { AnalyticsDashboard, AnalyticsPeriod } from '../../core/models/tenant.model';

@Component({
  selector: 'app-tenant-analytics',
  standalone: true,
  imports: [
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatProgressSpinnerModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MatButtonToggleModule,
    NavbarComponent,
  ],
  template: `
    <app-navbar />
    <div class="page-container">
      <div class="header-row">
        <h1>Analytics</h1>
        <button mat-button [routerLink]="['/tenants', tenantId]">
          <mat-icon>arrow_back</mat-icon> Back to Tenant
        </button>
      </div>

      <!-- Period Selector -->
      <mat-button-toggle-group [value]="period()" (change)="setPeriod($event.value)">
        <mat-button-toggle value="7d">7 Days</mat-button-toggle>
        <mat-button-toggle value="30d">30 Days</mat-button-toggle>
        <mat-button-toggle value="90d">90 Days</mat-button-toggle>
      </mat-button-toggle-group>

      @if (loading()) {
        <div class="center"><mat-spinner diameter="40"></mat-spinner></div>
      } @else if (dashboard()) {
        <!-- Summary Cards -->
        <div class="stats-grid">
          <mat-card class="stat-card">
            <mat-card-content>
              <div class="stat-value">{{ dashboard()!.summary.total_conversations }}</div>
              <div class="stat-label">Total Conversations</div>
            </mat-card-content>
          </mat-card>
          <mat-card class="stat-card success">
            <mat-card-content>
              <div class="stat-value">{{ dashboard()!.summary.ai_resolution_rate }}%</div>
              <div class="stat-label">AI Resolution Rate</div>
            </mat-card-content>
          </mat-card>
          <mat-card class="stat-card warn">
            <mat-card-content>
              <div class="stat-value">{{ dashboard()!.summary.escalated }}</div>
              <div class="stat-label">Escalations</div>
            </mat-card-content>
          </mat-card>
          <mat-card class="stat-card">
            <mat-card-content>
              <div class="stat-value">{{ dashboard()!.summary.total_credits_used }}</div>
              <div class="stat-label">Credits Used</div>
            </mat-card-content>
          </mat-card>
        </div>

        <!-- Daily Volume Chart -->
        @if (dashboard()!.daily_volumes.length) {
          <mat-card>
            <mat-card-header><mat-card-title>Daily Volume</mat-card-title></mat-card-header>
            <mat-card-content>
              <div class="chart-container">
                @for (day of dashboard()!.daily_volumes; track day.date) {
                  <div class="chart-bar-group" [title]="day.date + ': ' + day.conversations + ' conv, ' + day.messages + ' msg'">
                    <div class="chart-bars">
                      <div class="chart-bar conversations"
                           [style.height.px]="getBarHeight(day.conversations, maxConversations())"></div>
                      <div class="chart-bar messages"
                           [style.height.px]="getBarHeight(day.messages, maxMessages())"></div>
                    </div>
                    <div class="chart-label">{{ formatDate(day.date) }}</div>
                  </div>
                }
              </div>
              <div class="chart-legend">
                <span class="legend-item"><span class="legend-dot conversations"></span> Conversations</span>
                <span class="legend-item"><span class="legend-dot messages"></span> Messages</span>
              </div>
            </mat-card-content>
          </mat-card>
        }

        <!-- Platform Breakdown -->
        @if (dashboard()!.platform_breakdown.length) {
          <mat-card>
            <mat-card-header><mat-card-title>Platform Breakdown</mat-card-title></mat-card-header>
            <mat-card-content>
              @for (p of dashboard()!.platform_breakdown; track p.platform) {
                <div class="platform-row">
                  <span class="platform-name">{{ p.platform }}</span>
                  <mat-progress-bar mode="determinate" [value]="p.percentage"></mat-progress-bar>
                  <span class="platform-count">{{ p.count }} ({{ p.percentage }}%)</span>
                </div>
              }
            </mat-card-content>
          </mat-card>
        }

        <!-- Escalation Breakdown -->
        @if (dashboard()!.escalation_breakdown.length) {
          <mat-card>
            <mat-card-header><mat-card-title>Escalation Breakdown</mat-card-title></mat-card-header>
            <mat-card-content>
              <table mat-table [dataSource]="dashboard()!.escalation_breakdown" class="full-width">
                <ng-container matColumnDef="escalation_type">
                  <th mat-header-cell *matHeaderCellDef>Type</th>
                  <td mat-cell *matCellDef="let e">{{ formatType(e.escalation_type) }}</td>
                </ng-container>
                <ng-container matColumnDef="count">
                  <th mat-header-cell *matHeaderCellDef>Count</th>
                  <td mat-cell *matCellDef="let e">{{ e.count }}</td>
                </ng-container>
                <tr mat-header-row *matHeaderRowDef="['escalation_type', 'count']"></tr>
                <tr mat-row *matRowDef="let row; columns: ['escalation_type', 'count'];"></tr>
              </table>
            </mat-card-content>
          </mat-card>
        }

        <!-- Top Escalation Reasons -->
        @if (dashboard()!.top_escalation_reasons.length) {
          <mat-card>
            <mat-card-header><mat-card-title>Top Escalation Reasons</mat-card-title></mat-card-header>
            <mat-card-content>
              <table mat-table [dataSource]="dashboard()!.top_escalation_reasons" class="full-width">
                <ng-container matColumnDef="reason">
                  <th mat-header-cell *matHeaderCellDef>Reason</th>
                  <td mat-cell *matCellDef="let r">{{ r.reason }}</td>
                </ng-container>
                <ng-container matColumnDef="count">
                  <th mat-header-cell *matHeaderCellDef>Count</th>
                  <td mat-cell *matCellDef="let r">{{ r.count }}</td>
                </ng-container>
                <tr mat-header-row *matHeaderRowDef="['reason', 'count']"></tr>
                <tr mat-row *matRowDef="let row; columns: ['reason', 'count'];"></tr>
              </table>
            </mat-card-content>
          </mat-card>
        }
      }
    </div>
  `,
  styles: [`
    .header-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .stats-grid { display: flex; gap: 16px; margin: 16px 0; flex-wrap: wrap; }
    .stat-card { min-width: 160px; text-align: center; }
    .stat-card.success .stat-value { color: #4caf50; }
    .stat-card.warn .stat-value { color: #ff9800; }
    .stat-value { font-size: 28px; font-weight: 700; }
    .stat-label { font-size: 13px; color: #666; margin-top: 4px; }
    .full-width { width: 100%; }
    .center { display: flex; justify-content: center; padding: 64px; }
    mat-card { margin-bottom: 16px; }

    .chart-container {
      display: flex;
      align-items: flex-end;
      gap: 2px;
      height: 160px;
      padding: 16px 0;
      overflow-x: auto;
    }
    .chart-bar-group { display: flex; flex-direction: column; align-items: center; min-width: 20px; flex: 1; }
    .chart-bars { display: flex; gap: 2px; align-items: flex-end; height: 120px; }
    .chart-bar { width: 8px; border-radius: 2px 2px 0 0; min-height: 2px; transition: height 0.3s; }
    .chart-bar.conversations { background: #1976d2; }
    .chart-bar.messages { background: #90caf9; }
    .chart-label { font-size: 10px; color: #999; margin-top: 4px; white-space: nowrap; }
    .chart-legend { display: flex; gap: 16px; margin-top: 8px; }
    .legend-item { display: flex; align-items: center; gap: 4px; font-size: 12px; color: #666; }
    .legend-dot { width: 10px; height: 10px; border-radius: 2px; }
    .legend-dot.conversations { background: #1976d2; }
    .legend-dot.messages { background: #90caf9; }

    .platform-row { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
    .platform-name { min-width: 80px; font-weight: 500; text-transform: capitalize; }
    .platform-row mat-progress-bar { flex: 1; }
    .platform-count { min-width: 100px; text-align: right; font-size: 13px; color: #666; }
  `],
})
export class TenantAnalyticsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private analyticsService = inject(AnalyticsService);
  private snackBar = inject(MatSnackBar);

  tenantId = '';
  dashboard = signal<AnalyticsDashboard | null>(null);
  loading = signal(true);
  period = signal<AnalyticsPeriod>('30d');

  ngOnInit(): void {
    this.tenantId = this.route.snapshot.paramMap.get('id') || '';
    if (this.tenantId) this.loadDashboard();
  }

  setPeriod(value: AnalyticsPeriod): void {
    this.period.set(value);
    this.loadDashboard();
  }

  maxConversations(): number {
    const d = this.dashboard();
    if (!d) return 1;
    return Math.max(1, ...d.daily_volumes.map(v => v.conversations));
  }

  maxMessages(): number {
    const d = this.dashboard();
    if (!d) return 1;
    return Math.max(1, ...d.daily_volumes.map(v => v.messages));
  }

  getBarHeight(value: number, max: number): number {
    if (max === 0) return 2;
    return Math.max(2, Math.round((value / max) * 110));
  }

  formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}/${d.getDate()}`;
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

  private loadDashboard(): void {
    this.loading.set(true);
    this.analyticsService.getDashboard(this.tenantId, this.period()).subscribe({
      next: (data) => {
        this.dashboard.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.snackBar.open('Failed to load analytics', 'OK', { duration: 3000 });
      },
    });
  }
}
