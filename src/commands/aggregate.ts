import { DmarcParser } from '../services/dmarc-parser';
import { ReportService } from '../services/report-service';
import logger from '../utils/logger';

interface AggregateOptions {
  period?: 'all' | 'year' | 'month';
  year?: string;
  month?: string;
}

export async function aggregateCommand(options: AggregateOptions): Promise<void> {
  logger.info('DMARC レポートの集計を開始します');
  logger.info({ options }, 'オプション');

  try {
    const mailDir = 'mail';
    const outputDir = 'reports';

    // DmarcParser を使用してメールフォルダから全てのサマリを生成
    const parser = new DmarcParser();
    let summaries = await parser.parseMailFolder(mailDir);

    if (summaries.length === 0) {
      logger.warn('集計対象のメールがありません');
      return;
    }

    logger.info(`${summaries.length} 件のサマリを取得しました`);

    // 期間でフィルタリング
    if (options.period === 'year' && options.year) {
      summaries = summaries.filter((s) => s.dateRange.begin.startsWith(options.year!));
      logger.info(`${options.year}年のレポートをフィルタ: ${summaries.length} 件`);
    } else if (options.period === 'month' && options.year && options.month) {
      const targetMonth = `${options.year}-${options.month.padStart(2, '0')}`;
      summaries = summaries.filter((s) => s.dateRange.begin.startsWith(targetMonth));
      logger.info(`${targetMonth}のレポートをフィルタ: ${summaries.length} 件`);
    } else {
      logger.info('全期間のレポートを処理');
    }

    if (summaries.length === 0) {
      logger.warn('フィルタ後の集計対象がありません');
      return;
    }

    // ReportService を使用して月別に集計
    const reportService = new ReportService();
    await reportService.aggregateSummariesByMonth(summaries, outputDir);

    logger.info('集計完了');
  } catch (error) {
    logger.error({ error }, '集計処理中にエラーが発生しました');
    throw error;
  }
}
