# メールで受信した DMARC レポートを集計する簡易ツール

## 概要

Sakura Internet のメールサーバーから DMARC レポートを取得し、集計するツールです。

## セットアップ

### 1. 依存パッケージのインストール

```bash
npm install
```

### 2. 環境変数の設定

`.env` ファイルにメール認証情報を設定します：

```
account=your-email@example.com
password=your-password
```

## 使用方法

### メール取得スクリプト

最新のメールを取得します：

```bash
npm start
```

## メール設定

メールサーバー設定参考：
https://help.sakura.ad.jp/mail/2114/?_gl=1%2Abc4p2o%2A_gcl_au%2AMTcyNjgzMTMwMC4xNzYxMzIzNjMzLjQ5NTE3MjEyNy4xNzY4MTQ3ODI1LjE3NjgxNDgxMjc.

- **ホスト**: mail.sakura.ne.jp
- **ポート**: 993 (IMAPS)
- **TLS**: 有効

## スクリプト説明

### `src/mail-fetcher.js`

Sakura Internet の IMAP サーバーに接続し、INBOX の最新メール 10 件を取得・パースするスクリプトです。

取得情報：

- 送信者（from）
- 件名（subject）
- 送信日時（date）
- 添付ファイル情報
