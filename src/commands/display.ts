import path from 'path';
import { ReportService } from '../services/report-service';
import logger from '../utils/logger';

interface DisplayOptions {
  period?: 'all' | 'year' | 'month';
  year?: string;
  month?: string;
}

export async function displayCommand(options: DisplayOptions): Promise<void> {
  logger.info('DMARC サマリを表示します');
  logger.info('オプション:', options);

  try {
    const reportService = new ReportService();

    // サマリファイルパスを決定
    let summaryPath: string;

    if (options.period === 'year' && options.year) {
      summaryPath = path.join('reports', options.year, 'summary.json');
    } else if (options.period === 'month' && options.year && options.month) {
      summaryPath = path.join('reports', options.year, options.month, 'summary.json');
    } else {
      summaryPath = path.join('reports', 'summary-all.json');
    }

    // サマリを読み込む
    const summary = await reportService.loadSummary(summaryPath);

    // 人間が読みやすい形式で表示
    const display = await reportService.displaySummary(summary);
    console.log(display);

    logger.info('表示完了');
  } catch (error) {
    logger.error('表示処理中にエラーが発生しました:', error);
    throw error;
  }
}
