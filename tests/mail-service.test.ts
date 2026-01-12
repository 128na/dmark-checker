import { describe, it, expect } from 'vitest';
import { MailService } from '../src/services/mail-service';

describe('MailService', () => {
  it('should initialize with account and password', () => {
    const service = new MailService('test@example.com', 'password');
    expect(service).toBeDefined();
  });

  it('fetchMails should be callable', async () => {
    const service = new MailService('test@example.com', 'password');
    // TODO: 実装後にテストロジックを追加
    expect(service).toBeDefined();
  });
});
