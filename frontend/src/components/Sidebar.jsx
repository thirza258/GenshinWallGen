import TaskSection from "./Task";
import NotesSection from "./NotesSection";
import SettingsSection from "./SettingsSection";
import { useI18n } from "../i18n/index.js";

const Sidebar = ({
  dailyTasks,
  weeklyTasks,
  onToggleDaily,
  onEditDaily,
  onDeleteDaily,
  onAddDaily,
  onToggleWeekly,
  onEditWeekly,
  onDeleteWeekly,
  onAddWeekly,
  notes,
  onNotesChange,
  resolution,
  onResolutionChange,
  selectedImage,
  onImageChange,
  onDownload,
  downloadEnabled,
}) => {
  const { t } = useI18n();

  return (
    <aside className="border-r border-black/15 bg-[#FFFCF3] p-7 overflow-y-auto flex flex-col gap-6">
      <TaskSection
        title={t("sidebar.daily_tasks")}
        tasks={dailyTasks}
        onToggle={onToggleDaily}
        onEdit={onEditDaily}
        onDelete={onDeleteDaily}
        onAdd={onAddDaily}
        addInputId="daily-input"
      />
      <TaskSection
        title={t("sidebar.weekly_tasks")}
        tasks={weeklyTasks}
        onToggle={onToggleWeekly}
        onEdit={onEditWeekly}
        onDelete={onDeleteWeekly}
        onAdd={onAddWeekly}
        addInputId="weekly-input"
      />
      <NotesSection notes={notes} onNotesChange={onNotesChange} />
      <SettingsSection
        resolution={resolution}
        onResolutionChange={onResolutionChange}
        selectedImage={selectedImage}
        onImageChange={onImageChange}
      />
      <button
        onClick={onDownload}
        disabled={!downloadEnabled}
        className="w-full flex justify-center items-center gap-2 py-3 rounded-xl bg-[#FFFCF3] border border-black/15 text-[#151D4D] text-sm font-semibold hover:bg-[#151D4D]/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        {t("sidebar.download_wallpaper")}
      </button>
    </aside>
  );
};

export default Sidebar;
