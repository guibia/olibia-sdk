import { Settings } from 'olibia';

export default Settings.defineWorkspaceSchema({
  api_host: Settings.string(),
  days_overdue: Settings.number(),
  notify: Settings.boolean()
});
