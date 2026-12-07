import { Router } from 'express';
import {
  getConversations,
  getConversationById,
  getOrCreateConversation,
  createGroupConversation,
  getPublicGroups,
  requestJoinGroup,
  getGroupJoinRequests,
  respondGroupJoinRequest,
  getWallpapers,
  upsertWallpaper,
  deleteWallpaper,
  updateGroupMemberRole,
  transferGroupOwnership,
} from '../controllers/conversationsController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

router.get('/', getConversations);
router.post('/', getOrCreateConversation);
router.post('/group', createGroupConversation);
router.get('/public', getPublicGroups);
router.get('/wallpapers', getWallpapers);
router.get('/:id', getConversationById);
router.post('/:id/join-request', requestJoinGroup);
router.get('/:id/join-requests', getGroupJoinRequests);
router.post('/:id/join-requests/:requestId', respondGroupJoinRequest);
router.put('/:id/wallpaper', upsertWallpaper);
router.delete('/:id/wallpaper', deleteWallpaper);
router.patch('/:id/members/:memberId/role', updateGroupMemberRole);
router.post('/:id/transfer-ownership', transferGroupOwnership);

export default router;
