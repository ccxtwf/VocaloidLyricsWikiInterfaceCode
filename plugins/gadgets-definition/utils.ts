import { writeFile } from "fs/promises";
import normalizePath from "normalize-path";
import { resolve } from "path";
import type { PluginContext } from "rolldown";
import type {
  GadgetDefinition,
  GadgetsDefinition,
  ResourceLoaderConditions,
} from "../../dev-utils/models/index.ts";
import { resolveDistPath, resolveFileExtension } from "../../dev-utils/lib-utils.ts";

/**
 * Resolve the path to dist/gadgets/gadgets-definition.wikitext
 *
 * @returns
 */
function resolveGadgetsDefinitionWikitextFile(): string {
  const gadgetsFolder = resolveDistPath("./gadgets");
  return normalizePath(resolve(gadgetsFolder, "gadgets-definition.wikitext"));
}

/**
 * Generate the contents of MediaWiki:Gadgets-definition
 *
 * @param gadgetsDefinition
 */
export async function writeWikitextFile(
  ctx: PluginContext,
  gadgetsDefinition: GadgetsDefinition,
  explicitlySetResourceLoader: boolean,
): Promise<void> {
  const startTime = Date.now();
  try {
    const gadgetsDefinitionWikitextFile = resolveGadgetsDefinitionWikitextFile();
    ctx.info(`Creating ${gadgetsDefinitionWikitextFile}...`);

    const { enable_all: enableAll = true, enable = [], disable = [] } = gadgetsDefinition.workspace;
    const hmGadgetNames = new Set(enableAll ? disable : enable);

    let s: string[] = [];
    for (const [gadgetSectionName, gadgets] of Object.entries(gadgetsDefinition.gadgets)) {
      s.push(`== ${gadgetSectionName} ==`);
      for (const [gadgetName, gadgetDefinition] of Object.entries(gadgets)) {
        const gadgetId = `${gadgetSectionName}/${gadgetName}`;
        if (
          (enableAll && hmGadgetNames.has(gadgetId)) ||
          (!enableAll && !hmGadgetNames.has(gadgetId))
        )
          continue;
        const wikitext = createSingleGadgetDefinitionWikitext(
          gadgetName,
          gadgetDefinition,
          explicitlySetResourceLoader,
        );
        if (wikitext !== null) {
          s.push(wikitext);
        }
      }
      s.push("");
    }
    await writeFile(gadgetsDefinitionWikitextFile, s.join("\n"), { flag: "w+", encoding: "utf8" });
  } catch (err) {
    ctx.info("Unable to create the contents of gadgets-definition.wikitext");
    ctx.info(err);
  } finally {
    ctx.info(`Created gadgets-definition.wikitext in ${(Date.now() - startTime) / 1000} s`);
  }
}

/**
 * Create one gadget definition item in MediaWiki:Gadgets-definition
 *
 * @param gadgetName
 * @param gadgetDefinition
 * @returns
 */
function createSingleGadgetDefinitionWikitext(
  gadgetName: string,
  gadgetDefinition: GadgetDefinition,
  explicitlySetResourceLoader: boolean,
): string | null {
  if (gadgetDefinition.disabled) return null;
  let { code: gadgetCodeFiles = [], resourceLoader = {} } = gadgetDefinition;

  gadgetCodeFiles = gadgetCodeFiles.map((filename) => resolveFileExtension(filename));

  let resourceLoaderConditions = compileResourceLoaderConditions(resourceLoader);
  return `* ${gadgetName}[${explicitlySetResourceLoader ? "ResourceLoader|" : ""}${resourceLoaderConditions}]|${gadgetCodeFiles.join("|")}`;
}

/**
 * Helper function for `createSingleGadgetDefinitionWikitext()`
 *
 * @param resourceLoader
 * @returns
 */
function compileResourceLoaderConditions(resourceLoader: ResourceLoaderConditions): string | null {
  const conditions = [];

  const normalizeVariable = (variable: string | string[]) => {
    if (typeof variable === "string") {
      return variable.split(/\s*,\s*/);
    }
    return variable;
  };
  const variablesToNormalize = {
    dependencies: resourceLoader.dependencies,
    actions: resourceLoader.actions,
    categories: resourceLoader.categories,
    contentModels: resourceLoader.contentModels,
    skins: resourceLoader.skins,
    namespaces: resourceLoader.namespaces,
    rights: resourceLoader.rights,
    codexIcons: resourceLoader.codexIcons,
    peers: resourceLoader.peers,
  };

  if (resourceLoader.default === true) conditions.push("default");
  if (resourceLoader.hidden === true) conditions.push("hidden");
  if (resourceLoader.package === true) conditions.push("package");
  if (resourceLoader.type) conditions.push(`type=${resourceLoader.type}`);
  if (resourceLoader.supportsUrlLoad)
    conditions.push(`supportsUrlLoad=${resourceLoader.supportsUrlLoad}`);

  Object.entries(variablesToNormalize).forEach(([key, variables]) => {
    if (variables) {
      conditions.push(`${key}=${normalizeVariable(variables)}`);
    }
  });

  return conditions.length > 0 ? conditions.join("|") : null;
}