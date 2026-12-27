// window.prompt() throws in the Mac app (Electron does not support it) and window.confirm() always answers "no" there:
// every name and every confirmation is asked here, with a native <dialog> that also works in the browser.
function ask(message: string, field: string | null, ok: string): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "ask-dialog";
    const form = document.createElement("form");
    form.method = "dialog";
    const label = document.createElement("label");
    label.textContent = message;
    form.append(label);
    const input = field === null ? null : document.createElement("input");
    if (input) {
      input.type = "text";
      input.value = field ?? "";
      input.maxLength = 80;
      input.autocomplete = "off";
      label.append(input);
    }
    const row = document.createElement("div");
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Annuler";
    cancel.onclick = () => dialog.close("");
    const yes = document.createElement("button");
    yes.value = "ok";
    yes.textContent = ok;
    row.append(cancel, yes);
    form.append(row);
    dialog.append(form);
    dialog.setAttribute("aria-label", message);
    // the letters typed here must not play the keyboards and pads that listen on the window
    for (const type of ["keydown", "keyup", "keypress"]) dialog.addEventListener(type, (e) => e.stopPropagation());
    dialog.addEventListener("close", () => {
      const answer = dialog.returnValue === "ok" ? (input ? input.value.trim() : "ok") : "";
      dialog.remove();
      resolve(answer || null);
    });
    document.body.append(dialog);
    dialog.showModal();
    if (input) input.select();
    else cancel.focus(); // a deletion is never one stray Enter away
  });
}

/** Asks for a name; null when cancelled or left empty. */
export const askText = (message: string, value = ""): Promise<string | null> => ask(message, value, "Valider");
/** Asks to confirm; `ok` names the action ("Supprimer", "Vider"). */
export const askYes = async (message: string, ok = "Supprimer"): Promise<boolean> => (await ask(message, null, ok)) !== null;
