export interface TenantUser {
  id: string;
  tenant_id: string;
  email: string;
  password_hash: string;
  name: string;
  is_active: boolean;
  reset_token_hash?: string | null;
  reset_token_expires_at?: Date | null;
  password_changed_at?: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface TenantUserPublic {
  id: string;
  tenant_id: string;
  email: string;
  name: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface CreateTenantUserInput {
  email: string;
  password: string;
  name: string;
}

export interface TenantAuthPayload {
  userId: string;
  tenantId: string;
  email: string;
  type: 'tenant_portal';
}

export interface AuthResult {
  token: string;
  user: TenantUserPublic;
}
