import { Request, Response } from 'express';
import { z } from 'zod';
import { query, getClient } from '../config/db.js';

const createGroupSchema = z.object({
  title: z.string().min(1).max(100),
  memberIds: z.array(z.string().uuid()).optional().default([]),
  groupImage: z.string().optional().nullable(),
  isPublic: z.boolean().optional().default(false),
  category: z.string().min(1).max(40).optional().default('General'),
  description: z.string().max(255).optional().nullable(),
});

const wallpaperSchema = z.object({
  dataUrl: z.string().min(1),
  overlayDim: z.number().min(0).max(1).optional().default(0.65),
  blur: z.number().min(0).max(20).optional().default(0),
  deviceSettings: z.record(z.any()).optional().default({}),
});

export async function getConversations(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const sql = `
      SELECT 
        c.id,
        c.is_group,
        c.title AS group_title,
        c.group_image,
        c.created_by AS group_created_by,
        c.is_public,
        c.category,
        c.description,
        cm.role AS my_role,
        c.created_at,
        c.updated_at,
        -- 1-on-1 Other user info (null for groups)
        u.id AS other_user_id,
        u.username AS other_username,
        u.display_name AS other_display_name,
        u.profile_image AS other_profile_image,
        u.online_status AS other_online_status,
        u.last_seen AS other_last_seen,
        u.bio AS other_bio,
        -- Total members count
        COUNT(DISTINCT all_cm.user_id) AS members_count,
        -- Last message info
        lm.id AS last_message_id,
        lm.content AS last_message_content,
        lm.message_type AS last_message_type,
        lm.sender_id AS last_message_sender_id,
        lm_user.display_name AS last_message_sender_name,
        lm.created_at AS last_message_created_at,
        lm.deleted_at AS last_message_deleted_at,
        EXISTS (
          SELECT 1 FROM message_reads mr
          WHERE mr.message_id = lm.id AND mr.user_id != $1
        ) AS last_message_is_read,
        (
          EXISTS (
            SELECT 1 FROM message_reads mr
            WHERE mr.message_id = lm.id AND mr.user_id != $1
          ) OR EXISTS (
            SELECT 1 FROM conversation_members ocm
            JOIN users ou ON ou.id = ocm.user_id
            WHERE ocm.conversation_id = c.id
              AND ocm.user_id != $1
              AND (ou.online_status = TRUE OR ou.last_seen >= lm.created_at)
          )
        ) AS last_message_is_delivered,
        -- Unread messages count for current user
        COUNT(DISTINCT unread.id) AS unread_count,
        -- Pending join requests count (only meaningful for admins of public groups)
        (
          SELECT COUNT(*) FROM group_join_requests gjr
          WHERE gjr.conversation_id = c.id AND gjr.status = 'pending'
        ) AS pending_requests_count
      FROM conversation_members cm
      JOIN conversations c ON c.id = cm.conversation_id
      -- Join all members for member count
      JOIN conversation_members all_cm ON all_cm.conversation_id = c.id
      -- Left join to get the other member in 1-on-1 chats
      LEFT JOIN conversation_members other_cm ON other_cm.conversation_id = c.id AND other_cm.user_id != $1 AND c.is_group = false
      LEFT JOIN users u ON u.id = other_cm.user_id
      -- Left join to get the latest message
      LEFT JOIN LATERAL (
        SELECT id, content, message_type, sender_id, created_at, deleted_at
        FROM messages
        WHERE conversation_id = c.id
        ORDER BY created_at DESC
        LIMIT 1
      ) lm ON true
      LEFT JOIN users lm_user ON lm_user.id = lm.sender_id
      -- Left join to count unread messages
      LEFT JOIN messages unread ON unread.conversation_id = c.id 
        AND unread.sender_id != $1 
        AND unread.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM message_reads mr 
          WHERE mr.message_id = unread.id AND mr.user_id = $1
        )
      WHERE cm.user_id = $1
      GROUP BY 
        c.id, c.is_group, c.title, c.group_image, c.created_by, c.is_public, c.category, c.description, cm.role, c.created_at, c.updated_at,
        u.id, u.username, u.display_name, u.profile_image, u.online_status, u.last_seen, u.bio,
        lm.id, lm.content, lm.message_type, lm.sender_id, lm_user.display_name, lm.created_at, lm.deleted_at
      ORDER BY COALESCE(lm.created_at, c.updated_at) DESC
    `;

    const result = await query(sql, [currentUserId]);

    const conversations = result.rows.map((row) => {
      const isGroup = !!row.is_group;
      return {
        id: row.id,
        is_group: isGroup,
        title: row.group_title,
        group_image: row.group_image,
        created_by: row.group_created_by,
        is_public: !!row.is_public,
        category: row.category || 'General',
        description: row.description || null,
        my_role: row.my_role === 'owner' || row.group_created_by === currentUserId ? 'owner' : (row.my_role || 'member'),
        pending_requests_count:
          row.my_role === 'owner' || row.my_role === 'admin' || row.group_created_by === currentUserId
            ? parseInt(row.pending_requests_count || '0', 10)
            : 0,
        created_at: row.created_at,
        updated_at: row.updated_at,
        members_count: parseInt(row.members_count || '2', 10),
        other_user: isGroup
          ? {
              id: `group_${row.id}`,
              username: `group_${row.id.substring(0, 6)}`,
              display_name: row.group_title || 'Group Chat',
              profile_image: row.group_image || null,
              online_status: false,
              last_seen: row.updated_at,
              bio: `Group • ${row.members_count} members`,
            }
          : {
              id: row.other_user_id,
              username: row.other_username,
              display_name: row.other_display_name,
              profile_image: row.other_profile_image,
              online_status: row.other_online_status,
              last_seen: row.other_last_seen,
              bio: row.other_bio,
            },
        last_message: row.last_message_id
          ? {
              id: row.last_message_id,
              content: row.last_message_deleted_at ? 'This message was deleted' : row.last_message_content,
              message_type: row.last_message_type,
              sender_id: row.last_message_sender_id,
              sender_name: row.last_message_sender_name,
              created_at: row.last_message_created_at,
              is_deleted: !!row.last_message_deleted_at,
              is_read: !!row.last_message_is_read,
              is_delivered: !!row.last_message_is_delivered,
            }
          : null,
        unread_count: parseInt(row.unread_count || '0', 10),
      };
    });

    res.json({ conversations });
  } catch (error) {
    console.error('Error getting conversations:', error);
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
}

export async function getConversationById(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { id } = req.params;

    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // Verify membership
    const membership = await query(
      'SELECT * FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
      [id, currentUserId]
    );

    if (membership.rows.length === 0) {
      res.status(403).json({ error: 'You are not a member of this conversation' });
      return;
    }

    // Fetch conversation details
    const convResult = await query(
      'SELECT id, is_group, title, group_image, created_by, is_public, category, description, created_at, updated_at FROM conversations WHERE id = $1',
      [id]
    );

    if (convResult.rows.length === 0) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }

    const conv = convResult.rows[0];
    const isGroup = !!conv.is_group;

    // Fetch all members
    const membersResult = await query(
      `SELECT u.id, u.username, u.display_name, u.profile_image, u.online_status, u.last_seen, cm.role
       FROM conversation_members cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.conversation_id = $1
       ORDER BY cm.joined_at ASC`,
      [id]
    );

    const members = membersResult.rows.map((m) => ({
      id: m.id,
      username: m.username,
      display_name: m.display_name,
      profile_image: m.profile_image,
      online_status: m.online_status,
      last_seen: m.last_seen,
      role: conv.created_by === m.id || m.role === 'owner' ? 'owner' : (m.role || 'member'),
    }));

    const otherMember = members.find((m) => m.id !== currentUserId) || members[0];

    res.json({
      conversation: {
        id: conv.id,
        is_group: isGroup,
        title: conv.title,
        group_image: conv.group_image,
        created_by: conv.created_by,
        is_public: !!conv.is_public,
        category: conv.category || 'General',
        description: conv.description || null,
        my_role:
          conv.created_by === currentUserId || membership.rows[0].role === 'owner'
            ? 'owner'
            : (membership.rows[0].role || 'member'),
        created_at: conv.created_at,
        updated_at: conv.updated_at,
        members,
        other_user: isGroup
          ? {
              id: `group_${conv.id}`,
              username: `group_${conv.id.substring(0, 6)}`,
              display_name: conv.title || 'Group Chat',
              profile_image: conv.group_image || null,
              online_status: false,
              last_seen: conv.updated_at,
              bio: `Group • ${members.length} members`,
            }
          : {
              id: otherMember.id,
              username: otherMember.username,
              display_name: otherMember.display_name,
              profile_image: otherMember.profile_image,
              online_status: otherMember.online_status,
              last_seen: otherMember.last_seen,
              bio: '',
            },
      },
    });
  } catch (error) {
    console.error('Error getting conversation by id:', error);
    res.status(500).json({ error: 'Failed to fetch conversation' });
  }
}

export async function createGroupConversation(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const parsed = createGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
      return;
    }

    const { title, memberIds, groupImage, isPublic, category, description } = parsed.data;

    // Filter out duplicates and current user
    const uniqueMemberIds = Array.from(new Set(memberIds.filter((id) => id !== currentUserId)));
    if (!isPublic && uniqueMemberIds.length === 0) {
      res.status(400).json({ error: 'Private groups must include at least one friend' });
      return;
    }

    const client = await getClient();
    try {
      await client.query('BEGIN');

      // Create group conversation
      const insertConv = await client.query(
        `INSERT INTO conversations (is_group, title, group_image, created_by, is_public, category, description)
         VALUES (true, $1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          title.trim(),
          groupImage || null,
          currentUserId,
          !!isPublic,
          category.trim() || 'General',
          description?.trim() || null,
        ]
      );
      const convId = insertConv.rows[0].id;

      // Add creator as owner (first admin)
      await client.query(
        `INSERT INTO conversation_members (conversation_id, user_id, role)
         VALUES ($1, $2, 'owner')`,
        [convId, currentUserId]
      );

      // Add members
      for (const memberId of uniqueMemberIds) {
        await client.query(
          `INSERT INTO conversation_members (conversation_id, user_id, role)
           VALUES ($1, $2, 'member')`,
          [convId, memberId]
        );
      }

      await client.query('COMMIT');
      res.status(201).json({ conversationId: convId, created: true });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error creating group conversation:', error);
    res.status(500).json({ error: 'Failed to create group conversation' });
  }
}

export async function getOrCreateConversation(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { targetUserId } = req.body;

    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (!targetUserId) {
      res.status(400).json({ error: 'targetUserId is required' });
      return;
    }

    if (targetUserId === currentUserId) {
      res.status(400).json({ error: 'Cannot create conversation with yourself' });
      return;
    }

    // Verify friendship exists before creating conversation
    const friendship = await query(
      'SELECT id FROM friendships WHERE user_id = $1 AND friend_id = $2',
      [currentUserId, targetUserId]
    );

    if (friendship.rows.length === 0) {
      res.status(403).json({ error: 'You must be friends with this user to start a conversation' });
      return;
    }

    // Check if 1-on-1 conversation already exists
    const existing = await query(
      `SELECT cm1.conversation_id 
       FROM conversation_members cm1
       JOIN conversation_members cm2 ON cm1.conversation_id = cm2.conversation_id
       JOIN conversations c ON c.id = cm1.conversation_id
       WHERE cm1.user_id = $1 AND cm2.user_id = $2 AND c.is_group = false`,
      [currentUserId, targetUserId]
    );

    if (existing.rows.length > 0) {
      const convId = existing.rows[0].conversation_id;
      res.json({ conversationId: convId, created: false });
      return;
    }

    // Create new 1-on-1 conversation
    const client = await getClient();
    try {
      await client.query('BEGIN');
      const newConv = await client.query('INSERT INTO conversations (is_group) VALUES (false) RETURNING id');
      const convId = newConv.rows[0].id;

      await client.query(
        'INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2), ($1, $3)',
        [convId, currentUserId, targetUserId]
      );

      await client.query('COMMIT');
      res.status(201).json({ conversationId: convId, created: true });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error creating conversation:', error);
    res.status(500).json({ error: 'Failed to create or get conversation' });
  }
}

export async function getPublicGroups(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const categoryFilter = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const searchQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const params: any[] = [currentUserId];
    const conditions: string[] = ['c.is_group = true', 'c.is_public = true'];

    if (categoryFilter && categoryFilter !== 'All') {
      params.push(categoryFilter);
      conditions.push(`LOWER(COALESCE(c.category, 'General')) = LOWER($${params.length})`);
    }

    if (searchQuery) {
      params.push(`%${searchQuery}%`);
      conditions.push(`(c.title ILIKE $${params.length} OR COALESCE(c.description, '') ILIKE $${params.length})`);
    }

    const sql = `
      SELECT
        c.id,
        c.title,
        c.group_image,
        COALESCE(c.category, 'General') AS category,
        c.description,
        c.created_by,
        c.created_at,
        COUNT(DISTINCT cm.user_id) AS members_count,
        EXISTS (
          SELECT 1 FROM conversation_members my_cm
          WHERE my_cm.conversation_id = c.id AND my_cm.user_id = $1
        ) AS is_member,
        (
          SELECT gjr.status FROM group_join_requests gjr
          WHERE gjr.conversation_id = c.id AND gjr.user_id = $1
          LIMIT 1
        ) AS join_request_status
      FROM conversations c
      LEFT JOIN conversation_members cm ON cm.conversation_id = c.id
      WHERE ${conditions.join(' AND ')}
      GROUP BY c.id, c.title, c.group_image, c.category, c.description, c.created_by, c.created_at
      ORDER BY members_count DESC, c.created_at DESC
      LIMIT 60
    `;

    const result = await query(sql, params);
    const groups = result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      group_image: row.group_image,
      category: row.category,
      description: row.description,
      created_by: row.created_by,
      created_at: row.created_at,
      members_count: parseInt(row.members_count || '1', 10),
      is_member: !!row.is_member,
      join_request_status: row.join_request_status || 'none',
    }));

    res.json({ groups });
  } catch (error) {
    console.error('Error fetching public groups:', error);
    res.status(500).json({ error: 'Failed to fetch public groups' });
  }
}

export async function requestJoinGroup(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { id } = req.params;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const convRes = await query(
      'SELECT id, is_group, is_public FROM conversations WHERE id = $1',
      [id]
    );
    if (convRes.rows.length === 0 || !convRes.rows[0].is_group || !convRes.rows[0].is_public) {
      res.status(404).json({ error: 'Public group not found' });
      return;
    }

    const memberCheck = await query(
      'SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
      [id, currentUserId]
    );
    if (memberCheck.rows.length > 0) {
      res.json({ status: 'approved', alreadyMember: true });
      return;
    }

    await query(
      `INSERT INTO group_join_requests (conversation_id, user_id, status, updated_at)
       VALUES ($1, $2, 'pending', NOW())
       ON CONFLICT (conversation_id, user_id)
       DO UPDATE SET status = 'pending', updated_at = NOW()`,
      [id, currentUserId]
    );

    res.status(201).json({ status: 'pending', message: 'Join request sent to group admin' });
  } catch (error) {
    console.error('Error requesting to join group:', error);
    res.status(500).json({ error: 'Failed to send join request' });
  }
}

export async function getGroupJoinRequests(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { id } = req.params;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const adminCheck = await query(
      `SELECT cm.role, c.created_by
       FROM conversation_members cm
       JOIN conversations c ON c.id = cm.conversation_id
       WHERE cm.conversation_id = $1 AND cm.user_id = $2`,
      [id, currentUserId]
    );
    const callerRole = adminCheck.rows[0]?.role;
    const isCallerOwnerOrAdmin =
      adminCheck.rows.length > 0 &&
      (callerRole === 'owner' || callerRole === 'admin' || adminCheck.rows[0].created_by === currentUserId);
    if (!isCallerOwnerOrAdmin) {
      res.status(403).json({ error: 'Only group admins or owner can view join requests' });
      return;
    }

    const result = await query(
      `SELECT gjr.id, gjr.user_id, gjr.status, gjr.created_at,
              u.username, u.display_name, u.profile_image, u.bio
       FROM group_join_requests gjr
       JOIN users u ON u.id = gjr.user_id
       WHERE gjr.conversation_id = $1 AND gjr.status = 'pending'
       ORDER BY gjr.created_at ASC`,
      [id]
    );

    res.json({ requests: result.rows });
  } catch (error) {
    console.error('Error fetching group join requests:', error);
    res.status(500).json({ error: 'Failed to fetch join requests' });
  }
}

export async function respondGroupJoinRequest(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { id, requestId } = req.params;
    const { action } = req.body as { action?: 'approve' | 'reject' };

    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (action !== 'approve' && action !== 'reject') {
      res.status(400).json({ error: 'Action must be approve or reject' });
      return;
    }

    const adminCheck = await query(
      `SELECT cm.role, c.created_by
       FROM conversation_members cm
       JOIN conversations c ON c.id = cm.conversation_id
       WHERE cm.conversation_id = $1 AND cm.user_id = $2`,
      [id, currentUserId]
    );
    const callerRole = adminCheck.rows[0]?.role;
    const isCallerOwnerOrAdmin =
      adminCheck.rows.length > 0 &&
      (callerRole === 'owner' || callerRole === 'admin' || adminCheck.rows[0].created_by === currentUserId);
    if (!isCallerOwnerOrAdmin) {
      res.status(403).json({ error: 'Only group admins or owner can approve or reject requests' });
      return;
    }

    const client = await getClient();
    try {
      await client.query('BEGIN');

      const reqRes = await client.query(
        `UPDATE group_join_requests
         SET status = $1, updated_at = NOW()
         WHERE id = $2 AND conversation_id = $3
         RETURNING user_id`,
        [action === 'approve' ? 'approved' : 'rejected', requestId, id]
      );

      if (reqRes.rows.length === 0) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'Join request not found' });
        return;
      }

      if (action === 'approve') {
        const requesterId = reqRes.rows[0].user_id;
        await client.query(
          `INSERT INTO conversation_members (conversation_id, user_id, role)
           VALUES ($1, $2, 'member')
           ON CONFLICT (conversation_id, user_id) DO NOTHING`,
          [id, requesterId]
        );
      }

      await client.query('COMMIT');
      res.json({ success: true, status: action === 'approve' ? 'approved' : 'rejected' });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error responding to join request:', error);
    res.status(500).json({ error: 'Failed to process join request' });
  }
}

export async function getWallpapers(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const result = await query(
      `SELECT conversation_id, data_url, overlay_dim, blur, device_settings, updated_at
       FROM chat_wallpapers
       WHERE user_id = $1`,
      [currentUserId]
    );

    const wallpapers = result.rows.map((row) => ({
      conversationId: row.conversation_id,
      dataUrl: row.data_url,
      overlayDim: Number(row.overlay_dim ?? 0.65),
      blur: Number(row.blur ?? 0),
      deviceSettings: row.device_settings || {},
      updatedAt: row.updated_at,
    }));

    res.json({ wallpapers });
  } catch (error) {
    console.error('Error fetching synced wallpapers:', error);
    res.status(500).json({ error: 'Failed to fetch wallpapers' });
  }
}

export async function upsertWallpaper(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { id } = req.params;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const parsed = wallpaperSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid wallpaper payload', details: parsed.error.issues });
      return;
    }

    const { dataUrl, overlayDim, blur, deviceSettings } = parsed.data;

    const result = await query(
      `INSERT INTO chat_wallpapers (user_id, conversation_id, data_url, overlay_dim, blur, device_settings, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, NOW())
       ON CONFLICT (user_id, conversation_id)
       DO UPDATE SET
         data_url = EXCLUDED.data_url,
         overlay_dim = EXCLUDED.overlay_dim,
         blur = EXCLUDED.blur,
         device_settings = EXCLUDED.device_settings,
         updated_at = NOW()
       RETURNING conversation_id, data_url, overlay_dim, blur, device_settings, updated_at`,
      [currentUserId, id, dataUrl, overlayDim, blur, JSON.stringify(deviceSettings)]
    );

    const row = result.rows[0];
    res.json({
      wallpaper: {
        conversationId: row.conversation_id,
        dataUrl: row.data_url,
        overlayDim: Number(row.overlay_dim ?? 0.65),
        blur: Number(row.blur ?? 0),
        deviceSettings: row.device_settings || {},
        updatedAt: row.updated_at,
      },
    });
  } catch (error) {
    console.error('Error saving synced wallpaper:', error);
    res.status(500).json({ error: 'Failed to save wallpaper' });
  }
}

export async function deleteWallpaper(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { id } = req.params;
    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    await query(
      'DELETE FROM chat_wallpapers WHERE user_id = $1 AND conversation_id = $2',
      [currentUserId, id]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting synced wallpaper:', error);
    res.status(500).json({ error: 'Failed to delete wallpaper' });
  }
}

export async function updateGroupMemberRole(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { id, memberId } = req.params;
    const { role } = req.body as { role?: 'admin' | 'member' };

    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (role !== 'admin' && role !== 'member') {
      res.status(400).json({ error: 'Role must be admin or member' });
      return;
    }

    const convRes = await query(
      `SELECT c.id, c.is_group, c.created_by, cm.role AS caller_role
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = $2
       WHERE c.id = $1`,
      [id, currentUserId]
    );

    if (convRes.rows.length === 0 || !convRes.rows[0].is_group) {
      res.status(404).json({ error: 'Group not found' });
      return;
    }

    const conv = convRes.rows[0];
    const isCallerPrivileged =
      conv.created_by === currentUserId || conv.caller_role === 'owner' || conv.caller_role === 'admin';

    if (!isCallerPrivileged) {
      res.status(403).json({ error: 'Only group owner or admins can change member roles' });
      return;
    }

    const targetRes = await query(
      'SELECT role FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
      [id, memberId]
    );
    if (targetRes.rows.length === 0) {
      res.status(404).json({ error: 'Member not found in this group' });
      return;
    }

    if (conv.created_by === memberId || targetRes.rows[0].role === 'owner') {
      res.status(400).json({ error: 'Cannot demote the group owner. Transfer ownership first.' });
      return;
    }

    await query(
      'UPDATE conversation_members SET role = $1 WHERE conversation_id = $2 AND user_id = $3',
      [role, id, memberId]
    );

    res.json({ success: true, memberId, role });
  } catch (error) {
    console.error('Error updating group member role:', error);
    res.status(500).json({ error: 'Failed to update member role' });
  }
}

export async function transferGroupOwnership(req: Request, res: Response): Promise<void> {
  try {
    const currentUserId = req.user?.id;
    const { id } = req.params;
    const { targetUserId } = req.body as { targetUserId?: string };

    if (!currentUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (!targetUserId || targetUserId === currentUserId) {
      res.status(400).json({ error: 'Valid targetUserId (another group member) is required' });
      return;
    }

    const convRes = await query(
      `SELECT c.id, c.is_group, c.created_by, cm.role AS caller_role
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = $2
       WHERE c.id = $1`,
      [id, currentUserId]
    );

    if (convRes.rows.length === 0 || !convRes.rows[0].is_group) {
      res.status(404).json({ error: 'Group not found' });
      return;
    }

    const conv = convRes.rows[0];
    const isCallerOwner = conv.created_by === currentUserId || conv.caller_role === 'owner';
    if (!isCallerOwner) {
      res.status(403).json({ error: 'Only the group owner can transfer ownership' });
      return;
    }

    const targetCheck = await query(
      'SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
      [id, targetUserId]
    );
    if (targetCheck.rows.length === 0) {
      res.status(404).json({ error: 'Target user must be a member of the group' });
      return;
    }

    const client = await getClient();
    try {
      await client.query('BEGIN');

      await client.query('UPDATE conversations SET created_by = $1 WHERE id = $2', [targetUserId, id]);
      await client.query(
        `UPDATE conversation_members SET role = 'owner' WHERE conversation_id = $1 AND user_id = $2`,
        [id, targetUserId]
      );
      await client.query(
        `UPDATE conversation_members SET role = 'admin' WHERE conversation_id = $1 AND user_id = $2`,
        [id, currentUserId]
      );

      await client.query('COMMIT');
      res.json({ success: true, newOwnerId: targetUserId });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Error transferring group ownership:', error);
    res.status(500).json({ error: 'Failed to transfer ownership' });
  }
}
