"use client";
import { useState, useEffect } from "react";
import { auth } from "../../firebase.js";
import { createUserWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, getRedirectResult } from "firebase/auth";
import { useRouter } from "next/navigation";
import AuthShell from "../../components/AuthShell";
import { ACCOUNT_TYPES, rememberSignupAccountType } from "../../utils/accountType";
import AccountTypeIcon from "../../components/AccountTypeIcon";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [accountType, setAccountType] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    getRedirectResult(auth).then(result => {
      if (result?.user) router.push("/");
    }).catch(() => {});
  }, []);

  const handleSubmit = async () => {
    setError("");
    if (!accountType) return setError("Vyber si typ účtu.");
    if (!agreed) return setError("Musíš súhlasiť s podmienkami.");
    if (password.length < 8) return setError("Heslo musí mať aspoň 8 znakov.");
    if (!/[A-Z]/.test(password)) return setError("Heslo musí obsahovať aspoň jedno veľké písmeno.");
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) return setError("Heslo musí obsahovať aspoň jeden špeciálny znak.");
    if (password !== password2) return setError("Heslá sa nezhodujú.");
    setLoading(true);
    rememberSignupAccountType(accountType);
    try {
      await createUserWithEmailAndPassword(auth, email, password);
      router.push("/");
    } catch (err) {
      if (err.code === "auth/email-already-in-use") setError("Tento email je už zaregistrovaný.");
      else if (err.code === "auth/invalid-email") setError("Neplatná emailová adresa.");
      else setError("Chyba: " + err.message);
    }
    setLoading(false);
  };

  const handleGoogle = async () => {
    setError("");
    if (!accountType) return setError("Vyber si typ účtu.");
    if (!agreed) return setError("Musíš súhlasiť s podmienkami.");
    rememberSignupAccountType(accountType);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
      router.push("/");
    } catch (err) {
      if (err.code !== "auth/popup-closed-by-user") {
        setError("Google prihlásenie zlyhalo: " + err.code);
      }
    }
  };

  return (
    <AuthShell>
    {(t) => {
      const inputStyle = {width:"100%",padding:"10px 14px",background:t.inputBg,border:`1.5px solid ${t.inputBorder}`,borderRadius:"8px",color:t.text,fontSize:"14px",outline:"none",boxSizing:"border-box",fontFamily:"sans-serif"};
      const labelStyle = {display:"block",color:t.muted,fontSize:"13px",marginBottom:"6px",fontFamily:"sans-serif"};
      return (
      <div style={{background:t.card,border:`1px solid ${t.cardBorder}`,borderRadius:"16px",padding:"40px",width:"100%",maxWidth:"400px",boxShadow:"0 12px 40px rgba(0,0,0,0.12)"}}>
        <img src="/LOGO.png" alt="TicklyDo" style={{height:"100px",marginBottom:"8px"}} />
        <p style={{color:t.muted,marginBottom:"24px",fontFamily:"sans-serif"}}>Vytvor si účet</p>
        <p style={{color:t.muted,fontSize:"12.5px",lineHeight:1.6,marginTop:"-14px",marginBottom:"20px",fontFamily:"sans-serif"}}>Nové účty schvaľujeme ručne. Po registrácii budeš chvíľu čakať na potvrdenie.</p>

        <div style={{marginBottom:"18px"}}>
          <label style={labelStyle}>Typ účtu</label>
          <div role="radiogroup" aria-label="Typ účtu" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"8px"}}>
            {ACCOUNT_TYPES.map(at => {
              const on = accountType === at.id;
              return (
                <button key={at.id} type="button" role="radio" aria-checked={on} title={at.desc}
                  onClick={() => { setAccountType(at.id); setError(""); }}
                  style={{padding:"10px 6px",borderRadius:"10px",cursor:"pointer",fontFamily:"sans-serif",textAlign:"center",
                    background:on ? "linear-gradient(135deg,rgba(219,39,119,0.14),rgba(79,70,229,0.14))" : t.inputBg,
                    border:on ? "1.5px solid #9333ea" : `1.5px solid ${t.inputBorder}`,color:t.text}}>
                  <div style={{display:"flex",justifyContent:"center",marginBottom:"6px",color:on ? "#9333ea" : t.muted}}><AccountTypeIcon type={at.id} size={24} /></div>
                  <div style={{fontSize:"13px",fontWeight:"700"}}>{at.label}</div>
                </button>
              );
            })}
          </div>
          {accountType && (
            <p style={{color:t.muted,fontSize:"12px",margin:"8px 0 0",fontFamily:"sans-serif"}}>
              {ACCOUNT_TYPES.find(x => x.id === accountType)?.desc}.{" "}
              {accountType === "company" ? "Firemné nástroje sprístupní správca po schválení." : "Zmeniť sa dá neskôr v profile."}
            </p>
          )}
        </div>

        <div style={{marginBottom:"16px"}}>
          <label style={labelStyle}>Email</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="tvoj@email.sk" style={inputStyle} />
        </div>

        <div style={{marginBottom:"16px"}}>
          <label style={labelStyle}>Heslo</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" style={inputStyle} />
          {password.length > 0 && (
            <div style={{marginTop:"8px",fontFamily:"sans-serif",fontSize:"12px"}}>
              <div style={{color:password.length >= 8 ? t.success : t.error}}>{password.length >= 8 ? "✓" : "✗"} Minimálne 8 znakov</div>
              <div style={{color:/[A-Z]/.test(password) ? t.success : t.error}}>{/[A-Z]/.test(password) ? "✓" : "✗"} Veľké písmeno</div>
              <div style={{color:/[!@#$%^&*(),.?":{}|<>]/.test(password) ? t.success : t.error}}>{/[!@#$%^&*(),.?":{}|<>]/.test(password) ? "✓" : "✗"} Špeciálny znak</div>
            </div>
          )}
        </div>

        <div style={{marginBottom:"20px"}}>
          <label style={labelStyle}>Potvrd heslo</label>
          <input type="password" value={password2} onChange={e => setPassword2(e.target.value)} placeholder="••••••••" onKeyDown={e => e.key === "Enter" && handleSubmit()} style={inputStyle} />
        </div>

        <div style={{marginBottom:"20px",display:"flex",alignItems:"flex-start",gap:"10px"}}>
          <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} style={{marginTop:"3px",cursor:"pointer",accentColor:"#9333ea"}} />
          <p style={{color:t.muted,fontSize:"13px",fontFamily:"sans-serif",margin:0}}>
            Súhlasím s{" "}
            <span onClick={() => router.push("/terms")} style={{color:t.link,cursor:"pointer"}}>Podmienkami používania</span>
            {" "}a{" "}
            <span onClick={() => router.push("/privacy")} style={{color:t.link,cursor:"pointer"}}>Zásadami ochrany osobných údajov</span>
          </p>
        </div>

        {error && <p style={{color:t.error,fontSize:"13px",marginBottom:"16px",fontFamily:"sans-serif"}}>{error}</p>}

        <button onClick={handleSubmit} disabled={loading}
          style={{width:"100%",padding:"12px",background:"linear-gradient(135deg,#db2777,#9333ea,#4f46e5)",border:"none",borderRadius:"8px",color:"#fff",fontSize:"15px",fontWeight:"800",cursor:"pointer",fontFamily:"sans-serif",marginBottom:"12px",opacity:loading?0.7:1}}>
          {loading ? "Registrujem..." : "Registrovať sa"}
        </button>

        <button onClick={handleGoogle}
          style={{width:"100%",padding:"12px",background:"#fff",border:`1px solid ${t.googleBorder}`,borderRadius:"8px",color:"#333",fontSize:"15px",fontWeight:"700",cursor:"pointer",fontFamily:"sans-serif",marginBottom:"16px",display:"flex",alignItems:"center",justifyContent:"center",gap:"8px"}}>
          <img src="https://www.google.com/favicon.ico" style={{height:"18px"}} /> Registrovať cez Google
        </button>

        <p style={{textAlign:"center",color:t.muted,fontSize:"13px",fontFamily:"sans-serif"}}>
          Už máš účet? <span onClick={() => router.push("/login")} style={{color:t.link,cursor:"pointer",fontWeight:"700"}}>Prihlás sa</span>
        </p>
        <button onClick={() => router.push("/")} style={{marginTop:"16px",background:"none",border:"none",color:t.muted,fontSize:"13px",cursor:"pointer",fontFamily:"sans-serif"}}>
          ← Späť na úvodnú stránku
        </button>
      </div>
      );
    }}
    </AuthShell>
  );
}