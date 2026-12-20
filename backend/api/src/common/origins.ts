/** Allowed browser origins, from WEB_ORIGIN (comma separated). */
export function webOrigins(): string[] {
  return (process.env.WEB_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
}
