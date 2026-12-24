'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseClient } from '@/lib/shared/supabase';
import { APP_CONFIG } from '@/lib/shared/app-config';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';

// Accept only local destinations to prevent open redirects.
const getNextUrl = () => {
  const requestedUrl = new URLSearchParams(window.location.search).get('next') || '';
  return /^\/(?!\/)[\w\-\/]*(\?[\w=&%-]*)?$/.test(requestedUrl) ? requestedUrl : '/';
};

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    supabaseClient.auth.getSession().then(({ data: sessionResponse }) => {
      if (sessionResponse.session) router.replace(getNextUrl());
    });
  }, [router]);

  async function submit(loginEvent) {
    loginEvent.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);
    const { error } = await supabaseClient.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setErrorMessage('Email atau kata sandi salah.');
      setIsSubmitting(false);
      return;
    }
    router.replace(getNextUrl());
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
          <Input type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} />
        </label>
        <label>
          Kata sandi
          <Input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
        </label>
        <p className="lg-err" role="alert">{errorMessage}</p>
        <Button type="submit" className="btn" disabled={isSubmitting}>{isSubmitting ? 'Memproses…' : 'Masuk'}</Button>
      </Card>
    </div>
  );
}
