import { cloneElement, useId } from "react";
import type { ReactElement } from "react";

export interface FieldProps {
  label: string;
  hint?: string;
  children: ReactElement;
}

type ControlProps = { id?: string; "aria-describedby"?: string };

/** Associates a visible label (and optional hint) with the single control passed as child. */
export function Field(p: FieldProps) {
  const autoId = useId();
  const child = p.children as ReactElement<ControlProps>;
  const id = child.props.id ?? autoId;
  const hintId = `${id}-hint`;
  const describedBy = [child.props["aria-describedby"], p.hint !== undefined ? hintId : undefined]
    .filter((x): x is string => typeof x === "string" && x.length > 0)
    .join(" ");
  const control = cloneElement(child, {
    id,
    ...(describedBy.length > 0 ? { "aria-describedby": describedBy } : {}),
  });
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {p.label}
      </label>
      {control}
      {p.hint !== undefined ? (
        <p className="field__hint" id={hintId}>
          {p.hint}
        </p>
      ) : null}
    </div>
  );
}
