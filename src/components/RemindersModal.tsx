import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  Clock,
  Phone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ReminderItem, ReminderRepeat, UiLanguage } from '../types/chat';
import {
  downloadReminderIcs,
  formatReminderTime,
  ReminderPrefs,
} from '../utils/reminderUtils';

interface RemindersModalProps {
  open: boolean;
  reminders: ReminderItem[];
  prefs: ReminderPrefs;
  uiLang: UiLanguage;
  onClose: () => void;
  onCreate: (task: string, dueAt: number, repeat: ReminderRepeat) => void;
  onMarkDone: (id: string) => void;
  onDelete: (id: string) => void;
  onTestCall: (item: ReminderItem) => void;
  onPrefsChange: (next: ReminderPrefs) => void;
}

function getDefaultDateTimeValue(): string {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const RemindersModal: React.FC<RemindersModalProps> = ({
  open,
  reminders,
  prefs,
  uiLang,
  onClose,
  onCreate,
  onMarkDone,
  onDelete,
  onTestCall,
  onPrefsChange,
}) => {
  const [task, setTask] = useState('');
  const [dateTime, setDateTime] = useState(getDefaultDateTimeValue);
  const [repeat, setRepeat] = useState<ReminderRepeat>('none');
  const [tab, setTab] = useState<'active' | 'done'>('active');

  const isRtl = uiLang === 'ur' || uiLang === 'ps';
  const labels =
    uiLang === 'ur'
      ? {
          title: 'یاد دہانیاں اور الارم کال',
          subtitle: 'چیٹ میں کہیں یا یہاں خود وقت سیٹ کریں',
          taskPh: 'مثلاً کل صبح نماز، ورزش یا کال کرنا',
          add: 'محفوظ کریں',
          testCall: 'ٹیسٹ کال کریں',
          upcoming: 'آنے والی',
          completed: 'مکمل',
          emptyActive: 'کوئی فعال یاد دہانی نہیں ہے۔ چیٹ میں لکھ کر یا اوپر سے شامل کریں۔',
          emptyDone: 'ابھی کوئی مکمل شدہ یاد دہانی نہیں ہے۔',
          once: 'ایک بار',
          daily: 'روزانہ',
          weekdays: 'کام کے دن',
          weekly: 'ہفتہ وار',
          sound: 'رنگ ٹون',
          vibrate: 'وائبریشن',
          speak: 'بول کر بتانا',
          notify: 'نوٹیفکیشن اجازت',
          icsHint: 'اگر براؤزر مکمل بند ہو تو کیلنڈر آئیکن (.ics) سے فون کے اصل الارم میں شامل کریں۔',
          addAlarm: 'فون الارم',
          overdue: 'باقی',
          sampleTask: 'یہ ماریانہ کی ٹیسٹ یاد دہانی کال ہے — آپ کا الارم بالکل ٹھیک کام کر رہا ہے۔',
        }
      : uiLang === 'ps'
      ? {
          title: 'یادونې او الارم زنګ',
          subtitle: 'په چیټ کې ووایئ یا دلته وخت وټاکئ',
          taskPh: 'لکه سبا سهار ورزش یا زنګ وهل',
          add: 'خوندي کړئ',
          testCall: 'ټیسټ زنګ',
          upcoming: 'راتلونکې',
          completed: 'بشپړ شوې',
          emptyActive: 'کومه فعاله یادونه نشته.',
          emptyDone: 'کومه بشپړه شوې یادونه نشته.',
          once: 'یو ځل',
          daily: 'هره ورځ',
          weekdays: 'کاري ورځې',
          weekly: 'هفته وار',
          sound: 'غږ',
          vibrate: 'لړزه',
          speak: 'په غږ ویل',
          notify: 'خبرتیا اجازه',
          icsHint: 'که اپ بیخي بند وي، د کیلنڈر آئیکن (.ics) له لارې یې د فون په اصلي الارم کې واچوئ.',
          addAlarm: 'فون الارم',
          overdue: 'تېر شوی',
          sampleTask: 'دا د ماریانه ټیسټ یادونې زنګ دی — ستاسو الارم سم کار کوي.',
        }
      : {
          title: 'Reminders & Alarm Calls',
          subtitle: 'Tell Mariana in chat or schedule directly below',
          taskPh: 'e.g. Call Ali, take medicine, start workout',
          add: 'Save',
          testCall: 'Test Call',
          upcoming: 'Upcoming',
          completed: 'Done',
          emptyActive: 'No upcoming reminders. Ask Mariana in chat or add one above.',
          emptyDone: 'No completed reminders yet.',
          once: 'Once',
          daily: 'Daily',
          weekdays: 'Weekdays',
          weekly: 'Weekly',
          sound: 'Ringtone',
          vibrate: 'Vibrate',
          speak: 'Speak aloud',
          notify: 'Alerts',
          icsHint: 'If the browser is completely closed, tap the calendar icon (.ics) to add a native phone alarm.',
          addAlarm: 'Phone alarm',
          overdue: 'Due',
          sampleTask: 'This is a test reminder call from Mariana — your alarm is working properly.',
        };

  const activeItems = useMemo(
    () =>
      reminders
        .filter((r) => r.status === 'pending' || r.status === 'snoozed')
        .sort((a, b) => a.dueAt - b.dueAt),
    [reminders]
  );

  const doneItems = useMemo(
    () =>
      reminders
        .filter((r) => r.status === 'done' || r.status === 'dismissed')
        .sort((a, b) => (b.lastTriggeredAt || b.dueAt) - (a.lastTriggeredAt || a.dueAt)),
    [reminders]
  );

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = task.trim();
    const ts = Date.parse(dateTime);
    if (!cleaned || !Number.isFinite(ts)) return;
    onCreate(cleaned, ts, repeat);
    setTask('');
    setDateTime(getDefaultDateTimeValue());
    setRepeat('none');
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      onPrefsChange({ ...prefs, notificationsEnabled: result === 'granted' });
    } catch {
      // Ignore
    }
  };

  const notifStatus =
    typeof Notification !== 'undefined' ? Notification.permission : 'denied';

  const visibleList = tab === 'active' ? activeItems : doneItems;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-xs"
      />
      <section
        role="dialog"
        aria-modal="true"
        dir={isRtl ? 'rtl' : 'ltr'}
        aria-label={labels.title}
        className="relative z-10 w-full max-w-md max-h-[88dvh] rounded-2xl bg-white dark:bg-[#11161f] border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BellRing className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              {labels.title}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {labels.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto chat-scrollbar p-5 space-y-4">
          {/* Quick add form */}
          <form
            onSubmit={handleSubmit}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/45 space-y-2.5"
          >
            <input
              type="text"
              dir="auto"
              value={task}
              onChange={(e) => setTask(e.target.value.slice(0, 180))}
              placeholder={labels.taskPh}
              className="w-full h-9 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/35"
            />
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <input
                type="datetime-local"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                className="h-9 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/35"
              />
              <select
                value={repeat}
                onChange={(e) => setRepeat(e.target.value as ReminderRepeat)}
                className="h-9 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="none">{labels.once}</option>
                <option value="daily">{labels.daily}</option>
                <option value="weekdays">{labels.weekdays}</option>
                <option value="weekly">{labels.weekly}</option>
              </select>
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="submit"
                disabled={!task.trim()}
                className="flex-1 h-9 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {labels.add}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTestCall({
                    id: 'test_call',
                    task: labels.sampleTask,
                    dueAt: Date.now(),
                    repeat: 'none',
                    status: 'pending',
                    createdAt: Date.now(),
                  });
                }}
                className="h-9 px-3 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 cursor-pointer whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5" />
                {labels.testCall}
              </button>
            </div>
          </form>

          {/* Preferences toggles */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => onPrefsChange({ ...prefs, soundEnabled: !prefs.soundEnabled })}
              aria-pressed={prefs.soundEnabled}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                prefs.soundEnabled
                  ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              {labels.sound}
            </button>
            <button
              type="button"
              onClick={() =>
                onPrefsChange({ ...prefs, vibrationEnabled: !prefs.vibrationEnabled })
              }
              aria-pressed={prefs.vibrationEnabled}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                prefs.vibrationEnabled
                  ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              {labels.vibrate}
            </button>
            <button
              type="button"
              onClick={() =>
                onPrefsChange({ ...prefs, voiceSpeakEnabled: !prefs.voiceSpeakEnabled })
              }
              aria-pressed={prefs.voiceSpeakEnabled}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                prefs.voiceSpeakEnabled
                  ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              {labels.speak}
            </button>
            {typeof Notification !== 'undefined' && notifStatus !== 'granted' && (
              <button
                type="button"
                onClick={handleRequestNotifications}
                className="h-7 px-2.5 rounded-lg text-[11px] font-medium border border-sky-500/40 bg-sky-50 dark:bg-sky-950/35 text-sky-700 dark:text-sky-300 cursor-pointer inline-flex items-center gap-1"
              >
                <Bell className="w-3 h-3" />
                {labels.notify}
              </button>
            )}
          </div>

          {/* List tabs */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setTab('active')}
              className={`flex-1 h-7 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                tab === 'active'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {labels.upcoming} ({activeItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('done')}
              className={`flex-1 h-7 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                tab === 'done'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {labels.completed} ({doneItems.length})
            </button>
          </div>

          {/* Reminder rows */}
          {visibleList.length === 0 ? (
            <div className="py-8 text-center">
              <Clock className="w-5 h-5 mx-auto mb-2 text-slate-400" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tab === 'active' ? labels.emptyActive : labels.emptyDone}
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {visibleList.map((item) => {
                const isDue = item.dueAt <= Date.now() && tab === 'active';
                return (
                  <li
                    key={item.id}
                    className={`p-3 rounded-xl border flex items-start justify-between gap-2.5 ${
                      isDue
                        ? 'border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        dir="auto"
                        className={`text-xs font-medium break-words ${
                          tab === 'done'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.task}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono-tabular">
                        {formatReminderTime(item.dueAt, uiLang)}
                        {item.repeat !== 'none'
                          ? ` · ${
                              item.repeat === 'daily'
                                ? labels.daily
                                : item.repeat === 'weekdays'
                                ? labels.weekdays
                                : labels.weekly
                            }`
                          : ''}
                        {isDue ? ` · ${labels.overdue}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {tab === 'active' && (
                        <>
                          <button
                            type="button"
                            onClick={() => downloadReminderIcs(item)}
                            title={labels.addAlarm}
                            aria-label={labels.addAlarm}
                            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMarkDone(item.id)}
                            title="Mark done"
                            aria-label="Mark done"
                            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        title="Delete"
                        aria-label="Delete"
                        className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Honest background alarm note */}
          <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed pt-1">
            {labels.icsHint}
          </p>
        </div>
      </section>
    </div>
  );
};
