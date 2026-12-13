import { Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PortalService } from '../../core/services/portal.service';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <div class="reset-wrapper">
      <mat-card class="reset-card">
        <mat-card-header>
          <mat-icon mat-card-avatar>lock_reset</mat-icon>
          <mat-card-title>Reset Password</mat-card-title>
          <mat-card-subtitle>Enter your new password</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (success()) {
            <div class="success-box" role="alert" aria-live="polite">
              <mat-icon>check_circle</mat-icon>
              <p>Your password has been reset successfully. You can now log in with your new password.</p>
            </div>
            <a mat-raised-button color="accent" routerLink="/login" class="full-width login-btn">
              Go to Login
            </a>
          } @else if (!token()) {
            <div class="error-box" role="alert">
              <mat-icon>error</mat-icon>
              <p>Invalid reset link. <a routerLink="/forgot-password">Request a new password reset</a>.</p>
            </div>
          } @else {
            <form (ngSubmit)="onSubmit()">
              <mat-form-field class="full-width" appearance="outline">
                <mat-label>New Password</mat-label>
                <input matInput
                       [(ngModel)]="password"
                       name="password"
                       type="password"
                       autocomplete="new-password"
                       placeholder="Minimum 8 characters"
                       required
                       minlength="8">
                <mat-icon matSuffix>lock</mat-icon>
              </mat-form-field>

              <mat-form-field class="full-width" appearance="outline">
                <mat-label>Confirm Password</mat-label>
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
                      [disabled]="loading() || !password || password.length < 8 || !confirmPassword || password !== confirmPassword">
                @if (loading()) {
                  <mat-spinner diameter="20"></mat-spinner>
                } @else {
                  Reset Password
                }
              </button>
            </form>
          }

          <div class="back-link">
            <a routerLink="/login">Back to Login</a>
          </div>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    .reset-wrapper {
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      background: linear-gradient(135deg, #ff4081 0%, #880e4f 100%);
    }
    .reset-card {
      width: 420px;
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
    .error-box {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      background: #ffebee;
      padding: 16px;
      border-radius: 8px;
      margin-bottom: 16px;
    }
    .error-box mat-icon { color: #f44336; margin-top: 2px; }
    .error-box p { margin: 0; color: #c62828; }
    .error-box a { color: #ff4081; }
    .back-link {
      text-align: center;
      margin-top: 16px;
    }
    .login-btn {
      margin-bottom: 16px;
      text-align: center;
    }
    .back-link a {
      color: #ff4081;
      text-decoration: none;
    }
  `],
})
export class ResetPasswordComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private location = inject(Location);
  private portalService = inject(PortalService);

  private readonly MIN_PASSWORD_LENGTH = 8;

  token = signal('');
  password = '';
  confirmPassword = '';
  loading = signal(false);
  error = signal('');
  success = signal(false);

  ngOnInit(): void {
    const t = this.route.snapshot.queryParamMap.get('token') || '';
    this.token.set(t);
    // Strip token from URL to prevent leakage via browser history/referrer
    if (t) {
      this.location.replaceState('/reset-password');
    }
  }

  onSubmit(): void {
    if (this.loading() || !this.token() || !this.password || !this.confirmPassword) return;

    if (this.password.length < this.MIN_PASSWORD_LENGTH) {
      this.error.set(`Password must be at least ${this.MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.error.set('Passwords do not match.');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.portalService.resetPassword(this.token(), this.password).subscribe({
      next: () => {
        this.loading.set(false);
        this.success.set(true);
        this.token.set('');
        this.password = '';
        this.confirmPassword = '';
      },
      error: () => {
        this.loading.set(false);
        this.password = '';
        this.confirmPassword = '';
        this.error.set('Invalid or expired reset token. Please request a new one.');
      },
    });
  }
}
