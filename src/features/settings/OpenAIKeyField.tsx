import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { createOpenAIEngine } from '../../lib/speech/openaiEngine';
import type { SpeechEngine } from '../../lib/speech/SpeechEngine';
import { ERROR_MESSAGES } from '../player/playerStore';
import { estimateCost, SAMPLE_PAPER_CHARS } from './costEstimate';
import { useSettingsStore } from './settingsStore';
import styles from './Settings.module.css';

const TEST_ITEM = { blockId: 'test', sectionId: 'test', text: 'This is Paperback. Your voice is working.' };

export function OpenAIKeyField() {
  const storedKey = useSettingsStore((s) => s.openaiKey);
  const set = useSettingsStore((s) => s.set);
  const forgetKey = useSettingsStore((s) => s.forgetKey);
  const [value, setValue] = useState('');
  const [shown, setShown] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  // The running voice test, if any; disposing it also detaches its listeners.
  const testEngine = useRef<SpeechEngine | null>(null);
  const endTest = () => {
    const engine = testEngine.current;
    testEngine.current = null; // first, so events fired while disposing are ignored
    engine?.dispose();
  };

  useEffect(() => endTest, []);

  const save = () => {
    const key = value.trim();
    if (!key) {
      setMessage('Enter a key first.');
      return;
    }
    set({ openaiKey: key });
    setValue('');
    setShown(false);
    setMessage('Key saved.');
  };

  /**
   * Always tests OpenAI with the entered (or saved) key, on a throwaway engine with its own
   * <audio> element, so the reader's engine and player store are never touched.
   */
  const testVoice = () => {
    endTest();
    const apiKey = value.trim() || storedKey;
    if (!apiKey) {
      setMessage('Enter a key first.');
      return;
    }
    setMessage('Testing voice…');
    const engine = createOpenAIEngine({
      apiKey,
      voice: useSettingsStore.getState().openaiVoice,
      audio: document.createElement('audio'),
    });
    testEngine.current = engine;
    const finish = (text: string) => {
      if (testEngine.current !== engine) return;
      endTest();
      setMessage(text);
    };
    engine.on('error', (e) => finish(ERROR_MESSAGES[e.code]));
    engine.on('end', () => finish('Voice test finished.'));
    engine.play([TEST_ITEM], 0); // still inside the click handler (user gesture)
  };

  const confirmForget = () => {
    forgetKey();
    setConfirming(false);
    setValue('');
    setMessage('Key removed.');
  };

  return (
    <div className={styles.field}>
      <label htmlFor="openai-key" className={styles.label}>
        OpenAI API key
      </label>
      <input
        id="openai-key"
        className={styles.input}
        type={shown ? 'text' : 'password'}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={value}
        placeholder={storedKey ? 'Key saved (hidden)' : 'sk-…'}
        onChange={(e) => setValue(e.target.value)}
      />
      <div className={styles.row}>
        <Button variant="primary" onClick={save}>
          Save
        </Button>
        <Button onClick={() => setShown((s) => !s)} aria-pressed={shown}>
          {shown ? 'Hide' : 'Show'}
        </Button>
        <Button onClick={testVoice}>Test voice</Button>
        <Button disabled={!storedKey} onClick={() => setConfirming(true)}>
          Forget key
        </Button>
      </div>
      <p className={styles.status} role="status">
        {message}
      </p>
      <p className={styles.help}>
        Your key is stored only in this browser and is sent directly to OpenAI, never to Paperback&apos;s server. Create a
        separate key just for Paperback and set a monthly budget limit in your OpenAI account.
      </p>
      <p className={styles.help}>
        About ${estimateCost(SAMPLE_PAPER_CHARS).toFixed(2)} for a {SAMPLE_PAPER_CHARS.toLocaleString('en-US')}-character
        paper
      </p>
      {confirming && (
        <ConfirmDialog
          title="Forget OpenAI key?"
          message="The key will be removed from this browser and Paperback will switch back to the browser voice."
          onConfirm={confirmForget}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
