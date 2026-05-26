import { useState } from 'react';

type Props = {
  error?: string;
  onSignIn: (token: string) => Promise<void>;
};

export function LoginView({ error, onSignIn }: Props) {
  const [token, setToken] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onSignIn(token.trim());
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-shell">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">Crewden</div>
        <div className="login-brand-hint">多智能体协同开发平台</div>
        <label className="login-label" htmlFor="web-auth-token">Access token <span className="login-label-cn">（访问令牌）</span></label>
        <input
          id="web-auth-token"
          className="login-input"
          type="password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          autoFocus
          autoComplete="current-password"
          placeholder="请输入访问令牌"
        />
        <p className="login-tip">💡 开发环境默认令牌：<code>2026</code></p>
        {error ? <div className="login-error">{error}</div> : null}
        <button className="login-button" type="submit" disabled={!token.trim() || submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
        <div className="login-button-cn">（登录）</div>
        <p className="login-hint">Ask the workspace owner for an access token.</p>
        <p className="login-hint-cn">请向工作区管理员索取访问令牌。</p>
      </form>
    </main>
  );
}
