import { Extensions } from 'olibia';
import { Section } from 'olibia/client';
import { AvatarSample } from '../../../components/avatar';
import { BadgeSample } from '../../../components/badge';
import { BannerSample } from '../../../components/banner';
import { ButtonSample } from '../../../components/button';
import { PaymentsChart, PortfolioChart } from '../../../components/chart';
import { ColumnsSample } from '../../../components/columns';
import { DescriptionListSample } from '../../../components/description-list';
import { DividerSample } from '../../../components/divider';
import { EmptyStateSample } from '../../../components/empty-state';
import { GridSample } from '../../../components/grid';
import { ImageSample } from '../../../components/image';
import { LinkSample } from '../../../components/link';
import { ListSample } from '../../../components/list';
import { LoadingStateSample } from '../../../components/loading-state';
import { ProgressSample } from '../../../components/progress';
import { SectionSample } from '../../../components/section';
import { StackSample } from '../../../components/stack';
import { StatsSample } from '../../../components/stats';
import { DealsTable, InstallmentsTable } from '../../../components/table';
import { TabsSample } from '../../../components/tabs';
import { TextBlockSample } from '../../../components/text-block';
import { TypographySample } from '../../../components/typography';
import { Greeting } from '../../../guides/context';
import { AgreementForm } from '../../../guides/forms-fields';
import { PlanForm } from '../../../guides/forms-code';
import { NavigationSample } from '../../../guides/navigation';

// Monta cada muestra que puede ir en una página, para que `olibia build` la
// empaquete y la revisión la pinte en el runtime. No sale en la documentación.
const Page = () => (
  <>
    <SectionSample />
    <ColumnsSample />
    <TabsSample />
    <StackSample />
    <GridSample />
    <DividerSample />
    <TypographySample />
    <TextBlockSample overdue />
    <BadgeSample />
    <StatsSample />
    <ProgressSample />
    <AvatarSample />
    <ImageSample />
    <DescriptionListSample />
    <BannerSample />
    <EmptyStateSample />
    <LoadingStateSample calculating />
    <Section title="Datos">
      <DealsTable />
      <InstallmentsTable />
      <ListSample />
      <PortfolioChart />
      <PaymentsChart />
    </Section>
    <ButtonSample />
    <LinkSample companyId="rec_1" />
    <NavigationSample companyId="rec_1" />
    <Greeting />
    <AgreementForm />
    <PlanForm />
  </>
);

export default Extensions.definePage({
  name: 'Muestras',
  icon: 'bookOpen',
  Page
});
