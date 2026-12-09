import type { FlowRunDto, InteractionOptionDto } from "../../api/types";
import { api } from "../../api/rest";
import { SignDialog } from "../../app/sign";
import { t as tt } from "../../i18n";

/**
 * 停止整个流程要签名（画板 Helm-SignStop）：写原因、输签名密码。
 * 流程运行页、工艺画布的「停止」按钮，和等待 / 出错时选「停止」「中止」「安全停止」都用它。
 * 画板上「停下以后，设备 走关机流程 / 保持现在的样子」：Runtime 的停止没有这个选项，不显示。
 */
export function StopRunDialog({ run, option, interactionId, onClose, onDone }: {
  run: FlowRunDto; option?: InteractionOptionDto; interactionId?: string; onClose: () => void; onDone?: (r: FlowRunDto | null) => void;
}) {
  const steps = run.activeNodes.filter((n) => !n.background).map((n) => `「${n.displayName}」`).join("、");
  const where = [run.flowName, steps ? `现在在${steps}` : null, `做完 ${run.completedNodes} / ${run.totalNodes} 步`].filter(Boolean).join(" · ");
  return (
    <SignDialog
      title={option ? `${option.label}：停止整个流程，要签名` : "停止整个流程，要签名"}
      sub={tt(where)}
      warn={tt("停了就不能接着跑，只能从头再开始一次。")}
      action="停止整个流程"
      reasonLabel="为什么停"
      reasonRequired
      confirm="签名并停止"
      cancel="不停了"
      danger
      footNote="急停不用签名，直接按机器上的红按钮"
      onSign={async (signature, reason) => {
        if (option && interactionId) {
          await api.respond(interactionId, option.id, { signature, reason });
          onDone?.(null);
        } else {
          // 先停，再通知（`onDone?.(await …)` 在没给 onDone 时整个不执行，停止请求就发不出去）
          const r = await api.stopRun(run.runId, { signature, reason });
          onDone?.(r);
        }
      }}
      onClose={onClose}
    />
  );
}
