import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Volume2,
  X,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import type { ApiProviderId, AppSettings, CliToolId, EnvironmentInfo } from "../engine/types";
import { api } from "../lib/api";

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  env: EnvironmentInfo | null;
  onClose: () => void;
  onSaved: (next: AppSettings) => void;
}

const API_PROVIDER_PRESETS: Record<
  ApiProviderId,
  { label: string; defaultBaseUrl: string; defaultModel: string }
> = {
  openai: {
    label: "OpenAI",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
  },
  anthropic: {
    label: "Anthropic Claude",
    defaultBaseUrl: "https://api.anthropic.com",
    defaultModel: "claude-sonnet-4-20250514",
  },
  gemini: {
    label: "Google Gemini",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-2.5-flash",
  },
  "openai-compatible": {
    label: "OpenAI 兼容接口（DeepSeek / 中转 / Ollama）",
    defaultBaseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
  },
};

const CLI_META: Record<CliToolId, { name: string; hint: string }> = {
  agy: { name: "Antigravity CLI", hint: "agy · Google Antigravity" },
  claude: { name: "Claude CLI", hint: "claude · Claude Code" },
  codex: { name: "Codex CLI", hint: "codex · OpenAI Codex" },
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  env,
  onClose,
  onSaved,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [cliModels, setCliModels] = useState<{ id: string; name: string }[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setTestResult(null);
    }
  }, [open, settings]);

  useEffect(() => {
    if (!open || draft.aiMode !== "cli") return;
    let active = true;
    setLoadingModels(true);
    api
      .getCliModels(draft.cliTool)
      .then((res) => {
        if (active) setCliModels(res.models || []);
      })
      .catch(() => {
        if (active) setCliModels([]);
      })
      .finally(() => {
        if (active) setLoadingModels(false);
      });
    return () => {
      active = false;
    };
  }, [open, draft.aiMode, draft.cliTool]);

  const handleRefreshCliModels = async () => {
    setLoadingModels(true);
    try {
      const res = await api.getCliModels(draft.cliTool, true);
      setCliModels(res.models || []);
    } finally {
      setLoadingModels(false);
    }
  };

  if (!open) return null;

  const handleProviderChange = (provider: ApiProviderId) => {
    const preset = API_PROVIDER_PRESETS[provider];
    setDraft((prev) => ({
      ...prev,
      apiProvider: provider,
      apiBaseUrl: preset.defaultBaseUrl,
      apiModel: preset.defaultModel,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await api.saveSettings(draft);
      onSaved(saved);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testAiConnection(draft);
      setTestResult({ ok: true, text: `连通成功：${res.reply}` });
    } catch (e: any) {
      setTestResult({ ok: false, text: e?.message || "连接失败" });
    } finally {
      setTesting(false);
    }
  };

  const zhVoices = (env?.voices || []).filter((v) => v.lang === "zh");
  const enVoices = (env?.voices || []).filter((v) => v.lang === "en");

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E6E6E1] rounded-[22px] w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E6E6E1] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#141413]">模型与配音设置</h2>
            <p className="text-xs text-[#8B8B84] mt-0.5">
              配置保存到本地 papers/_settings.json（不会进入 Git）
            </p>
          </div>
          <button
            onClick={onClose}
            className="btn-tactile w-9 h-9 rounded-xl hover:bg-[#F2F2EF] flex items-center justify-center text-[#575752]"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* AI Engine Mode */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#141413]">
              <Cpu className="w-4 h-4 text-[#1F4BF4]" />
              <span>AI 导演驱动方式</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, aiMode: "cli" }))}
                className={`btn-tactile text-left p-4 rounded-2xl border ${
                  draft.aiMode === "cli"
                    ? "border-[#1F4BF4] bg-[#EEF2FF]/60"
                    : "border-[#E6E6E1] bg-white hover:border-[#D4D4CD]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#141413]">
                    <Terminal className="w-4 h-4 text-[#1F4BF4]" />
                    本机 Coding Agent CLI
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                    免填 Key
                  </span>
                </div>
                <p className="text-xs text-[#575752] mt-1.5 leading-relaxed">
                  支持 Antigravity (`agy`)、Claude Code 与 Codex CLI
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, aiMode: "api" }))}
                className={`btn-tactile text-left p-4 rounded-2xl border ${
                  draft.aiMode === "api"
                    ? "border-[#1F4BF4] bg-[#EEF2FF]/60"
                    : "border-[#E6E6E1] bg-white hover:border-[#D4D4CD]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#141413]">
                    <KeyRound className="w-4 h-4 text-[#1F4BF4]" />
                    大模型 API 直连
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F2F2EF] text-[#575752]">
                    速度更快
                  </span>
                </div>
                <p className="text-xs text-[#575752] mt-1.5 leading-relaxed">
                  支持 OpenAI、Anthropic、Gemini 或任意 OpenAI 兼容接口
                </p>
              </button>
            </div>

            {draft.aiMode === "cli" ? (
              <div className="bg-[#F7F7F5] border border-[#E6E6E1] rounded-2xl p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(["agy", "claude", "codex"] as const).map((tool) => {
                    const info = env?.cli?.[tool];
                    const selected = draft.cliTool === tool;
                    return (
                      <button
                        key={tool}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, cliTool: tool }))}
                        className={`btn-tactile px-3 py-3 rounded-xl border text-left ${
                          selected
                            ? "bg-white border-[#1F4BF4] shadow-xs ring-1 ring-[#1F4BF4]/15"
                            : "bg-white/75 border-[#E6E6E1] hover:border-[#C5C5BC]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-[#141413]">
                            {CLI_META[tool].name}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                              info?.available
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-neutral-200/70 text-neutral-500"
                            }`}
                          >
                            {info?.available ? "就绪" : "未装"}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8B8B84] truncate mt-1 font-mono-num">
                          {CLI_META[tool].hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[#575752]">
                      选择 {CLI_META[draft.cliTool].name} 模型
                    </label>
                    <button
                      type="button"
                      onClick={handleRefreshCliModels}
                      disabled={loadingModels}
                      className="text-[11px] text-[#1F4BF4] hover:underline inline-flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingModels ? "animate-spin" : ""}`} />
                      {loadingModels ? "读取可用模型…" : "刷新模型列表"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={
                        cliModels.some((m) => m.id === draft.cliModel)
                          ? draft.cliModel
                          : draft.cliModel
                          ? "__custom__"
                          : ""
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === "__custom__") return;
                        setDraft((d) => ({ ...d, cliModel: v }));
                      }}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                    >
                      <option value="">CLI 默认模型</option>
                      {cliModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                      {draft.cliModel && !cliModels.some((m) => m.id === draft.cliModel) && (
                        <option value="__custom__">自定义：{draft.cliModel}</option>
                      )}
                    </select>

                    <input
                      type="text"
                      value={draft.cliModel}
                      onChange={(e) => setDraft((d) => ({ ...d, cliModel: e.target.value }))}
                      placeholder="或手动输入精确模型 ID"
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4] font-mono-num"
                    />
                  </div>
                </div>

                {/* Agent Workspace Permission Toggle */}
                <label className="flex items-start gap-3 p-3 rounded-xl bg-white border border-[#E6E6E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.cliAllowTools ?? true}
                    onChange={(e) => setDraft((d) => ({ ...d, cliAllowTools: e.target.checked }))}
                    className="accent-[#1F4BF4] mt-0.5 w-4 h-4 rounded shrink-0"
                  />
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      开放 Agent 论文目录读写权限（强烈推荐）
                    </div>
                    <p className="text-[11px] text-[#575752] leading-relaxed">
                      通过 <code className="font-mono-num">--add-dir</code> 将当前论文目录（完整正文、图表索引与裁图）开放给 CLI，让模型精准核对公式数字并编写论文专属 <code className="font-mono-num">custom-code</code> 定制科学动画。
                    </p>
                  </div>
                </label>
              </div>
            ) : (
              <div className="bg-[#F7F7F5] border border-[#E6E6E1] rounded-2xl p-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">模型服务商</label>
                  <select
                    value={draft.apiProvider}
                    onChange={(e) => handleProviderChange(e.target.value as ApiProviderId)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                  >
                    {(Object.keys(API_PROVIDER_PRESETS) as ApiProviderId[]).map((k) => (
                      <option key={k} value={k}>
                        {API_PROVIDER_PRESETS[k].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#575752] mb-1">API Base URL</label>
                    <input
                      type="text"
                      value={draft.apiBaseUrl}
                      onChange={(e) => setDraft((d) => ({ ...d, apiBaseUrl: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#575752] mb-1">模型名称</label>
                    <input
                      type="text"
                      value={draft.apiModel}
                      onChange={(e) => setDraft((d) => ({ ...d, apiModel: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#575752] mb-1">API Key</label>
                  <input
                    type="password"
                    value={draft.apiKey}
                    onChange={(e) => setDraft((d) => ({ ...d, apiKey: e.target.value }))}
                    placeholder="sk-..."
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                  />
                </div>
              </div>
            )}

            {/* Connection test */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="btn-tactile px-3.5 py-2 rounded-xl text-xs font-medium border border-[#E6E6E1] bg-white hover:bg-[#F7F7F5] text-[#141413] inline-flex items-center gap-1.5"
              >
                {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                测试 AI 连通性
              </button>
              {testResult && (
                <div
                  className={`text-xs flex items-center gap-1.5 truncate ${
                    testResult.ok ? "text-emerald-700" : "text-rose-600"
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">{testResult.text}</span>
                </div>
              )}
            </div>
          </section>

          {/* Voice & Motion SFX Settings */}
          <section className="space-y-3 pt-4 border-t border-[#E6E6E1]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#141413]">
                <Volume2 className="w-4 h-4 text-[#1F4BF4]" />
                <span>旁白配音（TTS）与轻柔动作音效</span>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#575752] cursor-pointer">
                <Sparkles className="w-3.5 h-3.5 text-[#1F4BF4]" />
                <span>默认开启轻柔动作音效</span>
                <input
                  type="checkbox"
                  checked={draft.defaultSfxEnabled ?? true}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, defaultSfxEnabled: e.target.checked }))
                  }
                  className="accent-[#1F4BF4] w-4 h-4 rounded"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">中文默认音色（Edge TTS）</label>
                <select
                  value={draft.edgeVoiceZh}
                  onChange={(e) => setDraft((d) => ({ ...d, edgeVoiceZh: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                >
                  {zhVoices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">英文默认音色（Edge TTS）</label>
                <select
                  value={draft.edgeVoiceEn}
                  onChange={(e) => setDraft((d) => ({ ...d, edgeVoiceEn: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                >
                  {enVoices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">默认语速</label>
                <select
                  value={draft.voiceRate}
                  onChange={(e) => setDraft((d) => ({ ...d, voiceRate: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                >
                  <option value="-5%">偏慢 (-5%)</option>
                  <option value="+0%">标准 (+0%)</option>
                  <option value="+12%">轻快清晰 (+12%)</option>
                  <option value="+22%">紧凑高效 (+22%)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">OpenAI TTS 接口（可选）</label>
                <input
                  type="text"
                  value={draft.openaiTtsBaseUrl}
                  onChange={(e) => setDraft((d) => ({ ...d, openaiTtsBaseUrl: e.target.value }))}
                  placeholder="https://api.openai.com/v1"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">OpenAI TTS Key（可选）</label>
                <input
                  type="password"
                  value={draft.openaiTtsApiKey}
                  onChange={(e) => setDraft((d) => ({ ...d, openaiTtsApiKey: e.target.value }))}
                  placeholder="留空则复用上方 API Key"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[#8B8B84]">
              <span>本机导出环境检测：</span>
              <span className={env?.chrome?.available ? "text-emerald-700" : "text-amber-600"}>
                Chrome {env?.chrome?.available ? "✓ 就绪" : "× 未找到"}
              </span>
              <span className={env?.ffmpeg?.available ? "text-emerald-700" : "text-amber-600"}>
                FFmpeg {env?.ffmpeg?.available ? "✓ 就绪" : "× 未找到"}
              </span>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#E6E6E1] bg-[#FAF9F6] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile px-4 py-2 rounded-xl text-sm font-medium text-[#575752] hover:bg-[#EFEFEC]"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn-tactile px-5 py-2 rounded-xl text-sm font-semibold bg-[#1F4BF4] text-white hover:bg-[#163DD6] inline-flex items-center gap-1.5"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
};
