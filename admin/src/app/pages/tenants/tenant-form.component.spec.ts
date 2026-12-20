import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TenantFormComponent } from './tenant-form.component';
import { makeTenant } from '../../testing/test-helpers';

describe('TenantFormComponent', () => {
  let component: TenantFormComponent;
  let fixture: ComponentFixture<TenantFormComponent>;
  let httpTesting: HttpTestingController;
  let router: Router;
  let snackBar: MatSnackBar;

  function setup(routeId: string | null = null) {
    TestBed.configureTestingModule({
      imports: [TenantFormComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: () => routeId } },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TenantFormComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    // Get snackBar from the component's own injector
    snackBar = fixture.debugElement.injector.get(MatSnackBar);
    spyOn(snackBar, 'open');
  }

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  beforeEach(() => {
    localStorage.clear();
  });

  // ---- Create mode ----
  describe('Create mode', () => {
    beforeEach(() => {
      setup(null);
      fixture.detectChanges();
    });

    it('should create', () => {
      expect(component).toBeTruthy();
    });

    it('should be in create mode (isEdit false)', () => {
      expect(component.isEdit()).toBeFalse();
    });

    it('should have empty form initially', () => {
      expect(component.form.get('slug')?.value).toBe('');
      expect(component.form.get('firm_name')?.value).toBe('');
    });

    it('should require slug', () => {
      component.form.get('slug')?.setValue('');
      expect(component.form.get('slug')?.hasError('required')).toBeTrue();
    });

    it('should validate slug pattern (lowercase, numbers, hyphens)', () => {
      component.form.get('slug')?.setValue('INVALID SLUG!');
      expect(component.form.get('slug')?.hasError('pattern')).toBeTrue();

      component.form.get('slug')?.setValue('valid-slug-123');
      expect(component.form.get('slug')?.hasError('pattern')).toBeFalse();
    });

    it('should require firm_name', () => {
      component.form.get('firm_name')?.setValue('');
      expect(component.form.get('firm_name')?.hasError('required')).toBeTrue();
    });

    it('should have default timezone Europe/Belgrade', () => {
      expect(component.form.get('timezone')?.value).toBe('Europe/Belgrade');
    });

    it('should have default agent_timeout_seconds 180', () => {
      expect(component.form.get('agent_timeout_seconds')?.value).toBe(180);
    });

    it('should validate agent_timeout_seconds min 0', () => {
      component.form.get('agent_timeout_seconds')?.setValue(-1);
      expect(component.form.get('agent_timeout_seconds')?.hasError('min')).toBeTrue();

      component.form.get('agent_timeout_seconds')?.setValue(0);
      expect(component.form.get('agent_timeout_seconds')?.hasError('min')).toBeFalse();
    });

    it('should validate agent_timeout_seconds max 3600', () => {
      component.form.get('agent_timeout_seconds')?.setValue(5000);
      expect(component.form.get('agent_timeout_seconds')?.hasError('max')).toBeTrue();
    });

    it('should allow agent_timeout_seconds of 0 (AI-First mode)', () => {
      component.form.get('agent_timeout_seconds')?.setValue(0);
      expect(component.form.get('agent_timeout_seconds')?.valid).toBeTrue();
    });

    it('should have default session_timeout_hours 24', () => {
      expect(component.form.get('session_timeout_hours')?.value).toBe(24);
    });

    it('should validate session_timeout_hours min 1', () => {
      component.form.get('session_timeout_hours')?.setValue(0);
      expect(component.form.get('session_timeout_hours')?.hasError('min')).toBeTrue();
    });

    it('should validate session_timeout_hours max 168', () => {
      component.form.get('session_timeout_hours')?.setValue(200);
      expect(component.form.get('session_timeout_hours')?.hasError('max')).toBeTrue();
    });

    it('should have empty openai_api_key initially', () => {
      expect(component.form.get('openai_api_key')?.value).toBe('');
    });

    it('should have empty openai_model initially', () => {
      expect(component.form.get('openai_model')?.value).toBe('');
    });

    it('should include openai_api_key and openai_model in create payload', () => {
      component.form.patchValue({
        slug: 'ai-co',
        firm_name: 'AI Co',
        openai_api_key: 'sk-test-123',
        openai_model: 'gpt-4o-mini',
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.openai_api_key).toBe('sk-test-123');
      expect(req.request.body.openai_model).toBe('gpt-4o-mini');
      req.flush(makeTenant({ id: 'new-id', slug: 'ai-co' }));
    });

    it('should include agent_timeout_seconds=0 in payload (falsy value fix)', () => {
      component.form.patchValue({
        slug: 'ai-co',
        firm_name: 'AI Co',
        agent_timeout_seconds: 0,
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.agent_timeout_seconds).toBe(0);
      req.flush(makeTenant({ id: 'new-id', slug: 'ai-co' }));
    });

    it('should include session_timeout_hours in create payload', () => {
      component.form.patchValue({
        slug: 'ai-co',
        firm_name: 'AI Co',
        session_timeout_hours: 48,
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.session_timeout_hours).toBe(48);
      req.flush(makeTenant({ id: 'new-id', slug: 'ai-co' }));
    });

    it('should have empty handoverKeywords', () => {
      expect(component.handoverKeywords).toEqual([]);
    });

    it('should submit create tenant', () => {
      component.form.patchValue({ slug: 'new-co', firm_name: 'New Co' });
      component.onSubmit();

      expect(component.saving()).toBeTrue();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.method).toBe('POST');
      const created = makeTenant({ id: 'new-id', slug: 'new-co' });
      req.flush(created);

      expect(component.saving()).toBeFalse();
      expect(router.navigate).toHaveBeenCalledWith(['/tenants', 'new-id']);
      expect(snackBar.open).toHaveBeenCalledWith('Tenant created successfully', 'OK', jasmine.any(Object));
    });

    it('should show error on create failure', () => {
      component.form.patchValue({ slug: 'fail', firm_name: 'Fail Co' });
      component.onSubmit();

      httpTesting.expectOne('/api/tenants').flush(
        { error: 'Slug already exists' },
        { status: 409, statusText: 'Conflict' }
      );

      expect(component.saving()).toBeFalse();
      expect(snackBar.open).toHaveBeenCalledWith('Slug already exists', 'OK', jasmine.any(Object));
    });

    it('should not submit when form is invalid', () => {
      component.form.patchValue({ slug: '', firm_name: '' });
      component.onSubmit();
      httpTesting.expectNone('/api/tenants');
    });
  });

  // ---- Edit mode ----
  describe('Edit mode', () => {
    beforeEach(() => {
      setup('tenant-1');
    });

    it('should be in edit mode', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());
      expect(component.isEdit()).toBeTrue();
    });

    it('should load tenant data into form', () => {
      fixture.detectChanges();
      const tenant = makeTenant({ slug: 'loaded-co', firm_name: 'Loaded Co' });
      httpTesting.expectOne('/api/tenants/tenant-1').flush(tenant);

      expect(component.form.get('slug')?.value).toBe('loaded-co');
      expect(component.form.get('firm_name')?.value).toBe('Loaded Co');
    });

    it('should load agent_timeout_seconds from tenant', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ agent_timeout_seconds: 300 })
      );
      expect(component.form.get('agent_timeout_seconds')?.value).toBe(300);
    });

    it('should load agent_timeout_seconds=0 from tenant (falsy value fix)', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ agent_timeout_seconds: 0 })
      );
      expect(component.form.get('agent_timeout_seconds')?.value).toBe(0);
    });

    it('should load session_timeout_hours from tenant', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ session_timeout_hours: 48 })
      );
      expect(component.form.get('session_timeout_hours')?.value).toBe(48);
    });

    it('should load session_timeout_hours correctly when value is falsy-adjacent', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ session_timeout_hours: 1 })
      );
      expect(component.form.get('session_timeout_hours')?.value).toBe(1);
    });

    it('should set hasExistingApiKey when tenant has API key', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ has_openai_api_key: true })
      );
      expect(component.hasExistingApiKey()).toBeTrue();
      expect(component.form.get('openai_api_key')?.value).toBe('');
    });

    it('should not set hasExistingApiKey when tenant has no API key', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ has_openai_api_key: false })
      );
      expect(component.hasExistingApiKey()).toBeFalse();
    });

    it('should load openai_model from tenant', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ openai_model: 'gpt-4o-mini' })
      );
      expect(component.form.get('openai_model')?.value).toBe('gpt-4o-mini');
    });

    it('should include openai_api_key and openai_model in update payload', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      component.form.patchValue({ openai_api_key: 'sk-new', openai_model: 'gpt-3.5-turbo' });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.openai_api_key).toBe('sk-new');
      expect(req.request.body.openai_model).toBe('gpt-3.5-turbo');
      req.flush(makeTenant());
    });

    it('should populate handoverKeywords from tenant', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ handover_keywords: ['help', 'support'] })
      );
      expect(component.handoverKeywords).toEqual(['help', 'support']);
    });

    it('should set formLoading during load', () => {
      fixture.detectChanges();
      expect(component.formLoading()).toBeTrue();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());
      expect(component.formLoading()).toBeFalse();
    });

    it('should navigate to /tenants on load error', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush('', { status: 404, statusText: 'Not Found' });

      expect(snackBar.open).toHaveBeenCalledWith('Failed to load tenant', 'OK', jasmine.any(Object));
      expect(router.navigate).toHaveBeenCalledWith(['/tenants']);
    });

    it('should include agent_timeout_seconds in update payload', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      component.form.patchValue({ agent_timeout_seconds: 300 });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.agent_timeout_seconds).toBe(300);
      req.flush(makeTenant({ agent_timeout_seconds: 300 }));
    });

    it('should include session_timeout_hours in update payload', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      component.form.patchValue({ session_timeout_hours: 72 });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.session_timeout_hours).toBe(72);
      req.flush(makeTenant({ session_timeout_hours: 72 }));
    });

    it('should submit update tenant', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      component.form.patchValue({ firm_name: 'Updated Name' });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.method).toBe('PUT');
      req.flush(makeTenant({ firm_name: 'Updated Name' }));

      expect(router.navigate).toHaveBeenCalledWith(['/tenants', 'tenant-1']);
      expect(snackBar.open).toHaveBeenCalledWith('Tenant updated successfully', 'OK', jasmine.any(Object));
    });

    it('should show error on update failure', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      component.onSubmit();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        { error: 'Update failed' },
        { status: 500, statusText: 'Error' }
      );

      expect(snackBar.open).toHaveBeenCalledWith('Update failed', 'OK', jasmine.any(Object));
    });
  });

  // ---- Conversation Mode hints ----
  describe('Conversation Mode', () => {
    beforeEach(() => {
      setup(null);
      fixture.detectChanges();
    });

    it('should show AI-First hint when agent_timeout is 0', () => {
      component.form.get('agent_timeout_seconds')?.setValue(0);
      expect(component.getConversationModeHint()).toContain('AI-First');
    });

    it('should show Human-First hint when agent_timeout > 0', () => {
      component.form.get('agent_timeout_seconds')?.setValue(120);
      expect(component.getConversationModeHint()).toContain('Human-First');
      expect(component.getConversationModeHint()).toContain('120');
    });
  });

  // ---- Working hours ----
  describe('Working hours', () => {
    beforeEach(() => {
      setup(null);
      fixture.detectChanges();
    });

    it('should detect disabled day', () => {
      expect(component.isDayEnabled('monday')).toBeFalse();
    });

    it('should enable day with default hours', () => {
      component.toggleDay('monday', true);
      expect(component.isDayEnabled('monday')).toBeTrue();
      const group = component.form.get(['working_hours', 'monday']);
      expect(group?.value).toEqual({ start: '09:00', end: '17:00' });
    });

    it('should disable day by clearing hours', () => {
      component.toggleDay('tuesday', true);
      expect(component.isDayEnabled('tuesday')).toBeTrue();

      component.toggleDay('tuesday', false);
      expect(component.isDayEnabled('tuesday')).toBeFalse();
    });
  });

  // ---- Handover keywords ----
  describe('Handover keywords', () => {
    beforeEach(() => {
      setup(null);
      fixture.detectChanges();
    });

    it('should add keyword', () => {
      const mockEvent = {
        value: 'help',
        chipInput: { clear: jasmine.createSpy('clear') },
      } as any;
      component.addKeyword(mockEvent);
      expect(component.handoverKeywords).toContain('help');
      expect(mockEvent.chipInput.clear).toHaveBeenCalled();
    });

    it('should not add duplicate keyword', () => {
      component.handoverKeywords = ['help'];
      const mockEvent = {
        value: 'help',
        chipInput: { clear: jasmine.createSpy('clear') },
      } as any;
      component.addKeyword(mockEvent);
      expect(component.handoverKeywords.length).toBe(1);
    });

    it('should not add empty keyword', () => {
      const mockEvent = {
        value: '  ',
        chipInput: { clear: jasmine.createSpy('clear') },
      } as any;
      component.addKeyword(mockEvent);
      expect(component.handoverKeywords.length).toBe(0);
    });

    it('should remove keyword', () => {
      component.handoverKeywords = ['help', 'agent', 'support'];
      component.removeKeyword('agent');
      expect(component.handoverKeywords).toEqual(['help', 'support']);
    });
  });

  // ---- Auto-setup Chatwoot ----
  describe('Auto-setup Chatwoot', () => {
    beforeEach(() => {
      setup(null);
      fixture.detectChanges();
    });

    it('should have autoSetupChatwoot enabled by default', () => {
      expect(component.autoSetupChatwoot()).toBeTrue();
    });

    it('should hide manual Chatwoot fields when auto-setup is on', () => {
      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('Auto-setup Chatwoot');
      expect(compiled.textContent).toContain('automatically');
      expect(compiled.querySelector('input[formControlName="chatwoot_account_id"]')).toBeNull();
    });

    it('should show manual Chatwoot fields when auto-setup is off', () => {
      component.autoSetupChatwoot.set(false);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.querySelector('input[formControlName="chatwoot_account_id"]')).toBeTruthy();
    });

    it('should include auto_setup_chatwoot=true in create payload', () => {
      component.form.patchValue({ slug: 'new-co', firm_name: 'New Co' });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.auto_setup_chatwoot).toBeTrue();
      req.flush(makeTenant({ id: 'new-id', slug: 'new-co' }));
    });

    it('should include auto_setup_chatwoot=false in create payload when unchecked', () => {
      component.autoSetupChatwoot.set(false);
      component.form.patchValue({ slug: 'new-co', firm_name: 'New Co' });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.auto_setup_chatwoot).toBeFalse();
      req.flush(makeTenant({ id: 'new-id', slug: 'new-co' }));
    });

  });

  describe('Auto-setup Chatwoot in edit mode', () => {
    beforeEach(() => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());
      fixture.detectChanges();
    });

    it('should not show auto-setup checkbox in edit mode', () => {
      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).not.toContain('Auto-setup Chatwoot');
    });
  });

  // ---- Security: write-only token fields ----
  describe('Security — write-only token fields', () => {
    it('should set token fields to empty string when loading tenant (write-only)', () => {
      setup('tenant-1');
      fixture.detectChanges();
      // Even if API somehow returned token values, the component should clear them
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      expect(component.form.get('viber_auth_token')?.value).toBe('');
      expect(component.form.get('telegram_bot_token')?.value).toBe('');
      expect(component.form.get('whatsapp_access_token')?.value).toBe('');
      expect(component.form.get('openai_api_key')?.value).toBe('');
      expect(component.form.get('chatwoot_api_token')?.value).toBe('');
    });

    it('should not include empty token fields in update payload', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      // Submit without changing token fields (they remain empty)
      component.form.patchValue({ firm_name: 'Updated' });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.body.viber_auth_token).toBeUndefined();
      expect(req.request.body.telegram_bot_token).toBeUndefined();
      expect(req.request.body.whatsapp_access_token).toBeUndefined();
      expect(req.request.body.openai_api_key).toBeUndefined();
      expect(req.request.body.chatwoot_api_token).toBeUndefined();
      req.flush(makeTenant());
    });

    it('should include token in payload only when user enters a new value', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      component.form.patchValue({ viber_auth_token: 'new-viber-token' });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.body.viber_auth_token).toBe('new-viber-token');
      req.flush(makeTenant());
    });

    it('should render token inputs as password type', () => {
      setup(null);
      // Disable auto-setup so chatwoot_api_token input is visible
      component.autoSetupChatwoot.set(false);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      const viberInput = compiled.querySelector('input[formControlName="viber_auth_token"]');
      const telegramInput = compiled.querySelector('input[formControlName="telegram_bot_token"]');
      const whatsappInput = compiled.querySelector('input[formControlName="whatsapp_access_token"]');
      const openaiInput = compiled.querySelector('input[formControlName="openai_api_key"]');
      const chatwootInput = compiled.querySelector('input[formControlName="chatwoot_api_token"]');

      expect(viberInput?.getAttribute('type')).toBe('password');
      expect(telegramInput?.getAttribute('type')).toBe('password');
      expect(whatsappInput?.getAttribute('type')).toBe('password');
      expect(openaiInput?.getAttribute('type')).toBe('password');
      expect(chatwootInput?.getAttribute('type')).toBe('password');
    });
  });

  // ---- AI Credit Limits ----
  describe('AI Credit Limits', () => {
    beforeEach(() => {
      setup(null);
      fixture.detectChanges();
    });

    it('should have default monthly_credit_limit null (unlimited)', () => {
      expect(component.form.get('monthly_credit_limit')?.value).toBeNull();
    });

    it('should have default auto_escalate_media true', () => {
      expect(component.form.get('auto_escalate_media')?.value).toBeTrue();
    });

    it('should have default bonus_credits 0', () => {
      expect(component.form.get('bonus_credits')?.value).toBe(0);
    });

    it('should include credit fields in create payload', () => {
      component.form.patchValue({
        slug: 'credit-co',
        firm_name: 'Credit Co',
        monthly_credit_limit: 500,
        per_conversation_message_limit: 10,
        auto_escalate_media: false,
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.monthly_credit_limit).toBe(500);
      expect(req.request.body.per_conversation_message_limit).toBe(10);
      expect(req.request.body.auto_escalate_media).toBeFalse();
      req.flush(makeTenant({ id: 'new-id', slug: 'credit-co' }));
    });

    it('should send null for empty monthly_credit_limit (unlimited)', () => {
      component.form.patchValue({
        slug: 'unlimited-co',
        firm_name: 'Unlimited Co',
        monthly_credit_limit: null,
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.monthly_credit_limit).toBeNull();
      req.flush(makeTenant({ id: 'new-id', slug: 'unlimited-co' }));
    });

    it('should show AI Credit Limits section in form', () => {
      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('AI Credit Limits');
    });

    it('should show auto escalate media checkbox', () => {
      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('Automatically forward images');
    });

    it('should have media_response_message form control', () => {
      expect(component.form.get('media_response_message')).toBeTruthy();
    });

    it('should show media_response_message textarea when auto_escalate_media is false', () => {
      component.form.get('auto_escalate_media')?.setValue(false);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('Media Response Message');
    });

    it('should hide media_response_message textarea when auto_escalate_media is true', () => {
      component.form.get('auto_escalate_media')?.setValue(true);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.querySelector('textarea[formControlName="media_response_message"]')).toBeNull();
    });

    it('should include media_response_message in create payload', () => {
      component.form.patchValue({
        slug: 'media-co',
        firm_name: 'Media Co',
        auto_escalate_media: false,
        media_response_message: 'Custom media message',
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.media_response_message).toBe('Custom media message');
      req.flush(makeTenant({ id: 'new-id', slug: 'media-co' }));
    });

    it('should send null for empty media_response_message', () => {
      component.form.patchValue({
        slug: 'media-co',
        firm_name: 'Media Co',
        media_response_message: '',
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.media_response_message).toBeNull();
      req.flush(makeTenant({ id: 'new-id', slug: 'media-co' }));
    });

    it('should have default media_storage_quota_mb of null (unlimited)', () => {
      expect(component.form.get('media_storage_quota_mb')?.value).toBeNull();
    });

    it('should validate media_storage_quota_mb min 10', () => {
      component.form.get('media_storage_quota_mb')?.setValue(5);
      expect(component.form.get('media_storage_quota_mb')?.hasError('min')).toBeTrue();
    });

    it('should validate media_storage_quota_mb max 10000', () => {
      component.form.get('media_storage_quota_mb')?.setValue(20000);
      expect(component.form.get('media_storage_quota_mb')?.hasError('max')).toBeTrue();
    });

    it('should accept valid media_storage_quota_mb', () => {
      component.form.get('media_storage_quota_mb')?.setValue(500);
      expect(component.form.get('media_storage_quota_mb')?.valid).toBeTrue();
    });

    it('should include media_storage_quota_mb in create payload', () => {
      component.form.patchValue({
        slug: 'storage-co',
        firm_name: 'Storage Co',
        media_storage_quota_mb: 250,
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.media_storage_quota_mb).toBe(250);
      req.flush(makeTenant({ id: 'new-id', slug: 'storage-co' }));
    });

    it('should send null for empty media_storage_quota_mb (unlimited)', () => {
      component.form.patchValue({
        slug: 'unlimited-co',
        firm_name: 'Unlimited Co',
        media_storage_quota_mb: null,
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.media_storage_quota_mb).toBeNull();
      req.flush(makeTenant({ id: 'new-id', slug: 'unlimited-co' }));
    });

    it('should show Media Storage Quota field in form', () => {
      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('Media Storage Quota');
    });
  });

  describe('AI Credit Limits in edit mode', () => {
    it('should load credit fields from tenant', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({
          monthly_credit_limit: 1000,
          per_conversation_message_limit: 20,
          bonus_credits: 50,
          credit_limit_message: 'Custom message',
          auto_escalate_media: false,
        })
      );

      expect(component.form.get('monthly_credit_limit')?.value).toBe(1000);
      expect(component.form.get('per_conversation_message_limit')?.value).toBe(20);
      expect(component.form.get('bonus_credits')?.value).toBe(50);
      expect(component.form.get('credit_limit_message')?.value).toBe('Custom message');
      expect(component.form.get('auto_escalate_media')?.value).toBeFalse();
    });

    it('should load media_response_message from tenant', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ media_response_message: 'Custom media msg' })
      );

      expect(component.form.get('media_response_message')?.value).toBe('Custom media msg');
    });

    it('should include credit fields in update payload', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      component.form.patchValue({
        monthly_credit_limit: 2000,
        bonus_credits: 100,
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.monthly_credit_limit).toBe(2000);
      expect(req.request.body.bonus_credits).toBe(100);
      req.flush(makeTenant());
    });

    it('should load media_storage_quota_mb from tenant', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ media_storage_quota_mb: 500 })
      );

      expect(component.form.get('media_storage_quota_mb')?.value).toBe(500);
    });

    it('should load null media_storage_quota_mb from tenant', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ media_storage_quota_mb: null })
      );

      expect(component.form.get('media_storage_quota_mb')?.value).toBeNull();
    });

    it('should include media_storage_quota_mb in update payload', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      component.form.patchValue({ media_storage_quota_mb: 1000 });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.body.media_storage_quota_mb).toBe(1000);
      req.flush(makeTenant());
    });

    it('should show bonus_credits field only in edit mode', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('Bonus Credits');
    });
  });

  // ---- Web Chat Widget ----
  describe('Web Chat Widget', () => {
    it('should show Web Chat Widget section in form', () => {
      setup(null);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('Web Chat Widget');
    });

    it('should have widget_color form control', () => {
      setup(null);
      fixture.detectChanges();

      expect(component.form.get('widget_color')).toBeTruthy();
    });

    it('should validate hex color format', () => {
      setup(null);
      fixture.detectChanges();

      component.form.get('widget_color')?.setValue('invalid');
      expect(component.form.get('widget_color')?.hasError('pattern')).toBeTrue();

      component.form.get('widget_color')?.setValue('#FF6B35');
      expect(component.form.get('widget_color')?.valid).toBeTrue();
    });

    it('should accept empty widget_color', () => {
      setup(null);
      fixture.detectChanges();

      component.form.get('widget_color')?.setValue('');
      expect(component.form.get('widget_color')?.valid).toBeTrue();
    });

    it('should include widget_color in create payload', () => {
      setup(null);
      fixture.detectChanges();

      component.form.patchValue({
        slug: 'widget-co',
        firm_name: 'Widget Co',
        widget_color: '#7C3AED',
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.widget_color).toBe('#7C3AED');
      req.flush(makeTenant({ id: 'new-id', slug: 'widget-co' }));
    });

    it('should send null for empty widget_color', () => {
      setup(null);
      fixture.detectChanges();

      component.form.patchValue({
        slug: 'no-color',
        firm_name: 'No Color Co',
        widget_color: '',
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.widget_color).toBeNull();
      req.flush(makeTenant({ id: 'new-id', slug: 'no-color' }));
    });

    it('should load widget_color in edit mode', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ widget_color: '#FF6B35' })
      );

      expect(component.form.get('widget_color')?.value).toBe('#FF6B35');
    });
  });

  // ---- Widget Bottom Offset ----
  describe('Widget Bottom Offset', () => {
    it('should have widget_bottom_offset form control with default null', () => {
      setup(null);
      fixture.detectChanges();

      const ctrl = component.form.get('widget_bottom_offset');
      expect(ctrl).toBeTruthy();
      expect(ctrl?.value).toBeNull();
    });

    it('should validate widget_bottom_offset min 0', () => {
      setup(null);
      fixture.detectChanges();

      const ctrl = component.form.get('widget_bottom_offset');
      ctrl?.setValue(-1);
      expect(ctrl?.hasError('min')).toBeTrue();

      ctrl?.setValue(0);
      expect(ctrl?.hasError('min')).toBeFalse();
    });

    it('should validate widget_bottom_offset max 500', () => {
      setup(null);
      fixture.detectChanges();

      const ctrl = component.form.get('widget_bottom_offset');
      ctrl?.setValue(501);
      expect(ctrl?.hasError('max')).toBeTrue();

      ctrl?.setValue(500);
      expect(ctrl?.hasError('max')).toBeFalse();
    });

    it('should include widget_bottom_offset in create payload', () => {
      setup(null);
      fixture.detectChanges();

      component.form.patchValue({
        slug: 'offset-co',
        firm_name: 'Offset Co',
        widget_bottom_offset: 70,
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.widget_bottom_offset).toBe(70);
      req.flush(makeTenant({ id: 'new-id', slug: 'offset-co' }));
    });

    it('should send null for empty widget_bottom_offset', () => {
      setup(null);
      fixture.detectChanges();

      component.form.patchValue({
        slug: 'no-offset',
        firm_name: 'No Offset Co',
        widget_bottom_offset: null,
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.widget_bottom_offset).toBeNull();
      req.flush(makeTenant({ id: 'new-id', slug: 'no-offset' }));
    });

    it('should load widget_bottom_offset in edit mode', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ widget_bottom_offset: 80 })
      );

      expect(component.form.get('widget_bottom_offset')?.value).toBe(80);
    });

    it('should load null widget_bottom_offset as null in edit mode', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ widget_bottom_offset: null })
      );

      expect(component.form.get('widget_bottom_offset')?.value).toBeNull();
    });
  });

  // ---- Web Chat Settings ----
  describe('Web Chat Settings', () => {
    it('should have web_agent_timeout_seconds form control with default 0', () => {
      setup(null);
      fixture.detectChanges();

      const ctrl = component.form.get('web_agent_timeout_seconds');
      expect(ctrl).toBeTruthy();
      expect(ctrl?.value).toBe(0);
    });

    it('should have web_escalation_message form control', () => {
      setup(null);
      fixture.detectChanges();

      expect(component.form.get('web_escalation_message')).toBeTruthy();
    });

    it('should validate web_agent_timeout_seconds range', () => {
      setup(null);
      fixture.detectChanges();

      const ctrl = component.form.get('web_agent_timeout_seconds');
      ctrl?.setValue(-1);
      expect(ctrl?.hasError('min')).toBeTrue();

      ctrl?.setValue(86401);
      expect(ctrl?.hasError('max')).toBeTrue();

      ctrl?.setValue(60);
      expect(ctrl?.valid).toBeTrue();
    });

    it('should include web settings in create payload', () => {
      setup(null);
      fixture.detectChanges();

      component.form.patchValue({
        slug: 'web-co',
        firm_name: 'Web Co',
        web_agent_timeout_seconds: 30,
        web_escalation_message: 'Leave your phone number',
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.web_agent_timeout_seconds).toBe(30);
      expect(req.request.body.web_escalation_message).toBe('Leave your phone number');
      req.flush(makeTenant({ id: 'new-id', slug: 'web-co' }));
    });

    it('should send null for empty web_escalation_message', () => {
      setup(null);
      fixture.detectChanges();

      component.form.patchValue({
        slug: 'web-co',
        firm_name: 'Web Co',
        web_escalation_message: '',
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.web_escalation_message).toBeNull();
      req.flush(makeTenant({ id: 'new-id', slug: 'web-co' }));
    });

    it('should load web settings in edit mode', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ web_agent_timeout_seconds: 45, web_escalation_message: 'Custom msg' })
      );

      expect(component.form.get('web_agent_timeout_seconds')?.value).toBe(45);
      expect(component.form.get('web_escalation_message')?.value).toBe('Custom msg');
    });

    it('should return correct web mode hint', () => {
      setup(null);
      fixture.detectChanges();

      component.form.get('web_agent_timeout_seconds')?.setValue(0);
      expect(component.getWebModeHint()).toContain('AI responds immediately');

      component.form.get('web_agent_timeout_seconds')?.setValue(30);
      expect(component.getWebModeHint()).toContain('30 seconds');
    });
  });

  // ---- WhatsApp fields ----
  describe('WhatsApp fields', () => {
    it('should have whatsapp form controls', () => {
      setup(null);
      fixture.detectChanges();

      expect(component.form.get('whatsapp_phone_number_id')).toBeTruthy();
      expect(component.form.get('whatsapp_access_token')).toBeTruthy();
    });

    it('should have empty whatsapp fields initially', () => {
      setup(null);
      fixture.detectChanges();

      expect(component.form.get('whatsapp_phone_number_id')?.value).toBe('');
      expect(component.form.get('whatsapp_access_token')?.value).toBe('');
    });

    it('should show WhatsApp Phone Number ID label in form', () => {
      setup(null);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('WhatsApp Phone Number ID');
    });

    it('should include whatsapp fields in create payload', () => {
      setup(null);
      fixture.detectChanges();

      component.form.patchValue({
        slug: 'wa-co',
        firm_name: 'WA Co',
        whatsapp_phone_number_id: '123456789',
        whatsapp_access_token: 'wa-token-abc',
      });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants');
      expect(req.request.body.whatsapp_phone_number_id).toBe('123456789');
      expect(req.request.body.whatsapp_access_token).toBe('wa-token-abc');
      req.flush(makeTenant({ id: 'new-id', slug: 'wa-co' }));
    });

    it('should load whatsapp_phone_number_id in edit mode', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ whatsapp_phone_number_id: '987654321' })
      );

      expect(component.form.get('whatsapp_phone_number_id')?.value).toBe('987654321');
    });

    it('should set hasExistingWhatsAppToken when tenant has token', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ has_whatsapp_token: true })
      );

      expect(component.hasExistingWhatsAppToken()).toBeTrue();
      expect(component.form.get('whatsapp_access_token')?.value).toBe('');
    });

    it('should not set hasExistingWhatsAppToken when tenant has no token', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ has_whatsapp_token: false })
      );

      expect(component.hasExistingWhatsAppToken()).toBeFalse();
    });

    it('should not include empty whatsapp_phone_number_id in update payload', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(
        makeTenant({ whatsapp_phone_number_id: '123' })
      );

      // Clear the phone number ID
      component.form.patchValue({ whatsapp_phone_number_id: '' });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.body.whatsapp_phone_number_id).toBeUndefined();
      req.flush(makeTenant());
    });

    it('should include whatsapp_access_token in update payload when user enters new value', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());

      component.form.patchValue({ whatsapp_access_token: 'new-wa-token' });
      component.onSubmit();

      const req = httpTesting.expectOne('/api/tenants/tenant-1');
      expect(req.request.body.whatsapp_access_token).toBe('new-wa-token');
      req.flush(makeTenant());
    });

    it('should render WhatsApp Phone Number ID as text input (not password)', () => {
      setup(null);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      const phoneInput = compiled.querySelector('input[formControlName="whatsapp_phone_number_id"]');
      expect(phoneInput?.getAttribute('type')).not.toBe('password');
    });
  });

  // ---- Data Sources card ----
  describe('Data Sources card', () => {
    it('should show "added after creation" hint in create mode', () => {
      setup(null);
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('Data Sources');
      expect(compiled.textContent).toContain('added after the tenant is created');
    });

    it('should show Manage Connectors link in edit mode', () => {
      setup('tenant-1');
      fixture.detectChanges();
      httpTesting.expectOne('/api/tenants/tenant-1').flush(makeTenant());
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      expect(compiled.textContent).toContain('Data Sources');
      expect(compiled.textContent).toContain('Manage Connectors');
    });
  });
});
