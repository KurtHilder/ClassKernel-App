import { rosterFileName, rosterWorkbook } from "../../lib/rosterSheet";
import { buildXlsx } from "../../lib/xlsx";
import { savePluginFile } from "../../plugins/host";
import { useApp } from "../../store/appStore";
import Icon from "../Icon";

/** Saves the classes with their students, or one of them, as a workbook to fill in and import. */
export default function TemplateButton({ oneClass }: { oneClass?: string }) {
  const save = async () => {
    const { classes, loadAllStudents, showToast } = useApp.getState();
    try {
      const chosen = classes.filter((c) => (oneClass ? c.name === oneClass : !c.archived));
      const bytes = buildXlsx(rosterWorkbook(chosen, await loadAllStudents(), !!oneClass));
      showToast((await savePluginFile({ name: rosterFileName(oneClass), extension: "xlsx", label: "Excel workbook", bytes })).message);
    } catch (e) {
      console.error("Couldn't make the template", e);
      showToast("Your classes can't be read just now. Try again in a moment.");
    }
  };
  return (
    <button onClick={() => void save()} title={oneClass ? "A spreadsheet of this class's students to fill in and import" : "A spreadsheet of every class and its students to fill in and import"}>
      <Icon name="download" size={18} /> Template
    </button>
  );
}
