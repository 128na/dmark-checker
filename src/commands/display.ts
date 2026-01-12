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
    // TODO: サマリの読み込みと表示ロジックを実装
    logger.info('表示完了');
  } catch (error) {
    logger.error('表示処理中にエラーが発生しました:', error);
    throw error;
  }
}
