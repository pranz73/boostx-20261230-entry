// Entry program for the make.fun boost-x bounty (30 Dec 2026 round).
//
// The deliverable is POSTS.json: the addresses of the quote posts that
// boost make.fun's newest posts on X. This program is the local gate
// in front of that file. It reads POSTS.json from MAKEFUN_BOT_DIR,
// checks the shape the bounty expects, and writes an unchanged copy
// into MAKEFUN_OUTPUT_DIR. Node 22 standard library only; it never
// touches the network, and its output depends only on the input file,
// so two runs over the same POSTS.json produce identical bytes.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MIN_POSTS = 1;
const MAX_POSTS = 4;

// One post address: https on x.com or twitter.com, optional www. or
// mobile. prefix, then either /<handle>/status/<id> or the handle-free
// /i/web/status/<id> form. A trailing query or fragment is tolerated.
const ADDRESS =
  /^https:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/(?:i\/web\/status\/(\d+)|([A-Za-z0-9_]{1,15})\/status\/(\d+))(?:[?#]\S*)?$/;

interface PostRef {
  id: string;
  handle: string | null;
  url: string;
}

function fail(message: string): never {
  throw new Error(`POSTS.json: ${message}`);
}

function readPostsFile(botDir: string): string {
  const path = join(botDir, "POSTS.json");
  try {
    return readFileSync(path, "utf8");
  } catch {
    fail(`cannot read ${path}`);
  }
}

function extractList(raw: string): unknown[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail("file is not valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    fail('top level must be an object like {"posts": [...]}');
  }
  const posts = (parsed as Record<string, unknown>).posts;
  if (!Array.isArray(posts)) {
    fail('"posts" must be a list of post addresses');
  }
  if (posts.length < MIN_POSTS || posts.length > MAX_POSTS) {
    fail(`"posts" must hold ${MIN_POSTS} to ${MAX_POSTS} addresses, found ${posts.length}`);
  }
  return posts;
}

function parseAddress(entry: unknown, index: number): PostRef {
  if (typeof entry !== "string" || entry.trim() === "") {
    fail(`posts[${index}] is not a non-empty string`);
  }
  const url = entry.trim();
  const match = ADDRESS.exec(url);
  if (!match) {
    fail(`posts[${index}] is not an X post address: ${url}`);
  }
  return { id: match[1] ?? match[3], handle: match[2] ?? null, url };
}

// Cross-checks across the whole list. Every post must be distinct:
// the same status id twice would waste a slot and reads as one boost
// counted twice. All named handles must agree, because the bounty
// ties the posts and their likes to a single public X account; the
// handle-free /i/web/status/ form simply abstains from that vote.
function crossCheck(refs: PostRef[]): void {
  const seenIds = new Set<string>();
  const handles = new Set<string>();
  for (const ref of refs) {
    if (seenIds.has(ref.id)) {
      fail(`status id ${ref.id} appears more than once`);
    }
    seenIds.add(ref.id);
    if (ref.handle !== null) {
      handles.add(ref.handle.toLowerCase());
    }
  }
  if (handles.size > 1) {
    fail(`posts name more than one account: ${[...handles].sort().join(", ")}`);
  }
}

function main(): void {
  const botDir = process.env.MAKEFUN_BOT_DIR ?? ".";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "out";
  const raw = readPostsFile(botDir);
  const refs = extractList(raw).map(parseAddress);
  crossCheck(refs);
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, "POSTS.json"), raw);
  console.log(`ok: ${refs.length} post address(es) validated and copied`);
}

main();
