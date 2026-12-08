import { Component, inject, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PortalNavbarComponent } from '../../shared/components/portal-navbar.component';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-portal-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    PortalNavbarComponent,
  ],
  template: `
    <app-portal-navbar />
    <div class="page-container">
      <h1>Welcome, {{ userName() }}</h1>
      <p class="subtitle">{{ firmName() }} Portal</p>

      <div class="cards-grid">
        <mat-card>
          <mat-card-header>
            <mat-icon mat-card-avatar>help_outline</mat-icon>
            <mat-card-title>Unanswered Questions</mat-card-title>
            <mat-card-subtitle>Review and resolve escalated questions</mat-card-subtitle>
          </mat-card-header>
          <mat-card-actions>
            <button mat-button color="primary" routerLink="/portal/escalations">View Escalations</button>
          </mat-card-actions>
        </mat-card>

        <mat-card>
          <mat-card-header>
            <mat-icon mat-card-avatar>menu_book</mat-icon>
            <mat-card-title>Knowledge Base</mat-card-title>
            <mat-card-subtitle>Add answers so the AI can help your customers</mat-card-subtitle>
          </mat-card-header>
          <mat-card-actions>
            <button mat-button color="primary" routerLink="/portal/knowledge-base">Manage KB</button>
          </mat-card-actions>
        </mat-card>

        <mat-card>
          <mat-card-header>
            <mat-icon mat-card-avatar>analytics</mat-icon>
            <mat-card-title>Analytics</mat-card-title>
            <mat-card-subtitle>See how your chatbot is performing</mat-card-subtitle>
          </mat-card-header>
          <mat-card-actions>
            <button mat-button color="primary" routerLink="/portal/analytics">View Analytics</button>
          </mat-card-actions>
        </mat-card>
      </div>
    </div>
  `,
  styles: [`
    .subtitle { color: #666; margin-bottom: 24px; }
    .cards-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
    mat-card { margin-bottom: 0; }
    mat-icon[mat-card-avatar] { font-size: 40px; width: 40px; height: 40px; color: #ff4081; }
  `],
})
export class PortalDashboardComponent {
  private auth = inject(AuthService);

  firmName = computed(() => this.auth.tenantSession()?.firmName ?? '');
  userName = computed(() => this.auth.tenantSession()?.name ?? '');
}
