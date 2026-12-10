import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/rest";
import type { AssistantModelDto, AssistantProvider, AssistantSettingsDto, AssistantTestResultDto } from "../../api/types";
import { whenAt } from "../../app/format";
import { Body, ErrLine, Foot, Head, Label, Modal, Note, TextBox } from "../../app/dialog";
import { can, P, roleWhy, useMe } from "../../app/permissions";
import { XiaotongAvatar } from "../../app/XiaotongAvatar";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { AdminOnly, Banner, Row, Section, Seg } from "./ui";

/**
 * 设置 · 小桐：可以加好几个模型（Claude、DeepSeek、通义千问、Kimi、OpenAI、本机 Ollama……），选用哪一个，填密钥。
 * 密钥只进不出：存到 Runtime 上加密，这里只显示后四位。只有管理员、只能在现场工作站改。
 */

type Preset = { label: string; name: string; provider: AssistantProvider; baseUrl: string; model: string; keyNote: string };

// Claude 的模型名是确定的；别家的模型名经常变，预设只填地址，模型名要自己填（看服务商的文档）
const PRESETS: Preset[] = [
  { label: "Claude Opus 5.5", name: "Claude Opus 5.5", provider: "anthropic", baseUrl: "", model: "claude-opus-5-5", keyNote: "Anthropic 控制台的 API 密钥（sk-ant-…）" },
  { label: "Claude Sonnet 5.5", name: "Claude Sonnet 5.5", provider: "anthropic", baseUrl: "", model: "claude-sonnet-5-5", keyNote: "Anthropic 控制台的 API 密钥（sk-ant-…）" },
  { label: "Claude Haiku 5.5", name: "Claude Haiku 5.5", provider: "anthropic", baseUrl: "", model: "claude-haiku-5-5", keyNote: "Anthropic 控制台的 API 密钥（sk-ant-…）" },
  { label: "DeepSeek", name: "DeepSeek", provider: "openai", baseUrl: "https://api.deepseek.com", model: "", keyNote: "DeepSeek 开放平台的 API key" },
  { label: "通义千问", name: "通义千问", provider: "openai", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "", keyNote: "阿里云百炼的 API-KEY" },
  { label: "Kimi", name: "Kimi", provider: "openai", baseUrl: "https://api.moonshot.cn/v1", model: "", keyNote: "月之暗面开放平台的 API key" },
  { label: "OpenAI", name: "OpenAI", provider: "openai", baseUrl: "https://api.openai.com/v1", model: "", keyNote: "OpenAI 的 API key" },
  { label: "本机 Ollama", name: "本机 Ollama", provider: "openai", baseUrl: "http://localhost:11434/v1", model: "", keyNote: "不用密钥，空着" },
  { label: "自己填", name: "", provider: "openai", baseUrl: "", model: "", keyNote: "按服务商的说明填" },
];

const PROVIDER_NAMES: Record<AssistantProvider, string> = { anthropic: "Claude（Anthropic 官方接口）", openai: "OpenAI 兼容接口" };

export function AssistantSettings() {
  const me = useMe();
  const isAdmin = can(P.SystemSettings, me);
  const why = !isAdmin ? roleWhy(P.SystemSettings, me) ?? "改设置要管理员" : me && !me.isField ? "设置只能在现场工作站改" : null;
  const [s, setS] = useState<AssistantSettingsDto | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<AssistantModelDto | "new" | null>(null);
  const [tests, setTests] = useState<Record<string, AssistantTestResultDto | "busy">>({});

  const load = useCallback(() => { api.assistantSettings().then((x) => { setS(x); setErr(null); }, (e: Error) => setErr(e.message)); }, []);
  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);
  if (!isAdmin) return <AdminOnly why={roleWhy(P.SystemSettings, me) ?? "要管理员"} />;

  const act = async (f: () => Promise<AssistantSettingsDto>) => {
    setBusy(true);
    setErr(null);
    try { setS(await f()); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const test = async (id: string) => {
    setTests((t) => ({ ...t, [id]: "busy" }));
    try { const r = await api.testAssistantModel(id); setTests((t) => ({ ...t, [id]: r })); }
    catch (e) { setTests((t) => ({ ...t, [id]: { ok: false, text: (e as Error).message, seconds: 0 } })); }
  };
  const remove = async (m: AssistantModelDto) => {
    if (!confirm(tt(`删掉「${m.name}」？密钥一起删掉。`))) return;
    setBusy(true);
    try { await api.deleteAssistantModel(m.id); load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div style={css("max-width: 900px")}>
      <div style={css("display: flex; align-items: center; gap: 14px; margin-top: 14px")}>
        <XiaotongAvatar size={48} />
        <div>
          <div style={css("font-size: 15px; font-weight: 600")}>{tt("小桐用哪个模型")}</div>
          <div className="muted" style={css("font-size: 12px")}>{tt("可以加好几个，随时换；每页左下角「问点什么」用的就是选中的那个")}</div>
        </div>
        <span style={css("flex: 1")}></span>
        <button type="button" className="btn primary" style={css(why ? "background: var(--text); opacity: .45" : "background: var(--text)")} disabled={!!why || busy} title={why ? tt(why) : undefined} onClick={() => setEdit("new")}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{why ? "lock" : "add"}</span>{tt("加一个模型")}
        </button>
      </div>
      {err ? <div style={css("font-size: 12.5px; color: #C42626; margin-top: 10px")}>{tt(err)}</div> : null}

      <Section title="模型" note={s ? tt(`${s.models.length} 个${s.updatedBy ? ` · ${s.updatedBy} ${whenAt(s.updatedAt)} 改的` : ""}`) : undefined}>
        {!s ? <div className="muted" style={css("font-size: 12.5px")}>{tt("在读…")}</div> : null}
        {s && !s.models.length ? <div className="muted" style={css("font-size: 12.5px; padding: 10px 0")}>{tt("还没有模型。点「加一个模型」，选 Claude、DeepSeek、通义千问这些，填上密钥。")}</div> : null}
        {s?.models.map((m) => {
          const on = s.activeId === m.id;
          const t = tests[m.id];
          return (
            <div key={m.id} style={css(`display: grid; grid-template-columns: 24px 1fr auto; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 12px; margin-bottom: 6px; ${on ? "background: #F2F3F6" : "box-shadow: inset 0 0 0 1px var(--line)"}`)}>
              <button type="button" aria-label={tt(`用「${m.name}」`)} disabled={!!why || busy || on} onClick={() => void act(() => api.setAssistantActive(m.id, null))}
                style={css(`width: 18px; height: 18px; border-radius: 50%; box-shadow: ${on ? "inset 0 0 0 5.5px var(--text)" : "inset 0 0 0 1.5px #BFC4CC"}`)}></button>
              <div style={css("min-width: 0")}>
                <div style={css("display: flex; align-items: baseline; gap: 8px")}>
                  <b style={css("font-size: 13.5px")}>{m.name}</b>
                  {on ? <span style={css("font-size: 11.5px; color: #087A45; font-weight: 600")}>{tt("在用")}</span> : null}
                </div>
                <div className="muted" style={css("font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}>
                  <span className="mono">{m.model}</span>{` · ${tt(PROVIDER_NAMES[m.provider])}${m.baseUrl ? ` · ${m.baseUrl}` : ""} · `}
                  {m.hasKey ? <span className="mono">{tt(`密钥 ${m.keyHint ?? ""}`)}</span> : <span style={css(m.provider === "anthropic" ? "color: #BA7517" : "")}>{tt("没有密钥")}</span>}
                </div>
                {t ? (
                  <div style={{ ...css("font-size: 12px; margin-top: 2px"), color: t === "busy" ? "var(--muted)" : t.ok ? "#087A45" : "#C42626" }}>
                    {tt(t === "busy" ? "在试…" : `${t.ok ? "" : "不通："}${t.text} · ${t.seconds.toFixed(1)} s`)}
                  </div>
                ) : null}
              </div>
              <div style={css("display: flex; gap: 6px")}>
                <button type="button" className="btn line" style={css("height: 32px")} disabled={!!why || t === "busy"} title={why ? tt(why) : tt("让它回一句话（不带实验数据）")} onClick={() => void test(m.id)}>{tt("试一下")}</button>
                <button type="button" className="btn line" style={css("height: 32px")} disabled={!!why || busy} title={why ? tt(why) : undefined} onClick={() => setEdit(m)}>{tt("改")}</button>
                <button type="button" className="btn line" style={css("height: 32px; color: #C42626")} disabled={!!why || busy} title={why ? tt(why) : undefined} onClick={() => void remove(m)}>{tt("删")}</button>
              </div>
            </div>
          );
        })}
        {s?.models.length ? (
          <button type="button" className="link" style={css("font-size: 12.5px; color: var(--muted); margin-top: 4px")} disabled={!!why || busy || !s.activeId} onClick={() => void act(() => api.setAssistantActive("", null))}>
            {tt("都不用（关掉小桐）")}
          </button>
        ) : null}
      </Section>

      <Section title="发给模型服务商的东西">
        <Row name="带上实验数据" sub={tt("运行到哪了、报警、最近 1 h 的读数、DOE 的每一次和模型的预计。关掉以后只发问题本身，回答会空泛很多")}>
          {s ? <Seg width={260} value={s.sendData ? "yes" : "no"} locked={why} onPick={(v) => void act(() => api.setAssistantActive(null, v === "yes"))}
            options={[{ id: "yes", label: "带上" }, { id: "no", label: "只发问题" }]} /> : null}
        </Row>
      </Section>
      <Banner icon="shield">
        {tt("小桐只会看和出主意：它不能动设备、不能改流程和 DOE，要做什么都得人去点。")}
        <br />
        {tt("用云上的模型时，问题和上面勾的数据会发到那家服务商；数据不能出厂区的，用本机 Ollama（地址填 http://localhost:11434/v1）。每次提问记进审计（问了什么，不记回答）。")}
        <br />
        {tt("密钥加密存在 Runtime 的 State 文件夹里（加密用的密钥在 State/keys，Windows 上再用系统的 DPAPI 保护）；换电脑要重新填。公网地址只能用 https；http 只给本机和局域网的服务。")}
        <br />
        {tt("每个人同时只能问一个问题，10 分钟最多问 30 次（按服务商计费，防止被刷）。")}
      </Banner>
      {edit ? <EditModel m={edit === "new" ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); }} /> : null}
    </div>
  );
}

function EditModel({ m, onClose, onDone }: { m: AssistantModelDto | null; onClose: () => void; onDone: () => void }) {
  const [preset, setPreset] = useState<Preset | null>(m ? null : PRESETS[0]);
  const [name, setName] = useState(m?.name ?? PRESETS[0].name);
  const [provider, setProvider] = useState<AssistantProvider>(m?.provider ?? PRESETS[0].provider);
  const [baseUrl, setBaseUrl] = useState(m?.baseUrl ?? PRESETS[0].baseUrl);
  const [model, setModel] = useState(m?.model ?? PRESETS[0].model);
  const [key, setKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pick = (p: Preset) => { setPreset(p); setName(p.name); setProvider(p.provider); setBaseUrl(p.baseUrl); setModel(p.model); };
  const keyNote = preset?.keyNote ?? (provider === "anthropic" ? "Anthropic 控制台的 API 密钥（sk-ant-…）" : "服务商给的 API key；本机 Ollama 不用");
  const bad = !name.trim() || !model.trim() || (provider === "openai" && !baseUrl.trim());
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.saveAssistantModel({ id: m?.id ?? null, name: name.trim(), provider, baseUrl: baseUrl.trim() || null, model: model.trim(), apiKey: clearKey ? "" : key.trim() ? key.trim() : m ? null : "" });
      onDone();
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <Modal label={m ? "改模型" : "加一个模型"} width={640} onClose={onClose}>
      <Head icon="smart_toy" title={m ? `改「${m.name}」` : "加一个模型"} sub={tt("加好以后可以「试一下」，再在列表里选用")} onClose={onClose} />
      <Body>
        {!m ? (
          <>
            <Label text="从哪家" first />
            <div style={css("display: flex; flex-wrap: wrap; gap: 6px")}>
              {PRESETS.map((p) => (
                <button key={p.label} type="button" onClick={() => pick(p)}
                  style={css(`height: 32px; padding: 0 12px; border-radius: 8px; font-size: 12.5px; ${preset === p ? "background: var(--text); color: #fff; font-weight: 600" : "box-shadow: inset 0 0 0 1px var(--edge)"}`)}>{tt(p.label)}</button>
              ))}
            </div>
          </>
        ) : null}
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px")}>
          <div><Label text="名字" note="界面上叫它什么" first={!!m} /><TextBox value={name} onChange={setName} label="名字" placeholder="比如：DeepSeek" /></div>
          <div>
            <Label text="接口" first={!!m} />
            <select value={provider} onChange={(e) => setProvider(e.target.value as AssistantProvider)} aria-label={tt("接口")}
              style={css("width: 100%; height: 38px; border-radius: 10px; border: 1px solid var(--edge); background: #fff; padding: 0 8px")}>
              <option value="anthropic">{tt(PROVIDER_NAMES.anthropic)}</option>
              <option value="openai">{tt(PROVIDER_NAMES.openai)}</option>
            </select>
          </div>
        </div>
        <Label text="模型" note={provider === "anthropic" ? "比如 claude-opus-5-5" : "看服务商文档里的模型名（比如 DeepSeek 的对话模型）"} />
        <TextBox value={model} onChange={setModel} label="模型" mono placeholder={provider === "anthropic" ? "claude-opus-5-5" : "模型名"} />
        <Label text="地址" note={provider === "anthropic" ? "空着用 Anthropic 官方地址；走代理 / 网关才填" : "必填，到 /v1 这一级"} />
        <TextBox value={baseUrl} onChange={setBaseUrl} label="地址" mono placeholder={provider === "anthropic" ? "https://api.anthropic.com（默认）" : "https://…/v1"} />
        <Label text="密钥" note={m?.hasKey && !(m.baseUrl !== (baseUrl.trim().replace(/\/+$/, "") || null) || m.provider !== provider) ? `现在有（${m.keyHint ?? ""}）· 空着不改` : keyNote} />
        {m?.hasKey && (m.baseUrl !== (baseUrl.trim().replace(/\/+$/, "") || null) || m.provider !== provider) && !key.trim() ? (
          <div style={css("font-size: 12px; color: #BA7517; margin-bottom: 4px")}>{tt("换了地址或接口：原来的密钥不会带过去（免得发到新地址），要重新填。")}</div>
        ) : null}
        <TextBox value={key} onChange={(v) => { setKey(v); setClearKey(false); }} label="密钥" type="password" autoComplete="off" placeholder={m?.hasKey ? "填了就换成新的" : keyNote} />
        {m?.hasKey ? (
          <label style={css("display: flex; align-items: center; gap: 6px; font-size: 12px; margin-top: 6px; color: var(--muted)")}>
            <input type="checkbox" checked={clearKey} onChange={(e) => { setClearKey(e.target.checked); if (e.target.checked) setKey(""); }} />{tt("清掉密钥")}
          </label>
        ) : null}
        <ErrLine text={err} />
      </Body>
      <Note>{tt("密钥存到 Runtime 上加密，之后在界面上只看得到后四位；记进审计的是「换了密钥」，不记密钥本身。")}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("取消")}</button>
        <button type="button" className="btn primary" style={css("background: var(--text)")} disabled={busy || bad} onClick={() => void save()}>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"check"}</span>{tt(m ? "保存" : "加上")}
        </button>
      </Foot>
    </Modal>
  );
}
