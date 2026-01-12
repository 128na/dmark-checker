/**
 * DMARC レポート関連の型定義
 */

export interface DmarcRecord {
  organization: string;
  reportId: string;
  dateRange: {
    begin: number;
    end: number;
  };
  domainPolicy: DomainPolicy;
  records: DmarcRecord[];
}

export interface DomainPolicy {
  domain: string;
  adkim: string;
  aspf: string;
  p: string;
  sp?: string;
  fo?: string;
  rf?: string;
  ri?: number;
}

export interface AuthResult {
  dkim: AuthStatus[];
  spf: AuthStatus[];
}

export interface AuthStatus {
  domain: string;
  result: 'pass' | 'fail' | 'neutral' | 'none' | 'permerror' | 'temperror';
}

export interface DmarcSummary {
  organization: string;
  reportId: string;
  dateRange: {
    begin: string;
    end: string;
  };
  totalMessages: number;
  passCount: number;
  failCount: number;
  dkimPass: number;
  spfPass: number;
}

export type AggregationPeriod = 'all' | 'year' | 'month';
