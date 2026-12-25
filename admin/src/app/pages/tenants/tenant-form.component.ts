import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TitleCasePipe } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDividerModule } from '@angular/material/divider';
import { NavbarComponent } from '../../shared/components/navbar.component';
import { TenantService } from '../../core/services/tenant.service';
import { DayOfWeek, SupportedModel } from '../../core/models/tenant.model';
import { COMMA, ENTER } from '@angular/cdk/keycodes';
import { MatChipInputEvent } from '@angular/material/chips';

const DAYS: DayOfWeek[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

@Component({
  selector: 'app-tenant-form',
  standalone: true,
  imports: [
    RouterLink,
    TitleCasePipe,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatCheckboxModule,
    MatChipsModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatDividerModule,
    NavbarComponent,
  ],
  template: `
    <app-navbar />
    <div class="page-container">
      <h1>{{ isEdit() ? 'Edit Tenant' : 'Create Tenant' }}</h1>

      @if (formLoading()) {
        <div class="center"><mat-spinner diameter="40"></mat-spinner></div>
      } @else {
        <form [formGroup]="form" (ngSubmit)="onSubmit()">
          <!-- Basic Info -->
          <mat-card>
            <mat-card-header><mat-card-title>Basic Information</mat-card-title></mat-card-header>
            <mat-card-content>
              <div class="form-row">
                <mat-form-field appearance="outline">
                  <mat-label>Slug</mat-label>
                  <input matInput formControlName="slug" placeholder="my-company">
                  @if (form.get('slug')?.hasError('required')) {
                    <mat-error>Slug is required</mat-error>
                  }
                  @if (form.get('slug')?.hasError('pattern')) {
                    <mat-error>Only lowercase letters, numbers, and hyphens</mat-error>
                  }
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Firm Name</mat-label>
                  <input matInput formControlName="firm_name" placeholder="My Company">
                  @if (form.get('firm_name')?.hasError('required')) {
                    <mat-error>Firm name is required</mat-error>
                  }
                </mat-form-field>
              </div>

              @if (isEdit()) {
                <mat-form-field appearance="outline">
                  <mat-label>Status</mat-label>
                  <mat-select formControlName="status">
                    <mat-option value="active">Active</mat-option>
                    <mat-option value="inactive">Inactive</mat-option>
                    <mat-option value="suspended">Suspended</mat-option>
                  </mat-select>
                </mat-form-field>
              }
            </mat-card-content>
          </mat-card>

          <!-- Platform Tokens -->
          <mat-card>
            <mat-card-header><mat-card-title>Platform Tokens</mat-card-title></mat-card-header>
            <mat-card-content>
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Viber Auth Token</mat-label>
                <input matInput formControlName="viber_auth_token" type="password" autocomplete="new-password">
              </mat-form-field>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Telegram Bot Token</mat-label>
                <input matInput formControlName="telegram_bot_token" type="password" autocomplete="new-password">
              </mat-form-field>

              <mat-divider style="margin: 8px 0 24px;"></mat-divider>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>WhatsApp Phone Number ID</mat-label>
                <input matInput formControlName="whatsapp_phone_number_id"
                       placeholder="e.g. 123456789012345">
                <mat-hint>From Meta Developer Dashboard (not a secret)</mat-hint>
              </mat-form-field>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>WhatsApp Access Token</mat-label>
                <input matInput formControlName="whatsapp_access_token" type="password" autocomplete="new-password"
                       [placeholder]="hasExistingWhatsAppToken() ? 'Token is configured (leave empty to keep)' : 'Permanent access token from Meta'">
                @if (hasExistingWhatsAppToken() && !form.get('whatsapp_access_token')?.value) {
                  <mat-hint>A token is already configured. Enter a new value to replace it.</mat-hint>
                }
              </mat-form-field>
            </mat-card-content>
          </mat-card>

          <!-- AI Configuration -->
          <mat-card>
            <mat-card-header><mat-card-title>AI Configuration</mat-card-title></mat-card-header>
            <mat-card-content>
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>System Prompt</mat-label>
                <textarea matInput formControlName="system_prompt" rows="6"
                          placeholder="You are a helpful assistant for..."></textarea>
              </mat-form-field>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>OpenAI API Key</mat-label>
                <input matInput formControlName="openai_api_key" type="password" autocomplete="new-password"
                       [placeholder]="hasExistingApiKey() ? 'API key is configured (leave empty to keep)' : 'sk-...'">
                @if (hasExistingApiKey() && !form.get('openai_api_key')?.value) {
                  <mat-hint>A key is already configured. Enter a new value to replace it.</mat-hint>
                }
              </mat-form-field>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>OpenAI Model</mat-label>
                <mat-select formControlName="openai_model">
                  <mat-option [value]="''">— Use system default —</mat-option>
                  @for (model of supportedModels(); track model.id) {
                    <mat-option [value]="model.id">
                      {{ model.id }} ({{ model.multiplier }}x credits){{ model.is_default ? ' ★' : '' }}
                    </mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </mat-card-content>
          </mat-card>

          <!-- Data Sources -->
          <mat-card>
            <mat-card-header><mat-card-title>Data Sources</mat-card-title></mat-card-header>
            <mat-card-content>
              @if (isEdit()) {
                <p>Data sources (connectors) are managed separately.</p>
                <a mat-raised-button [routerLink]="['/tenants', tenantId, 'connectors']">
                  <mat-icon>storage</mat-icon> Manage Connectors
                </a>
              } @else {
                <p class="hint">Data sources can be added after the tenant is created.</p>
              }
            </mat-card-content>
          </mat-card>

          <!-- CRM -->
          <mat-card>
            <mat-card-header><mat-card-title>Chatwoot CRM</mat-card-title></mat-card-header>
            <mat-card-content>
              @if (!isEdit()) {
                <mat-checkbox [checked]="autoSetupChatwoot()"
                              (change)="autoSetupChatwoot.set($event.checked)">
                  Auto-setup Chatwoot account
                </mat-checkbox>
                <p class="hint" style="margin: 8px 0 16px;">
                  {{ autoSetupChatwoot() ? 'A Chatwoot account, inbox and webhook will be created automatically.' : 'Enter Chatwoot credentials manually below.' }}
                </p>
              }
              @if (isEdit() || !autoSetupChatwoot()) {
                <div class="form-row">
                  <mat-form-field appearance="outline">
                    <mat-label>Account ID</mat-label>
                    <input matInput formControlName="chatwoot_account_id" type="number">
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>Inbox ID</mat-label>
                    <input matInput formControlName="chatwoot_inbox_id" type="number">
                  </mat-form-field>
                </div>
                <mat-form-field appearance="outline" class="full-width">
                  <mat-label>API Token</mat-label>
                  <input matInput formControlName="chatwoot_api_token" type="password" autocomplete="new-password">
                </mat-form-field>
              }
            </mat-card-content>
          </mat-card>

          <!-- Conversation Mode -->
          <mat-card>
            <mat-card-header><mat-card-title>Conversation Mode</mat-card-title></mat-card-header>
            <mat-card-content>
              <mat-form-field appearance="outline">
                <mat-label>Agent Timeout (seconds)</mat-label>
                <input matInput formControlName="agent_timeout_seconds" type="number">
                @if (form.get('agent_timeout_seconds')?.hasError('min')) {
                  <mat-error>Minimum 0 seconds</mat-error>
                }
                @if (form.get('agent_timeout_seconds')?.hasError('max')) {
                  <mat-error>Maximum 3600 seconds</mat-error>
                }
                <mat-hint>{{ getConversationModeHint() }}</mat-hint>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Session Timeout (hours)</mat-label>
                <input matInput formControlName="session_timeout_hours" type="number">
                @if (form.get('session_timeout_hours')?.hasError('min')) {
                  <mat-error>Minimum 1 hour</mat-error>
                }
                @if (form.get('session_timeout_hours')?.hasError('max')) {
                  <mat-error>Maximum 168 hours (7 days)</mat-error>
                }
                <mat-hint>Session auto-resets after this many hours of inactivity</mat-hint>
              </mat-form-field>
            </mat-card-content>
          </mat-card>

          <!-- Working Hours -->
          <mat-card>
            <mat-card-header><mat-card-title>Working Hours</mat-card-title></mat-card-header>
            <mat-card-content>
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Timezone</mat-label>
                <input matInput formControlName="timezone" placeholder="Europe/Belgrade">
              </mat-form-field>

              <div formGroupName="working_hours">
                @for (day of days; track day) {
                  <div class="day-row" [formGroupName]="day">
                    <mat-checkbox [checked]="isDayEnabled(day)" (change)="toggleDay(day, $event.checked)">
                      {{ day | titlecase }}
                    </mat-checkbox>
                    @if (isDayEnabled(day)) {
                      <mat-form-field appearance="outline" class="time-field">
                        <mat-label>Start</mat-label>
                        <input matInput formControlName="start" placeholder="09:00">
                      </mat-form-field>
                      <mat-form-field appearance="outline" class="time-field">
                        <mat-label>End</mat-label>
                        <input matInput formControlName="end" placeholder="17:00">
                      </mat-form-field>
                    }
                  </div>
                }
              </div>
            </mat-card-content>
          </mat-card>

          <!-- AI Credit Limits -->
          <mat-card>
            <mat-card-header><mat-card-title>AI Credit Limits</mat-card-title></mat-card-header>
            <mat-card-content>
              <div class="form-row">
                <mat-form-field appearance="outline">
                  <mat-label>Monthly Credit Limit</mat-label>
                  <input matInput formControlName="monthly_credit_limit" type="number">
                  <mat-hint>Leave empty for unlimited</mat-hint>
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Per-Conversation Message Limit</mat-label>
                  <input matInput formControlName="per_conversation_message_limit" type="number">
                  <mat-hint>Leave empty for unlimited</mat-hint>
                </mat-form-field>
              </div>

              @if (isEdit()) {
                <mat-form-field appearance="outline">
                  <mat-label>Bonus Credits</mat-label>
                  <input matInput formControlName="bonus_credits" type="number">
                  <mat-hint>Extra credits added on top of monthly limit (resets monthly)</mat-hint>
                </mat-form-field>
              }

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Credit Limit Message</mat-label>
                <input matInput formControlName="credit_limit_message"
                       placeholder="Custom message when credit limit is reached">
                <mat-hint>Leave empty for default message</mat-hint>
              </mat-form-field>

              <mat-checkbox formControlName="auto_escalate_media">
                Automatically forward images and files to agent (without AI analysis)
              </mat-checkbox>

              @if (!form.get('auto_escalate_media')?.value) {
                <mat-form-field appearance="outline" class="full-width" style="margin-top: 16px;">
                  <mat-label>Media Response Message</mat-label>
                  <textarea matInput formControlName="media_response_message" rows="3"
                            maxlength="1000"
                            placeholder="Nažalost, trenutno ne podržavamo analizu slika i dokumenata..."></textarea>
                  <mat-hint>Custom message when user sends an image/file. Leave empty for default.</mat-hint>
                </mat-form-field>
              }

              <mat-form-field appearance="outline" style="margin-top: 16px;">
                <mat-label>Media Storage Quota (MB)</mat-label>
                <input matInput formControlName="media_storage_quota_mb" type="number">
                @if (form.get('media_storage_quota_mb')?.hasError('min')) {
                  <mat-error>Minimum 10 MB</mat-error>
                }
                @if (form.get('media_storage_quota_mb')?.hasError('max')) {
                  <mat-error>Maximum 10000 MB</mat-error>
                }
                <mat-hint>Max storage for media files per tenant. Leave empty for unlimited.</mat-hint>
              </mat-form-field>
            </mat-card-content>
          </mat-card>

          <!-- Web Chat Widget -->
          <mat-card>
            <mat-card-header><mat-card-title>Web Chat Widget</mat-card-title></mat-card-header>
            <mat-card-content>
              <div class="color-picker-row">
                <mat-form-field appearance="outline">
                  <mat-label>Widget Color</mat-label>
                  <input matInput formControlName="widget_color" placeholder="#7C3AED"
                         maxlength="7">
                  @if (form.get('widget_color')?.hasError('pattern')) {
                    <mat-error>Must be a valid hex color (e.g., #FF6B35)</mat-error>
                  }
                  <mat-hint>Hex color for the chat widget. Leave empty for default.</mat-hint>
                </mat-form-field>
                @if (form.get('widget_color')?.value) {
                  <span class="color-swatch"
                        [style.background]="form.get('widget_color')?.value"></span>
                }
              </div>

              <mat-form-field appearance="outline">
                <mat-label>Widget Bottom Offset (px)</mat-label>
                <input matInput formControlName="widget_bottom_offset" type="number">
                @if (form.get('widget_bottom_offset')?.hasError('min')) {
                  <mat-error>Minimum 0 pixels</mat-error>
                }
                @if (form.get('widget_bottom_offset')?.hasError('max')) {
                  <mat-error>Maximum 500 pixels</mat-error>
                }
                <mat-hint>Distance from bottom of screen in pixels. Leave empty for default (24px desktop, 16px mobile).</mat-hint>
              </mat-form-field>

              <mat-divider style="margin: 16px 0 24px;"></mat-divider>

              <div class="form-row">
                <mat-form-field appearance="outline">
                  <mat-label>Web Chat Timeout (seconds)</mat-label>
                  <input matInput formControlName="web_agent_timeout_seconds" type="number">
                  @if (form.get('web_agent_timeout_seconds')?.hasError('min')) {
                    <mat-error>Minimum 0 seconds</mat-error>
                  }
                  @if (form.get('web_agent_timeout_seconds')?.hasError('max')) {
                    <mat-error>Maximum 86400 seconds</mat-error>
                  }
                  <mat-hint>{{ getWebModeHint() }}</mat-hint>
                </mat-form-field>
              </div>

              <mat-form-field appearance="outline" class="full-width" style="margin-top: 16px;">
                <mat-label>Web Escalation Message</mat-label>
                <textarea matInput formControlName="web_escalation_message" rows="3"
                          maxlength="500"
                          placeholder="Ostavite nam broj telefona ili email..."></textarea>
                <mat-hint>Custom message when web user requests an agent. Leave empty for default.</mat-hint>
              </mat-form-field>
            </mat-card-content>
          </mat-card>

          <!-- Handover Keywords -->
          <mat-card>
            <mat-card-header><mat-card-title>Handover Keywords</mat-card-title></mat-card-header>
            <mat-card-content>
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Keywords (press Enter to add)</mat-label>
                <mat-chip-grid #chipGrid>
                  @for (keyword of handoverKeywords; track keyword) {
                    <mat-chip-row (removed)="removeKeyword(keyword)">
                      {{ keyword }}
                      <button matChipRemove><mat-icon>cancel</mat-icon></button>
                    </mat-chip-row>
                  }
                </mat-chip-grid>
                <input matInput
                       [matChipInputFor]="chipGrid"
                       [matChipInputSeparatorKeyCodes]="separatorKeyCodes"
                       (matChipInputTokenEnd)="addKeyword($event)">
              </mat-form-field>
            </mat-card-content>
          </mat-card>

          <!-- Actions -->
          <div class="actions">
            <button mat-button routerLink="/tenants">Cancel</button>
            <button mat-raised-button color="primary" type="submit"
                    [disabled]="form.invalid || saving()">
              @if (saving()) {
                <mat-spinner diameter="20"></mat-spinner>
              } @else {
                {{ isEdit() ? 'Update' : 'Create' }}
              }
            </button>
          </div>
        </form>
      }
    </div>
  `,
  styles: [`
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    mat-card { margin-bottom: 16px; }
    mat-card-content { padding-bottom: 35px !important; }
    mat-card-content mat-form-field { margin-bottom: 35px; }
    .full-width { width: 100%; }
    .day-row {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 8px;
    }
    .day-row mat-checkbox { min-width: 120px; }
    .time-field { width: 120px; }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin: 16px 0;
    }
    .center { display: flex; justify-content: center; padding: 32px; }
    .hint { color: #999; font-style: italic; font-size: 13px; }
    .color-picker-row {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .color-swatch {
      display: inline-block;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: 2px solid #e0e0e0;
      flex-shrink: 0;
    }
  `],
})
export class TenantFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private tenantService = inject(TenantService);
  private snackBar = inject(MatSnackBar);

  isEdit = signal(false);
  formLoading = signal(false);
  saving = signal(false);
  hasExistingApiKey = signal(false);
  hasExistingWhatsAppToken = signal(false);
  autoSetupChatwoot = signal(true);
  supportedModels = signal<SupportedModel[]>([]);
  tenantId = '';
  handoverKeywords: string[] = [];
  separatorKeyCodes = [ENTER, COMMA];
  days = DAYS;

  form: FormGroup = this.fb.group({
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
    firm_name: ['', Validators.required],
    status: ['active'],
    viber_auth_token: [''],
    telegram_bot_token: [''],
    whatsapp_phone_number_id: [''],
    whatsapp_access_token: [''],
    system_prompt: [''],
    openai_api_key: [''],
    openai_model: [''],
    chatwoot_account_id: [null],
    chatwoot_inbox_id: [null],
    chatwoot_api_token: [''],
    agent_timeout_seconds: [180, [Validators.min(0), Validators.max(3600)]],
    session_timeout_hours: [24, [Validators.min(1), Validators.max(168)]],
    monthly_credit_limit: [null],
    per_conversation_message_limit: [null],
    bonus_credits: [0],
    credit_limit_message: [''],
    auto_escalate_media: [true],
    media_response_message: [''],
    media_storage_quota_mb: [null, [Validators.min(10), Validators.max(10000)]],
    widget_color: ['', [Validators.pattern(/^#[0-9A-Fa-f]{6}$/)]],
    widget_bottom_offset: [null, [Validators.min(0), Validators.max(500)]],
    web_agent_timeout_seconds: [0, [Validators.min(0), Validators.max(86400)]],
    web_escalation_message: [''],
    timezone: ['Europe/Belgrade'],
    working_hours: this.fb.group(
      DAYS.reduce((acc, day) => {
        acc[day] = this.fb.group({ start: [''], end: [''] });
        return acc;
      }, {} as Record<string, FormGroup>)
    ),
  });

  getConversationModeHint(): string {
    const value = this.form.get('agent_timeout_seconds')?.value;
    if (value === 0) {
      return 'AI-First Mode: AI responds immediately. Escalates to human when needed.';
    }
    return `Human-First Mode: Waits ${value} seconds for human agent, then AI responds.`;
  }

  getWebModeHint(): string {
    const value = this.form.get('web_agent_timeout_seconds')?.value;
    if (value === 0) {
      return 'AI responds immediately on web (recommended). Escalates to human when needed.';
    }
    return `Web waits ${value} seconds for human agent, then AI responds.`;
  }

  ngOnInit(): void {
    this.tenantService.getSupportedModels().subscribe({
      next: (res) => this.supportedModels.set(res.models),
    });

    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.isEdit.set(true);
      this.tenantId = id;
      this.loadTenant(id);
    }
  }

  isDayEnabled(day: DayOfWeek): boolean {
    const group = this.form.get(['working_hours', day]) as FormGroup;
    return !!(group.get('start')?.value || group.get('end')?.value);
  }

  toggleDay(day: DayOfWeek, enabled: boolean): void {
    const group = this.form.get(['working_hours', day]) as FormGroup;
    if (enabled) {
      group.patchValue({ start: '09:00', end: '17:00' });
    } else {
      group.patchValue({ start: '', end: '' });
    }
  }

  addKeyword(event: MatChipInputEvent): void {
    const value = (event.value || '').trim();
    if (value && !this.handoverKeywords.includes(value)) {
      this.handoverKeywords.push(value);
    }
    event.chipInput.clear();
  }

  removeKeyword(keyword: string): void {
    this.handoverKeywords = this.handoverKeywords.filter(k => k !== keyword);
  }

  onSubmit(): void {
    if (this.form.invalid) return;

    this.saving.set(true);
    const raw = this.form.getRawValue();

    // Build working_hours — only include days with values
    const workingHours: Record<string, { start: string; end: string }> = {};
    for (const day of DAYS) {
      if (raw.working_hours[day].start && raw.working_hours[day].end) {
        workingHours[day] = raw.working_hours[day];
      }
    }

    const payload: Record<string, unknown> = {
      slug: raw.slug,
      firm_name: raw.firm_name,
      system_prompt: raw.system_prompt || undefined,
      openai_api_key: raw.openai_api_key || undefined,
      openai_model: raw.openai_model || undefined,
      viber_auth_token: raw.viber_auth_token || undefined,
      telegram_bot_token: raw.telegram_bot_token || undefined,
      whatsapp_phone_number_id: raw.whatsapp_phone_number_id || undefined,
      whatsapp_access_token: raw.whatsapp_access_token || undefined,
      chatwoot_account_id: raw.chatwoot_account_id || undefined,
      chatwoot_inbox_id: raw.chatwoot_inbox_id || undefined,
      chatwoot_api_token: raw.chatwoot_api_token || undefined,
      agent_timeout_seconds: raw.agent_timeout_seconds ?? undefined,
      session_timeout_hours: raw.session_timeout_hours ?? undefined,
      monthly_credit_limit: raw.monthly_credit_limit !== null && raw.monthly_credit_limit !== '' ? Number(raw.monthly_credit_limit) : null,
      per_conversation_message_limit: raw.per_conversation_message_limit !== null && raw.per_conversation_message_limit !== '' ? Number(raw.per_conversation_message_limit) : null,
      bonus_credits: raw.bonus_credits ?? 0,
      credit_limit_message: raw.credit_limit_message || null,
      auto_escalate_media: raw.auto_escalate_media,
      media_response_message: raw.media_response_message || null,
      media_storage_quota_mb: raw.media_storage_quota_mb !== null && raw.media_storage_quota_mb !== '' ? Number(raw.media_storage_quota_mb) : null,
      widget_color: raw.widget_color || null,
      widget_bottom_offset: raw.widget_bottom_offset !== null && raw.widget_bottom_offset !== '' ? Number(raw.widget_bottom_offset) : null,
      web_agent_timeout_seconds: raw.web_agent_timeout_seconds ?? 0,
      web_escalation_message: raw.web_escalation_message || null,
      timezone: raw.timezone || undefined,
      working_hours: Object.keys(workingHours).length ? workingHours : undefined,
      handover_keywords: this.handoverKeywords.length ? this.handoverKeywords : undefined,
    };

    // Remove undefined values
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);

    // Add auto_setup_chatwoot flag in create mode
    if (!this.isEdit()) {
      payload['auto_setup_chatwoot'] = this.autoSetupChatwoot();
    }

    if (this.isEdit()) {
      if (raw.status) payload['status'] = raw.status;
      this.tenantService.updateTenant(this.tenantId, payload).subscribe({
        next: () => {
          this.saving.set(false);
          this.snackBar.open('Tenant updated successfully', 'OK', { duration: 3000 });
          this.router.navigate(['/tenants', this.tenantId]);
        },
        error: (err) => {
          this.saving.set(false);
          this.snackBar.open(err.error?.error || 'Failed to update tenant', 'OK', { duration: 5000 });
        },
      });
    } else {
      this.tenantService.createTenant(payload as any).subscribe({
        next: (tenant) => {
          this.saving.set(false);
          this.snackBar.open('Tenant created successfully', 'OK', { duration: 3000 });
          this.router.navigate(['/tenants', tenant.id]);
        },
        error: (err) => {
          this.saving.set(false);
          this.snackBar.open(err.error?.error || 'Failed to create tenant', 'OK', { duration: 5000 });
        },
      });
    }
  }

  private loadTenant(id: string): void {
    this.formLoading.set(true);
    this.tenantService.getTenant(id).subscribe({
      next: (t) => {
        this.hasExistingApiKey.set(!!t.has_openai_api_key);
        this.hasExistingWhatsAppToken.set(!!t.has_whatsapp_token);
        this.form.patchValue({
          slug: t.slug,
          firm_name: t.firm_name,
          status: t.status,
          viber_auth_token: '',
          telegram_bot_token: '',
          whatsapp_phone_number_id: t.whatsapp_phone_number_id || '',
          whatsapp_access_token: '',
          system_prompt: t.system_prompt || '',
          openai_api_key: '',
          openai_model: t.openai_model || '',
          chatwoot_account_id: t.chatwoot_account_id,
          chatwoot_inbox_id: t.chatwoot_inbox_id,
          chatwoot_api_token: '',
          agent_timeout_seconds: t.agent_timeout_seconds ?? 180,
          session_timeout_hours: t.session_timeout_hours ?? 24,
          monthly_credit_limit: t.monthly_credit_limit,
          per_conversation_message_limit: t.per_conversation_message_limit,
          bonus_credits: t.bonus_credits ?? 0,
          credit_limit_message: t.credit_limit_message || '',
          auto_escalate_media: t.auto_escalate_media ?? true,
          media_response_message: t.media_response_message || '',
          media_storage_quota_mb: t.media_storage_quota_mb ?? null,
          widget_color: t.widget_color || '',
          widget_bottom_offset: t.widget_bottom_offset ?? null,
          web_agent_timeout_seconds: t.web_agent_timeout_seconds ?? 0,
          web_escalation_message: t.web_escalation_message || '',
          timezone: t.timezone || 'Europe/Belgrade',
        });

        // Patch working hours
        if (t.working_hours) {
          for (const day of DAYS) {
            const schedule = t.working_hours[day];
            if (schedule) {
              (this.form.get(['working_hours', day]) as FormGroup).patchValue(schedule);
            }
          }
        }

        this.handoverKeywords = t.handover_keywords || [];
        this.formLoading.set(false);
      },
      error: () => {
        this.snackBar.open('Failed to load tenant', 'OK', { duration: 3000 });
        this.router.navigate(['/tenants']);
      },
    });
  }
}
