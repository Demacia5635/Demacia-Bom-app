import type { ProductionFile } from "../../../util/workOrders/productionFiles";
import { strings } from "./files.strings";

type Key = keyof typeof strings.en;

/** The date as the team writes it (Israel time). */
export const fileDate = (value?: string) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("en-GB", { timeZone: "Asia/Jerusalem" }) : "";
};

/** The state in words: "pending" looks like a warning, never like Up to date. */
export function stateText(file: ProductionFile, t: (key: Key, vars?: Record<string, string>) => string): { text: string; tone: "ok" | "warn" | "muted" | "bad" } {
  const by = file.decidedBy?.trim();
  const vars = { name: by ?? "", date: fileDate(file.decidedAt) };
  if (file.state === "pending") return { text: t("statePending"), tone: "warn" };
  if (file.state === "current") return { text: by ? t("stateCurrentBy", vars) : t("stateCurrent"), tone: "ok" };
  if (file.state === "old") return { text: by ? t("stateOldBy", vars) : t("stateOld"), tone: "muted" };
  return { text: by ? t("stateObsoleteBy", vars) : t("stateObsolete"), tone: "bad" };
}

