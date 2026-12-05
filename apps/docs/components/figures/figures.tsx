import type { ReactNode } from 'react';
import {
  RiAddLine,
  RiArrowUpLine,
  RiBuilding2Line,
  RiEqualizer2Line,
  RiFlashlightLine,
  RiLayoutColumnLine,
  RiLineChartLine,
  RiMailLine,
  RiPhoneLine,
  RiSearchLine,
  RiSortAsc,
  RiSparkling2Fill,
  RiWhatsappLine,
  RiWindowLine,
} from '@remixicon/react';

/**
 * Figuras de portada: esquemas de las pantallas de Olibia dibujados con
 * componentes, para las páginas que todavía no tienen una captura real.
 * Usan los tokens del sitio, así que se ven bien en claro y en oscuro.
 *
 * Son ilustraciones: los nombres y las cifras son de ejemplo. Cuando exista
 * la captura, se cambia la figura por `<Hero src="..." alt="..." />`.
 */

function Window({ title, right, children }: { title: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="fig fig-window">
      <div className="fig-bar">
        <span className="flex min-w-0 flex-1 items-center gap-2">{title}</span>
        {right}
      </div>
      {children}
    </div>
  );
}

function Lines({ widths }: { widths: string[] }) {
  return (
    <div className="flex flex-col gap-2">
      {widths.map((width, index) => (
        <span key={index} className="fig-line" style={{ width }} />
      ))}
    </div>
  );
}

function RecordTabs({ tabs, active }: { tabs: Array<{ label: string; count?: string }>; active: string }) {
  return (
    <div className="fig-tabs">
      {tabs.map((tab) => (
        <span key={tab.label} className="fig-tab" data-active={tab.label === active}>
          {tab.label}
          {tab.count ? <span className="fig-count">{tab.count}</span> : null}
        </span>
      ))}
    </div>
  );
}

function RecordTitle({ name }: { name: string }) {
  return (
    <>
      <RiBuilding2Line size={14} aria-hidden />
      <span className="fig-title">{name}</span>
    </>
  );
}

/** Guía de inicio: los lugares donde aparece lo que construyes. */
export function PlacesFigure() {
  return (
    <div className="fig fig-window grid grid-cols-[164px_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 p-3" style={{ borderRight: '1px solid var(--note-border)' }}>
        <Lines widths={['70%', '54%', '62%']} />
        <div>
          <div className="fig-label">Apps</div>
          <div className="flex flex-col gap-1.5">
            <span className="fig-chip">
              <RiWindowLine size={12} aria-hidden />
              Consola de créditos
            </span>
            <span className="fig-chip">
              <RiSparkling2Fill size={12} aria-hidden />
              Cobranza
            </span>
          </div>
        </div>
      </div>
      <div className="min-w-0">
        <div className="fig-bar">
          <RecordTitle name="Empresa de ejemplo" />
        </div>
        <RecordTabs
          active="Resumen"
          tabs={[{ label: 'Resumen' }, { label: 'Fronteras', count: '12' }, { label: 'Créditos' }]}
        />
        <div className="grid grid-cols-2 gap-3 p-3">
          <div className="fig-panel p-3">
            <div className="fig-label">Acciones</div>
            <div className="flex flex-wrap gap-1.5">
              <span className="fig-chip">
                <RiFlashlightLine size={12} aria-hidden />
                Aprobar empresa
              </span>
              <span className="fig-chip">
                <RiFlashlightLine size={12} aria-hidden />
                Dar créditos
              </span>
            </div>
          </div>
          <div className="fig-panel p-3">
            <div className="fig-label">Saldo del cliente</div>
            <div className="fig-title">$ 1.250.000</div>
            <div className="mt-2">
              <Lines widths={['80%']} />
            </div>
          </div>
          <div className="fig-panel col-span-2 p-3">
            <Lines widths={['92%', '76%', '84%']} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Acciones personalizadas: el formulario que abre el botón de una acción. */
export function ActionFormFigure() {
  return (
    <Window
      title={
        <>
          <RiFlashlightLine size={14} aria-hidden />
          <span className="fig-title">Aprobar empresa</span>
        </>
      }
      right={<span className="fig-muted">Empresa de ejemplo</span>}
    >
      <div className="fig-body grid grid-cols-2 gap-3">
        <div>
          <div className="fig-label">Ciudad</div>
          <div className="fig-field">Cali</div>
        </div>
        <div>
          <div className="fig-label">Estado</div>
          <div className="fig-field">
            <span className="fig-muted">Pasa a</span>&nbsp;Aprobado
          </div>
        </div>
        <div className="col-span-2">
          <div className="fig-label">Motivo</div>
          <div className="fig-field" style={{ height: 44, alignItems: 'flex-start', paddingTop: 6 }}>
            Cliente nuevo
          </div>
        </div>
      </div>
      <div
        className="flex items-center justify-end gap-2 px-3 py-2.5"
        style={{ borderTop: '1px solid var(--note-border)' }}
      >
        <span className="fig-chip" data-tone="ghost">
          Cancelar
        </span>
        <span className="fig-chip" data-tone="strong">
          Aprobar
        </span>
      </div>
    </Window>
  );
}

const RELATION_ROWS = [
  ['Frontera Norte 01', 'Bogotá', 'Activa'],
  ['Frontera Norte 02', 'Bogotá', 'Activa'],
  ['Planta Occidente', 'Cali', 'En revisión'],
  ['Bodega Central', 'Medellín', 'Activa'],
] as const;

/** Tablas de relación: una pestaña de la ficha que es una tabla. */
export function RelationTableFigure() {
  const columns = 'minmax(0,1.6fr) minmax(0,1fr) minmax(0,1fr)';
  return (
    <Window title={<RecordTitle name="Empresa de ejemplo" />}>
      <RecordTabs
        active="Fronteras"
        tabs={[{ label: 'Resumen' }, { label: 'Fronteras', count: '312' }, { label: 'Actividad' }]}
      />
      <div className="flex items-center gap-1.5 px-3 py-2.5">
        <span className="fig-chip" data-tone="ghost">
          <RiSearchLine size={12} aria-hidden />
          Buscar
        </span>
        <span className="fig-chip">
          <RiEqualizer2Line size={12} aria-hidden />
          Filtros
        </span>
        <span className="fig-chip">
          <RiSortAsc size={12} aria-hidden />
          Orden
        </span>
        <span className="fig-chip">
          <RiLayoutColumnLine size={12} aria-hidden />
          Columnas
        </span>
        <span className="fig-muted ml-auto">312 registros</span>
      </div>
      <div style={{ borderTop: '1px solid var(--note-border)' }}>
        <div className="fig-row" data-head="true" style={{ gridTemplateColumns: columns }}>
          <span>Nombre</span>
          <span>Ciudad</span>
          <span>Estado</span>
        </div>
        {RELATION_ROWS.map(([name, city, status]) => (
          <div key={name} className="fig-row" style={{ gridTemplateColumns: columns }}>
            <span className="truncate" style={{ color: 'var(--text-primary)' }}>
              {name}
            </span>
            <span>{city}</span>
            <span className="flex items-center gap-1.5">
              <span className="fig-dot" />
              {status}
            </span>
          </div>
        ))}
      </div>
    </Window>
  );
}

/** Webviews: una web propia dentro de Olibia, con la barra que dice si está conectada. */
export function WebviewFigure() {
  return (
    <Window
      title={
        <>
          <RiWindowLine size={14} aria-hidden />
          <span className="fig-title">Consola de créditos</span>
        </>
      }
      right={
        <span className="fig-chip">
          <span className="fig-dot" style={{ background: 'var(--text-primary)' }} />
          Conectada a Olibia
        </span>
      }
    >
      <div className="fig-body">
        <div className="fig-panel p-4" style={{ borderStyle: 'dashed' }}>
          <div className="fig-muted">creditos.tuempresa.com</div>
          <div className="fig-title mt-2">Hola, Ana</div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {['Créditos activos', 'Por aprobar', 'Vencidos'].map((label, index) => (
              <div key={label} className="fig-window p-2.5">
                <div className="fig-label">{label}</div>
                <div className="fig-title">{['48', '6', '3'][index]}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Window>
  );
}

/** Apps con Oli: la app a la izquierda en su marco y Oli a la derecha. */
export function OliBuilderFigure() {
  return (
    <div className="fig fig-window grid grid-cols-[minmax(0,1fr)_212px]">
      <div className="min-w-0">
        <div className="fig-bar">
          <RiSparkling2Fill size={14} aria-hidden />
          <span className="fig-title">Cobranza</span>
          <span className="fig-chip ml-auto" data-tone="strong">
            Publicar
          </span>
        </div>
        <div className="flex flex-col gap-3 p-3">
          <div className="grid grid-cols-3 gap-3">
            {[
              ['Facturas vencidas', '37'],
              ['Monto vencido', '$ 84 M'],
              ['Mayor atraso', '62 días'],
            ].map(([label, value]) => (
              <div key={label} className="fig-panel p-2.5">
                <div className="fig-label">{label}</div>
                <div className="fig-title">{value}</div>
              </div>
            ))}
          </div>
          <div className="fig-panel">
            {['F-1042', 'F-1038', 'F-1021'].map((invoice, index) => (
              <div
                key={invoice}
                className="fig-row"
                style={{ gridTemplateColumns: '64px minmax(0,1fr) 56px', borderTopWidth: index === 0 ? 0 : 1 }}
              >
                <span style={{ color: 'var(--text-primary)' }}>{invoice}</span>
                <span className="fig-line" style={{ width: ['72%', '58%', '66%'][index] }} />
                <span className="fig-muted text-right">{['62 días', '41 días', '18 días'][index]}</span>
              </div>
            ))}
            <div className="fig-row fig-muted" style={{ gridTemplateColumns: '1fr' }}>
              1-3 de 37
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2.5 p-3" style={{ borderLeft: '1px solid var(--note-border)' }}>
        <div className="flex items-center gap-1.5">
          <RiSparkling2Fill size={12} aria-hidden />
          <span className="fig-title">Oli</span>
        </div>
        <div className="fig-panel p-2.5">Una pestaña de cobranza con las facturas vencidas de la empresa.</div>
        <div className="flex flex-col gap-1.5">
          {['Agregó tres cifras', 'Agregó la tabla de facturas'].map((line) => (
            <span key={line} className="flex items-center gap-1.5">
              <RiAddLine size={12} className="fig-muted" aria-hidden />
              {line}
            </span>
          ))}
        </div>
        <div className="fig-field mt-auto justify-between">
          <span className="fig-muted">¿Qué sigue?</span>
          <RiArrowUpLine size={12} aria-hidden />
        </div>
      </div>
    </div>
  );
}

/** Negocios ganados por semana. La meta es 100: las barras que la pasan llevan el color del producto. */
const GOAL_WEEKS = [62, 78, 70, 96, 88, 110, 104, 126];
const GOAL = 100;
const GOAL_SCALE = 130;

/** Changelog: una métrica de Analytics con su meta en la misma gráfica. */
export function ReportGoalFigure() {
  return (
    <Window
      title={
        <>
          <RiLineChartLine size={14} aria-hidden />
          <span className="fig-title">Negocios ganados</span>
        </>
      }
      right={<span className="fig-chip">Este trimestre</span>}
    >
      <div className="grid grid-cols-[148px_minmax(0,1fr)] gap-3 p-3">
        <div className="fig-panel flex flex-col p-3">
          <div className="fig-label">Avance</div>
          <div className="fig-stat">86 %</div>
          <div className="fig-muted">de la meta del trimestre</div>
          <div className="fig-meter mt-auto">
            <span style={{ width: '86%' }} />
          </div>
        </div>
        <div className="fig-panel p-3">
          <div className="fig-chart">
            <span className="fig-goal" style={{ bottom: `${(GOAL / GOAL_SCALE) * 100}%` }}>
              <span>Meta</span>
            </span>
            {GOAL_WEEKS.map((value, index) => (
              <span
                key={index}
                className="fig-bar-mark"
                data-reached={value >= GOAL}
                style={{ height: `${(value / GOAL_SCALE) * 100}%` }}
              />
            ))}
          </div>
          <div className="fig-axis">
            <span>Sem 1</span>
            <span>Sem 8</span>
          </div>
        </div>
      </div>
    </Window>
  );
}

const INBOX_ROWS = [
  { name: 'Ana Rojas', preview: 'Perfecto, quedo atenta a la visita.', time: '10:42', icon: RiWhatsappLine },
  { name: 'Luis Mora', preview: 'Adjunto la factura de octubre.', time: '09:15', icon: RiMailLine },
  { name: 'Carla Díaz', preview: 'Llamada de 4 minutos', time: 'Ayer', icon: RiPhoneLine },
];

/** Changelog: correo, llamadas y WhatsApp de un cliente en un solo hilo. */
export function InboxFigure() {
  return (
    <div className="fig fig-window grid grid-cols-[212px_minmax(0,1fr)] max-sm:grid-cols-1">
      <div className="max-sm:hidden" style={{ borderRight: '1px solid var(--note-border)' }}>
        <div className="fig-bar">
          <span className="fig-title">Bandeja</span>
          <span className="fig-chip ml-auto">3 abiertas</span>
        </div>
        {INBOX_ROWS.map((row, index) => (
          <div key={row.name} className="fig-thread" data-active={index === 0}>
            <row.icon size={14} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="fig-title">{row.name}</span>
                <span className="fig-muted">{row.time}</span>
              </span>
              <span className="fig-muted block truncate">{row.preview}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="fig-bar">
          <span className="fig-title">Ana Rojas</span>
          <span className="fig-muted">Empresa de ejemplo</span>
        </div>
        <div className="flex flex-1 flex-col gap-2 p-3">
          <span className="fig-event">
            <RiMailLine size={12} aria-hidden />
            Correo · Lun 9:02
          </span>
          <span className="fig-bubble">¿Pueden revisar el medidor esta semana?</span>
          <span className="fig-event">
            <RiPhoneLine size={12} aria-hidden />
            Llamada · 4 min
          </span>
          <span className="fig-bubble" data-own="true">
            Listo, la visita queda para el jueves a las 10.
          </span>
          <span className="fig-bubble">Perfecto, quedo atenta a la visita.</span>
          <div className="fig-field mt-auto justify-between">
            <span className="fig-muted">Responder por WhatsApp</span>
            <RiArrowUpLine size={12} aria-hidden />
          </div>
        </div>
      </div>
    </div>
  );
}
