import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { useChat } from '../../context/ChatContext.js';
import { useSocket } from '../../context/SocketContext.js';
import { Friend, GROUP_CATEGORIES } from '../../types/index.js';
import { getAvatarFallbackColor, getInitials } from '../../utils/format.js';
import { compressImageTo50KB } from '../../utils/imageCompressor.js';
import { PersonIcon, MagnifyingGlassIcon, CheckIcon, CameraIcon, GlobeIcon, LockClosedIcon, ArrowLeftIcon } from '@radix-ui/react-icons';
import confetti from 'canvas-confetti';

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGroupCreated: (conversationId: string) => void;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  isOpen,
  onClose,
  onGroupCreated,
}) => {
  const { refreshConversations } = useChat();
  const { showToast } = useSocket();

  const [title, setTitle] = useState<string>('');
  const [isPublic, setIsPublic] = useState<boolean>(false);
  const [category, setCategory] = useState<string>('General');
  const [description, setDescription] = useState<string>('');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [selectedFriendIds, setSelectedFriendIds] = useState<Set<string>>(new Set());
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [isLoadingFriends, setIsLoadingFriends] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Group image upload preview
  const [groupImageFile, setGroupImageFile] = useState<File | null>(null);
  const [groupImagePreview, setGroupImagePreview] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      const resetTimer = setTimeout(() => {
        setTitle('');
        setIsPublic(false);
        setCategory('General');
        setDescription('');
        setSelectedFriendIds(new Set());
        setSearchFilter('');
        setGroupImageFile(null);
        setGroupImagePreview(null);
      }, 300);
      return () => clearTimeout(resetTimer);
    }

    const fetchFriends = async () => {
      try {
        setIsLoadingFriends(true);
        const res = await api.getFriends();
        setFriends(res.friends);
      } catch (err) {
        console.error('Failed to load friends for group creation:', err);
      } finally {
        setIsLoadingFriends(false);
      }
    };

    fetchFriends();
  }, [isOpen]);

  const toggleFriend = (id: string) => {
    setSelectedFriendIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file', 'warning');
      return;
    }

    setGroupImageFile(file);
    setGroupImagePreview(URL.createObjectURL(file));
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      showToast('Please enter a group name', 'warning');
      return;
    }

    if (!isPublic && selectedFriendIds.size === 0) {
      showToast('Please select at least 1 friend for a private group', 'warning');
      return;
    }

    try {
      setIsSubmitting(true);

      let uploadedImageUrl: string | null = null;
      if (groupImageFile) {
        try {
          const uploadRes = await api.uploadMedia(groupImageFile);
          uploadedImageUrl = uploadRes.url;
        } catch (uploadErr) {
          console.warn('Group avatar upload failed, falling back to compressed image:', uploadErr);
          const compressed = await compressImageTo50KB(groupImageFile);
          uploadedImageUrl = compressed.dataUrl;
        }
      }

      const res = await api.createGroupConversation({
        title: trimmedTitle,
        memberIds: Array.from(selectedFriendIds),
        groupImage: uploadedImageUrl,
        isPublic,
        category,
        description: description.trim() || null,
      });

      confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
      showToast(`Group "${trimmedTitle}" created!`, 'success');
      await refreshConversations();
      onGroupCreated(res.conversationId);
    } catch (err: any) {
      showToast(err.message || 'Failed to create group', 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredFriends = friends.filter((f) => {
    if (!searchFilter.trim()) return true;
    const term = searchFilter.toLowerCase();
    return f.display_name.toLowerCase().includes(term) || f.username.toLowerCase().includes(term);
  });

  return (
    <div
      aria-hidden={!isOpen}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: 'transparent',
        pointerEvents: isOpen ? 'auto' : 'none',
      }}
    >
      {/* Inline Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '12px 14px',
          borderBottom: '1px solid var(--border-subtle)',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          onClick={onClose}
          className="icon-btn"
          style={{ width: '32px', height: '32px' }}
          title="Back to Chats"
          aria-label="Back to Chats"
        >
          <ArrowLeftIcon width={18} height={18} />
        </button>
        <div
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '8px',
            backgroundColor: 'rgba(159, 18, 57, 0.2)',
            color: 'var(--burgundy-400)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <PersonIcon width={15} height={15} />
        </div>
        <h3 style={{ fontSize: '15.5px', fontWeight: 600 }}>New Group</h3>
      </div>

      {/* Scrollable Body */}
      <form
        onSubmit={handleCreateGroup}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          padding: '14px',
          overflowY: 'auto',
          flex: 1,
        }}
      >
          {/* Group Picture & Name Row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            {/* Group Avatar Upload */}
            <label
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                backgroundColor: 'var(--bg-panel-secondary)',
                border: '2px dashed var(--border-strong)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
                position: 'relative',
                overflow: 'hidden',
              }}
              title="Upload Group Picture"
            >
              {groupImagePreview ? (
                <img src={groupImagePreview} alt="Group Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <CameraIcon width={20} height={20} color="var(--text-muted)" />
              )}
              <input type="file" accept="image/*" onChange={handleImageChange} style={{ display: 'none' }} />
            </label>

            {/* Group Name Input */}
            <div style={{ flex: 1 }}>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Group Name (e.g. Squad, Weekend Trip)"
                maxLength={60}
                required
                className="input-field"
                style={{ width: '100%', padding: '10px 14px', fontSize: '14px' }}
              />
            </div>
          </div>

          {/* Group Privacy (Private vs Public) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setIsPublic(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '9px 10px',
                borderRadius: '10px',
                border: !isPublic ? '1.5px solid var(--burgundy-vibrant)' : '1px solid var(--border-subtle)',
                backgroundColor: !isPublic ? 'rgba(225, 29, 72, 0.14)' : 'var(--bg-panel-secondary)',
                color: !isPublic ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <LockClosedIcon width={14} height={14} />
              <span>Private Group</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPublic(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '9px 10px',
                borderRadius: '10px',
                border: isPublic ? '1.5px solid var(--burgundy-vibrant)' : '1px solid var(--border-subtle)',
                backgroundColor: isPublic ? 'rgba(225, 29, 72, 0.14)' : 'var(--bg-panel-secondary)',
                color: isPublic ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <GlobeIcon width={14} height={14} />
              <span>Public Group</span>
            </button>
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '-6px' }}>
            {isPublic
              ? 'Listed publicly in Discover Groups. New members require your admin approval.'
              : 'Invite-only group between you and selected friends.'}
          </div>

          {/* Category & Description */}
          <div>
            <div style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
              CATEGORY
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {GROUP_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '9999px',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      border: active ? '1px solid var(--burgundy-vibrant)' : '1px solid var(--border-subtle)',
                      backgroundColor: active ? 'var(--burgundy-vibrant)' : 'var(--bg-panel-secondary)',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {isPublic && (
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description for people discovering this group..."
              maxLength={200}
              className="input-field"
              style={{ width: '100%', padding: '9px 12px', fontSize: '13px' }}
            />
          )}

          {/* Member Selection Section */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                SELECT MEMBERS ({selectedFriendIds.size} selected)
              </span>
            </div>

            {/* Filter */}
            <div className="sidebar-search-box" style={{ padding: '0 0 10px 0', border: 'none' }}>
              <MagnifyingGlassIcon width={15} height={15} className="sidebar-search-icon" style={{ left: '12px' }} />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search friends to add..."
                className="sidebar-search-input"
                style={{ padding: '8px 12px 8px 34px', fontSize: '13px' }}
              />
            </div>

            {/* Friends list */}
            <div
              style={{
                maxHeight: '200px',
                overflowY: 'auto',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--bg-panel-secondary)',
              }}
            >
              {isLoadingFriends ? (
                <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                  Loading friends...
                </div>
              ) : filteredFriends.length === 0 ? (
                <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                  {searchFilter ? 'No matching friends found' : 'No friends yet. Add friends first!'}
                </div>
              ) : (
                filteredFriends.map((f) => {
                  const isSelected = selectedFriendIds.has(f.id);
                  return (
                    <div
                      key={f.id}
                      onClick={() => toggleFriend(f.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        cursor: 'pointer',
                        borderBottom: '1px solid var(--border-subtle)',
                        backgroundColor: isSelected ? 'var(--bg-active)' : 'transparent',
                        transition: 'background-color 0.15s ease',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div className="conv-avatar-wrap">
                          {f.profile_image ? (
                            <img
                              src={f.profile_image}
                              alt={f.display_name}
                              style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '50%',
                                backgroundColor: getAvatarFallbackColor(f.display_name),
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '12px',
                                fontWeight: 600,
                                color: 'white',
                              }}
                            >
                              {getInitials(f.display_name)}
                            </div>
                          )}
                        </div>
                        <div>
                          <div style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {f.display_name}
                          </div>
                          <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>@{f.username}</div>
                        </div>
                      </div>

                      {/* Custom Checkbox */}
                      <div
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '6px',
                          border: isSelected ? '1px solid var(--burgundy-vibrant)' : '1px solid var(--border-strong)',
                          backgroundColor: isSelected ? 'var(--burgundy-vibrant)' : 'transparent',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {isSelected && <CheckIcon width={13} height={13} color="white" />}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: 'auto', paddingTop: '8px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onClose();
              }}
              className="btn-secondary"
              disabled={isSubmitting}
              style={{ cursor: 'pointer', position: 'relative', zIndex: 2 }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating...' : 'Create Group'}
            </button>
          </div>
        </form>
    </div>
  );
};
