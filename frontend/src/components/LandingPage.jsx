import { useState, useEffect, useCallback } from "react";
import landingManifest from "../landing-manifest.json";

const FAQ_ITEMS = [
  {
    question: "Is GenshinWallCraft free to use?",
    answer:
      "Yes, GenshinWallCraft is 100% free and open-source. You can generate unlimited high-resolution wallpapers without any subscriptions, ads, or paywalls.",
  },
  {
    question: "Do I need to create an account or provide my Genshin UID?",
    answer:
      "No! We never ask for your Genshin UID, HoYoverse password, or credentials. Anonymous mode lets you craft and download wallpapers instantly. If you choose to create a free account, it simply saves your task list and generated wallpaper history across your devices.",
  },
  {
    question: "What screen resolutions are supported?",
    answer:
      "We support 3840×2160 (4K UHD), 2560×1440 (2K QHD), 1920×1080 (Full HD), 1366×768 (Laptop), and 1280×720 (HD). Every wallpaper is rendered with pixel-perfect font scaling.",
  },
  {
    question: "How do I set the downloaded image as my desktop background?",
    answer:
      "On Windows: Right-click the downloaded PNG file and select 'Set as desktop background'. On macOS: Right-click the image and select 'Set Desktop Picture'. On Linux: Right-click the wallpaper in your file manager or use your desktop environment settings.",
  },
  {
    question: "Can I customize the tasks, weekly bosses, and notes?",
    answer:
      "Absolutely. You can add, edit, check off, or delete daily commissions, weekly trounce bosses, artifact farming schedules, and custom freeform notes (like talent book days or pity counters).",
  },
  {
    question: "What artworks are included?",
    answer:
      "Our collection includes over 50 official Genshin Impact splashscreens and launcher artworks spanning Mondstadt, Liyue, Inazuma, Sumeru, Fontaine, Natlan, and special seasonal version updates.",
  },
  {
    question: "What is Pixel Studio?",
    answer:
      "Pixel Studio is a complete procedural pixel-art editor built into GenshinWallCraft. It combines a layered drawing canvas with seeded generators for backgrounds, props, characters, creatures, animations, tilemaps, VFX and UI, plus a node graph, asset-pack builder and game-engine export. It is free, runs in your browser, and every generated asset stays editable.",
  },
];

const PIXEL_STUDIO_FEATURES = [
  {
    icon: "✦",
    title: "Seeded procedural generators",
    body: "Create 18 environment types, 53 props, humanoid and creature characters, VFX and UI elements. Every result is reproducible from its seed.",
  },
  {
    icon: "✎",
    title: "Real layers, cels and palettes",
    body: "Generated art arrives as an editable project with layers, frame cels, indexed palettes, rigs and constraints — never a flattened image.",
  },
  {
    icon: "▶",
    title: "Rig, animate and sprite-sheet",
    body: "Pose characters with two-bone IK, build keyframed animations, add secondary motion, then export packed or grid sprite sheets with engine metadata.",
  },
  {
    icon: "▩",
    title: "Tilemaps and node graphs",
    body: "Generate 16/47/Wang autotiles and WFC, cellular or BSP maps, or compose custom pipelines visually in the typed Node Graph workspace.",
  },
];

const PIXEL_STUDIO_WORKSPACES = [
  "Draw",
  "Background",
  "Objects",
  "Characters",
  "Animation",
  "Tilemap",
  "Node Graph",
  "VFX",
  "UI",
  "Library",
  "Asset Pack",
];

const PIXEL_STUDIO_STATS = [
  { value: "11", label: "workspaces" },
  { value: "100+", label: "procedural templates" },
  { value: "18", label: "environment types" },
  { value: "53", label: "modular props" },
];

function PixelStudioPreview() {
  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="absolute -inset-6 rounded-[2rem] bg-[#FFE8A3]/10 blur-2xl"
      />
      <div className="relative rounded-2xl border border-white/15 bg-[#0A102E] shadow-2xl shadow-black/40 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E8756D]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#E3C565]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#7FB77E]" />
          </div>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-white/60">
            <span className="text-[#FFE8A3]">▦</span> Pixel Studio 3.0
          </div>
          <div className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/50">
            seed 7421
          </div>
        </div>

        <div className="flex gap-1 overflow-hidden border-b border-white/10 bg-white/[0.03] px-2 py-2">
          {PIXEL_STUDIO_WORKSPACES.map((name, index) => (
            <span
              key={name}
              className={`shrink-0 rounded-md px-2 py-1 text-[9px] font-semibold ${
                index === 1
                  ? "bg-[#FFE8A3] text-[#151D4D]"
                  : index > 4
                    ? "hidden text-white/45 sm:inline"
                    : "text-white/55"
              }`}
            >
              {name}
            </span>
          ))}
        </div>

        <div className="relative aspect-[16/9] overflow-hidden bg-[#7FC8D8]">
          <svg
            viewBox="0 0 160 90"
            className="h-full w-full"
            shapeRendering="crispEdges"
            role="img"
            aria-label="Pixel art forest clearing with a character, mountains, trees and a sunny sky"
          >
            <rect width="160" height="90" fill="#7FC8D8" />
            <rect x="124" y="11" width="14" height="14" fill="#FFE8A3" />
            <rect x="121" y="14" width="20" height="8" fill="#FFE8A3" />
            <rect x="127" y="8" width="8" height="20" fill="#FFE8A3" />
            <rect x="126" y="10" width="10" height="10" fill="#FFF3C4" />
            <g fill="#FFFCF3" opacity="0.9">
              <rect x="18" y="16" width="20" height="5" />
              <rect x="23" y="12" width="12" height="5" />
              <rect x="96" y="24" width="16" height="4" />
              <rect x="101" y="20" width="8" height="4" />
            </g>
            <g fill="#6A9B8F">
              <rect x="0" y="46" width="160" height="14" />
              <rect x="8" y="40" width="22" height="6" />
              <rect x="16" y="34" width="12" height="6" />
              <rect x="48" y="42" width="26" height="4" />
              <rect x="58" y="37" width="14" height="5" />
              <rect x="98" y="41" width="30" height="5" />
              <rect x="108" y="35" width="16" height="6" />
              <rect x="138" y="43" width="22" height="3" />
            </g>
            <g fill="#4F7F70">
              <rect x="0" y="52" width="160" height="8" />
              <rect x="30" y="48" width="26" height="4" />
              <rect x="105" y="47" width="32" height="5" />
            </g>
            <rect x="0" y="58" width="160" height="32" fill="#5F9E5A" />
            <rect x="0" y="72" width="160" height="18" fill="#437A46" />
            <g fill="#C9B27A">
              <rect x="72" y="58" width="16" height="4" />
              <rect x="68" y="62" width="24" height="5" />
              <rect x="63" y="67" width="32" height="6" />
              <rect x="57" y="73" width="40" height="7" />
              <rect x="48" y="80" width="50" height="10" />
            </g>
            <g>
              <rect x="26" y="58" width="5" height="18" fill="#6B4A32" />
              <rect x="16" y="42" width="25" height="18" fill="#2F6045" />
              <rect x="20" y="38" width="17" height="10" fill="#3C7752" />
              <rect x="22" y="35" width="10" height="8" fill="#4C8D5F" />
              <rect x="118" y="57" width="5" height="20" fill="#6B4A32" />
              <rect x="108" y="43" width="25" height="17" fill="#2F6045" />
              <rect x="112" y="38" width="18" height="10" fill="#3C7752" />
              <rect x="116" y="34" width="11" height="8" fill="#4C8D5F" />
            </g>
            <g>
              <rect x="75" y="58" width="11" height="7" fill="#F1C9A5" />
              <rect x="73" y="53" width="15" height="8" fill="#E3B23C" />
              <rect x="72" y="56" width="5" height="11" fill="#E3B23C" />
              <rect x="84" y="56" width="5" height="10" fill="#E3B23C" />
              <rect x="75" y="61" width="11" height="7" fill="#F1C9A5" />
              <rect x="78" y="63" width="1" height="2" fill="#151D4D" />
              <rect x="83" y="63" width="1" height="2" fill="#151D4D" />
              <rect x="73" y="68" width="15" height="10" fill="#4A6FA5" />
              <rect x="70" y="69" width="4" height="8" fill="#385587" />
              <rect x="87" y="69" width="4" height="8" fill="#385587" />
              <rect x="75" y="78" width="4" height="7" fill="#2F3A5E" />
              <rect x="82" y="78" width="4" height="7" fill="#2F3A5E" />
              <rect x="91" y="65" width="2" height="16" fill="#D8DEE9" />
              <rect x="90" y="63" width="4" height="3" fill="#FFE8A3" />
            </g>
            <g fill="#FFE8A3">
              <rect x="36" y="77" width="2" height="2" />
              <rect x="102" y="84" width="2" height="2" />
              <rect x="142" y="64" width="2" height="2" />
            </g>
          </svg>

          <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-md border border-white/20 bg-[#0A102E]/80 px-2 py-1 font-mono text-[9px] text-white/70 backdrop-blur-sm">
              forest-clearing · 160×90
            </span>
            <span className="flex items-center gap-1.5 rounded-md border border-[#FFE8A3]/30 bg-[#0A102E]/80 px-2 py-1 font-mono text-[9px] text-[#FFE8A3] backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7FB77E]" /> deterministic
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 font-mono text-[10px] text-white/50">
          <span>16-bit RPG · Storybook palette</span>
          <span className="hidden sm:inline">layers · cels · rig · constraints</span>
        </div>
      </div>
    </div>
  );
}

const PRESETS = [
  {
    id: "farmer",
    title: "🎯 Hardcore Daily Farmer",
    desc: "For Travelers maximizing daily resin, artifact exp, and commissions",
    daily: [
      { id: "p1", text: "4 Daily Commissions + Katheryne Reward", done: false },
      { id: "p2", text: "Spend 160-200 Condensed Resin on Artifacts", done: false },
      { id: "p3", text: "Collect 5 Expeditions & Teapot Realm Currency", done: false },
      { id: "p4", text: "Craft 30 Mystic Enhancement Ore at Blacksmith", done: false },
    ],
    weekly: [
      { id: "pw1", text: "3 Discounted Weekly Bosses (Arlecchino / Narwhal)", done: false },
      { id: "pw2", text: "Reputation: 3 Bounties & 3 Requests", done: false },
      { id: "pw3", text: "Spiral Abyss Floor 9-12 Stars Check", done: false },
    ],
    notes: "Talent Book Days: Tue/Fri (Guide to Equity). Condensed resin cap: 5/5.",
    image: "4.2 - Masquerade of the Guilty.png",
  },
  {
    id: "boss_hunter",
    title: "⚔️ Weekly Boss & Talent Hunter",
    desc: "Focus on talent ascensions, weekly trounce domains, and weapon materials",
    daily: [
      { id: "p5", text: "Daily Commission 60 Primogems", done: false },
      { id: "p6", text: "Domain Run: Talent Books for main DPS", done: false },
      { id: "p7", text: "Local Specialty gathering (168 mats)", done: false },
    ],
    weekly: [
      { id: "pw4", text: "Trounce Boss: The Knave (Arlecchino)", done: false },
      { id: "pw5", text: "Trounce Boss: All-Devouring Narwhal", done: false },
      { id: "pw6", text: "Trounce Boss: Guardian of Apep's Oasis", done: false },
      { id: "pw7", text: "Weekly Teapot Transient Resin Purchase", done: false },
    ],
    notes: "Talents target: 9/9/9. Farm Weapon domain on Wednesday & Saturday.",
    image: "5.0 - Flowers Resplendent on the Sun-Scorched Sojourn.png",
  },
  {
    id: "f2p_saver",
    title: "💎 F2P Primogem & Banner Saver",
    desc: "Track pity counter, daily primogems, events, and banner savings",
    daily: [
      { id: "p8", text: "Claim 90 Welkin Moon Primogems", done: false },
      { id: "p9", text: "Complete 4 Daily Commissions (60 Primos)", done: false },
      { id: "p10", text: "HoYoLAB Daily Web Check-In", done: false },
      { id: "p11", text: "Check Limited-Time Version Event Tasks", done: false },
    ],
    weekly: [
      { id: "pw8", text: "Clear Weekly Battle Pass Missions", done: false },
      { id: "pw9", text: "Parametric Transformer Reset", done: false },
      { id: "pw10", text: "Imaginarium Theater & Spiral Abyss Reset", done: false },
    ],
    notes: "Character Banner Pity: 68/90 (Guaranteed). Savings: 14,400 Primos (90 Fates).",
    image: "2.5 - When the Sakura Bloom.png",
  },
];

const SHOWCASE_CARDS = [
  {
    name: "Natlan: Saurian Champions",
    region: "Natlan (5.0+)",
    file: "5.0 - Flowers Resplendent on the Sun-Scorched Sojourn.png",
    color: "from-amber-600 to-red-700",
    desc: "Vibrant volcanic landscapes and brave Saurian companions from the Nation of Pyro.",
  },
  {
    name: "Fontaine: Masquerade of the Guilty",
    region: "Fontaine (4.2)",
    file: "4.2 - Masquerade of the Guilty.png",
    color: "from-blue-700 to-indigo-900",
    desc: "The grandeur of the Opera Epiclese featuring Furina and the judgment of Fontaine.",
  },
  {
    name: "Inazuma: When the Sakura Bloom",
    region: "Inazuma (2.5)",
    file: "2.5 - When the Sakura Bloom.png",
    color: "from-purple-800 to-pink-700",
    desc: "Sacred Sakura blossoms, the Narukami Shrine, and eternal lightning.",
  },
  {
    name: "Liyue: Fleeting Colors in Flight",
    region: "Liyue (2.4)",
    file: "2.4 - Fleeting Colors in Flight.png",
    color: "from-amber-700 to-orange-900",
    desc: "Liyue Harbor illuminated by thousands of Lantern Rite lanterns and fireworks.",
  },
  {
    name: "Sumeru: Akasha Pulses & Kalpa Flame",
    region: "Sumeru (3.2)",
    file: "3.2 - Akasha Pulses, the Kalpa Flame Rises.png",
    color: "from-emerald-800 to-teal-950",
    desc: "The Sanctuary of Surasthana and the radiant wisdom of Lord Kusanali.",
  },
  {
    name: "Mondstadt: Welcome to Teyvat",
    region: "Mondstadt (1.0)",
    file: "1.0 - Welcome to Teyvat.png",
    color: "from-sky-700 to-teal-800",
    desc: "The iconic cliffs of Starsnatch, Windrise tree, and the beginning of your journey.",
  },
];

const HERO_SLIDES = [
  {
    id: "natlan",
    label: "🔥 Natlan 5.0",
    name: "5.0 - Flowers Resplendent on the Sun-Scorched Sojourn.png",
    title: "Flowers Resplendent on the Sun-Scorched Sojourn",
    region: "Natlan (5.0)",
    bgClass: "bg-gradient-to-br from-[#4A1517] via-[#2A1015] to-[#151D4D]",
    ambientGlow: "from-amber-600/35 via-red-900/30 to-[#151D4D]/25",
    accentColor: "#F59E0B",
  },
  {
    id: "fontaine",
    label: "🌊 Fontaine",
    name: "4.2 - Masquerade of the Guilty.png",
    title: "Masquerade of the Guilty",
    region: "Fontaine (4.2)",
    bgClass: "bg-gradient-to-br from-[#0F2847] via-[#151D4D] to-[#0A122A]",
    ambientGlow: "from-blue-600/35 via-indigo-900/30 to-[#151D4D]/25",
    accentColor: "#38BDF8",
  },
  {
    id: "sumeru",
    label: "🌿 Sumeru",
    name: "3.0 - The Morn a Thousand Roses Brings.png",
    title: "The Morn a Thousand Roses Brings",
    region: "Sumeru (3.0)",
    bgClass: "bg-gradient-to-br from-[#0F382A] via-[#152B20] to-[#151D4D]",
    ambientGlow: "from-emerald-600/35 via-teal-900/30 to-[#151D4D]/25",
    accentColor: "#34D399",
  },
  {
    id: "inazuma",
    label: "⚡ Inazuma",
    name: "2.5 - When the Sakura Bloom.png",
    title: "When the Sakura Bloom",
    region: "Inazuma (2.5)",
    bgClass: "bg-gradient-to-br from-[#2D124D] via-[#1F1540] to-[#151D4D]",
    ambientGlow: "from-purple-600/35 via-violet-900/30 to-[#151D4D]/25",
    accentColor: "#C084FC",
  },
  {
    id: "liyue",
    label: "🪨 Liyue",
    name: "2.4 - Fleeting Colors in Flight.png",
    title: "Fleeting Colors in Flight",
    region: "Liyue (2.4)",
    bgClass: "bg-gradient-to-br from-[#402610] via-[#2D1B0C] to-[#151D4D]",
    ambientGlow: "from-amber-600/35 via-yellow-900/30 to-[#151D4D]/25",
    accentColor: "#FBBF24",
  },
  {
    id: "mondstadt",
    label: "🍃 Mondstadt",
    name: "1.0 - Welcome to Teyvat.png",
    title: "Welcome to Teyvat",
    region: "Mondstadt (1.0)",
    bgClass: "bg-gradient-to-br from-[#123048] via-[#18263E] to-[#151D4D]",
    ambientGlow: "from-sky-600/35 via-cyan-900/30 to-[#151D4D]/25",
    accentColor: "#7DD3FC",
  },
];

const SLIDE_DURATION = 5500; // 5.5 seconds per slide

function LandingImage({
  name,
  alt,
  className,
  sizes = "100vw",
  priority = false,
  fallbackSrc,
  onError,
  width,
  height,
}) {
  const meta = landingManifest[name];
  if (!meta) {
    return (
      <img
        src={fallbackSrc}
        alt={alt}
        className={className}
        width={width}
        height={height}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        onError={onError}
      />
    );
  }
  return (
    <picture className="contents">
      <source type="image/avif" srcSet={meta.avif} sizes={sizes} />
      <source type="image/webp" srcSet={meta.webp} sizes={sizes} />
      <img
        src={meta.fallback}
        alt={alt}
        className={className}
        width={meta.width}
        height={meta.height}
        sizes={sizes}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        onError={onError}
      />
    </picture>
  );
}

const LandingPage = ({
  backendUrl,
  onGetStarted,
  onApplyPreset,
  isAuthenticated,
  onLoginClick,
  onLogout,
  onOpenPixelStudio,
  onNavigateLegal,
}) => {
  const resolvedBackendUrl =
    backendUrl ||
    import.meta.env.VITE_BACKEND_URL ||
    (typeof window !== "undefined"
      ? `${window.location.protocol}//${window.location.hostname}:8009/api`
      : "http://localhost:8009/api");

  const [activeFaq, setActiveFaq] = useState(0);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [previousSlideIndex, setPreviousSlideIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  const activeSlide = HERO_SLIDES[currentSlideIndex] || HERO_SLIDES[0];
  const mountedSlideIndexes = new Set([currentSlideIndex, previousSlideIndex]);

  const getImageUrl = useCallback(
    (name) => {
      if (!name) return "";
      return `${resolvedBackendUrl}/source-images/${encodeURIComponent(name)}`;
    },
    [resolvedBackendUrl],
  );

  const handleImageError = useCallback((e, name) => {
    // If backend URL failed or returned error, try public local copy fallback
    const fallbackUrl = `/source-images/${encodeURIComponent(name)}`;
    if (
      e.target &&
      e.target.src !== window.location.origin + fallbackUrl &&
      !e.target.dataset.triedFallback
    ) {
      e.target.dataset.triedFallback = "true";
      e.target.src = fallbackUrl;
    }
  }, []);

  // Preload only the next slide in AVIF at the browser-selected width.
  useEffect(() => {
    const next = HERO_SLIDES[(currentSlideIndex + 1) % HERO_SLIDES.length];
    const meta = landingManifest[next?.name];
    if (!meta?.avif) return;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.type = "image/avif";
    link.setAttribute("imagesrcset", meta.avif);
    link.setAttribute("imagesizes", "100vw");
    link.fetchPriority = "low";
    document.head.appendChild(link);
    return () => link.remove();
  }, [currentSlideIndex]);

  const goToSlide = (index) => {
    const next = (index + HERO_SLIDES.length) % HERO_SLIDES.length;
    if (next === currentSlideIndex) return;
    setPreviousSlideIndex(currentSlideIndex);
    setCurrentSlideIndex(next);
  };

  const advanceSlide = useCallback(() => {
    setPreviousSlideIndex(currentSlideIndex);
    setCurrentSlideIndex((current) => (current + 1) % HERO_SLIDES.length);
  }, [currentSlideIndex]);

  const nextSlide = () => goToSlide(currentSlideIndex + 1);
  const prevSlide = () => goToSlide(currentSlideIndex - 1);

  const [demoTasks, setDemoTasks] = useState([
    { id: "d1", text: "4 Daily Commissions + Katheryne (+20 Primos)", done: true },
    { id: "d2", text: "Spend 160 Condensed Resin in Artifact Domain", done: true },
    { id: "d3", text: "Collect 5 Expeditions & Realm Currency", done: true },
    { id: "d4", text: "Forge 30 Mystic Enhancement Ore & Daily BP", done: false },
  ]);
  const [demoWeekly, setDemoWeekly] = useState([
    { id: "dw1", text: "Weekly Boss: The Knave (Arlecchino)", done: true },
    { id: "dw2", text: "Weekly Boss: All-Devouring Narwhal", done: false },
    { id: "dw3", text: "Reputation: 3 Bounties & 3 Requests", done: false },
  ]);

  const toggleDemoTask = (id) => {
    setDemoTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    );
  };

  const toggleDemoWeekly = (id) => {
    setDemoWeekly((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    );
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#FDE7CE] text-[#151D4D] selection:bg-[#151D4D] selection:text-[#FFFCF3]">
      {/* ─── NAVIGATION BAR ─── */}
      <header className="sticky top-0 z-40 bg-[#FFFCF3]/90 backdrop-blur-md border-b border-black/15 transition-all">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#151D4D] to-[#2B3B99] flex items-center justify-center text-[#FFE8A3] shadow-md shadow-black/10">
              <span className="text-xl">✦</span>
            </div>
            <div>
              <div className="font-body text-lg sm:text-xl font-bold tracking-tight text-[#151D4D]">
                GenshinWall<span className="text-[#C58B35]">Craft</span>
              </div>
              <div className="font-body text-[10px] text-[#151D4D]/60 tracking-wider uppercase hidden sm:block">
                Daily Task Wallpaper Studio
              </div>
            </div>
          </div>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium">
            <a
              href="#pixel-studio"
              className="text-[#687D51] hover:text-[#151D4D] transition-colors font-semibold"
            >
              Pixel Studio
            </a>
            <a
              href="#features"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              Features
            </a>
            <a
              href="#showcase"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              Wallpapers
            </a>
            <a
              href="#presets"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              Presets
            </a>
            <a
              href="#how-it-works"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              How It Works
            </a>
            <a
              href="#faq"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              FAQ
            </a>
          </nav>

          {/* Auth & CTA */}
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#151D4D] bg-[#151D4D]/10 px-2.5 py-1 rounded-full font-medium hidden sm:inline-block">
                  ✓ Logged In
                </span>
                <button
                  onClick={onLogout}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-black/5 hover:bg-black/10 transition-all"
                >
                  Logout
                </button>
              </div>
            ) : (
              <button
                onClick={onLoginClick}
                className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#151D4D]/10 text-[#151D4D] hover:bg-[#151D4D]/15 transition-all"
              >
                Sign In
              </button>
            )}

            <button
              onClick={() => onGetStarted()}
              id="nav-get-started-btn"
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#151D4D] to-[#0A102E] text-[#FFFCF3] text-xs sm:text-sm font-semibold shadow-md shadow-[#151D4D]/25 hover:shadow-lg hover:-translate-y-0.5 transition-all"
            >
              <span>Get Started</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* ─── HERO SECTION ─── */}
      <section className="relative overflow-hidden pt-12 pb-20 sm:pt-16 sm:pb-28">
        {/* ─── HERO BACKGROUND SLIDESHOW (DIRECTLY BEHIND HERO TEXT & BANNER) ─── */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0">
          {HERO_SLIDES.map((slide, idx) => {
            if (!mountedSlideIndexes.has(idx)) return null;
            const meta = landingManifest[slide.name];
            return (
              <div
                key={`hero-bg-${slide.id}`}
                className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                  idx === currentSlideIndex
                    ? "opacity-100"
                    : "opacity-0 pointer-events-none"
                }`}
                style={
                  meta
                    ? {
                        backgroundImage: `url("${meta.lqip}")`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }
                    : undefined
                }
              >
                <LandingImage
                  name={slide.name}
                  alt={slide.title}
                  fallbackSrc={getImageUrl(slide.name)}
                  onError={(e) => handleImageError(e, slide.name)}
                  className="w-full h-full object-cover object-center"
                  sizes="100vw"
                  priority={idx === currentSlideIndex}
                />
              </div>
            );
          })}

          {/* Cinematic Scrim: deep navy/black scrim on top for crisp typography, smooth gradient fade to page at bottom */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#070B1F]/80 via-[#0D1438]/65 to-[#FDE7CE]"></div>
        </div>

        {/* Subtle Decorative Stars */}
        <div className="absolute top-10 left-10 text-[#FFE8A3]/50 text-2xl animate-twinkle select-none pointer-events-none z-10">
          ✦
        </div>
        <div className="absolute top-36 right-16 text-[#FFE8A3]/40 text-3xl animate-twinkle select-none pointer-events-none delay-500 z-10">
          ✧
        </div>
        <div className="absolute bottom-20 left-1/4 text-white/20 text-xl animate-twinkle select-none pointer-events-none delay-1000 z-10">
          ✦
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            {/* Pill Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold tracking-wide text-[#FFE8A3] shadow-md">
              <span className="text-[#FFE8A3]">✦</span>
              <span>The Free Genshin Impact Daily Task Wallpaper Studio</span>
            </div>

            {/* Main H1 Headline for SEO & UX */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#FFFCF3] leading-[1.15] drop-shadow-lg">
              Turn Your Daily Routine into{" "}
              <span className="relative inline-block text-[#FFE8A3] drop-shadow-md">
                Aesthetic 4K Wallpapers
                <span className="absolute left-0 bottom-1 w-full h-1 bg-[#FFE8A3]/40 rounded-full"></span>
              </span>
            </h1>

            {/* Subheading */}
            <p className="text-base sm:text-lg text-[#FFFCF3]/90 leading-relaxed max-w-2xl mx-auto font-medium drop-shadow">
              Overlay your daily commissions, weekly boss drops, resin reminders,
              and farming notes directly onto official high-res Genshin artwork.
              Stay organized, save banner wishes, and elevate your desktop setup.
            </p>

            {/* Active Wallpaper Info Tag */}
            <div className="text-xs font-mono text-white/85 drop-shadow flex items-center justify-center gap-2">
              <span className="text-[#FFE8A3]">✦</span>
              <span className="font-semibold text-[#FFE8A3]">{activeSlide.region}:</span>
              <span className="text-white/90 max-w-[320px] truncate">{activeSlide.title}</span>
            </div>

            {/* Primary Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <button
                onClick={() => onGetStarted({ image_id: activeSlide.name })}
                id="hero-get-started-btn"
                className="flex items-center gap-2.5 px-8 py-4 rounded-xl bg-gradient-to-r from-[#FFE8A3] via-[#FCE38A] to-[#E3C565] text-[#151D4D] text-base font-bold shadow-xl shadow-black/30 hover:shadow-2xl hover:-translate-y-1 active:translate-y-0 transition-all group cursor-pointer"
              >
                <span>Launch Generator Free</span>
                <span className="text-[#151D4D] group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </button>

              <a
                href="#showcase"
                className="flex items-center gap-2 px-6 py-4 rounded-xl bg-white/15 backdrop-blur-md border border-white/30 text-[#FFFCF3] text-base font-semibold hover:bg-white/25 transition-all shadow-md"
              >
                <span>Explore Wallpapers</span>
                <span className="text-sm">↓</span>
              </a>
              <button onClick={onOpenPixelStudio} id="hero-pixel-studio-btn" className="flex items-center gap-2 px-6 py-4 rounded-xl bg-[#E3E9D7] border border-[#AFBC96] text-[#3B5037] text-base font-semibold hover:bg-[#D6E1C7] transition-all shadow-sm cursor-pointer">
                <span>▦</span> Create Pixel Art <span>→</span>
              </button>
            </div>

            {/* Trust Points */}
            <div className="flex flex-wrap items-center justify-center gap-y-2 gap-x-6 pt-4 text-xs font-bold text-white/95 drop-shadow-md">
              <span className="flex items-center gap-1.5">
                <span className="text-emerald-400 font-extrabold">✓</span> 100% Free Forever
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-emerald-400 font-extrabold">✓</span> 50+ Official 4K Artworks
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-emerald-400 font-extrabold">✓</span> Instant Anonymous Mode
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-emerald-400 font-extrabold">✓</span> Multi-Monitor Ready
              </span>
            </div>
          </div>

          {/* ─── INTERACTIVE LIVE WALLPAPER SIMULATOR / HERO MOCKUP ─── */}
          <div
            className="mt-14 max-w-5xl mx-auto"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            {/* Theme switcher bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFCF3] border border-black/15 rounded-t-2xl p-3 px-5">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-red-400"></span>
                <span className="w-3 h-3 rounded-full bg-amber-400"></span>
                <span className="w-3 h-3 rounded-full bg-emerald-400"></span>
                <span className="text-xs font-mono font-semibold text-[#151D4D]/70 ml-2 hidden sm:inline">
                  Interactive Live Simulator
                </span>
                {/* Active Slide Pill Badge */}
                <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#151D4D]/5 border border-[#151D4D]/10 text-[11px] font-mono text-[#151D4D]/80">
                  <span className="text-[#C58B35]">✦</span>
                  <span className="max-w-[220px] truncate font-semibold">{activeSlide.region}</span>
                </span>
              </div>

              {/* Controls & Region Themes */}
              <div className="flex items-center gap-2 overflow-x-auto py-1">
                {/* Play / Pause Toggle Button */}
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  title={isPlaying ? "Pause slideshow" : "Play slideshow"}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg font-semibold bg-[#151D4D]/10 hover:bg-[#151D4D]/20 text-[#151D4D] transition-all shrink-0 cursor-pointer"
                >
                  <span className="text-[10px]">{isPlaying ? "⏸" : "▶"}</span>
                  <span className="text-[11px] font-mono hidden sm:inline">{isPlaying ? "Pause" : "Play"}</span>
                </button>

                {/* Theme selector buttons */}
                <div className="flex items-center gap-1.5">
                  {HERO_SLIDES.map((slide, idx) => (
                    <button
                      key={slide.id}
                      onClick={() => goToSlide(idx)}
                      className={`px-3 py-1 text-xs rounded-lg font-semibold transition-all shrink-0 cursor-pointer ${
                        currentSlideIndex === idx
                          ? "bg-[#151D4D] text-[#FFFCF3] shadow-sm scale-105"
                          : "bg-[#FDE7CE]/60 text-[#151D4D] hover:bg-[#FDE7CE]"
                      }`}
                    >
                      {slide.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Slideshow Progress Bar */}
            <div className="w-full bg-[#151D4D]/10 h-1 overflow-hidden">
              <div
                key={`slide-progress-${currentSlideIndex}`}
                aria-hidden="true"
                className="gwg-slide-progress h-full w-full bg-[#C58B35]"
                style={{
                  animationDuration: `${SLIDE_DURATION}ms`,
                  animationPlayState: isPlaying && !isHovered ? "running" : "paused",
                }}
                onAnimationEnd={advanceSlide}
              />
            </div>

            {/* Desktop Mockup Screen with Real Source Image Slideshow */}
            <div
              className={`relative border-x border-b border-black/20 rounded-b-2xl overflow-hidden shadow-2xl p-4 sm:p-8 min-h-[480px] flex flex-col justify-between ${activeSlide.bgClass} transition-colors duration-700 group`}
            >
              {/* Slideshow Images with Smooth Crossfade */}
              {HERO_SLIDES.map((slide, idx) => {
                if (!mountedSlideIndexes.has(idx)) return null;
                const meta = landingManifest[slide.name];
                return (
                  <div
                    key={`mockup-slide-${slide.id}`}
                    className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                      idx === currentSlideIndex ? "opacity-100" : "opacity-0 pointer-events-none"
                    }`}
                    style={
                      meta
                        ? {
                            backgroundImage: `url("${meta.lqip}")`,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                          }
                        : undefined
                    }
                  >
                    <LandingImage
                      name={slide.name}
                      alt={slide.title}
                      fallbackSrc={getImageUrl(slide.name)}
                      onError={(e) => handleImageError(e, slide.name)}
                      className="w-full h-full object-cover object-center transform transition-transform duration-1000 group-hover:scale-105"
                      sizes="100vw"
                    />
                    {/* Subtle dark gradient overlay to ensure card readability */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/50 pointer-events-none"></div>
                  </div>
                );
              })}

              {/* Prev / Next Navigation Arrows on Mockup */}
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous Slide"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-md border border-white/20 transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-xl hover:scale-110 cursor-pointer text-xl select-none"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next Slide"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-md border border-white/20 transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-xl hover:scale-110 cursor-pointer text-xl select-none"
              >
                ›
              </button>

              {/* Inner Wallpaper Task Overlay Card Simulation */}
              <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-5 max-w-3xl">
                {/* Daily Tasks Card */}
                <div className="bg-[#FFFCF3]/95 backdrop-blur-md border border-black/15 rounded-xl p-5 shadow-lg space-y-3">
                  <div className="flex items-center justify-between pb-1 border-b border-black/10">
                    <div className="font-mono text-xs uppercase tracking-wider text-[#151D4D] font-bold flex items-center gap-1.5">
                      <span className="text-[#C58B35]">✦</span> DAILY COMMISSIONS
                    </div>
                    <span className="text-[11px] font-mono font-bold bg-[#151D4D]/10 text-[#151D4D] px-2 py-0.5 rounded">
                      {demoTasks.filter((t) => t.done).length}/{demoTasks.length}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {demoTasks.map((t) => (
                      <div
                        key={t.id}
                        onClick={() => toggleDemoTask(t.id)}
                        className="flex items-center gap-2.5 p-2 rounded-lg bg-[#FDE7CE]/40 hover:bg-[#FDE7CE]/80 cursor-pointer transition-all border border-transparent hover:border-black/10 select-none"
                      >
                        <div
                          className={`w-4 h-4 rounded flex items-center justify-center transition-all shrink-0 ${
                            t.done
                              ? "bg-[#151D4D] text-white"
                              : "border border-[#151D4D]/40"
                          }`}
                        >
                          {t.done && <span className="text-[10px]">✓</span>}
                        </div>
                        <span
                          className={`text-xs text-[#151D4D] ${
                            t.done
                              ? "line-through text-[#151D4D]/50 font-normal"
                              : "font-semibold"
                          }`}
                        >
                          {t.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Weekly Bosses & Notes Card */}
                <div className="space-y-4">
                  {/* Weekly Bosses */}
                  <div className="bg-[#FFFCF3]/95 backdrop-blur-md border border-black/15 rounded-xl p-5 shadow-lg space-y-3">
                    <div className="flex items-center justify-between pb-1 border-b border-black/10">
                      <div className="font-mono text-xs uppercase tracking-wider text-[#151D4D] font-bold flex items-center gap-1.5">
                        <span className="text-[#C58B35]">✦</span> WEEKLY BOSSES (30 RESIN)
                      </div>
                      <span className="text-[11px] font-mono font-bold bg-[#151D4D]/10 text-[#151D4D] px-2 py-0.5 rounded">
                        {demoWeekly.filter((t) => t.done).length}/{demoWeekly.length}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {demoWeekly.map((t) => (
                        <div
                          key={t.id}
                          onClick={() => toggleDemoWeekly(t.id)}
                          className="flex items-center gap-2.5 p-2 rounded-lg bg-[#FDE7CE]/40 hover:bg-[#FDE7CE]/80 cursor-pointer transition-all border border-transparent hover:border-black/10 select-none"
                        >
                          <div
                            className={`w-4 h-4 rounded flex items-center justify-center transition-all shrink-0 ${
                              t.done
                                ? "bg-[#151D4D] text-white"
                                : "border border-[#151D4D]/40"
                            }`}
                          >
                            {t.done && <span className="text-[10px]">✓</span>}
                          </div>
                          <span
                            className={`text-xs text-[#151D4D] ${
                              t.done
                                ? "line-through text-[#151D4D]/50 font-normal"
                                : "font-semibold"
                            }`}
                          >
                            {t.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Notes Callout */}
                  <div className="bg-[#FFFCF3]/90 backdrop-blur-md border border-black/15 rounded-xl p-3.5 text-xs text-[#151D4D] space-y-1">
                    <div className="font-mono text-[10px] uppercase font-bold text-[#151D4D]/60">
                      Farming Notes & Goals
                    </div>
                    <p className="font-medium text-[#151D4D]/90">
                      ✦ Talent Books: Tuesday & Friday (Guide to Equity)
                      <br />
                      ✦ Banner Pity: 65/90 (Next 5★ Guaranteed)
                    </p>
                  </div>
                </div>
              </div>

              {/* Bottom Quick-Launch Bar inside Mockup */}
              <div className="relative z-10 mt-6 pt-4 border-t border-white/20 flex flex-wrap items-center justify-between gap-4 text-white">
                <div className="flex items-center gap-3">
                  {/* Slide Indicator Dots */}
                  <div className="flex items-center gap-1.5 bg-black/40 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-white/15">
                    {HERO_SLIDES.map((slide, idx) => (
                      <button
                        key={`indicator-${slide.id}`}
                        onClick={() => goToSlide(idx)}
                        aria-label={`Slide ${idx + 1}: ${slide.region}`}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          currentSlideIndex === idx
                            ? "w-6 bg-[#FFE8A3]"
                            : "w-2 bg-white/40 hover:bg-white/80"
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2 text-xs font-mono text-white/90 drop-shadow">
                    <span className="hidden sm:inline text-[#FFE8A3]">✦</span>
                    <span className="font-semibold">{activeSlide.region}:</span>
                    <span className="text-white/80 max-w-[220px] truncate hidden md:inline">
                      {activeSlide.title}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => {
                      const nextRandom = Math.floor(Math.random() * HERO_SLIDES.length);
                      goToSlide(nextRandom);
                    }}
                    title="Random Background"
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/40 hover:bg-black/60 text-white text-xs font-semibold backdrop-blur-md border border-white/20 transition-all cursor-pointer"
                  >
                    <span>🎲</span>
                    <span className="hidden sm:inline">Shuffle</span>
                  </button>

                  <button
                    onClick={() =>
                      onGetStarted({
                        image_id: activeSlide.name,
                        daily: demoTasks,
                        weekly: demoWeekly,
                      })
                    }
                    className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFE8A3] text-[#151D4D] text-xs font-bold hover:bg-white transition-all shadow-md group/btn cursor-pointer"
                  >
                    <span>Edit in Studio Generator</span>
                    <span className="group-hover/btn:translate-x-0.5 transition-transform">→</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── CORE FEATURES SECTION ─── */}
      <section id="features" className="py-20 bg-[#FFFCF3] border-y border-black/15">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-4 mb-16">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              Productivity Meets Teyvat
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              Everything You Need to Master Your Daily Genshin Checklist
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              No more forgetting weekly boss discounts, missing weapon domain
              days, or capping resin. Keep your progress visible every time you look at your desktop.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Feature 1 */}
            <div className="bg-[#FDE7CE]/40 border border-black/15 rounded-2xl p-7 space-y-4 hover:shadow-lg hover:-translate-y-1 transition-all">
              <div className="w-12 h-12 rounded-xl bg-[#151D4D] text-[#FFE8A3] flex items-center justify-center text-xl shadow-md">
                ✓
              </div>
              <h3 className="text-lg font-bold text-[#151D4D]">
                Dynamic Task & Boss Checklists
              </h3>
              <p className="text-xs sm:text-sm text-[#151D4D]/80 leading-relaxed">
                Add, check off, or edit your daily commissions, 200 resin cap
                reminders, expedition dispatches, and weekly trounce domain bosses.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="bg-[#FDE7CE]/40 border border-black/15 rounded-2xl p-7 space-y-4 hover:shadow-lg hover:-translate-y-1 transition-all">
              <div className="w-12 h-12 rounded-xl bg-[#151D4D] text-[#FFE8A3] flex items-center justify-center text-xl shadow-md">
                🎨
              </div>
              <h3 className="text-lg font-bold text-[#151D4D]">
                50+ Official High-Res Artworks
              </h3>
              <p className="text-xs sm:text-sm text-[#151D4D]/80 leading-relaxed">
                Choose from stunning splashscreens and launcher art spanning
                Natlan, Fontaine, Sumeru, Inazuma, Liyue, and Mondstadt.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="bg-[#FDE7CE]/40 border border-black/15 rounded-2xl p-7 space-y-4 hover:shadow-lg hover:-translate-y-1 transition-all">
              <div className="w-12 h-12 rounded-xl bg-[#151D4D] text-[#FFE8A3] flex items-center justify-center text-xl shadow-md">
                🖥️
              </div>
              <h3 className="text-lg font-bold text-[#151D4D]">
                Native 4K & Multi-Resolution
              </h3>
              <p className="text-xs sm:text-sm text-[#151D4D]/80 leading-relaxed">
                Renders razor-sharp wallpapers for 3840×2160 (4K UHD), 2560×1440
                (2K QHD), 1920×1080 (FHD), and laptop screens with zero blurring.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="bg-[#FDE7CE]/40 border border-black/15 rounded-2xl p-7 space-y-4 hover:shadow-lg hover:-translate-y-1 transition-all">
              <div className="w-12 h-12 rounded-xl bg-[#151D4D] text-[#FFE8A3] flex items-center justify-center text-xl shadow-md">
                ⚡
              </div>
              <h3 className="text-lg font-bold text-[#151D4D]">
                Anonymous Mode & Cloud Sync
              </h3>
              <p className="text-xs sm:text-sm text-[#151D4D]/80 leading-relaxed">
                Zero friction: generate and download instantly as a guest, or log in to sync your saved tasks and download history across PCs.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="bg-[#FDE7CE]/40 border border-black/15 rounded-2xl p-7 space-y-4 hover:shadow-lg hover:-translate-y-1 transition-all">
              <div className="w-12 h-12 rounded-xl bg-[#151D4D] text-[#FFE8A3] flex items-center justify-center text-xl shadow-md">
                📝
              </div>
              <h3 className="text-lg font-bold text-[#151D4D]">
                Custom Talent & Wish Notes
              </h3>
              <p className="text-xs sm:text-sm text-[#151D4D]/80 leading-relaxed">
                Pin your character pity count, weapon ascension schedules,
                artifact substat goals, and version banner savings.
              </p>
            </div>

            {/* Feature 6 */}
            <div className="bg-[#FDE7CE]/40 border border-black/15 rounded-2xl p-7 space-y-4 hover:shadow-lg hover:-translate-y-1 transition-all">
              <div className="w-12 h-12 rounded-xl bg-[#151D4D] text-[#FFE8A3] flex items-center justify-center text-xl shadow-md">
                ✨
              </div>
              <h3 className="text-lg font-bold text-[#151D4D]">
                Authentic Genshin Typography
              </h3>
              <p className="text-xs sm:text-sm text-[#151D4D]/80 leading-relaxed">
                Crafted with the genuine Genshin Impact typeface, optimal
                contrast, and sleek semi-transparent cards that fit seamlessly around your desktop icons.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ─── PIXEL STUDIO SHOWCASE ─── */}
      <section
        id="pixel-studio"
        aria-labelledby="pixel-studio-heading"
        className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24 bg-[#151D4D] text-[#FFFCF3]"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.08] pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(#FFE8A3 1px, transparent 1px), linear-gradient(90deg, #FFE8A3 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#FFE8A3]/10 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-[#4A6FA5]/25 blur-3xl pointer-events-none"
        />

        <div className="relative max-w-7xl mx-auto px-5 sm:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-5 mb-14">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#FFE8A3]/25 bg-[#FFE8A3]/10 px-4 py-1.5 font-mono text-[11px] uppercase tracking-widest text-[#FFE8A3] font-bold">
              <span>▦</span>
              <span>Pixel Studio 3.0 · included free</span>
            </div>
            <h2
              id="pixel-studio-heading"
              className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#FFFCF3] leading-[1.15]"
            >
              More than a wallpaper maker.
              <span className="block text-[#FFE8A3]">
                A complete pixel-art studio.
              </span>
            </h2>
            <p className="text-sm sm:text-base text-[#FFFCF3]/75 leading-relaxed">
              Draw, generate and animate game-ready sprite art right in your
              browser. Eleven connected workspaces turn a seed, a palette and a
              few parameters into assets you can keep editing — no installs, no
              plugins, no subscriptions.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.02fr_0.98fr] gap-10 lg:gap-14 items-center">
            <PixelStudioPreview />

            <div className="space-y-4">
              {PIXEL_STUDIO_FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="group flex gap-4 rounded-xl border border-white/10 bg-white/[0.04] p-4 sm:p-5 hover:border-[#FFE8A3]/30 hover:bg-white/[0.07] transition-all"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FFE8A3] text-lg font-bold text-[#151D4D] shadow-md group-hover:scale-105 transition-transform">
                    {feature.icon}
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#FFFCF3]">
                      {feature.title}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-[#FFFCF3]/65 leading-relaxed">
                      {feature.body}
                    </p>
                  </div>
                </div>
              ))}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                {PIXEL_STUDIO_WORKSPACES.map((name) => (
                  <span
                    key={name}
                    className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[10px] text-[#FFFCF3]/60"
                  >
                    {name}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-3">
                <button
                  onClick={onOpenPixelStudio}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FFE8A3] via-[#FCE38A] to-[#E3C565] px-6 py-3.5 text-sm font-bold text-[#151D4D] shadow-lg shadow-black/25 hover:shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer"
                >
                  <span>▦</span> Open Pixel Studio
                  <span aria-hidden="true">→</span>
                </button>
                <span className="font-mono text-[11px] text-[#FFFCF3]/50">
                  No account required to start
                </span>
              </div>
            </div>
          </div>

          <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10">
            {PIXEL_STUDIO_STATS.map((stat) => (
              <div
                key={stat.label}
                className="bg-[#151D4D] px-5 py-6 text-center"
              >
                <div className="text-3xl sm:text-4xl font-extrabold text-[#FFE8A3]">
                  {stat.value}
                </div>
                <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[#FFFCF3]/55">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── WALLPAPER SHOWCASE & PRESET GALLERY ─── */}
      <section id="showcase" className="py-20 bg-[#FDE7CE]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-4 mb-16">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              Official Artwork Showcase
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              Choose from 50+ Iconic Genshin Splashscreens
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              Click any artwork below to immediately open it in the Generator studio and craft your custom task wallpaper.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHOWCASE_CARDS.map((card) => (
              <div
                key={card.name}
                className="bg-[#FFFCF3] border border-black/15 rounded-2xl overflow-hidden shadow-md hover:shadow-xl hover:-translate-y-1 transition-all flex flex-col justify-between group"
              >
                <div
                  className={`h-40 bg-gradient-to-tr ${card.color} p-5 flex flex-col justify-between relative overflow-hidden`}
                >
                  <LandingImage
                    name={card.file}
                    alt={card.name}
                    fallbackSrc={getImageUrl(card.file)}
                    onError={(e) => handleImageError(e, card.file)}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  />
                  <div className="absolute inset-0 bg-black/40 group-hover:bg-black/25 transition-colors"></div>
                  <div className="relative z-10 flex justify-between items-start">
                    <span className="text-[10px] font-mono uppercase px-2.5 py-1 rounded bg-black/50 text-white font-bold backdrop-blur-sm">
                      {card.region}
                    </span>
                    <span className="text-xs text-[#FFE8A3] font-mono font-bold drop-shadow">
                      4K UHD
                    </span>
                  </div>
                  <div className="relative z-10 text-white font-bold text-lg drop-shadow-md">
                    {card.name}
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <p className="text-xs text-[#151D4D]/70 leading-relaxed">
                    {card.desc}
                  </p>
                  <button
                    onClick={() => onGetStarted({ image_id: card.file })}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#151D4D]/10 hover:bg-[#151D4D] text-[#151D4D] hover:text-[#FFFCF3] font-semibold text-xs transition-all"
                  >
                    <span>Use This Artwork</span>
                    <span>→</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── QUICK STARTER ARCHETYPES / PRESETS ─── */}
      <section id="presets" className="py-20 bg-[#FFFCF3] border-y border-black/15">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-4 mb-16">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              1-Click Starters
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              Select a Routine Template to Get Started
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              Not sure where to begin? Choose one of our pre-configured task setups tailored for different traveler playstyles.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PRESETS.map((preset) => (
              <div
                key={preset.id}
                className="bg-[#FDE7CE]/35 border border-black/15 rounded-2xl p-6 flex flex-col justify-between space-y-6 hover:shadow-lg hover:border-[#151D4D]/40 transition-all"
              >
                <div className="space-y-4">
                  <div>
                    <h3 className="text-lg font-bold text-[#151D4D]">
                      {preset.title}
                    </h3>
                    <p className="text-xs text-[#151D4D]/70 mt-1">
                      {preset.desc}
                    </p>
                  </div>

                  <div className="space-y-2 border-t border-black/10 pt-3">
                    <div className="text-[11px] font-mono font-bold uppercase text-[#151D4D]/60">
                      Sample Daily Tasks:
                    </div>
                    {preset.daily.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        className="text-xs text-[#151D4D]/90 flex items-start gap-2"
                      >
                        <span className="text-[#C58B35] font-bold">✦</span>
                        <span>{item.text}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 border-t border-black/10 pt-3">
                    <div className="text-[11px] font-mono font-bold uppercase text-[#151D4D]/60">
                      Weekly Bosses:
                    </div>
                    {preset.weekly.slice(0, 2).map((item) => (
                      <div
                        key={item.id}
                        className="text-xs text-[#151D4D]/90 flex items-start gap-2"
                      >
                        <span className="text-[#C58B35] font-bold">✦</span>
                        <span>{item.text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => onApplyPreset(preset)}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#151D4D] text-[#FFFCF3] font-bold text-xs shadow-md hover:bg-[#25327A] transition-all"
                >
                  <span>Use This Template</span>
                  <span>→</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── HOW IT WORKS (3 STEPS) ─── */}
      <section id="how-it-works" className="py-20 bg-[#FDE7CE]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-4 mb-16">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              Effortless 3-Step Process
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              How to Create Your Custom Wallpaper
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              Generating your personalized Genshin task wallpaper takes less than 30 seconds.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Step 1 */}
            <div className="bg-[#FFFCF3] border border-black/15 rounded-2xl p-7 space-y-4 relative shadow-sm">
              <div className="text-4xl font-mono font-bold text-[#C58B35]/40">
                01
              </div>
              <h3 className="text-lg font-bold text-[#151D4D]">
                Enter Tasks & Goals
              </h3>
              <p className="text-xs sm:text-sm text-[#151D4D]/75 leading-relaxed">
                Add your daily commissions, weekly trounce bosses, artifact
                farming schedules, and resin goals in the sidebar.
              </p>
            </div>

            {/* Step 2 */}
            <div className="bg-[#FFFCF3] border border-black/15 rounded-2xl p-7 space-y-4 relative shadow-sm">
              <div className="text-4xl font-mono font-bold text-[#C58B35]/40">
                02
              </div>
              <h3 className="text-lg font-bold text-[#151D4D]">
                Select Artwork & Size
              </h3>
              <p className="text-xs sm:text-sm text-[#151D4D]/75 leading-relaxed">
                Choose your favorite character splashscreen or regional launcher
                artwork and set your monitor resolution (1080p to 4K).
              </p>
            </div>

            {/* Step 3 */}
            <div className="bg-[#FFFCF3] border border-black/15 rounded-2xl p-7 space-y-4 relative shadow-sm">
              <div className="text-4xl font-mono font-bold text-[#C58B35]/40">
                03
              </div>
              <h3 className="text-lg font-bold text-[#151D4D]">
                Generate & Set Wallpaper
              </h3>
              <p className="text-xs sm:text-sm text-[#151D4D]/75 leading-relaxed">
                Click Generate to produce the high-res PNG file, download it,
                and set it as your computer desktop background.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ─── FREQUENTLY ASKED QUESTIONS (SEO ACCORDION) ─── */}
      <section id="faq" className="py-20 bg-[#FFFCF3] border-t border-black/15">
        <div className="max-w-4xl mx-auto px-5 sm:px-8">
          <div className="text-center space-y-4 mb-16">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              Frequently Asked Questions
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              Everything You Need to Know
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              Got questions about using GenshinWallCraft? Find quick answers below.
            </p>
          </div>

          <div className="space-y-4">
            {FAQ_ITEMS.map((faq, idx) => (
              <div
                key={faq.question}
                className="bg-[#FDE7CE]/30 border border-black/15 rounded-xl overflow-hidden transition-all"
              >
                <button
                  onClick={() => setActiveFaq(activeFaq === idx ? -1 : idx)}
                  className="w-full flex items-center justify-between p-5 text-left font-bold text-sm sm:text-base text-[#151D4D] hover:bg-[#FDE7CE]/60 transition-colors"
                >
                  <span>{faq.question}</span>
                  <span className="text-lg font-mono ml-4 text-[#C58B35]">
                    {activeFaq === idx ? "−" : "+"}
                  </span>
                </button>
                {activeFaq === idx && (
                  <div className="px-5 pb-5 text-xs sm:text-sm text-[#151D4D]/80 leading-relaxed border-t border-black/5 pt-3">
                    {faq.answer}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── BOTTOM CALL TO ACTION ─── */}
      <section className="py-20 bg-[#151D4D] text-white relative overflow-hidden">
        {/* Decorative Sparkles */}
        <div className="absolute top-8 left-12 text-[#FFE8A3]/30 text-3xl select-none">
          ✦
        </div>
        <div className="absolute bottom-8 right-16 text-[#FFE8A3]/30 text-3xl select-none">
          ✧
        </div>

        <div className="max-w-4xl mx-auto px-5 sm:px-8 text-center space-y-8 relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-[#FFE8A3]">
            <span>✦</span>
            <span>Free · Fast · No Registration Required</span>
          </div>

          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
            Ready to Upgrade Your Genshin Impact Desktop Setup?
          </h2>

          <p className="text-sm sm:text-base text-white/80 max-w-xl mx-auto leading-relaxed">
            Create your custom 4K task wallpaper now and never miss a daily commission, weekly boss reset, or resin cap again.
          </p>

          <div className="pt-2">
            <button
              onClick={() => onGetStarted()}
              id="cta-get-started-btn"
              className="px-9 py-4 rounded-xl bg-[#FFE8A3] text-[#151D4D] text-base font-bold shadow-2xl hover:bg-white hover:scale-105 active:scale-100 transition-all inline-flex items-center gap-3"
            >
              <span>Launch Wallpaper Generator</span>
              <span>→</span>
            </button>
          </div>
        </div>
      </section>

      {/* ─── FOOTER & SEO LINKS ─── */}
      <footer className="bg-[#0A102E] text-white/70 py-14 border-t border-white/10 text-xs">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {/* Col 1 */}
            <div className="space-y-3 md:col-span-1">
              <div className="flex items-center gap-2.5 text-white font-body text-base font-bold">
                <span className="text-[#FFE8A3]">✦</span>
                <span>GenshinWallCraft</span>
              </div>
              <p className="text-xs text-white/60 max-w-sm leading-relaxed">
                Free daily task & weekly boss wallpaper organizer for Genshin Impact players. Craft customized 4K desktop backgrounds with official artwork.
              </p>
              <div className="text-[11px] text-white/40 pt-2">
                © {new Date().getFullYear()} GenshinWallCraft. Open-source fan-made productivity tool.
              </div>
            </div>

            {/* Col 2 */}
            <div className="space-y-3">
              <div className="text-white font-semibold font-mono text-xs uppercase tracking-wider">
                Quick Navigation
              </div>
              <ul className="space-y-2 text-white/70">
                <li>
                  <a
                    href="#features"
                    className="hover:text-white transition-colors"
                  >
                    Features
                  </a>
                </li>
                <li>
                  <a
                    href="#showcase"
                    className="hover:text-white transition-colors"
                  >
                    Wallpaper Gallery
                  </a>
                </li>
                <li>
                  <a
                    href="#presets"
                    className="hover:text-white transition-colors"
                  >
                    Preset Routines
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    className="hover:text-white transition-colors"
                  >
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-white transition-colors">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            {/* Col 3 */}
            <div className="space-y-3">
              <div className="text-white font-semibold font-mono text-xs uppercase tracking-wider">
                Creative Studios
              </div>
              <ul className="space-y-2 text-white/70">
                <li>
                  <button
                    onClick={() => onGetStarted()}
                    className="hover:text-white transition-colors text-left"
                  >
                    ✦ Open Studio Generator
                  </button>
                </li>
                <li>
                  <button
                    onClick={onOpenPixelStudio}
                    className="hover:text-white transition-colors text-left"
                  >
                    ✦ Open Pixel Studio
                  </button>
                </li>
                <li>
                  <button
                    onClick={onLoginClick}
                    className="hover:text-white transition-colors text-left"
                  >
                    ✦ Sign In / Register
                  </button>
                </li>
                <li>
                  <span className="text-white/40">
                    Resolutions: 4K, 2K, 1080p, HD
                  </span>
                </li>
              </ul>
            </div>

            {/* Col 4 */}
            <div className="space-y-3">
              <div className="text-white font-semibold font-mono text-xs uppercase tracking-wider">
                Legal & Policies
              </div>
              <ul className="space-y-2 text-white/70">
                <li>
                  <a
                    href="#privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      if (onNavigateLegal) onNavigateLegal("privacy");
                      else window.location.hash = "privacy";
                    }}
                    className="hover:text-white transition-colors"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="#terms"
                    onClick={(e) => {
                      e.preventDefault();
                      if (onNavigateLegal) onNavigateLegal("terms");
                      else window.location.hash = "terms";
                    }}
                    className="hover:text-white transition-colors"
                  >
                    Terms of Service
                  </a>
                </li>
                <li className="text-[11px] text-white/40 pt-1">
                  100% Free & Open-Source
                </li>
                <li className="text-[11px] text-white/40">
                  No HoYoverse Passwords or UID
                </li>
              </ul>
            </div>
          </div>

          {/* Legal / Disclaimer Notice & Bottom Links */}
          <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-[11px] text-white/40 leading-relaxed">
            <p className="max-w-2xl">
              Disclaimer: GenshinWallGen is an unofficial fan-made project and is not affiliated with or endorsed by Cognosphere / miHoYo. All Genshin Impact assets and trademarks belong to their respective owners. This project is under <a href="https://nevatal.id" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">nevatal.id</a> for educational purposes.
            </p>
            <div className="flex items-center gap-4 text-white/60 font-medium whitespace-nowrap">
              <a
                href="#privacy"
                onClick={(e) => {
                  e.preventDefault();
                  if (onNavigateLegal) onNavigateLegal("privacy");
                  else window.location.hash = "privacy";
                }}
                className="hover:text-white transition-colors"
              >
                Privacy Policy
              </a>
              <span>•</span>
              <a
                href="#terms"
                onClick={(e) => {
                  e.preventDefault();
                  if (onNavigateLegal) onNavigateLegal("terms");
                  else window.location.hash = "terms";
                }}
                className="hover:text-white transition-colors"
              >
                Terms of Service
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
