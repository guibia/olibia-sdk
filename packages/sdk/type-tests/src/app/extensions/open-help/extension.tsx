import { Extensions } from 'olibia';
import { Destinations, navigate } from 'olibia/client';

export default Extensions.defineExtension({
  type: 'command',
  id: 'open-help',
  label: 'Open the collections summary',
  onTrigger: () => navigate(Destinations.appPage('summary'))
});

// @ts-expect-error a command is not bound to objects
Extensions.defineExtension({
  type: 'command',
  id: 'scoped-command',
  label: 'Scoped command',
  objects: ['company'],
  onTrigger: () => undefined
});
