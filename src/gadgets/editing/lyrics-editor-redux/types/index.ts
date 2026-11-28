import { HandsontableModule } from "./handsontable";
import { LyricsEditorUtilsModule } from "./lyricsUtils";

export interface LyricsEditorModule {
  handsontable: HandsontableModule;
  utils: LyricsEditorUtilsModule;
}

export type ParsedLyrics = RegExpMatchArray[];

export interface FormDataState {
  selected: number;
  toggleText: string;
  translator: string;
  isOfficialTranslation: boolean;
}

export interface LyricsEditorProps {
  parsed: ParsedLyrics;
  unmount: () => void;
}