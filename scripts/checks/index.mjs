import containerVersions from "./container-versions.mjs";
import localNeverLive from "./local-never-live.mjs";
import rootFiles from "./root-files.mjs";
import naming from "./naming.mjs";
import envNames from "./env-names.mjs";
import branchName from "./branch-name.mjs";
import collections from "./collections.mjs";
import rawCollectionLiterals from "./raw-collection-literals.mjs";
import queryIndexes from "./query-indexes.mjs";
import rulesRoleTests from "./rules-role-tests.mjs";
import sharedTypes from "./shared-types.mjs";
import orphansAndDuplicates from "./orphans-and-duplicates.mjs";
import copyGlyphs from "./copy-glyphs.mjs";
import brandTokens from "./brand-tokens.mjs";
import firstLoad from "./first-load.mjs";
import oneOrange from "./one-orange.mjs";

export const checks = [
  containerVersions, localNeverLive, rootFiles, naming, envNames, branchName,
  collections, rawCollectionLiterals, queryIndexes, rulesRoleTests, sharedTypes,
  orphansAndDuplicates, copyGlyphs, brandTokens, firstLoad, oneOrange,
];
