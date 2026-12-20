import { useState, useEffect, useCallback, lazy, Suspense } from "react";
import Header from "./components/Header";
import Sidebar from "./components/Sidebar";
import PreviewPane from "./components/PreviewPane";
import StatusBar from "./components/StatusBar";
import ToastContainer from "./components/ToastContainer";
import AuthModal from "./components/AuthModal";
import LandingPage from "./components/LandingPage";
import LegalPage from "./components/LegalPage";
import {
  I18nProvider,
  parseLocation,
  buildPagePath,
  normalizeLang,
  translate,
} from "./i18n/index.js";

const PixelStudio = lazy(() => import("./pixel/PixelStudio"));

const generateId = () =>
  Date.now().toString(36) + Math.random().toString(36).substring(2);

const GENERATION_TIMEOUT = 10 * 60 * 1000; // 10 minutes

const fetchWithTimeout = (url, options = {}) => {
  const { timeout, ...fetchOptions } = options;
  if (!timeout) return fetch(url, fetchOptions);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const existingSignal = fetchOptions.signal;
  if (existingSignal) {
    existingSignal.addEventListener("abort", () => controller.abort());
  }

  return fetch(url, {
    ...fetchOptions,
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));
};

const App = ({ initialLang, initialPage } = {}) => {
  const isBrowser = typeof window !== "undefined";
  const initialLoc = isBrowser
    ? parseLocation(window.location.pathname, window.location.hash)
    : { lang: normalizeLang(initialLang), page: initialPage || "landing" };

  const BACKEND_URL =
    import.meta.env.VITE_BACKEND_URL ||
    (isBrowser
      ? `${window.location.protocol}//${window.location.hostname}:8009/api`
      : "http://localhost:8009/api");

  const [currentLang, setCurrentLang] = useState(
    initialLang ? normalizeLang(initialLang) : initialLoc.lang,
  );
  const [currentPage, setCurrentPage] = useState(
    initialPage || initialLoc.page,
  );

  const t = useCallback(
    (key, vars) => translate(currentLang, key, vars),
    [currentLang],
  );

  // App State
  const [dailyTasks, setDailyTasks] = useState([]);
  const [weeklyTasks, setWeeklyTasks] = useState([]);
  const [notes, setNotes] = useState("");
  const [resolution, setResolution] = useState("1920x1080");
  const [selectedImage, setSelectedImage] = useState("random");
  const [imageUrl, setImageUrl] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [downloadEnabled, setDownloadEnabled] = useState(false);
  const [statusMsg, setStatusMsg] = useState(() =>
    translate(
      initialLang ? normalizeLang(initialLang) : initialLoc.lang,
      "status.ready",
    ),
  );
  const [toasts, setToasts] = useState([]);
  const [isLoadingInitial, setIsLoadingInitial] = useState(isBrowser);
  const [token, setToken] = useState(() =>
    isBrowser ? localStorage.getItem("token") : null,
  );
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [blobUrl, setBlobUrl] = useState(null);

  const isAuthenticated = !!token;

  useEffect(() => {
    const handleLocationChange = () => {
      const next = parseLocation(
        window.location.pathname,
        window.location.hash,
      );
      setCurrentLang(next.lang);
      setCurrentPage(next.page);
    };
    window.addEventListener("hashchange", handleLocationChange);
    window.addEventListener("popstate", handleLocationChange);
    return () => {
      window.removeEventListener("hashchange", handleLocationChange);
      window.removeEventListener("popstate", handleLocationChange);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated && !isLoadingInitial && isBrowser) {
      localStorage.setItem(
        "guestTasks",
        JSON.stringify({
          daily: dailyTasks,
          weekly: weeklyTasks,
          notes,
          resolution,
          image_id: selectedImage,
        }),
      );
    }
  }, [
    dailyTasks,
    weeklyTasks,
    notes,
    resolution,
    selectedImage,
    isAuthenticated,
    isLoadingInitial,
    isBrowser,
  ]);

  const addToast = useCallback((message, type = "info") => {
    const id = generateId();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 3500);
  }, []);

  const handleLoginSuccess = (newToken) => {
    setToken(newToken);
    setShowAuthModal(false);
    setImageUrl(null);
    setDownloadEnabled(false);
    addToast(t("status.logged_in"), "success");
  };

  const handleLogout = useCallback(() => {
    if (isBrowser) localStorage.removeItem("token");
    setToken(null);
    setImageUrl(null);
    setDownloadEnabled(false);
    addToast(t("status.logged_out"), "info");
    setDailyTasks([]);
    setWeeklyTasks([]);
    setNotes("");
    setResolution("1920x1080");
    setSelectedImage("random");
  }, [addToast, isBrowser, t]);

  const authFetch = useCallback(
    async (url, options = {}) => {
      const latestToken = isBrowser ? localStorage.getItem("token") : null;
      const headers = {
        "Content-Type": "application/json",
        ...(latestToken && { Authorization: `Bearer ${latestToken}` }),
        ...options.headers,
      };
      const response = await fetchWithTimeout(`${BACKEND_URL}${url}`, {
        ...options,
        headers,
      });
      if (response.status === 401) {
        handleLogout();
        const loc = isBrowser
          ? parseLocation(window.location.pathname, window.location.hash)
          : { page: "landing" };
        if (loc.page !== "pixel") setShowAuthModal(true);
        throw new Error("Unauthorized");
      }
      return response;
    },
    [BACKEND_URL, handleLogout, isBrowser],
  );

  const saveStateToBackend = useCallback(async () => {
    if (!isAuthenticated) return false;
    setIsSaving(true);
    try {
      const payload = {
        daily: dailyTasks,
        weekly: weeklyTasks,
        notes,
        resolution,
        image_id: selectedImage,
      };
      const response = await authFetch("/tasks", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        addToast(t("status.saved"), "success");
        return true;
      } else {
        addToast(t("status.save_failed"), "error");
        return false;
      }
    } catch (err) {
      console.warn("Save error:", err);
      addToast(t("status.network_error_saving"), "error");
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [
    dailyTasks,
    weeklyTasks,
    notes,
    resolution,
    selectedImage,
    isAuthenticated,
    authFetch,
    addToast,
    t,
  ]);

  const generateWallpaper = useCallback(async () => {
    if (isAuthenticated) {
      const saveSuccess = await saveStateToBackend();
      if (!saveSuccess) {
        addToast(t("status.cannot_generate_save_failed"), "error");
        return;
      }
    }

    setIsGenerating(true);
    setImageUrl(null);
    setDownloadEnabled(false);
    setStatusMsg(t("status.generating"));

    try {
      let response;
      let generationResult;

      if (isAuthenticated) {
        response = await authFetch("/generate", {
          method: "POST",
          timeout: GENERATION_TIMEOUT,
        });
        generationResult = await response.json();
        if (!response.ok)
          throw new Error(generationResult.detail || "Generation failed");

        const imageResponse = await authFetch("/wallpaper/latest", {
          timeout: GENERATION_TIMEOUT,
        });
        if (!imageResponse.ok) throw new Error("Failed to fetch wallpaper");

        if (blobUrl) {
          URL.revokeObjectURL(blobUrl);
        }

        const blob = await imageResponse.blob();
        const objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
        setImageUrl(objectUrl);
      } else {
        const payload = {
          daily: dailyTasks,
          weekly: weeklyTasks,
          notes,
          resolution,
          image_id: selectedImage,
        };
        const generateResponse = await fetchWithTimeout(
          `${BACKEND_URL}/anonymous/generate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            timeout: GENERATION_TIMEOUT,
          },
        );
        const generateData = await generateResponse.json();
        if (!generateResponse.ok)
          throw new Error(generateData.detail || "Generation failed");

        const imageResponse = await fetchWithTimeout(
          `${BACKEND_URL}/anonymous/download?t=${Date.now()}`,
          { timeout: GENERATION_TIMEOUT },
        );
        if (!imageResponse.ok) throw new Error("Failed to fetch wallpaper");

        if (blobUrl) {
          URL.revokeObjectURL(blobUrl);
        }

        const blob = await imageResponse.blob();
        const objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
        setImageUrl(objectUrl);
        generationResult = generateData;
      }

      setDownloadEnabled(true);
      addToast(
        t("status.generated_in", { elapsed: generationResult.elapsed }),
        "success",
      );
      setStatusMsg(
        t("status.generated_at", {
          time: new Date(generationResult.generated_at).toLocaleTimeString(),
        }),
      );
    } catch (err) {
      addToast(t("status.network_error", { message: err.message }), "error");
      setStatusMsg(t("status.generation_error"));
    } finally {
      setIsGenerating(false);
    }
  }, [
    isAuthenticated,
    dailyTasks,
    weeklyTasks,
    notes,
    resolution,
    selectedImage,
    saveStateToBackend,
    authFetch,
    addToast,
    BACKEND_URL,
    blobUrl,
    t,
  ]);

  const downloadWallpaper = useCallback(async () => {
    try {
      let response;
      if (isAuthenticated) {
        response = await authFetch("/download", { method: "GET" });
      } else {
        response = await fetch(`${BACKEND_URL}/anonymous/download`);
      }
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "wallpaper.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      addToast(t("status.download_started"), "success");
    } catch (err) {
      addToast(t("status.download_failed", { message: err.message }), "error");
    }
  }, [isAuthenticated, authFetch, addToast, BACKEND_URL, t]);

  const handleAddTask = (type, text) => {
    const newTask = { id: generateId(), text, done: false };
    if (type === "daily") setDailyTasks((prev) => [...prev, newTask]);
    else setWeeklyTasks((prev) => [...prev, newTask]);
  };
  const handleToggleTask = (type, idx) => {
    if (type === "daily") {
      setDailyTasks((prev) =>
        prev.map((task, i) =>
          i === idx ? { ...task, done: !task.done } : task,
        ),
      );
    } else {
      setWeeklyTasks((prev) =>
        prev.map((task, i) =>
          i === idx ? { ...task, done: !task.done } : task,
        ),
      );
    }
  };
  const handleEditTask = (type, idx, newText) => {
    if (type === "daily") {
      setDailyTasks((prev) =>
        prev.map((task, i) => (i === idx ? { ...task, text: newText } : task)),
      );
    } else {
      setWeeklyTasks((prev) =>
        prev.map((task, i) => (i === idx ? { ...task, text: newText } : task)),
      );
    }
  };
  const handleDeleteTask = (type, idx) => {
    if (type === "daily") {
      setDailyTasks((prev) => prev.filter((_, i) => i !== idx));
    } else {
      setWeeklyTasks((prev) => prev.filter((_, i) => i !== idx));
    }
  };
  const handleImageChange = (e) => setSelectedImage(e.target.value);

  useEffect(() => {
    if (!isBrowser) return;
    const initialize = async () => {
      setIsLoadingInitial(true);
      if (isAuthenticated) {
        try {
          const response = await authFetch("/tasks");
          const data = await response.json();
          setDailyTasks(data.daily || []);
          setWeeklyTasks(data.weekly || []);
          setNotes(data.notes || "");
          setResolution(data.resolution || "1920x1080");
          setSelectedImage(data.image_id || "random");
        } catch (err) {
          console.warn("Could not load tasks from backend", err);
        }
      } else {
        const saved = localStorage.getItem("guestTasks");
        if (saved) {
          const data = JSON.parse(saved);
          setDailyTasks(data.daily || []);
          setWeeklyTasks(data.weekly || []);
          setNotes(data.notes || "");
          setResolution(data.resolution || "1920x1080");
          setSelectedImage(data.image_id || "random");
        }
      }
      setIsLoadingInitial(false);
    };
    initialize();
  }, [isAuthenticated, authFetch, isBrowser]);

  const navigateTo = useCallback(
    (targetPage, { scrollTop = true, smooth = true, hash = "" } = {}) => {
      setCurrentPage(targetPage);
      if (isBrowser) {
        const targetPath = buildPagePath(currentLang, targetPage) + hash;
        window.history.pushState(null, "", targetPath);
        if (scrollTop) {
          window.scrollTo({
            top: 0,
            behavior: smooth ? "smooth" : "auto",
          });
        }
      }
    },
    [currentLang, isBrowser],
  );

  const handleChangeLang = useCallback(
    (nextLang) => {
      const safe = normalizeLang(nextLang);
      setCurrentLang(safe);
      if (isBrowser) {
        const currentHash =
          currentPage === "landing" && window.location.hash
            ? window.location.hash
            : "";
        const nextUrl = buildPagePath(safe, currentPage) + currentHash;
        window.history.pushState(null, "", nextUrl);
      }
    },
    [currentPage, isBrowser],
  );

  const handleGetStarted = (options = {}) => {
    if (options.image_id) setSelectedImage(options.image_id);
    if (options.daily) setDailyTasks(options.daily);
    if (options.weekly) setWeeklyTasks(options.weekly);
    if (options.notes !== undefined) setNotes(options.notes);
    if (options.resolution) setResolution(options.resolution);

    navigateTo("generator");
  };

  const handleApplyPreset = (preset) => {
    if (preset.daily) setDailyTasks(preset.daily);
    if (preset.weekly) setWeeklyTasks(preset.weekly);
    if (preset.notes !== undefined) setNotes(preset.notes);
    if (preset.image) setSelectedImage(preset.image);

    navigateTo("generator");
    addToast(t("status.applied_template", { title: preset.title }), "info");
  };

  const handleNavigateHome = () => {
    navigateTo("landing");
  };

  const handleOpenPixelStudio = () => {
    navigateTo("pixel", { smooth: false });
  };

  const handleNavigateLegal = (type) => {
    navigateTo(type);
  };

  if (
    isLoadingInitial &&
    currentPage === "generator" &&
    isAuthenticated
  ) {
    return (
      <I18nProvider
        lang={currentLang}
        page={currentPage}
        onChangeLang={handleChangeLang}
      >
        <div className="min-h-screen bg-[#FDE7CE] flex items-center justify-center">
          <div className="w-10 h-10 border-[3px] border-[#151D4D]/20 border-t-[#151D4D] rounded-full animate-spin" />
        </div>
      </I18nProvider>
    );
  }

  return (
    <I18nProvider
      lang={currentLang}
      page={currentPage}
      onChangeLang={handleChangeLang}
    >
      <div className="min-h-screen bg-[#FDE7CE] text-[#151D4D] font-body flex flex-col selection:bg-[#151D4D] selection:text-[#FFFCF3]">
        {currentPage === "landing" ? (
          <LandingPage
            backendUrl={BACKEND_URL}
            onGetStarted={handleGetStarted}
            onApplyPreset={handleApplyPreset}
            isAuthenticated={isAuthenticated}
            onLoginClick={() => setShowAuthModal(true)}
            onLogout={handleLogout}
            onOpenPixelStudio={handleOpenPixelStudio}
            onNavigateLegal={handleNavigateLegal}
          />
        ) : currentPage === "privacy" || currentPage === "terms" ? (
          <LegalPage
            key={currentPage}
            initialTab={currentPage}
            onNavigateHome={handleNavigateHome}
            onOpenGenerator={() => handleGetStarted()}
            onOpenPixelStudio={handleOpenPixelStudio}
          />
        ) : currentPage === "pixel" ? (
          <Suspense
            fallback={
              <div
                className="min-h-screen flex items-center justify-center"
                role="status"
              >
                {t("status.opening_pixel_studio")}
              </div>
            }
          >
            <PixelStudio
              backendUrl={BACKEND_URL}
              token={token}
              onLogin={() => setShowAuthModal(true)}
              onLogout={handleLogout}
              onHome={handleNavigateHome}
              onWallpaper={() => handleGetStarted()}
            />
          </Suspense>
        ) : (
          <div className="flex flex-col flex-1 min-h-screen">
            <Header
              onSave={saveStateToBackend}
              isSaving={isSaving}
              onGenerate={generateWallpaper}
              isGenerating={isGenerating}
              isAuthenticated={isAuthenticated}
              onLoginClick={() => setShowAuthModal(true)}
              onLogout={handleLogout}
              onNavigateHome={handleNavigateHome}
              onOpenPixelStudio={handleOpenPixelStudio}
            />

            <div className="flex flex-col lg:grid lg:grid-cols-[400px_1fr] flex-1 min-h-0">
              <Sidebar
                dailyTasks={dailyTasks}
                weeklyTasks={weeklyTasks}
                onToggleDaily={(idx) => handleToggleTask("daily", idx)}
                onEditDaily={(idx, val) => handleEditTask("daily", idx, val)}
                onDeleteDaily={(idx) => handleDeleteTask("daily", idx)}
                onAddDaily={(text) => handleAddTask("daily", text)}
                onToggleWeekly={(idx) => handleToggleTask("weekly", idx)}
                onEditWeekly={(idx, val) => handleEditTask("weekly", idx, val)}
                onDeleteWeekly={(idx) => handleDeleteTask("weekly", idx)}
                onAddWeekly={(text) => handleAddTask("weekly", text)}
                notes={notes}
                onNotesChange={(e) => setNotes(e.target.value)}
                resolution={resolution}
                onResolutionChange={(e) => setResolution(e.target.value)}
                selectedImage={selectedImage}
                onImageChange={handleImageChange}
                onDownload={downloadWallpaper}
                downloadEnabled={downloadEnabled}
              />
              <PreviewPane
                imageUrl={imageUrl}
                isGenerating={isGenerating}
                resolution={resolution}
              />
            </div>

            <StatusBar statusMsg={statusMsg} />
          </div>
        )}

        <ToastContainer toasts={toasts} />
        <AuthModal
          backendUrl={BACKEND_URL}
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          onLoginSuccess={handleLoginSuccess}
          addToast={addToast}
        />
      </div>
    </I18nProvider>
  );
};

export default App;
