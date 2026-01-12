import dotenv from 'dotenv';

dotenv.config();

export interface Config {
  host: string;
  port: number;
  account: string;
  password: string;
}

/**
 * 環境変数から設定を読み込む
 */
export function loadConfig(): Config {
  const host = process.env.host;
  const port = process.env.port;
  const account = process.env.account;
  const password = process.env.password;

  if (!host || !port || !account || !password) {
    throw new Error(
      '環境変数が設定されていません。.env ファイルを確認してください。\n' +
        '必要な変数: host, port, account, password'
    );
  }

  return {
    host,
    port: parseInt(port, 10),
    account,
    password,
  };
}
