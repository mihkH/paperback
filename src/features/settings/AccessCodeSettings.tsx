import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { AccessCodeDialog } from '../access/AccessCodeDialog';
import { useAccessStore } from '../access/accessStore';
import styles from './Settings.module.css';

export function AccessCodeSettings() {
  const code = useAccessStore((s) => s.code);
  const setCode = useAccessStore((s) => s.setCode);
  const clear = useAccessStore((s) => s.clear);
  const [editing, setEditing] = useState(false);

  return (
    <section className={styles.section} aria-labelledby="settings-access">
      <h2 id="settings-access" className={styles.heading}>
        Access
      </h2>
      <p className={styles.status}>{code ? 'Access code saved' : 'No access code saved'}</p>
      <div className={styles.row}>
        <Button onClick={() => setEditing(true)}>{code ? 'Change' : 'Add'}</Button>
        {code && <Button onClick={clear}>Remove</Button>}
      </div>
      <AccessCodeDialog
        open={editing}
        onSubmit={(c) => {
          setCode(c);
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
      />
    </section>
  );
}
