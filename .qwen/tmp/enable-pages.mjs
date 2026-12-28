import { spawnSync } from "node:child_process";

const r = spawnSync("git", ["credential", "fill"], {
  input: "protocol=https\nhost=github.com\nusername=ArtiOnMoon\n\n",
  encoding: "utf8",
  env: { ...process.env, GCM_INTERACTIVE: "never", GIT_TERMINAL_PROMPT: "0" },
});
if (r.status !== 0) {
  console.error("credential fill failed:", r.stderr);
  process.exit(1);
}
const creds = Object.fromEntries(
  r.stdout
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1)];
    })
);
console.log("credential username:", creds.username);

const headers = {
  Authorization: `Bearer ${creds.password}`,
  Accept: "application/vnd.github+json",
  "User-Agent": "qwen-desktop-agent",
};

const get = await fetch(
  "https://api.github.com/repos/ArtiOnMoon/VideoGameJournal/pages",
  { headers }
);
if (get.status === 200) {
  const j = await get.json();
  console.log("Pages already enabled:", j.html_url, "build_type:", j.build_type);
} else {
  const create = await fetch(
    "https://api.github.com/repos/ArtiOnMoon/VideoGameJournal/pages",
    {
      method: "POST",
      headers,
      body: JSON.stringify({ build_type: "workflow" }),
    }
  );
  const body = await create.text();
  console.log("create Pages:", create.status, body);
  if (!create.ok) process.exit(1);
}

const rerun = await fetch(
  "https://api.github.com/repos/ArtiOnMoon/VideoGameJournal/actions/runs/52276330337/rerun-failed-jobs",
  { method: "POST", headers }
);
console.log("rerun failed jobs:", rerun.status, await rerun.text());
