import type { ButtonHTMLAttributes } from 'react';
import styles from './IconButton.module.css';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { 'aria-label': string };

export function IconButton({ className, type = 'button', ...rest }: Props) {
  return <button type={type} className={[styles.icon, className].filter(Boolean).join(' ')} {...rest} />;
}
