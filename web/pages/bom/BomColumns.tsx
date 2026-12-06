import type { ColumnConfig } from "../../../shared/table/Table";
import { cadLinkColumn, fileDownloadColumns } from "../shared/partColumns";
import type BomTableRow from "../../../shared/util/misc/bomTableRow";
import { isReadOnlyBomRow } from "../../../shared/util/misc/bomTableRow";
import { onshapeLinkFor } from "../../util/onshapeLink";

const BomColumns: ColumnConfig<BomTableRow>[] = [
  { key: "avatar", label: "Avatar", type: "image", isDisabled: isReadOnlyBomRow },
  { key: "name", label: "Name", type: "string", isDisabled: isReadOnlyBomRow },
  // Shown by the "Show size" checkbox (BomDetailsPage); saved by Publish BOM.
  { key: "size", label: "Size", type: "string", isDisabled: () => true },
  { key: "description", label: "Description", type: "string", isDisabled: isReadOnlyBomRow },
  { key: "catalogNumber", label: "Catalog No.", type: "string", isDisabled: isReadOnlyBomRow },
  // Kept by the server (raised on each change); "—" for standard parts.
  { key: "revision", label: "Revision", type: "string", isDisabled: () => true },
  { key: "engineer", label: "Engineer", type: "string", isDisabled: isReadOnlyBomRow },
  { key: "quantity", label: "Quantity", type: "number", isDisabled: () => true },
  { key: "material", label: "Material", type: "string", isDisabled: isReadOnlyBomRow },
  // From Onshape only (saved by Publish BOM), like size: never edited here. 0 means not set: shown as "—".
  { key: "mass", label: "Mass (g)", type: "number", isDisabled: () => true, blankZero: true, placeholder: () => "—" },
  { key: "price", label: "Price ($)", type: "number", isDisabled: isReadOnlyBomRow, blankZero: true, placeholder: () => "—" },
  { key: "comments", label: "Comments", type: "string", isDisabled: isReadOnlyBomRow },
  
  // No link for Standard Content or items marked standard; the same rule as the
  // work order and Part Portal (onshapeLinkFor).
  cadLinkColumn<BomTableRow>({ label: "Links", buttonText: "Open Onshape", url: (row) => onshapeLinkFor(row) ?? undefined }),
  // Sub-assemblies have no files of their own.
  ...fileDownloadColumns<BomTableRow>((row) => !!row.isSubAssembly),
];

export default BomColumns;