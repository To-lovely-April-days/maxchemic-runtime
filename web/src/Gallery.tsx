import { lazy, Suspense } from "react";

// 对照用：#board=Helm-Login 原样显示设计稿画板（转出来的组件，演示数据），和做好的页面放在一起比。
const boards = import.meta.glob("./design/Helm-*.tsx");

export function Gallery({ name }: { name: string }) {
  const load = boards[`./design/${name}.tsx`];
  if (!load) return <div style={{ padding: 32 }}>没有画板「{name}」。有：{Object.keys(boards).map((k) => k.slice(9, -4)).join("、")}</div>;
  const Board = lazy(load as () => Promise<{ default: React.ComponentType }>);
  return (
    <div style={{ padding: 24 }}>
      <Suspense fallback={null}>
        <Board />
      </Suspense>
    </div>
  );
}
