import path from 'path';
import { promises as fs } from 'fs';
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
    let summaryPaths: string[] = [];

    if (options.period === 'month' && options.year && options.month) {
      // 特定の月を指定
      summaryPaths = [
        path.join('reports', options.year, options.month.padStart(2, '0'), 'summary.json'),
      ];
    } else if (options.period === 'month' && options.year) {
      // 特定の年の全月のサマリを読み込む
      const yearDir = path.join('reports', options.year);
      const entries = await fs.readdir(yearDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory() && /^\d{2}$/.test(entry.name)) {
          const monthSummaryPath = path.join(yearDir, entry.name, 'summary.json');
          try {
            await fs.access(monthSummaryPath);
            summaryPaths.push(monthSummaryPath);
          } catch {
            // ファイルが存在しない場合はスキップ
          }
        }
      }
    } else if (options.period === 'month') {
      // 全ての年月のサマリを読み込む
      const reportsDir = 'reports';
      const yearEntries = await fs.readdir(reportsDir, { withFileTypes: true });
      for (const yearEntry of yearEntries) {
        if (yearEntry.isDirectory() && /^\d{4}$/.test(yearEntry.name)) {
          const yearDir = path.join(reportsDir, yearEntry.name);
          const monthEntries = await fs.readdir(yearDir, { withFileTypes: true });
          for (const monthEntry of monthEntries) {
            if (monthEntry.isDirectory() && /^\d{2}$/.test(monthEntry.name)) {
              const monthSummaryPath = path.join(yearDir, monthEntry.name, 'summary.json');
              try {
                await fs.access(monthSummaryPath);
                summaryPaths.push(monthSummaryPath);
              } catch {
                // ファイルが存在しない場合はスキップ
              }
            }
          }
        }
      }
    } else if (options.period === 'year' && options.year) {
      // 特定の年の全月のサマリを読み込む（年別表示時）
      const yearDir = path.join('reports', options.year);
      const entries = await fs.readdir(yearDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory() && /^\d{2}$/.test(entry.name)) {
          const monthSummaryPath = path.join(yearDir, entry.name, 'summary.json');
          try {
            await fs.access(monthSummaryPath);
            summaryPaths.push(monthSummaryPath);
          } catch {
            // ファイルが存在しない場合はスキップ
          }
        }
      }
    } else if (options.period === 'year') {
      // 全ての年の月別サマリを読み込む
      const reportsDir = 'reports';
      const yearEntries = await fs.readdir(reportsDir, { withFileTypes: true });
      for (const yearEntry of yearEntries) {
        if (yearEntry.isDirectory() && /^\d{4}$/.test(yearEntry.name)) {
          const yearDir = path.join(reportsDir, yearEntry.name);
          const monthEntries = await fs.readdir(yearDir, { withFileTypes: true });
          for (const monthEntry of monthEntries) {
            if (monthEntry.isDirectory() && /^\d{2}$/.test(monthEntry.name)) {
              const monthSummaryPath = path.join(yearDir, monthEntry.name, 'summary.json');
              try {
                await fs.access(monthSummaryPath);
                summaryPaths.push(monthSummaryPath);
              } catch {
                // ファイルが存在しない場合はスキップ
              }
            }
          }
        }
      }
    } else {
      // デフォルト: 全ての年月のサマリを読み込む
      const reportsDir = 'reports';
      const yearEntries = await fs.readdir(reportsDir, { withFileTypes: true });
      for (const yearEntry of yearEntries) {
        if (yearEntry.isDirectory() && /^\d{4}$/.test(yearEntry.name)) {
          const yearDir = path.join(reportsDir, yearEntry.name);
          const monthEntries = await fs.readdir(yearDir, { withFileTypes: true });
          for (const monthEntry of monthEntries) {
            if (monthEntry.isDirectory() && /^\d{2}$/.test(monthEntry.name)) {
              const monthSummaryPath = path.join(yearDir, monthEntry.name, 'summary.json');
              try {
                await fs.access(monthSummaryPath);
                summaryPaths.push(monthSummaryPath);
              } catch {
                // ファイルが存在しない場合はスキップ
              }
            }
          }
        }
      }
    }

    // 複数のサマリを読み込んで表示
    for (const summaryPath of summaryPaths) {
      const summary = await reportService.loadSummary(summaryPath);
      const display = await reportService.displaySummary(summary);
      console.log(display);
      console.log('');
    }

    logger.info('表示完了');
  } catch (error) {
    logger.error('表示処理中にエラーが発生しました:', error);
    throw error;
  }
}
