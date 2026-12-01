import { FormEvent, useState } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, Check, Copy, KeyRound, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { trpc } from "@/lib/trpc";

type Mode = "login" | "register" | "recover";

export default function LoginPage() {
  const [, navigate] = useLocation();
  const [mode, setMode] = useState<Mode>(() => window.location.pathname === "/register" ? "register" : "login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [revealedCode, setRevealedCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const utils = trpc.useUtils();
  const login = trpc.auth.login.useMutation({ onSuccess: async () => { await utils.auth.me.invalidate(); navigate("/"); } });
  const register = trpc.auth.register.useMutation({ onSuccess: async data => { setRevealedCode(data.recoveryCode); await utils.auth.me.invalidate(); } });
  const recover = trpc.auth.recover.useMutation({ onSuccess: async data => { setRevealedCode(data.recoveryCode); setRecoveryCode(""); await utils.auth.me.invalidate(); } });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (mode === "login") login.mutate({ username, password });
    else if (mode === "register") register.mutate({ username, password });
    else recover.mutate({ username, recoveryCode: recoveryCode.toUpperCase(), newPassword });
  };
  const pending = login.isPending || register.isPending || recover.isPending;
  const error = login.error ?? register.error ?? recover.error;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(revealedCode);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopied(false);
      setCopyError(true);
    }
    window.setTimeout(() => { setCopied(false); setCopyError(false); }, 2200);
  };

  if (revealedCode) return <div className="page-content auth-page"><Link href="/" className="back-link"><ArrowLeft size={15}/> QuietForum</Link><div className="auth-card recovery-reveal"><div className="auth-icon"><KeyRound size={22}/></div><div className="eyebrow">SAVE THIS SOMEWHERE SAFE</div><h1>Your recovery code.</h1><p>This is the only time we’ll show it. It can reset your password once, then we’ll issue a fresh code. We can’t recover it for you if it’s lost.</p><div className="recovery-code">{revealedCode}</div><button className="button button-outline copy-button" onClick={copy}>{copied ? <Check size={16}/> : <Copy size={16}/>} {copied ? "Copied" : "Copy code"}</button>{copyError && <p className="copy-error" role="status">Clipboard access was blocked. Select and copy the code above.</p>}<button className="button button-primary auth-submit" onClick={() => { setRevealedCode(""); navigate("/"); }}>I’ve saved it — continue</button></div></div>;

  return <div className="page-content auth-page"><Link href="/" className="back-link"><ArrowLeft size={15}/> Back to conversations</Link><div className="auth-layout"><div className="auth-story"><div className="eyebrow">A VOICE, NOT A PROFILE</div><h1>A quieter<br/>corner of the<br/><em>internet.</em></h1><p>Ask an honest question. Share what you’ve learned. Listen to someone you might never meet.</p><div className="auth-story-note"><span>“</span><div><strong>No email. No real names.</strong><br/>Just a username, a password, and something to say.</div></div></div><div className="auth-card owner-auth-card">
    <div className="owner-auth-mark"><ShieldCheck size={17}/><span>PSEUDONYMOUS ACCOUNT ACCESS</span></div>
    <div className="auth-tabs" role="tablist" aria-label="Account access">{(["login", "register"] as const).map(value => <button key={value} type="button" role="tab" aria-selected={mode === value} className={mode === value ? "active" : ""} onClick={() => { setMode(value); login.reset(); register.reset(); recover.reset(); }}>{value === "login" ? "Log in" : "Make an account"}</button>)}</div>
    <div className="auth-card-heading"><div className="eyebrow">{mode === "login" ? "GOOD TO HAVE YOU BACK" : mode === "register" ? "PULL UP A CHAIR" : "ACCOUNT RECOVERY"}</div><h2>{mode === "login" ? "Welcome back." : mode === "register" ? "Let’s get you in." : "Find your way back."}</h2><p>{mode === "login" ? "Your corner is right where you left it." : mode === "register" ? "Choose a name that feels like you." : "Use your username and one-time recovery code."}</p></div>
    <form onSubmit={submit} className="auth-form"><label>Username<div className="input-icon"><UserRound size={16}/><input autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} minLength={mode === "register" ? 3 : 1} maxLength={mode === "register" ? 24 : 32} placeholder={mode === "register" ? "e.g. quietobserver" : "Your username"} required/></div>{mode === "register" && <small>3–24 letters, numbers, or underscores. No personal details.</small>}</label>{mode !== "recover" ? <label>Password<div className="input-icon"><LockKeyhole size={16}/><input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={event => setPassword(event.target.value)} minLength={mode === "register" ? 10 : 1} maxLength={128} placeholder={mode === "register" ? "At least 10 characters" : "Your password"} required/></div></label> : <><label>One-time recovery code<input className="plain-input" autoComplete="off" value={recoveryCode} onChange={event => setRecoveryCode(event.target.value.toUpperCase())} minLength={12} maxLength={12} placeholder="12 characters" required/></label><label>New password<input className="plain-input" type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={10} maxLength={128} required/></label></>}
      {error && <div className="form-error form-error-box" role="alert">{error.message}</div>}<button className="button button-primary auth-submit" disabled={pending}>{pending ? "One moment…" : mode === "login" ? "Log in" : mode === "register" ? "Create pseudonymous account" : "Reset password"}</button>
    </form>
    <div className="auth-card-foot">{mode === "login" ? <><button className="text-button" onClick={() => { setMode("recover"); login.reset(); }}>Forgot your password?</button><span aria-hidden="true">·</span><button className="text-button" onClick={() => { setMode("register"); login.reset(); }}>New here? Join us</button></> : mode === "register" ? <><ShieldCheck size={14}/> No email address required. You’ll receive a one-time recovery code.</> : <button className="text-button" onClick={() => { setMode("login"); recover.reset(); }}>Back to login</button>}</div>
  </div></div></div>;
}
