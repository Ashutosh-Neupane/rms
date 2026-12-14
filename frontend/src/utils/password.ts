/** A readable random password for a new staff account. */
export function generateRandomPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  let pwd = '';
  for (let i = 0; i < 8; i += 1) {
    pwd += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `Pass@${pwd}`;
}
