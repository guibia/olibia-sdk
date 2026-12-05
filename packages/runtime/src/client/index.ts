import type { RuntimeCore } from '../core';
import type { ClientApi } from './api';
import {
  ActivityFeed,
  Avatar,
  Badge,
  Banner,
  Button,
  Chart,
  Column,
  Columns,
  DescriptionList,
  Divider,
  EmptyState,
  Grid,
  Image,
  Link,
  List,
  LoadingState,
  OlibiaLink,
  OliBrief,
  Progress,
  RecordFields,
  RelatedRecords,
  Section,
  Stack,
  StageTracker,
  Stats,
  StatusBadge,
  Tab,
  Table,
  Tabs,
  TextBlock,
  Typography
} from './components';
import { useRootScope } from './context';
import { createData, type DataCache } from './data';
import { createForms } from './forms';
import { Forms } from './formSchema';
import { Destinations, aggregateQuery, recordsQuery, row, template } from './helpers';
import { createServer } from './server';
import { createSettings, type SettingsStore } from './settings';
import { createUi, type DialogStore } from './ui';

export interface ClientStores {
  cache: DataCache;
  dialogs: DialogStore;
  settings: SettingsStore;
}

/** El `olibia/client` de un runtime: los componentes y las funciones atadas a su puente. */
export const createClient = (core: RuntimeCore, stores: ClientStores): ClientApi => {
  const data = createData(core, stores.cache);
  const ui = createUi(core, stores.dialogs);
  const forms = createForms(core);
  const settings = createSettings(core, stores.settings);
  const server = createServer(core);

  return {
    Section,
    Columns,
    Column,
    Tabs,
    Tab,
    Stack,
    Grid,
    Divider,
    Typography,
    TextBlock,
    Badge,
    StatusBadge,
    Banner,
    Stats,
    Progress,
    EmptyState,
    LoadingState,
    Avatar,
    Image,
    DescriptionList,
    Table,
    List,
    Chart,
    RecordFields,
    RelatedRecords,
    ActivityFeed,
    StageTracker,
    OliBrief,
    Button,
    Link,
    OlibiaLink,
    showDialog: ui.showDialog,
    showToast: ui.showToast,
    alert: ui.alert,
    confirm: ui.confirm,
    Destinations,
    navigate: ui.navigate,
    Forms,
    useForm: forms.useForm,
    useAppContext: () => useRootScope().context,
    useRecord: data.useRecord,
    useRecords: data.useRecords,
    useAggregate: data.useAggregate,
    useAsyncCache: data.useAsyncCache,
    getRecord: data.getRecord,
    queryRecords: data.queryRecords,
    aggregateRecords: data.aggregateRecords,
    updateRecord: data.updateRecord,
    createRecord: data.createRecord,
    runAction: data.runAction,
    refresh: data.refresh,
    runRecordBatches: data.runRecordBatches,
    recordsQuery,
    aggregateQuery,
    row,
    template,
    Settings: settings,
    fetch: server.signedFetch,
    callServerFunction: server.callServerFunction
  };
};
