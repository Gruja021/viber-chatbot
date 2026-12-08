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
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { NavbarComponent } from '../../shared/components/navbar.component';
import { TenantUserService, TenantUser } from '../../core/services/tenant-user.service';

@Component({
  selector: 'app-tenant-users',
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
    MatProgressSpinnerModule,
    MatSnackBarModule,
    NavbarComponent,
  ],
  template: `
    <app-navbar />
    <div class="page-container">
      <div class="header-row">
        <h1>Portal Users</h1>
        <button mat-button [routerLink]="['/tenants', tenantId]">
          <mat-icon>arrow_back</mat-icon> Back to Tenant
        </button>
      </div>

      <!-- Add User Form -->
      <mat-card>
        <mat-card-header><mat-card-title>Add Portal User</mat-card-title></mat-card-header>
        <mat-card-content>
          <form [formGroup]="form" (ngSubmit)="addUser()">
            <div class="form-row">
              <mat-form-field appearance="outline">
                <mat-label>Name</mat-label>
                <input matInput formControlName="name" placeholder="John Doe">
                @if (form.get('name')?.hasError('required')) {
                  <mat-error>Name is required</mat-error>
                }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Email</mat-label>
                <input matInput formControlName="email" type="email" placeholder="user@example.com">
                @if (form.get('email')?.hasError('required')) {
                  <mat-error>Email is required</mat-error>
                }
                @if (form.get('email')?.hasError('email')) {
                  <mat-error>Invalid email</mat-error>
                }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Password</mat-label>
                <input matInput formControlName="password" type="password" placeholder="Min 8 characters">
                @if (form.get('password')?.hasError('required')) {
                  <mat-error>Password is required</mat-error>
                }
                @if (form.get('password')?.hasError('minlength')) {
                  <mat-error>Min 8 characters</mat-error>
                }
              </mat-form-field>

              <button mat-raised-button color="primary" type="submit"
                      [disabled]="form.invalid || saving()">
                @if (saving()) {
                  <mat-spinner diameter="20"></mat-spinner>
                } @else {
                  Add User
                }
              </button>
            </div>
          </form>
        </mat-card-content>
      </mat-card>

      <!-- Users Table -->
      <mat-card>
        <mat-card-header><mat-card-title>Users</mat-card-title></mat-card-header>
        <mat-card-content>
          @if (loading()) {
            <div class="center"><mat-spinner diameter="40"></mat-spinner></div>
          } @else if (users().length === 0) {
            <p class="hint">No portal users yet. Add one above.</p>
          } @else {
            <table mat-table [dataSource]="users()" class="full-width">
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef>Name</th>
                <td mat-cell *matCellDef="let u">{{ u.name }}</td>
              </ng-container>

              <ng-container matColumnDef="email">
                <th mat-header-cell *matHeaderCellDef>Email</th>
                <td mat-cell *matCellDef="let u">{{ u.email }}</td>
              </ng-container>

              <ng-container matColumnDef="created_at">
                <th mat-header-cell *matHeaderCellDef>Created</th>
                <td mat-cell *matCellDef="let u">{{ u.created_at | date:'short' }}</td>
              </ng-container>

              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef>Actions</th>
                <td mat-cell *matCellDef="let u">
                  <button mat-icon-button color="warn" (click)="deleteUser(u)" title="Delete user">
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
    .form-row { display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
    .form-row mat-form-field { flex: 1; min-width: 180px; }
    .form-row button { margin-top: 4px; }
    .full-width { width: 100%; }
    mat-card { margin-bottom: 16px; }
    .center { display: flex; justify-content: center; padding: 32px; }
    .hint { color: #999; font-style: italic; }
  `],
})
export class TenantUsersComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private userService = inject(TenantUserService);
  private fb = inject(FormBuilder);
  private snackBar = inject(MatSnackBar);

  tenantId = '';
  users = signal<TenantUser[]>([]);
  loading = signal(true);
  saving = signal(false);
  displayedColumns = ['name', 'email', 'created_at', 'actions'];

  form: FormGroup = this.fb.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  ngOnInit(): void {
    this.tenantId = this.route.snapshot.paramMap.get('id') || '';
    if (this.tenantId) this.loadUsers();
  }

  addUser(): void {
    if (this.form.invalid) return;

    this.saving.set(true);
    const { name, email, password } = this.form.getRawValue();

    this.userService.createUser(this.tenantId, { name, email, password }).subscribe({
      next: (user) => {
        this.users.update(list => [...list, user]);
        this.form.reset();
        this.saving.set(false);
        this.snackBar.open('User created', 'OK', { duration: 3000 });
      },
      error: (err) => {
        this.saving.set(false);
        const msg = err.error?.error || 'Failed to create user';
        this.snackBar.open(msg, 'OK', { duration: 5000 });
      },
    });
  }

  deleteUser(user: TenantUser): void {
    if (!confirm(`Delete portal user "${user.name}" (${user.email})?`)) return;

    this.userService.deleteUser(this.tenantId, user.id).subscribe({
      next: () => {
        this.users.update(list => list.filter(u => u.id !== user.id));
        this.snackBar.open('User deleted', 'OK', { duration: 3000 });
      },
      error: () => {
        this.snackBar.open('Failed to delete user', 'OK', { duration: 3000 });
      },
    });
  }

  private loadUsers(): void {
    this.loading.set(true);
    this.userService.getUsers(this.tenantId).subscribe({
      next: (users) => {
        this.users.set(users);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.snackBar.open('Failed to load users', 'OK', { duration: 3000 });
      },
    });
  }
}
