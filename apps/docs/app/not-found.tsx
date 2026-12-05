import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="page-grid">
      <article>
        <h1 className="page-title">Página no encontrada</h1>
        <p className="page-summary">Esta dirección no existe o cambió de lugar.</p>
        <div className="prose">
          <p>
            Vuelve al <Link href="/">inicio</Link> o usa el buscador de la barra lateral.
          </p>
        </div>
      </article>
    </div>
  );
}
