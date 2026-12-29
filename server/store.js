import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, '..', 'data');
export const AUDIO_DIR = path.join(DATA_DIR, 'audio');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function ensureDirs() {
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
}

export function loadDb() {
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    return { campaigns: [] };
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.campaigns) ? parsed : { campaigns: [] };
  } catch {
    // shortcut: resets corrupt JSON instead of migration history; back up file before altering schema
    return { campaigns: [] };
  }
}

export function saveDb(db) {
  ensureDirs();
  const tmp = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

export function newId(prefix = '') {
  return `${prefix}${crypto.randomBytes(6).toString('hex')}`;
}

export function newQrToken() {
  return crypto.randomBytes(5).toString('base64url');
}

export function findCampaign(db, campaignId) {
  return db.campaigns.find((c) => c.id === campaignId) || null;
}

export function findShopByToken(db, token) {
  for (const campaign of db.campaigns) {
    const shop = campaign.shops.find((s) => s.qrToken === token);
    if (shop) return { campaign, shop };
  }
  return null;
}
