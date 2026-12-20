import { useState } from "react";
import { useI18n } from "../i18n/index.js";

const AuthModal = ({
  isOpen,
  onClose,
  onLoginSuccess,
  addToast,
  backendUrl,
}) => {
  const { t } = useI18n();
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const BACKEND_URL =
    backendUrl ||
    import.meta.env.VITE_BACKEND_URL ||
    (typeof window !== "undefined"
      ? `${window.location.protocol}//${window.location.hostname}:8009/api`
      : "http://localhost:8009/api");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    const endpoint = isLogin ? "/login" : "/register";
    try {
      const response = await fetch(`${BACKEND_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (response.ok) {
        localStorage.setItem("token", data.access_token);
        onLoginSuccess(data.access_token);
        addToast(
          isLogin
            ? t("auth_modal.logged_in_successfully")
            : t("auth_modal.registered_successfully"),
          "success",
        );
        onClose();
      } else {
        addToast(data.detail || t("auth_modal.authentication_failed"), "error");
      }
    } catch (err) {
      console.warn("Auth error:", err);
      addToast(t("auth_modal.network_error"), "error");
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("auth_modal.dialog_label")}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 overflow-y-auto"
    >
      <div className="bg-[#FFFCF3] border border-black/20 rounded-2xl w-full max-w-md p-6 shadow-2xl">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-[#151D4D]">
            {isLogin ? t("auth_modal.login") : t("auth_modal.register")}
          </h2>
          <button
            aria-label={t("auth_modal.close_label")}
            onClick={onClose}
            className="min-h-11 min-w-11 text-black/50 hover:text-black"
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-black/70 mb-1">
              {t("auth_modal.username")}
            </label>
            <input
              aria-label={t("auth_modal.username")}
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2 bg-[#FFFCF3] border border-black/20 rounded-lg text-black focus:outline-none focus:border-[#151D4D]"
              required
              autoComplete="username"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-black/70 mb-1">
              {t("auth_modal.password")}
            </label>
            <input
              aria-label={t("auth_modal.password")}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2 bg-[#FFFCF3] border border-black/20 rounded-lg text-black focus:outline-none focus:border-[#151D4D]"
              required
              autoComplete={isLogin ? "current-password" : "new-password"}
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2 rounded-lg bg-gradient-to-r from-[#151D4D] to-[#000000] text-[#FFFCF3] font-semibold hover:shadow-lg transition-all disabled:opacity-50 cursor-pointer"
          >
            {isLoading
              ? t("auth_modal.processing")
              : isLogin
                ? t("auth_modal.login")
                : t("auth_modal.register")}
          </button>
        </form>

        <div className="mt-4 text-center">
          <button
            onClick={() => setIsLogin(!isLogin)}
            className="text-sm text-[#151D4D] hover:text-black cursor-pointer"
          >
            {isLogin
              ? t("auth_modal.dont_have_account")
              : t("auth_modal.already_have_account")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
