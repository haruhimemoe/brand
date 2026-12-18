/**
 * @file tests/cli.test.ts
 * @desc The haruhime-brand command through `run`: list, write, dry run, preview (banners
 *       included), help and errors, and staying inside --root (symlinks included).
 * @author David @dvhsh (https://dvh.sh)
 * @created Wed Sep 23, 2026
 * @modified Mon Sep 28, 2026
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run, USAGE } from "../src/cli.js";

let cwd = "";
let out: string[] = [];
let err: string[] = [];
const cli = (...args: string[]) =>
  run(args, { cwd, out: (line) => out.push(line), err: (line) => err.push(line) });

beforeEach(() => {
  cwd = mkdtempSync(path.join(tmpdir(), "brand-cli-"));
  out = [];
  err = [];
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

describe("haruhime-brand", () => {
  it("lists the products", () => {
    expect(cli("list")).toBe(0);
    expect(out).toEqual([
      "haruhime\th.\thue 333\thttps://haruhime.moe",
      "packs\tpk.\thue 30\thttps://packs.haruhime.moe",
      "pools\tpl.\thue 200\thttps://pools.haruhime.moe",
      "bb\tbb.\thue 265\thttps://bb.haruhime.moe",
      "harumin\thm.\thue 350\thttps://harumin.haruhime.moe",
      "sheets\tsh.\thue 150\thttps://sheets.haruhime.moe",
      "tourney\ttr.\thue 110\thttps://tourney.haruhime.moe",
      "train\ttn.\thue 235\thttps://train.haruhime.moe",
    ]);
  });

  const app = (dir = "src/app") => mkdirSync(path.join(cwd, dir), { recursive: true });
  const touch = (file: string) => {
    mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    writeFileSync(path.join(cwd, file), "old");
  };

  it("writes a product's files into the app", () => {
    app();
    expect(cli("pools")).toBe(0);
    expect(out).toHaveLength(11);
    expect(existsSync(path.join(cwd, "public/brand/pools-wordmark.svg"))).toBe(true);
    expect(existsSync(path.join(cwd, "public/brand/pools-banner.png"))).toBe(true);
    expect(existsSync(path.join(cwd, "src/app/opengraph-image.png"))).toBe(true);
  });

  it("uses app/ when the app has no src/app", () => {
    app("app");
    expect(cli("pools")).toBe(0);
    expect(existsSync(path.join(cwd, "app/icon.svg"))).toBe(true);
    expect(existsSync(path.join(cwd, "src"))).toBe(false);
  });

  it("fails when there's no app directory, instead of creating one Next ignores", () => {
    expect(cli("pools")).toBe(1);
    expect(err.join("\n")).toContain("No app directory");
    expect(existsSync(path.join(cwd, "public"))).toBe(false);
  });

  it("refuses to add static metadata next to code that already makes it", () => {
    touch("src/app/apple-icon.tsx");
    touch("src/app/opengraph-image.tsx");
    expect(cli("packs")).toBe(1);
    const message = err.join("\n");
    expect(message).toContain(path.join("src", "app", "apple-icon.tsx"));
    expect(message).toContain(path.join("src", "app", "opengraph-image.tsx"));
    expect(message).toContain("--force");
    expect(existsSync(path.join(cwd, "public"))).toBe(false);
  });

  it("treats create-next-app's favicon.ico as a second icon", () => {
    touch("src/app/favicon.ico");
    expect(cli("pools")).toBe(1);
    expect(err.join("\n")).toContain(path.join("src", "app", "favicon.ico"));
    expect(existsSync(path.join(cwd, "public"))).toBe(false);
  });

  it("writes anyway with --force", () => {
    touch("src/app/apple-icon.tsx");
    expect(cli("packs", "--force")).toBe(0);
    expect(existsSync(path.join(cwd, "src/app/apple-icon.png"))).toBe(true);
  });

  it("says which files it replaced", () => {
    touch("public/brand/pools-icon.svg");
    app();
    expect(cli("pools")).toBe(0);
    expect(out).toContain(`replaced ${path.join(cwd, "public/brand/pools-icon.svg")}`);
  });

  it("marks existing files in a dry run", () => {
    touch("src/app/icon.svg");
    // A same-name file on a product's first run is a conflict, so this also needs --force.
    expect(cli("pools", "--dry-run", "--force")).toBe(0);
    expect(out).toContain(`${path.join(cwd, "src/app/icon.svg")} (exists)`);
  });

  it("treats a hand-made app file as a conflict on a first run", () => {
    app();
    touch("src/app/icon.svg");
    expect(cli("pools")).toBe(1);
    const message = err.join("\n");
    expect(message).toContain(path.join("src", "app", "icon.svg"));
    expect(message).toContain("--force");
    expect(existsSync(path.join(cwd, "public"))).toBe(false);
  });

  it("replaces an app file without --force once the product has run before", () => {
    app();
    expect(cli("pools")).toBe(0);
    touch("src/app/icon.svg"); // a later hand edit
    out = [];
    expect(cli("pools")).toBe(0);
    expect(out).toContain(`replaced ${path.join(cwd, "src/app/icon.svg")}`);
  });

  it("honors --root, --public and --app", () => {
    app("site/app");
    expect(cli("sheets", "--root", "site", "--public", "static", "--app", "app")).toBe(0);
    expect(existsSync(path.join(cwd, "site/static/brand/sheets-icon.svg"))).toBe(true);
    expect(existsSync(path.join(cwd, "site/app/apple-icon.png"))).toBe(true);
  });

  it("fails when an explicit --app doesn't exist, like the default path", () => {
    expect(cli("pools", "--app", "src/ap")).toBe(1);
    expect(err.join("\n")).toContain("No app directory");
    expect(existsSync(path.join(cwd, "src/ap"))).toBe(false);
    expect(existsSync(path.join(cwd, "public"))).toBe(false);
  });

  it("refuses a --root that doesn't exist when --app is given", () => {
    expect(cli("pools", "--root", "nope", "--app", "app")).toBe(1);
    expect(err.join("\n")).toContain("No app directory");
  });

  it.each([
    ["--app", ["pools", "--app", "../outside"]],
    ["--public", ["pools", "--public", "../outside"]],
  ])("refuses a %s that resolves outside --root", (flag, args) => {
    app();
    expect(cli(...args)).toBe(1);
    expect(err.join("\n")).toContain(flag);
    expect(existsSync(path.join(cwd, "public"))).toBe(false);
  });

  it("resolves an absolute --app inside --root correctly (no phantom path)", () => {
    const abs = path.join(cwd, "src/app");
    mkdirSync(abs, { recursive: true });
    expect(cli("pools", "--app", abs, "--dry-run")).toBe(0);
    expect(out[0]).toBe(path.join(cwd, "public/brand/pools-wordmark.svg"));
    expect(out.at(-1)).toBe(path.join(cwd, "src/app/opengraph-image.alt.txt"));
  });

  it("dry-runs the parent brand like a tool", () => {
    app();
    expect(cli("haruhime", "--dry-run")).toBe(0);
    expect(out).toEqual(
      [
        "public/brand/haruhime-wordmark.svg",
        "public/brand/haruhime-wordmark-on-light.svg",
        "public/brand/haruhime-icon.svg",
        "public/brand/haruhime-banner.svg",
        "public/brand/haruhime-banner-on-light.svg",
        "public/brand/haruhime-banner.png",
        "public/brand/haruhime-palette.json",
        "src/app/icon.svg",
        "src/app/apple-icon.png",
        "src/app/opengraph-image.png",
        "src/app/opengraph-image.alt.txt",
      ].map((file) => path.join(cwd, file)),
    );
    expect(existsSync(path.join(cwd, "public"))).toBe(false);
  });

  it("prints paths without writing on --dry-run", () => {
    app();
    expect(cli("packs", "--dry-run")).toBe(0);
    expect(out[0]).toBe(path.join(cwd, "public/brand/packs-wordmark.svg"));
    expect(existsSync(path.join(cwd, "public"))).toBe(false);
  });

  it("writes a preview page with every product's banners", () => {
    expect(cli("preview", "--out", "look")).toBe(0);
    const html = readFileSync(path.join(cwd, "look/index.html"), "utf8");
    // Labeled like the drawings themselves: the parent brand as "haruhime.moe".
    for (const name of [
      "haruhime.moe",
      "packs",
      "pools",
      "bb",
      "harumin",
      "sheets",
      "tourney",
      "train",
    ]) {
      expect(html).toContain(`<h2>${name} `);
      expect(html).toContain(`alt="${name} banner"`);
      expect(html).toContain(`alt="${name} banner on light"`);
    }
  });

  it("prints usage for --help", () => {
    expect(cli("--help")).toBe(0);
    expect(out).toEqual([USAGE]);
  });

  it("prints usage for the help command", () => {
    expect(cli("help")).toBe(0);
    expect(out).toEqual([USAGE]);
  });

  it("prints the package version for --version", () => {
    expect(cli("--version")).toBe(0);
    expect(out).toEqual([expect.stringMatching(/^haruhime-brand \d+\.\d+\.\d+/)]);
  });

  it.each([
    [[], USAGE],
    [["pools", "extra"], USAGE],
    [
      ["nope"],
      'Unknown product "nope". Products: haruhime, packs, pools, bb, harumin, sheets, tourney, train.',
    ],
    [["pools", "--bogus"], "Unknown option '--bogus'"],
    [["preview", "--root", "x"], "--root"],
    [["preview", "--force"], "--force"],
    [["pools", "--out", "x"], "--out"],
    [["list", "--force"], "--force"],
    [["list", "--out", "x"], "--out"],
    [["constructor", "--force"], 'Unknown product "constructor"'],
    [["toString", "--root", "x"], 'Unknown product "toString"'],
  ])("fails with exit 1 for %j", (args, message) => {
    expect(cli(...args)).toBe(1);
    expect(err.join("\n")).toContain(message);
  });
});

describe("staying inside --root", () => {
  let outside = "";
  beforeEach(() => {
    outside = mkdtempSync(path.join(tmpdir(), "brand-outside-"));
    mkdirSync(path.join(cwd, "src/app"), { recursive: true });
  });
  afterEach(() => rmSync(outside, { recursive: true, force: true }));

  it("refuses to write through a symlink that leads outside --root", () => {
    symlinkSync(outside, path.join(cwd, "public"));
    expect(cli("pools")).toBe(1);
    expect(err.join("\n")).toContain("outside --root");
    expect(err.join("\n")).toContain(path.join(cwd, "public/brand/pools-icon.svg"));
    expect(existsSync(path.join(outside, "brand"))).toBe(false);
  });

  it("refuses a dangling symlink, whose destination it can't check", () => {
    symlinkSync(path.join(outside, "gone"), path.join(cwd, "public"));
    expect(cli("pools", "--dry-run")).toBe(1);
    expect(err.join("\n")).toContain("outside --root");
  });

  it("writes through the symlink with --force", () => {
    symlinkSync(outside, path.join(cwd, "public"));
    expect(cli("pools", "--force")).toBe(0);
    expect(existsSync(path.join(outside, "brand/pools-icon.svg"))).toBe(true);
  });

  it("follows a symlink that stays inside --root", () => {
    mkdirSync(path.join(cwd, "static"));
    symlinkSync(path.join(cwd, "static"), path.join(cwd, "public"));
    expect(cli("pools")).toBe(0);
    expect(existsSync(path.join(cwd, "static/brand/pools-icon.svg"))).toBe(true);
  });

  it("takes a folder whose name starts with two dots", () => {
    mkdirSync(path.join(cwd, "..cache"));
    expect(cli("pools", "--public", "..cache")).toBe(0);
    expect(existsSync(path.join(cwd, "..cache/brand/pools-icon.svg"))).toBe(true);
  });
});
