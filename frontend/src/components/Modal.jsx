import { useEffect } from "react";
import { X } from "lucide-react";

export default function Modal({ open, onClose, title, children, wide = false }) {
  useEffect(() => {
    if (!open) return;
    const on = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-label="Đóng" />
      <div className={`glass-strong page-enter relative w-full ${wide ? "max-w-xl" : "max-w-md"} max-h-[88vh] overflow-hidden rounded-t-3xl sm:rounded-3xl`}>
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <p className="text-base font-semibold">{title}</p>
          <button onClick={onClose} className="rounded-full p-1.5 text-white/60 transition hover:bg-white/10 hover:text-white" aria-label="Đóng">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>
        <div className="max-h-[calc(88vh-60px)] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
