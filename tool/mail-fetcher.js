const Imap = require('imap');
const { simpleParser } = require('mailparser');
require('dotenv').config();

function parseEmail(stream) {
    return new Promise((resolve, reject) => {
        simpleParser(stream, (err, parsed) => {
            if (err) reject(err);
            else resolve(parsed);
        });
    });
}

async function main() {
    try {
        console.log('メールサーバーに接続中...');

        const imap = new Imap({
            user: process.env.account,
            password: process.env.password,
            host: process.env.host,
            port: parseInt(process.env.port, 10),
            tls: true,
            tlsOptions: { rejectUnauthorized: false }
        });

        imap.on('error', (err) => {
            console.error('✗ 接続エラー:', err.message);
            process.exit(1);
        });

        imap.on('end', () => {
            console.log('\n接続を切断しました');
        });

        imap.on('ready', async () => {
            console.log('✓ サーバーに接続しました');

            imap.openBox('INBOX', false, async (err, box) => {
                if (err) {
                    console.error('✗ INBOX開きエラー:', err.message);
                    imap.end();
                    process.exit(1);
                }

                console.log(`✓ INBOX: ${box.messages.total} 件のメール\n`);

                // メールがない場合
                if (box.messages.total === 0) {
                    console.log('メールがありません');
                    imap.end();
                    return;
                }

                // 最新のメール10件を取得
                const count = Math.min(10, box.messages.total);
                const from = box.messages.total - count + 1;
                const to = box.messages.total;
                const range = `${from}:${to}`;

                const f = imap.seq.fetch(range, { bodies: '' });
                const emails = [];

                f.on('message', (msg, seqno) => {
                    msg.on('body', async (stream) => {
                        try {
                            const parsed = await parseEmail(stream);
                            emails.push({
                                seqno,
                                from: parsed.from ? parsed.from.text : 'Unknown',
                                subject: parsed.subject || '(件名なし)',
                                date: parsed.date,
                                hasAttachment: parsed.attachments.length > 0,
                                attachmentCount: parsed.attachments.length
                            });
                        } catch (err) {
                            console.error(`✗ メール${seqno}の解析エラー:`, err.message);
                        }
                    });
                });

                f.on('error', (err) => {
                    console.error('✗ フェッチエラー:', err.message);
                    imap.end();
                    process.exit(1);
                });

                f.on('end', () => {
                    setTimeout(() => {
                        console.log('取得したメール:');
                        console.log(JSON.stringify(emails, null, 2));
                        imap.end();
                    }, 500);
                });
            });
        });

        imap.connect();

    } catch (error) {
        console.error('エラー:', error.message);
        process.exit(1);
    }
}

main();
