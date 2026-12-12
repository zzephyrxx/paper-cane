import React, { useCallback, useEffect, useState } from "react";
import type { AppSettings, EnvironmentInfo, ProjectRecord } from "./engine/types";
import { api } from "./lib/api";
import { LibraryView } from "./components/LibraryView";
import { WorkbenchView } from "./components/WorkbenchView";
import { SettingsModal } from "./components/SettingsModal";

function readProjectIdFromHash(): string | null {
  const m = window.location.hash.match(/^#\/project\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export const App: React.FC = () => {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [env, setEnv] = useState<EnvironmentInfo | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() =>
    readProjectIdFromHash()
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "info" | "error" } | null>(null);

  const notify = useCallback((text: string, tone: "info" | "error" = "info") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(id);
  }, [toast]);

  const refreshProjects = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
    } catch (e: any) {
      notify(e?.message || "无法连接本地后端服务", "error");
    }
  }, [notify]);

  useEffect(() => {
    Promise.all([api.getSettings(), api.getEnvironment(), api.listProjects()])
      .then(([s, e, p]) => {
        setSettings(s);
        setEnv(e);
        setProjects(p);
      })
      .catch((err) => notify(err?.message || "初始化加载失败，请确认后端已启动", "error"));
  }, [notify]);

  useEffect(() => {
    const onHash = () => setActiveProjectId(readProjectIdFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const openProject = useCallback((pid: string) => {
    window.location.hash = `#/project/${encodeURIComponent(pid)}`;
    setActiveProjectId(pid);
  }, []);

  const goHome = useCallback(() => {
    window.location.hash = "";
    setActiveProjectId(null);
    refreshProjects();
  }, [refreshProjects]);

  return (
    <>
      {activeProjectId ? (
        <WorkbenchView
          projectId={activeProjectId}
          env={env}
          onBack={goHome}
          onOpenSettings={() => setSettingsOpen(true)}
          onNotify={notify}
          onProjectUpdated={refreshProjects}
        />
      ) : settings ? (
        <LibraryView
          projects={projects}
          settings={settings}
          env={env}
          onOpenProject={openProject}
          onProjectCreated={(rec) => {
            setProjects((prev) => [rec, ...prev]);
            openProject(rec.id);
          }}
          onProjectDeleted={(pid) => setProjects((prev) => prev.filter((p) => p.id !== pid))}
          onOpenSettings={() => setSettingsOpen(true)}
          onNotify={notify}
        />
      ) : (
        <div className="min-h-screen bg-[#F7F7F5] flex items-center justify-center text-sm text-[#575752]">
          正在启动 paper-cane 工作台…
        </div>
      )}

      {settings && (
        <SettingsModal
          open={settingsOpen}
          settings={settings}
          env={env}
          onClose={() => setSettingsOpen(false)}
          onSaved={(next) => {
            setSettings(next);
            notify("设置已保存");
          }}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
          <div
            className={`px-4 py-2.5 rounded-xl text-xs font-medium shadow-xl border ${
              toast.tone === "error"
                ? "bg-rose-600 text-white border-rose-700"
                : "bg-[#141413] text-white border-black/20"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </>
  );
};
