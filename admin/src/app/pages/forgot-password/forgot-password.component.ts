import { Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PortalService } from '../../core/services/portal.service';

@Component({
  selector: 'app-forgot-password',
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
    <div class="forgot-wrapper">
      <mat-card class="forgot-card">
        <mat-card-header>
          <mat-icon mat-card-avatar>lock_reset</mat-icon>
          <mat-card-title>Forgot Password</mat-card-title>
          <mat-card-subtitle>Enter your details to receive a reset link</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (sent()) {
            <div class="success-box" role="alert" aria-live="polite">
              <mat-icon>check_circle</mat-icon>
              <p>If an account exists with this email, a password reset link has been sent. Please check your inbox.</p>
            </div>
          } @else {
            <form (ngSubmit)="onSubmit()">
              <mat-form-field class="full-width" appearance="outline">
                <mat-label>Tenant Slug</mat-label>
                <input matInput
                       [(ngModel)]="slug"
                       name="slug"
                       placeholder="your-company-slug"
                       required>
                <mat-icon matSuffix>business</mat-icon>
              </mat-form-field>

              <mat-form-field class="full-width" appearance="outline">
                <mat-label>Email</mat-label>
                <input matInput
                       [(ngModel)]="email"
                       name="email"
                       type="email"
                       autocomplete="email"
                       placeholder="user@company.com"
                       required>
                <mat-icon matSuffix>email</mat-icon>
              </mat-form-field>

              @if (error()) {
                <p class="error-text" role="alert" aria-live="polite">{{ error() }}</p>
              }

              <button mat-raised-button
                      color="accent"
                      type="submit"
                      class="full-width"
                      [disabled]="loading() || !slug || !email">
                @if (loading()) {
                  <mat-spinner diameter="20"></mat-spinner>
                } @else {
                  Send Reset Link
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
    .forgot-wrapper {
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      background: linear-gradient(135deg, #ff4081 0%, #880e4f 100%);
    }
    .forgot-card {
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
    .back-link {
      text-align: center;
      margin-top: 16px;
    }
    .back-link a {
      color: #ff4081;
      text-decoration: none;
    }
  `],
})
export class ForgotPasswordComponent implements OnInit {
  private portalService = inject(PortalService);
  private route = inject(ActivatedRoute);

  private readonly SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  slug = '';
  email = '';
  loading = signal(false);
  error = signal('');
  sent = signal(false);

  ngOnInit(): void {
    const slugParam = this.route.snapshot.queryParamMap.get('slug') || '';
    if (slugParam && this.SLUG_PATTERN.test(slugParam)) {
      this.slug = slugParam;
    }
  }

  onSubmit(): void {
    if (this.loading() || !this.slug || !this.email) return;

    if (!this.SLUG_PATTERN.test(this.slug)) {
      this.error.set('Invalid tenant slug format.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email)) {
      this.error.set('Please enter a valid email address.');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.portalService.forgotPassword(this.slug, this.email).subscribe({
      next: () => {
        this.loading.set(false);
        this.sent.set(true);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Something went wrong. Please try again later.');
      },
    });
  }
}
