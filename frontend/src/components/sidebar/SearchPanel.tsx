import React, { useState, useEffect } from 'react';
import { useSocket } from '../../context/SocketContext.js';
import { useChat } from '../../context/ChatContext.js';
import { api } from '../../services/api.js';
import { UserSearchResult, PublicGroup, GROUP_CATEGORIES } from '../../types/index.js';
import { getAvatarFallbackColor, getInitials } from '../../utils/format.js';
import { MagnifyingGlassIcon, PlusIcon, ChatBubbleIcon, ClockIcon, GlobeIcon, PersonIcon } from '@radix-ui/react-icons';

interface SearchPanelProps {
  onOpenChat: (convId: string) => void;
}

export const SearchPanel: React.FC<SearchPanelProps> = ({ onOpenChat }) => {
  const { isOnline, showToast } = useSocket();
  const { openDirectChatWithUser, refreshConversations } = useChat();
  const [activeTab, setActiveTab] = useState<'people' | 'groups'>('people');
  const [query, setQuery] = useState<string>('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Public groups discovery state
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [groupQuery, setGroupQuery] = useState<string>('');
  const [publicGroups, setPublicGroups] = useState<PublicGroup[]>([]);
  const [isLoadingGroups, setIsLoadingGroups] = useState<boolean>(false);

  useEffect(() => {
    if (activeTab !== 'people') return;
    if (!query.trim()) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setIsSearching(true);
        const res = await api.searchUsers(query);
        setResults(res.results);
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query, activeTab]);

  useEffect(() => {
    if (activeTab !== 'groups') return;
    const timer = setTimeout(async () => {
      try {
        setIsLoadingGroups(true);
        const res = await api.getPublicGroups(selectedCategory, groupQuery);
        setPublicGroups(res.groups);
      } catch (err) {
        console.error('Public groups fetch error:', err);
      } finally {
        setIsLoadingGroups(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [activeTab, selectedCategory, groupQuery]);

  const handleRequestJoinGroup = async (group: PublicGroup) => {
    try {
      setActionLoadingId(group.id);
      const res = await api.requestJoinGroup(group.id);
      if (res.alreadyMember) {
        await refreshConversations();
        onOpenChat(group.id);
        return;
      }
      setPublicGroups((prev) =>
        prev.map((g) => (g.id === group.id ? { ...g, join_request_status: 'pending' } : g))
      );
      showToast(`Join request sent to "${group.title}" admin`, 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to request join', 'warning');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSendRequest = async (targetUser: UserSearchResult) => {
    try {
      setActionLoadingId(targetUser.id);
      await api.sendFriendRequest({ receiverId: targetUser.id });
      setResults((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, friendship_status: 'pending_sent' } : u))
      );
      showToast(`Friend request sent to @${targetUser.username}`, 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to send friend request', 'warning');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleOpenChat = async (userId: string) => {
    try {
      const convId = await openDirectChatWithUser(userId);
      onOpenChat(convId);
    } catch (err: any) {
      showToast(err.message || 'Failed to open chat', 'warning');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* People vs Public Groups Switcher */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', padding: '10px 12px 4px 12px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('people')}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '7px 10px',
            borderRadius: '8px',
            fontSize: '12.5px',
            fontWeight: 600,
            cursor: 'pointer',
            border: activeTab === 'people' ? '1px solid var(--burgundy-vibrant)' : '1px solid var(--border-subtle)',
            backgroundColor: activeTab === 'people' ? 'rgba(225, 29, 72, 0.16)' : 'var(--bg-panel-secondary)',
            color: activeTab === 'people' ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          <PersonIcon width={14} height={14} />
          <span>People</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('groups')}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '7px 10px',
            borderRadius: '8px',
            fontSize: '12.5px',
            fontWeight: 600,
            cursor: 'pointer',
            border: activeTab === 'groups' ? '1px solid var(--burgundy-vibrant)' : '1px solid var(--border-subtle)',
            backgroundColor: activeTab === 'groups' ? 'rgba(225, 29, 72, 0.16)' : 'var(--bg-panel-secondary)',
            color: activeTab === 'groups' ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          <GlobeIcon width={14} height={14} />
          <span>Public Groups</span>
        </button>
      </div>

      {activeTab === 'groups' ? (
        <>
          <div className="sidebar-search-box">
            <MagnifyingGlassIcon width={16} height={16} className="sidebar-search-icon" />
            <input
              type="text"
              value={groupQuery}
              onChange={(e) => setGroupQuery(e.target.value)}
              placeholder="Search public groups (anime, coding...)"
              className="sidebar-search-input"
            />
          </div>

          {/* Category Filter Chips */}
          <div
            style={{
              display: 'flex',
              gap: '6px',
              overflowX: 'auto',
              padding: '6px 12px 10px 12px',
              borderBottom: '1px solid var(--border-subtle)',
              flexShrink: 0,
            }}
          >
            {(['All', ...GROUP_CATEGORIES] as string[]).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '9999px',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    border: active ? '1px solid var(--burgundy-vibrant)' : '1px solid var(--border-subtle)',
                    backgroundColor: active ? 'var(--burgundy-vibrant)' : 'var(--bg-panel-secondary)',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="sidebar-content">
            {isLoadingGroups ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading public groups...
              </div>
            ) : publicGroups.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <GlobeIcon width={30} height={30} style={{ margin: '0 auto 10px auto', opacity: 0.6 }} />
                <div style={{ fontSize: '14.5px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
                  No public groups found
                </div>
                <div style={{ fontSize: '12.5px' }}>
                  Try another category or create a public group from the Chats tab.
                </div>
              </div>
            ) : (
              publicGroups.map((group) => (
                <div key={group.id} className="card-item" style={{ alignItems: 'flex-start', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                    <div className="conv-avatar-wrap">
                      {group.group_image ? (
                        <img src={group.group_image} alt={group.title} className="avatar-img" />
                      ) : (
                        <div
                          className="avatar-img"
                          style={{ backgroundColor: getAvatarFallbackColor(group.title) }}
                        >
                          {getInitials(group.title)}
                        </div>
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {group.title}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 600,
                            padding: '1px 7px',
                            borderRadius: '9999px',
                            backgroundColor: 'rgba(225, 29, 72, 0.16)',
                            color: '#fda4af',
                          }}
                        >
                          {group.category}
                        </span>
                        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          {group.members_count} {group.members_count === 1 ? 'member' : 'members'}
                        </span>
                      </div>
                      {group.description && (
                        <div
                          style={{
                            fontSize: '12px',
                            color: 'var(--text-secondary)',
                            marginTop: '3px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            maxWidth: '175px',
                          }}
                        >
                          {group.description}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ flexShrink: 0 }}>
                    {group.is_member ? (
                      <button
                        className="btn-secondary"
                        onClick={() => onOpenChat(group.id)}
                        style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                      >
                        <ChatBubbleIcon width={13} height={13} color="var(--primary)" />
                        <span>Open</span>
                      </button>
                    ) : group.join_request_status === 'pending' ? (
                      <div
                        style={{
                          fontSize: '11.5px',
                          color: 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '6px 10px',
                          backgroundColor: 'rgba(255, 255, 255, 0.04)',
                          borderRadius: 'var(--radius-md)',
                        }}
                      >
                        <ClockIcon width={12} height={12} />
                        <span>Pending</span>
                      </div>
                    ) : (
                      <button
                        className="btn-primary"
                        onClick={() => handleRequestJoinGroup(group)}
                        disabled={actionLoadingId === group.id}
                        style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                      >
                        <PlusIcon width={13} height={13} />
                        <span>{group.join_request_status === 'rejected' ? 'Request Again' : 'Join'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <>
          {/* Search Input Box */}
          <div className="sidebar-search-box">
            <MagnifyingGlassIcon width={16} height={16} className="sidebar-search-icon" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by @username or name..."
              className="sidebar-search-input"
              autoFocus
            />
          </div>

          {/* Results */}
      <div className="sidebar-content">
        {isSearching ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Searching users...
          </div>
        ) : query.trim() && results.length === 0 ? (
          <div style={{ padding: '36px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
              No users found
            </div>
            <div style={{ fontSize: '13px' }}>
              No accounts match "@{query.replace(/^@/, '')}". Try a different username.
            </div>
          </div>
        ) : !query.trim() ? (
          <div style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <MagnifyingGlassIcon width={32} height={32} style={{ margin: '0 auto 12px auto', color: 'var(--primary)', opacity: 0.6 }} />
            <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
              Discover People
            </div>
            <div style={{ fontSize: '13px', lineHeight: 1.45 }}>
              Type an exact or partial username (e.g. <code>@fareed</code>) to find and connect with friends.
            </div>
          </div>
        ) : (
          results.map((target) => {
            const online = isOnline(target.id) || target.online_status;
            return (
              <div key={target.id} className="card-item">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div className="conv-avatar-wrap">
                    {target.profile_image ? (
                      <img src={target.profile_image} alt={target.display_name} className="avatar-img" />
                    ) : (
                      <div
                        className="avatar-img"
                        style={{ backgroundColor: getAvatarFallbackColor(target.display_name) }}
                      >
                        {getInitials(target.display_name)}
                      </div>
                    )}
                    {online && <div className="online-dot" />}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '14.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {target.display_name}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: 500 }}>
                      @{target.username}
                    </div>
                    {target.bio && (
                      <div
                        style={{
                          fontSize: '12px',
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          maxWidth: '160px',
                          marginTop: '2px',
                        }}
                      >
                        {target.bio}
                      </div>
                    )}
                  </div>
                </div>

                {/* Relationship Button */}
                <div>
                  {target.friendship_status === 'friends' ? (
                    <button
                      className="btn-secondary"
                      onClick={() => handleOpenChat(target.id)}
                      style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12.5px' }}
                    >
                      <ChatBubbleIcon width={14} height={14} color="var(--primary)" />
                      <span>Chat</span>
                    </button>
                  ) : target.friendship_status === 'pending_sent' ? (
                    <div
                      style={{
                        fontSize: '12px',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '6px 10px',
                        backgroundColor: 'rgba(255, 255, 255, 0.04)',
                        borderRadius: 'var(--radius-md)',
                      }}
                    >
                      <ClockIcon width={13} height={13} />
                      <span>Requested</span>
                    </div>
                  ) : target.friendship_status === 'pending_received' ? (
                    <button
                      className="btn-primary"
                      onClick={async () => {
                        try {
                          await api.acceptFriendRequest({ senderId: target.id });
                          setResults((prev) =>
                            prev.map((u) => (u.id === target.id ? { ...u, friendship_status: 'friends' } : u))
                          );
                          showToast(`Connected with ${target.display_name}!`, 'success');
                        } catch (err: any) {
                          showToast(err.message, 'warning');
                        }
                      }}
                      style={{ fontSize: '12.5px' }}
                    >
                      Accept
                    </button>
                  ) : (
                    <button
                      className="btn-primary"
                      onClick={() => handleSendRequest(target)}
                      disabled={actionLoadingId === target.id}
                      style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12.5px' }}
                    >
                      <PlusIcon width={14} height={14} />
                      <span>Add Friend</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
        </>
      )}
    </div>
  );
};
