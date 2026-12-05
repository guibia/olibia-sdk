import { Grid, Progress } from 'olibia/client';

export const GridSample = () => (
  <Grid columns={3}>
    <Progress label="Meta de enero" value={80} />
    <Progress label="Meta de febrero" value={55} />
    <Progress label="Meta de marzo" value={20} />
  </Grid>
);
