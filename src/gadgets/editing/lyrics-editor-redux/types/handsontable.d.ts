import type { HotInstance, GridSettings, RendererType } from "handsontable";
export type { HotInstance, GridSettings, ChangeSource } from "handsontable";
import type { BaseRenderer } from "handsontable/renderers/baseRenderer";
import type { MenuItemConfig } from "handsontable/plugins/contextMenu";
import { getRenderer as htGetRenderer } from "handsontable/renderers";
import { getTheme as htGetTheme } from "handsontable/themes";

export interface HandsontableModule {
  Handsontable: new (rootElement: HTMLElement, userSettings?: GridSettings) => HotInstance;
  getContextMenu: (args: { resetTable: () => void }) => {
    items: {
      [key: string]: string | MenuItemConfig;
    };
  };
  getRenderer: typeof htGetRenderer;
  getTheme: typeof htGetTheme;
}