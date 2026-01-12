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
