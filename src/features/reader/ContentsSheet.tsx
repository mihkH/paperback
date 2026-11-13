import { Sheet } from '../../components/ui/Sheet';
import type { Section } from '../../lib/parsing/model';
import styles from './ContentsSheet.module.css';

type Props = { sections: Section[]; onSelect(sectionId: string): void; onClose(): void };

function Items({ sections, onSelect }: { sections: Section[]; onSelect(id: string): void }) {
  return (
    <ul className={styles.list}>
      {sections.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            className={styles.item}
            style={{ paddingLeft: `calc(var(--space-3) + ${(s.level - 1) * 16}px)` }}
            onClick={() => onSelect(s.id)}
          >
            {s.heading}
          </button>
          {s.children && s.children.length > 0 && <Items sections={s.children} onSelect={onSelect} />}
        </li>
      ))}
    </ul>
  );
}

export function ContentsSheet({ sections, onSelect, onClose }: Props) {
  return (
    <Sheet title="Contents" onClose={onClose}>
      <Items sections={sections} onSelect={onSelect} />
    </Sheet>
  );
}
