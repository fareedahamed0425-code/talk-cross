import React, { useEffect, useRef, useState } from 'react';
import { useChat } from '../../context/ChatContext.js';
import { formatDateDivider } from '../../utils/format.js';
import { MessageBubble } from './MessageBubble.js';
import { useChatWallpaper } from '../../utils/chatWallpaperStorage.js';
import { ChevronDownIcon } from '@radix-ui/react-icons';

interface MessageListProps {
  onOpenImage: (url: string) => void;
}

export const MessageList: React.FC<MessageListProps> = ({ onOpenImage }) => {
  const { activeConversation, messages, isLoadingMessages, hasMoreMessages, loadMoreMessages, typingUsers } = useChat();
  const wallpaper = useChatWallpaper(activeConversation?.id);
  const containerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState<boolean>(false);

  // Auto-scroll to bottom on initial message load or new message (instant on chat switch to prevent shake)
  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'auto' });
    }
  }, [activeConversation?.id, messages.length]);

  const handleScroll = () => {
    if (!containerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    // If scrolled up more than 150px from bottom, show scroll bottom button
    const isUp = scrollHeight - scrollTop - clientHeight > 150;
    setShowScrollBottom(isUp);
  };

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Group messages by date
  const renderMessagesWithDates = () => {
    const elements: React.ReactNode[] = [];
    let lastDateStr = '';

    messages.forEach((msg, idx) => {
      const dateStr = formatDateDivider(msg.created_at);

      if (dateStr !== lastDateStr) {
        lastDateStr = dateStr;
        elements.push(
          <div key={`date-${dateStr}-${idx}`} className="date-divider">
            <span className="date-divider-badge">{dateStr}</span>
          </div>
        );
      }

      elements.push(
        <MessageBubble
          key={msg.id || idx}
          message={msg}
          onOpenImage={onOpenImage}
        />
      );
    });

    return elements;
  };

  return (
    <div
      className="messages-thread-wrapper"
      style={{
        position: 'relative',
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      {/* Scrollable Messages Container */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className={`messages-container ${wallpaper ? 'has-custom-wallpaper' : ''}`}
        style={{
          position: 'relative',
          zIndex: 1,
          backgroundColor: wallpaper ? 'transparent' : undefined,
          backgroundImage: wallpaper ? 'none' : undefined,
        }}
      >
        {/* Load More Trigger */}
        {hasMoreMessages && (
          <div style={{ textAlign: 'center', margin: '8px 0' }}>
            <button
              className="btn-secondary"
              onClick={loadMoreMessages}
              disabled={isLoadingMessages}
              style={{ fontSize: '12px', padding: '5px 12px' }}
            >
              {isLoadingMessages ? 'Loading older messages...' : 'Load older messages'}
            </button>
          </div>
        )}

        {/* Messages */}
        {isLoadingMessages && messages.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '18px 16px' }}>
            {[
              { sent: false, width: '58%', height: '44px' },
              { sent: true, width: '46%', height: '38px' },
              { sent: false, width: '68%', height: '54px' },
              { sent: true, width: '52%', height: '42px' },
              { sent: false, width: '40%', height: '36px' },
              { sent: true, width: '62%', height: '48px' },
            ].map((item, idx) => (
              <div
                key={`msg-skel-${idx}`}
                style={{
                  display: 'flex',
                  justifyContent: item.sent ? 'flex-end' : 'flex-start',
                }}
              >
                <div
                  className="skeleton-shimmer"
                  style={{
                    width: item.width,
                    maxWidth: '340px',
                    height: item.height,
                    borderRadius: item.sent ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                  }}
                />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              textAlign: 'center',
              padding: '40px',
            }}
          >
            <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
              No messages yet
            </div>
            <div style={{ fontSize: '13.5px', maxWidth: '300px' }}>
              Say hello to start the conversation!
            </div>
          </div>
        ) : (
          renderMessagesWithDates()
        )}

        {/* Real-Time Typing Bubble */}
        {typingUsers.length > 0 && (
          <div className="message-row received">
            <div className="typing-bubble">
              <div className="typing-dot" />
              <div className="typing-dot" />
              <div className="typing-dot" />
            </div>
          </div>
        )}

        <div ref={bottomRef} style={{ height: '1px' }} />
      </div>

      {/* Floating Scroll to Bottom Button */}
      {showScrollBottom && (
        <button
          onClick={scrollToBottom}
          className="icon-btn"
          style={{
            position: 'absolute',
            bottom: '20px',
            right: '24px',
            backgroundColor: 'var(--bg-card)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-lg)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '50%',
            width: '38px',
            height: '38px',
            zIndex: 20,
          }}
          title="Scroll to bottom"
        >
          <ChevronDownIcon width={20} height={20} />
        </button>
      )}
    </div>
  );
};
