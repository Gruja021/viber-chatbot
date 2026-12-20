import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PortalService } from '../../core/services/portal.service';
import { AuthService } from '../../core/services/auth.service';
import { PortalNavbarComponent } from '../../shared/components/portal-navbar.component';

@Component({
  selector: 'app-portal-change-password',
  standalone: true,
  imports: [
    FormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    PortalNavbarComponent,
  ],
  template: `
    <app-portal-navbar />
    <div class="change-pw-wrapper">
      <mat-card class="change-pw-card">
        <mat-card-header>
          <mat-icon mat-card-avatar>lock</mat-icon>
          <mat-card-title>Change Password</mat-card-title>
          <mat-card-subtitle>Update your account password</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (success()) {
            <div class="success-box" role="alert" aria-live="polite">
              <mat-icon>check_circle</mat-icon>
              <p>Password changed successfully. Please log in again with your new password.</p>
            </div>
            <button mat-raised-button color="accent" class="full-width" (click)="goToLogin()">
              Go to Login
            </button>
          } @else {
            <form (ngSubmit)="onSubmit()">
              <mat-form-field class="full-width" appearance="outline">
                <mat-label>Current Password</mat-label>
                <input matInput
                       [(ngModel)]="currentPassword"
                       name="currentPassword"
                       type="password"
                       autocomplete="current-password"
                       required>
                <mat-icon matSuffix>lock_open</mat-icon>
              </mat-form-field>

              <mat-form-field class="full-width" appearance="outline">
                <mat-label>New Password</mat-label>
                <input matInput
                       [(ngModel)]="newPassword"
                       name="newPassword"
                       type="password"
                       autocomplete="new-password"
                       placeholder="Minimum 8 characters"
                       required
                       minlength="8">
                <mat-icon matSuffix>lock</mat-icon>
              </mat-form-field>

              <mat-form-field class="full-width" appearance="outline">
                <mat-label>Confirm New Password</mat-label>
                <input matInput
                       [(ngModel)]="confirmPassword"
                       name="confirmPassword"
                       type="password"
                       autocomplete="new-password"
                       placeholder="Repeat your new password"
                       required>
                <mat-icon matSuffix>lock</mat-icon>
              </mat-form-field>

              @if (error()) {
                <p class="error-text" role="alert" aria-live="polite">{{ error() }}</p>
              }

              <button mat-raised-button
                      color="accent"
                      type="submit"
                      class="full-width"
                      [disabled]="loading() || !currentPassword || !newPassword || newPassword.length < 8 || !confirmPassword || newPassword !== confirmPassword">
                @if (loading()) {
                  <mat-spinner diameter="20"></mat-spinner>
                } @else {
                  Change Password
                }
              </button>
            </form>
          }
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    .change-pw-wrapper {
      display: flex;
      justify-content: center;
      padding: 48px 16px;
    }
    .change-pw-card {
      width: 500px;
      max-width: 100%;
      padding: 24px;
    }
    mat-card-header { margin-bottom: 24px; }
    .error-text {
      color: #f44336;
      font-size: 14px;
      margin-bottom: 16px;
    }
    .full-width { width: 100%; }
    button mat-spinner { display: inline-block; }
    .success-box {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      background: #e8f5e9;
      padding: 16px;
      border-radius: 8px;
      margin-bottom: 16px;
    }
    .success-box mat-icon { color: #4caf50; margin-top: 2px; }
    .success-box p { margin: 0; color: #2e7d32; }
  `],
})
export class PortalChangePasswordComponent {
  private portalService = inject(PortalService);
  private auth = inject(AuthService);
  private router = inject(Router);

  private readonly MIN_PASSWORD_LENGTH = 8;

  currentPassword = '';
  newPassword = '';
  confirmPassword = '';
  loading = signal(false);
  error = signal('');
  success = signal(false);

  onSubmit(): void {
    if (this.loading() || !this.currentPassword || !this.newPassword || !this.confirmPassword) return;

    if (this.newPassword.length < this.MIN_PASSWORD_LENGTH) {
      this.error.set(`Password must be at least ${this.MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    if (this.newPassword !== this.confirmPassword) {
      this.error.set('Passwords do not match.');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.portalService.changePassword(this.currentPassword, this.newPassword).subscribe({
      next: () => {
        this.loading.set(false);
        this.success.set(true);
        this.currentPassword = '';
        this.newPassword = '';
        this.confirmPassword = '';
      },
      error: (err) => {
        this.loading.set(false);
        this.currentPassword = '';
        if (err.status === 401) {
          this.error.set('Current password is incorrect.');
        } else {
          this.error.set('Failed to change password. Please try again.');
        }
      },
    });
  }

  goToLogin(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
