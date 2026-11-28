interface LanguageMetadata {
  headers: string[];
  needsRomanization: boolean;
  needsTranslation: boolean;
  isChinese: boolean;
  isoLangCode: string | null;
}

interface LyricsGenerationOptions {
  needsRomanization: boolean;
  needsTranslation: boolean;
  hasTranslation: boolean;
  showEnglishColumn: boolean;
}

interface LyricsGenerationOutput {
  toggle?: string;
  officialEngTemplate?: string;
  translatorLicenseTemplate?: string;
  singers?: string;
  lyrics: string;
  translatorTemplate?: string;
  translationNotes?: string;
}

interface ILyricsRow {
  customStyle: string;
  original: string;
  romanized?: string;
  english?: string;
  additionalColumns?: string[];
}

interface MultiSelectItem {
  label: string;
  value: number;
}

export interface LyricsEditorUtilsModule {
  /**
   * Groups:
   *  - toggle
   *  - moreNotifs
   *  - lyricsTable
   *  - rows
   *  - translatorTemplate
   *  - translator
   *  - append
   * @param wikipageContents
   * @returns
   */
  extractLyricsTablesFromWikipageSrc: (wikipageContents: string) => RegExpMatchArray[];

  parseLyrics: (rxResults: RegExpMatchArray) => {
    toggleText: string;
    lyrics: string[][];
    translator: string | null;
    isOfficialTranslation: boolean;
  };

  buildNewLyricsSegment: (
    oldParts: RegExpMatchArray,
    lyricsData: unknown[][],
    {
      toggleText,
      translator,
      isOfficialTranslation,
    }: { toggleText: string; translator: string; isOfficialTranslation: boolean },
  ) => string;

  determineColumnHeaders: (toggleText: string) => string[];

  addColumnsAtIndexToTheLeftToToggle: (toggleText: string, index: number, amount: number) => string;

  addColumnsAtIndexToTheRightToToggle: (
    toggleText: string,
    index: number,
    amount: number,
  ) => string;

  removeColumnsAtIndexFromToggle: (toggleText: string, columnIndices: number[]) => string;
}