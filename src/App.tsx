import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from '@emotion/styled';
import useSWR from 'swr';
import {
  Virtuoso,
  type ListRange,
  type VirtuosoHandle,
} from 'react-virtuoso';
import { ChannelSidePanel } from './components/ChannelSidePanel';
import { JumpToast } from './components/JumpToast';
import { MessageItem } from './components/MessageItem';
import { SettingsDialog } from './components/SettingsDialog';
import { WindowControls } from './components/WindowControls';
import { ZoomControl } from './components/ZoomControl';
import { useChatMessages } from './hooks/useChatMessages';
import { useScrollAnchor } from './hooks/useScrollAnchor';
import { useZoom } from './hooks/useZoom';
import { MOCK_CHANNELS, type Channel } from './data/mockChannels';
import {
  LAST_READ_ID,
  NEWEST_ID,
  TOTAL_MESSAGES,
} from './data/mockChat';
import type { ChatMessage, EntryMode } from './types';

const MODE_KEY = 'teams-chat-demo-entry-mode';

const Shell = styled.main<{ tabbed?: boolean }>`
  height: 100dvh;
  background: #ececf3;
  ${({ tabbed }) => (tabbed ? 'display: flex; flex-direction: column;' : '')}
`;

const TabBar = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 2px;
  min-height: 36px;
  padding: 4px 8px 0;
  background: #e1e1ea;
  overflow-x: auto;
`;

const TabItem = styled.div<{ active: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 200px;
  height: 32px;
  padding: 0 8px 0 12px;
  border-radius: 8px 8px 0 0;
  background: ${({ active }) => (active ? '#f5f5f8' : 'transparent')};
  color: #242424;
  font-size: 13px;
  font-weight: ${({ active }) => (active ? 700 : 500)};
  cursor: pointer;
  user-select: none;
  box-sizing: border-box;

  &:hover {
    background: ${({ active }) => (active ? '#f5f5f8' : '#ececf3')};
  }

  span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  button {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: #616161;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
  }

  button:hover {
    background: #d7d7e2;
  }
`;

const AppFrame = styled.section`
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  height: 100%;
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid #d7d7e2;
  border-radius: 16px;
  background: #f5f5f8;
  box-shadow: 0 20px 60px rgb(31 41 55 / 12%);
`;

const ChatMain = styled.div`
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  flex: 1;
  min-width: 0;
  height: 100%;
  background: #f5f5f8;
  overflow: hidden;
`;

const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 18px;
  border-bottom: 1px solid #dedee8;
  background: #fff;
  -webkit-app-region: drag;
  user-select: none;
`;

const RoomMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;

  h1 {
    margin: 0;
    font-size: 18px;
  }

  p {
    margin: 2px 0 0;
    color: #77798b;
    font-size: 13px;
  }
`;

const RoomIcon = styled.div<{ color?: string }>`
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  color: #fff;
  background: ${({ color }) => color ?? '#5b5fc7'};
  font-weight: 800;
  flex-shrink: 0;
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  -webkit-app-region: no-drag;
`;

const ToolButton = styled.button`
  padding: 8px 11px;
  border: 1px solid #d7d8e3;
  border-radius: 9px;
  background: #fff;
  color: #34354b;
  cursor: pointer;
  -webkit-app-region: no-drag;

  &:hover {
    background: #f4f3ff;
  }
`;

const Feed = styled.div`
  position: relative;
  min-height: 0;
  padding: 0;
  margin: 0;

  [data-virtuoso-scroller] {
    --scrollbar-thumb: #c1c2d0;
    --scrollbar-thumb-hover: #9395a5;
    scrollbar-color: var(--scrollbar-thumb) var(--scrollbar-track);
    overflow-y: scroll !important;

    &::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }

    &::-webkit-scrollbar-track {
      background: var(--scrollbar-track);
    }

    &::-webkit-scrollbar-thumb {
      background-color: var(--scrollbar-thumb);
      border-radius: 999px;
    }

    &::-webkit-scrollbar-thumb:hover {
      background-color: var(--scrollbar-thumb-hover);
    }

    &::-webkit-scrollbar-button {
      display: none;
      width: 0;
      height: 0;
    }

    &::-webkit-scrollbar-corner {
      background: transparent;
    }
  }
`;

const Loading = styled.div`
  display: grid;
  height: 100%;
  place-items: center;
  color: #66687b;
`;

const LoadMarker = styled.div`
  padding: 8px;
  color: #77798b;
  text-align: center;
  font-size: 12px;
`;

const SampleFeed = styled.div`
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: #fff;
`;

const DemoNoticeBanner = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 10px;
  background: #f0f0f8;
  border: 1px solid #dcdce8;
  color: #34354b;
  font-size: 13px;

  button {
    padding: 6px 12px;
    border: none;
    border-radius: 6px;
    background: #5b5fc7;
    color: #fff;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition: background 120ms ease;

    &:hover {
      background: #4f52b2;
    }
  }
`;

const SampleCard = styled.div`
  display: flex;
  gap: 12px;
  max-width: 800px;
`;

const SampleAvatar = styled.div<{ color: string }>`
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: ${({ color }) => color};
  color: #fff;
  font-weight: 700;
  font-size: 13px;
  flex-shrink: 0;
`;

const SampleContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const SampleMeta = styled.div`
  display: flex;
  align-items: baseline;
  gap: 8px;

  strong {
    font-size: 13px;
    color: #242424;
  }

  time {
    font-size: 11px;
    color: #77798b;
  }
`;

const SampleBubble = styled.div`
  padding: 10px 14px;
  border-radius: 8px;
  background: #f8f8fa;
  border: 1px solid #e1dfdd;
  font-size: 14px;
  line-height: 1.5;
  color: #242424;
`;

const Composer = styled.footer`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  padding: 14px 18px;
  border-top: 1px solid #dedee8;
  background: #fff;
`;

const FakeInput = styled.div`
  padding: 11px 12px;
  border: 1px solid #d7d8e3;
  border-radius: 10px;
  color: #8a8b99;
  background: #fafafd;
`;

const Send = styled.button`
  padding: 0 18px;
  border: 0;
  border-radius: 10px;
  color: #fff;
  background: #5b5fc7;
  font-weight: 700;
`;

function getStoredMode(): EntryMode | null {
  const value = localStorage.getItem(MODE_KEY);
  return value === 'last-read' || value === 'newest' ? value : null;
}

const POPOUT_CHANNEL_ID = new URLSearchParams(window.location.search).get('popout');
const IS_POPOUT = POPOUT_CHANNEL_ID !== null;

const POPOUT_BROADCAST = 'teams-chat-demo-popout';

// Electron: the main process keeps a single popout window and tells it to add/focus a tab.
// Browser: ask an already-open popout window via BroadcastChannel; open one if nobody answers.
function openChannelInNewWindow(id: string) {
  if (window.electronAPI?.openChatWindow) {
    void window.electronAPI.openChatWindow(id);
    return;
  }
  const bc = new BroadcastChannel(POPOUT_BROADCAST);
  let acked = false;
  bc.onmessage = (e) => {
    if (e.data?.type === 'ack') acked = true;
  };
  bc.postMessage({ type: 'open', channelId: id });
  window.setTimeout(() => {
    bc.close();
    if (acked) return;
    const url = new URL(window.location.href);
    url.search = `?popout=${encodeURIComponent(id)}`;
    window.open(url.toString(), '_blank', 'width=900,height=700');
  }, 250);
}

export default function App() {
  const { data: channels = MOCK_CHANNELS, mutate: mutateChannels } = useSWR<Channel[]>(
    'channels',
    null,
    { fallbackData: MOCK_CHANNELS, revalidateOnFocus: false },
  );
  const [activeChannelId, setActiveChannelId] = useState<string>(POPOUT_CHANNEL_ID ?? 'project-discussion');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [tabs, setTabs] = useState<string[]>(POPOUT_CHANNEL_ID ? [POPOUT_CHANNEL_ID] : []);

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) ?? channels[0],
    [channels, activeChannelId],
  );

  const handleSelectChannel = useCallback(
    (id: string) => {
      setActiveChannelId(id);
      void mutateChannels(
        (prev = MOCK_CHANNELS) =>
          prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)),
        { revalidate: false },
      );
    },
    [mutateChannels],
  );

  const openTab = useCallback(
    (id: string) => {
      setTabs((prev) => (prev.includes(id) ? prev : [...prev, id]));
      handleSelectChannel(id);
    },
    [handleSelectChannel],
  );

  const closeTab = useCallback(
    (id: string) => {
      const index = tabs.indexOf(id);
      const next = tabs.filter((t) => t !== id);
      if (next.length === 0) {
        if (window.electronAPI?.closeCurrentWindow) void window.electronAPI.closeCurrentWindow();
        else window.close();
        return;
      }
      setTabs(next);
      if (id === activeChannelId) setActiveChannelId(next[Math.min(index, next.length - 1)]);
    },
    [tabs, activeChannelId],
  );

  useEffect(() => {
    if (!IS_POPOUT) return;
    const offIpc = window.electronAPI?.onPopoutOpenChannel?.((id) => openTab(id));
    const bc = new BroadcastChannel(POPOUT_BROADCAST);
    bc.onmessage = (e) => {
      if (e.data?.type === 'open' && typeof e.data.channelId === 'string') {
        openTab(e.data.channelId);
        bc.postMessage({ type: 'ack' });
        window.focus();
      }
    };
    return () => {
      offIpc?.();
      bc.close();
    };
  }, [openTab]);

  const storedMode = useMemo(getStoredMode, []);
  const { percentage, canZoomIn, canZoomOut, zoomIn, zoomOut, resetZoom } = useZoom();
  const [showSettings, setShowSettings] = useState(storedMode === null);
  const [draftMode, setDraftMode] = useState<EntryMode>(storedMode ?? 'last-read');
  const [entryMode, setEntryMode] = useState<EntryMode | null>(storedMode);
  const [visibleRange, setVisibleRange] = useState<ListRange>({ startIndex: 0, endIndex: 0 });
  const [highlightedId, setHighlightedId] = useState<number | null>(null);

  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const windowAtBottomRef = useRef(false);
  const stickToBottomRef = useRef(false);
  const { setScroller, suspend } = useScrollAnchor({ atBottom: stickToBottomRef });

  const handleWindowMount = useCallback(
    (targetId: number) => {
      // Virtuoso 重新掛載後的首次量測會大幅搬動內容，錨點補償要整段避開。
      suspend(1_200);
      setHighlightedId(targetId);
      window.setTimeout(() => setHighlightedId(null), 1_800);
    },
    [suspend],
  );

  const {
    messages,
    firstItemIndex,
    initialLocation,
    virtuosoKey,
    loading,
    loadingOlder,
    loadingNewer,
    loadOlderMessages,
    loadNewerMessages,
    selectAnchor,
    prefetchAdjacentPages,
    prefetchAnchor,
  } = useChatMessages({
    channelId: activeChannelId,
    entryMode: activeChannel.is50kDemo ? entryMode : null,
    onWindowMount: handleWindowMount,
  });

  /**
   * Virtuoso 的 atBottom 指的是「已載入視窗的底部」，不是「對話的最新一則」。
   * 上次閱讀模式的視窗底部離 NEWEST_ID 還很遠，在那裡黏底只會不斷觸發載入更新訊息。
   */
  const syncStickToBottom = useCallback(() => {
    stickToBottomRef.current =
      windowAtBottomRef.current && messagesRef.current.at(-1)?.id === NEWEST_ID;
  }, []);

  useEffect(() => {
    messagesRef.current = messages;
    syncStickToBottom();
  }, [messages, syncStickToBottom]);

  const focusMessage = useCallback(
    (messageId: number) => {
      const localIndex = messagesRef.current.findIndex((message) => message.id === messageId);
      if (localIndex < 0) return false;

      suspend();
      virtuosoRef.current?.scrollToIndex({
        // scrollToIndex 使用目前 data 的區域索引；firstItemIndex 只用來維持 prepend 的
        // 全域編號。兩者相加會超出 data 範圍，讓 Virtuoso 誤捲到 window 尾端。
        index: localIndex,
        align: 'center',
        behavior: 'smooth',
      });
      setHighlightedId(messageId);
      window.setTimeout(() => setHighlightedId(null), 1_800);
      return true;
    },
    [suspend],
  );

  const confirmSettings = () => {
    localStorage.setItem(MODE_KEY, draftMode);
    setEntryMode(draftMode);
    selectAnchor(
      draftMode === 'last-read' ? LAST_READ_ID : NEWEST_ID,
      draftMode === 'newest' ? 'end' : 'center',
    );
    setShowSettings(false);
  };

  const jumpToMessage = useCallback(
    (targetId: number, align: 'center' | 'end') => {
      if (focusMessage(targetId)) return;
      selectAnchor(targetId, align);
    },
    [focusMessage, selectAnchor],
  );

  const visibleStart = Math.max(0, visibleRange.startIndex - firstItemIndex);
  const visibleEnd = Math.max(visibleStart, visibleRange.endIndex - firstItemIndex);
  const visibleMessages = messages.slice(visibleStart, visibleEnd + 1);
  const firstVisibleId = visibleMessages[0]?.id;
  const lastVisibleId = visibleMessages.at(-1)?.id;

  const newestBelow =
    entryMode === 'last-read' &&
    lastVisibleId !== undefined &&
    NEWEST_ID > lastVisibleId;

  const lastReadAbove =
    entryMode === 'newest' &&
    firstVisibleId !== undefined &&
    LAST_READ_ID < firstVisibleId;

  useEffect(() => {
    if (newestBelow) {
      prefetchAnchor(NEWEST_ID, 'end');
    }
    if (lastReadAbove) {
      prefetchAnchor(LAST_READ_ID, 'center');
    }
  }, [newestBelow, lastReadAbove, prefetchAnchor]);

  return (
    <Shell tabbed={IS_POPOUT}>
      {IS_POPOUT && (
        <TabBar role="tablist" aria-label="已開啟的聊天室">
          {tabs.map((id) => {
            const channel = channels.find((c) => c.id === id);
            return (
              <TabItem
                key={id}
                role="tab"
                aria-selected={id === activeChannelId}
                active={id === activeChannelId}
                onClick={() => handleSelectChannel(id)}
                onAuxClick={(e) => {
                  if (e.button === 1) closeTab(id);
                }}
                title={channel?.name ?? id}
              >
                <span>{channel?.name ?? id}</span>
                <button
                  type="button"
                  aria-label={`關閉 ${channel?.name ?? id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(id);
                  }}
                >
                  ×
                </button>
              </TabItem>
            );
          })}
        </TabBar>
      )}
      <AppFrame>
        {!IS_POPOUT && (
        <ChannelSidePanel
          onOpenInNewWindow={openChannelInNewWindow}
          channels={channels}
          activeChannelId={activeChannelId}
          onSelectChannel={handleSelectChannel}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
        />
        )}

        <ChatMain>
          <Header
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              if (window.electronAPI) {
                void window.electronAPI.maximize();
              }
            }}
          >
            <RoomMeta>
              <RoomIcon color={activeChannel.color}>{activeChannel.tag}</RoomIcon>
              <div>
                <h1>{activeChannel.name}</h1>
                <p>
                  {activeChannel.is50kDemo
                    ? `${TOTAL_MESSAGES.toLocaleString('zh-TW')} 則模擬訊息 · 專案討論`
                    : activeChannel.topic ?? '示範聊天室'}
                </p>
              </div>
            </RoomMeta>
            <Toolbar>
              <ZoomControl
                percentage={percentage}
                canZoomIn={canZoomIn}
                canZoomOut={canZoomOut}
                onZoomIn={zoomIn}
                onZoomOut={zoomOut}
                onResetZoom={resetZoom}
              />
              {activeChannel.is50kDemo && (
                <>
                  <ToolButton onClick={() => setShowSettings(true)}>進入位置設定</ToolButton>
                  <ToolButton
                    onClick={() => {
                      localStorage.removeItem(MODE_KEY);
                      setShowSettings(true);
                    }}
                  >
                    重設首次進入
                  </ToolButton>
                </>
              )}
              {!IS_POPOUT && <WindowControls />}
            </Toolbar>
          </Header>

          {activeChannel.is50kDemo ? (
            <Feed>
              {loading ? (
                <Loading>載入訊息中…</Loading>
              ) : (
                <Virtuoso
                  key={virtuosoKey}
                  ref={virtuosoRef}
                  scrollerRef={setScroller}
                  data={messages}
                  firstItemIndex={firstItemIndex}
                  initialTopMostItemIndex={initialLocation}
                  rangeChanged={(range) => {
                    setVisibleRange(range);
                    const localStart = Math.max(0, range.startIndex - firstItemIndex);
                    const localEnd = Math.max(localStart, range.endIndex - firstItemIndex);
                    prefetchAdjacentPages(localStart, localEnd);
                  }}
                  startReached={() => void loadOlderMessages()}
                  endReached={() => void loadNewerMessages()}
                  atBottomThreshold={80}
                  atBottomStateChange={(bottom) => {
                    windowAtBottomRef.current = bottom;
                    syncStickToBottom();
                  }}
                  increaseViewportBy={{ top: 800, bottom: 900 }}
                  computeItemKey={(_, message) => message.id}
                  itemContent={(_, message) => (
                    <MessageItem
                      message={message}
                      highlighted={message.id === highlightedId}
                      firstUnread={message.id === LAST_READ_ID + 1}
                    />
                  )}
                  components={{
                    Header: () => <LoadMarker>{loadingOlder ? '載入較舊訊息…' : '向上捲動載入較舊訊息'}</LoadMarker>,
                    Footer: () => <LoadMarker>{loadingNewer ? '載入較新訊息…' : '向下捲動載入較新訊息'}</LoadMarker>,
                  }}
                />
              )}

              {newestBelow && (
                <JumpToast
                  edge="bottom"
                  label="有更新訊息，前往最新訊息"
                  onMouseEnter={() => prefetchAnchor(NEWEST_ID, 'end')}
                  onClick={() => jumpToMessage(NEWEST_ID, 'end')}
                />
              )}

              {lastReadAbove && (
                <JumpToast
                  edge="top"
                  label="上次閱讀位置在上方"
                  onMouseEnter={() => prefetchAnchor(LAST_READ_ID, 'center')}
                  onClick={() => jumpToMessage(LAST_READ_ID, 'center')}
                />
              )}
            </Feed>
          ) : (
            <SampleFeed>
              <DemoNoticeBanner>
                <span>
                  這是<strong>「{activeChannel.name}」</strong>的示範頻道。
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectChannel('project-discussion')}
                >
                  返回「專案討論 (50,000 則訊息)」
                </button>
              </DemoNoticeBanner>
              {activeChannel.sampleMessages?.map((msg) => (
                <SampleCard key={msg.id}>
                  <SampleAvatar color={msg.avatarColor}>
                    {msg.sender.slice(0, 2)}
                  </SampleAvatar>
                  <SampleContent>
                    <SampleMeta>
                      <strong>{msg.sender}</strong>
                      <time>{msg.timestamp}</time>
                    </SampleMeta>
                    <SampleBubble>{msg.content}</SampleBubble>
                  </SampleContent>
                </SampleCard>
              ))}
            </SampleFeed>
          )}

          <Composer>
            <FakeInput>輸入新訊息（demo 不送出）</FakeInput>
            <Send type="button">傳送</Send>
          </Composer>
        </ChatMain>
      </AppFrame>

      {showSettings && (
        <SettingsDialog value={draftMode} onChange={setDraftMode} onConfirm={confirmSettings} />
      )}
    </Shell>
  );
}
