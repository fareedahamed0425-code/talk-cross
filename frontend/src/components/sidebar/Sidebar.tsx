import React from 'react';
import { useAuth } from '../../context/AuthContext.js';
import { useChat } from '../../context/ChatContext.js';
import { useSocket } from '../../context/SocketContext.js';
import { useTheme } from '../../context/ThemeContext.js';
import { ConversationList } from './ConversationList.js';
import { ContactsList } from './ContactsList.js';
import { RequestsList } from './RequestsList.js';
import { SearchPanel } from './SearchPanel.js';
import { StickersStudio } from './StickersStudio.js';
import { ProfilePanel } from './ProfilePanel.js';
import { getAvatarFallbackColor, getInitials } from '../../utils/format.js';
import {
  ChatBubbleIcon,
  AvatarIcon,
  PlusCircledIcon,
  MagnifyingGlassIcon,
  FaceIcon,
  PersonIcon,
  SunIcon,
  MoonIcon,
  PinLeftIcon,
  PinRightIcon,
  DesktopIcon,
} from '@radix-ui/react-icons';

export type SidebarTab = 'chats' | 'contacts' | 'requests' | 'search' | 'stickers' | 'profile';

interface SidebarProps {
  activeTab: SidebarTab;
  setActiveTab: (tab: SidebarTab) => void;
  onOpenChat: (convId: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onOpenChat,
  isCollapsed,
  onToggleCollapse,
}) => {
  const { user } = useAuth();
  const { conversations } = useChat();
  const { receivedRequestsCount } = useSocket();
  const { theme, toggleTheme } = useTheme();

  const totalUnread = conversations.reduce((acc, c) => acc + (c.unread_count || 0), 0);

  const getTitle = () => {
    switch (activeTab) {
      case 'chats':
        return 'Conversations';
      case 'contacts':
        return 'Contacts';
      case 'requests':
        return 'Friend Requests';
      case 'search':
        return 'Find People';
      case 'stickers':
        return 'Sticker Studio';
      case 'profile':
        return 'My Profile';
    }
  };

  return (
    <>
      {/* 1. Navigation Rail / Mobile Bottom Navigation */}
      <nav className="nav-rail">
        {/* Desktop Brand Logo */}
        <div
          className="nav-rail-logo"
          title="Talk Cross"
          onClick={() => {
            setActiveTab('chats');
            if (isCollapsed) onToggleCollapse();
          }}
        >
          <ChatBubbleIcon width={22} height={22} />
        </div>

        {/* Navigation Items */}
        <div className="nav-rail-items">
          <button
            className={`nav-item ${activeTab === 'chats' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('chats');
              if (isCollapsed) onToggleCollapse();
            }}
            title="Conversations"
            aria-label="Conversations"
          >
            <ChatBubbleIcon width={21} height={21} />
            <span className="nav-item-label">Chats</span>
            {totalUnread > 0 && <span className="nav-badge">{totalUnread}</span>}
          </button>

          <button
            className={`nav-item ${activeTab === 'contacts' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('contacts');
              if (isCollapsed) onToggleCollapse();
            }}
            title="Contacts"
            aria-label="Contacts"
          >
            <AvatarIcon width={21} height={21} />
            <span className="nav-item-label">Contacts</span>
          </button>

          <button
            className={`nav-item ${activeTab === 'requests' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('requests');
              if (isCollapsed) onToggleCollapse();
            }}
            title="Friend Requests"
            aria-label="Friend Requests"
          >
            <PlusCircledIcon width={21} height={21} />
            <span className="nav-item-label">Requests</span>
            {receivedRequestsCount > 0 && <span className="nav-badge">{receivedRequestsCount}</span>}
          </button>

          <button
            className={`nav-item ${activeTab === 'search' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('search');
              if (isCollapsed) onToggleCollapse();
            }}
            title="Find People"
            aria-label="Search"
          >
            <MagnifyingGlassIcon width={21} height={21} />
            <span className="nav-item-label">Search</span>
          </button>

          <button
            className={`nav-item ${activeTab === 'stickers' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('stickers');
              if (isCollapsed) onToggleCollapse();
            }}
            title="Sticker Studio"
            aria-label="Stickers"
          >
            <FaceIcon width={21} height={21} />
            <span className="nav-item-label">Stickers</span>
          </button>

          <button
            className={`nav-item ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('profile');
              if (isCollapsed) onToggleCollapse();
            }}
            title="My Profile"
            aria-label="Profile"
          >
            <PersonIcon width={21} height={21} />
            <span className="nav-item-label">Profile</span>
          </button>
        </div>

        {/* Desktop Bottom Actions */}
        <div className="nav-rail-bottom desktop-only-flex">
          {/* Install App button */}
          <button
            className="nav-item"
            onClick={() => {
              const promptEvent = (window as any).deferredInstallPrompt;
              if (promptEvent) {
                promptEvent.prompt();
              } else {
                alert("To install Talk Cross, click the install icon in your browser's address bar or use Chrome/Edge Menu > Install Talk Cross.");
              }
            }}
            title="Install Talk Cross App"
            style={{ color: 'var(--burgundy-vibrant)' }}
          >
            <DesktopIcon width={20} height={20} />
          </button>

          {/* Collapse Sidebar Toggle */}
          <button
            className="nav-item"
            onClick={onToggleCollapse}
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            style={{ color: 'var(--text-muted)' }}
          >
            {isCollapsed ? <PinRightIcon width={20} height={20} /> : <PinLeftIcon width={20} height={20} />}
          </button>

          {/* Light / Dark Mode Toggle */}
          <button
            className="nav-item"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {theme === 'dark' ? <SunIcon width={20} height={20} color="#f59e0b" /> : <MoonIcon width={20} height={20} color="var(--burgundy-primary)" />}
          </button>

          {/* User Profile Avatar */}
          <button
            className={`user-avatar-btn ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('profile');
              if (isCollapsed) onToggleCollapse();
            }}
            title="Profile & Settings"
          >
            {user?.profile_image ? (
              <img
                src={user.profile_image}
                alt={user.display_name}
                style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  backgroundColor: getAvatarFallbackColor(user?.display_name || 'Me'),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '14px',
                  fontWeight: 600,
                  color: 'white',
                }}
              >
                {getInitials(user?.display_name || 'U')}
              </div>
            )}
          </button>
        </div>
      </nav>

      {/* 2. Dynamic Sidebar Panel */}
      <div className={`sidebar-panel-wrap ${isCollapsed ? 'collapsed' : ''}`}>
        <aside className="sidebar-panel">
          <div className="sidebar-header">
            <h2 className="sidebar-title">{getTitle()}</h2>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {/* Mobile quick theme toggle */}
              <button
                className="icon-btn mobile-only-flex"
                onClick={toggleTheme}
                title="Toggle Theme"
                style={{ width: '34px', height: '34px' }}
              >
                {theme === 'dark' ? <SunIcon width={17} height={17} color="#f59e0b" /> : <MoonIcon width={17} height={17} color="var(--burgundy-primary)" />}
              </button>

              {/* Desktop collapse button */}
              <button
                onClick={onToggleCollapse}
                className="icon-btn desktop-only"
                title="Collapse"
                style={{ width: '32px', height: '32px' }}
              >
                <PinLeftIcon width={18} height={18} />
              </button>
            </div>
          </div>

          <div
            className="chat-morph-in"
            style={{
              display: activeTab === 'chats' ? 'flex' : 'none',
              flex: 1,
              minHeight: 0,
              flexDirection: 'column',
            }}
          >
            <ConversationList onOpenSearch={() => setActiveTab('search')} />
          </div>
          {activeTab === 'contacts' && (
            <div key="contacts" className="chat-morph-in" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <ContactsList onOpenSearch={() => setActiveTab('search')} onOpenChat={onOpenChat} />
            </div>
          )}
          {activeTab === 'requests' && (
            <div key="requests" className="chat-morph-in" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <RequestsList onOpenSearch={() => setActiveTab('search')} onOpenChat={onOpenChat} />
            </div>
          )}
          {activeTab === 'search' && (
            <div key="search" className="chat-morph-in" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <SearchPanel onOpenChat={onOpenChat} />
            </div>
          )}
          {activeTab === 'stickers' && (
            <div key="stickers" className="chat-morph-in" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <StickersStudio />
            </div>
          )}
          {activeTab === 'profile' && (
            <div key="profile" className="chat-morph-in" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <ProfilePanel />
            </div>
          )}
        </aside>
      </div>
    </>
  );
};
