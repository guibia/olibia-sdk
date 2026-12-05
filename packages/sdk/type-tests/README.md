# Una app de muestra, solo para revisar los tipos

Esta carpeta es un proyecto de app como el que crea la plantilla. No se
compila ni se publica: la prueba `src/dist.test.ts` la revisa con `tsc` contra
los tipos ya compilados del paquete (`dist/`), con el `tsconfig.json` que
tendría una app de verdad. Si un cambio rompe lo que escribe quien programa
una app, falla acá.

Las líneas con `@ts-expect-error` son errores que el SDK tiene que encontrar
al compilar.

`.olibia/register.d.ts` no está en el repo: lo escribe la prueba, como lo
escribiría el comando `olibia` en un proyecto de verdad.
