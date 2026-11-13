import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { importErrorMessage, type ImportError, type ImportStage } from '../import/importErrors';
import styles from './ImportStatus.module.css';

const STAGE_TEXT: Record<ImportStage, string> = {
  fetching: 'Fetching…',
  parsing: 'Reading the paper…',
  saving: 'Saving…',
};

type Props = {
  stage: ImportStage | null;
  error: ImportError | null;
  onUpload(): void;
};

export function ImportStatus({ stage, error, onUpload }: Props) {
  if (stage) {
    return (
      <div className={styles.status} role="status">
        <Spinner />
        <span>{STAGE_TEXT[stage]}</span>
      </div>
    );
  }
  if (error) {
    return (
      <div className={styles.status} role="alert">
        <span>{importErrorMessage(error)}</span>
        {error.offerUpload && <Button onClick={onUpload}>Upload the PDF instead</Button>}
      </div>
    );
  }
  return null;
}
