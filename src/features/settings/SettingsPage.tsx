import { AccessCodeSettings } from './AccessCodeSettings';
import { ReadingSettings } from './ReadingSettings';
import { VoiceSettings } from './VoiceSettings';
import styles from './Settings.module.css';

export function SettingsPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Settings</h1>
      <VoiceSettings />
      <ReadingSettings />
      <AccessCodeSettings />
    </div>
  );
}
