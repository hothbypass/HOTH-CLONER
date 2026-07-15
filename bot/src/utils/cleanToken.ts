/**
 * Utility to clean user tokens.
 * Trims whitespace, removes surrounding double/single quotes, and removes any 'Bot ' prefix if mistakenly entered.
 */
export function cleanToken(token: string): string {
  let cleaned = token.trim();
  
  // Remove surrounding quotes if present
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  
  // Remove "Bot " prefix if present (since this should be a user token)
  if (cleaned.toLowerCase().startsWith('bot ')) {
    cleaned = cleaned.substring(4).trim();
  }
  
  return cleaned;
}
