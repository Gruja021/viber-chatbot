import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DashboardComponent } from './dashboard.component';
import { makeTenant, makeSystemHealth } from '../../testing/test-helpers';
import { MediaStorageStats } from '../../core/models/tenant.model';

function makeStorageStats(overrides: Partial<MediaStorageStats> = {}): MediaStorageStats {
  return {
    global_limit_mb: 2000,
    total_used_mb: 456.7,
    tenant_usage: [
      { tenant_id: 't-1', tenant_slug: 'firma-a', firm_name: 'Firma A', used_mb: 234.5, quota_mb: 500 },
      { tenant_id: 't-2', tenant_slug: 'firma-b', firm_name: 'Firma B', used_mb: 222.2, quota_mb: null },
    ],
    ...overrides,
  };
}

describe('DashboardComponent', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  function flushInitialRequests(): void {
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush([makeTenant()]);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats());
  }

  it('should create', () => {
    fixture.detectChanges();
    flushInitialRequests();
    expect(component).toBeTruthy();
  });

  it('should call loadHealth on init', () => {
    spyOn(component, 'loadHealth').and.callThrough();
    fixture.detectChanges();
    expect(component.loadHealth).toHaveBeenCalled();
    flushInitialRequests();
  });

  it('should set healthLoading to true initially', () => {
    expect(component.healthLoading()).toBeTrue();
    fixture.detectChanges();
    flushInitialRequests();
  });

  it('should set health signal on success', () => {
    fixture.detectChanges();
    const healthData = makeSystemHealth();
    httpTesting.expectOne('/health').flush(healthData);
    httpTesting.expectOne('/api/tenants').flush([]);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats());

    expect(component.health()).toEqual(healthData);
    expect(component.healthLoading()).toBeFalse();
  });

  it('should set health to null on error', () => {
    fixture.detectChanges();
    httpTesting.expectOne('/health').flush('', { status: 500, statusText: 'Error' });
    httpTesting.expectOne('/api/tenants').flush([]);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats());

    expect(component.health()).toBeNull();
    expect(component.healthLoading()).toBeFalse();
  });

  it('should load tenants on init', () => {
    fixture.detectChanges();
    const tenants = [makeTenant(), makeTenant({ id: 't2', status: 'inactive' })];
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush(tenants);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats());

    expect(component.tenants().length).toBe(2);
    expect(component.tenantsLoading()).toBeFalse();
  });

  it('should set tenants to empty array on error', () => {
    fixture.detectChanges();
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush('', { status: 500, statusText: 'Error' });
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats());

    expect(component.tenants()).toEqual([]);
    expect(component.tenantsLoading()).toBeFalse();
  });

  it('should count active tenants', () => {
    fixture.detectChanges();
    const tenants = [
      makeTenant({ id: '1', status: 'active' }),
      makeTenant({ id: '2', status: 'active' }),
      makeTenant({ id: '3', status: 'inactive' }),
    ];
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush(tenants);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats());

    expect(component.activeTenants()).toBe(2);
  });

  it('should return 0 active tenants when all are inactive', () => {
    fixture.detectChanges();
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush([
      makeTenant({ id: '1', status: 'inactive' }),
    ]);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats());

    expect(component.activeTenants()).toBe(0);
  });

  it('should return recent tenants sorted by date descending', () => {
    fixture.detectChanges();
    const tenants = [
      makeTenant({ id: '1', firm_name: 'Oldest', created_at: '2024-01-01T00:00:00Z' }),
      makeTenant({ id: '2', firm_name: 'Newest', created_at: '2024-06-01T00:00:00Z' }),
      makeTenant({ id: '3', firm_name: 'Middle', created_at: '2024-03-01T00:00:00Z' }),
    ];
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush(tenants);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats());

    const recent = component.recentTenants();
    expect(recent[0].firm_name).toBe('Newest');
    expect(recent[1].firm_name).toBe('Middle');
    expect(recent[2].firm_name).toBe('Oldest');
  });

  it('should limit recent tenants to 5', () => {
    fixture.detectChanges();
    const tenants = Array.from({ length: 8 }, (_, i) =>
      makeTenant({ id: `t${i}`, created_at: `2024-0${i + 1}-01T00:00:00Z` })
    );
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush(tenants);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats());

    expect(component.recentTenants().length).toBe(5);
  });

  it('should refresh health on loadHealth call', () => {
    fixture.detectChanges();
    flushInitialRequests();

    component.loadHealth();
    expect(component.healthLoading()).toBeTrue();
    httpTesting.expectOne('/health').flush(makeSystemHealth({ status: 'degraded' }));
    expect(component.health()!.status).toBe('degraded');
  });

  it('should set tenantsLoading to true initially', () => {
    expect(component.tenantsLoading()).toBeTrue();
    fixture.detectChanges();
    flushInitialRequests();
  });

  // Media Storage tests
  it('should load storage stats on init', () => {
    fixture.detectChanges();
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush([]);
    const stats = makeStorageStats();
    httpTesting.expectOne('/api/media-storage/stats').flush(stats);

    expect(component.storageStats()).toEqual(stats);
    expect(component.storageLoading()).toBeFalse();
  });

  it('should set storageStats to null on error', () => {
    fixture.detectChanges();
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush([]);
    httpTesting.expectOne('/api/media-storage/stats').flush('', { status: 500, statusText: 'Error' });

    expect(component.storageStats()).toBeNull();
    expect(component.storageLoading()).toBeFalse();
  });

  it('should calculate storage percentage', () => {
    fixture.detectChanges();
    flushInitialRequests();

    // 456.7 / 2000 = ~23%
    expect(component.getStoragePercentage()).toBe(23);
  });

  it('should return 0 for storage percentage when no stats', () => {
    expect(component.getStoragePercentage()).toBe(0);
    fixture.detectChanges();
    flushInitialRequests();
  });

  it('should return top tenants by storage filtered and limited', () => {
    fixture.detectChanges();
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush([]);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats({
      tenant_usage: [
        { tenant_id: 't-1', tenant_slug: 'a', firm_name: 'A', used_mb: 100, quota_mb: 500 },
        { tenant_id: 't-2', tenant_slug: 'b', firm_name: 'B', used_mb: 0, quota_mb: 100 },
        { tenant_id: 't-3', tenant_slug: 'c', firm_name: 'C', used_mb: 50, quota_mb: null },
      ],
    }));

    const top = component.topTenantsByStorage();
    // t-2 has 0 MB so should be filtered out
    expect(top.length).toBe(2);
    expect(top[0].tenant_slug).toBe('a');
    expect(top[1].tenant_slug).toBe('c');
  });

  it('should refresh storage stats on loadStorageStats call', () => {
    fixture.detectChanges();
    flushInitialRequests();

    component.loadStorageStats();
    expect(component.storageLoading()).toBeTrue();
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats({ total_used_mb: 999 }));
    expect(component.storageStats()!.total_used_mb).toBe(999);
  });

  it('should display Media Storage card in DOM', () => {
    fixture.detectChanges();
    flushInitialRequests();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Media Storage');
    expect(compiled.textContent).toContain('456.7 MB / 2000 MB used');
    expect(compiled.textContent).toContain('Allocated: 500 MB across 1 tenants');
    expect(compiled.textContent).toContain('1500 MB unallocated');
  });

  it('should calculate allocated MB from tenant quotas', () => {
    fixture.detectChanges();
    httpTesting.expectOne('/health').flush(makeSystemHealth());
    httpTesting.expectOne('/api/tenants').flush([]);
    httpTesting.expectOne('/api/media-storage/stats').flush(makeStorageStats({
      tenant_usage: [
        { tenant_id: 't-1', tenant_slug: 'a', firm_name: 'A', used_mb: 50, quota_mb: 200 },
        { tenant_id: 't-2', tenant_slug: 'b', firm_name: 'B', used_mb: 10, quota_mb: 100 },
        { tenant_id: 't-3', tenant_slug: 'c', firm_name: 'C', used_mb: 5, quota_mb: null },
      ],
    }));

    expect(component.getAllocatedMb()).toBe(300);
    expect(component.getTenantCountWithQuota()).toBe(2);
  });
});
