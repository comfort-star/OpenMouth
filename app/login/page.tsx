import { signIn, signUp } from "@/app/actions";

export default async function Login({ searchParams }: { searchParams: Promise<{error?:string;message?:string}> }) {
  const params = await searchParams;
  return <main className="shell auth">
    <header className="top"><div className="brand"><div className="logo">亲</div><div>亲子口语<span className="sub">RUNTIME AGENT</span></div></div></header>
    <section className="hero"><small>YOUR PRIVATE PRACTICE SPACE</small><h1>欢迎回来。</h1><p>登录后继续积累你的真实亲子口语场景。</p></section>
    <section className="panel"><h2>登录</h2><form action={signIn}>
      <div className="field"><label>邮箱</label><input name="email" type="email" required autoComplete="email"/></div>
      <div className="field"><label>密码</label><input name="password" type="password" required autoComplete="current-password"/></div>
      <button>登录</button>
    </form></section>
    <section className="panel"><h2>创建账号</h2><form action={signUp}>
      <div className="field"><label>称呼（选填）</label><input name="display_name"/></div>
      <div className="field"><label>邮箱</label><input name="email" type="email" required autoComplete="email"/></div>
      <div className="field"><label>密码（至少 8 位）</label><input name="password" type="password" minLength={8} required autoComplete="new-password"/></div>
      <button className="secondary">注册</button>
    </form></section>
    {params.error && <div className="error">{params.error}</div>}
    {params.message && <div className="success">{params.message}</div>}
  </main>;
}