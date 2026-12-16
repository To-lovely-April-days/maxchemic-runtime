import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api/rest";
import type { AccessDeviceDto, AccessPersonDto, AccessRecordDto, UserDto } from "../../api/types";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { when } from "../../app/format";
import { Body, Check, ErrLine, Foot, Head, Label, Modal, Seg, TextBox } from "../../app/dialog";
import { Records } from "../settings/Access";

/**
 * 一个人的门禁（用户和权限里点「门禁…」）：卡（读卡 / 手输，最多 5 张）、人脸（上传或拍照，要勾已获书面同意）、有效期、让不让开门，
 * 每台门禁上同步得怎么样、重新下发，还有这个人的进出记录。门禁上的人员编号就是工号，名字、部门以账号为准。
 * 存了马上往每台门禁下发；门禁没连上的等连上自动下发。
 */

export const SYNC_TEXT: Record<string, string> = { Synced: "已同步", Pending: "待同步", Failed: "失败" };
export const SYNC_COLOR: Record<string, string> = { Synced: "#1D9E75", Pending: "#BA7517", Failed: "var(--red)" };

/** 列表和详情里的一句话：「2 张卡 · 有人脸」 */
export function accessBrief(p: AccessPersonDto | null | undefined): string {
  if (!p) return "—";
  const parts = [p.cards.length ? `${p.cards.length} 张卡` : null, p.hasFace ? "有人脸" : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : "没有卡和人脸";
}

/** 这个人在门禁上的总体情况 */
export function accessState(p: AccessPersonDto | null | undefined): { text: string; color: string } {
  if (!p) return { text: "—", color: "var(--muted)" };
  if (p.sync.some((s) => s.state === "Failed")) return { text: "下发失败", color: "var(--red)" };
  if (p.sync.some((s) => s.state === "Pending")) return { text: "待同步", color: "#BA7517" };
  if (!p.onDevice) return { text: p.whyNot ?? "门禁上没有", color: "var(--muted)" };
  return p.sync.length ? { text: `已同步到 ${p.sync.length} 台门禁`, color: "#1D9E75" } : { text: "还没有接门禁", color: "var(--muted)" };
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 把照片缩到门禁收得下的大小：长边最多 640，JPG，压到 100 KB 以内 */
async function shrink(source: HTMLImageElement | HTMLVideoElement): Promise<string> {
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const h = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!w || !h) throw new Error("照片读不出来");
  const k = Math.min(1, 640 / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const q of [0.88, 0.8, 0.7, 0.6, 0.5, 0.4]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.length * 0.75 < 100 * 1024) return url;
  }
  throw new Error("照片压不到 100 KB 以内，换一张简单点的");
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); bad(new Error("这个文件不是能认的照片")); };
    img.src = url;
  });
}

export function AccessDialog({ user, onClose, onChanged }: { user: UserDto; onClose: () => void; onChanged: (p: AccessPersonDto) => void }) {
  const [p, setP] = useState<AccessPersonDto | null>(null);
  const [devices, setDevices] = useState<AccessDeviceDto[]>([]);
  const [records, setRecords] = useState<AccessRecordDto[]>([]);
  const [cards, setCards] = useState<string[]>([]);
  const [allowed, setAllowed] = useState(true);
  const [limit, setLimit] = useState<"always" | "range">("always");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [typed, setTyped] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reading, setReading] = useState<{ device: AccessDeviceDto; left: number } | null>(null);
  const readSeq = useRef(0);
  // 人脸
  const [photo, setPhoto] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [faceErr, setFaceErr] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  // 上一层每次重画都会给一个新的 onChanged：放在 ref 里，免得下面的取数跟着重跑
  const changed = useRef(onChanged);
  changed.current = onChanged;
  const take = useCallback((x: AccessPersonDto, keepEdits = false) => {
    setP(x);
    changed.current(x);
    if (keepEdits) return;
    setCards(x.cards);
    setAllowed(x.allowed);
    setLimit(x.validFrom || x.validTo ? "range" : "always");
    setFrom(toLocalInput(x.validFrom));
    setTo(toLocalInput(x.validTo));
    setDirty(false);
  }, []);

  const loadRecords = useCallback(() => { api.accessRecords(user.id, 20).then(setRecords, () => {}); }, [user.id]);
  useEffect(() => {
    api.accessPerson(user.id).then((x) => take(x), (e: Error) => setErr(e.message));
    api.accessDevices().then(setDevices, () => {});
    loadRecords();
  }, [user.id, take, loadRecords]);
  // 门禁连上 / 断了、后台重试下发成了：同步情况跟着变（正在改的卡不冲掉）
  useEffect(() => {
    const refresh = () => {
      api.accessPerson(user.id).then((x) => take(x, true), () => {});
      api.accessDevices().then(setDevices, () => {});
    };
    window.addEventListener("mc-access", refresh);
    window.addEventListener("mc-access-record", loadRecords);
    return () => { window.removeEventListener("mc-access", refresh); window.removeEventListener("mc-access-record", loadRecords); };
  }, [user.id, take, loadRecords]);

  // 录过的照片：取回来显示（换了、删了跟着变）
  const [stored, setStored] = useState<string | null>(null);
  const faceKey = p?.hasFace ? p.faceAt ?? "1" : null;
  useEffect(() => {
    if (!faceKey) { setStored(null); return; }
    let url: string | null = null;
    let gone = false;
    api.accessFace(user.id).then((b) => {
      if (gone) return;
      url = URL.createObjectURL(b);
      setStored(url);
    }, () => setStored(null));
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [user.id, faceKey]);

  const stopCamera = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
  }, []);
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); readSeq.current++; }, []);

  // 读卡倒计时
  useEffect(() => {
    if (!reading) return;
    const h = window.setInterval(() => setReading((r) => (r && r.left > 1 ? { ...r, left: r.left - 1 } : r)), 1000);
    return () => window.clearInterval(h);
  }, [reading?.device.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const addCard = (raw: string): boolean => {
    const c = raw.replace(/[\s:-]/g, "").toUpperCase();
    if (!/^[0-9A-Z]{4,32}$/.test(c)) { setErr("卡号只能是 4–32 位的数字和字母"); return false; }
    if (cards.includes(c)) { setErr("这张卡已经在上面了"); return false; }
    if (cards.length >= 5) { setErr("每个人最多 5 张卡"); return false; }
    setCards([...cards, c]);
    setDirty(true);
    setErr(null);
    return true;
  };

  const online = devices.filter((d) => d.state === "Online");
  const readCard = async (device: AccessDeviceDto) => {
    const seq = ++readSeq.current;
    setErr(null);
    setReading({ device, left: 30 });
    try {
      const r = await api.readAccessCard(device.id);
      if (seq !== readSeq.current) return;
      if (r.usedBy && !cards.includes(r.cardNo)) setErr(`卡 ${r.cardNo} 已经是${r.usedBy}的了，先从 TA 那里拿掉`);
      else addCard(r.cardNo);
    } catch (e) {
      if (seq === readSeq.current) setErr((e as Error).message);
    } finally {
      if (seq === readSeq.current) setReading(null);
    }
  };
  const cancelRead = () => { readSeq.current++; setReading(null); };

  const rangeBad = limit === "range" && (!from || !to ? "有效期的开始和结束都要填" : new Date(from) >= new Date(to) ? "有效期的结束要晚于开始" : null);
  const save = async () => {
    if (rangeBad) { setErr(rangeBad); return; }
    setBusy("save");
    setErr(null);
    try {
      take(await api.saveAccessPerson(user.id, {
        cards, allowed,
        validFrom: limit === "range" ? new Date(from).toISOString() : null,
        validTo: limit === "range" ? new Date(to).toISOString() : null,
      }));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    setFaceErr(null);
    try { setPhoto(await shrink(await loadImage(f))); }
    catch (e) { setFaceErr((e as Error).message); }
  };
  const openCamera = async () => {
    setFaceErr(null);
    if (!navigator.mediaDevices?.getUserMedia) { setFaceErr("这个浏览器打不开摄像头（要在现场工作站或者 https 下用），可以上传照片"); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } });
      stream.current = s;
      setCamera(true);
      setPhoto(null);
      window.setTimeout(() => { if (video.current) { video.current.srcObject = s; void video.current.play(); } }, 0);
    } catch (e) { setFaceErr("摄像头没打开：" + (e as Error).message); }
  };
  const snap = async () => {
    if (!video.current) return;
    try { setPhoto(await shrink(video.current)); stopCamera(); }
    catch (e) { setFaceErr((e as Error).message); }
  };
  const sendFace = async () => {
    if (!photo) return;
    if (!consent) { setFaceErr("先勾上「本人已经书面同意录入人脸」"); return; }
    setBusy("face");
    setFaceErr(null);
    try { take(await api.saveAccessFace(user.id, photo, true), dirty); setPhoto(null); setConsent(false); }
    catch (e) { setFaceErr((e as Error).message); } finally { setBusy(null); }
  };
  const run = async (what: string, f: () => Promise<AccessPersonDto>, keep = true) => {
    setBusy(what);
    setErr(null);
    try { take(await f(), keep && dirty); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  const sim = reading?.device.simulated ? reading.device : null;
  return (
    <Modal label="门禁" width={720} onClose={onClose}>
      <Head icon="door_front" image={`${import.meta.env.BASE_URL}access-device.svg`} title={`门禁 · ${user.name}`} sub={tt(`工号 ${user.employeeNo} · 门禁上的人员编号就是工号，名字以账号为准`)} onClose={onClose} />
      <div style={css("max-height: calc(100vh - 260px); overflow: auto")}>
        <Body>
          {!p ? <div className="muted" style={css("padding: 16px 0; font-size: 12.5px")}>{err ?? tt("在读…")}</div> : (
            <>
              {user.disabled ? <div style={css("margin-top: 14px; font-size: 12.5px; color: #BA7517")}>{tt("这个账号停用了：门禁上不留 TA 的卡和人脸；再启用以后自动下发回去。")}</div> : null}
              <div style={css("margin-top: 14px")}>
                <Check on={allowed} onChange={(v) => { setAllowed(v); setDirty(true); }}>{tt("允许开门（不勾就把 TA 的卡和人脸从门禁上拿掉，平台上留着）")}</Check>
              </div>

              <Label text="卡" note={`白卡只用出厂卡号，不往卡里写东西 · ${cards.length} / 5 张`} />
              {cards.map((c) => (
                <div key={c} style={css("display: flex; align-items: center; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 13px")}>
                  <span className="ms line" aria-hidden="true" style={css("font-size: 18px; color: var(--slate)")}>{"badge"}</span>
                  <span className="mono" style={css("flex: 1")}>{c}</span>
                  {p.cards.includes(c) ? null : <span style={css("font-size: 11.5px; color: #BA7517")}>{tt("还没存")}</span>}
                  <button type="button" className="link" style={css("color: var(--red); font-size: 12.5px")} onClick={() => { setCards(cards.filter((x) => x !== c)); setDirty(true); }}>{tt("拿掉")}</button>
                </div>
              ))}
              {reading ? (
                <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 10px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1.5px var(--text); font-size: 13px")}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 20px")}>{"contactless"}</span>
                  <span style={css("flex: 1")}>{tt(`到「${reading.device.name}」上刷一下这张卡… `)}<span className="mono">{`${reading.left} s`}</span></span>
                  {sim ? (
                    <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")}
                      onClick={() => void api.swipeAccessDevice(sim.id, Array.from(crypto.getRandomValues(new Uint8Array(4))).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase(), null).catch((e: Error) => setErr(e.message))}>
                      {tt("模拟刷一张新卡")}
                    </button>
                  ) : null}
                  <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px")} onClick={cancelRead}>{tt("不读了")}</button>
                </div>
              ) : (
                <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 10px")}>
                  <div style={css("width: 220px")}>
                    <TextBox value={typed} onChange={setTyped} label="手动输卡号" mono placeholder="手动输卡号" height={34} />
                  </div>
                  <button type="button" className="btn line" style={css("height: 34px")} disabled={!typed.trim() || cards.length >= 5} onClick={() => { if (addCard(typed)) setTyped(""); }}>{tt("加上")}</button>
                  <span style={css("flex: 1")}></span>
                  {online.length ? online.map((d) => (
                    <button key={d.id} type="button" className="btn line" style={css("height: 34px")} disabled={cards.length >= 5} onClick={() => void readCard(d)}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"contactless"}</span>{tt(online.length > 1 ? `在「${d.name}」读卡` : "读卡")}
                    </button>
                  )) : (
                    <button type="button" className="btn line" style={css("height: 34px; opacity: .45")} disabled title={tt(devices.length ? "没有连着的门禁，读不了卡；可以手动输卡号" : "还没有接门禁（设置 · 门禁里加）；可以先手动输卡号")}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"contactless"}</span>{tt("读卡")}
                    </button>
                  )}
                </div>
              )}

              <Label text="有效期" />
              <div style={css("display: flex; align-items: center; gap: 12px; flex-wrap: wrap")}>
                <div style={css("width: 220px")}>
                  <Seg value={limit} options={[{ id: "always", label: "一直有效" }, { id: "range", label: "只在一段时间" }]} onPick={(v) => { setLimit(v); setDirty(true); }} />
                </div>
                {limit === "range" ? (
                  <>
                    <input type="datetime-local" className="mono" value={from} aria-label={tt("从什么时候")} onChange={(e) => { setFrom(e.target.value); setDirty(true); }}
                      style={css("height: 34px; padding: 0 10px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12.5px")} />
                    <span className="muted">{"–"}</span>
                    <input type="datetime-local" className="mono" value={to} aria-label={tt("到什么时候")} onChange={(e) => { setTo(e.target.value); setDirty(true); }}
                      style={css("height: 34px; padding: 0 10px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge); font-size: 12.5px")} />
                  </>
                ) : null}
              </div>
              <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 12px")}>
                <button type="button" className="btn primary" disabled={!dirty || busy != null} style={css(dirty ? "background: var(--text)" : "background: var(--text); opacity: .45")} onClick={() => void save()}>
                  {tt(busy === "save" ? "在下发…" : "存下来并下发")}
                </button>
                {dirty ? <span style={css("font-size: 11.5px; color: #BA7517")}>{tt("卡、有效期改了还没存")}</span> : null}
              </div>
              <ErrLine text={err} />

              <Label text="人脸" note="个人敏感信息：本人书面同意了才能录；照片加密存在 Runtime 上，只用来下发到门禁" />
              <div style={css("display: flex; gap: 16px; align-items: flex-start")}>
                <div style={css("width: 132px; height: 164px; border-radius: 12px; background: var(--well); display: flex; align-items: center; justify-content: center; overflow: hidden; flex: none")}>
                  {camera ? <video ref={video} muted playsInline style={css("width: 100%; height: 100%; object-fit: cover")} />
                    : photo ? <img src={photo} alt={tt("要下发的照片")} style={css("width: 100%; height: 100%; object-fit: cover")} />
                    : stored ? <img src={stored} alt={tt("录过的人脸照片")} style={css("width: 100%; height: 100%; object-fit: cover")} />
                    : <span className="ms line" aria-hidden="true" style={css("font-size: 40px; color: var(--faint)")}>{p.hasFace ? "how_to_reg" : "face"}</span>}
                </div>
                <div style={css("flex: 1; min-width: 0; font-size: 12.5px")}>
                  <div style={css("font-size: 13px")}>
                    {p.hasFace ? <>{tt("已经录了")}<span className="muted">{p.faceAt ? ` · ${when(p.faceAt)}` : ""}{p.faceBy ? ` · ${p.faceBy}` : ""}</span></> : <span className="muted">{tt("还没有录")}</span>}
                  </div>
                  <div className="muted" style={css("font-size: 11.5px; margin-top: 2px")}>{tt(p.hasFace ? "左边是录进去的照片。要换就重新传一张。" : "正脸、光线均匀、不戴帽子和口罩。照片会自动缩到门禁收得下的大小。")}</div>
                  <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 10px; flex-wrap: wrap")}>
                    <input ref={fileInput} type="file" accept="image/*" style={css("display: none")} onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = ""; }} />
                    <button type="button" className="btn line" style={css("height: 34px")} onClick={() => { stopCamera(); fileInput.current?.click(); }}>
                      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"upload"}</span>{tt("上传照片")}
                    </button>
                    {camera ? (
                      <>
                        <button type="button" className="btn primary" style={css("height: 34px; background: var(--text)")} onClick={() => void snap()}>{tt("拍下来")}</button>
                        <button type="button" className="link" style={css("color: var(--text)")} onClick={stopCamera}>{tt("不拍了")}</button>
                      </>
                    ) : (
                      <button type="button" className="btn line" style={css("height: 34px")} onClick={() => void openCamera()}>
                        <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"photo_camera"}</span>{tt("用摄像头拍")}
                      </button>
                    )}
                    {p.hasFace ? <button type="button" className="link" style={css("color: var(--red)")} disabled={busy != null} onClick={() => void run("delface", () => api.deleteAccessFace(user.id))}>{tt(busy === "delface" ? "在删…" : "删掉人脸")}</button> : null}
                  </div>
                  {photo ? (
                    <div style={css("margin-top: 10px")}>
                      <Check on={consent} onChange={setConsent}>{tt(`${user.name}本人已经书面同意录入人脸`)}</Check>
                      <div style={css("display: flex; align-items: center; gap: 10px; margin-top: 8px")}>
                        <button type="button" className="btn primary" disabled={busy != null} style={css(consent ? "height: 34px; background: var(--text)" : "height: 34px; background: var(--text); opacity: .45")} onClick={() => void sendFace()}>
                          {tt(busy === "face" ? "在下发…" : p.hasFace ? "换成这张并下发" : "录入并下发")}
                        </button>
                        <button type="button" className="link" style={css("color: var(--text)")} onClick={() => { setPhoto(null); setConsent(false); }}>{tt("不要这张")}</button>
                      </div>
                    </div>
                  ) : null}
                  <ErrLine text={faceErr} />
                </div>
              </div>

              <Label text="每台门禁上" note={p.onDevice ? undefined : `现在门禁上不该有 TA：${p.whyNot ?? ""}`} />
              {p.sync.map((s) => (
                <div key={s.deviceId} style={css("display: flex; align-items: baseline; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--line-soft); font-size: 12.5px")}>
                  <span style={{ ...css("width: 8px; height: 8px; border-radius: 50%; flex: none; align-self: center"), background: SYNC_COLOR[s.state] }}></span>
                  <span style={css("font-weight: 500")}>{s.deviceName}</span>
                  <span style={{ color: SYNC_COLOR[s.state] }}>{tt(SYNC_TEXT[s.state])}</span>
                  <span className="muted" style={css("flex: 1; min-width: 0; overflow-wrap: anywhere")}>{s.error ?? (s.at ? when(s.at) : "")}</span>
                </div>
              ))}
              {!p.sync.length ? <div className="muted" style={css("font-size: 12.5px; padding: 4px 0")}>{tt(devices.some((d) => d.enabled) ? "门禁上没有 TA，也不用下发。" : "还没有接门禁（设置 · 门禁里加）。卡和人脸先存着，接上以后自动下发。")}</div> : null}
              {p.sync.length ? (
                <button type="button" className="link" style={css("color: var(--text); font-size: 12.5px; margin-top: 8px")} disabled={busy != null} onClick={() => void run("resync", () => api.resyncAccessPerson(user.id))}>
                  <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{"sync"}</span>{tt(busy === "resync" ? "在下发…" : "重新下发（卡和人脸全部再发一遍）")}
                </button>
              ) : null}

              <Label text="进出记录" note="最近 20 条" />
              <Records list={records} />
            </>
          )}
        </Body>
      </div>
      <Foot left={p && (p.cards.length || p.hasFace) ? (
        <button type="button" className="link" style={css("color: var(--red); font-size: 12.5px")} disabled={busy != null}
          onClick={() => { if (window.confirm(tt(`把 ${user.name} 的卡和人脸都清掉？平台上的和门禁上的都删，不能恢复。`))) void run("clear", () => api.clearAccessPerson(user.id), false); }}>
          {tt(busy === "clear" ? "在清…" : "清掉 TA 的门禁信息")}
        </button>
      ) : undefined}>
        <button type="button" className="btn primary" style={css("background: var(--text)")} onClick={onClose}>{tt("关掉")}</button>
      </Foot>
    </Modal>
  );
}
