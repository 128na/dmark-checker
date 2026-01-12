import { describe, it, expect } from 'vitest';
import { DmarcParser } from '../src/services/dmarc-parser';

describe('DmarcParser', () => {
  it('should initialize', () => {
    const parser = new DmarcParser();
    expect(parser).toBeDefined();
  });

  it('parseReport should be callable', async () => {
    const parser = new DmarcParser();
    // TODO: 実装後にテストロジックを追加
    expect(parser).toBeDefined();
  });
});
