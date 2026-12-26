import { addActionLinkToActionsPortlet } from "../../../utils/portlet-utils";
import type { LyricsEditorProps } from "./types";
import type { LyricsEditorModule } from "./types";
declare const LyricsEditor: LyricsEditorModule;

let container: HTMLElement | null;
let loadedDeps = false;

const CONTAINER_ID = "lyrics-editor-container";
const PORTLET_LINK_ID = "ca-edit-lyrics";
const EDITOR_TEXTAREA_SELECTOR = "wpTextbox1";
const DEBUGGING_ID = "vlw-lyrics-editor";

const messages = {
  "vlw-lyrics-editor--menu-prompt": "Edit Lyrics Table",
  "vlw-lyrics-editor--menu-tooltip": "Summon a popup to edit the lyrics more easily.",
  "vlw-lyrics-editor--now-loading": "Loading the lyrics editor...",
  "vlw-lyrics-editor--failed-to-load": "Failed to load the dependencies. $1",
  "vlw-lyrics-editor--failed-to-parse-contents": "Failed to parse the page contents. $1",
  "vlw-lyrics-editor--select-table": "Select a table to edit",
  "vlw-lyrics-editor--no-table-found": "No table found.",
  "vlw-lyrics-editor--ith-table": "Table $1 of $2",
  "vlw-lyrics-editor--toggle-template": "Edit toggle template",
  "vlw-lyrics-editor--translator": "Translator",
  "vlw-lyrics-editor--is-official-tl": "Is official translation?",
  "vlw-lyrics-editor--confirm-button-text": "Replace Lyrics Table",
  "vlw-lyrics-editor--cancel-button-text": "Cancel",
  "vlw-lyrics-editor--failed-to-replace": "Failed to replace the lyrics table. $1",
  "vlw-lyrics-editor--success": "Successfully replaced lyrics!",
  "vlw-lyrics-editor--report-issue": "Please report this issue if the problem persists.",
  "vlw-lyrics-editor--external-link":
    'This tool is an on-wiki version of the <span class="plainlinks">[https://ccxtwf.github.io/VLW-Page-Generator-v3/#/lyrics-editor Lyrics Editor]</span> on the VLW Page Generators.',
  "vlw-lyrics-editor--report-message":
    "You can report any bugs to [[MediaWiki talk:Gadget-lyrics-editor-redux]] or to [[User talk:CoolMikeHatsune22|the script developer's user talk page.]]",
};
mw.messages.set(messages);

(function (mw) {
  function isVisualEditorActive() {
    return Boolean(
      //@ts-ignore
      window.ve && window.ve.init && window.ve.init.target && window.ve.init.target.active,
    );
  }

  function installPortletLink() {
    addActionLinkToActionsPortlet(mw.config.get("skin"), {
      commonId: PORTLET_LINK_ID,
      onClick: function () {
        //! It is possible to load onto a page with the Edit Lyrics Table button if having recently saved and
        //! redirected to the saved page again. In such a case, we want the button to redirect to edit
        //! mode
        if (isVisualEditorActive() || ["edit", "submit"].indexOf(mw.config.get("wgAction")) < 0) {
          return window.navigation.navigate(
            mw.util.getUrl(null, { action: "edit", editlyrics: "true" }),
          );
        }
        showModal();
      },
      label: mw.msg("vlw-lyrics-editor--menu-prompt"),
      tooltip: mw.msg("vlw-lyrics-editor--menu-tooltip"),
    });
  }

  function installContainer() {
    container = document.getElementById(CONTAINER_ID);
    if (container) return;
    container = document.createElement("div");
    container.setAttribute("id", CONTAINER_ID);
    document.body.appendChild(container);
  }

  async function loadDependencies() {
    const SERVE_FROM_ENDPOINT =
      "https://cdn.jsdelivr.net/gh/ccxtwf/VocaloidLyricsWikiInterfaceCode@fa05ba9d0319f8a686e701dbf3bdeea57bf1eea5/dist";
    const promise = $.when(
      mw.loader.getScript(SERVE_FROM_ENDPOINT + "/lyricsEditor.min.js"),
      mw.loader.using(["vue", "@wikimedia/codex"]),
    ).promise();
    mw.loader.load(SERVE_FROM_ENDPOINT + "/lyricsEditor.min.css", "text/css");
    await promise;
  }

  async function showModal() {
    try {
      mw.notify(mw.msg("vlw-lyrics-editor--now-loading"), { autoHide: true });
      if (!loadedDeps) {
        await loadDependencies();
        loadedDeps = true;
      }
      await createApp();
    } catch (err) {
      console.error(DEBUGGING_ID, err);
      mw.notify(
        mw.msg("vlw-lyrics-editor--failed-to-load", mw.msg("vlw-lyrics-editor--report-issue")),
        { type: "error", autoHide: true },
      );
    }
  }

  function getPageContents(): string {
    const editor = document.getElementById(EDITOR_TEXTAREA_SELECTOR) as HTMLTextAreaElement | null;
    if (!editor) {
      mw.notify(
        mw.msg(
          "vlw-lyrics-editor--failed-to-parse-contents",
          mw.msg("vlw-lyrics-editor--report-issue"),
        ),
        { type: "error" },
      );
      console.error(DEBUGGING_ID, "Cannot find element by ID " + EDITOR_TEXTAREA_SELECTOR);
      return "";
    }
    return editor.value;
  }

  async function createApp() {
    const Vue = mw_require("vue");
    const LyricsEditorModal = mw_require("./lyrics-editor-redux.vue");
    const $app = Vue.createMwApp(LyricsEditorModal, {
      parsed: LyricsEditor.utils.extractLyricsTablesFromWikipageSrc(getPageContents()),
      unmount: function () {
        $app.unmount();
      },
    } satisfies LyricsEditorProps);
    $app.provide("editor", EDITOR_TEXTAREA_SELECTOR);
    $app!.mount(container!);
  }
  installContainer();
  installPortletLink();
  // Automatically show the modal if redirected by URL
  if (mw.util.getParamValue("editlyrics")) showModal();
})(mediaWiki);