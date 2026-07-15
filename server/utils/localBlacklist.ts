import fs from 'fs';
import path from 'path';

export interface BlacklistEntry {
  guild_id: string;
  reason: string | null;
  added_by: string | null;
  created_at: string;
}

const FILE_PATH = path.resolve(process.cwd(), 'server', 'blacklist.json');

function ensureFile() {
  const dir = path.dirname(FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(FILE_PATH)) {
    fs.writeFileSync(FILE_PATH, JSON.stringify([], null, 2), 'utf-8');
  }
}

export function getLocalBlacklist(): BlacklistEntry[] {
  ensureFile();
  try {
    const content = fs.readFileSync(FILE_PATH, 'utf-8');
    return JSON.parse(content) as BlacklistEntry[];
  } catch {
    return [];
  }
}

export function saveLocalBlacklist(entries: BlacklistEntry[]) {
  ensureFile();
  fs.writeFileSync(FILE_PATH, JSON.stringify(entries, null, 2), 'utf-8');
}
