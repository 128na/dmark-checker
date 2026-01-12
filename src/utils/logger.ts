import pino from 'pino';
import { promises as fs } from 'fs';
import path from 'path';

// デフォルトは何も出力しない（プロキシオブジェクトとして作成）
const loggerInstance = pino({ level: 'silent' });

/**
 * ログディレクトリを作成
 */
async function ensureLogDirectory(): Promise<void> {
  const logDir = 'log';
  try {
    await fs.access(logDir);
  } catch {
    await fs.mkdir(logDir, { recursive: true });
  }
}

/**
 * コマンド用のロガーを初期化
 */
export async function initLogger(commandName: string): Promise<void> {
  await ensureLogDirectory();

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
  const logFile = path.join('log', `${commandName}-${timestamp}.log`);

  const newLogger = pino(
    {
      level: process.env.LOG_LEVEL || 'info',
    },
    pino.destination({
      dest: logFile,
      sync: false,
      mkdir: true,
    })
  );

  // 既存のloggerオブジェクトのメソッドを新しいloggerのメソッドで置き換え
  Object.assign(loggerInstance, newLogger);

  console.log(`ログファイル: ${logFile}`);
  loggerInstance.info(`ログファイル: ${logFile}`);
}

export default loggerInstance;
