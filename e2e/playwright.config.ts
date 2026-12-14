import { defineConfig } from '@playwright/test';
import { checkedBaseUrl } from './guard';

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: checkedBaseUrl(), trace: 'retain-on-failure' },
});
