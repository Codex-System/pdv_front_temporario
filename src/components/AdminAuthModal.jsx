import { useState } from "react";
import { Modal } from "./Modal";
import { authorizeAdmin } from "../api";
import { btnGhost, btnPrimary, fieldCls, fieldStyle, getColors, ghostStyle, labelCls, useTheme } from "../lib";

/**
 * Pede a SENHA ADMIN (matrícula + senha) antes de uma ação sensível: descontos e cancelamentos.
 * Quem valida é o backend (api.authorizeAdmin). Em caso de sucesso chama onAuthorized({ authId, admin }).
 * Se onAuthorized lançar erro, a mensagem aparece aqui dentro do modal.
 */
export function AdminAuthModal({ title, subtitle, action, context, onAuthorized, onClose }) {
  const { isDarkMode } = useTheme();
  const c = getColors(isDarkMode);
  const [registration, setRegistration] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!registration.trim() || !password) return setError("Informe a matrícula e a senha do administrador.");
    setBusy(true);
    setError("");
    try {
      const auth = await authorizeAdmin({ registration: registration.trim(), password, action, context });
      await onAuthorized(auth);
    } catch (ex) {
      setError(ex.message || "Não foi possível autorizar.");
      setPassword("");
      setBusy(false);
    }
  }

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className={labelCls} style={{ color: c.textSecondary }}>Matrícula do administrador</label>
          <input autoFocus autoComplete="off" value={registration} onChange={(e) => setRegistration(e.target.value)} className={fieldCls} style={fieldStyle(c)} />
        </div>
        <div>
          <label className={labelCls} style={{ color: c.textSecondary }}>Senha admin</label>
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={fieldCls} style={fieldStyle(c)} />
        </div>
        {error && <p role="alert" className="text-sm font-medium text-red-500">{error}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={btnGhost} style={ghostStyle(c)}>Cancelar</button>
          <button disabled={busy} className={`${btnPrimary} flex-1`}>{busy ? "Verificando..." : "Autorizar"}</button>
        </div>
      </form>
    </Modal>
  );
}
