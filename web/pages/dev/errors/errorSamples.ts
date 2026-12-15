/**
 * Every problem message people can meet on the website (and the shared ones
 * the extension panel shows too), made by the real code with sample names and
 * numbers: the development page #/dev/errors shows them in both languages.
 * Not in the production build (App.tsx loads the page only in development).
 */
import { ApiRequestError } from "../../../../shared/util/api/ApiService";
import { CheckFailed, describeError } from "../../../../shared/util/api/friendlyError";
import { strings as apiStrings } from "../../../../shared/util/api/api.strings";
import { workOrderLines, type BomTree } from "../../../../shared/util/bom/bomTree";
import type { BomModel } from "../../../../shared/util/misc/models";
import { checkCatalogTree, type CatalogNode } from "../../../../shared/util/parts/catalogNumbers";
import { catalogProblemText } from "../../../../shared/util/parts/parts.strings";
import { workOrderCatalogProblems } from "../../../../shared/util/parts/workOrderCatalog";
import { cncProblemText } from "../../../../shared/util/workOrders/workOrders.strings";
import { isolate } from "../../../../shared/i18n/language";
import type { TrailStep } from "../../../../shared/util/debug/trail";
import { errorNote } from "../../../util/errorToast";
import { strings as bomStrings } from "../../bom/bom.strings";
import { strings as bomsStrings } from "../../boms/boms.strings";
import { strings as partsStrings } from "../../parts/searchParts/searchParts.strings";
import { strings as workOrderStrings } from "../../workOrder/workOrder.strings";
import { strings as hooksStrings } from "../../../hooks/hooks.strings";
import { strings as utilStrings } from "../../../util/util.strings";
import { strings as authStrings } from "../../../auth/auth.strings";
import { pickMessage } from "../../../auth/sharedAccount";

export interface ErrorSample {
  /** What it's about, for the page's headings. */
  area: string;
  /** When it shows up (English, for the reviewer). */
  when: string;
  /** The error box's bold first line, if it has one. */
  title?: () => string;
  /** The text, made in the language now (the page calls it once per language). */
  text: () => string;
}

const api = (message: string, status: number, code: string, about?: ApiRequestError["about"]) =>
  new ApiRequestError(message, status, { code, about });

// ---- Work order form: the checks before a work order is made.
const notCreated = (err: unknown) => errorNote(bomStrings.t("workOrderNotCreated"), err, "Creating a work order");
const partVars = () => ({ name: isolate("Top plate"), catalog: isolate("2710-4201") });

/** The form's catalog-number message, as WorkOrderForm makes it (first five problems). */
function catalogList(): string {
  const p = (id: string, name: string, number: string): CatalogNode => ({ id, name, number, isAssembly: false, exempt: false, children: [] });
  const root: CatalogNode = {
    id: "drive", name: "Drive module", number: "2710-4200", isAssembly: true, exempt: false,
    children: [p("plate", "Top plate", "2710-4210"), p("spacer", "Spacer 6 mm", ""), p("gusset", "Corner gusset", "2710-5001")],
  };
  const problems = workOrderCatalogProblems(root);
  const lines = problems.map((x) => `• "${isolate(root.children.find((c) => c.id === x.id)?.name ?? root.name)}": ${catalogProblemText(x)}`);
  return `${bomStrings.t("catalogNeedsFixing")}\n${lines.join("\n")}`;
}

/** A tree with the given BOMs (for workOrderLines' own errors). */
function tree(boms: Record<string, Partial<BomModel>>): BomTree {
  const all = new Map(Object.entries(boms).map(([id, b]) => [id, { id, name: id, parts: [], subAssemblies: [], ...b } as BomModel]));
  const root = all.get("top")!;
  all.delete("top");
  return { rootId: "top", root, boms: all, parts: new Map() };
}
const thrown = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (err) {
    return err;
  }
  return null;
};

// ---- Catalog numbers: one tree with every rule broken once.
function catalogSamples(): ErrorSample[] {
  const part = (id: string, number: string): CatalogNode => ({ id, name: id, number, isAssembly: false, exempt: false, children: [] });
  const asm = (id: string, number: string, children: CatalogNode[] = []): CatalogNode => ({ id, name: id, number, isAssembly: true, exempt: false, children });
  const all = () => {
    const s2 = asm("Gearbox", "2710-1110", [asm("Shaft kit", "2710-1120"), part("Far bracket", "2710-1141")]);
    const s1 = asm("Drive module", "2710-1100", [s2, asm("Encoder mount", "2710-1130"), part("Spacer A", "2710-1102"), part("Spacer B", "2710-1102")]);
    const root = asm("Robot", "2710-1000", [
      s1,
      part("Bumper block", ""),
      part("Top plate", "abc"),
      part("Old bracket", "2711-1101"),
      part("Corner gusset", "2710-1010"),
      part("Belt cover", "2710-2001"),
      part("Wheel axle", "2710-1101"),
      asm("Intake", "2710-1201"),
      asm("Climber", "2710-1110"),
      asm("Shooter", "2710-2100"),
    ]);
    return [
      ...checkCatalogTree(root),
      ...checkCatalogTree(asm("Swerve module", "")),
      ...checkCatalogTree(asm("Swerve module", "xyz")),
      ...checkCatalogTree(asm("Swerve module", "2710-1100")),
    ];
  };
  const codes = [...new Set(all().map((p) => p.code))];
  return codes.map((code) => ({
    area: "Catalog numbers (website work orders, extension panel, data health page)",
    when: `Rule "${code}"`,
    text: () => {
      const p = all().find((x) => x.code === code)!;
      return catalogProblemText(p);
    },
  }));
}

export function errorSamples(): ErrorSample[] {
  return [
    // ---- Creating a work order
    { area: "Creating a work order", when: "Catalog numbers break the rules (the first five are listed)", text: () => notCreated(new CheckFailed(catalogList())) },
    { area: "Creating a work order", when: "A made part has no material", text: () => notCreated(new CheckFailed(bomStrings.t("missingMaterial", partVars()))) },
    { area: "Creating a work order", when: "A made part with no catalog number has no material", text: () => notCreated(new CheckFailed(bomStrings.t("missingMaterialNoNumber", partVars()))) },
    { area: "Creating a work order", when: "A made part has no engineer", text: () => notCreated(new CheckFailed(bomStrings.t("missingEngineer", partVars()))) },
    { area: "Creating a work order", when: "A made part with no catalog number has no engineer", text: () => notCreated(new CheckFailed(bomStrings.t("missingEngineerNoNumber", partVars()))) },
    { area: "Creating a work order", when: "A line of the BOM has no saved part", text: () => notCreated(new CheckFailed(bomStrings.t("partNotPublished"))) },
    { area: "Creating a work order", when: "An assembly is inside itself", text: () => notCreated(thrown(() => workOrderLines(tree({ top: { name: "Drive module", subAssemblies: [{ bomID: "g", quantity: 1 }] }, g: { name: "Gearbox", subAssemblies: [{ bomID: "top", quantity: 1 }] } })))) },
    { area: "Creating a work order", when: "A sub-assembly was never published", text: () => notCreated(thrown(() => workOrderLines(tree({ top: { name: "Drive module", subAssemblies: [{ bomID: "gone", quantity: 1 }] } })))) },
    { area: "Creating a work order", when: "The page lost the assembly's id", text: () => notCreated(new CheckFailed(bomStrings.t("assemblyIdMissing"))) },

    ...catalogSamples(),

    // ---- Saving, deleting (the server's answers, in our words)
    { area: "Saving and deleting", when: "A part's catalog number belongs to another part", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 409, "CATALOG_NUMBER_TAKEN", { name: "Corner gusset", catalogNumber: "2710-4203" })) },
    { area: "Saving and deleting", when: "An assembly's catalog number is used by another assembly (publishing)", text: () => errorNote(bomStrings.t("changesNotSaved"), api("…", 409, "CATALOG_NUMBER_TAKEN", { name: "Gearbox", catalogNumber: "2710-2000", kind: "bom" })) },
    { area: "Saving and deleting", when: "Two sub-assemblies with the same name and no catalog number (publishing)", text: () => errorNote(bomStrings.t("changesNotSaved"), api("…", 409, "ASSEMBLY_NAME_TAKEN", { name: "Wheel pod" })) },
    { area: "Saving and deleting", when: "The assembly was published from another workspace (publishing)", text: () => errorNote(bomStrings.t("changesNotSaved"), api("…", 409, "ASSEMBLY_PUBLISHED_ELSEWHERE", { name: "Swerve module MK2" })) },
    { area: "Saving and deleting", when: "Typing a mass or size (they come from Onshape)", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 400, "MEASURED_IN_ONSHAPE")) },
    { area: "Saving and deleting", when: "A text over the length limit", text: () => errorNote(workOrderStrings.t("couldntSaveChange", { name: isolate("Top plate") }), api("comments may be up to 2000 characters", 400, "TEXT_TOO_LONG", { max: 2000 })) },
    { area: "Saving and deleting", when: "Someone else changed it at the same moment", text: () => errorNote(workOrderStrings.t("couldntSaveCnc"), api("…", 409, "CONFLICT")) },
    { area: "Saving and deleting", when: "The BOM changed since the work-order page was opened", text: () => errorNote(workOrderStrings.t("couldntSaveChange", { name: isolate("Top plate") }), api("Not in the work order's BOM: x. Reload", 400, "LINES_NOT_IN_BOM")) },
    { area: "Saving and deleting", when: "Deleting a part an assembly still uses", text: () => errorNote(workOrderStrings.t("couldntDelete", { name: isolate("Top plate") }), api("…", 409, "PART_IN_USE")) },
    { area: "Saving and deleting", when: "Deleting a file a part still uses", text: () => errorNote(workOrderStrings.t("couldntDelete", { name: isolate("top-plate.stl") }), api("…", 409, "FILE_IN_USE", { name: "Top plate", kind: "part" })) },
    { area: "Saving and deleting", when: "Changing a deleted work order", text: () => errorNote(workOrderStrings.t("couldntSaveChange", { name: isolate("Top plate") }), api("…", 409, "WORK_ORDER_DELETED", { deletionState: "deleted" })) },
    { area: "Saving and deleting", when: "Changing a work order waiting for its deletion to be approved", text: () => errorNote(workOrderStrings.t("couldntSaveChange", { name: isolate("Top plate") }), api("…", 409, "WORK_ORDER_DELETED", { deletionState: "pending" })) },
    { area: "Saving and deleting", when: "A change to a deleted work order (the work-order page's own note)", text: () => utilStrings.t("saveRefusedDeleted") },
    { area: "Saving and deleting", when: "Opening a part that was never published", text: () => hooksStrings.t("partNotSaved") },
    { area: "Saving and deleting", when: "A work-order line whose part was never published", text: () => workOrderStrings.t("notSavedYet", { name: isolate("Top plate") }) },
    { area: "Saving and deleting", when: "A BOM line whose part was never published", text: () => bomStrings.t("notInDatabase", { name: isolate("Top plate") }) },

    // ---- Uploads
    { area: "Uploads", when: "The file is too big", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 413, "TOO_LARGE")) },
    { area: "Uploads", when: "The file's type isn't allowed", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 415, "UNSUPPORTED_TYPE")) },
    { area: "Uploads", when: "Changing a file without signing in", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 403, "FILE_CHANGE_NEEDS_SIGN_IN")) },

    // ---- Sign-in and access
    { area: "Sign-in and access", when: "Signed out (or the sign-in ran out)", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 401, "SIGN_IN_REQUIRED")) },
    { area: "Sign-in and access", when: "Google sign-in failed", text: () => apiStrings.t("badCredential") },
    { area: "Sign-in and access", when: "The Google account isn't on the team list", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 403, "NOT_ALLOWED")) },
    { area: "Sign-in and access", when: "Only the admin may do it", text: () => errorNote(workOrderStrings.t("couldntDelete", { name: isolate("Spares") }), api("…", 403, "ADMIN_ONLY")) },
    { area: "Sign-in and access", when: "No permission (any other refusal)", text: () => errorNote(workOrderStrings.t("couldntDelete", { name: isolate("Spares") }), api("…", 403, "FORBIDDEN")) },
    { area: "Sign-in and access", when: "Too many tries", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 429, "TOO_MANY_REQUESTS")) },

    // ---- The team's shared Google account (web/auth/sharedAccount.ts; the panel says the same)
    { area: "Team account", when: "A request before a person was picked (401 NAME_REQUIRED)", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 401, "NAME_REQUIRED")) },
    { area: "Team account", when: "The typed name isn't on the team list", title: () => authStrings.t("sharedTitle"), text: () => pickMessage({ kind: "not-found" }) ?? "" },
    { area: "Team account", when: "Not a name (too long, odd characters)", title: () => authStrings.t("sharedTitle"), text: () => pickMessage({ kind: "bad-name" }) ?? "" },
    { area: "Team account", when: "Too many wrong names or switches", title: () => authStrings.t("sharedTitle"), text: () => pickMessage({ kind: "too-many" }) ?? "" },
    { area: "Team account", when: "The server has no team account set up (503)", title: () => authStrings.t("sharedTitle"), text: () => pickMessage({ kind: "not-set-up" }) ?? "" },
    { area: "Team account", when: "The 10 minutes to pick ran out, or the session ended", title: () => authStrings.t("sharedTitle"), text: () => pickMessage({ kind: "sign-in" }) ?? "" },
    { area: "Team account", when: "No answer from the server", title: () => authStrings.t("sharedTitle"), text: () => pickMessage({ kind: "failed" }) ?? "" },

    // ---- Loading
    { area: "Loading", when: "The assembly page can't load its assembly (it was deleted)", title: () => bomStrings.t("errorLoadingBom"), text: () => describeError(api("…", 404, "NOT_FOUND")).message },
    { area: "Loading", when: "The assembly list can't load", title: () => bomsStrings.t("loadError"), text: () => apiStrings.t("noAnswer") },
    { area: "Loading", when: "The parts list can't load", title: () => partsStrings.t("errorLoading"), text: () => apiStrings.t("serverBusy") },
    { area: "Loading", when: "A work order can't load", title: () => workOrderStrings.t("errorLoading"), text: () => apiStrings.t("dbUnavailable") },
    { area: "Loading", when: "A work order without an assembly", text: () => workOrderStrings.t("noAssembly") },

    // ---- The server and the connection
    { area: "Server and connection", when: "The server is starting or being updated", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 503, "DEPLOYING")) },
    { area: "Server and connection", when: "The database can't be reached", text: () => errorNote(partsStrings.t("partNotSaved"), api("…", 503, "DB_UNAVAILABLE")) },
    { area: "Server and connection", when: "The server didn't answer", text: () => errorNote(partsStrings.t("partNotSaved"), new ApiRequestError("…", undefined, { code: "NO_ANSWER" })) },
    { area: "Server and connection", when: "The computer is offline (the server didn't answer)", text: () => `${partsStrings.t("partNotSaved")}: ${apiStrings.t("offline")}` },
    { area: "Server and connection", when: "The website was updated while the page was open", text: () => errorNote(workOrderStrings.t("couldntExportPdf"), new TypeError("Failed to fetch dynamically imported module")) },

    // ---- CNC merge
    ...(["fewParts", "material", "mixedMaterials", "sizeUnknown", "noCommonThickness"] as const).map((p) => ({
      area: "CNC merge (work-order page)",
      when: `Rule "${p}"`,
      text: () => cncProblemText(p),
    })),
    { area: "CNC merge (work-order page)", when: "Parts without a saved size", text: () => workOrderStrings.t("unsizedMany", { n: 3 }) },

    // ---- A bug (anything unexpected): the only place with the technical line
    { area: "Unexpected (a bug)", when: "Anything the app didn't expect: with the admin's name, the issues folder link and the technical line", text: () => errorNote(workOrderStrings.t("couldntExportPdf"), new TypeError("x is undefined"), "Exporting the PDF") },
    { area: "Unexpected (a bug)", when: "The server failed", text: () => errorNote(partsStrings.t("partNotSaved"), new ApiRequestError("boom", 500, { code: "INTERNAL", requestId: "3f2a9c1e-77aa" }), "Saving a part") },
  ];
}

/**
 * A made-up "Details" trail for the preview: opening a BOM, editing a part,
 * then a save the server failed (500). Shapes and labels only, as recorded.
 */
export function sampleTrail(at = Date.now()): { at: number; steps: TrailStep[]; technical: string } {
  const steps: [number, TrailStep["kind"], string][] = [
    [52_400, "page", "#/boms"],
    [52_100, "api", "GET /db/boms · 200 · 182 ms"],
    [41_800, "click", "link #/bom/:id"],
    [41_700, "page", "#/bom/:id"],
    [41_500, "api", "GET /db/boms/:id · 200 · 240 ms"],
    [41_300, "api", "GET /db/parts · 200 · 315 ms"],
    [22_000, "click", '"Edit part"'],
    [6_200, "click", '"Save"'],
    [5_900, "api", "PUT /db/parts/:id · 500 · 212 ms · ref 3f2a9c1e"],
    [5_900, "error", "500 INTERNAL"],
  ];
  return {
    at,
    steps: steps.map(([ago, kind, text]) => ({ at: at - ago, kind, text })),
    technical: "500 INTERNAL · Saving a part · #/bom/9901-1000 · ref 3f2a9c1e",
  };
}
