'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type KeyboardEvent } from 'react';
import { RiArrowRightLine } from '@remixicon/react';
import { ProductDot } from '@/components/changelog/product-dot';
import {
  InboxFigure,
  OliBuilderFigure,
  RelationTableFigure,
  ReportGoalFigure,
} from '@/components/figures/figures';
import {
  changelog,
  formatDate,
  getProduct,
  monthName,
  parseDate,
  products,
  type ChangelogEntry,
  type ChangelogFigure,
  type ProductKey,
} from '@/lib/changelog';
import { cn } from '@/lib/cn';

const FIGURES: Record<ChangelogFigure, ComponentType> = {
  'oli-builder': OliBuilderFigure,
  'relation-table': RelationTableFigure,
  'report-goal': ReportGoalFigure,
  inbox: InboxFigure,
};

const FIX_LABEL = { improvement: 'Mejora', fix: 'Arreglo' } as const;

/** El parámetro de la URL que recuerda el filtro: `/changelog?producto=crm`. */
const FILTER_PARAM = 'producto';

const DAY = 86_400_000;

/** A cuántos días de la entrada activa todavía se levantan las marcas de la regla. */
const WAVE_REACH = 5;
/** Cuántos encuadres del fondo hay (`.hero[data-spot]` en `globals.css`): dos entregas seguidas no repiten. */
const BACKDROP_SPOTS = 4;

/**
 * La regla de la línea de tiempo: un día por marca, desde el lunes anterior a
 * la primera entrada hasta tres días después de la última. Sale de las fechas
 * de las entradas, no de la fecha de hoy: así la página compilada no cambia
 * con el día en que se mira.
 */
function buildRuler(entries: ChangelogEntry[]) {
  const times = entries.map((entry) => parseDate(entry.date).getTime());
  const first = new Date(Math.min(...times) - 4 * DAY);
  const start = first.getTime() - ((first.getUTCDay() + 6) % 7) * DAY;
  const end = Math.max(...times) + 3 * DAY;
  const days = Math.round((end - start) / DAY);
  const ticks = Array.from({ length: days + 1 }, (_, index) => {
    const date = new Date(start + index * DAY);
    const isMonth = date.getUTCDate() === 1 || index === 0;
    const withYear = index === 0 || date.getUTCMonth() === 0;
    return {
      day: index,
      kind: isMonth ? 'month' : date.getUTCDay() === 1 ? 'week' : 'day',
      label: isMonth ? `${monthName(date.getUTCMonth())}${withYear ? ` ${date.getUTCFullYear()}` : ''}` : undefined,
      position: (index / days) * 100,
    };
  });
  /** El día de una fecha dentro de la regla, contado desde su inicio. */
  const dayOf = (iso: string) => Math.round((parseDate(iso).getTime() - start) / DAY);
  const position = (iso: string) => (dayOf(iso) / days) * 100;
  return { ticks, dayOf, position };
}

const ruler = buildRuler(changelog);

function isProductKey(value: string | null): value is ProductKey {
  return products.some((product) => product.key === value);
}

function findEntry(date: string | undefined): ChangelogEntry | undefined {
  return changelog.find((entry) => entry.date === date);
}

interface TimelineProps {
  /** Las entradas que pasan el filtro: las demás se ven apagadas. */
  visible: Set<string>;
  active: string | undefined;
  onPick: (date: string) => void;
}

/**
 * La línea de tiempo: una regla con un día por marca y un punto por entrega,
 * del color de su producto. Acompaña la lectura: el punto de la entrada que
 * se está leyendo se enciende, su rótulo se desliza hasta él y las marcas de
 * alrededor se levantan como una ola. También lleva: un clic en un punto baja
 * hasta su entrada.
 */
function Timeline({ visible, active, onPick }: TimelineProps) {
  const [preview, setPreview] = useState<string>();
  const shown = findEntry(preview ?? active);
  const shownDay = shown ? ruler.dayOf(shown.date) : undefined;
  const shownPosition = shown ? ruler.position(shown.date) : 0;
  const activePosition = active ? ruler.position(active) : 100;
  // De la más vieja a la más nueva, como se leen en la regla.
  const ordered = [...changelog].reverse();

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, date: string) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const reachable = ordered.filter((entry) => visible.has(entry.date));
    const index = reachable.findIndex((entry) => entry.date === date);
    const next = reachable[index + (event.key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    document.getElementById(`marker-${next.date}`)?.focus();
  };

  return (
    <nav className="cl-timeline" aria-label="Línea de tiempo del changelog">
      <div className="cl-track">
        {shown ? (
          <>
            {/* El rótulo se corre tanto como avanza: así nunca se sale de la regla. */}
            <div
              className="cl-flag"
              style={{ left: `${shownPosition}%`, transform: `translateX(-${shownPosition}%)` }}
              aria-hidden
            >
              <ProductDot products={shown.products} />
              <span className="cl-flag-title">{shown.title}</span>
              <span className="cl-flag-date">{formatDate(shown.date)}</span>
            </div>
            <span className="cl-stem" style={{ left: `${shownPosition}%` }} aria-hidden />
          </>
        ) : null}

        <div className="cl-line" aria-hidden />
        {/* Lo leído: de la entrega más nueva (a la derecha) hasta la que se está leyendo. */}
        <div className="cl-progress" style={{ clipPath: `inset(0 0 0 ${activePosition}%)` }} aria-hidden />

        {ordered.map((entry) => {
          const [first, second = first] = entry.products;
          const style = {
            left: `${ruler.position(entry.date)}%`,
            '--dot-a': `var(--product-${first})`,
            '--dot-b': `var(--product-${second})`,
          } as CSSProperties;
          return (
            <button
              key={entry.date}
              id={`marker-${entry.date}`}
              type="button"
              className="cl-marker"
              data-active={entry.date === active}
              disabled={!visible.has(entry.date)}
              aria-current={entry.date === active ? 'true' : undefined}
              aria-label={`${formatDate(entry.date)}: ${entry.title}`}
              style={style}
              onClick={() => onPick(entry.date)}
              onKeyDown={(event) => onKeyDown(event, entry.date)}
              onPointerEnter={() => setPreview(entry.date)}
              onPointerLeave={() => setPreview(undefined)}
              onFocus={() => setPreview(entry.date)}
              onBlur={() => setPreview(undefined)}
            />
          );
        })}

        <div className="cl-ticks" aria-hidden>
          {ruler.ticks.map((tick) => {
            // La ola: cuanto más cerca de la entrada activa, más alta la marca.
            const distance = shownDay === undefined ? WAVE_REACH : Math.abs(tick.day - shownDay);
            const lift = Math.max(0, 1 - distance / WAVE_REACH) ** 2;
            return (
              <span
                key={tick.day}
                className="cl-tick"
                data-kind={tick.kind}
                style={{ '--lift': lift.toFixed(3) } as CSSProperties}
              />
            );
          })}
        </div>
        <div className="cl-months" aria-hidden>
          {ruler.ticks
            .filter((tick) => tick.label)
            .map((tick) => (
              <span key={tick.day} style={{ left: `${tick.position}%` }}>
                {tick.label}
              </span>
            ))}
        </div>
      </div>
    </nav>
  );
}

function Entry({ entry, spot }: { entry: ChangelogEntry; spot: number }) {
  const Figure = FIGURES[entry.figure];
  return (
    <article id={entry.date} className="cl-entry">
      <div className="cl-meta">
        <a href={`#${entry.date}`} className="cl-date">
          <time dateTime={entry.date}>{formatDate(entry.date)}</time>
        </a>
        <ul className="cl-products">
          {entry.products.map((product) => (
            <li key={product} className="product-tag">
              <ProductDot products={[product]} />
              {getProduct(product).title}
            </li>
          ))}
        </ul>
      </div>
      <div className="cl-body">
        <h2 className="cl-title">{entry.title}</h2>
        <figure className="hero cl-figure" data-spot={spot}>
          <div className="hero-inner">
            <div role="img" aria-label={entry.figureAlt}>
              <Figure />
            </div>
          </div>
        </figure>
        <div className="prose cl-prose">
          {entry.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <ul>
            {entry.highlights.map((highlight) => (
              <li key={highlight.lead}>
                <strong>{highlight.lead}</strong> {highlight.text}
              </li>
            ))}
          </ul>
        </div>
        <h3 className="cl-fixes-title">Mejoras y arreglos</h3>
        <ul className="cl-fixes">
          {entry.fixes.map((fix) => (
            <li key={fix.text}>
              <span className="cl-kind" data-kind={fix.kind}>
                {FIX_LABEL[fix.kind]}
              </span>
              <span>{fix.text}</span>
            </li>
          ))}
        </ul>
        {entry.link ? (
          <Link href={entry.link.href} className="cl-more">
            Lee más en «{entry.link.label}»
            <RiArrowRightLine size={14} aria-hidden />
          </Link>
        ) : null}
      </div>
    </article>
  );
}

function scrollToEntry(date: string) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById(date)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

/**
 * El changelog: título, filtros por producto, la línea de tiempo (que se
 * queda pegada arriba mientras se lee) y las entradas, de la más nueva a la
 * más vieja.
 */
export function ChangelogView() {
  const [filter, setFilter] = useState<ProductKey | null>(null);
  const [active, setActive] = useState<string | undefined>(changelog[0]?.date);
  // Las entradas entran con un fundido solo después de tocar un filtro.
  const [touched, setTouched] = useState(false);
  const timelineRef = useRef<HTMLDivElement>(null);

  const entries = filter ? changelog.filter((entry) => entry.products.includes(filter)) : changelog;
  const visible = new Set(entries.map((entry) => entry.date));
  const visibleKey = entries.map((entry) => entry.date).join(',');

  /** Cambia el filtro y lo deja en la URL, para poder compartirlo. */
  const applyFilter = (next: ProductKey | null) => {
    setFilter(next);
    setTouched(true);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set(FILTER_PARAM, next);
    else url.searchParams.delete(FILTER_PARAM);
    window.history.replaceState(window.history.state, '', url);
  };

  // El filtro de la URL se lee al montar, no al rendir: la página se compila
  // una vez, sin parámetros. Si la URL además apunta a una entrada que ese
  // filtro esconde, gana la entrada.
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get(FILTER_PARAM);
    if (!isProductKey(value)) return;
    const target = findEntry(window.location.hash.slice(1));
    if (target && !target.products.includes(value)) return;
    setFilter(value);
  }, []);

  // Un ancla (las filas del menú lateral) puede apuntar a una entrada que el
  // filtro esconde: se quita el filtro y se baja hasta ella.
  useEffect(() => {
    const onHashChange = () => {
      const target = findEntry(window.location.hash.slice(1));
      if (!target || !filter || target.products.includes(filter)) return;
      applyFilter(null);
      window.requestAnimationFrame(() => scrollToEntry(target.date));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [filter]);

  // La entrada que se está leyendo: la última cuyo inicio ya pasó bajo la
  // línea de tiempo. Al llegar al final de la página manda la más vieja.
  useEffect(() => {
    const dates = visibleKey ? visibleKey.split(',') : [];
    let frame = 0;
    const update = () => {
      frame = 0;
      const anchor = (timelineRef.current?.getBoundingClientRect().bottom ?? 0) + 72;
      let current = dates[0];
      for (const date of dates) {
        const element = document.getElementById(date);
        if (element && element.getBoundingClientRect().top <= anchor) current = date;
      }
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      if (atEnd && window.scrollY > 0) current = dates.at(-1);
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [visibleKey]);

  return (
    <div className="changelog">
      <h1 className="home-title">Changelog</h1>
      <p className="home-summary">Lo nuevo en Olibia, producto por producto.</p>

      <div className="cl-filters" role="group" aria-label="Filtrar por producto">
        <button type="button" className="chip" aria-pressed={filter === null} onClick={() => applyFilter(null)}>
          Todo
          <span className="chip-count">{changelog.length}</span>
        </button>
        {/* Solo los productos que ya tienen alguna entrega: un filtro vacío no sirve. */}
        {products
          .filter((product) => changelog.some((entry) => entry.products.includes(product.key)))
          .map((product) => (
          <button
            key={product.key}
            type="button"
            className="chip"
            aria-pressed={filter === product.key}
            onClick={() => applyFilter(filter === product.key ? null : product.key)}
          >
            <ProductDot products={[product.key]} />
            {product.title}
            <span className="chip-count">
              {changelog.filter((entry) => entry.products.includes(product.key)).length}
            </span>
          </button>
        ))}
      </div>

      <div ref={timelineRef} className="cl-sticky">
        <Timeline visible={visible} active={active} onPick={scrollToEntry} />
      </div>

      <div className="cl-list" data-animate={touched ? 'true' : undefined}>
        {changelog.map((entry, index) => (
          <div key={entry.date} className={cn('cl-item', !visible.has(entry.date) && 'is-hidden')}>
            <Entry entry={entry} spot={index % BACKDROP_SPOTS} />
          </div>
        ))}
      </div>
    </div>
  );
}
