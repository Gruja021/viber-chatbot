import { Component, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';
import { PortalService } from '../../core/services/portal.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-login',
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
    MatButtonToggleModule,
  ],
  template: `
    <div class="login-wrapper" [class.portal-mode]="mode() === 'tenant'">
      <mat-card class="login-card">
        <mat-card-header>
          <mat-icon mat-card-avatar>{{ mode() === 'admin' ? 'admin_panel_settings' : 'storefront' }}</mat-icon>
          <mat-card-title>{{ mode() === 'admin' ? 'Admin Dashboard' : 'Tenant Portal' }}</mat-card-title>
          <mat-card-subtitle>{{ mode() === 'admin' ? 'Enter your API token to continue' : 'Log in to your portal' }}</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <!-- Mode Toggle -->
          <mat-button-toggle-group [value]="mode()" (change)="setMode($event.value)" class="mode-toggle">
            <mat-button-toggle value="admin">Admin</mat-button-toggle>
            <mat-button-toggle value="tenant">Tenant Portal</mat-button-toggle>
          </mat-button-toggle-group>

          @if (mode() === 'admin') {
            <!-- Admin Login -->
            <form (ngSubmit)="onAdminLogin()">
              <mat-form-field class="full-width" appearance="outline">
                <mat-label>API Token</mat-label>
                <input matInput
                       [(ngModel)]="token"
                       name="token"
                       type="password"
                       placeholder="Enter ADMIN_API_TOKEN"
                       required>
                <mat-icon matSuffix>vpn_key</mat-icon>
              </mat-form-field>

              @if (error()) {
                <p class="error-text" role="alert" aria-live="polite">{{ error() }}</p>
              }

              <button mat-raised-button
                      color="primary"
                      type="submit"
                      class="full-width"
                      [disabled]="loading() || !token">
                @if (loading()) {
                  <mat-spinner diameter="20"></mat-spinner>
                } @else {
                  Login
                }
              </button>
            </form>
          } @else {
            <!-- Tenant Portal Login -->
            <form (ngSubmit)="onTenantLogin()">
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
                       placeholder="user&#64;company.com"
                       required>
                <mat-icon matSuffix>email</mat-icon>
              </mat-form-field>

              <mat-form-field class="full-width" appearance="outline">
                <mat-label>Password</mat-label>
                <input matInput
                       [(ngModel)]="password"
                       name="password"
                       type="password"
                       autocomplete="current-password"
                       placeholder="Enter your password"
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
                      [disabled]="loading() || !slug || !email || !password">
                @if (loading()) {
                  <mat-spinner diameter="20"></mat-spinner>
                } @else {
                  Login to Portal
                }
              </button>

              <div class="forgot-link">
                <a routerLink="/forgot-password" [queryParams]="slug ? { slug: slug } : {}">Forgot your password?</a>
              </div>
            </form>
          }
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    .login-wrapper {
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      background: linear-gradient(135deg, #3f51b5 0%, #1a237e 100%);
      transition: background 0.3s;
    }
    .login-wrapper.portal-mode {
      background: linear-gradient(135deg, #ff4081 0%, #880e4f 100%);
    }
    .login-card {
      width: 420px;
      padding: 24px;
    }
    mat-card-header { margin-bottom: 24px; }
    .mode-toggle {
      display: flex;
      width: 100%;
      margin-bottom: 20px;
    }
    .mode-toggle mat-button-toggle { flex: 1; }
    .error-text {
      color: #f44336;
      font-size: 14px;
      margin-bottom: 16px;
    }
    .full-width { width: 100%; }
    button mat-spinner { display: inline-block; }
    .forgot-link {
      text-align: center;
      margin-top: 12px;
    }
    .forgot-link a {
      color: #ff4081;
      text-decoration: none;
      font-size: 14px;
    }
  `],
})
export class LoginComponent {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private tenantService = inject(TenantService);
  private portalService = inject(PortalService);
  private router = inject(Router);

  mode = signal<'admin' | 'tenant'>('admin');
  token = '';
  slug = '';
  email = '';
  password = '';
  loading = signal(false);
  error = signal('');

  setMode(value: 'admin' | 'tenant'): void {
    this.mode.set(value);
    this.error.set('');
  }

  onAdminLogin(): void {
    if (this.loading() || !this.token) return;

    this.loading.set(true);
    this.error.set('');

    const headers = new HttpHeaders({ Authorization: `Bearer ${this.token}` });
    this.http.get(`${environment.apiUrl}/api/tenants`, { headers }).subscribe({
      next: () => {
        this.auth.loginAdmin(this.token);
        this.loading.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Invalid API token. Please check and try again.');
      },
    });
  }

  onTenantLogin(): void {
    if (this.loading() || !this.slug || !this.email || !this.password) return;

    this.loading.set(true);
    this.error.set('');

    this.portalService.login({ slug: this.slug, email: this.email, password: this.password }).subscribe({
      next: (resp) => {
        this.auth.loginTenant(resp.token, {
          tenantId: resp.tenant_id,
          tenantSlug: resp.tenant_slug,
          firmName: resp.firm_name,
          userId: resp.user_id,
          email: resp.email,
          name: resp.name,
        });
        this.loading.set(false);
        this.router.navigate(['/portal/dashboard']);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Invalid credentials. Check your slug, email, and password.');
      },
    });
  }
}
