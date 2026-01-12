import { DmarcParser } from '../services/dmarc-parser';
import { ReportService } from '../services/report-service';
import logger from '../utils/logger';

interface DisplayOptions {
  period?: 'all' | 'year' | 'month';
  year?: string;
  month?: string;
}

export async function displayCommand(options: DisplayOptions): Promise<void> {
  logger.info('DMARC サマリを表示します');
  logger.info({ options }, 'オプション');

  try {
    const mailDir = 'mail';

    // DmarcParser を使用してメールフォルダから全てのサマリを生成
    const parser = new DmarcParser();
    let summaries = await parser.parseMailFolder(mailDir);

    if (summaries.length === 0) {
      logger.warn('表示対象のメールがありません');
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
      logger.info('全期間のレポートを表示');
    }

    if (summaries.length === 0) {
      logger.warn('フィルタ後の表示対象がありません');
      return;
    }

    // ReportService を使用して表示
    const reportService = new ReportService();

    // 期間に応じた集計データを作成
    const aggregated = reportService.aggregateForDisplay(summaries, options.period || 'all');

    const display = await reportService.displaySummary(aggregated);
    console.log(display);

    logger.info('表示完了');
  } catch (error) {
    logger.error({ error }, '表示処理中にエラーが発生しました');
    throw error;
  }
}
