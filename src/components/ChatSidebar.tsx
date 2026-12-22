import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Folder,
  FolderPlus,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings2,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { ChatFolderId, Conversation, Project, UiLanguage } from '../types/chat';
import { CHAT_FOLDER_IDS, getUiText } from '../utils/i18n';
import { getProjectDotClass } from '../utils/projectUtils';

interface ChatSidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  open: boolean;
  darkMode: boolean;
  uiLang: UiLanguage;
  folderMap: Record<string, ChatFolderId>;
  projects: Project[];
  chatProjectMap: Record<string, string>;
  activeProjectId: string | null;
  onSelectProject: (projectId: string | null) => void;
  onOpenNewProject: () => void;
  onEditProject: (project: Project) => void;
  onSetChatProject: (chatId: string, projectId: string | null) => void;
  onSetChatFolder: (chatId: string, folder: ChatFolderId | null) => void;
  onToggleTheme: () => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onRenameChat: (id: string, title: string) => void;
  onTogglePinChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
}

type BucketKey = 'pinned' | 'today' | 'yesterday' | 'earlier';

function getDateBucket(timestamp: number): 'today' | 'yesterday' | 'earlier' {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  if (timestamp >= startOfToday) return 'today';
  if (timestamp >= startOfYesterday) return 'yesterday';
  return 'earlier';
}

const LONG_PRESS_MS = 450;

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  conversations,
  activeId,
  open,
  darkMode,
  uiLang,
  folderMap,
  projects,
  chatProjectMap,
  activeProjectId,
  onSelectProject,
  onOpenNewProject,
  onEditProject,
  onSetChatProject,
  onSetChatFolder,
  onToggleTheme,
  onCloseMobile,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onTogglePinChat,
  onDeleteChat,
}) => {
  const t = getUiText(uiLang);
  const [query, setQuery] = useState('');
  const [activeFolder, setActiveFolder] = useState<'all' | ChatFolderId>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [menuChatId, setMenuChatId] = useState<string | null>(null);

  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressedRef = useRef(false);

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  useEffect(() => {
    return () => clearPressTimer();
  }, []);

  useEffect(() => {
    if (!menuChatId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuChatId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuChatId]);

  const savedChats = useMemo(
    () => conversations.filter((c) => c.messages.length > 0),
    [conversations]
  );

  const folderCounts = useMemo(() => {
    const counts: Record<ChatFolderId, number> = {
      work: 0,
      coding: 0,
      study: 0,
      business: 0,
      personal: 0,
    };
    for (const c of savedChats) {
      const f = folderMap[c.id];
      if (f && f in counts) counts[f] += 1;
    }
    return counts;
  }, [folderMap, savedChats]);

  const projectCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of savedChats) {
      const pid = chatProjectMap[c.id];
      if (pid) counts[pid] = (counts[pid] || 0) + 1;
    }
    return counts;
  }, [chatProjectMap, savedChats]);

  const projectById = useMemo(() => {
    const map: Record<string, Project> = {};
    for (const p of projects) map[p.id] = p;
    return map;
  }, [projects]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = savedChats
      .filter((c) => {
        if (activeProjectId && chatProjectMap[c.id] !== activeProjectId) {
          return false;
        }
        if (activeFolder !== 'all' && folderMap[c.id] !== activeFolder) {
          return false;
        }
        if (!q) return true;
        if (c.title.toLowerCase().includes(q)) return true;
        return c.messages.some((m) => m.text.toLowerCase().includes(q));
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const buckets: Record<BucketKey, Conversation[]> = {
      pinned: [],
      today: [],
      yesterday: [],
      earlier: [],
    };
    for (const c of filtered) {
      if (c.pinned) {
        buckets.pinned.push(c);
      } else {
        buckets[getDateBucket(c.updatedAt)].push(c);
      }
    }
    return buckets;
  }, [activeFolder, activeProjectId, chatProjectMap, folderMap, savedChats, query]);

  const projectLabels =
    uiLang === 'ur'
      ? { heading: 'پروجیکٹس', add: 'نیا پروجیکٹ', move: 'پروجیکٹ', none: 'کوئی نہیں' }
      : uiLang === 'ps'
      ? { heading: 'پروژې', add: 'نوې پروژه', move: 'پروژه', none: 'هېڅ' }
      : { heading: 'Projects', add: 'New project', move: 'Project', none: 'None' };

  const startRename = (c: Conversation) => {
    setMenuChatId(null);
    setEditingId(c.id);
    setDraftTitle(c.title);
  };

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) onRenameChat(id, trimmed.slice(0, 80));
    setEditingId(null);
  };

  const handlePointerDown = (c: Conversation, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearPressTimer();
    longPressedRef.current = false;
    pressStartRef.current = { x: e.clientX, y: e.clientY };
    pressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      setMenuChatId(c.id);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(15);
        } catch {
          // Ignore
        }
      }
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pressStartRef.current;
    if (!start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
      clearPressTimer();
    }
  };

  const handleContextMenu = (c: Conversation, e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    clearPressTimer();
    longPressedRef.current = true;
    setMenuChatId(c.id);
  };

  const hasResults =
    grouped.pinned.length > 0 ||
    grouped.today.length > 0 ||
    grouped.yesterday.length > 0 ||
    grouped.earlier.length > 0;

  const bucketLabels: Record<BucketKey, string> = {
    pinned: t.pinned,
    today: t.today,
    yesterday: t.yesterday,
    earlier: t.earlier,
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {open && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-slate-950/40 md:hidden"
        />
      )}

      {/* Dismiss backdrop when chat action menu is open */}
      {menuChatId && (
        <div
          onClick={() => setMenuChatId(null)}
          aria-hidden="true"
          className="fixed inset-0 z-40"
        />
      )}

      <aside
        aria-label="Conversation history"
        dir={t.dir}
        onClick={() => {
          if (menuChatId) setMenuChatId(null);
        }}
        className={`fixed inset-y-0 left-0 z-40 w-[268px] shrink-0 flex flex-col bg-[#f8f9fb] dark:bg-[#0f141c] border-r border-slate-200/80 dark:border-slate-800/80 transition-transform duration-200 md:static md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full md:hidden'
        }`}
      >
        {/* Top New Chat Action */}
        <div className="p-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMenuChatId(null);
              onNewChat();
              onCloseMobile();
            }}
            className="flex-1 h-10 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-800 dark:hover:bg-white shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            {t.newChat}
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t.closeSidebar}
            className="md:hidden h-10 w-10 rounded-xl inline-flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input */}
        <div className="px-3 pb-2">
          <div className="relative">
            <Search
              className={`w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                t.dir === 'rtl' ? 'right-3' : 'left-3'
              }`}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchChats}
              aria-label={t.searchChats}
              className={`w-full h-9 rounded-xl bg-white dark:bg-[#161d28] border border-slate-200/80 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 transition-colors ${
                t.dir === 'rtl' ? 'pr-8 pl-7' : 'pl-8 pr-7'
              }`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t.clearSearch}
                className={`absolute top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer ${
                  t.dir === 'rtl' ? 'left-2' : 'right-2'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Separate Projects Workspace Section */}
        <div className="px-3 pb-2">
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {projectLabels.heading}
            </span>
            <button
              type="button"
              onClick={onOpenNewProject}
              aria-label={projectLabels.add}
              title={projectLabels.add}
              className="h-5 px-1.5 rounded-md text-[10px] font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <FolderPlus className="w-3 h-3" />
              <span>+</span>
            </button>
          </div>
          {projects.length > 0 && (
            <div className="space-y-0.5">
              {projects.map((proj) => {
                const selected = activeProjectId === proj.id;
                const count = projectCounts[proj.id] || 0;
                return (
                  <div
                    key={proj.id}
                    className={`group/proj flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg text-xs transition-colors ${
                      selected
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProject(selected ? null : proj.id)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-start cursor-pointer"
                    >
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${getProjectDotClass(proj.color)}`}
                      />
                      <span dir="auto" className="truncate flex-1">
                        {proj.name}
                      </span>
                      {count > 0 && (
                        <span
                          className={`text-[10px] font-mono-tabular ${
                            selected ? 'opacity-75' : 'text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Edit ${proj.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditProject(proj);
                      }}
                      className={`h-5 w-5 rounded inline-flex items-center justify-center shrink-0 cursor-pointer transition-opacity ${
                        selected
                          ? 'opacity-80 hover:opacity-100'
                          : 'opacity-0 group-hover/proj:opacity-100 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Settings2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Clean Horizontal Folder Filter Strip (zero vertical scroll trap) */}
        {savedChats.length > 0 && (
          <div className="px-3 pb-2">
            <div className="flex items-center gap-1 x-scroll-smooth no-scrollbar pb-0.5">
              <button
                type="button"
                aria-pressed={activeFolder === 'all'}
                onClick={() => setActiveFolder('all')}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeFolder === 'all'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                }`}
              >
                {t.allFolders}
              </button>
              {CHAT_FOLDER_IDS.map((fId) => {
                const count = folderCounts[fId];
                const isSelected = activeFolder === fId;
                return (
                  <button
                    key={fId}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveFolder(isSelected ? 'all' : fId)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1 ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span>{t.folders[fId]}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono-tabular text-[10px] ${
                          isSelected ? 'opacity-75' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Scrollable Conversation Groups */}
        <nav className="flex-1 overflow-y-auto chat-scrollbar px-2.5 py-2 space-y-4">
          {!hasResults ? (
            <div className="px-3 py-8 text-center">
              <MessageSquare className="w-5 h-5 mx-auto mb-2 text-slate-400" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {query || activeFolder !== 'all'
                  ? t.noSearchMatches
                  : t.emptyChats}
              </p>
            </div>
          ) : (
            (['pinned', 'today', 'yesterday', 'earlier'] as const).map((bucket) => {
              const items = grouped[bucket];
              if (items.length === 0) return null;
              return (
                <div key={bucket}>
                  <div className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    {bucket === 'pinned' && <Pin className="w-3 h-3" />}
                    {bucketLabels[bucket]}
                  </div>
                  <ul className="space-y-0.5">
                    {items.map((c) => {
                      const isActive = c.id === activeId;
                      const isEditing = editingId === c.id;
                      const isMenuOpen = menuChatId === c.id;
                      const assignedFolder = folderMap[c.id] ?? null;
                      return (
                        <li key={c.id} className="relative group/item">
                          {isEditing ? (
                            <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                              <input
                                autoFocus
                                type="text"
                                value={draftTitle}
                                onChange={(e) => setDraftTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitRename(c.id);
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                onBlur={() => commitRename(c.id)}
                                className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
                              />
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => commitRename(c.id)}
                                aria-label="Save title"
                                className="p-1 text-slate-600 dark:text-slate-300 hover:text-sky-600 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div
                              role="button"
                              tabIndex={0}
                              onPointerDown={(e) => handlePointerDown(c, e)}
                              onPointerMove={handlePointerMove}
                              onPointerUp={clearPressTimer}
                              onPointerCancel={clearPressTimer}
                              onPointerLeave={clearPressTimer}
                              onContextMenu={(e) => handleContextMenu(c, e)}
                              onClick={() => {
                                if (longPressedRef.current) {
                                  longPressedRef.current = false;
                                  return;
                                }
                                setMenuChatId(null);
                                onSelectChat(c.id);
                                onCloseMobile();
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  onSelectChat(c.id);
                                  onCloseMobile();
                                }
                              }}
                              className={`flex items-center gap-2 px-2.5 py-2.5 rounded-lg text-sm transition-colors cursor-pointer select-none ${
                                isActive
                                  ? 'bg-slate-200/75 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium'
                                  : isMenuOpen
                                  ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              {c.isVoiceCall && (
                                <AudioLines
                                  className="w-3.5 h-3.5 text-slate-400 shrink-0"
                                  aria-label="Voice chat"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <span dir="auto" className="truncate block">
                                  {c.title}
                                </span>
                                {(assignedFolder || chatProjectMap[c.id]) && (
                                  <span className="flex items-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500 leading-tight mt-0.5 truncate">
                                    {chatProjectMap[c.id] && projectById[chatProjectMap[c.id]] && (
                                      <span className="inline-flex items-center gap-1 truncate">
                                        <span
                                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${getProjectDotClass(
                                            projectById[chatProjectMap[c.id]].color
                                          )}`}
                                        />
                                        {projectById[chatProjectMap[c.id]].name}
                                      </span>
                                    )}
                                    {assignedFolder && activeFolder === 'all' && (
                                      <span className="truncate">{t.folders[assignedFolder]}</span>
                                    )}
                                  </span>
                                )}
                              </div>
                              {c.pinned && (
                                <Pin className="w-3 h-3 text-slate-400 shrink-0" />
                              )}
                              <button
                                type="button"
                                aria-label={t.chatOptions}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuChatId((prev) => (prev === c.id ? null : c.id));
                                }}
                                className={`h-6 w-6 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/80 dark:hover:bg-slate-700/70 transition-opacity shrink-0 cursor-pointer ${
                                  isMenuOpen
                                    ? 'opacity-100'
                                    : 'opacity-0 md:group-hover/item:opacity-100 focus:opacity-100'
                                }`}
                              >
                                <MoreHorizontal className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          {/* Long-press / Right-click / Desktop hover Action Menu */}
                          {isMenuOpen && !isEditing && (
                            <div
                              role="menu"
                              onClick={(e) => e.stopPropagation()}
                              className={`absolute top-full mt-1 z-50 w-44 rounded-xl bg-white dark:bg-[#1a2230] border border-slate-200 dark:border-slate-700 shadow-lg p-1 ${
                                t.dir === 'rtl' ? 'left-2' : 'right-2'
                              }`}
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setMenuChatId(null);
                                  onTogglePinChat(c.id);
                                }}
                                className="w-full px-2.5 py-2 rounded-lg text-start text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60 flex items-center gap-2 cursor-pointer"
                              >
                                {c.pinned ? (
                                  <>
                                    <PinOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    {t.unpin}
                                  </>
                                ) : (
                                  <>
                                    <Pin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    {t.pin}
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => startRename(c)}
                                className="w-full px-2.5 py-2 rounded-lg text-start text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60 flex items-center gap-2 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                {t.rename}
                              </button>

                              {/* Folder assignment */}
                              <div className="my-1 border-t border-slate-200/80 dark:border-slate-700/70" />
                              <div className="px-2.5 pt-1 pb-1 text-[10px] font-medium text-slate-400 flex items-center gap-1">
                                <Folder className="w-3 h-3" />
                                {t.moveToFolder}
                              </div>
                              <div className="grid grid-cols-2 gap-0.5 px-0.5 pb-1">
                                {CHAT_FOLDER_IDS.map((fId) => {
                                  const selected = assignedFolder === fId;
                                  return (
                                    <button
                                      key={fId}
                                      type="button"
                                      onClick={() => {
                                        onSetChatFolder(c.id, selected ? null : fId);
                                        setMenuChatId(null);
                                      }}
                                      className={`px-2 py-1.5 rounded-md text-[11px] font-medium text-start truncate cursor-pointer transition-colors ${
                                        selected
                                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                                      }`}
                                    >
                                      {t.folders[fId]}
                                    </button>
                                  );
                                })}
                                {assignedFolder && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSetChatFolder(c.id, null);
                                      setMenuChatId(null);
                                    }}
                                    className="px-2 py-1.5 rounded-md text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-start cursor-pointer"
                                  >
                                    {t.noFolder}
                                  </button>
                                )}
                              </div>

                              {/* Project assignment */}
                              {projects.length > 0 && (
                                <>
                                  <div className="my-1 border-t border-slate-200/80 dark:border-slate-700/70" />
                                  <div className="px-2.5 pt-1 pb-1 text-[10px] font-medium text-slate-400 flex items-center gap-1">
                                    <FolderPlus className="w-3 h-3" />
                                    {projectLabels.move}
                                  </div>
                                  <div className="space-y-0.5 px-0.5 pb-1 max-h-28 overflow-y-auto">
                                    {projects.map((proj) => {
                                      const selected = chatProjectMap[c.id] === proj.id;
                                      return (
                                        <button
                                          key={proj.id}
                                          type="button"
                                          onClick={() => {
                                            onSetChatProject(c.id, selected ? null : proj.id);
                                            setMenuChatId(null);
                                          }}
                                          className={`w-full px-2 py-1.5 rounded-md text-[11px] font-medium text-start truncate cursor-pointer flex items-center gap-1.5 transition-colors ${
                                            selected
                                              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                                          }`}
                                        >
                                          <span
                                            className={`h-2 w-2 rounded-full shrink-0 ${getProjectDotClass(proj.color)}`}
                                          />
                                          <span className="truncate">{proj.name}</span>
                                        </button>
                                      );
                                    })}
                                    {chatProjectMap[c.id] && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onSetChatProject(c.id, null);
                                          setMenuChatId(null);
                                        }}
                                        className="w-full px-2 py-1 rounded-md text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-start cursor-pointer"
                                      >
                                        {projectLabels.none}
                                      </button>
                                    )}
                                  </div>
                                </>
                              )}

                              <div className="my-1 border-t border-slate-200/80 dark:border-slate-700/70" />

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setMenuChatId(null);
                                  onDeleteChat(c.id);
                                }}
                                className="w-full px-2.5 py-2 rounded-lg text-start text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                {t.delete}
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })
          )}
        </nav>

        {/* Quiet Footer: Theme Switch */}
        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {t.chatCount(savedChats.length)}
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            {darkMode ? (
              <>
                <Sun className="w-3.5 h-3.5" />
                {t.light}
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" />
                {t.dark}
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
};
