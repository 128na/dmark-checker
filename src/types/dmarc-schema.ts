import { z } from 'zod';

/**
 * DMARC XML レポートスキーマ（RFC 7489準拠）
 */

export const AuthResultSchema = z.object({
  dkim: z
    .object({
      domain: z.string(),
      result: z.enum(['pass', 'fail', 'neutral', 'none', 'permerror', 'temperror', 'softfail']),
    })
    .array()
    .optional(),
  spf: z
    .object({
      domain: z.string(),
      result: z.enum(['pass', 'fail', 'neutral', 'none', 'permerror', 'temperror', 'softfail']),
    })
    .array()
    .optional(),
});

export const PolicyPublishedSchema = z.object({
  domain: z.string(),
  adkim: z.enum(['r', 's']).optional(),
  aspf: z.enum(['r', 's']).optional(),
  p: z.enum(['none', 'quarantine', 'reject']),
  sp: z.enum(['none', 'quarantine', 'reject']).optional(),
  pct: z.number().optional(), // Percentage of messages to which the DMARC policy is applied
  np: z.enum(['none', 'quarantine', 'reject']).optional(), // Policy for non-existent subdomains
  fo: z.string().optional(),
  rf: z.string().optional(),
  ri: z.number().optional(),
});

export const RecordSchema = z.object({
  sources: z
    .object({
      ip: z.string(),
    })
    .array(),
  count: z.number(),
  policyEvaluated: z.object({
    disposition: z.enum(['none', 'quarantine', 'reject']),
    dkim: z.enum(['pass', 'fail']).optional(),
    spf: z.enum(['pass', 'fail']).optional(),
    reasonCode: z.string().optional(),
  }),
  authResults: AuthResultSchema,
});

export const FeedbackSchema = z.object({
  version: z.string().optional(), // DMARC report format version
  reportMetadata: z.object({
    orgName: z.string(),
    email: z.string(),
    extraContactInfo: z.string().optional(),
    reportId: z.string(),
    dateRange: z.object({
      begin: z.number(),
      end: z.number(),
    }),
  }),
  policyPublished: PolicyPublishedSchema,
  record: RecordSchema.array(),
});

export type AuthResult = z.infer<typeof AuthResultSchema>;
export type PolicyPublished = z.infer<typeof PolicyPublishedSchema>;
export type Record = z.infer<typeof RecordSchema>;
export type Feedback = z.infer<typeof FeedbackSchema>;

/**
 * DMARC 集計サマリースキーマ
 */
export const DmarcSummarySchema = z.object({
  organization: z.string(),
  reportId: z.string(),
  domain: z.string(),
  dateRange: z.object({
    begin: z.string(),
    end: z.string(),
  }),
  totalMessages: z.number(),
  passCount: z.number(),
  failCount: z.number(),
  noneCount: z.number(),
  dkimPassCount: z.number(),
  spfPassCount: z.number(),
  recordCount: z.number(),
});

export type DmarcSummary = z.infer<typeof DmarcSummarySchema>;

/**
 * 集計期間の型定義
 */
export type AggregationPeriod = 'all' | 'year' | 'month';

/**
 * 集計期間別サマリースキーマ
 */
export const AggregatedSummarySchema = z.object({
  period: z.enum(['all', 'year', 'month']) as z.ZodType<AggregationPeriod>,
  dateRange: z.object({
    begin: z.string(),
    end: z.string(),
  }),
  totalOrganizations: z.number(),
  totalMessages: z.number(),
  totalPassCount: z.number(),
  totalFailCount: z.number(),
  averagePassRate: z.number(),
  summaries: DmarcSummarySchema.array(),
});

export type AggregatedSummary = z.infer<typeof AggregatedSummarySchema>;

/**
 * 表示用集計レポート型
 */
export interface AggregatedReport {
  period: string;
  dateRange: {
    begin: string;
    end: string;
  };
  totalOrganizations: number;
  totalMessages: number;
  totalPassCount: number;
  totalFailCount: number;
  averagePassRate: number;
  summaries: DmarcSummary[];
}
