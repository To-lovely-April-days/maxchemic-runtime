import { useMemo, useState, type ReactNode } from "react";
import { api } from "../../api/rest";
import type { OneTimePasswordDto, PermissionMatrixDto, UserDto, UserRole } from "../../api/types";
import { css } from "../../design/css";
import { t as tt } from "../../i18n";
import { Body, Check, ErrLine, Foot, Head, Label, Modal, Note, Seg, TextArea, TextBox, copyText, stamp } from "../../app/dialog";
import { SignRow, useSign } from "../../app/sign";
import { ROLES, ROLE_NAMES, useMe } from "../../app/permissions";

/**
 * 管理账号的弹出框（画板 Helm-UserAdd / UserRole / UserReset / UserOff）：都要管理员签名，签名在框的最底下。
 * 一次性密码只在加人、重设后显示这一次，带「复制」。
 * 画板上没做的：绑定工牌、刷工牌后自己设密码、停用时「他手上还有这些」（Runtime 没有这些数据）、企业微信提醒。
 */

export const ROLE_TEXT: Record<UserRole, string> = {
  Viewer: "只能看：什么都能看，不能开始、停止流程，不能改东西（急停照样能按）。",
  Operator: "操作员：能开始、暂停、停止流程，回复等待，确认报警，调试设备；不能改项目。",
  Engineer: "工艺员：操作员能做的都能做，还能改项目、屏蔽报警、看审计记录。",
  Admin: "管理员：什么都能做，还能管理账号、改报警规则。",
};

export const ROLE_OPTIONS = ROLES.map((r) => ({ id: r, label: ROLE_NAMES[r] }));

/** 「李工 · 李娜」 */
export function fullName(u: UserDto): string {
  return u.shortName && u.shortName !== u.name ? `${u.shortName} · ${u.name}` : u.name;
}

/** 「李工 · 李娜 · 工号 HT-0217 · 工艺部」 */
export function idLine(u: UserDto): string {
  return [fullName(u), `工号 ${u.employeeNo}`, u.department].filter(Boolean).join(" · ");
}

function SignButton({ ok, busy, label, onClick }: { ok: boolean; busy: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn primary" disabled={busy} style={css(ok ? "background: var(--text)" : "background: var(--text); opacity: .45")} onClick={onClick}>
      <span className="ms" aria-hidden="true" style={css("font-size: 18px;")}>{"draw"}</span>
      {busy ? tt("正在签…") : tt(label)}
    </button>
  );
}

/** 一次性密码：只显示这一次，带复制 */
export function OneTime({ r }: { r: OneTimePasswordDto }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  if (!r.oneTimePassword) return null;
  return (
    <>
      <div style={css("display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1.5px var(--text)")}>
        <span className="ms" aria-hidden="true" style={css("font-size: 20px; color: #16181D;")}>{"key"}</span>
        <span className="mono" style={css("font-size: 18px; font-weight: 600; letter-spacing: .05em; flex: 1; user-select: all")}>{r.oneTimePassword}</span>
        <button type="button" className="link" style={css("font-size: 12px; color: var(--text)")}
          onClick={() => void copyText(r.oneTimePassword!).then(setCopied)}>
          <span className="ms" aria-hidden="true" style={css("font-size: 15px;")}>{copied ? "check" : "content_copy"}</span>
          {copied ? tt("复制了") : copied === false ? tt("没复制上，自己抄一下") : tt("复制")}
        </button>
      </div>
      <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 6px")}>
        {tt(`只显示这一次，关掉就看不到了 · 第一次登录必须改${r.expiresAt ? ` · ${stamp(r.expiresAt).slice(0, 16)} 前不用就失效` : ""}`)}
      </div>
    </>
  );
}

function Done({ title, line, r, onClose }: { title: string; line: string; r: OneTimePasswordDto; onClose: () => void }) {
  return (
    <Modal label={title} onClose={onClose}>
      <Head icon="check_circle" title={title} sub={tt(line)} onClose={onClose} />
      <Body>
        {r.oneTimePassword ? (
          <>
            <Label text="一次性密码" note="当面告诉 TA，TA 登录后马上改" first />
            <OneTime r={r} />
          </>
        ) : (
          <div style={css("margin-top: 14px; font-size: 13px")}>{tt("好了。")}</div>
        )}
      </Body>
      <Foot>
        <button type="button" className="btn primary" style={css("background: var(--text)")} onClick={onClose}>{tt(r.oneTimePassword ? "记下了，关掉" : "关掉")}</button>
      </Foot>
    </Modal>
  );
}

// ---- 加一个人（Helm-UserAdd） ----

export function AddUserDialog({ onClose, onChanged }: { onClose: () => void; onChanged: (u: UserDto) => void }) {
  const me = useMe();
  const s = useSign();
  const [name, setName] = useState("");
  const [short, setShort] = useState("");
  const [no, setNo] = useState("");
  const [dept, setDept] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("Operator");
  const [remote, setRemote] = useState(false);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<OneTimePasswordDto | null>(null);
  if (!me) return null;
  if (done) return <Done title={`加好了：${done.user.name}`} line={`${ROLE_NAMES[done.user.role]} · 工号 ${done.user.employeeNo}`} r={done} onClose={onClose} />;
  const missing = !name.trim() ? "要填姓名" : !no.trim() ? "要填工号" : null;
  const ok = !missing && !!s.password && !s.busy;
  const go = async () => {
    setTried(true);
    if (!ok) return;
    let res: OneTimePasswordDto | null = null;
    await s.submit(async (sig) => {
      res = await api.createUser({ name: name.trim(), shortName: short.trim() || null, employeeNo: no.trim(), department: dept.trim() || null, phone: phone.trim() || null, role, allowRemote: remote, email: email.trim() || null }, sig);
    }, () => {
      if (!res) return;
      onChanged((res as OneTimePasswordDto).user);
      setDone(res);
    });
  };
  const where = remote ? "现场工作站和办公室电脑能用" : "只能在现场工作站用";
  return (
    <Modal label="加一个人" onClose={onClose}>
      <Head icon="person_add" title="加一个人" sub={tt("加完 TA 会出现在列表里；签名密码 TA 第一次签名时自己设")} onClose={onClose} />
      <Body>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
          <div><Label text="姓名" /><TextBox value={name} onChange={setName} label="姓名" autoFocus bad={tried && !name.trim()} /></div>
          <div><Label text="工号" note="登录用" /><TextBox value={no} onChange={setNo} label="工号" mono bad={tried && !no.trim()} /></div>
        </div>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px")}>
          <div><Label text="称呼" note="选填" /><TextBox value={short} onChange={setShort} label="称呼" placeholder="比如 张工" /></div>
          <div><Label text="部门" note="选填" /><TextBox value={dept} onChange={setDept} label="部门" /></div>
          <div><Label text="手机" note="选填" /><TextBox value={phone} onChange={setPhone} label="手机" mono /></div>
        </div>
        <Label text="邮箱" note="选填 · 通知发给这个人时用（手机号用来在群里 @ 他）" />
        <TextBox value={email} onChange={setEmail} label="邮箱" mono placeholder="name@example.com" />
        <Label text="角色" />
        <Seg value={role} options={ROLE_OPTIONS} onPick={setRole} />
        <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px")}>{tt(ROLE_TEXT[role])}</div>
        <Label text="在哪能用" />
        <div>
          <Check on disabled title="现场工作站总是能用">{tt("现场工作站")}</Check>
          <Check on={remote} onChange={setRemote}>{tt("办公室电脑")}</Check>
        </div>
        <Label text="第一次登录" />
        <div style={css("display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line)")}>
          <span className="ms line" aria-hidden="true" style={css("font-size: 20px; color: var(--slate);")}>{"key"}</span>
          <div style={css("flex: 1; font-size: 12.5px")}>
            <div>{tt("加好以后生成一次性密码")}</div>
            <div style={css("font-size: 11.5px; color: var(--muted)")}>{tt("只显示一次 · 第一次登录必须改 · 过一段时间不用就失效")}</div>
          </div>
        </div>
        <SignRow s={s} me={me} note="加人要管理员签名" onEnter={() => void go()} />
        <ErrLine text={tried && missing ? missing : s.error} />
      </Body>
      <Note>{tt(`会记进审计：${me.user.name} · 加了 ${name.trim() || "……"}（${ROLE_NAMES[role]}）· ${where}。`)}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("取消")}</button>
        <SignButton ok={ok} busy={s.busy} label="签名并加上" onClick={() => void go()} />
      </Foot>
    </Modal>
  );
}

// ---- 改资料（名字、部门、在哪能用） ----

export function EditUserDialog({ user, onClose, onChanged }: { user: UserDto; onClose: () => void; onChanged: (u: UserDto) => void }) {
  const me = useMe();
  const s = useSign();
  const [name, setName] = useState(user.name);
  const [short, setShort] = useState(user.shortName ?? "");
  const [dept, setDept] = useState(user.department ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const [remote, setRemote] = useState(user.allowRemote);
  if (!me) return null;
  const ok = !!name.trim() && !!s.password && !s.busy;
  const go = async () => {
    if (!ok) return;
    let res: UserDto | null = null;
    await s.submit(async (sig) => { res = await api.updateUser(user.id, { name: name.trim(), shortName: short.trim() || null, department: dept.trim() || null, phone: phone.trim() || null, allowRemote: remote, email: email.trim() }, sig); }, () => {
      if (res) onChanged(res);
      onClose();
    });
  };
  return (
    <Modal label={`改${user.name}的资料`} onClose={onClose}>
      <Head icon="edit" title={`改${user.name}的资料`} sub={tt(`工号 ${user.employeeNo}（工号不能改）`)} onClose={onClose} />
      <Body>
        <div style={css("display: grid; grid-template-columns: 1fr 1fr; gap: 14px")}>
          <div><Label text="姓名" /><TextBox value={name} onChange={setName} label="姓名" autoFocus /></div>
          <div><Label text="称呼" note="选填" /><TextBox value={short} onChange={setShort} label="称呼" /></div>
          <div><Label text="部门" note="选填" /><TextBox value={dept} onChange={setDept} label="部门" /></div>
          <div><Label text="手机" note="选填" /><TextBox value={phone} onChange={setPhone} label="手机" mono /></div>
        </div>
        <Label text="邮箱" note="选填 · 通知发给这个人时用（手机号用来在群里 @ 他）" />
        <TextBox value={email} onChange={setEmail} label="邮箱" mono placeholder="name@example.com" />
        <Label text="在哪能用" />
        <div>
          <Check on disabled title="现场工作站总是能用">{tt("现场工作站")}</Check>
          <Check on={remote} onChange={setRemote}>{tt("办公室电脑")}</Check>
        </div>
        {user.allowRemote && !remote && user.onlineWhere.some((w) => w !== "现场工作站") ? (
          <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px")}>{tt("TA 现在在办公室电脑上登录着，改了以后那边会被退出。")}</div>
        ) : null}
        <SignRow s={s} me={me} onEnter={() => void go()} />
        <ErrLine text={s.error} />
      </Body>
      <Note>{tt(`会记进审计：${me.user.name} · 改了 ${user.name} 的资料 · 改了哪几项。`)}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不改了")}</button>
        <SignButton ok={ok} busy={s.busy} label="签名并改" onClick={() => void go()} />
      </Foot>
    </Modal>
  );
}

// ---- 改角色（Helm-UserRole） ----

type Until = "forever" | "week" | "date";

function plusDays(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(18, 0, 0, 0);
  return d;
}
function localInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 这个角色换成那个角色，多出 / 少了哪些权限（按权限表算） */
function diff(matrix: PermissionMatrixDto | null, from: UserRole, to: UserRole) {
  const gain: string[] = [];
  const lose: string[] = [];
  for (const r of matrix?.rows ?? []) {
    const a = r.cells[from];
    const b = r.cells[to];
    const tag = b === "sign" || a === "sign" ? "（要签名）" : r.where === "field" ? "（只能在现场）" : "";
    if (a === "no" && b !== "no") gain.push(r.action + tag);
    if (a !== "no" && b === "no") lose.push(r.action + tag);
  }
  return { gain, lose };
}

function DiffLine({ sign, text }: { sign: "+" | "−"; text: string }) {
  return (
    <div style={css("display: flex; gap: 10px; padding: 6px 0; font-size: 12.5px; border-bottom: 1px solid var(--line-soft)")}>
      <span className="mono" style={css(sign === "+" ? "color: #1D9E75; font-weight: 700; width: 12px" : "color: #C42626; font-weight: 700; width: 12px")}>{sign}</span>
      {tt(text)}
    </div>
  );
}

export function RoleDialog({ user, matrix, preset, onClose, onChanged }: {
  user: UserDto; matrix: PermissionMatrixDto | null; preset?: UserRole; onClose: () => void; onChanged: (u: UserDto) => void;
}) {
  const me = useMe();
  const s = useSign();
  const [role, setRole] = useState<UserRole>(preset ?? user.role);
  const [until, setUntil] = useState<Until>("forever");
  const [date, setDate] = useState(() => localInput(plusDays(7)));
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const d = useMemo(() => diff(matrix, user.role, role), [matrix, user.role, role]);
  if (!me) return null;
  const untilAt: Date | null = until === "forever" ? null : until === "week" ? plusDays(7) : date ? new Date(date) : null;
  const problem = role === user.role && !user.roleUntil ? "角色没变" : !reason.trim() ? "要写为什么改" : until === "date" && (!untilAt || untilAt.getTime() <= Date.now()) ? "到期时间要在以后" : null;
  const ok = !problem && !!s.password && !s.busy;
  const go = async () => {
    setTried(true);
    if (!ok) return;
    let res: UserDto | null = null;
    await s.submit(async (sig) => { res = await api.changeRole(user.id, role, untilAt ? untilAt.toISOString() : null, reason.trim(), sig); }, () => {
      if (res) onChanged(res);
      onClose();
    });
  };
  const back = user.roleUntil && user.revertTo ? user.revertTo : user.role;
  const who = user.shortName || user.name;
  return (
    <Modal label={`改${user.name}的角色`} onClose={onClose}>
      <Head icon="manage_accounts" title={`改${user.name}的角色`} sub={tt(idLine(user))} onClose={onClose} />
      <Body>
        <Label text="角色" />
        <div style={css("display: flex; align-items: center; gap: 14px")}>
          <span style={css("font-size: 14px; color: var(--muted)")}>{tt(ROLE_NAMES[user.role])}</span>
          <span className="ms" aria-hidden="true" style={css("font-size: 18px; color: var(--muted);")}>{"arrow_forward"}</span>
          <div style={css("flex: 1")}><Seg value={role} options={ROLE_OPTIONS} onPick={setRole} /></div>
        </div>
        {user.roleUntil ? (
          <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px")}>
            {tt(`现在是临时的：到 ${stamp(user.roleUntil).slice(0, 16)} 自动改回${ROLE_NAMES[user.revertTo ?? user.role]}`)}
          </div>
        ) : null}
        {role !== user.role ? (
          <>
            {d.gain.length ? <Label text={`${who}会多出这些权限`} /> : null}
            {d.gain.map((x) => <DiffLine key={x} sign="+" text={x} />)}
            {d.lose.length ? <Label text={`${who}会少了这些权限`} /> : null}
            {d.lose.map((x) => <DiffLine key={x} sign="−" text={x} />)}
            {!matrix ? <div style={css("font-size: 12px; color: var(--muted); margin-top: 8px")}>{tt("正在取权限表…")}</div> : null}
          </>
        ) : null}
        <Label text="多久" note="临时的到时间自动改回" />
        <Seg value={until} options={[{ id: "forever", label: "一直" }, { id: "week", label: "7 天" }, { id: "date", label: "到某天" }]} onPick={setUntil} />
        {until === "date" ? (
          <div style={css("margin-top: 8px; width: 260px")}>
            <span style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge)")}>
              <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} aria-label={tt("到哪天")}
                style={css("flex: 1; border: 0; outline: 0; background: transparent; font: inherit; font-size: 13px")} />
            </span>
          </div>
        ) : null}
        <Label text="为什么改" note="必填" />
        <TextArea value={reason} onChange={setReason} label="为什么改" minHeight={44} />
        <SignRow s={s} me={me} onEnter={() => void go()} />
        <ErrLine text={tried && problem ? problem : s.error} />
      </Body>
      <Note>
        {tt(`改了马上生效，${who}下次点按钮就按新角色。`)}
        {untilAt ? tt(`到 ${stamp(untilAt).slice(0, 16)} 自动改回${ROLE_NAMES[back]}。`) : ""}
      </Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不改了")}</button>
        <SignButton ok={ok} busy={s.busy} label="签名并改" onClick={() => void go()} />
      </Foot>
    </Modal>
  );
}

// ---- 重设密码（Helm-UserReset） ----

export function ResetDialog({ user, onClose, onChanged }: { user: UserDto; onClose: () => void; onChanged: (u: UserDto) => void }) {
  const me = useMe();
  const s = useSign();
  const [login, setLogin] = useState(true);
  const [sign, setSign] = useState(false);
  const [others, setOthers] = useState(true);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<OneTimePasswordDto | null>(null);
  if (!me) return null;
  const who = user.shortName || user.name;
  if (done) return <Done title={`重设好了：${user.name}`} line={[login ? "登录密码换成了一次性密码" : "", sign ? `签名密码清掉了，${who}下次签名时自己设` : ""].filter(Boolean).join(" · ")} r={done} onClose={onClose} />;
  const problem = !login && !sign ? "勾一个要重设的" : null;
  const ok = !problem && !!s.password && !s.busy;
  const go = async () => {
    setTried(true);
    if (!ok) return;
    let res: OneTimePasswordDto | null = null;
    await s.submit(async (sig) => { res = await api.resetUser(user.id, { login, sign, logoutOthers: others }, sig); }, () => {
      if (res) {
        onChanged((res as OneTimePasswordDto).user);
        setDone(res);
      }
    });
  };
  const what = [login ? "登录密码" : "", sign ? "签名密码" : ""].filter(Boolean).join("和");
  return (
    <Modal label={`重设${user.name}的密码`} onClose={onClose}>
      <Head icon="lock_reset" title={`重设${user.name}的密码`} sub={tt(idLine(user))} onClose={onClose} />
      <Body>
        <Label text="重设什么" />
        <div>
          <Check on={login} onChange={setLogin}>{tt("登录密码")}</Check>
          <Check on={sign} onChange={setSign}>{tt("签名密码")}</Check>
        </div>
        <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px")}>{tt(`签名密码和登录密码分开，只有${who}自己忘了签名密码才勾；勾了以后${who}下次签名时自己设一个新的。`)}</div>
        {login ? (
          <>
            <Label text={`怎么给${who}新密码`} />
            <div style={css("display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; background: #F2F3F6")}>
              <span style={css("width: 18px; height: 18px; border-radius: 50%; box-shadow: inset 0 0 0 5.5px var(--text); flex: none; margin-top: 1px")}></span>
              <div style={css("font-size: 13px")}>
                <b>{tt(`生成一次性密码，当面告诉${who}`)}</b>
                <div style={css("font-size: 11.5px; color: var(--muted); font-weight: 400")}>{tt(`签名以后显示，只显示一次 · ${who}登录后必须马上改`)}</div>
              </div>
            </div>
          </>
        ) : null}
        <div style={css("margin-top: 10px")}>
          <Check small on={others} onChange={setOthers}>
            <span>
              {tt(`把${who}在其他电脑上的登录都退出`)}
              <span style={css("display: block; font-size: 11px; color: var(--muted)")}>
                {user.online ? tt(`现在在 ${user.onlineWhere.join("、")} 登录着`) : tt("现在没有登录着")}
              </span>
            </span>
          </Check>
        </div>
        <SignRow s={s} me={me} onEnter={() => void go()} />
        <ErrLine text={tried && problem ? problem : s.error} />
      </Body>
      <Note>{tt(`记进审计：${me.user.name} · 重设了${user.name}的${what || "……"}${login ? " · 一次性密码不记录" : ""}。`)}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("取消")}</button>
        <SignButton ok={ok} busy={s.busy} label="签名并重设" onClick={() => void go()} />
      </Foot>
    </Modal>
  );
}

// ---- 停用（Helm-UserOff） ----

export function DisableDialog({ user, onClose, onChanged }: { user: UserDto; onClose: () => void; onChanged: (u: UserDto) => void }) {
  const me = useMe();
  const s = useSign();
  const [when, setWhen] = useState<"now" | "date">("now");
  const [date, setDate] = useState(() => localInput(plusDays(1)));
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  if (!me) return null;
  const who = user.shortName || user.name;
  const at = when === "date" && date ? new Date(date) : null;
  const problem = !reason.trim() ? "要写原因" : when === "date" && (!at || at.getTime() <= Date.now()) ? "停用的时间要在以后" : null;
  const ok = !problem && !!s.password && !s.busy;
  const go = async () => {
    setTried(true);
    if (!ok) return;
    let res: UserDto | null = null;
    await s.submit(async (sig) => { res = await api.disableUser(user.id, reason.trim(), at ? at.toISOString() : null, sig); }, () => {
      if (res) onChanged(res);
      onClose();
    });
  };
  return (
    <Modal label={`停用${user.name}的账号`} onClose={onClose}>
      <Head icon="person_off" title={`停用${user.name}的账号`} sub={tt(idLine(user))} onClose={onClose} />
      <Body>
        <div style={css("margin-top: 12px; padding: 12px 14px; border-radius: 12px; background: #F7F8FA; font-size: 12.5px; line-height: 1.7")}>
          {tt(`停用不是删除：${who}做过的运行、签过的名、审计记录都留着，名字后面标「已停用」。随时可以再启用。`)}
        </div>
        <Label text="什么时候停用" />
        <Seg value={when} options={[{ id: "now", label: "马上" }, { id: "date", label: "到某天" }]} onPick={setWhen} />
        {when === "date" ? (
          <div style={css("margin-top: 8px; width: 260px")}>
            <span style={css("display: flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--edge)")}>
              <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} aria-label={tt("哪天停用")}
                style={css("flex: 1; border: 0; outline: 0; background: transparent; font: inherit; font-size: 13px")} />
            </span>
          </div>
        ) : null}
        <div style={css("font-size: 11.5px; color: var(--muted); margin-top: 4px")}>
          {when === "now" ? tt(`马上：${who}${user.online ? "现在登录着的会被退出" : "以后登录不了"}。`) : tt(`到时间自动停用，登录着的会被退出；之前照常能用。`)}
        </div>
        <Label text="原因" note="必填" />
        <TextArea value={reason} onChange={setReason} label="原因" minHeight={44} />
        <SignRow s={s} me={me} onEnter={() => void go()} />
        <ErrLine text={tried && problem ? problem : s.error} />
      </Body>
      <Note>{tt(`记进审计：${me.user.name} · 停用了${user.name} · 原因。`)}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("不停用")}</button>
        <SignButton ok={ok} busy={s.busy} label="签名并停用" onClick={() => void go()} />
      </Foot>
    </Modal>
  );
}

// ---- 再启用 ----

export function EnableDialog({ user, onClose, onChanged }: { user: UserDto; onClose: () => void; onChanged: (u: UserDto) => void }) {
  const me = useMe();
  const s = useSign();
  if (!me) return null;
  const ok = !!s.password && !s.busy;
  const go = async () => {
    if (!ok) return;
    let res: UserDto | null = null;
    await s.submit(async (sig) => { res = await api.enableUser(user.id, sig); }, () => {
      if (res) onChanged(res);
      onClose();
    });
  };
  const pending = !user.disabled && user.disableAt;
  const line: ReactNode = pending
    ? tt(`原来定了 ${stamp(user.disableAt).slice(0, 16)} 停用，再启用就不停了。`)
    : tt(`${user.disabledAt ? `${stamp(user.disabledAt).slice(0, 16)} ` : ""}${user.disabledBy ? `${user.disabledBy} ` : ""}停用的${user.disableReason ? `：${user.disableReason}` : ""}`);
  return (
    <Modal label={`再启用${user.name}`} onClose={onClose}>
      <Head icon="person_check" title={pending ? `不停用${user.name}了` : `再启用${user.name}`} sub={tt(idLine(user))} onClose={onClose} />
      <Body>
        <div style={css("margin-top: 12px; padding: 12px 14px; border-radius: 12px; background: #F7F8FA; font-size: 12.5px; line-height: 1.7")}>
          {line}
          <br />
          {tt("启用以后用原来的工号和密码就能登录，角色不变。")}
        </div>
        <SignRow s={s} me={me} onEnter={() => void go()} />
        <ErrLine text={s.error} />
      </Body>
      <Note>{tt(`记进审计：${me.user.name} · 启用了${user.name}。`)}</Note>
      <Foot>
        <button type="button" className="btn line" onClick={onClose}>{tt("取消")}</button>
        <SignButton ok={ok} busy={s.busy} label="签名并启用" onClick={() => void go()} />
      </Foot>
    </Modal>
  );
}
