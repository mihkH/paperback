import { allBlocks, type Paper, type Section } from '../../lib/parsing/model';
import { Button } from '../../components/ui/Button';
import { FigureBlock } from './FigureBlock';
import { ParagraphBlock } from './ParagraphBlock';
import styles from './SectionView.module.css';
import { TableBlock } from './TableBlock';

type Props = {
  section: Section;
  paper: Paper;
  currentBlockId: string | null;
  onPlayBlock(blockId: string): void;
  onPlayFrom(blockId: string): void;
  onOpenMedia(blockId: string): void;
};

const HEADINGS = { 1: 'h2', 2: 'h3', 3: 'h4' } as const;

export function SectionView({ section, paper, currentBlockId, onPlayBlock, onPlayFrom, onOpenMedia }: Props) {
  const Heading = HEADINGS[section.level];
  const first = allBlocks({ ...paper, sections: [section] }).find(({ block }) => block.kind === 'paragraph');
  return (
    <section className={styles.section}>
      <div className={styles.headingRow} id={section.id}>
        <Heading className={styles.heading}>{section.heading}</Heading>
        {first && (
          <Button className={styles.playFrom} onClick={() => onPlayFrom(first.block.id)}>
            Play from here
          </Button>
        )}
      </div>
      {section.blocks.map((block) => {
        switch (block.kind) {
          case 'paragraph':
            return (
              <ParagraphBlock
                key={block.id}
                id={block.id}
                text={block.text}
                current={currentBlockId === block.id}
                onPlay={() => onPlayBlock(block.id)}
              />
            );
          case 'figure':
            return (
              <FigureBlock
                key={block.id}
                id={block.id}
                label={block.label}
                caption={block.caption}
                image={block.image}
                onOpenMedia={onOpenMedia}
              />
            );
          case 'table':
            return (
              <TableBlock
                key={block.id}
                id={block.id}
                label={block.label}
                caption={block.caption}
                html={block.html}
                image={block.image}
                onOpenMedia={onOpenMedia}
              />
            );
        }
      })}
      {section.children?.map((child) => (
        <SectionView
          key={child.id}
          section={child}
          paper={paper}
          currentBlockId={currentBlockId}
          onPlayBlock={onPlayBlock}
          onPlayFrom={onPlayFrom}
          onOpenMedia={onOpenMedia}
        />
      ))}
    </section>
  );
}
