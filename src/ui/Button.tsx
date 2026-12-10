import type { ButtonHTMLAttributes } from "react";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  block?: boolean;
};

export function Button(p: ButtonProps) {
  const { variant = "secondary", block = false, className, type = "button", ...rest } = p;
  const cls = ["btn", `btn--${variant}`, block ? "btn--block" : "", className ?? ""]
    .filter((c) => c.length > 0)
    .join(" ");
  return <button {...rest} type={type} className={cls} />;
}
