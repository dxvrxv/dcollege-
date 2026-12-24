'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseClient } from '@/lib/shared/supabase';
import { APP_CONFIG } from '@/lib/shared/app-config';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';

// Accept only local destinations to prevent open redirects.
const nextUrl = () => {
  const n = new URLSearchParams(window.location.search).get('next') || '';
  return /^\/(?!\/)[\w\-\/]*(\?[\w=&%-]*)?$/.test(n) ? n : '/';
};

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabaseClient.auth.getSession().then(({ data }) => {
      if (data.session) router.replace(nextUrl());
    });
  }, [router]);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    const { error } = await supabaseClient.auth.signInWithPassword({ email: email.trim(), password: pw });
    if (error) {
      setErr('Email atau kata sandi salah.');
      setBusy(false);
      return;
    }
    router.replace(nextUrl());
  }

  return (
    <div className="login">
      <Card as="form" className="lg-card" onSubmit={submit} noValidate>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 600 }}>Masuk</h1>
          <p className="muted">{APP_CONFIG.applicationName} · Admin</p>
        </div>
        <label>
          Email
          <Input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label>
          Kata sandi
          <Input type="password" autoComplete="current-password" required value={pw} onChange={e => setPw(e.target.value)} />
        </label>
        <p className="lg-err" role="alert">{err}</p>
        <Button type="submit" className="btn" disabled={busy}>{busy ? 'Memproses…' : 'Masuk'}</Button>
      </Card>
    </div>
  );
}
