import { useEffect } from "react";
import { X } from "lucide-react";
import { getColors, useTheme } from "../lib";

/**
 * Casca padrão de TODOS os modais: título, subtítulo, botão de fechar (X),
 * fechar com Esc e clicando fora. Cores e fontes vêm do tema (ficam legíveis no claro e no escuro).
 */
export function Modal({ title, subtitle, onClose, children, width = "max-w-md" }) {
  const { isDarkMode } = useTheme();
  const c = getColors(isDarkMode);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative max-h-[90vh] w-full ${width} overflow-y-auto rounded-2xl p-6 shadow-2xl`}
        style={{ backgroundColor: c.surface, border: `1px solid ${c.border}`, color: c.text }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute right-4 top-4 rounded-lg p-2 transition hover:opacity-70"
          style={{ color: c.textSecondary }}
        >
          <X className="h-5 w-5" />
        </button>
        <h2 className="pr-10 text-xl font-semibold leading-tight">{title}</h2>
        {subtitle && <p className="mt-1 text-sm leading-snug" style={{ color: c.textSecondary }}>{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
