import { Command } from 'commander';
import { downloadCommand } from './commands/download';
import { aggregateCommand } from './commands/aggregate';
import { displayCommand } from './commands/display';
import logger, { initLogger } from './utils/logger';

const program = new Command();

program
  .name('dmark-checker')
  .description('メールで受信したDMARCレポートを集計する簡易ツール')
  .version('1.0.0');

program
  .command('download')
  .description('DMARC レポートをメールからダウンロード')
  .option('-a, --all', 'すべてのメールを取得')
  .option('-r, --recent', '新着メールのみを取得（デフォルト）')
  .option('-s, --since <date>', '指定日付以降のメールを取得 (YYYY-MM-DD)')
  .action(async (options) => {
    await initLogger('download');
    downloadCommand(options).catch((error) => {
      logger.error(error);
      process.exit(1);
    });
  });

program
  .command('aggregate')
  .description('DMARC レポートを集計して JSON を生成')
  .option('-p, --period <period>', '集計期間 (all|year|month)', 'all')
  .option('-y, --year <year>', '年を指定 (aggregate period=year 時に使用)')
  .option('-m, --month <month>', '月を指定 (aggregate period=month 時に使用)')
  .action(async (options) => {
    await initLogger('aggregate');
    aggregateCommand(options).catch((error) => {
      logger.error(error);
      process.exit(1);
    });
  });

program
  .command('display')
  .description('DMARC サマリを人間が読みやすい形式で表示')
  .option('-p, --period <period>', '表示期間 (all|year|month)', 'all')
  .option('-y, --year <year>', '年を指定 (display period=year 時に使用)')
  .option('-m, --month <month>', '月を指定 (display period=month 時に使用)')
  .action(async (options) => {
    await initLogger('display');
    displayCommand(options).catch((error) => {
      logger.error(error);
      process.exit(1);
    });
  });

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
