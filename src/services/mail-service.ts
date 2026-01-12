import logger from '../utils/logger';

/**
 * メールサーバー接続・メール取得機能
 */
export class MailService {
  constructor(
    private account: string,
    private password: string
  ) {}

  /**
   * メール取得
   */
  async fetchMails(options?: { all?: boolean; since?: string }): Promise<void> {
    logger.info('メール取得を開始します', { account: this.account });

    try {
      // TODO: IMAP接続とメール取得ロジックを実装
      logger.info('メール取得完了');
    } catch (error) {
      logger.error('メール取得処理中にエラーが発生しました:', error);
      throw error;
    }
  }
}
