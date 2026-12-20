import { useState, useEffect, useCallback } from "react";
import landingManifest from "../landing-manifest.json";
import { useI18n, LANG_CODES, LANG_META } from "../i18n/index.js";
import LanguageSwitcher from "./LanguageSwitcher.jsx";

const SLIDE_IMAGES = [
  {
    id: "natlan",
    label: "🔥 Natlan 5.0",
    name: "5.0 - Flowers Resplendent on the Sun-Scorched Sojourn.png",
    title: "Flowers Resplendent on the Sun-Scorched Sojourn",
    region: "Natlan (5.0)",
    bgClass: "bg-gradient-to-br from-[#4A1517] via-[#2A1015] to-[#151D4D]",
  },
  {
    id: "fontaine",
    label: "🌊 Fontaine",
    name: "4.2 - Masquerade of the Guilty.png",
    title: "Masquerade of the Guilty",
    region: "Fontaine (4.2)",
    bgClass: "bg-gradient-to-br from-[#0F2847] via-[#151D4D] to-[#0A122A]",
  },
  {
    id: "sumeru",
    label: "🌿 Sumeru",
    name: "3.0 - The Morn a Thousand Roses Brings.png",
    title: "The Morn a Thousand Roses Brings",
    region: "Sumeru (3.0)",
    bgClass: "bg-gradient-to-br from-[#0F382A] via-[#152B20] to-[#151D4D]",
  },
  {
    id: "inazuma",
    label: "⚡ Inazuma",
    name: "2.5 - When the Sakura Bloom.png",
    title: "When the Sakura Bloom",
    region: "Inazuma (2.5)",
    bgClass: "bg-gradient-to-br from-[#2D124D] via-[#1F1540] to-[#151D4D]",
  },
  {
    id: "liyue",
    label: "🪨 Liyue",
    name: "2.4 - Fleeting Colors in Flight.png",
    title: "Fleeting Colors in Flight",
    region: "Liyue (2.4)",
    bgClass: "bg-gradient-to-br from-[#402610] via-[#2D1B0C] to-[#151D4D]",
  },
  {
    id: "mondstadt",
    label: "🍃 Mondstadt",
    name: "1.0 - Welcome to Teyvat.png",
    title: "Welcome to Teyvat",
    region: "Mondstadt (1.0)",
    bgClass: "bg-gradient-to-br from-[#123048] via-[#18263E] to-[#151D4D]",
  },
];

const SHOWCASE_META = [
  {
    file: "5.0 - Flowers Resplendent on the Sun-Scorched Sojourn.png",
    color: "from-amber-600 to-red-700",
  },
  {
    file: "4.2 - Masquerade of the Guilty.png",
    color: "from-blue-700 to-indigo-900",
  },
  {
    file: "2.5 - When the Sakura Bloom.png",
    color: "from-purple-800 to-pink-700",
  },
  {
    file: "2.4 - Fleeting Colors in Flight.png",
    color: "from-amber-700 to-orange-900",
  },
  {
    file: "3.2 - Akasha Pulses, the Kalpa Flame Rises.png",
    color: "from-emerald-800 to-teal-950",
  },
  {
    file: "1.0 - Welcome to Teyvat.png",
    color: "from-sky-700 to-teal-800",
  },
];

const PRESET_META = [
  { id: "farmer", image: "4.2 - Masquerade of the Guilty.png" },
  {
    id: "boss_hunter",
    image: "5.0 - Flowers Resplendent on the Sun-Scorched Sojourn.png",
  },
  { id: "f2p_saver", image: "2.5 - When the Sakura Bloom.png" },
];

const SLIDE_DURATION = 5500;

function PixelPreviewScene({ tabId }) {
  if (tabId === "characters") {
    return (
      <svg
        viewBox="0 0 160 90"
        className="h-full w-full"
        shapeRendering="crispEdges"
        role="img"
        aria-label="Character Design Studio 2.0 front, side, and rigged anime sprite preview"
      >
        <rect width="160" height="90" fill="#131B3E" />
        {/* Subtle studio grid */}
        <g fill="#1D2754">
          <rect x="0" y="72" width="160" height="18" />
          <rect x="52" y="10" width="1" height="62" />
          <rect x="107" y="10" width="1" height="62" />
        </g>
        {/* Left card: Front view character */}
        <g transform="translate(14, 14)">
          <rect width="32" height="54" fill="#1B2552" />
          {/* Hair back + silhouette */}
          <rect x="10" y="8" width="12" height="14" fill="#7D4E9D" />
          <rect x="8" y="11" width="16" height="12" fill="#9A66BD" />
          <rect x="11" y="14" width="10" height="8" fill="#F6D0B1" />
          {/* Eyes */}
          <rect x="13" y="17" width="2" height="2" fill="#2B3B99" />
          <rect x="18" y="17" width="2" height="2" fill="#2B3B99" />
          {/* Bangs + ahoge */}
          <rect x="15" y="6" width="2" height="3" fill="#C792EA" />
          <rect x="10" y="12" width="12" height="3" fill="#B37AD6" />
          {/* Outfit */}
          <rect x="10" y="23" width="12" height="14" fill="#2E4C80" />
          <rect x="13" y="23" width="6" height="4" fill="#FFE8A3" />
          <rect x="8" y="24" width="3" height="11" fill="#3D62A1" />
          <rect x="21" y="24" width="3" height="11" fill="#3D62A1" />
          {/* Skirt / Legs */}
          <rect x="9" y="36" width="14" height="5" fill="#1F2D54" />
          <rect x="11" y="41" width="4" height="8" fill="#F6D0B1" />
          <rect x="17" y="41" width="4" height="8" fill="#F6D0B1" />
          <rect x="11" y="47" width="4" height="3" fill="#3B2B4B" />
          <rect x="17" y="47" width="4" height="3" fill="#3B2B4B" />
        </g>
        {/* Center: Rigged main character with bones */}
        <g transform="translate(60, 8)">
          <rect width="40" height="60" fill="#1E295A" />
          {/* Cape */}
          <rect x="11" y="26" width="18" height="24" fill="#7D2948" />
          {/* Head & Hair */}
          <rect x="13" y="10" width="14" height="12" fill="#E3B23C" />
          <rect x="14" y="14" width="12" height="9" fill="#F6D0B1" />
          <rect x="16" y="18" width="2" height="2" fill="#151D4D" />
          <rect x="22" y="18" width="2" height="2" fill="#151D4D" />
          <rect x="13" y="11" width="14" height="4" fill="#F6C95E" />
          {/* Torso Armor */}
          <rect x="13" y="24" width="14" height="15" fill="#395B94" />
          <rect x="17" y="25" width="6" height="6" fill="#FFE8A3" />
          {/* Arms + Sword */}
          <rect x="9" y="25" width="4" height="12" fill="#4A72B5" />
          <rect x="27" y="25" width="4" height="12" fill="#4A72B5" />
          <rect x="31" y="14" width="2" height="20" fill="#E2E8F0" />
          <rect x="29" y="29" width="6" height="2" fill="#FFE8A3" />
          {/* Legs */}
          <rect x="14" y="39" width="5" height="14" fill="#2A3A63" />
          <rect x="21" y="39" width="5" height="14" fill="#2A3A63" />
          {/* Bone overlay joints */}
          <g fill="#7FB77E">
            <rect x="19" y="18" width="2" height="2" />
            <rect x="19" y="25" width="2" height="2" />
            <rect x="19" y="38" width="2" height="2" />
            <rect x="10" y="26" width="2" height="2" />
            <rect x="28" y="26" width="2" height="2" />
            <rect x="15" y="46" width="2" height="2" />
            <rect x="22" y="46" width="2" height="2" />
          </g>
        </g>
        {/* Right card: Side/back silhouette + palette */}
        <g transform="translate(114, 14)">
          <rect width="32" height="54" fill="#1B2552" />
          <rect x="11" y="10" width="11" height="12" fill="#4B8BBE" />
          <rect x="12" y="15" width="8" height="7" fill="#F6D0B1" />
          <rect x="17" y="17" width="2" height="2" fill="#151D4D" />
          <rect x="11" y="23" width="10" height="15" fill="#3B5B78" />
          <rect x="12" y="38" width="8" height="11" fill="#23314A" />
          {/* Swatch bar */}
          <rect x="4" y="4" width="4" height="3" fill="#4B8BBE" />
          <rect x="9" y="4" width="4" height="3" fill="#F6D0B1" />
          <rect x="14" y="4" width="4" height="3" fill="#3B5B78" />
          <rect x="19" y="4" width="4" height="3" fill="#FFE8A3" />
          <rect x="24" y="4" width="4" height="3" fill="#7FB77E" />
        </g>
      </svg>
    );
  }

  if (tabId === "animation") {
    return (
      <svg
        viewBox="0 0 160 90"
        className="h-full w-full"
        shapeRendering="crispEdges"
        role="img"
        aria-label="Sprite animation walk cycle keyframes with onion skinning"
      >
        <rect width="160" height="90" fill="#10183B" />
        <rect x="0" y="64" width="160" height="26" fill="#0B112B" />
        {/* 4 animation frames */}
        {[0, 1, 2, 3].map((f) => {
          const x = 12 + f * 36;
          const bob = f % 2 === 0 ? 0 : -2;
          const legOffset = f === 0 ? 0 : f === 1 ? 3 : f === 2 ? 0 : -3;
          return (
            <g key={f} transform={`translate(${x}, 14)`}>
              <rect
                width="30"
                height="42"
                fill={f === 2 ? "#1F2E66" : "#16204A"}
                stroke={f === 2 ? "#FFE8A3" : "#2D3C7A"}
                strokeWidth="1"
              />
              {/* Character frame */}
              <g transform={`translate(7, ${8 + bob})`}>
                <rect x="3" y="0" width="10" height="9" fill="#E3B23C" />
                <rect x="4" y="4" width="8" height="6" fill="#F6D0B1" />
                <rect x="3" y="10" width="10" height="10" fill="#4A6FA5" />
                <rect
                  x={4 + legOffset}
                  y="20"
                  width="3"
                  height="7"
                  fill="#233058"
                />
                <rect
                  x={9 - legOffset}
                  y="20"
                  width="3"
                  height="7"
                  fill="#2F4075"
                />
              </g>
              <rect x="3" y="37" width="8" height="2" fill="#FFE8A3" opacity="0.7" />
            </g>
          );
        })}
        {/* Timeline track */}
        <rect x="12" y="72" width="136" height="4" fill="#222F63" />
        <rect x="84" y="70" width="30" height="8" fill="#FFE8A3" />
        <rect x="12" y="72" width="30" height="4" fill="#7FB77E" />
        <rect x="48" y="72" width="30" height="4" fill="#7FB77E" />
      </svg>
    );
  }

  if (tabId === "tilemaps") {
    return (
      <svg
        viewBox="0 0 160 90"
        className="h-full w-full"
        shapeRendering="crispEdges"
        role="img"
        aria-label="47-blob autotile dungeon map and collision grid preview"
      >
        <rect width="160" height="90" fill="#181B2C" />
        {/* Dungeon floor rooms */}
        <rect x="18" y="14" width="54" height="42" fill="#3B425E" />
        <rect x="72" y="28" width="24" height="14" fill="#3B425E" />
        <rect x="96" y="16" width="46" height="54" fill="#3B425E" />
        {/* Stone tile variation */}
        <g fill="#495273">
          <rect x="24" y="20" width="8" height="8" />
          <rect x="44" y="34" width="8" height="8" />
          <rect x="104" y="24" width="8" height="8" />
          <rect x="122" y="44" width="8" height="8" />
        </g>
        {/* Autotile walls with highlight top edges */}
        <g fill="#6B78A6">
          <rect x="14" y="10" width="62" height="4" />
          <rect x="92" y="12" width="54" height="4" />
          <rect x="14" y="56" width="62" height="4" />
          <rect x="92" y="70" width="54" height="4" />
          <rect x="14" y="10" width="4" height="50" />
          <rect x="142" y="12" width="4" height="62" />
        </g>
        {/* Props: chests & torches */}
        <rect x="30" y="24" width="8" height="6" fill="#C58B35" />
        <rect x="31" y="26" width="6" height="1" fill="#FFE8A3" />
        <rect x="116" y="32" width="6" height="8" fill="#7FB77E" />
        <rect x="52" y="15" width="3" height="3" fill="#FF9E44" />
        <rect x="120" y="17" width="3" height="3" fill="#FF9E44" />
        {/* Collision overlay corners */}
        <g fill="#E8756D" opacity="0.65">
          <rect x="14" y="10" width="4" height="4" />
          <rect x="72" y="10" width="4" height="4" />
          <rect x="92" y="12" width="4" height="4" />
          <rect x="142" y="12" width="4" height="4" />
        </g>
      </svg>
    );
  }

  if (tabId === "exports") {
    return (
      <svg
        viewBox="0 0 160 90"
        className="h-full w-full"
        shapeRendering="crispEdges"
        role="img"
        aria-label="Packed sprite sheet atlas and asset pack export preview"
      >
        <rect width="160" height="90" fill="#0E1535" />
        {/* Packed Atlas Grid */}
        <rect x="12" y="12" width="84" height="66" fill="#17224D" />
        <g stroke="#32468C" strokeWidth="1" fill="none">
          <rect x="14" y="14" width="24" height="24" />
          <rect x="40" y="14" width="24" height="24" />
          <rect x="66" y="14" width="24" height="24" />
          <rect x="14" y="40" width="24" height="24" />
          <rect x="40" y="40" width="24" height="24" />
          <rect x="66" y="40" width="24" height="24" />
        </g>
        {/* Icons inside atlas cells */}
        <rect x="21" y="19" width="10" height="14" fill="#FFE8A3" />
        <rect x="47" y="19" width="10" height="14" fill="#7FB77E" />
        <rect x="73" y="21" width="10" height="10" fill="#7FC8D8" />
        <rect x="20" y="46" width="12" height="12" fill="#E8756D" />
        <rect x="46" y="46" width="12" height="12" fill="#C792EA" />
        <rect x="72" y="46" width="12" height="12" fill="#F6C95E" />
        {/* JSON metadata panel */}
        <rect x="104" y="12" width="44" height="66" fill="#141E44" />
        <rect x="110" y="18" width="22" height="3" fill="#FFE8A3" />
        <rect x="110" y="25" width="32" height="2" fill="#7FC8D8" />
        <rect x="114" y="30" width="24" height="2" fill="#A3B3D6" />
        <rect x="114" y="35" width="28" height="2" fill="#A3B3D6" />
        <rect x="110" y="43" width="20" height="3" fill="#7FB77E" />
        <rect x="114" y="49" width="26" height="2" fill="#A3B3D6" />
        <rect x="114" y="54" width="22" height="2" fill="#A3B3D6" />
        <rect x="110" y="63" width="30" height="8" fill="#FFE8A3" />
      </svg>
    );
  }

  // Default: environments / forest-clearing
  return (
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
  );
}

function PixelStudioShowcase({ onOpenPixelStudio }) {
  const { dict, pagePath } = useI18n();
  const ps = dict.pixel_studio;
  const tabs = ps.tabs || [];
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id || "characters");
  const activeTab = tabs.find((item) => item.id === activeTabId) || tabs[0];
  const workspaces = ps.workspaces || [];
  const features = ps.features || [];
  const stats = ps.stats || [];
  const exportsList = ps.exports_list || [];

  return (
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

      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 space-y-14">
        {/* Heading */}
        <div className="text-center max-w-3xl mx-auto space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#FFE8A3]/25 bg-[#FFE8A3]/10 px-4 py-1.5 font-mono text-[11px] uppercase tracking-widest text-[#FFE8A3] font-bold">
            <span>▦</span>
            <span>{ps.badge}</span>
          </div>
          <h2
            id="pixel-studio-heading"
            className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#FFFCF3] leading-[1.15]"
          >
            {ps.title}
            <span className="block text-[#FFE8A3] mt-1">
              {ps.title_highlight}
            </span>
          </h2>
          <p className="text-sm sm:text-base text-[#FFFCF3]/80 leading-relaxed">
            {ps.subtitle}
          </p>
        </div>

        {/* Interactive Workspace Explorer */}
        <div className="rounded-3xl border border-white/15 bg-[#0C1336]/90 p-5 sm:p-8 shadow-2xl shadow-black/40 space-y-7">
          {/* Explorer Tabs */}
          <div
            role="tablist"
            aria-label={ps.workspaces_title}
            className="flex flex-wrap gap-2 border-b border-white/10 pb-4"
          >
            {tabs.map((tab) => {
              const isSelected = tab.id === activeTab?.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTabId(tab.id)}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[#FFE8A3] text-[#151D4D] shadow-md"
                      : "bg-white/5 text-white/75 border border-white/10 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab && (
            <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-8 lg:gap-12 items-center">
              {/* Visual Studio Window */}
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="absolute -inset-4 rounded-[2rem] bg-[#FFE8A3]/10 blur-2xl"
                />
                <div className="relative rounded-2xl border border-white/15 bg-[#0A102E] shadow-2xl overflow-hidden">
                  <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#E8756D]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#E3C565]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#7FB77E]" />
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-white/65">
                      <span className="text-[#FFE8A3]">{activeTab.icon}</span>{" "}
                      {ps.preview_title}
                    </div>
                    <div className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/55">
                      {ps.preview_seed}
                    </div>
                  </div>

                  <div className="flex gap-1 overflow-x-auto border-b border-white/10 bg-white/[0.03] px-2 py-2">
                    {workspaces.map((ws, idx) => (
                      <span
                        key={ws.name}
                        className={`shrink-0 rounded-md px-2 py-1 text-[9px] font-semibold ${
                          (activeTab.id === "characters" && idx === 3) ||
                          (activeTab.id === "environments" && idx === 1) ||
                          (activeTab.id === "animation" && idx === 4) ||
                          (activeTab.id === "tilemaps" && idx === 5) ||
                          (activeTab.id === "exports" && idx === 10)
                            ? "bg-[#FFE8A3] text-[#151D4D]"
                            : idx > 5
                              ? "hidden text-white/45 sm:inline"
                              : "text-white/55"
                        }`}
                      >
                        {ws.name}
                      </span>
                    ))}
                  </div>

                  <div className="relative aspect-[16/9] overflow-hidden bg-[#0E1535]">
                    <PixelPreviewScene tabId={activeTab.id} />
                    <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md border border-white/20 bg-[#0A102E]/85 px-2.5 py-1 font-mono text-[10px] text-white/80 backdrop-blur-sm">
                        {activeTab.preview_caption}
                      </span>
                      <span className="flex items-center gap-1.5 rounded-md border border-[#FFE8A3]/30 bg-[#0A102E]/85 px-2.5 py-1 font-mono text-[10px] text-[#FFE8A3] backdrop-blur-sm">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#7FB77E]" />{" "}
                        {activeTab.preview_tag}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3 font-mono text-[10px] text-white/55">
                    <span>{activeTab.badge}</span>
                    <span className="hidden sm:inline">
                      {ps.preview_footer_right}
                    </span>
                  </div>
                </div>
              </div>

              {/* Active Tab Detailed Explanation */}
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#FFE8A3]/30 bg-[#FFE8A3]/10 px-3 py-1 font-mono text-[11px] font-semibold text-[#FFE8A3]">
                  <span>{activeTab.icon}</span>
                  <span>{activeTab.badge}</span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-bold text-[#FFFCF3] leading-snug">
                  {activeTab.title}
                </h3>
                <p className="text-sm sm:text-base text-[#FFFCF3]/80 leading-relaxed">
                  {activeTab.desc}
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  {(activeTab.chips || []).map((chip) => (
                    <span
                      key={chip}
                      className="rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 font-mono text-xs text-[#FFE8A3]"
                    >
                      ✓ {chip}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <a
                    href={pagePath("pixel")}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenPixelStudio();
                    }}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FFE8A3] via-[#FCE38A] to-[#E3C565] px-6 py-3.5 text-sm font-bold text-[#151D4D] shadow-lg shadow-black/25 hover:shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    <span>▦</span> {ps.open_btn}
                    <span aria-hidden="true">→</span>
                  </a>
                  <span className="font-mono text-[11px] text-[#FFFCF3]/60">
                    {ps.no_account_note}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 4 Core Pixel Studio Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="group flex gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6 hover:border-[#FFE8A3]/30 hover:bg-white/[0.07] transition-all"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFE8A3] text-lg font-bold text-[#151D4D] shadow-md group-hover:scale-105 transition-transform">
                {feature.icon}
              </div>
              <div>
                <h3 className="text-base font-bold text-[#FFFCF3]">
                  {feature.title}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-[#FFFCF3]/75 leading-relaxed">
                  {feature.body}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* All 11 Workspaces Breakdown Grid */}
        <div className="space-y-6">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h3 className="text-2xl sm:text-3xl font-bold text-[#FFFCF3]">
              {ps.workspaces_title}
            </h3>
            <p className="text-xs sm:text-sm text-[#FFFCF3]/70">
              {ps.workspaces_subtitle}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {workspaces.map((ws) => (
              <div
                key={ws.name}
                className="rounded-xl border border-white/10 bg-white/[0.04] p-4 hover:border-[#FFE8A3]/35 hover:bg-white/[0.07] transition-all space-y-1.5"
              >
                <div className="flex items-center gap-2 font-bold text-sm text-[#FFE8A3]">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFE8A3]/15 text-xs">
                    {ws.icon}
                  </span>
                  <span>{ws.name}</span>
                </div>
                <p className="text-xs text-[#FFFCF3]/70 leading-relaxed">
                  {ws.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Supported Exports + Stats Bar */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="font-mono text-xs uppercase tracking-wider text-[#FFE8A3] font-bold shrink-0">
              {ps.exports_title}
            </div>
            <div className="flex flex-wrap gap-2">
              {exportsList.map((fmt) => (
                <span
                  key={fmt}
                  className="rounded-md border border-white/15 bg-[#0A102E]/70 px-2.5 py-1 font-mono text-[11px] text-white/85"
                >
                  {fmt}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="bg-[#151D4D] px-4 py-5 text-center"
              >
                <div className="text-2xl sm:text-3xl font-extrabold text-[#FFE8A3]">
                  {stat.value}
                </div>
                <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[#FFFCF3]/65">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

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
  const { lang, dict, t, setLang, pagePath } = useI18n();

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

  const activeSlide = SLIDE_IMAGES[currentSlideIndex] || SLIDE_IMAGES[0];
  const mountedSlideIndexes = new Set([currentSlideIndex, previousSlideIndex]);

  const [dailyOverrides, setDailyOverrides] = useState({});
  const [weeklyOverrides, setWeeklyOverrides] = useState({});

  const demoTasks = (dict.daily_tasks?.items || []).map((text, idx) => {
    const id = `d${idx + 1}`;
    return {
      id,
      text,
      done: dailyOverrides[id] !== undefined ? dailyOverrides[id] : idx < 3,
    };
  });

  const demoWeekly = (dict.weekly_items || []).map((text, idx) => {
    const id = `dw${idx + 1}`;
    return {
      id,
      text,
      done: weeklyOverrides[id] !== undefined ? weeklyOverrides[id] : idx === 0,
    };
  });

  const getImageUrl = useCallback(
    (name) => {
      if (!name) return "";
      return `${resolvedBackendUrl}/source-images/${encodeURIComponent(name)}`;
    },
    [resolvedBackendUrl],
  );

  const handleImageError = useCallback((e, name) => {
    if (typeof window === "undefined") return;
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

  useEffect(() => {
    const next = SLIDE_IMAGES[(currentSlideIndex + 1) % SLIDE_IMAGES.length];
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
    const next = (index + SLIDE_IMAGES.length) % SLIDE_IMAGES.length;
    if (next === currentSlideIndex) return;
    setPreviousSlideIndex(currentSlideIndex);
    setCurrentSlideIndex(next);
  };

  const advanceSlide = useCallback(() => {
    setPreviousSlideIndex(currentSlideIndex);
    setCurrentSlideIndex((current) => (current + 1) % SLIDE_IMAGES.length);
  }, [currentSlideIndex]);

  const nextSlide = () => goToSlide(currentSlideIndex + 1);
  const prevSlide = () => goToSlide(currentSlideIndex - 1);

  const toggleDemoTask = (id) => {
    const current = demoTasks.find((item) => item.id === id)?.done ?? false;
    setDailyOverrides((prev) => ({ ...prev, [id]: !current }));
  };

  const toggleDemoWeekly = (id) => {
    const current = demoWeekly.find((item) => item.id === id)?.done ?? false;
    setWeeklyOverrides((prev) => ({ ...prev, [id]: !current }));
  };

  const showcaseCards = (dict.showcase?.cards || []).map((card, idx) => ({
    ...card,
    ...SHOWCASE_META[idx],
  }));

  const presets = (dict.presets?.items || []).map((preset, idx) => ({
    id: PRESET_META[idx]?.id || `preset_${idx}`,
    image: PRESET_META[idx]?.image || SHOWCASE_META[0].file,
    title: preset.title,
    desc: preset.desc,
    daily: (preset.daily || []).map((text, j) => ({
      id: `p_${idx}_d_${j}`,
      text,
      done: false,
    })),
    weekly: (preset.weekly || []).map((text, j) => ({
      id: `p_${idx}_w_${j}`,
      text,
      done: false,
    })),
    notes: preset.notes,
  }));

  const faqItems = dict.faq?.items || [];

  const featureCards = [
    { icon: "✓", ...dict.features?.feature1 },
    { icon: "🎨", ...dict.features?.feature2 },
    { icon: "⚡", ...dict.features?.feature3 },
    { icon: "▦", ...dict.features?.feature4 },
    { icon: "♧", ...dict.features?.feature5 },
    { icon: "▶", ...dict.features?.feature6 },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-[#FDE7CE] text-[#151D4D] selection:bg-[#151D4D] selection:text-[#FFFCF3]">
      {/* ─── NAVIGATION BAR ─── */}
      <header className="sticky top-0 z-40 bg-[#FFFCF3]/90 backdrop-blur-md border-b border-black/15 transition-all">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-3">
          {/* Logo */}
          <a
            href={pagePath("landing")}
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="flex items-center gap-3 cursor-pointer shrink-0"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#151D4D] to-[#2B3B99] flex items-center justify-center text-[#FFE8A3] shadow-md shadow-black/10">
              <span className="text-xl">✦</span>
            </div>
            <div>
              <div className="font-body text-lg sm:text-xl font-bold tracking-tight text-[#151D4D]">
                GenshinWall<span className="text-[#C58B35]">Craft</span>
              </div>
              <div className="font-body text-[10px] text-[#151D4D]/60 tracking-wider uppercase hidden sm:block">
                {t("brand.subtitle")}
              </div>
            </div>
          </a>

          {/* Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
            <a
              href="#features"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              {t("nav.features")}
            </a>
            <a
              href="#pixel-studio"
              className="text-[#687D51] hover:text-[#151D4D] transition-colors font-semibold"
            >
              {t("nav.pixel_studio")}
            </a>
            <a
              href="#showcase"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              {t("nav.wallpapers")}
            </a>
            <a
              href="#presets"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              {t("nav.presets")}
            </a>
            <a
              href="#how-it-works"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              {t("nav.how_it_works")}
            </a>
            <a
              href="#faq"
              className="text-[#151D4D]/80 hover:text-[#151D4D] transition-colors"
            >
              {t("nav.faq")}
            </a>
          </nav>

          {/* Language, Auth & CTA */}
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher compact />

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#151D4D] bg-[#151D4D]/10 px-2.5 py-1 rounded-full font-medium hidden sm:inline-block">
                  {t("auth.logged_in")}
                </span>
                <button
                  onClick={onLogout}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-black/5 hover:bg-black/10 transition-all cursor-pointer"
                >
                  {t("auth.logout")}
                </button>
              </div>
            ) : (
              <button
                onClick={onLoginClick}
                className="px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#151D4D]/10 text-[#151D4D] hover:bg-[#151D4D]/15 transition-all cursor-pointer"
              >
                {t("auth.sign_in")}
              </button>
            )}

            <button
              onClick={() => onGetStarted()}
              id="nav-get-started-btn"
              className="flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#151D4D] to-[#0A102E] text-[#FFFCF3] text-xs sm:text-sm font-semibold shadow-md shadow-[#151D4D]/25 hover:shadow-lg hover:-translate-y-0.5 transition-all cursor-pointer"
            >
              <span>{t("get_started")}</span>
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
        <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0">
          {SLIDE_IMAGES.map((slide, idx) => {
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

          <div className="absolute inset-0 bg-gradient-to-b from-[#070B1F]/80 via-[#0D1438]/65 to-[#FDE7CE]" />
        </div>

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
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold tracking-wide text-[#FFE8A3] shadow-md">
              <span className="text-[#FFE8A3]">✦</span>
              <span>{t("hero.badge")}</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#FFFCF3] leading-[1.15] drop-shadow-lg">
              {t("headline.turn_your_daily_routine")}{" "}
              <span className="relative inline-block text-[#FFE8A3] drop-shadow-md">
                {t("headline.aesthetic_4k_wallpapers")}
                <span className="absolute left-0 bottom-1 w-full h-1 bg-[#FFE8A3]/40 rounded-full" />
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#FFFCF3]/90 leading-relaxed max-w-2xl mx-auto font-medium drop-shadow">
              {t("subheading.overlay_daily_commissions")}{" "}
              {t("subheading.stay_organized")}
            </p>

            <div className="text-xs font-mono text-white/85 drop-shadow flex items-center justify-center gap-2">
              <span className="text-[#FFE8A3]">✦</span>
              <span className="font-semibold text-[#FFE8A3]">
                {activeSlide.region}:
              </span>
              <span className="text-white/90 max-w-[320px] truncate">
                {activeSlide.title}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <a
                href={pagePath("generator")}
                onClick={(e) => {
                  e.preventDefault();
                  onGetStarted({ image_id: activeSlide.name });
                }}
                id="hero-get-started-btn"
                className="flex items-center gap-2.5 px-7 py-4 rounded-xl bg-gradient-to-r from-[#FFE8A3] via-[#FCE38A] to-[#E3C565] text-[#151D4D] text-base font-bold shadow-xl shadow-black/30 hover:shadow-2xl hover:-translate-y-1 active:translate-y-0 transition-all group cursor-pointer"
              >
                <span>{t("btn.launch_generator_free")}</span>
                <span className="text-[#151D4D] group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </a>

              <a
                href={pagePath("pixel")}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenPixelStudio();
                }}
                id="hero-pixel-studio-btn"
                className="flex items-center gap-2 px-6 py-4 rounded-xl bg-[#E3E9D7] border border-[#AFBC96] text-[#3B5037] text-base font-bold hover:bg-[#D6E1C7] hover:-translate-y-0.5 transition-all shadow-lg cursor-pointer"
              >
                <span>▦</span> <span>{t("btn.create_pixel_art")}</span>
              </a>

              <a
                href="#showcase"
                className="flex items-center gap-2 px-6 py-4 rounded-xl bg-white/15 backdrop-blur-md border border-white/30 text-[#FFFCF3] text-base font-semibold hover:bg-white/25 transition-all shadow-md"
              >
                <span>{t("btn.explore_wallpapers")}</span>
                <span className="text-sm">↓</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-y-2 gap-x-6 pt-4 text-xs font-bold text-white/95 drop-shadow-md">
              <span className="flex items-center gap-1.5">
                <span className="text-emerald-400 font-extrabold">✓</span>{" "}
                {t("trust.100_free_forever")}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-emerald-400 font-extrabold">✓</span>{" "}
                {t("trust.50_official_4k_artworks")}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-emerald-400 font-extrabold">✓</span>{" "}
                {t("trust.pixel_workspaces")}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-emerald-400 font-extrabold">✓</span>{" "}
                {t("trust.instant_anonymous")}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-emerald-400 font-extrabold">✓</span>{" "}
                {t("trust.multi_monitor")}
              </span>
            </div>
          </div>

          {/* ─── INTERACTIVE LIVE WALLPAPER SIMULATOR ─── */}
          <div
            className="mt-14 max-w-5xl mx-auto"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFCF3] border border-black/15 rounded-t-2xl p-3 px-5">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-red-400" />
                <span className="w-3 h-3 rounded-full bg-amber-400" />
                <span className="w-3 h-3 rounded-full bg-emerald-400" />
                <span className="text-xs font-mono font-semibold text-[#151D4D]/70 ml-2 hidden sm:inline">
                  {t("interactive_live_simulator")}
                </span>
                <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#151D4D]/5 border border-[#151D4D]/10 text-[11px] font-mono text-[#151D4D]/80">
                  <span className="text-[#C58B35]">✦</span>
                  <span className="max-w-[220px] truncate font-semibold">
                    {activeSlide.region}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto py-1">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  title={
                    isPlaying
                      ? t("play_pause.pause_title")
                      : t("play_pause.play_title")
                  }
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg font-semibold bg-[#151D4D]/10 hover:bg-[#151D4D]/20 text-[#151D4D] transition-all shrink-0 cursor-pointer"
                >
                  <span className="text-[10px]">
                    {isPlaying ? "⏸" : "▶"}
                  </span>
                  <span className="text-[11px] font-mono hidden sm:inline">
                    {isPlaying ? t("play_pause.pause") : t("play_pause.play")}
                  </span>
                </button>

                <div className="flex items-center gap-1.5">
                  {SLIDE_IMAGES.map((slide, idx) => (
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

            <div className="w-full bg-[#151D4D]/10 h-1 overflow-hidden">
              <div
                key={`slide-progress-${currentSlideIndex}`}
                aria-hidden="true"
                className="gwg-slide-progress h-full w-full bg-[#C58B35]"
                style={{
                  animationDuration: `${SLIDE_DURATION}ms`,
                  animationPlayState:
                    isPlaying && !isHovered ? "running" : "paused",
                }}
                onAnimationEnd={advanceSlide}
              />
            </div>

            <div
              className={`relative border-x border-b border-black/20 rounded-b-2xl overflow-hidden shadow-2xl p-4 sm:p-8 min-h-[480px] flex flex-col justify-between ${activeSlide.bgClass} transition-colors duration-700 group`}
            >
              {SLIDE_IMAGES.map((slide, idx) => {
                if (!mountedSlideIndexes.has(idx)) return null;
                const meta = landingManifest[slide.name];
                return (
                  <div
                    key={`mockup-slide-${slide.id}`}
                    className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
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
                      className="w-full h-full object-cover object-center transform transition-transform duration-1000 group-hover:scale-105"
                      sizes="100vw"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/50 pointer-events-none" />
                  </div>
                );
              })}

              <button
                type="button"
                onClick={prevSlide}
                aria-label={t("mockup.prev_slide")}
                className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-md border border-white/20 transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-xl hover:scale-110 cursor-pointer text-xl select-none"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label={t("mockup.next_slide")}
                className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-md border border-white/20 transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-xl hover:scale-110 cursor-pointer text-xl select-none"
              >
                ›
              </button>

              <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-5 max-w-3xl">
                <div className="bg-[#FFFCF3]/95 backdrop-blur-md border border-black/15 rounded-xl p-5 shadow-lg space-y-3">
                  <div className="flex items-center justify-between pb-1 border-b border-black/10">
                    <div className="font-mono text-xs uppercase tracking-wider text-[#151D4D] font-bold flex items-center gap-1.5">
                      <span className="text-[#C58B35]">✦</span>{" "}
                      {t("daily_tasks.title")}
                    </div>
                    <span className="text-[11px] font-mono font-bold bg-[#151D4D]/10 text-[#151D4D] px-2 py-0.5 rounded">
                      {demoTasks.filter((task) => task.done).length}/
                      {demoTasks.length}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {demoTasks.map((task) => (
                      <div
                        key={task.id}
                        onClick={() => toggleDemoTask(task.id)}
                        className="flex items-center gap-2.5 p-2 rounded-lg bg-[#FDE7CE]/40 hover:bg-[#FDE7CE]/80 cursor-pointer transition-all border border-transparent hover:border-black/10 select-none"
                      >
                        <div
                          className={`w-4 h-4 rounded flex items-center justify-center transition-all shrink-0 ${
                            task.done
                              ? "bg-[#151D4D] text-white"
                              : "border border-[#151D4D]/40"
                          }`}
                        >
                          {task.done && <span className="text-[10px]">✓</span>}
                        </div>
                        <span
                          className={`text-xs text-[#151D4D] ${
                            task.done
                              ? "line-through text-[#151D4D]/50 font-normal"
                              : "font-semibold"
                          }`}
                        >
                          {task.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="bg-[#FFFCF3]/95 backdrop-blur-md border border-black/15 rounded-xl p-5 shadow-lg space-y-3">
                    <div className="flex items-center justify-between pb-1 border-b border-black/10">
                      <div className="font-mono text-xs uppercase tracking-wider text-[#151D4D] font-bold flex items-center gap-1.5">
                        <span className="text-[#C58B35]">✦</span>{" "}
                        {t("weekly_bosses")}
                      </div>
                      <span className="text-[11px] font-mono font-bold bg-[#151D4D]/10 text-[#151D4D] px-2 py-0.5 rounded">
                        {demoWeekly.filter((task) => task.done).length}/
                        {demoWeekly.length}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {demoWeekly.map((task) => (
                        <div
                          key={task.id}
                          onClick={() => toggleDemoWeekly(task.id)}
                          className="flex items-center gap-2.5 p-2 rounded-lg bg-[#FDE7CE]/40 hover:bg-[#FDE7CE]/80 cursor-pointer transition-all border border-transparent hover:border-black/10 select-none"
                        >
                          <div
                            className={`w-4 h-4 rounded flex items-center justify-center transition-all shrink-0 ${
                              task.done
                                ? "bg-[#151D4D] text-white"
                                : "border border-[#151D4D]/40"
                            }`}
                          >
                            {task.done && (
                              <span className="text-[10px]">✓</span>
                            )}
                          </div>
                          <span
                            className={`text-xs text-[#151D4D] ${
                              task.done
                                ? "line-through text-[#151D4D]/50 font-normal"
                                : "font-semibold"
                            }`}
                          >
                            {task.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-[#FFFCF3]/90 backdrop-blur-md border border-black/15 rounded-xl p-3.5 text-xs text-[#151D4D] space-y-1">
                    <div className="font-mono text-[10px] uppercase font-bold text-[#151D4D]/60">
                      {t("notes_callout.title")}
                    </div>
                    <p className="font-medium text-[#151D4D]/90">
                      {t("notes_callout.subtitle")}
                      <br />
                      {t("notes_callout.pity")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="relative z-10 mt-6 pt-4 border-t border-white/20 flex flex-wrap items-center justify-between gap-4 text-white">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 bg-black/40 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-white/15">
                    {SLIDE_IMAGES.map((slide, idx) => (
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
                      const nextRandom = Math.floor(
                        Math.random() * SLIDE_IMAGES.length,
                      );
                      goToSlide(nextRandom);
                    }}
                    title={t("quick_launch.random_background")}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/40 hover:bg-black/60 text-white text-xs font-semibold backdrop-blur-md border border-white/20 transition-all cursor-pointer"
                  >
                    <span>🎲</span>
                    <span className="hidden sm:inline">
                      {t("quick_launch.shuffle")}
                    </span>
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
                    <span>{t("quick_launch.edit_studio")}</span>
                    <span className="group-hover/btn:translate-x-0.5 transition-transform">
                      →
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── CORE FEATURES SECTION (DUAL SUITE OVERVIEW) ─── */}
      <section
        id="features"
        className="py-20 bg-[#FFFCF3] border-y border-black/15"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-4 mb-16">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              {t("features.section")}
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              {t("features.description")}
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              {t("features.subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featureCards.map((card, idx) => (
              <div
                key={idx}
                className="bg-[#FDE7CE]/40 border border-black/15 rounded-2xl p-7 space-y-4 hover:shadow-lg hover:-translate-y-1 transition-all"
              >
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl shadow-md ${
                    idx >= 3
                      ? "bg-[#3B5037] text-[#E3E9D7]"
                      : "bg-[#151D4D] text-[#FFE8A3]"
                  }`}
                >
                  {card.icon}
                </div>
                <h3 className="text-lg font-bold text-[#151D4D]">
                  {card.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#151D4D]/80 leading-relaxed">
                  {card.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── DETAILED PIXEL STUDIO SHOWCASE ─── */}
      <PixelStudioShowcase onOpenPixelStudio={onOpenPixelStudio} />

      {/* ─── WALLPAPER SHOWCASE & PRESET GALLERY ─── */}
      <section id="showcase" className="py-20 bg-[#FDE7CE]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-4 mb-16">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              {t("showcase.eyebrow")}
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              {t("showcase.title")}
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              {t("showcase.subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {showcaseCards.map((card) => (
              <div
                key={card.file}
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
                  <div className="absolute inset-0 bg-black/40 group-hover:bg-black/25 transition-colors" />
                  <div className="relative z-10 flex justify-between items-start">
                    <span className="text-[10px] font-mono uppercase px-2.5 py-1 rounded bg-black/50 text-white font-bold backdrop-blur-sm">
                      {card.region}
                    </span>
                    <span className="text-xs text-[#FFE8A3] font-mono font-bold drop-shadow">
                      {t("showcase.uhd_badge")}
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
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#151D4D]/10 hover:bg-[#151D4D] text-[#151D4D] hover:text-[#FFFCF3] font-semibold text-xs transition-all cursor-pointer"
                  >
                    <span>{t("showcase.use_artwork_btn")}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── QUICK STARTER ARCHETYPES / PRESETS ─── */}
      <section
        id="presets"
        className="py-20 bg-[#FFFCF3] border-y border-black/15"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-4 mb-16">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              {t("presets.eyebrow")}
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              {t("presets.title")}
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              {t("presets.subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {presets.map((preset) => (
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
                      {t("presets.sample_daily")}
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
                      {t("presets.weekly_bosses")}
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
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#151D4D] text-[#FFFCF3] font-bold text-xs shadow-md hover:bg-[#25327A] transition-all cursor-pointer"
                >
                  <span>{t("presets.use_template_btn")}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── HOW BOTH STUDIOS WORK ─── */}
      <section id="how-it-works" className="py-20 bg-[#FDE7CE]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-4">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              {t("how_it_works.eyebrow")}
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              {t("how_it_works.title")}
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              {t("how_it_works.subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Wallpaper Generator Steps */}
            <div className="bg-[#FFFCF3] border border-black/15 rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-black/10">
                <h3 className="text-lg font-bold text-[#151D4D] flex items-center gap-2">
                  <span className="text-[#C58B35]">✦</span>
                  <span>{t("how_it_works.wallpaper_title")}</span>
                </h3>
                <button
                  onClick={() => onGetStarted()}
                  className="text-xs font-semibold text-[#151D4D] underline hover:text-[#C58B35] cursor-pointer"
                >
                  {t("get_started")} →
                </button>
              </div>

              <div className="space-y-5">
                {(dict.how_it_works?.wallpaper_steps || []).map((step, idx) => (
                  <div key={idx} className="flex gap-4">
                    <div className="text-2xl font-mono font-bold text-[#C58B35]/60 shrink-0">
                      0{idx + 1}
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-[#151D4D]">
                        {step.title}
                      </h4>
                      <p className="text-xs sm:text-sm text-[#151D4D]/75 leading-relaxed mt-1">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pixel Studio Steps */}
            <div className="bg-[#151D4D] text-[#FFFCF3] border border-[#151D4D] rounded-2xl p-6 sm:p-8 space-y-6 shadow-md">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/15">
                <h3 className="text-lg font-bold text-[#FFFCF3] flex items-center gap-2">
                  <span className="text-[#FFE8A3]">▦</span>
                  <span>{t("how_it_works.pixel_title")}</span>
                </h3>
                <button
                  onClick={onOpenPixelStudio}
                  className="text-xs font-semibold text-[#FFE8A3] underline hover:text-white cursor-pointer"
                >
                  {t("pixel_studio.open_btn")} →
                </button>
              </div>

              <div className="space-y-5">
                {(dict.how_it_works?.pixel_steps || []).map((step, idx) => (
                  <div key={idx} className="flex gap-4">
                    <div className="text-2xl font-mono font-bold text-[#FFE8A3]/60 shrink-0">
                      0{idx + 1}
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-[#FFFCF3]">
                        {step.title}
                      </h4>
                      <p className="text-xs sm:text-sm text-[#FFFCF3]/75 leading-relaxed mt-1">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── FREQUENTLY ASKED QUESTIONS (SEO ACCORDION) ─── */}
      <section
        id="faq"
        className="py-20 bg-[#FFFCF3] border-t border-black/15"
      >
        <div className="max-w-4xl mx-auto px-5 sm:px-8">
          <div className="text-center space-y-4 mb-16">
            <div className="font-mono text-xs uppercase tracking-widest text-[#C58B35] font-bold">
              {t("faq.eyebrow")}
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#151D4D]">
              {t("faq.title")}
            </h2>
            <p className="text-sm sm:text-base text-[#151D4D]/75">
              {t("faq.subtitle")}
            </p>
          </div>

          <div className="space-y-4">
            {faqItems.map((faq, idx) => (
              <div
                key={faq.question}
                className="bg-[#FDE7CE]/30 border border-black/15 rounded-xl overflow-hidden transition-all"
              >
                <button
                  onClick={() => setActiveFaq(activeFaq === idx ? -1 : idx)}
                  className="w-full flex items-center justify-between p-5 text-left font-bold text-sm sm:text-base text-[#151D4D] hover:bg-[#FDE7CE]/60 transition-colors cursor-pointer"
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
        <div className="absolute top-8 left-12 text-[#FFE8A3]/30 text-3xl select-none">
          ✦
        </div>
        <div className="absolute bottom-8 right-16 text-[#FFE8A3]/30 text-3xl select-none">
          ✧
        </div>

        <div className="max-w-4xl mx-auto px-5 sm:px-8 text-center space-y-8 relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-[#FFE8A3]">
            <span>✦</span>
            <span>{t("cta.badge")}</span>
          </div>

          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
            {t("cta.title")}
          </h2>

          <p className="text-sm sm:text-base text-white/80 max-w-xl mx-auto leading-relaxed">
            {t("cta.subtitle")}
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
            <a
              href={pagePath("generator")}
              onClick={(e) => {
                e.preventDefault();
                onGetStarted();
              }}
              id="cta-get-started-btn"
              className="px-8 py-4 rounded-xl bg-[#FFE8A3] text-[#151D4D] text-base font-bold shadow-2xl hover:bg-white hover:scale-105 active:scale-100 transition-all inline-flex items-center gap-3 cursor-pointer"
            >
              <span>{t("cta.primary_btn")}</span>
            </a>

            <a
              href={pagePath("pixel")}
              onClick={(e) => {
                e.preventDefault();
                onOpenPixelStudio();
              }}
              className="px-8 py-4 rounded-xl bg-white/10 border border-white/25 text-white text-base font-bold hover:bg-white/20 transition-all inline-flex items-center gap-3 cursor-pointer"
            >
              <span>▦</span>
              <span>{t("cta.secondary_btn")}</span>
            </a>
          </div>
        </div>
      </section>

      {/* ─── FOOTER & SEO LINKS ─── */}
      <footer className="bg-[#0A102E] text-white/70 py-14 border-t border-white/10 text-xs">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
            {/* Col 1 */}
            <div className="space-y-3 md:col-span-1">
              <div className="flex items-center gap-2.5 text-white font-body text-base font-bold">
                <span className="text-[#FFE8A3]">✦</span>
                <span>GenshinWallCraft</span>
              </div>
              <p className="text-xs text-white/60 max-w-sm leading-relaxed">
                {t("footer.desc")}
              </p>
              <div className="text-[11px] text-white/40 pt-2">
                {t("footer.copyright", { year: new Date().getFullYear() })}
              </div>
            </div>

            {/* Col 2 */}
            <div className="space-y-3">
              <div className="text-white font-semibold font-mono text-xs uppercase tracking-wider">
                {t("footer.quick_nav")}
              </div>
              <ul className="space-y-2 text-white/70">
                <li>
                  <a
                    href="#features"
                    className="hover:text-white transition-colors"
                  >
                    {t("nav.features")}
                  </a>
                </li>
                <li>
                  <a
                    href="#pixel-studio"
                    className="hover:text-white transition-colors"
                  >
                    {t("nav.pixel_studio")}
                  </a>
                </li>
                <li>
                  <a
                    href="#showcase"
                    className="hover:text-white transition-colors"
                  >
                    {t("nav.wallpapers")}
                  </a>
                </li>
                <li>
                  <a
                    href="#presets"
                    className="hover:text-white transition-colors"
                  >
                    {t("nav.presets")}
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    className="hover:text-white transition-colors"
                  >
                    {t("nav.how_it_works")}
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-white transition-colors">
                    {t("nav.faq")}
                  </a>
                </li>
              </ul>
            </div>

            {/* Col 3 */}
            <div className="space-y-3">
              <div className="text-white font-semibold font-mono text-xs uppercase tracking-wider">
                {t("footer.creative_studios")}
              </div>
              <ul className="space-y-2 text-white/70">
                <li>
                  <a
                    href={pagePath("generator")}
                    onClick={(e) => {
                      e.preventDefault();
                      onGetStarted();
                    }}
                    className="hover:text-white transition-colors text-left"
                  >
                    {t("footer.open_generator")}
                  </a>
                </li>
                <li>
                  <a
                    href={pagePath("pixel")}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenPixelStudio();
                    }}
                    className="hover:text-white transition-colors text-left"
                  >
                    {t("footer.open_pixel")}
                  </a>
                </li>
                <li>
                  <button
                    onClick={onLoginClick}
                    className="hover:text-white transition-colors text-left cursor-pointer"
                  >
                    {t("footer.sign_in_register")}
                  </button>
                </li>
                <li>
                  <span className="text-white/40">
                    {t("footer.resolutions_note")}
                  </span>
                </li>
              </ul>
            </div>

            {/* Col 4: Languages (crawlable links for SEO indexability) */}
            <div className="space-y-3">
              <div className="text-white font-semibold font-mono text-xs uppercase tracking-wider">
                {t("footer.languages_title")}
              </div>
              <ul className="space-y-2 text-white/70">
                {LANG_CODES.map((code) => {
                  const meta = LANG_META[code];
                  return (
                    <li key={code}>
                      <a
                        href={pagePath("landing", code)}
                        hrefLang={meta.hreflang}
                        onClick={(e) => {
                          e.preventDefault();
                          setLang(code);
                        }}
                        className={`hover:text-white transition-colors ${
                          lang === code ? "text-[#FFE8A3] font-semibold" : ""
                        }`}
                      >
                        {meta.label}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Col 5 */}
            <div className="space-y-3">
              <div className="text-white font-semibold font-mono text-xs uppercase tracking-wider">
                {t("footer.legal_policies")}
              </div>
              <ul className="space-y-2 text-white/70">
                <li>
                  <a
                    href={pagePath("privacy")}
                    onClick={(e) => {
                      e.preventDefault();
                      if (onNavigateLegal) onNavigateLegal("privacy");
                      else window.location.hash = "privacy";
                    }}
                    className="hover:text-white transition-colors"
                  >
                    {t("footer.privacy")}
                  </a>
                </li>
                <li>
                  <a
                    href={pagePath("terms")}
                    onClick={(e) => {
                      e.preventDefault();
                      if (onNavigateLegal) onNavigateLegal("terms");
                      else window.location.hash = "terms";
                    }}
                    className="hover:text-white transition-colors"
                  >
                    {t("footer.terms")}
                  </a>
                </li>
                <li className="text-[11px] text-white/40 pt-1">
                  {t("footer.free_open_source")}
                </li>
                <li className="text-[11px] text-white/40">
                  {t("footer.no_hoyoverse_login")}
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-[11px] text-white/40 leading-relaxed">
            <p className="max-w-2xl">
              {t("footer.disclaimer_prefix")}{" "}
              <a
                href="https://nevatal.id"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-white"
              >
                nevatal.id
              </a>{" "}
              {t("footer.disclaimer_suffix")}
            </p>
            <div className="flex items-center gap-4 text-white/60 font-medium whitespace-nowrap">
              <a
                href={pagePath("privacy")}
                onClick={(e) => {
                  e.preventDefault();
                  if (onNavigateLegal) onNavigateLegal("privacy");
                  else window.location.hash = "privacy";
                }}
                className="hover:text-white transition-colors"
              >
                {t("footer.privacy")}
              </a>
              <span>•</span>
              <a
                href={pagePath("terms")}
                onClick={(e) => {
                  e.preventDefault();
                  if (onNavigateLegal) onNavigateLegal("terms");
                  else window.location.hash = "terms";
                }}
                className="hover:text-white transition-colors"
              >
                {t("footer.terms")}
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
