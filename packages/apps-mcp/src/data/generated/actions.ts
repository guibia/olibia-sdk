// Generado por scripts/gen-data.mjs a partir de la página `api/actions` de la documentación. No se edita a mano.
// Para regenerarlo: corepack pnpm --filter @olibia-internal/apps-mcp gen:data

/** Las acciones de Olibia que la documentación publica. Un JSON por elemento: así un cambio en uno se ve en su línea. */
export const ACTIONS: readonly string[] = [
  "{\"key\":\"crm.record.create\",\"description\":\"Crea un registro de cualquier objeto\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.record.update\",\"description\":\"Actualiza valores de un registro\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.record.move_stage\",\"description\":\"Mueve de etapa, con el motivo si se gana o se pierde\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.record.assign\",\"description\":\"Cambia el responsable\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.record.link\",\"description\":\"Vincula o desvincula registros por una relación\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.record.unlink\",\"description\":\"Vincula o desvincula registros por una relación\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.record.archive\",\"description\":\"Archiva un registro\",\"risk\":\"destructive\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.deal.create\",\"description\":\"Crea un lead o un negocio en una etapa, con su valor\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.note.create\",\"description\":\"Deja una nota en un registro\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.task.create\",\"description\":\"Crea o completa una tarea\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.task.complete\",\"description\":\"Crea o completa una tarea\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"crm.email.send\",\"description\":\"Envía un correo desde el buzón de quien actúa\",\"risk\":\"write\",\"requiresConfirmation\":true}",
  "{\"key\":\"crm.whatsapp.send_template\",\"description\":\"Envía una plantilla de WhatsApp\",\"risk\":\"write\",\"requiresConfirmation\":true}",
  "{\"key\":\"webhook.send\",\"description\":\"Llama a un endpoint con una conexión\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"workflow.run\",\"description\":\"Ejecuta un workflow sobre un registro\",\"risk\":\"write\",\"requiresConfirmation\":false}",
  "{\"key\":\"workflow.create\",\"description\":\"Crea o enciende un workflow\",\"risk\":\"admin\",\"requiresConfirmation\":false}",
  "{\"key\":\"workflow.activate\",\"description\":\"Crea o enciende un workflow\",\"risk\":\"admin\",\"requiresConfirmation\":false}",
  "{\"key\":\"pipeline.create\",\"description\":\"Crea o cambia un pipeline y sus etapas\",\"risk\":\"admin\",\"requiresConfirmation\":false}",
  "{\"key\":\"pipeline.update\",\"description\":\"Crea o cambia un pipeline y sus etapas\",\"risk\":\"admin\",\"requiresConfirmation\":false}",
  "{\"key\":\"object.attribute.create\",\"description\":\"Crea una propiedad\",\"risk\":\"admin\",\"requiresConfirmation\":false}"
];
