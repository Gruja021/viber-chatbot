import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TenantUsersComponent } from './tenant-users.component';

describe('TenantUsersComponent', () => {
  let component: TenantUsersComponent;
  let fixture: ComponentFixture<TenantUsersComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [TenantUsersComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: () => 'tenant-1' } },
          },
        },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TenantUsersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpTesting.expectOne('/api/tenants/tenant-1/users').flush([]);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should set tenantId from route', () => {
    expect(component.tenantId).toBe('tenant-1');
  });

  it('should load users on init', () => {
    expect(component.loading()).toBeFalse();
    expect(component.users().length).toBe(0);
  });

  it('should have invalid form initially', () => {
    expect(component.form.invalid).toBeTrue();
  });

  it('should validate email format', () => {
    component.form.patchValue({ name: 'User', email: 'invalid', password: 'password123' });
    expect(component.form.valid).toBeFalse();
  });

  it('should validate password length', () => {
    component.form.patchValue({ name: 'User', email: 'a@b.com', password: 'short' });
    expect(component.form.valid).toBeFalse();
  });

  it('should be valid with correct input', () => {
    component.form.patchValue({ name: 'User', email: 'user@test.com', password: 'password123' });
    expect(component.form.valid).toBeTrue();
  });

  it('should add user on form submit', () => {
    component.form.patchValue({ name: 'New User', email: 'new@test.com', password: 'password123' });
    component.addUser();

    const req = httpTesting.expectOne('/api/tenants/tenant-1/users');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.email).toBe('new@test.com');
    req.flush({ id: 'u-1', name: 'New User', email: 'new@test.com', is_active: true, created_at: '2024-01-01' });

    expect(component.users().length).toBe(1);
  });
});
