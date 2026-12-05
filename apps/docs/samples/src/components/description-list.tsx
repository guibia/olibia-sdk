import { Badge, DescriptionList } from 'olibia/client';

export const DescriptionListSample = () => (
  <DescriptionList>
    <DescriptionList.Item label="Plan" value="Empresarial" />
    <DescriptionList.Item label="Renovación">15 de marzo de 2027</DescriptionList.Item>
    <DescriptionList.Item label="Estado">
      <Badge tone="success">Activo</Badge>
    </DescriptionList.Item>
  </DescriptionList>
);
