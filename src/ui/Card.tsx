import type { ReactNode } from "react";

export interface CardProps {
  title?: string;
  eyebrow?: string;
  children: ReactNode;
  className?: string;
  as?: "section" | "article" | "div";
}

export function Card(p: CardProps) {
  const Tag = p.as ?? "section";
  const cls = ["card", "glass", p.className ?? ""].filter((c) => c.length > 0).join(" ");
  return (
    <Tag className={cls}>
      {p.title !== undefined || p.eyebrow !== undefined ? (
        <header className="card__head">
          {p.eyebrow !== undefined ? <p className="eyebrow">{p.eyebrow}</p> : null}
          {p.title !== undefined ? <h2 className="card__title">{p.title}</h2> : null}
        </header>
      ) : null}
      {p.children}
    </Tag>
  );
}
