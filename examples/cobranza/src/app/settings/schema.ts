import { Settings } from 'olibia';

// Los ajustes de la app, por espacio. Quien administra los edita; todos los
// leen. Todo vale `null` hasta que alguien lo define.
export default Settings.defineWorkspaceSchema({
  default_installments: Settings.number(),
  notify_owner: Settings.boolean(),
  erp_account: Settings.string()
});
