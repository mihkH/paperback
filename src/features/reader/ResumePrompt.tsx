import { Button } from '../../components/ui/Button';
import type { Section } from '../../lib/parsing/model';
import styles from './ResumePrompt.module.css';

type Props = {
  section: Section;
  /** 1-based paragraph position within the section, or undefined if the block is not a paragraph. */
  paragraph?: number;
  onContinue(): void;
  onStartOver(): void;
};

export function ResumePrompt({ section, paragraph, onContinue, onStartOver }: Props) {
  return (
    <div className={styles.prompt} role="region" aria-label="Resume reading">
      <p className={styles.text}>
        {`Continue from ${section.heading}${paragraph ? ` ¶${paragraph}` : ''}`}
      </p>
      <div className={styles.actions}>
        <Button variant="primary" onClick={onContinue}>
          Continue
        </Button>
        <Button onClick={onStartOver}>Start over</Button>
      </div>
    </div>
  );
}
