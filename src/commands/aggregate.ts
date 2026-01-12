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
  logger.info('オプション:', options);

  try {
    const mailDir = 'mail';
    const outputDir = 'reports';

    // DmarcParser を使用してメールフォルダから全てのサマリを生成
    const parser = new DmarcParser();
    const summaries = await parser.parseMailFolder(mailDir);

    if (summaries.length === 0) {
      logger.warn('集計対象のメールがありません');
      return;
    }

    logger.info(`${summaries.length} 件のサマリを取得しました`);

    // ReportService を使用して集計
    const reportService = new ReportService();
    await reportService.aggregateSummaries(summaries, options.period || 'all', outputDir);

    logger.info('集計完了');
  } catch (error) {
    logger.error('集計処理中にエラーが発生しました:', error);
    throw error;
  }
}
