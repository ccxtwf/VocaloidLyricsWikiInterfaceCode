<template>
  <cdx-dialog
    v-model:open="isOpen"
    :title="$i18n('vlw-lyrics-editor--menu-prompt').plain()"
    :use-close-button="true"
    :primary-action="primaryAction"
    :default-action="defaultAction"
    @primary="clickedSave"
    @default="closeModal"
    class="lyrics-editor-modal"
    @update:open="closeModal"
  >
    <cdx-field>
      <cdx-select
        v-model:selected="state.selected"
        :menu-items="tableOptions"
        :default-label="$i18n('vlw-lyrics-editor--select-table').plain()"
        @update:selected="selectTable"
      >
      </cdx-select>
      <template #label>
        {{ $i18n("vlw-lyrics-editor--select-table") }}
      </template>
    </cdx-field>
    <cdx-field>
      <cdx-text-input
        v-model="state.toggleText"
        placeholder="{{lyrics toggle|jp:Japanese|rom:Romaji|eng:English}}"
        clearable
        @blur="updateColumns"
      >
      </cdx-text-input>
      <template #label>
        {{ $i18n("vlw-lyrics-editor--toggle-template") }}
      </template>
    </cdx-field>
    <div id="lyrics-editor"></div>
    <cdx-field :is-fieldset="true">
      <cdx-text-input
        v-model="state.translator"
        placeholder="Anonymous"
        clearable
      >
      </cdx-text-input>
      <cdx-checkbox v-model="state.isOfficialTranslation">
        {{ $i18n("vlw-lyrics-editor--is-official-tl") }}
      </cdx-checkbox>
      <template #label>
        {{ $i18n("vlw-lyrics-editor--translator") }}
      </template>
    </cdx-field>
    <template #footer-text>
      <p v-i18n-html:vlw-lyrics-editor--external-link></p>
      <p v-i18n-html:vlw-lyrics-editor--report-message></p>
    </template>
  </cdx-dialog>
</template>

<script lang="ts">
import type { LyricsEditorModule, FormDataState, LyricsEditorProps, ParsedLyrics } from "./types";
import type { HotInstance, ChangeSource } from "./types/handsontable.d";
declare const LyricsEditor: LyricsEditorModule;

const { ref, inject } = mw_require("vue");
const { CdxDialog, CdxButton, CdxSelect, CdxField, CdxTextInput, CdxCheckbox } =
  mw_require("@wikimedia/codex");

const DEBUGGING_ID = "vlw-lyrics-editor";

export default {
  name: "LyricsEditor",
  props: ["parsed", "unmount"] satisfies (keyof LyricsEditorProps)[],
  components: { CdxDialog, CdxButton, CdxSelect, CdxField, CdxTextInput, CdxCheckbox },
  setup(_props: LyricsEditorProps) {
    const isOpen = ref(true);
    const hot = ref(null);
    const state = ref<FormDataState>({
      selected: -1,
      toggleText: "",
      translator: "",
      isOfficialTranslation: false,
    });
    const editor: string = inject("editor")!;
    const primaryAction = {
      label: mw.msg("vlw-lyrics-editor--confirm-button-text"),
      actionType: "progressive",
    } as const;
    const defaultAction = { label: mw.msg("vlw-lyrics-editor--cancel-button-text") } as const;
    return {
      isOpen,
      hot,
      editor,
      state,
      primaryAction,
      defaultAction,
    };
  },
  mounted() {
    DEBUG &&
      console.log(
        DEBUGGING_ID,
        "Mounted with the following data: ",
        this.parsed,
        this.parsed.length ? "[has-data]" : "[no-data]",
      );
    if (this.parsed.length) {
      this.setupHandsontable();
      this.selectTable(0);
    }
  },
  unmounted() {
    DEBUG && console.log(DEBUGGING_ID, "Running unmounted hook...");
    // if (this.hot) (this.hot as HotInstance).destroy();
  },
  computed: {
    tableOptions() {
      return (this.parsed as ParsedLyrics).map((_, idx) => ({
        value: idx,
        label: mw.msg("vlw-lyrics-editor--ith-table", idx + 1, this.parsed.length),
      }));
    },
  },
  methods: {
    closeModal() {
      DEBUG && console.log(DEBUGGING_ID, "Unmounting modal...");
      this.unmount();
    },
    clickedSave() {
      try {
        if (this.state.selected < 0 || !this.parsed[this.state.selected]) {
          throw new Error("The value of 'selected' is invalid! Got: " + this.state.selected);
        }
        if (!this.hot) {
          throw new Error("Called replaceTable while Handsontable is not yet instantiated");
        }
        const editor = $("#" + this.editor);
        const oldParts = this.parsed[this.state.selected] as RegExpMatchArray;
        DEBUG &&
          console.log(DEBUGGING_ID, {
            oldParts,
            toggleText: this.state.toggleText,
            translator: this.state.translator,
            isOfficialTranslation: this.state.isOfficialTranslation,
          });
        const newSegment = LyricsEditor.utils.buildNewLyricsSegment(
          oldParts,
          (this.hot! as HotInstance).getData(),
          {
            toggleText: this.state.toggleText,
            translator: this.state.translator,
            isOfficialTranslation: this.state.isOfficialTranslation,
          },
        );
        const oldPage = editor.textSelection("getContents") || "";
        const newPage = oldPage.replace(oldParts[0], newSegment);
        editor.textSelection("setContents", newPage);

        this.closeModal();
        mw.notify(mw.msg("vlw-lyrics-editor--success"), { type: "success" });
      } catch (err) {
        console.error(DEBUGGING_ID, err);
        mw.notify(
          mw.msg("vlw-lyrics-editor--failed-to-replace", mw.msg("vlw-lyrics-editor--report-issue")),
          { type: "error" },
        );
      }
    },
    selectTable(selected: number) {
      this.state.selected = selected;
      const { toggleText, lyrics, translator, isOfficialTranslation } =
        LyricsEditor.utils.parseLyrics(this.parsed[selected]);
      this.state.toggleText = toggleText;
      (this.hot as HotInstance).loadData(lyrics);
      this.updateColumns();
      this.state.translator = translator;
      this.state.isOfficialTranslation = isOfficialTranslation;
    },
    setupHandsontable() {
      this.hot = new LyricsEditor.handsontable.Handsontable(
        document.getElementById("lyrics-editor")!,
        {
          renderer(hotInstance, _td, _row, col, _prop, _value, _cellProperties) {
            let rendererKey = "lyrics";
            if (col === 0) {
              rendererKey = "lyrics-custom-style";
            }
            const renderer = LyricsEditor.handsontable.getRenderer(rendererKey);
            return renderer(hotInstance, _td, _row, col, _prop, _value, _cellProperties);
          },
          theme: LyricsEditor.handsontable.getTheme("auto"),
          rowHeaders: true,
          height: "auto",
          width: "100%",
          contextMenu: LyricsEditor.handsontable.getContextMenu({ resetTable: () => {} }),
          autoWrapRow: true,
          autoWrapCol: true,
          manualColumnResize: true,
          selectionMode: "multiple",
          stretchH: "all",
          startRows: 20,
          minCols: 2,
          maxCols: 6,
          startCols: 4,
          colWidths: [100, 250, 250, 250],
          trimWhitespace: true,
          fillHandle: true,
          imeFastEdit: true,
          minSpareRows: 1,
          beforeContextMenuShow() {
            /**
             * inert prevents the context menu from being interacted with
             */
            $(".ht-portal").removeAttr("inert");
          },
          afterCreateCol: this.onHotTableCreateColumn.bind(this),
          afterRemoveCol: this.onHotTableRemoveColumn.bind(this),
          licenseKey: "non-commercial-and-evaluation",
        },
      );
    },
    updateColumns() {
      if (!this.hot) {
        return;
      }
      const oldColCount = (this.hot as HotInstance).countCols();
      const columns = LyricsEditor.utils.determineColumnHeaders(this.state.toggleText);
      const colHeaders = ["Custom style", ...columns];
      const colWidths = [100, ...Array(columns.length).fill(250)];
      (this.hot as HotInstance).updateSettings({
        colHeaders,
        colWidths,
      });
      if (colHeaders.length !== oldColCount) {
        const n = colHeaders.length;
        const addCells = Math.max(0, n - oldColCount);
        const data = (this.hot as HotInstance).getData().map((row) => {
          const newRow = row.slice(0, n).concat(Array(addCells).fill(null));
          return newRow;
        });
        (this.hot as HotInstance).updateData(data);
      }
    },
    onHotTableCreateColumn(index: number, amount: number, source?: ChangeSource) {
      DEBUG &&
        console.log(DEBUGGING_ID, "CREATED COL", index, amount, source, this.state.toggleText);
      this.state.toggleText = LyricsEditor.utils.addColumnsAtIndexToTheLeftToToggle(
        (this.state.toggleText || "").trim(),
        index,
        amount,
      );
    },
    onHotTableRemoveColumn(
      index: number,
      amount: number,
      physicalColumns: number[],
      source?: ChangeSource,
    ) {
      DEBUG &&
        console.log(DEBUGGING_ID, "REMOVED COL", index, amount, source, this.state.toggleText);
      this.state.toggleText = LyricsEditor.utils.removeColumnsAtIndexFromToggle(
        (this.state.toggleText || "").trim(),
        physicalColumns,
      );
    },
  },
};
</script>