// Exercise/Ex_0/src/account/AvatarUpload.tsx — a small avatar sent through the API with the browser's own FormData.
// Exercise 0.2: no 'form-data' package from Node, and NO Content-Type header: the browser writes
// "multipart/form-data; boundary=…" itself, and a header set by hand would not contain the boundary.
import { useId, useState, type ChangeEvent } from 'react';
import { z } from 'zod';
import type { SessionUser } from '../auth/authClient.ts';
import styles from './AvatarUpload.module.css';

const AvatarResponseSchema = z.object({ avatarUrl: z.url({ protocol: /^https?$/ }) });

export async function sendAvatar(file: File, token: string): Promise<string> {
  const body = new FormData();
  body.append('avatar', file);
  const response = await fetch('/api/v2/avatar', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
  const answer: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error((answer as { error?: string } | null)?.error ?? `Request failed (${response.status})`);
  return AvatarResponseSchema.parse(answer).avatarUrl;
}

export default function AvatarUpload({ user }: { user: SessionUser }) {
  const [message, setMessage] = useState('');
  const id = useId();

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setMessage('Sending…');
    try {
      await sendAvatar(file, await user.getIdToken());
      setMessage('Avatar updated.');
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      input.value = '';
    }
  };

  return (
    <p className={styles.avatar}>
      <label className={styles.label} htmlFor={id}>
        Change avatar
      </label>
      <input id={id} className={styles.input} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleChange} />
      <small className={styles.status} role="status">
        {message}
      </small>
    </p>
  );
}
