import type { nudgeReminder as De } from '../de/nudge-reminder.ts';

// Namespace 'nudge', Teil 'reminder.…' (English, v13 E) – muss exakt dieselben Schlüssel wie de/nudge-reminder.ts haben
export const nudgeReminder: Record<keyof typeof De, string> = {
  'reminder.title': 'Same time tomorrow?',
  'reminder.text': 'A few minutes a day is enough. Want a daily reminder at {time}? If you’ve already hit your goal, it stays quiet.',
  'reminder.enable': 'Remind me',
  'reminder.otherTime': 'Different time',
  'reminder.noThanks': 'No thanks',
  'reminder.okTitle': 'Reminder on · daily at {time}',
  'reminder.okText': 'Change it under Profile → Reminders.',
  'reminder.okLink': 'Go to reminders',
  'reminder.deniedTitle': 'Notifications are off',
  'reminder.deniedApp': 'You can allow them in your iPhone Settings under Notifications → Mental Math.',
  'reminder.deniedWeb': 'You can allow them in your browser’s site settings.',
  'reminder.failTitle': 'That didn’t work',
  'reminder.failText': 'Try again later under Profile → Reminders.',
};
