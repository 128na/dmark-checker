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
      logger.error({ error }, `ZIP 解凍エラー: ${zipPath}`);
      throw error;
    }
  }

  /**
   * XML をパースして JSON に変換
   */
  async parseXmlToJson(xmlContent: string): Promise<unknown> {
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
      logger.error({ error }, 'XML パースエラー');
      throw error;
    }
  }

  /**
   * パースした JSON を DMARC Feedback スキーマに変換
   */
  async parseFeedback(xmlJson: unknown): Promise<Feedback> {
    logger.info('DMARC Feedback スキーマへの変換開始');

    try {
      // 型ガードで型安全性を確保
      if (typeof xmlJson !== 'object' || xmlJson === null || !('feedback' in xmlJson)) {
        throw new Error('Invalid XML JSON structure');
      }

      const feedback = (xmlJson as { feedback: Record<string, unknown> }).feedback;

      // XML の構造を Zod スキーマに合わせて変換
      const normalized = {
        version: feedback.version, // DMARC report format version (optional)
        reportMetadata: {
          orgName: (feedback.report_metadata as Record<string, unknown>).org_name,
          email: (feedback.report_metadata as Record<string, unknown>).email,
          extraContactInfo: (feedback.report_metadata as Record<string, unknown>)
            .extra_contact_info,
          reportId: String((feedback.report_metadata as Record<string, unknown>).report_id), // 数値を文字列に変換
          dateRange: {
            begin: Number(
              (
                (feedback.report_metadata as Record<string, unknown>).date_range as Record<
                  string,
                  unknown
                >
              ).begin
            ),
            end: Number(
              (
                (feedback.report_metadata as Record<string, unknown>).date_range as Record<
                  string,
                  unknown
                >
              ).end
            ),
          },
        },
        policyPublished: {
          domain: (feedback.policy_published as Record<string, unknown>).domain,
          adkim: (feedback.policy_published as Record<string, unknown>).adkim,
          aspf: (feedback.policy_published as Record<string, unknown>).aspf,
          p: (feedback.policy_published as Record<string, unknown>).p,
          sp: (feedback.policy_published as Record<string, unknown>).sp,
          pct: (feedback.policy_published as Record<string, unknown>).pct
            ? Number((feedback.policy_published as Record<string, unknown>).pct)
            : undefined,
          np: (feedback.policy_published as Record<string, unknown>).np,
        },
        record: Array.isArray(feedback.record)
          ? feedback.record.map((rec: unknown) => this.normalizeRecord(rec))
          : [this.normalizeRecord(feedback.record)],
      };

      // スキーマで検証
      const validatedFeedback = await FeedbackSchema.parseAsync(normalized);

      logger.info('Feedback スキーマ検証成功');
      return validatedFeedback;
    } catch (error) {
      logger.error({ error }, 'Feedback スキーマ検証エラー');
      throw error;
    }
  }

  /**
   * Record の正規化
   */
  private normalizeRecord(rec: unknown): unknown {
    if (typeof rec !== 'object' || rec === null) {
      throw new Error('Invalid record structure');
    }

    const record = rec as Record<string, unknown>;

    // auth_results の DKIM 処理
    const normalizeDkim = (dkim: unknown) => {
      if (!dkim) return undefined;
      const dkimArray = Array.isArray(dkim) ? dkim : [dkim];
      return dkimArray.map((d: unknown) => {
        const dkimObj = d as Record<string, unknown>;
        return {
          domain: dkimObj.domain,
          result: dkimObj.result,
        };
      });
    };

    // auth_results の SPF 処理
    const normalizeSpf = (spf: unknown) => {
      if (!spf) return undefined;
      const spfArray = Array.isArray(spf) ? spf : [spf];
      return spfArray.map((s: unknown) => {
        const spfObj = s as Record<string, unknown>;
        return {
          domain: spfObj.domain,
          result: spfObj.result,
        };
      });
    };

    const row = record.row as Record<string, unknown>;
    const policyEvaluated = row.policy_evaluated as Record<string, unknown>;
    const authResults = record.auth_results as Record<string, unknown> | undefined;

    return {
      sources: [{ ip: row.source_ip }],
      count: Number(row.count),
      policyEvaluated: {
        disposition: policyEvaluated.disposition,
        dkim: policyEvaluated.dkim,
        spf: policyEvaluated.spf,
        reasonCode: (policyEvaluated.reason as Record<string, unknown> | undefined)?.type,
      },
      authResults: {
        dkim: normalizeDkim(authResults?.dkim),
        spf: normalizeSpf(authResults?.spf),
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
      logger.error({ error }, 'サマリ生成エラー');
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
            logger.error({ error }, `ファイル処理エラー (${file})`);
            // エラーがあっても続行
            continue;
          }
        }
      }

      logger.info(`合計 ${summaries.length} 件のサマリを生成`);
      return summaries;
    } catch (error) {
      logger.error({ error }, 'メールフォルダ処理エラー');
      throw error;
    }
  }
}
