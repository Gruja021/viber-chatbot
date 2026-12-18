import { pool } from '../../config/database';
import { Tenant, CreateTenantInput, UpdateTenantInput, ChatwootSetupStatus } from './tenant.model';
import { encrypt, decrypt } from '../../utils/crypto';
import { logger } from '../../config/logger';

/** Encrypt a token value (returns Buffer for DB storage), or null if empty. */
function encryptToken(value: string | null | undefined): Buffer | null {
  if (!value) return null;
  return encrypt(value);
}

/** Decrypt a token from DB (Buffer) back to string, or null. */
function decryptToken(value: Buffer | null | undefined): string | null {
  if (!value) return null;
  try {
    return decrypt(value);
  } catch (err) {
    logger.warn({ err }, 'Failed to decrypt token — may be plaintext legacy value');
    // Fallback: if it's a string (legacy plaintext), return as-is
    if (typeof value === 'string') return value;
    return value.toString('utf8');
  }
}

/** Decrypt sensitive token fields on a tenant row from DB. */
function decryptTenantTokens(tenant: Tenant): Tenant {
  return {
    ...tenant,
    viber_auth_token: decryptToken(tenant.viber_auth_token as any),
    telegram_bot_token: decryptToken(tenant.telegram_bot_token as any),
    whatsapp_access_token: decryptToken(tenant.whatsapp_access_token as any),
    openai_api_key: decryptToken(tenant.openai_api_key as any),
    chatwoot_api_token: decryptToken(tenant.chatwoot_api_token as any),
  };
}

export const tenantRepository = {
  async findAll(): Promise<Tenant[]> {
    const { rows } = await pool.query<Tenant>(
      'SELECT * FROM tenants ORDER BY created_at DESC'
    );
    return rows.map(decryptTenantTokens);
  },

  async findById(id: string): Promise<Tenant | null> {
    const { rows } = await pool.query<Tenant>(
      'SELECT * FROM tenants WHERE id = $1',
      [id]
    );
    return rows[0] ? decryptTenantTokens(rows[0]) : null;
  },

  async findBySlug(slug: string): Promise<Tenant | null> {
    const { rows } = await pool.query<Tenant>(
      'SELECT * FROM tenants WHERE slug = $1 AND status = $2',
      [slug, 'active']
    );
    return rows[0] ? decryptTenantTokens(rows[0]) : null;
  },

  async create(input: CreateTenantInput): Promise<Tenant> {
    const encryptedCreds = input.database_credentials
      ? encrypt(input.database_credentials)
      : null;

    const { rows } = await pool.query<Tenant>(
      `INSERT INTO tenants (slug, firm_name, viber_auth_token, telegram_bot_token,
        whatsapp_phone_number_id, whatsapp_access_token, database_type,
        database_credentials, system_prompt, openai_api_key, openai_model, chatwoot_account_id,
        chatwoot_inbox_id, chatwoot_api_token, timezone, working_hours, handover_keywords,
        agent_timeout_seconds, session_timeout_hours,
        monthly_credit_limit, per_conversation_message_limit, bonus_credits, credit_limit_message, auto_escalate_media, media_response_message, media_storage_quota_mb, widget_color,
        widget_bottom_offset, web_agent_timeout_seconds, web_escalation_message)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30)
       RETURNING *`,
      [
        input.slug,
        input.firm_name,
        encryptToken(input.viber_auth_token),
        encryptToken(input.telegram_bot_token),
        input.whatsapp_phone_number_id || null,
        encryptToken(input.whatsapp_access_token),
        input.database_type || null,
        encryptedCreds,
        input.system_prompt || 'You are a helpful customer support assistant.',
        encryptToken(input.openai_api_key),
        input.openai_model || null,
        input.chatwoot_account_id || null,
        input.chatwoot_inbox_id || null,
        encryptToken(input.chatwoot_api_token),
        input.timezone || 'Europe/Belgrade',
        JSON.stringify(input.working_hours || {}),
        input.handover_keywords || ['zelim da pricam sa covekom', 'hocu operatera', 'agent', 'covek', 'operater'],
        input.agent_timeout_seconds ?? 180,
        input.session_timeout_hours ?? 24,
        input.monthly_credit_limit ?? null,
        input.per_conversation_message_limit ?? null,
        input.bonus_credits ?? 0,
        input.credit_limit_message ?? null,
        input.auto_escalate_media ?? true,
        input.media_response_message ?? null,
        input.media_storage_quota_mb ?? 100,
        input.widget_color || null,
        input.widget_bottom_offset ?? null,
        input.web_agent_timeout_seconds ?? 0,
        input.web_escalation_message ?? null,
      ]
    );
    return decryptTenantTokens(rows[0]);
  },

  async update(id: string, input: UpdateTenantInput): Promise<Tenant | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (input.slug !== undefined) {
      fields.push(`slug = $${idx++}`);
      values.push(input.slug);
    }
    if (input.firm_name !== undefined) {
      fields.push(`firm_name = $${idx++}`);
      values.push(input.firm_name);
    }
    if (input.viber_auth_token !== undefined) {
      fields.push(`viber_auth_token = $${idx++}`);
      values.push(encryptToken(input.viber_auth_token));
    }
    if (input.telegram_bot_token !== undefined) {
      fields.push(`telegram_bot_token = $${idx++}`);
      values.push(encryptToken(input.telegram_bot_token));
    }
    if (input.whatsapp_phone_number_id !== undefined) {
      fields.push(`whatsapp_phone_number_id = $${idx++}`);
      values.push(input.whatsapp_phone_number_id || null);
    }
    if (input.whatsapp_access_token !== undefined) {
      fields.push(`whatsapp_access_token = $${idx++}`);
      values.push(encryptToken(input.whatsapp_access_token));
    }
    if (input.database_type !== undefined) {
      fields.push(`database_type = $${idx++}`);
      values.push(input.database_type);
    }
    if (input.database_credentials !== undefined) {
      fields.push(`database_credentials = $${idx++}`);
      values.push(encrypt(input.database_credentials));
    }
    if (input.system_prompt !== undefined) {
      fields.push(`system_prompt = $${idx++}`);
      values.push(input.system_prompt);
    }
    if (input.openai_api_key !== undefined) {
      fields.push(`openai_api_key = $${idx++}`);
      values.push(encryptToken(input.openai_api_key));
    }
    if (input.openai_model !== undefined) {
      fields.push(`openai_model = $${idx++}`);
      values.push(input.openai_model);
    }
    if (input.chatwoot_account_id !== undefined) {
      fields.push(`chatwoot_account_id = $${idx++}`);
      values.push(input.chatwoot_account_id);
    }
    if (input.chatwoot_inbox_id !== undefined) {
      fields.push(`chatwoot_inbox_id = $${idx++}`);
      values.push(input.chatwoot_inbox_id);
    }
    if (input.chatwoot_api_token !== undefined) {
      fields.push(`chatwoot_api_token = $${idx++}`);
      values.push(encryptToken(input.chatwoot_api_token));
    }
    if (input.timezone !== undefined) {
      fields.push(`timezone = $${idx++}`);
      values.push(input.timezone);
    }
    if (input.working_hours !== undefined) {
      fields.push(`working_hours = $${idx++}`);
      values.push(JSON.stringify(input.working_hours));
    }
    if (input.handover_keywords !== undefined) {
      fields.push(`handover_keywords = $${idx++}`);
      values.push(input.handover_keywords);
    }
    if (input.agent_timeout_seconds !== undefined) {
      fields.push(`agent_timeout_seconds = $${idx++}`);
      values.push(input.agent_timeout_seconds);
    }
    if (input.session_timeout_hours !== undefined) {
      fields.push(`session_timeout_hours = $${idx++}`);
      values.push(input.session_timeout_hours);
    }
    if (input.monthly_credit_limit !== undefined) {
      fields.push(`monthly_credit_limit = $${idx++}`);
      values.push(input.monthly_credit_limit);
    }
    if (input.per_conversation_message_limit !== undefined) {
      fields.push(`per_conversation_message_limit = $${idx++}`);
      values.push(input.per_conversation_message_limit);
    }
    if (input.bonus_credits !== undefined) {
      fields.push(`bonus_credits = $${idx++}`);
      values.push(input.bonus_credits);
    }
    if (input.credit_limit_message !== undefined) {
      fields.push(`credit_limit_message = $${idx++}`);
      values.push(input.credit_limit_message);
    }
    if (input.auto_escalate_media !== undefined) {
      fields.push(`auto_escalate_media = $${idx++}`);
      values.push(input.auto_escalate_media);
    }
    if (input.media_response_message !== undefined) {
      fields.push(`media_response_message = $${idx++}`);
      values.push(input.media_response_message);
    }
    if (input.media_storage_quota_mb !== undefined) {
      fields.push(`media_storage_quota_mb = $${idx++}`);
      values.push(input.media_storage_quota_mb);
    }
    if (input.widget_color !== undefined) {
      fields.push(`widget_color = $${idx++}`);
      values.push(input.widget_color);
    }
    if (input.widget_bottom_offset !== undefined) {
      fields.push(`widget_bottom_offset = $${idx++}`);
      values.push(input.widget_bottom_offset);
    }
    if (input.web_agent_timeout_seconds !== undefined) {
      fields.push(`web_agent_timeout_seconds = $${idx++}`);
      values.push(input.web_agent_timeout_seconds);
    }
    if (input.web_escalation_message !== undefined) {
      fields.push(`web_escalation_message = $${idx++}`);
      values.push(input.web_escalation_message);
    }
    if (input.status !== undefined) {
      fields.push(`status = $${idx++}`);
      values.push(input.status);
    }

    if (fields.length === 0) return this.findById(id);

    fields.push(`updated_at = NOW()`);
    values.push(id);

    const { rows } = await pool.query<Tenant>(
      `UPDATE tenants SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );
    return rows[0] ? decryptTenantTokens(rows[0]) : null;
  },

  async findByWhatsAppPhoneNumberId(phoneNumberId: string): Promise<Tenant | null> {
    const { rows } = await pool.query<Tenant>(
      'SELECT * FROM tenants WHERE whatsapp_phone_number_id = $1 AND status = $2',
      [phoneNumberId, 'active']
    );
    return rows[0] ? decryptTenantTokens(rows[0]) : null;
  },

  async findByChatwootAccountId(chatwootAccountId: number): Promise<Tenant | null> {
    const { rows } = await pool.query<Tenant>(
      'SELECT * FROM tenants WHERE chatwoot_account_id = $1 AND status = $2',
      [chatwootAccountId, 'active']
    );
    return rows[0] ? decryptTenantTokens(rows[0]) : null;
  },

  async deactivate(id: string): Promise<Tenant | null> {
    const { rows } = await pool.query<Tenant>(
      `UPDATE tenants SET status = 'inactive', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id]
    );
    return rows[0] || null;
  },

  async updateChatwootSetupStatus(
    id: string,
    status: ChatwootSetupStatus,
    error: string | null = null
  ): Promise<Tenant | null> {
    const { rows } = await pool.query<Tenant>(
      `UPDATE tenants SET chatwoot_setup_status = $1, chatwoot_setup_error = $2, updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [status, error, id]
    );
    return rows[0] || null;
  },
};
