import { Fragment, type ReactNode } from "react";

/**
 * A translated text with elements in its {name} places (e.g. a <bdi> around
 * an email or catalog number inside a Hebrew sentence). Pass the text without
 * vars (`t("key")`), so its {name} places are still there; a name missing
 * from `values` stays as written.
 */
export function fillInNodes(text: string, values: Record<string, ReactNode>): ReactNode {
  const parts = text.split(/\{(\w+)\}/g);
  return parts.map((part, i) => {
    if (i % 2 === 0) return part ? <Fragment key={i}>{part}</Fragment> : null;
    return <Fragment key={i}>{part in values ? values[part] : `{${part}}`}</Fragment>;
  });
}
