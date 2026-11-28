/**
 * Run script:
 *  node dev-sync/sync.ts [OPTIONAL ARGS]
 *    or equivalent to
 *  npm run sync -- [OPTIONAL ARGS]
 *
 * Run `. set-profile.sh [PROFILE]` to switch to `.env.[PROFILE]` before running this script
 *
 * Usage:
 *  npm run sync
 *    Updates code for gadgets & interface code that have been changed since a recorded date
 *    Uses Git logs to find this list of changed pages
 *  npm run sync -- --gadget "countdown, nsfw-modal"
 *    Updates the listed gadgets
 *  npm run sync -- --skipGadgetsDefinition
 *    Skip updating the gadgets definition
 *  npm run sync -- --siteinterface "common, vector-2022"
 *    Updates the listed site interface code
 *  npm run sync -- --update-all
 *    Force-update all pages
 *
 */
import { resolveFileExtension } from "../dev-utils/lib-utils.ts";

import normalizePath from "normalize-path";

import { Mwn } from "mwn";

import minimist from "minimist";

import http from "http";
import https from "https";
import axios from "axios";
import { readdirSync, createWriteStream, existsSync, mkdirSync } from "fs";
import { readFile, writeFile } from "fs/promises";
import { join, relative, resolve, basename } from "path";
import { exec } from "child_process";

const EDIT_SUMMARY = "Automated: Syncing the MediaWiki Interface + Gadgets Code";

const logsFolderPath = resolve(import.meta.dirname, "../logs");
if (!existsSync(logsFolderPath)) {
  mkdirSync(logsFolderPath);
}
const srcPath = resolve(import.meta.dirname, "../src");
const distPath = resolve(import.meta.dirname, "../dist");
const gadgetsSubfolder = "gadgets";
const mediawikiSubfolder = "mediawiki";
const gadgetsDistPath = resolve(distPath, gadgetsSubfolder);
const mediawikiDistPath = resolve(distPath, mediawikiSubfolder);

/* Set Mwn to log to a file */
const currentDate = new Date(Date.now()).toISOString().slice(0, 10);
Mwn.setLoggingConfig({
  stream: createWriteStream(resolve(logsFolderPath, `${currentDate}.log`), {
    flags: "a",
    encoding: "utf8",
  }),
});

/**
 * Utility to log a message onto the console along with a file on disk.
 *
 * @param message
 */
function log(message: string) {
  console.log(message);
  Mwn.log(`[I] ${message}`);
}

/**
 * Resolves the project's environment variables by referring to the profile
 * set using the environment variable `NODE_PROJECT_PROFILE`
 */
function resolveEnv(): void {
  const profile = process.env.NODE_PROJECT_PROFILE || null;
  console.log(`Running Node script on profile '${profile ?? "default"}'`);
  if (profile !== null) process.env.profile = profile;

  const envFilename = `.env${profile ? "." : ""}${profile || ""}`;
  const envFile = resolve(process.cwd(), envFilename);
  if (!existsSync(envFile)) {
    throw new Error(`Cannot find ./${envFilename}!`);
  }
  process.loadEnvFile(envFile);
}

/**
 * Creates the Mwn Bot object
 *
 * @returns
 */
async function initBot(): Promise<Mwn> {
  /* Constructor */
  const bot = new Mwn({
    apiUrl: process.env.WIKI_API_URL,
    username: process.env.BOT_USERNAME,
    password: process.env.BOT_PASSWORD,
    userAgent: process.env.BOT_USERAGENT,
    OAuth2AccessToken: process.env.BOT_OAUTH_ACCESS_TOKEN,
    silent: true, // suppress messages (except error messages)
    retryPause: 5000, // pause for 5000 milliseconds (5 seconds) on maxlag error.
    maxRetries: 5, // attempt to retry a failing requests upto 5 times
  });

  /* For non-prod environments, set the bot to transmit requests over insecure HTTP if needed */
  if (process.env.ENV_REJECT_UNAUTHORIZED === "0") {
    log(
      "Setting HTTP Request Agent to not reject unauthorized requests. Do not do this on a production environment.",
    );
    const httpAgent = new http.Agent({ keepAlive: true });
    const httpsAgent = new https.Agent({ keepAlive: true, rejectUnauthorized: false });
    axios.defaults.httpAgent = httpAgent;
    axios.defaults.httpsAgent = httpsAgent;
    bot.setRequestOptions({ httpAgent, httpsAgent });
  }

  /* Finally login */
  if (!!process.env.BOT_USERNAME || !!process.env.BOT_PASSWORD) {
    // Login using Special:BotPasswords
    log(`Logging into ${process.env.WIKI_API_URL} as ${process.env.BOT_USERNAME}`);
    await bot.login({
      apiUrl: process.env.WIKI_API_URL,
      username: process.env.BOT_USERNAME,
      password: process.env.BOT_PASSWORD,
    });
    log(`Successfully logged in!`);
  } else {
    // Login using OAuth
    log(`Authenticating OAuth credentials by checking in with ${process.env.WIKI_API_URL}`);
    bot.initOAuth();
    await bot.getTokensAndSiteInfo();
    log(`Successfully authenticated!`);
  }

  return bot;
}

const rxGadgetFolderStructure = new RegExp(
  `^${gadgetsSubfolder}\\/(?<gadgetSection>[^\\/]+)\\/(?<gadgetId>[^\\/]+)\\/(?<relFilePath>.*)$`,
);

/**
 * Fetches the names of each `MediaWiki:` page to edit as well as the correspondent
 * filepaths of the code bundle on `dist/`.
 *
 * `getPagesToUpdate()` will try to get the minimum list of pages to edit if
 * possible.
 *
 * @param from        only subscribe to changes made after the specified date & time
 * @param updateAll   if set to `true`, then `getPagesToUpdate` will update all pages
 * @param forGadgets  a list of gadget names to update
 * @param forSiteInterfaces
 *                    a list of skins (e.g. Vector-2022) to update MediaWiki Site Interface
 *                    JS & CSS. Specify "Common" to update Common.css & Common.js
 * @returns           a Map object with the pagename as key, filepath as value
 */
async function getPagesToUpdate({
  from,
  updateAll,
  forGadgets,
  forSiteInterfaces,
  skipGadgetsDefinition,
}: {
  from: Date | null;
  updateAll?: boolean;
  forGadgets?: string[];
  forSiteInterfaces?: string[];
  skipGadgetsDefinition?: boolean;
}): Promise<Map<string, string>> {
  const res = new Map<string, string>();
  const restrictMode = forGadgets || forSiteInterfaces;
  const gadgetsToUpdate = new Set<string>();

  let filepaths = await (!from || updateAll || restrictMode
    ? getAllFilesFromSrc()
    : getFileChangesFromGit(from));

  for (let filepath of filepaths) {
    if (filepath.startsWith(`${gadgetsSubfolder}/`)) {
      if (basename(filepath) === "gadgets-definition.yaml") {
        if (!skipGadgetsDefinition) {
          res.set(
            "MediaWiki:Gadgets-definition",
            resolve(gadgetsDistPath, "gadgets-definition.wikitext"),
          );
        }
      } else {
        const m = filepath.match(rxGadgetFolderStructure);
        if (m !== null) {
          const gadgetId = m.groups!["gadgetId"]!;
          if (restrictMode && (forGadgets || []).every((a) => a !== gadgetId)) {
            continue;
          }
          gadgetsToUpdate.add(gadgetId);
        }
      }
    } else if (filepath.startsWith(`${mediawikiSubfolder}/`)) {
      const pagename = resolveFileExtension(basename(filepath));
      if (
        restrictMode &&
        (forSiteInterfaces || []).every(
          (a) => a.toLowerCase() !== pagename.replace(/\.(js|css)$/, "").toLowerCase(),
        )
      ) {
        continue;
      }
      res.set(`MediaWiki:${pagename}`, normalizePath(resolve(mediawikiDistPath, pagename)));
    }
  }

  gadgetsToUpdate.forEach((gadgetId) => {
    const files = getFilesInGadgetDistFolder(gadgetId);
    files.forEach((file) => {
      const pagename = `MediaWiki:Gadget-${basename(file)}`;
      res.set(pagename, file);
    });
  });

  return res;
}

/**
 * Fetch all filepaths in `src/`.
 *
 * @returns
 */
async function getAllFilesFromSrc(): Promise<string[]> {
  let entries = readdirSync(srcPath, { withFileTypes: true, recursive: true });
  let results = entries
    .filter((entry) => entry.isFile())
    .map((entry) => normalizePath(join(relative(srcPath, entry.parentPath), entry.name)));
  return results;
}

/**
 * Only fetch the paths of files changed from the specified date & time.
 *
 * @param from
 * @returns
 */
function getFileChangesFromGit(from: Date): Promise<string[]> {
  return new Promise((resolve) => {
    const cmd = `git log --since="${from.toISOString()}" --name-only --pretty=format: | sort -u | grep -ve "^$"`;
    log(`CMD EXEC: ${cmd}`);
    exec(cmd, (error, stdout, stderr) => {
      if (error || stderr) {
        log(`Error: ${error?.message || stderr}`);
        resolve([]);
        return;
      }
      let files = stdout.trim().split("\n");
      // Restrict to files within src/
      files = files
        .filter((file) => file.startsWith(`${basename(srcPath)}/`))
        .map((file) => file.replace(`${basename(srcPath)}/`, ""));
      resolve(files);
    });
  });
}

/**
 * Fetch the paths of the code bundle files comprising a gadget in `dist/`.
 *
 * @param gadgetId
 * @returns
 */
function getFilesInGadgetDistFolder(gadgetId: string): string[] {
  const folderPath = resolve(gadgetsDistPath, gadgetId);
  if (!existsSync(folderPath)) {
    return [];
  }
  let entries = readdirSync(folderPath, { withFileTypes: true, recursive: true });
  let results = entries
    .filter((entry) => entry.isFile())
    .map((entry) => normalizePath(join(entry.parentPath, entry.name)));
  return results;
}

/**
 * Main bot run
 *
 * @param bot
 * @param pagesToUpdate
 */
async function syncWikiCode(bot: Mwn, pagesToUpdate: Map<string, string>): Promise<void> {
  log("Syncing wiki code...");
  const failed = await bot.batchOperation(
    Array.from(pagesToUpdate.keys()) as string[],
    async (pageTitle: string, _index: number): Promise<void> => {
      const filepath = pagesToUpdate.get(pageTitle)!;
      const src = await readFile(filepath, { encoding: "utf-8", flag: "r" });
      await bot.save(pageTitle, src, EDIT_SUMMARY);
      log(`Edited page '${pageTitle}'`);
      return;
    },
    /* concurrencies */ 5,
    /* maxRetries */ 3,
  );
  log("Finished syncing wiki code!");
  if (!!failed && !!failed.failures) {
    const errors = Object.entries(failed.failures);
    if (errors.length > 0) {
      log(`Failed to edit the following pages:`);
      errors.forEach(([item, error]) => {
        log(`${item}\t${error}`);
      });
    }
  }
}

async function main() {
  try {
    resolveEnv();

    const argv = minimist(process.argv.slice(2));
    const convertCliArgToList = (arg: string) => {
      const arr = arg
        .trim()
        .split(/\s*,\s*/)
        .filter((i) => i !== "");
      return arr.length ? arr : undefined;
    };
    const forGadgets = convertCliArgToList(argv["gadget"] || "");
    const forSiteInterfaces = convertCliArgToList(argv["siteinterface"] || "");
    const skipGadgetsDefinition = Boolean(argv["skipGadgetsDefinition"]);
    const updateAll = forGadgets || forSiteInterfaces ? false : "update-all" in argv;
    let from: Date | null = null;

    /* Get last updated time */
    const lastUpdatedLogFileName = `last-updated${process.env.profile ? "." : ""}${process.env.profile || ""}.txt`;
    const lastUpdatedLogFile = resolve(logsFolderPath, lastUpdatedLogFileName);

    if (forSiteInterfaces) {
      log(`Updating code for the following site interfaces: ${forSiteInterfaces.join(", ")}`);
    }
    if (forGadgets) {
      log(`Updating code for the following gadgets: ${forGadgets.join(", ")}`);
    }
    if (!forSiteInterfaces && !forGadgets) {
      if (updateAll) {
        log(`Force updating all gadgets...`);
      } else {
        if (existsSync(lastUpdatedLogFile)) {
          const rw = await readFile(lastUpdatedLogFile, { encoding: "utf-8", flag: "r" });
          const rn = Date.parse(rw.trim());
          if (!isNaN(rn)) {
            from = new Date(rn);
          }
        }
        log(
          from
            ? `Updating gadgets that have been updated since ${from.toDateString()}`
            : "Updating all gadgets...",
        );
      }
    }

    log("Starting the deploy script...");

    const bot = await initBot();

    const pagesToUpdate = await getPagesToUpdate({
      from,
      updateAll,
      forGadgets,
      forSiteInterfaces,
      skipGadgetsDefinition,
    });

    syncWikiCode(bot, pagesToUpdate);

    /* Save last updated time for next time */
    await writeFile(lastUpdatedLogFile, new Date(Date.now()).toISOString(), {
      encoding: "utf-8",
      flag: "w",
    });
  } catch (err) {
    log(err);
  }
}
main();