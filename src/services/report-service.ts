import { promises as fs } from 'fs';
import path from 'path';
import { groupBy, sumBy } from 'lodash-es';
import {
  DmarcSummary,
  AggregatedSummarySchema,
  AggregationPeriod,
  AggregatedReport,
} from '../types/dmarc-schema';
import logger from '../utils/logger';

/**
 * レポート集計・出力機能
 */
export class ReportService {
  /**
   * サマリを月別に集計して JSON に保存（新しいデフォルト動作）
   */
  async aggregateSummariesByMonth(
    summaries: DmarcSummary[],
    outputDir: string = 'reports'
  ): Promise<void> {
    logger.info(`月別集計を開始: 件数=${summaries.length}`);

    if (summaries.length === 0) {
      logger.warn('集計対象のサマリがありません');
      return;
    }

    try {
      await this.aggregateByMonth(summaries, outputDir);
      logger.info('月別集計完了');
    } catch (error) {
      logger.error({ error }, '月別集計エラー');
      throw error;
    }
  }

  /**
   * サマリを集計期間別にグループ化して JSON に保存（後方互換性のため残す）
   */
  async aggregateSummaries(
    summaries: DmarcSummary[],
    period: AggregationPeriod = 'all',
    outputDir: string = 'reports'
  ): Promise<void> {
    logger.info(`レポート集計を開始: 期間=${period}, 件数=${summaries.length}`);

    if (summaries.length === 0) {
      logger.warn('集計対象のサマリがありません');
      return;
    }

    try {
      // ディレクトリを作成
      await fs.mkdir(outputDir, { recursive: true });

      if (period === 'all') {
        await this.aggregateAll(summaries, outputDir);
      } else if (period === 'year') {
        await this.aggregateByYear(summaries, outputDir);
      } else if (period === 'month') {
        await this.aggregateByMonth(summaries, outputDir);
      }

      logger.info('レポート集計完了');
    } catch (error) {
      logger.error({ error }, 'レポート集計エラー');
      throw error;
    }
  }

  /**
   * 全期間で集計
   */
  private async aggregateAll(summaries: DmarcSummary[], outputDir: string): Promise<void> {
    logger.info('全期間で集計');

    const totalMessages = sumBy(summaries, 'totalMessages');
    const totalPassCount = sumBy(summaries, 'passCount');
    const totalFailCount = sumBy(summaries, 'failCount');

    const aggregated = {
      period: 'all' as const,
      dateRange: {
        begin: summaries[0]?.dateRange.begin || new Date().toISOString().split('T')[0],
        end:
          summaries[summaries.length - 1]?.dateRange.end || new Date().toISOString().split('T')[0],
      },
      totalOrganizations: new Set(summaries.map((s) => s.organization)).size,
      totalMessages,
      totalPassCount,
      totalFailCount,
      averagePassRate: totalMessages > 0 ? (totalPassCount / totalMessages) * 100 : 0,
      summaries,
    };

    // スキーマで検証
    const validated = await AggregationSummarySchema.parseAsync(aggregated);

    // ファイルに保存
    const outputPath = path.join(outputDir, 'summary-all.json');
    await fs.writeFile(outputPath, JSON.stringify(validated, null, 2));
    logger.info(`全期間集計を保存: ${outputPath}`);
  }

  /**
   * 年単位で集計
   */
  private async aggregateByYear(summaries: DmarcSummary[], outputDir: string): Promise<void> {
    logger.info('年単位で集計');

    // 年でグループ化
    const groupedByYear = groupBy(summaries, (s) => s.dateRange.begin.substring(0, 4));

    for (const [year, yearSummaries] of Object.entries(groupedByYear)) {
      const yearDir = path.join(outputDir, year);
      await fs.mkdir(yearDir, { recursive: true });

      const totalMessages = sumBy(yearSummaries, 'totalMessages');
      const totalPassCount = sumBy(yearSummaries, 'passCount');
      const totalFailCount = sumBy(yearSummaries, 'failCount');

      const aggregated = {
        period: 'year' as const,
        dateRange: {
          begin: yearSummaries[0]?.dateRange.begin || `${year}-01-01`,
          end: yearSummaries[yearSummaries.length - 1]?.dateRange.end || `${year}-12-31`,
        },
        totalOrganizations: new Set(yearSummaries.map((s) => s.organization)).size,
        totalMessages,
        totalPassCount,
        totalFailCount,
        averagePassRate: totalMessages > 0 ? (totalPassCount / totalMessages) * 100 : 0,
        summaries: yearSummaries,
      };

      // スキーマで検証
      const validated = await AggregationSummarySchema.parseAsync(aggregated);

      const outputPath = path.join(yearDir, 'summary.json');
      await fs.writeFile(outputPath, JSON.stringify(validated, null, 2));
      logger.info(`${year}年の集計を保存: ${outputPath}`);
    }
  }

  /**
   * 月単位で集計
   */
  private async aggregateByMonth(summaries: DmarcSummary[], outputDir: string): Promise<void> {
    logger.info('月単位で集計');

    // 年月でグループ化
    const groupedByMonth = groupBy(summaries, (s) => s.dateRange.begin.substring(0, 7));

    for (const [yearMonth, monthSummaries] of Object.entries(groupedByMonth)) {
      const [year, month] = yearMonth.split('-');
      const monthDir = path.join(outputDir, year, month);
      await fs.mkdir(monthDir, { recursive: true });

      const totalMessages = sumBy(monthSummaries, 'totalMessages');
      const totalPassCount = sumBy(monthSummaries, 'passCount');
      const totalFailCount = sumBy(monthSummaries, 'failCount');

      const aggregated = {
        period: 'month' as const,
        dateRange: {
          begin: monthSummaries[0]?.dateRange.begin || `${yearMonth}-01`,
          end: monthSummaries[monthSummaries.length - 1]?.dateRange.end || `${yearMonth}-31`,
        },
        totalOrganizations: new Set(monthSummaries.map((s) => s.organization)).size,
        totalMessages,
        totalPassCount,
        totalFailCount,
        averagePassRate: totalMessages > 0 ? (totalPassCount / totalMessages) * 100 : 0,
        summaries: monthSummaries,
      };

      // スキーマで検証
      const validated = await AggregationSummarySchema.parseAsync(aggregated);

      const outputPath = path.join(monthDir, 'summary.json');
      await fs.writeFile(outputPath, JSON.stringify(validated, null, 2));
      logger.info(`${yearMonth}月の集計を保存: ${outputPath}`);
    }
  }

  /**
   * 集計済みサマリを読み込む
   */
  async loadSummary(summaryPath: string): Promise<unknown> {
    logger.info(`サマリを読み込み: ${summaryPath}`);

    try {
      const content = await fs.readFile(summaryPath, 'utf-8');
      const summary = JSON.parse(content);
      logger.info('サマリ読み込み完了');
      return summary;
    } catch (error) {
      logger.error({ error }, 'サマリ読み込みエラー');
      throw error;
    }
  }

  /**
   * 表示用に集計データを作成
   */
  aggregateForDisplay(summaries: DmarcSummary[], period: string): AggregatedReport {
    logger.info('表示用集計データ作成');

    if (summaries.length === 0) {
      return {
        period,
        dateRange: { begin: '', end: '' },
        totalOrganizations: 0,
        totalMessages: 0,
        totalPassCount: 0,
        totalFailCount: 0,
        averagePassRate: 0,
        summaries: [],
      };
    }

    // 日付範囲を計算
    const dates = summaries.map((s) => s.dateRange.begin).sort();
    const dateRange = {
      begin: dates[0],
      end: dates[dates.length - 1],
    };

    // 統計を集計
    const totalMessages = sumBy(summaries, 'totalMessages');
    const totalPassCount = sumBy(summaries, 'passCount');
    const totalFailCount = sumBy(summaries, 'failCount');
    const averagePassRate = totalMessages > 0 ? (totalPassCount / totalMessages) * 100 : 0;

    // 組織数
    const organizations = new Set(summaries.map((s) => s.organization));

    return {
      period,
      dateRange,
      totalOrganizations: organizations.size,
      totalMessages,
      totalPassCount,
      totalFailCount,
      averagePassRate,
      summaries,
    };
  }

  /**
   * サマリを人間が読みやすい形式で表示
   */
  async displaySummary(summary: AggregatedReport): Promise<string> {
    logger.info('サマリを表示形式で生成');

    const lines: string[] = [];

    lines.push('='.repeat(80));
    lines.push(`DMARC レポート集計結果`);
    lines.push('='.repeat(80));
    lines.push('');

    lines.push(`期間: ${summary.dateRange.begin} ～ ${summary.dateRange.end}`);
    lines.push(`集計単位: ${summary.period}`);
    lines.push('');

    lines.push('【統計情報】');
    lines.push(`  対象組織数: ${summary.totalOrganizations}`);
    lines.push(`  総メール数: ${summary.totalMessages.toLocaleString()}`);
    lines.push(`  認証成功数: ${summary.totalPassCount.toLocaleString()}`);
    lines.push(`  認証失敗数: ${summary.totalFailCount.toLocaleString()}`);
    lines.push(`  成功率: ${(summary.averagePassRate || 0).toFixed(2)}%`);
    lines.push('');

    // 期間別でグルーピングして表示
    if (summary.summaries && summary.summaries.length > 0) {
      lines.push('【期間別集計】');
      lines.push('');

      // 期間ごとにグルーピング
      let grouped: { [key: string]: DmarcSummary[] } = {};

      if (summary.period === 'all') {
        // 全期間の場合は年単位でグルーピング
        grouped = groupBy(summary.summaries, (s: DmarcSummary) =>
          s.dateRange.begin.substring(0, 4)
        );
      } else if (summary.period === 'year') {
        // 年単位の場合は月単位でグルーピング
        grouped = groupBy(summary.summaries, (s: DmarcSummary) =>
          s.dateRange.begin.substring(0, 7)
        );
      } else {
        // 月単位の場合は日単位でグルーピング
        grouped = groupBy(summary.summaries, (s: DmarcSummary) => s.dateRange.begin);
      }

      // 各期間の統計を表示
      for (const [period, periodSummaries] of Object.entries(grouped).sort()) {
        const periodMessages = sumBy(periodSummaries, 'totalMessages');
        const periodPassCount = sumBy(periodSummaries, 'passCount');
        const periodFailCount = sumBy(periodSummaries, 'failCount');
        const periodPassRate =
          periodMessages > 0 ? ((periodPassCount / periodMessages) * 100).toFixed(2) : '0.00';

        lines.push(`  ${this.formatPeriodLabel(period, summary.period)}:`);
        lines.push(`    レポート数: ${periodSummaries.length}`);
        lines.push(`    送信数: ${periodMessages.toLocaleString()}`);
        lines.push(`    成功数: ${periodPassCount.toLocaleString()}`);
        lines.push(`    失敗数: ${periodFailCount.toLocaleString()}`);
        lines.push(`    成功率: ${periodPassRate}%`);

        // ドメインごとの内訳
        const domainGroups = groupBy(periodSummaries, 'domain');
        if (Object.keys(domainGroups).length > 1) {
          lines.push(`    ドメイン別:`);
          for (const [domain, domainSummaries] of Object.entries(domainGroups)) {
            const domainMessages = sumBy(domainSummaries, 'totalMessages');
            const domainPassCount = sumBy(domainSummaries, 'passCount');
            const domainPassRate =
              domainMessages > 0 ? ((domainPassCount / domainMessages) * 100).toFixed(2) : '0.00';
            lines.push(
              `      ${domain}: ${domainMessages.toLocaleString()}通 (成功率 ${domainPassRate}%)`
            );
          }
        }

        lines.push('');
      }
    }

    lines.push('='.repeat(80));

    const output = lines.join('\n');
    return output;
  }

  /**
   * 期間ラベルをフォーマット
   */
  private formatPeriodLabel(period: string, periodType: string): string {
    if (periodType === 'all') {
      // 年単位: "2024"
      return `${period}年`;
    } else if (periodType === 'year') {
      // 月単位: "2024-01"
      const [year, month] = period.split('-');
      return `${year}年${month}月`;
    } else {
      // 日単位: "2024-01-15"
      return period;
    }
  }
}

// AggregationSummarySchema の型定義
const AggregationSummarySchema = AggregatedSummarySchema;
