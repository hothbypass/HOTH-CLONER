export const logger = {
  info: (msg: string, ...args: any[]) => console.log(`[INFO] [HOTH CLONER BOT] ${msg}`, ...args),
  warn: (msg: string, ...args: any[]) => console.warn(`[WARN] [HOTH CLONER BOT] ${msg}`, ...args),
  error: (msg: string, ...args: any[]) => console.error(`[ERROR] [HOTH CLONER BOT] ${msg}`, ...args),
  success: (msg: string, ...args: any[]) => console.log(`[SUCCESS] [HOTH CLONER BOT] ${msg}`, ...args),
};
