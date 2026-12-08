import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { PortalKnowledgeBaseComponent } from './portal-knowledge-base.component';
import { AuthService } from '../../core/services/auth.service';

describe('PortalKnowledgeBaseComponent', () => {
  let component: PortalKnowledgeBaseComponent;
  let fixture: ComponentFixture<PortalKnowledgeBaseComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PortalKnowledgeBaseComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: { get: () => null } },
          },
        },
      ],
    }).compileComponents();

    TestBed.inject(AuthService).loginTenant('jwt', {
      tenantId: 't-1', tenantSlug: 'test', firmName: 'Test',
      userId: 'u-1', email: 'a@b.com', name: 'User',
    });

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PortalKnowledgeBaseComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpTesting.expectOne('/api/portal/knowledge-base').flush([]);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load entries on init', () => {
    expect(component.loading()).toBeFalse();
    expect(component.entries().length).toBe(0);
  });

  it('should truncate text', () => {
    expect(component.truncate('short', 10)).toBe('short');
    expect(component.truncate('a very long text that should be truncated', 10)).toBe('a very lon...');
  });

  it('should have empty form initially', () => {
    expect(component.form.value.question).toBeFalsy();
    expect(component.editingId()).toBeNull();
  });
});
