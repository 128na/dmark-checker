# メールで受信した DMARC レポートを集計する簡易ツール

## 概要

IMAP対応メールサーバーから DMARC レポート（ZIP形式）を取得し、XML形式のレポートを解析・集計するツールです。
月別にレポートを集計し、JSON形式で保存します。

## 特徴

- **IMAP対応**: IMAP対応メールサーバーから自動取得
- **XML解析**: DMARC XML レポートを自動解析・検証（Zod）
- **月別集計**: 月単位で自動集計・JSON保存
- **柔軟な表示**: 期間別（全期間/年/月）でフィルタリング表示
- **ログ記録**: 全処理をログファイルに記録
- **型安全**: TypeScript + 厳密な型チェック

## 動作環境

- **Node.js**: 22.x
- **TypeScript**: 5.3.3以上

## セットアップ

### 1. 依存パッケージのインストール

```bash
npm install
```

### 2. 環境変数の設定

\`.\env\` ファイルにメール認証情報を設定します：

```env
host=mail.example.com
port=993
account=your-email@example.com
password=your-password
```

## 使用方法

### コマンド一覧

便利なnpm scriptsが定義されています：

#### ダウンロード

```bash
npm run download              # 新しいレポートをダウンロード
npm run download:all          # 全レポートをダウンロード
```

#### 集計

```bash
npm run aggregate             # 全期間を集計
npm run aggregate:year        # 年単位で集計
npm run aggregate:month       # 月単位で集計
```

#### 表示

```bash
npm run display               # 全期間の集計結果を表示
npm run display:year          # 年単位で集計結果を表示
npm run display:month         # 月単位で集計結果を表示
```

### オプション

各コマンドで以下のオプションが使用できます：

- \`-p, --period\`: 集計期間 (\`all\` | \`year\` | \`month\`)
- \`-y, --year\`: 対象年（YYYY形式）
- \`-m, --month\`: 対象月（MM形式、1-12）

#### 使用例

```bash
# 2025年12月のレポートのみダウンロード
npm run download -- -y 2025 -m 12

# 2025年全体を集計
npm run aggregate -- -p year -y 2025

# 2025年12月の集計結果を表示
npm run display:month -- -y 2025 -m 12
```

## ディレクトリ構成

```
dmark-checker/
├── src/
│   ├── commands/           # CLIコマンド実装
│   │   ├── download.ts         # メール取得コマンド
│   │   ├── aggregate.ts        # 集計コマンド
│   │   └── display.ts          # 表示コマンド
│   ├── services/           # ビジネスロジック
│   │   ├── mail-service.ts     # メール取得機能
│   │   ├── dmarc-parser.ts     # DMARC XML解析
│   │   └── report-service.ts   # 集計・表示機能
│   ├── types/              # TypeScript型定義
│   │   └── dmarc-schema.ts     # Zod スキーマ定義
│   ├── utils/              # ユーティリティ
│   │   ├── config.ts           # 環境変数読み込み
│   │   └── logger.ts           # ロギング機能
│   └── cli.ts              # CLI エントリーポイント
├── mail/                   # ダウンロード済みメール（IMAP形式）
├── reports/                # 集計済みレポート（JSON形式）
│   └── YYYY/MM/summary.json    # 月別サマリー
├── log/                    # 実行ログ（JSON形式）
├── eslint.config.mjs       # ESLint設定（Flat Config）
├── package.json
├── tsconfig.json
└── README.md
```

## 出力形式

### レポートJSONファイル（reports/YYYY/MM/summary.json）

```json
{
  "organization": "example.com",
  "dateRange": {
    "begin": "2025-12-01",
    "end": "2025-12-31"
  },
  "totalMessages": 100,
  "passCount": 98,
  "failCount": 2,
  "noneCount": 0,
  "dkimPassCount": 98,
  "spfPassCount": 100,
  "recordCount": 25
}
```

### 集計結果の表示例

```
================================================================================
DMARC レポート集計結果
================================================================================

期間: 2025-12-01 ～ 2025-12-31
集計単位: month

【統計情報】
  対象組織数: 1
  総メール数: 100
  認証成功数: 98
  認証失敗数: 2
  成功率: 98.00%

【期間別集計】
  2025-12-01:
    レポート数: 1
    送信数: 25
    成功数: 24
    失敗数: 1
    成功率: 96.00%
  ...
```

## 技術スタック

### 依存パッケージ

| パッケージ | バージョン | 用途                   |
| ---------- | ---------- | ---------------------- |
| commander  | 14.0.2     | CLIフレームワーク      |
| imap       | 0.8.19     | IMAP通信               |
| mailparser | 3.6.7      | メール解析             |
| xml2js     | 0.6.2      | XML→JSON変換           |
| zod        | 4.3.5      | スキーマバリデーション |
| pino       | 10.1.1     | ロギング               |
| lodash-es  | 4.17.21    | ユーティリティ         |

### 開発依存パッケージ

| パッケージ         | バージョン | 用途                 |
| ------------------ | ---------- | -------------------- |
| typescript         | 5.3.3      | 型チェック           |
| eslint             | 9.39.2     | コード品質チェック   |
| @typescript-eslint | 8.19.1     | TypeScript向けeslint |
| vitest             | 4.0.16     | テストフレームワーク |
| ts-node            | 10.9.2     | TypeScript実行       |
| pino-pretty        | 13.1.3     | ログフォーマッタ     |
| prettier           | 3.1.1      | コードフォーマッタ   |

## 開発

### lintチェック

```bash
npm run lint
```

### コードフォーマット

```bash
npm run format
```

### ビルド

```bash
npm run build
```

### テスト実行

```bash
npm run test
```

## トラブルシューティング

### IMAP接続エラー

- ホスト、ポート、メールアドレス、パスワードを確認してください
- IMAP対応のメールサーバーを使用しているか確認してください
- ファイアウォール設定でポート993（IMAPS）がブロックされていないか確認してください

### XML解析エラー

- ダウンロードされたメールが破損していないか確認してください
- DMARCレポートの形式が正しいか確認してください

### ログファイルの確認

実行ログは \`log/\` ディレクトリに JSON形式で保存されます：

```bash
# 最新のログを表示
cat log/display-*.log | tail -n 10
```

## ライセンス

MIT

## 備考

- 初回実行時は \`mail/\` ディレクトリが自動作成されます
- 集計結果は \`reports/\` ディレクトリに年月ごとに保存されます
- ログは \`log/\` ディレクトリに実行日時付きのファイル名で保存されます
- 環境変数は \`.\env\` ファイルまたはシステム環境変数から読み込まれます
