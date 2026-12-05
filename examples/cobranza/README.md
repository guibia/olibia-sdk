# Cobranza

La app de ejemplo del SDK de Olibia. Usa **todos los lugares** donde puede
aparecer una app, con lo mínimo de cada uno, para leer y copiar.

Trabaja solo con propiedades que existen en cualquier espacio: el nombre de
una empresa, y el nombre, el monto y la etapa de un negocio.

## Qué muestra

| Lugar | Dónde está | Qué hace |
| --- | --- | --- |
| Página | `src/app/pages/resumen/page.tsx` | Tres cifras, la cartera por etapa en una gráfica y una tabla que llena Olibia |
| Pestaña de una empresa | `src/app/extensions/cobranza/extension.tsx` | El resumen de Oli, las propiedades, un plan de pagos (función de servidor) y la actividad |
| Widget de una empresa | `src/app/extensions/saldo/extension.tsx` | El saldo que responde el ERP, con una llamada firmada |
| Acción de un negocio | `src/app/extensions/registrar-acuerdo/` | Un diálogo con un formulario: valida, pide confirmación y actualiza el negocio |
| Acción masiva | `src/app/extensions/mover-de-etapa/extension.tsx` | Mueve de etapa los negocios seleccionados, de a tandas |
| Acción de objeto | `src/app/extensions/cartera-por-etapa/extension.tsx` | Desde el buscador, abre la cartera por etapa en un diálogo |
| Comando | `src/app/extensions/abrir-cobranza/extension.tsx` | Desde el buscador, lleva a la página de la app |
| Ajustes | `src/app/settings/` | El esquema y la página: cada cambio se guarda solo |
| Función de servidor | `src/lib/payment-plan.server.ts` | Reparte un saldo en cuotas y guarda el plan |
| Llamada firmada | `src/lib/erp.ts` | Pide el saldo al ERP, a un host declarado en `olibia.config.ts` |

## Probarla

Desde la raíz del repo:

```bash
corepack pnpm install
corepack pnpm --filter "cobranza..." build   # compila el SDK y genera dist/cobranza-1.0.0.olibia
corepack pnpm --filter cobranza dev          # la sirve para el Modo desarrollador
corepack pnpm --filter cobranza test         # la arranca en el runtime con `olibia/testing`
```

El archivo `.olibia` se sube en Olibia, en Configuración > Developers >
SDK.

## Lo que todavía depende del servidor de Olibia

La app funciona completa en el Modo desarrollador. En una app subida, dos
partes responden «todavía no», y el código lo maneja sin romper lo demás:

| Parte | Qué muestra hoy una app subida | En `olibia dev` |
| --- | --- | --- |
| El saldo del ERP (llamada firmada) | Un aviso de que todavía no está disponible | Sale desde tu máquina, al host declarado |
| El plan de pagos (función de servidor) | Un aviso de que todavía no está disponible | Corre en tu máquina |

Para la llamada al ERP en desarrollo, crea `.env.local` con la credencial de
la conexión:

```bash
OLIBIA_CONNECTION_ERP=un-token-de-prueba
```

`erp.example.com` es un dominio de ejemplo: cámbialo por el de tu sistema en
`olibia.config.ts` y en `src/lib/erp.ts`.
