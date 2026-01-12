import { MailService } from '../services/mail-service';
import { loadConfig } from '../utils/config';
import logger from '../utils/logger';

interface DownloadOptions {
  all?: boolean;
  recent?: boolean;
  since?: string;
}

export async function downloadCommand(options: DownloadOptions): Promise<void> {
  logger.info('DMARC レポートのダウンロードを開始します');
  logger.info('オプション:', options);

  try {
    // 設定ファイル読み込み
    const config = loadConfig();

    // MailService インスタンス作成
    const mailService = new MailService(
      config.host,
      config.port,
      config.account,
      config.password
    );

    // メール取得
    const mails = await mailService.fetchMails({
      all: options.all,
      since: options.since,
    });

    if (mails.length === 0) {
      logger.info('DMARC レポートが見つかりませんでした');
      return;
    }

    // メールと添付ファイルを保存
    await mailService.saveMails(mails);

    logger.info(`ダウンロード完了: ${mails.length} 件のレポートを保存しました`);
  } catch (error) {
    logger.error('ダウンロード処理中にエラーが発生しました:', error);
    throw error;
  }
}
