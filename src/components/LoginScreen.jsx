import { useState } from "react";
import { openShift } from "../api";
import { btnPrimary, fieldCls, fieldStyle, getColors, labelCls, useTheme } from "../lib";

/**
 * Tela de abertura do caixa. O operador entra com matrícula e senha e PRECISA da
 * autorização do Login Admin (matrícula e senha do administrador) para iniciar as vendas.
 * Tudo é validado pelo backend (api.openShift). Ao abrir, chama onOpen(sessão).
 */
export function LoginScreen({ onOpen }) {
  const { isDarkMode } = useTheme();
  const c = getColors(isDarkMode);
  const [f, setF] = useState({ opReg: "", opPw: "", adReg: "", adPw: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (Object.values(f).some((v) => !v.trim())) return setError("Preencha os dados do operador e do administrador.");
    setBusy(true);
    setError("");
    try {
      onOpen(await openShift({
        operator: { registration: f.opReg.trim(), password: f.opPw },
        admin: { registration: f.adReg.trim(), password: f.adPw },
      }));
    } catch (ex) {
      setError(ex.message || "Não foi possível abrir o caixa.");
      setF((x) => ({ ...x, opPw: "", adPw: "" }));
      setBusy(false);
    }
  }

  const field = (key, label, type = "text", focus = false) => (
    <div>
      <label className={labelCls} style={{ color: c.textSecondary }}>{label}</label>
      <input
        type={type}
        autoFocus={focus}
        autoComplete={type === "password" ? "new-password" : "off"}
        value={f[key]}
        onChange={set(key)}
        className={fieldCls}
        style={fieldStyle(c)}
      />
    </div>
  );

  return (
    <div className="flex min-h-screen items-center justify-center p-4" style={{ backgroundColor: c.bg, color: c.text }}>
      <form onSubmit={submit} className="w-full max-w-md space-y-6 rounded-2xl p-8 shadow-2xl" style={{ backgroundColor: c.surface, border: `1px solid ${c.border}` }}>
        <div>
          <h1 className="text-2xl font-semibold">Abrir caixa</h1>
          <p className="mt-1 text-sm" style={{ color: c.textSecondary }}>
            Entre como operador e peça a autorização de um administrador para iniciar as vendas.
          </p>
        </div>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-500">Operador de caixa</legend>
          {field("opReg", "Matrícula", "text", true)}
          {field("opPw", "Senha", "password")}
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-500">Autorização do administrador</legend>
          {field("adReg", "Matrícula do administrador")}
          {field("adPw", "Senha admin", "password")}
        </fieldset>
        {error && <p role="alert" className="text-sm font-medium text-red-500">{error}</p>}
        <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "Verificando..." : "Abrir caixa"}</button>
      </form>
    </div>
  );
}
