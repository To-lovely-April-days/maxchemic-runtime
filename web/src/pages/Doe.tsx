import { useEffect, useState } from "react";
import { api } from "../api/rest";
import { useRouteParam } from "../app/router";
import { css } from "../design/css";
import { t as tt } from "../i18n";
import { DoeDetail } from "./doe/Detail";
import { DoeList } from "./doe/List";
import { DoeNew } from "./doe/New";

/** DOE：#/doe 列表；#/doe/new 新建；#/doe/<ID> 草稿打开编辑，开始过的打开详情。 */
export function Doe() {
  const id = useRouteParam();
  const [kind, setKind] = useState<"draft" | "detail" | "missing" | null>(null);
  // 草稿开始以后地址不变（只多一个 ?started=…）：整串地址变了就重新看一次是草稿还是开始过的
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => setHash(location.hash);
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  useEffect(() => {
    setKind(null);
    if (!id || id === "new") return;
    api.doe(id).then((d) => setKind(d.status === "Draft" ? "draft" : "detail"), () => setKind("missing"));
  }, [id, hash]);
  if (!id) return <DoeList />;
  if (id === "new") return <DoeNew key="new" id="new" />;
  if (kind === "draft") return <DoeNew key={id} id={id} />;
  if (kind === "detail") return <DoeDetail key={id} id={id} />;
  return <main className="page"><div className="muted" style={css("padding: 20px")}>{tt(kind === "missing" ? "没有这个 DOE" : "在读…")}</div></main>;
}
