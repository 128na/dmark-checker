import Imap from 'imap';
import { simpleParser, ParsedMail } from 'mailparser';
import { promises as fs } from 'fs';
import path from 'path';
import logger from '../utils/logger';

export interface MailInfo {
  uid: number;
  seqno: number;
  from: string;
  subject: string;
  date: Date;
  hasAttachment: boolean;
  attachmentCount: number;
  parsed: ParsedMail;
}

/**
 * メールサーバー接続・メール取得機能
 */
export class MailService {
  private imap: Imap;

  constructor(
    private host: string,
    private port: number,
    private account: string,
    private password: string
  ) {
    this.imap = new Imap({
      user: account,
      password: password,
      host: host,
      port: port,
      tls: true,
      tlsOptions: { rejectUnauthorized: false },
    });
  }

  /**
   * メール解析
   */
  private parseEmail(stream: NodeJS.ReadableStream): Promise<ParsedMail> {
    return new Promise((resolve, reject) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      simpleParser(stream as any, (err: Error | null, parsed: ParsedMail) => {
        if (err) reject(err);
        else resolve(parsed);
      });
    });
  }

  /**
   * DMARCレポートかどうか判定（RFC 7489準拠）
   * 標準件名: "Report domain: <domain> Submitter: <submitter> Report-ID: <id>"
   */
  private isDmarcReport(parsed: ParsedMail): boolean {
    const subject = parsed.subject || '';
    const subjectLower = subject.toLowerCase();

    // RFC 7489の標準件名フォーマットをチェック
    return (
      subjectLower.startsWith('report domain:') &&
      subjectLower.includes('submitter:') &&
      subjectLower.includes('report-id:')
    );
  }

  /**
   * メール取得
   */
  async fetchMails(options?: { all?: boolean; since?: string }): Promise<MailInfo[]> {
    logger.info({ account: this.account }, 'メール取得を開始します');

    return new Promise((resolve, reject) => {
      const mails: MailInfo[] = [];

      this.imap.on('error', (err) => {
        logger.error({ err }, 'IMAP接続エラー');
        reject(err);
      });

      this.imap.on('end', () => {
        logger.info('IMAP接続を切断しました');
      });

      this.imap.on('ready', async () => {
        logger.info('IMAPサーバーに接続しました');

        this.imap.openBox('INBOX', false, async (err, box) => {
          if (err) {
            logger.error({ err }, 'INBOXオープンエラー');
            this.imap.end();
            reject(err);
            return;
          }

          logger.info(`INBOX: ${box.messages.total} 件のメール`);

          if (box.messages.total === 0) {
            logger.info('メールがありません');
            this.imap.end();
            resolve([]);
            return;
          }

          // 取得範囲を決定
          let range: string;
          if (options?.all) {
            range = '1:*';
          } else if (options?.since) {
            // 日付フィルターはIMAPのSEARCH機能を使用すべきだが、簡易実装として最新100件
            const count = Math.min(100, box.messages.total);
            const from = box.messages.total - count + 1;
            range = `${from}:*`;
          } else {
            // デフォルト: 最新10件
            const count = Math.min(10, box.messages.total);
            const from = box.messages.total - count + 1;
            range = `${from}:*`;
          }

          const f = this.imap.seq.fetch(range, { bodies: '' });

          f.on('message', (msg, seqno) => {
            msg.on('body', async (stream) => {
              try {
                const parsed = await this.parseEmail(stream);

                // DMARCレポートのみを対象
                if (!this.isDmarcReport(parsed)) {
                  logger.debug(`メール${seqno}: DMARC レポートではないためスキップ`);
                  return;
                }

                const mailInfo: MailInfo = {
                  uid: seqno, // 簡易的にseqnoを使用
                  seqno,
                  from: parsed.from?.text || 'Unknown',
                  subject: parsed.subject || '(件名なし)',
                  date: parsed.date || new Date(),
                  hasAttachment: parsed.attachments.length > 0,
                  attachmentCount: parsed.attachments.length,
                  parsed,
                };

                mails.push(mailInfo);
                logger.info(`メール取得: ${mailInfo.subject} (添付: ${mailInfo.attachmentCount})`);
              } catch (err) {
                logger.error({ err }, `メール${seqno}の解析エラー`);
              }
            });
          });

          f.on('error', (err) => {
            logger.error({ err }, 'フェッチエラー');
            this.imap.end();
            reject(err);
          });

          f.on('end', () => {
            setTimeout(() => {
              logger.info(`DMARCレポート ${mails.length} 件を取得しました`);
              this.imap.end();
              resolve(mails);
            }, 500);
          });
        });
      });

      this.imap.connect();
    });
  }

  /**
   * メールと添付ファイルを保存
   */
  async saveMails(mails: MailInfo[], baseDir: string = 'mail'): Promise<void> {
    logger.info(`${mails.length} 件のメールを保存します`);

    for (const mail of mails) {
      try {
        const year = mail.date.getFullYear().toString();
        const mailDir = path.join(baseDir, year);
        await fs.mkdir(mailDir, { recursive: true });

        // 受信日をyyyy-mm-dd形式に変換
        const dateStr = mail.date.toISOString().split('T')[0];

        // メールメタデータを保存（既存ファイルは上書き）
        const mailMetaPath = path.join(mailDir, `${mail.uid}_${dateStr}.json`);
        await fs.writeFile(
          mailMetaPath,
          JSON.stringify(
            {
              uid: mail.uid,
              from: mail.from,
              subject: mail.subject,
              date: mail.date,
              attachmentCount: mail.attachmentCount,
            },
            null,
            2
          )
        );

        // 添付ファイルを保存（既存ファイルは上書き）
        if (mail.parsed.attachments && mail.parsed.attachments.length > 0) {
          for (let i = 0; i < mail.parsed.attachments.length; i++) {
            const attachment = mail.parsed.attachments[i];
            const filename = attachment.filename || `attachment_${i}.bin`;
            const attachmentPath = path.join(mailDir, `${mail.uid}_${filename}`);
            await fs.writeFile(attachmentPath, attachment.content);
            logger.info(`添付ファイル保存: ${attachmentPath}`);
          }
        }
      } catch (error) {
        logger.error({ error }, `メール ${mail.uid} の保存エラー`);
      }
    }

    logger.info('メール保存完了');
  }
}
