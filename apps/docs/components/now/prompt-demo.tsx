'use client';

import { useEffect, useRef, useState } from 'react';
import { RiAddLine, RiRestartLine, RiSparkling2Fill } from '@remixicon/react';

/**
 * Una demostración que se puede tocar: se elige una frase, Oli la «escribe» y
 * la pantalla se arma bloque por bloque. Es una ilustración: los nombres y
 * las cifras son de ejemplo, y no llama a ningún servicio.
 */

interface Scenario {
  /** El nombre corto del botón. */
  label: string;
  /** Lo que la persona le pide a Oli. */
  phrase: string;
  /** El título de la pantalla que resulta. */
  screen: string;
  stats: Array<{ label: string; value: string }>;
  rows: Array<{ name: string; detail: string }>;
  /** Lo que Oli cuenta que hizo: una línea por paso. */
  log: [string, string, string];
}

const SCENARIOS: Scenario[] = [
  {
    label: 'Cobranza',
    phrase: 'Una pestaña de cobranza con las facturas vencidas de la empresa',
    screen: 'Cobranza',
    stats: [
      { label: 'Facturas vencidas', value: '37' },
      { label: 'Monto vencido', value: '$ 84 M' },
      { label: 'Mayor atraso', value: '62 días' },
    ],
    rows: [
      { name: 'F-1042', detail: '62 días' },
      { name: 'F-1038', detail: '41 días' },
      { name: 'F-1021', detail: '18 días' },
    ],
    log: ['Agregó tres cifras', 'Agregó la tabla de facturas', 'La dejó como pestaña de Empresas'],
  },
  {
    label: 'Negocios por etapa',
    phrase: 'Un resumen de mis negocios por etapa, con el total de cada una',
    screen: 'Negocios por etapa',
    stats: [
      { label: 'Negocios abiertos', value: '128' },
      { label: 'En propuesta', value: '34' },
      { label: 'Valor total', value: '$ 2.300 M' },
    ],
    rows: [
      { name: 'Calificación', detail: '52 negocios' },
      { name: 'Propuesta', detail: '34 negocios' },
      { name: 'Cierre', detail: '18 negocios' },
    ],
    log: ['Agregó tres cifras', 'Agrupó los negocios por etapa', 'La dejó en la pantalla Apps'],
  },
  {
    label: 'Visitas de la semana',
    phrase: 'Las visitas técnicas de esta semana y quién va a cada una',
    screen: 'Visitas de la semana',
    stats: [
      { label: 'Visitas', value: '14' },
      { label: 'Hoy', value: '3' },
      { label: 'Sin asignar', value: '2' },
    ],
    rows: [
      { name: 'Lun · Planta Occidente', detail: 'Ana' },
      { name: 'Mar · Frontera Norte 01', detail: 'Luis' },
      { name: 'Jue · Bodega Central', detail: 'Sin asignar' },
    ],
    log: ['Agregó tres cifras', 'Agregó la lista de visitas', 'Filtró por esta semana'],
  },
];

/** Los pasos de una pantalla: las cifras, la tabla y el cierre. */
const STAGES = 3;
const TYPE_MS = 22;
const STAGE_MS = 460;

export function PromptDemo() {
  const [index, setIndex] = useState(0);
  // Cada reproducción suma uno: así el efecto vuelve a correr con la misma frase.
  const [run, setRun] = useState(0);
  // Antes de la primera reproducción la pantalla está completa: es lo que ve
  // quien no tiene JavaScript o prefiere menos movimiento.
  const [typed, setTyped] = useState(SCENARIOS[0]!.phrase.length);
  const [stage, setStage] = useState(STAGES);
  const rootRef = useRef<HTMLDivElement>(null);
  const scenario = SCENARIOS[index]!;

  const play = (next: number) => {
    setIndex(next);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTyped(SCENARIOS[next]!.phrase.length);
      setStage(STAGES);
      return;
    }
    setTyped(0);
    setStage(0);
    setRun((count) => count + 1);
  };

  // La primera vez que entra en pantalla se reproduce sola.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        play(0);
      },
      { threshold: 0.6 },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Una reproducción: la frase letra por letra y después un bloque cada vez.
  useEffect(() => {
    if (run === 0) return;
    const length = SCENARIOS[index]!.phrase.length;
    const timers: number[] = [];
    for (let count = 1; count <= length; count += 1) {
      timers.push(window.setTimeout(() => setTyped(count), count * TYPE_MS));
    }
    const start = length * TYPE_MS + 320;
    for (let step = 1; step <= STAGES; step += 1) {
      timers.push(window.setTimeout(() => setStage(step), start + (step - 1) * STAGE_MS));
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [index, run]);

  const isTyping = typed < scenario.phrase.length;
  const isReady = stage === STAGES;

  return (
    <div
      ref={rootRef}
      className="fig fig-window demo"
      role="group"
      aria-label="Demostración: Oli arma una pantalla a partir de una frase"
    >
      <div className="fig-bar">
        <RiSparkling2Fill size={14} className="demo-spark" aria-hidden />
        <span className="fig-title">Oli</span>
        <span className="fig-muted">Constructor de apps</span>
        <button type="button" className="demo-replay" onClick={() => play(index)}>
          <RiRestartLine size={12} aria-hidden />
          Otra vez
        </button>
      </div>

      <div className="demo-body">
        <div className="demo-side">
          <p className="demo-prompt">
            {scenario.phrase.slice(0, typed)}
            <span className="demo-caret" data-typing={isTyping} aria-hidden />
          </p>
          {/* Sin `<ul>`: dentro de la prosa de un artículo, una lista hereda su sangría. */}
          <div className="demo-log" aria-live="polite">
            {scenario.log.slice(0, stage).map((line) => (
              <div key={line}>
                <RiAddLine size={12} aria-hidden />
                {line}
              </div>
            ))}
          </div>
          <div className="demo-chips">
            <span className="fig-label">Prueba con otra frase</span>
            <div>
              {SCENARIOS.map((item, position) => (
                <button
                  key={item.label}
                  type="button"
                  className="fig-chip"
                  data-tone={position === index ? undefined : 'ghost'}
                  aria-pressed={position === index}
                  onClick={() => play(position)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="demo-screen">
          <div className="fig-bar">
            <span className="fig-title">{scenario.screen}</span>
            <span className="fig-chip ml-auto" data-tone={isReady ? 'strong' : 'ghost'}>
              {isReady ? 'Lista' : 'Armando...'}
            </span>
          </div>
          <div className="demo-canvas">
            <div className="demo-stats">
              {scenario.stats.map((stat) => (
                <div key={stat.label} className="fig-panel demo-block" data-on={stage >= 1}>
                  <div className="fig-label">{stat.label}</div>
                  <div className="fig-title">{stat.value}</div>
                </div>
              ))}
            </div>
            <div className="fig-panel demo-block demo-rows" data-on={stage >= 2}>
              {scenario.rows.map((row) => (
                <div key={row.name} className="fig-row">
                  <span>{row.name}</span>
                  <span className="fig-muted">{row.detail}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
