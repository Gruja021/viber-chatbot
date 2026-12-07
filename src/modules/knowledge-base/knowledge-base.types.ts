export interface KnowledgeBaseEntry {
  id: string;
  tenant_id: string;
  question: string;
  answer: string;
  keywords: string[];
  is_active: boolean;
  usage_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface CreateKBInput {
  question: string;
  answer: string;
  keywords?: string[];
  is_active?: boolean;
}

export interface UpdateKBInput {
  question?: string;
  answer?: string;
  keywords?: string[];
  is_active?: boolean;
}
