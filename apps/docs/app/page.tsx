import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { getHomeSections, home, type HomeCard } from '@/lib/home';

export const metadata: Metadata = {
  alternates: { types: { 'text/markdown': '/index.md' } },
};

/** La rejilla de tarjetas. `heading` es el nivel del título de cada tarjeta. */
function Cards({ cards, heading: Heading }: { cards: HomeCard[]; heading: 'h3' | 'h4' }) {
  return (
    <div className="home-cards">
      {cards.map((card) => (
        <Link key={card.slug} href={card.href} className="home-card">
          <div className="home-card-art">
            <Icon name={card.icon} size={20} filled />
          </div>
          <div className="home-card-body">
            <Heading className="home-card-title">{card.title}</Heading>
            <p className="home-card-text">{card.text}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

/**
 * La portada: título, una línea de resumen y secciones con la rejilla de
 * tarjetas. «Explora» va agrupada como el menú.
 */
export default function HomePage() {
  return (
    <>
      <h1 className="home-title">{home.title}</h1>
      <p className="home-summary">{home.summary}</p>
      {getHomeSections().map((section) => (
        <section key={section.title} className="home-section">
          <h2>{section.title}</h2>
          {section.cards ? <Cards cards={section.cards} heading="h3" /> : null}
          {section.groups?.map((group) => (
            <div key={group.title} className="home-group">
              <h3 className="home-group-title">{group.title}</h3>
              <Cards cards={group.cards} heading="h4" />
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
