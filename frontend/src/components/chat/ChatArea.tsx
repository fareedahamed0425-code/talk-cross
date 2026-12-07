import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.js';
import { useChat } from '../../context/ChatContext.js';
import { useSocket } from '../../context/SocketContext.js';
import { api } from '../../services/api.js';
import { Conversation, ConversationMember, GroupJoinRequest } from '../../types/index.js';
import { ChatHeader } from './ChatHeader.js';
import { MessageList } from './MessageList.js';
import { ChatComposer } from './ChatComposer.js';
import { ImagePreviewModal } from './ImagePreviewModal.js';
import { ChatWallpaperModal } from './ChatWallpaperModal.js';
import {
  useChatWallpaper,
  useWallpaperDeviceType,
  getDeviceWallpaperConfig,
} from '../../utils/chatWallpaperStorage.js';
import { resolveMediaUrl, getAvatarFallbackColor, getInitials } from '../../utils/format.js';
import { EmptyState } from '../common/EmptyState.js';
import {
  ChatBubbleIcon,
  PinRightIcon,
  ChevronLeftIcon,
  ArrowLeftIcon,
  AvatarIcon,
  CheckIcon,
  Cross2Icon,
  PersonIcon,
  GlobeIcon,
  LockClosedIcon,
  StarFilledIcon,
} from '@radix-ui/react-icons';

interface ChatAreaProps {
  onBackMobile?: () => void;
  onOpenSearch?: () => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
}

export const ChatArea: React.FC<ChatAreaProps> = ({
  onBackMobile,
  onOpenSearch,
  isSidebarCollapsed,
  onToggleSidebar,
}) => {
  const { user: currentUser } = useAuth();
  const { activeConversation, messages, typingUsers, refreshConversations } = useChat();
  const { showToast, isOnline } = useSocket();
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [activeSubView, setActiveSubView] = useState<'chat' | 'wallpaper' | 'join-requests' | 'group-profile'>('chat');
  const [joinRequests, setJoinRequests] = useState<GroupJoinRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState<boolean>(false);
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);

  // Group profile & member management state
  const [groupDetails, setGroupDetails] = useState<Conversation | null>(null);
  const [loadingGroupDetails, setLoadingGroupDetails] = useState<boolean>(false);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [confirmTransferId, setConfirmTransferId] = useState<string | null>(null);

  const currentWallpaper = useChatWallpaper(activeConversation?.id);
  const currentDevice = useWallpaperDeviceType();
  const activeDeviceCfg = getDeviceWallpaperConfig(currentWallpaper, currentDevice);

  useEffect(() => {
    setActiveSubView('chat');
    setJoinRequests([]);
    setGroupDetails(null);
    setConfirmTransferId(null);
  }, [activeConversation?.id]);

  const handleOpenWallpaper = React.useCallback(() => {
    setActiveSubView('wallpaper');
  }, []);

  const handleOpenGroupProfile = React.useCallback(async () => {
    if (!activeConversation?.id || !activeConversation.is_group) return;
    setActiveSubView('group-profile');
    setConfirmTransferId(null);
    try {
      setLoadingGroupDetails(true);
      const res = await api.getConversationById(activeConversation.id);
      setGroupDetails(res.conversation);
    } catch (err: any) {
      showToast(err.message || 'Failed to load group profile', 'warning');
    } finally {
      setLoadingGroupDetails(false);
    }
  }, [activeConversation?.id, activeConversation?.is_group, showToast]);

  const handleToggleMemberRole = async (member: ConversationMember, nextRole: 'admin' | 'member') => {
    if (!activeConversation?.id) return;
    try {
      setUpdatingMemberId(member.id);
      await api.updateGroupMemberRole(activeConversation.id, member.id, nextRole);
      setGroupDetails((prev) =>
        prev
          ? {
              ...prev,
              members: prev.members?.map((m) => (m.id === member.id ? { ...m, role: nextRole } : m)),
            }
          : prev
      );
      await refreshConversations();
      showToast(
        nextRole === 'admin'
          ? `${member.display_name} is now a Group Admin`
          : `${member.display_name} is now a regular Member`,
        'success'
      );
    } catch (err: any) {
      showToast(err.message || 'Failed to update role', 'warning');
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleTransferOwnership = async (targetMember: ConversationMember) => {
    if (!activeConversation?.id) return;
    try {
      setUpdatingMemberId(targetMember.id);
      await api.transferGroupOwnership(activeConversation.id, targetMember.id);
      setConfirmTransferId(null);
      setGroupDetails((prev) =>
        prev
          ? {
              ...prev,
              created_by: targetMember.id,
              my_role: 'admin',
              members: prev.members?.map((m) => {
                if (m.id === targetMember.id) return { ...m, role: 'owner' };
                if (m.id === currentUser?.id) return { ...m, role: 'admin' };
                return m;
              }),
            }
          : prev
      );
      await refreshConversations();
      showToast(`Ownership transferred to ${targetMember.display_name}`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to transfer ownership', 'warning');
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleOpenJoinRequests = React.useCallback(async () => {
    if (!activeConversation?.id) return;
    setActiveSubView('join-requests');
    try {
      setLoadingRequests(true);
      const res = await api.getGroupJoinRequests(activeConversation.id);
      setJoinRequests(res.requests);
    } catch (err: any) {
      showToast(err.message || 'Failed to load join requests', 'warning');
    } finally {
      setLoadingRequests(false);
    }
  }, [activeConversation?.id, showToast]);

  const handleRespondJoinRequest = async (requestId: string, action: 'approve' | 'reject') => {
    if (!activeConversation?.id) return;
    try {
      setProcessingRequestId(requestId);
      await api.respondGroupJoinRequest(activeConversation.id, requestId, action);
      setJoinRequests((prev) => prev.filter((r) => r.id !== requestId));
      await refreshConversations();
      showToast(action === 'approve' ? 'Member approved and added to group' : 'Join request declined', action === 'approve' ? 'success' : 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to process request', 'warning');
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleCloseSubView = React.useCallback(() => {
    setActiveSubView('chat');
  }, []);

  // Collect all images in current active conversation for gallery view
  const conversationImages = React.useMemo(() => {
    return messages
      .filter((m) => !m.is_deleted && m.message_type === 'image' && m.media_url)
      .map((m) => ({
        id: m.id,
        url: resolveMediaUrl(m.media_url),
        caption: m.content || undefined,
        createdAt: m.created_at,
        senderName: m.sender?.display_name || undefined,
      }));
  }, [messages]);

  // Mobile edge swipe-to-go-back gesture state
  const touchStartX = useRef<number>(0);
  const touchStartY = useRef<number>(0);
  const [swipeDistanceX, setSwipeDistanceX] = useState<number>(0);
  const [isSwipingBack, setIsSwipingBack] = useState<boolean>(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!onBackMobile) return;
    const touch = e.touches[0];
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
    // Allow swipe back only when initiating gesture at the left screen edge (within 28px)
    if (touch.clientX < 28) {
      setIsSwipingBack(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isSwipingBack || !onBackMobile) return;
    const touch = e.touches[0];
    const diffX = touch.clientX - touchStartX.current;
    const diffY = Math.abs(touch.clientY - touchStartY.current);

    // Only recognize predominantly horizontal rightward swipes
    if (diffX > 15 && diffX > diffY * 1.2) {
      setSwipeDistanceX(Math.min(diffX, 120));
    } else if (diffY > diffX && diffY > 25) {
      // User is scrolling vertically
      setIsSwipingBack(false);
      setSwipeDistanceX(0);
    }
  };

  const handleTouchEnd = () => {
    if (isSwipingBack && swipeDistanceX > 65 && onBackMobile) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(25);
      }
      onBackMobile();
    }
    setIsSwipingBack(false);
    setSwipeDistanceX(0);
  };

  if (!activeConversation) {
    return (
      <main className="chat-area">
        {isSidebarCollapsed && onToggleSidebar && (
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)' }}>
            <button
              onClick={onToggleSidebar}
              className="icon-btn"
              title="Expand Sidebar"
            >
              <PinRightIcon width={20} height={20} />
            </button>
          </div>
        )}
        <EmptyState
          icon={<ChatBubbleIcon width={36} height={36} />}
          title="Select a conversation"
          description="Choose a chat or search for friends by their @username."
          actionText="Find Friends"
          onAction={onOpenSearch}
        />
      </main>
    );
  }

  const typingUser = typingUsers[0];
  const typingText = typingUser ? `${typingUser.display_name} is typing...` : null;

  const isGroup = !!activeConversation.is_group;
  const displayName = isGroup ? (activeConversation.title || 'Group Chat') : (activeConversation.other_user?.display_name || 'Chat');

  return (
    <main
      className={`chat-area ${currentWallpaper ? 'has-custom-wallpaper' : ''}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        position: 'relative',
        transform: swipeDistanceX > 0 ? `translateX(${swipeDistanceX * 0.3}px)` : 'none',
        transition: isSwipingBack && swipeDistanceX > 0 ? 'none' : 'transform 0.2s ease',
      }}
    >
      {/* Immersive Full-Height Chat Wallpaper Layer (aspect-ratio safe, no warping/shrinking across devices) */}
      {currentWallpaper && (
        <div
          className="chat-wallpaper-layer full-chat-wallpaper"
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            pointerEvents: 'none',
            zIndex: 0,
            backgroundColor: '#0a0a0e',
          }}
        >
          <img
            src={currentWallpaper.dataUrl}
            alt=""
            aria-hidden="true"
            style={{
              width: '100%',
              height: '100%',
              objectFit: activeDeviceCfg.fit,
              objectPosition: `${activeDeviceCfg.posX}% ${activeDeviceCfg.posY}%`,
              transform: `scale(${activeDeviceCfg.scale})`,
              transformOrigin: `${activeDeviceCfg.posX}% ${activeDeviceCfg.posY}%`,
              filter: currentWallpaper.blur ? `blur(${currentWallpaper.blur}px)` : undefined,
              display: 'block',
              userSelect: 'none',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: `rgba(10, 10, 14, ${currentWallpaper.overlayDim ?? 0.65})`,
            }}
          />
        </div>
      )}

      {/* Visual Swipe-Back floating hint indicator on mobile */}
      {swipeDistanceX > 25 && (
        <div
          style={{
            position: 'absolute',
            left: `${Math.min(swipeDistanceX * 0.8, 30)}px`,
            top: '50%',
            transform: 'translateY(-50%)',
            zIndex: 150,
            width: '38px',
            height: '38px',
            borderRadius: '50%',
            backgroundColor: 'var(--burgundy-primary)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.6), 0 0 12px rgba(225, 29, 72, 0.5)',
            opacity: Math.min(swipeDistanceX / 60, 1),
            pointerEvents: 'none',
          }}
        >
          <ChevronLeftIcon width={22} height={22} />
        </div>
      )}

      {activeSubView === 'wallpaper' ? (
        <ChatWallpaperModal
          conversationId={activeConversation.id}
          conversationTitle={displayName}
          isOpen={true}
          onClose={handleCloseSubView}
        />
      ) : activeSubView === 'group-profile' ? (
        <div
          className="panel-morph-in"
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            width: '100%',
            backgroundColor: 'var(--bg-panel, #121217)',
            position: 'relative',
            zIndex: 2,
          }}
        >
          <div
            style={{
              padding: '14px 18px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={handleCloseSubView}
              className="icon-btn"
              style={{ width: '34px', height: '34px', borderRadius: '8px' }}
              title="Back to Chat"
            >
              <ArrowLeftIcon width={18} height={18} />
            </button>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                Group Profile
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Members, Admins & Ownership
              </div>
            </div>
          </div>

          <div style={{ padding: '20px', overflowY: 'auto', flex: 1, maxWidth: '620px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* Group Header Summary */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                padding: '16px',
                borderRadius: '14px',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-panel-secondary)',
              }}
            >
              {activeConversation.group_image ? (
                <img
                  src={activeConversation.group_image}
                  alt={displayName}
                  style={{ width: '60px', height: '60px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                />
              ) : (
                <div
                  style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--burgundy-900)',
                    border: '1px solid var(--burgundy-700)',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <PersonIcon width={26} height={26} />
                </div>
              )}

              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {displayName}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {activeConversation.category && (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '9999px',
                        backgroundColor: 'rgba(225, 29, 72, 0.18)',
                        color: '#fda4af',
                      }}
                    >
                      {activeConversation.category}
                    </span>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--text-muted)' }}>
                    {activeConversation.is_public ? <GlobeIcon width={12} height={12} /> : <LockClosedIcon width={12} height={12} />}
                    {activeConversation.is_public ? 'Public Group' : 'Private Group'}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    • {(groupDetails?.members?.length ?? activeConversation.members_count ?? 1)} members
                  </span>
                </div>
                {(groupDetails?.description || activeConversation.description) && (
                  <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '6px' }}>
                    {groupDetails?.description || activeConversation.description}
                  </div>
                )}
              </div>
            </div>

            {/* Members List */}
            <div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.04em', marginBottom: '10px' }}>
                GROUP MEMBERS
              </div>

              {loadingGroupDetails && !groupDetails ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="skeleton-shimmer" style={{ height: '58px', borderRadius: '12px' }} />
                  ))}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {(() => {
                    const members = [...(groupDetails?.members || [])];
                    const ownerId = groupDetails?.created_by || activeConversation.created_by;
                    const myRole =
                      ownerId === currentUser?.id || groupDetails?.my_role === 'owner' || activeConversation.my_role === 'owner'
                        ? 'owner'
                        : (groupDetails?.my_role || activeConversation.my_role || 'member');
                    const amIOwner = myRole === 'owner';
                    const amIAdmin = amIOwner || myRole === 'admin';

                    const rank = (m: ConversationMember) => {
                      if (m.id === ownerId || m.role === 'owner') return 0;
                      if (m.role === 'admin') return 1;
                      return 2;
                    };
                    members.sort((a, b) => rank(a) - rank(b));

                    return members.map((member) => {
                      const isOwner = member.id === ownerId || member.role === 'owner';
                      const isAdmin = !isOwner && member.role === 'admin';
                      const isSelf = member.id === currentUser?.id;
                      const online = isOnline(member.id) || member.online_status;
                      const busy = updatingMemberId === member.id;

                      return (
                        <div
                          key={member.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                            padding: '10px 12px',
                            borderRadius: '12px',
                            border: '1px solid var(--border-subtle)',
                            backgroundColor: 'var(--bg-panel-secondary)',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                            <div className="conv-avatar-wrap">
                              {member.profile_image ? (
                                <img
                                  src={member.profile_image}
                                  alt={member.display_name}
                                  style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: '38px',
                                    height: '38px',
                                    borderRadius: '50%',
                                    backgroundColor: getAvatarFallbackColor(member.display_name),
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    color: '#ffffff',
                                  }}
                                >
                                  {getInitials(member.display_name)}
                                </div>
                              )}
                              {online && <div className="online-dot" />}
                            </div>

                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                  {member.display_name} {isSelf && '(You)'}
                                </span>

                                {isOwner ? (
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      padding: '2px 7px',
                                      borderRadius: '9999px',
                                      backgroundColor: 'rgba(245, 158, 11, 0.18)',
                                      color: '#fbbf24',
                                      border: '1px solid rgba(245, 158, 11, 0.35)',
                                    }}
                                  >
                                    <StarFilledIcon width={10} height={10} />
                                    Owner
                                  </span>
                                ) : isAdmin ? (
                                  <span
                                    style={{
                                      fontSize: '10.5px',
                                      fontWeight: 700,
                                      padding: '2px 7px',
                                      borderRadius: '9999px',
                                      backgroundColor: 'rgba(16, 185, 129, 0.16)',
                                      color: '#34d399',
                                      border: '1px solid rgba(16, 185, 129, 0.32)',
                                    }}
                                  >
                                    Admin
                                  </span>
                                ) : null}
                              </div>
                              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>@{member.username}</div>
                            </div>
                          </div>

                          {/* Role & Ownership Controls */}
                          {!isSelf && !isOwner && amIAdmin && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn-secondary"
                                disabled={busy}
                                onClick={() => handleToggleMemberRole(member, isAdmin ? 'member' : 'admin')}
                                style={{ padding: '5px 10px', fontSize: '11.5px' }}
                              >
                                {isAdmin ? 'Remove Admin' : 'Make Admin'}
                              </button>

                              {amIOwner && (
                                confirmTransferId === member.id ? (
                                  <>
                                    <button
                                      type="button"
                                      className="btn-primary"
                                      disabled={busy}
                                      onClick={() => handleTransferOwnership(member)}
                                      style={{ padding: '5px 10px', fontSize: '11.5px' }}
                                    >
                                      Confirm Owner
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-secondary"
                                      disabled={busy}
                                      onClick={() => setConfirmTransferId(null)}
                                      style={{ padding: '5px 8px', fontSize: '11.5px' }}
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    disabled={busy}
                                    onClick={() => setConfirmTransferId(member.id)}
                                    style={{
                                      padding: '5px 10px',
                                      fontSize: '11.5px',
                                      color: '#fbbf24',
                                      borderColor: 'rgba(245, 158, 11, 0.35)',
                                    }}
                                  >
                                    Transfer Owner
                                  </button>
                                )
                              )}
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : activeSubView === 'join-requests' ? (
        <div
          className="panel-morph-in"
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            width: '100%',
            backgroundColor: 'var(--bg-panel, #121217)',
            position: 'relative',
            zIndex: 2,
          }}
        >
          <div
            style={{
              padding: '14px 18px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <button
              type="button"
              onClick={handleCloseSubView}
              className="icon-btn"
              style={{ width: '34px', height: '34px', borderRadius: '8px' }}
              title="Back to Chat"
            >
              <ArrowLeftIcon width={18} height={18} />
            </button>
            <AvatarIcon width={18} height={18} color="#fda4af" />
            <div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                Join Requests
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {displayName}
              </div>
            </div>
          </div>

          <div style={{ padding: '18px 20px', overflowY: 'auto', flex: 1, maxWidth: '580px', width: '100%', margin: '0 auto' }}>
            {loadingRequests ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13.5px' }}>
                Loading join requests...
              </div>
            ) : joinRequests.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13.5px' }}>
                No pending join requests right now.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {joinRequests.map((req) => (
                  <div
                    key={req.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      border: '1px solid var(--border-subtle)',
                      backgroundColor: 'var(--bg-panel-secondary)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      {req.profile_image ? (
                        <img
                          src={req.profile_image}
                          alt={req.display_name}
                          style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div
                          style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '50%',
                            backgroundColor: getAvatarFallbackColor(req.display_name),
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '13px',
                            fontWeight: 600,
                            color: '#ffffff',
                            flexShrink: 0,
                          }}
                        >
                          {getInitials(req.display_name)}
                        </div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {req.display_name}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>@{req.username}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={processingRequestId === req.id}
                        onClick={() => handleRespondJoinRequest(req.id, 'approve')}
                        style={{ padding: '6px 12px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        <CheckIcon width={13} height={13} />
                        <span>Allow</span>
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={processingRequestId === req.id}
                        onClick={() => handleRespondJoinRequest(req.id, 'reject')}
                        style={{ padding: '6px 8px', fontSize: '12px', display: 'flex', alignItems: 'center' }}
                        title="Decline"
                      >
                        <Cross2Icon width={13} height={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          key={activeConversation.id}
          className="chat-morph-in"
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minHeight: 0,
            position: 'relative',
            zIndex: 1,
          }}
        >
          {/* 1. Header */}
          <ChatHeader
            conversation={activeConversation}
            onBack={onBackMobile}
            typingText={typingText}
            isSidebarCollapsed={isSidebarCollapsed}
            onToggleSidebar={onToggleSidebar}
            onOpenWallpaper={handleOpenWallpaper}
            onOpenJoinRequests={handleOpenJoinRequests}
            onOpenGroupProfile={handleOpenGroupProfile}
            hasCustomWallpaper={!!currentWallpaper}
          />

          {/* 2. Message History Thread */}
          <MessageList onOpenImage={(url) => setLightboxImage(url)} />

          {/* 3. Composer */}
          <ChatComposer />

          {/* 4. Fullscreen Lightbox Modal */}
          <ImagePreviewModal
            imageUrl={lightboxImage}
            onClose={() => setLightboxImage(null)}
            images={conversationImages}
          />
        </div>
      )}
    </main>
  );
};
