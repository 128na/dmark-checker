import { promises as fs } from 'fs';
import path from 'path';
import { groupBy, sumBy } from 'lodash-es';
import { DmarcSummary, AggregatedSummarySchema, AggregationPeriod } from '../types/dmarc-schema';
import logger from '../utils/logger';

/**
 * レポート集計・出力機能
 */
export class ReportService {
  /**
   * サマリを集計期間別にグループ化して JSON に保存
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
      logger.error('レポート集計エラー:', error);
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
  async loadSummary(summaryPath: string): Promise<any> {
    logger.info(`サマリを読み込み: ${summaryPath}`);

    try {
      const content = await fs.readFile(summaryPath, 'utf-8');
      const summary = JSON.parse(content);
      logger.info('サマリ読み込み完了');
      return summary;
    } catch (error) {
      logger.error('サマリ読み込みエラー:', error);
      throw error;
    }
  }

  /**
   * サマリを人間が読みやすい形式で表示
   */
  async displaySummary(summary: any): Promise<string> {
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
    lines.push(`  総メール数: ${summary.totalMessages}`);
    lines.push(`  認証成功数: ${summary.totalPassCount}`);
    lines.push(`  認証失敗数: ${summary.totalFailCount}`);
    lines.push(`  成功率: ${(summary.averagePassRate || 0).toFixed(2)}%`);
    lines.push('');

    if (summary.summaries && summary.summaries.length > 0) {
      lines.push('【詳細情報】');
      for (const detail of summary.summaries) {
        lines.push(`  ドメイン: ${detail.domain}`);
        lines.push(`    組織: ${detail.organization}`);
        lines.push(`    レポートID: ${detail.reportId}`);
        lines.push(`    期間: ${detail.dateRange.begin} ～ ${detail.dateRange.end}`);
        lines.push(`    メール数: ${detail.totalMessages}`);
        lines.push(`    成功数: ${detail.passCount}`);
        lines.push(`    失敗数: ${detail.failCount}`);
        lines.push(
          `    成功率: ${detail.totalMessages > 0 ? ((detail.passCount / detail.totalMessages) * 100).toFixed(2) : 0}%`
        );
        lines.push('');
      }
    }

    lines.push('='.repeat(80));

    const output = lines.join('\n');
    return output;
  }
}

// AggregationSummarySchema の型定義
const AggregationSummarySchema = AggregatedSummarySchema;
