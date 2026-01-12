import { promises as fs } from 'fs';
import path from 'path';
import decompress from 'decompress';
import { parseStringPromise } from 'xml2js';
import { FeedbackSchema, DmarcSummarySchema, Feedback, DmarcSummary } from '../types/dmarc-schema';
import logger from '../utils/logger';

/**
 * DMARC レポート解析機能
 */
export class DmarcParser {
  /**
   * ZIP ファイルを解凍して XML を取得
   */
  async extractXmlFromZip(zipPath: string): Promise<string> {
    logger.info(`ZIP ファイル解凍: ${zipPath}`);

    try {
      const extractDir = path.join(path.dirname(zipPath), 'temp');

      // ファイルを解凍
      await decompress(zipPath, extractDir);

      // 抽出したファイルを読む
      const files = await fs.readdir(extractDir);
      const xmlFile = files.find((f) => f.endsWith('.xml'));

      if (!xmlFile) {
        throw new Error('XML ファイルが見つかりません');
      }

      const xmlPath = path.join(extractDir, xmlFile);
      const xmlContent = await fs.readFile(xmlPath, 'utf-8');

      // 一時ディレクトリを削除
      await fs.rm(extractDir, { recursive: true });

      logger.info('XML ファイル抽出成功');
      return xmlContent;
    } catch (error) {
      logger.error(`ZIP 解凍エラー: ${zipPath}`, error);
      throw error;
    }
  }

  /**
   * XML をパースして JSON に変換
   */
  async parseXmlToJson(xmlContent: string): Promise<any> {
    logger.info('XML パース開始');

    try {
      const result = await parseStringPromise(xmlContent, {
        explicitArray: false,
        mergeAttrs: true,
        valueProcessors: [
          (value: string) => {
            // 数値に変換可能か判定
            if (/^\d+$/.test(value)) {
              return parseInt(value, 10);
            }
            return value;
          },
        ],
      });

      logger.info('XML パース完了');
      return result;
    } catch (error) {
      logger.error('XML パースエラー:', error);
      throw error;
    }
  }

  /**
   * パースした JSON を DMARC Feedback スキーマに変換
   */
  async parseFeedback(xmlJson: any): Promise<Feedback> {
    logger.info('DMARC Feedback スキーマへの変換開始');

    try {
      const feedback = xmlJson.feedback;

      // XML の構造を Zod スキーマに合わせて変換
      const normalized = {
        version: feedback.version, // DMARC report format version (optional)
        reportMetadata: {
          orgName: feedback.report_metadata.org_name,
          email: feedback.report_metadata.email,
          extraContactInfo: feedback.report_metadata.extra_contact_info,
          reportId: String(feedback.report_metadata.report_id), // 数値を文字列に変換
          dateRange: {
            begin: Number(feedback.report_metadata.date_range.begin),
            end: Number(feedback.report_metadata.date_range.end),
          },
        },
        policyPublished: {
          domain: feedback.policy_published.domain,
          adkim: feedback.policy_published.adkim,
          aspf: feedback.policy_published.aspf,
          p: feedback.policy_published.p,
          sp: feedback.policy_published.sp,
          pct: feedback.policy_published.pct ? Number(feedback.policy_published.pct) : undefined,
          np: feedback.policy_published.np,
        },
        record: Array.isArray(feedback.record)
          ? feedback.record.map((rec: any) => this.normalizeRecord(rec))
          : [this.normalizeRecord(feedback.record)],
      };

      // スキーマで検証
      const validatedFeedback = await FeedbackSchema.parseAsync(normalized);

      logger.info('Feedback スキーマ検証成功');
      return validatedFeedback;
    } catch (error) {
      logger.error('Feedback スキーマ検証エラー:', error);
      throw error;
    }
  }

  /**
   * Record の正規化
   */
  private normalizeRecord(rec: any): any {
    // auth_results の DKIM 処理
    const normalizeDkim = (dkim: any) => {
      if (!dkim) return undefined;
      const dkimArray = Array.isArray(dkim) ? dkim : [dkim];
      return dkimArray.map((d: any) => ({
        domain: d.domain,
        result: d.result,
      }));
    };

    // auth_results の SPF 処理
    const normalizeSpf = (spf: any) => {
      if (!spf) return undefined;
      const spfArray = Array.isArray(spf) ? spf : [spf];
      return spfArray.map((s: any) => ({
        domain: s.domain,
        result: s.result,
      }));
    };

    return {
      sources: [{ ip: rec.row.source_ip }],
      count: Number(rec.row.count),
      policyEvaluated: {
        disposition: rec.row.policy_evaluated.disposition,
        dkim: rec.row.policy_evaluated.dkim,
        spf: rec.row.policy_evaluated.spf,
        reasonCode: rec.row.policy_evaluated.reason?.type,
      },
      authResults: {
        dkim: normalizeDkim(rec.auth_results?.dkim),
        spf: normalizeSpf(rec.auth_results?.spf),
      },
    };
  }

  /**
   * Feedback から DMARC サマリを生成
   */
  async generateSummary(feedback: Feedback): Promise<DmarcSummary> {
    logger.info('DMARC サマリ生成開始');

    try {
      let totalMessages = 0;
      let passCount = 0;
      let failCount = 0;
      let noneCount = 0;
      let dkimPassCount = 0;
      let spfPassCount = 0;

      // レコード数でイテレート
      for (const record of feedback.record) {
        const count = record.count || 1;
        totalMessages += count;

        const disposition = record.policyEvaluated?.disposition || 'none';
        if (disposition === 'none') {
          noneCount += count;
        } else if (disposition === 'quarantine' || disposition === 'reject') {
          failCount += count;
        }

        // DKIM/SPF パス判定
        if (record.policyEvaluated?.dkim === 'pass') {
          dkimPassCount += count;
        }
        if (record.policyEvaluated?.spf === 'pass') {
          spfPassCount += count;
        }

        // ポリシー適用の詳細判定
        if (record.policyEvaluated?.dkim === 'pass' && record.policyEvaluated?.spf === 'pass') {
          passCount += count;
        }
      }

      // 開始日時と終了日時を ISO 形式に変換
      const beginDate = new Date(feedback.reportMetadata.dateRange.begin * 1000)
        .toISOString()
        .split('T')[0];
      const endDate = new Date(feedback.reportMetadata.dateRange.end * 1000)
        .toISOString()
        .split('T')[0];

      const summary: DmarcSummary = {
        organization: feedback.reportMetadata.orgName,
        reportId: feedback.reportMetadata.reportId,
        domain: feedback.policyPublished.domain,
        dateRange: {
          begin: beginDate,
          end: endDate,
        },
        totalMessages,
        passCount,
        failCount,
        noneCount,
        dkimPassCount,
        spfPassCount,
        recordCount: feedback.record.length,
      };

      // スキーマで検証
      const validatedSummary = await DmarcSummarySchema.parseAsync(summary);

      logger.info('DMARC サマリ生成成功');
      return validatedSummary;
    } catch (error) {
      logger.error('サマリ生成エラー:', error);
      throw error;
    }
  }

  /**
   * メールフォルダから全ての ZIP ファイルを処理してサマリを生成
   */
  async parseMailFolder(mailDir: string): Promise<DmarcSummary[]> {
    logger.info(`メールフォルダを処理: ${mailDir}`);

    const summaries: DmarcSummary[] = [];

    try {
      // mail/{yyyy}/ ディレクトリ一覧を取得
      const yearDirs = await fs.readdir(mailDir);

      for (const yearDir of yearDirs) {
        const yearPath = path.join(mailDir, yearDir);
        const stat = await fs.stat(yearPath);

        if (!stat.isDirectory()) continue;

        // 年ディレクトリ内のファイルを読む
        const files = await fs.readdir(yearPath);

        for (const file of files) {
          // ZIP ファイルのみを処理
          if (!file.endsWith('.zip')) continue;

          try {
            const zipPath = path.join(yearPath, file);
            const xmlContent = await this.extractXmlFromZip(zipPath);
            const xmlJson = await this.parseXmlToJson(xmlContent);
            const feedback = await this.parseFeedback(xmlJson);
            const summary = await this.generateSummary(feedback);

            summaries.push(summary);
            logger.info(`サマリ生成完了: ${file}`);
          } catch (error) {
            logger.error(`ファイル処理エラー (${file}):`, error);
            // エラーがあっても続行
            continue;
          }
        }
      }

      logger.info(`合計 ${summaries.length} 件のサマリを生成`);
      return summaries;
    } catch (error) {
      logger.error('メールフォルダ処理エラー:', error);
      throw error;
    }
  }
}
