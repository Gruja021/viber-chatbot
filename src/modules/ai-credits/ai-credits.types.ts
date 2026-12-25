export type CreditType = 'text_response' | 'database_search' | 'image_analysis' | 'pdf_analysis';

/** Base credit weights per operation type (for the cheapest model) */
export const BASE_CREDIT_WEIGHTS: Record<CreditType, number> = {
  text_response: 1,
  database_search: 2,
  image_analysis: 5,
  pdf_analysis: 10,
};

/**
 * Model cost multipliers relative to gpt-4o-mini (1x).
 * Based on approximate OpenAI pricing ratios.
 * Models not listed default to UNKNOWN_MODEL_MULTIPLIER.
 */
export const MODEL_MULTIPLIERS: Record<string, number> = {
  'gpt-4o-mini': 1,
  'gpt-4o': 16,
  'gpt-4.1-mini': 2,
  'gpt-4.1': 13,
  'gpt-4.1-nano': 1,
  'gpt-4.5-preview': 100,
  'gpt-3.5-turbo': 1,
  'o1-mini': 20,
  'o1': 100,
  'o3-mini': 7,
};

/** Multiplier applied to models not listed in MODEL_MULTIPLIERS */
export const UNKNOWN_MODEL_MULTIPLIER = 10;

/** Get the credit cost for a given operation and model */
export function getCreditCost(creditType: CreditType, model?: string | null): number {
  const baseWeight = BASE_CREDIT_WEIGHTS[creditType];
  const multiplier = model ? (MODEL_MULTIPLIERS[model] ?? UNKNOWN_MODEL_MULTIPLIER) : 1;
  return baseWeight * multiplier;
}

/** @deprecated Use getCreditCost() instead. Kept for backward compatibility. */
export const CREDIT_WEIGHTS = BASE_CREDIT_WEIGHTS;

export interface CreditCheckResult {
  allowed: boolean;
  reason?: string;
}

export interface CreditLogEntry {
  id: string;
  tenant_id: string;
  conversation_id: string;
  credit_type: CreditType;
  credits_charged: number;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  openai_model: string | null;
  created_at: Date;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface UsageSummary {
  tenant_id: string;
  monthly_credit_limit: number | null;
  credits_used: number;
  bonus_credits: number;
  credits_remaining: number | null;
  credits_reset_at: Date | null;
  per_conversation_message_limit: number | null;
  breakdown: {
    credit_type: CreditType;
    total_credits: number;
    count: number;
  }[];
}
