import { Request, Response } from 'express';
import { query } from '../config/db.js';
import { uploadFile } from '../config/supabase.js';
import { DbSticker } from '../types/index.js';

function buildMemeStickerSvg(
  line1: string,
  line2: string,
  badge: string,
  bgStart: string,
  bgEnd: string,
  accent: string
): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgStart}"/>
      <stop offset="100%" stop-color="${bgEnd}"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="204" height="204" rx="34" fill="url(#g)" stroke="${accent}" stroke-width="5"/>
  <rect x="26" y="24" width="168" height="28" rx="14" fill="rgba(0,0,0,0.35)"/>
  <text x="110" y="43" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="13" font-weight="700" fill="${accent}">${esc(badge)}</text>
  <text x="110" y="108" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="24" font-weight="900" fill="#ffffff" stroke="rgba(0,0,0,0.45)" stroke-width="1.2">${esc(line1)}</text>
  <text x="110" y="146" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="22" font-weight="900" fill="#fef08a" stroke="rgba(0,0,0,0.45)" stroke-width="1">${esc(line2)}</text>
  <text x="110" y="186" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="12" font-weight="700" fill="rgba(255,255,255,0.75)">TALK CROSS MEMES</text>
</svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

// Curated Indian Memes & Dialogues sticker pack available to all users (no emojis)
const DEFAULT_STICKERS = [
  {
    id: 'meme-kya-baat',
    name: 'Kya Baat Hai!',
    storage_url: buildMemeStickerSvg('KYA BAAT', 'HAI BHAI!', 'OP MOMENT', '#7f1d1d', '#be123c', '#fda4af'),
    is_default: true,
  },
  {
    id: 'meme-ashneer',
    name: 'Bhai Kya Kar Raha Hai Tu',
    storage_url: buildMemeStickerSvg('BHAI KYA KAR', 'RAHA HAI TU?', 'DOGLAPAN', '#312e81', '#1e1b4b', '#a5b4fc'),
    is_default: true,
  },
  {
    id: 'meme-baburao',
    name: 'Paisa Hi Paisa Hoga',
    storage_url: buildMemeStickerSvg('PAISA HI', 'PAISA HOGA!', 'BABU RAO', '#064e3b', '#047857', '#6ee7b7'),
    is_default: true,
  },
  {
    id: 'meme-seh-lenge',
    name: 'Seh Lenge Thoda',
    storage_url: buildMemeStickerSvg('SEH LENGE', 'THODA SA...', 'CONTROL', '#78350f', '#b45309', '#fde68a'),
    is_default: true,
  },
  {
    id: 'meme-aayein',
    name: 'Aayein?!',
    storage_url: buildMemeStickerSvg('AAYEIN?!', 'BAIGAN!', 'CONFUSED', '#581c87', '#7e22ce', '#e9d5ff'),
    is_default: true,
  },
  {
    id: 'meme-moye-moye',
    name: 'Moye Moye',
    storage_url: buildMemeStickerSvg('MOYE', 'MOYE', 'RIP PLAN', '#18181b', '#3f3f46', '#f43f5e'),
    is_default: true,
  },
  {
    id: 'meme-mirchi',
    name: 'Mirchi Lagi?',
    storage_url: buildMemeStickerSvg('MIRCHI', 'LAGI KYA?', 'ROASTED', '#991b1b', '#dc2626', '#fecaca'),
    is_default: true,
  },
  {
    id: 'meme-bawaal',
    name: 'Bawaal Cheez Hai',
    storage_url: buildMemeStickerSvg('BAWAAL', 'CHEEZ HAI!', 'FULL HYPE', '#0f172a', '#0369a1', '#7dd3fc'),
    is_default: true,
  },
];

export async function getStickers(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // User's custom stickers from DB
    const result = await query<DbSticker>(
      'SELECT * FROM stickers WHERE user_id = $1 ORDER BY created_at DESC',
      [currentUserId]
    );

    const customStickers = result.rows.map((st) => ({
      ...st,
      is_default: false,
    }));

    res.json({
      myStickers: customStickers,
      defaultStickers: DEFAULT_STICKERS,
    });
  } catch (error) {
    console.error('Error fetching stickers:', error);
    res.status(500).json({ error: 'Failed to fetch stickers' });
  }
}

export async function createSticker(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { name } = req.body;
    const stickerName = (name && name.trim()) || `Sticker_${Date.now().toString().slice(-4)}`;

    let storageUrl = '';

    if (req.file) {
      const ext = req.file.mimetype.split('/')[1] || 'png';
      const filePath = `stickers/${currentUserId}/${Date.now()}_sticker.${ext}`;
      storageUrl = await uploadFile('stickers', filePath, req.file.buffer, req.file.mimetype);
    } else if (req.body.imageUrl) {
      storageUrl = req.body.imageUrl;
    } else if (req.body.dataUrl) {
      // Process base64 dataUrl
      const matches = req.body.dataUrl.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (matches && matches.length === 3) {
        const mimeType = matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
        const ext = mimeType.split('/')[1] || 'png';
        const filePath = `stickers/${currentUserId}/${Date.now()}_sticker.${ext}`;
        storageUrl = await uploadFile('stickers', filePath, buffer, mimeType);
      } else {
        res.status(400).json({ error: 'Invalid data URL format' });
        return;
      }
    } else {
      res.status(400).json({ error: 'Image file, dataUrl, or imageUrl is required' });
      return;
    }

    const insertResult = await query<DbSticker>(
      `INSERT INTO stickers (user_id, name, storage_url)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [currentUserId, stickerName, storageUrl]
    );

    res.status(201).json({
      sticker: {
        ...insertResult.rows[0],
        is_default: false,
      },
    });
  } catch (error) {
    console.error('Error creating sticker:', error);
    res.status(500).json({ error: 'Failed to create sticker' });
  }
}

export async function deleteSticker(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { id: stickerId } = req.params;

    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const result = await query(
      'DELETE FROM stickers WHERE id = $1 AND user_id = $2 RETURNING id',
      [stickerId, currentUserId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Sticker not found or not owned by you' });
      return;
    }

    res.json({ success: true, stickerId });
  } catch (error) {
    console.error('Error deleting sticker:', error);
    res.status(500).json({ error: 'Failed to delete sticker' });
  }
}
