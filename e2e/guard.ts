/** The tests save, pay and delete things. They must never touch the real restaurant site. */
const REAL_SITES = ['ury.localhost', 'trevo.localhost'];

export function checkedBaseUrl(): string {
  const raw = process.env.E2E_BASE_URL;
  if (!raw) throw new Error('Set E2E_BASE_URL to a throwaway copy, e.g. http://trevo-e2e.localhost:8050 (see e2e/README.md).');
  const host = new URL(raw).hostname;
  if (REAL_SITES.includes(host)) throw new Error(`REFUSED: ${host} is the real site. Run the tests on a throwaway copy.`);
  if (!/^trevo-[a-z0-9-]+\.localhost$/.test(host)) {
    throw new Error(`REFUSED: ${host} is not named like a throwaway copy (trevo-<name>.localhost).`);
  }
  return raw.replace(/\/$/, '');
}
