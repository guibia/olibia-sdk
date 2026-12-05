import { Settings } from 'olibia';

export default Settings.defineWorkspaceSchema({
  grace_days: Settings.number(),
  notify_by_email: Settings.boolean(),
  sender: Settings.string()
});
