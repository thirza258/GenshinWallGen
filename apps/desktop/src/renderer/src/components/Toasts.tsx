import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { studio, useStudio } from "../lib/store";

export function Toasts() {
  const { toasts } = useStudio();
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.kind}`}>
          {toast.kind === "error" ? <AlertTriangle size={17} /> : toast.kind === "success" ? <CheckCircle2 size={17} /> : <Info size={17} />}
          <span>{toast.message}</span>
          <button type="button" aria-label="Dismiss" onClick={() => studio.dismissToast(toast.id)}>
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
