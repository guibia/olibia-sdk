import { Settings } from 'olibia';
import { Section } from 'olibia/client';
import schema from './schema';

const Page = () => <Section title="Avisos" />;

export default Settings.defineWorkspacePage(schema, Page);
