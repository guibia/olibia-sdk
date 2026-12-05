import { Banner, Typography, useAppContext } from 'olibia/client';

export const Greeting = () => {
  const { user, dev } = useAppContext();
  return (
    <>
      <Typography.Body>{`Hola, ${user.name ?? 'equipo'}.`}</Typography.Body>
      {dev && <Banner tone="info">Esta app corre desde tu máquina.</Banner>}
    </>
  );
};
