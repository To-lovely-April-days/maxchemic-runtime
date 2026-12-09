/**
 * 界面上的字。设计稿转出来的组件里，带中文的字都经过 t()。
 * 现在只有中文：原样返回。以后加英文时在这里查表（和 htlab-helm 一样按原文做键）。
 */
export function t(s: string): string {
  return s;
}
