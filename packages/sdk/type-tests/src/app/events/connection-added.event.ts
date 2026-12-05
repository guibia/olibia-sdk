import { getWorkspaceConnection, type AppEventHandler } from 'olibia/server';

const handler: AppEventHandler = async event => {
  if (event.type !== 'connection-added' || !event.connection) return;
  const connection = await getWorkspaceConnection(event.connection.key);
  if (connection.kind === 'secret' && connection.value === '') throw new Error('The connection has no value.');
};

export default handler;
