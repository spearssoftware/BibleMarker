#!/usr/bin/env node
// CLA check, run by .github/workflows/cla.yml. The person who opens a pull request must have
// signed CLA.md, and so must any other human who authored a commit in it. Code written by an AI
// assistant or a bot counts under the person who opened the pull request.
//
// Signatures live in signatures.json on the `cla-signatures` branch.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SIGN_PHRASE = 'I have read the CLA and I agree to it';
export const RECHECK_PHRASE = 'recheck cla';

const STATUS_CONTEXT = 'cla';
const SIGNATURES_BRANCH = 'cla-signatures';
const SIGNATURES_FILE = 'signatures.json';
const COMMENT_MARKER = '<!-- cla-check -->';
const GITHUB_ACTIONS_LOGIN = 'github-actions[bot]';
// GitHub returns at most this many commits for a pull request.
const MAX_COMMITS = 250;

// Matched by account id, because a login can be renamed and claimed by someone else.
const OWNER_ID = 611100; // kspears, the Project Owner in CLA.md
const DEPENDABOT_ID = 49699333;
const CLAUDE_ID = 81847; // a regular user account, so its type does not mark it as a bot

const isAutomation = (user) => user.type === 'Bot' || user.id === CLAUDE_ID;

function normalize(text) {
  return (text ?? '').trim().replace(/\s+/g, ' ').replace(/\.$/, '').toLowerCase();
}

export const isSignComment = (body) => normalize(body) === normalize(SIGN_PHRASE);
export const isRecheckComment = (body) => normalize(body) === normalize(RECHECK_PHRASE);

/** Decides who still has to sign, and what signing alone cannot fix. */
export function evaluate(pr, commits, signatures) {
  const problems = [];
  const signers = new Map();

  if (isAutomation(pr.user)) {
    if (pr.user.id !== DEPENDABOT_ID) {
      problems.push(`A person must open this pull request, not \`${pr.user.login}\`.`);
    }
  } else {
    signers.set(pr.user.id, pr.user.login);
  }

  if (pr.commits > MAX_COMMITS || commits.length < pr.commits) {
    problems.push(`Not every commit could be checked. The limit is ${MAX_COMMITS} per pull request.`);
  }

  for (const { sha, author } of commits) {
    if (!author?.id) {
      problems.push(`Commit ${sha.slice(0, 7)} has an author email that is not linked to a GitHub account.`);
    } else if (!isAutomation(author)) {
      signers.set(author.id, author.login);
    }
  }

  const signed = new Set(signatures.map((signature) => signature.id));
  const missing = [...signers]
    .filter(([id]) => id !== OWNER_ID && !signed.has(id))
    .map(([id, login]) => ({ id, login }));

  return { ok: missing.length === 0 && problems.length === 0, missing, problems };
}

export function buildComment({ ok, missing, problems }, claUrl) {
  if (ok) return `${COMMENT_MARKER}\nEveryone who needs to sign the [CLA](${claUrl}) has signed it. Thank you!`;

  const lines = [COMMENT_MARKER];
  if (missing.length > 0) {
    lines.push(
      `Thanks for contributing! Before this can be merged, ${missing.map(({ login }) => `@${login}`).join(', ')} must sign the [Contributor License Agreement](${claUrl}).`,
      '',
      'To sign, read it and then post this as a comment on this pull request:',
      '',
      `> ${SIGN_PHRASE}`,
      '',
      'You only need to do this once. It covers everything you submit, including code written with AI tools.',
    );
  }
  if (problems.length > 0) {
    if (missing.length > 0) lines.push('');
    lines.push('The CLA check also needs these fixed:', '', ...problems.map((problem) => `- ${problem}`));
  }
  lines.push('', `Comment \`${RECHECK_PHRASE}\` to run the check again.`);
  return lines.join('\n');
}

function describe({ ok, missing, problems }) {
  if (ok) return 'Everyone who needs to sign the CLA has signed it.';
  if (missing.length > 0) return `Waiting for ${missing.length} CLA signature${missing.length === 1 ? '' : 's'}.`;
  return problems.length === 1 ? 'One problem to fix. See the comment.' : `${problems.length} problems to fix. See the comment.`;
}

export function createGitHub(token, repo, fetchImpl = fetch) {
  const request = async (method, path, body) => {
    const response = await fetchImpl(`https://api.github.com/repos/${repo}${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
      },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) {
      const error = new Error(`${method} ${path} failed with ${response.status}: ${await response.text()}`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  };
  const list = async (path) => {
    const items = [];
    for (let page = 1; ; page += 1) {
      const batch = await request('GET', `${path}?per_page=100&page=${page}`);
      items.push(...batch);
      if (batch.length < 100) return items;
    }
  };
  return { request, list };
}

async function readSignatures({ request }) {
  try {
    const file = await request('GET', `/contents/${SIGNATURES_FILE}?ref=${SIGNATURES_BRANCH}`);
    return { sha: file.sha, signatures: JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')) };
  } catch (error) {
    if (error.status === 404) return { sha: null, signatures: [] };
    throw error;
  }
}

const serialize = (signatures) => `${JSON.stringify(signatures, null, 2)}\n`;

/** Starts the branch with no shared history, so it only ever holds signatures. */
async function createSignaturesBranch({ request }, signatures, message) {
  const tree = await request('POST', '/git/trees', {
    tree: [{ path: SIGNATURES_FILE, mode: '100644', type: 'blob', content: serialize(signatures) }],
  });
  const commit = await request('POST', '/git/commits', { message, tree: tree.sha, parents: [] });
  await request('POST', '/git/refs', { ref: `refs/heads/${SIGNATURES_BRANCH}`, sha: commit.sha });
}

export async function recordSignature(github, signature) {
  const message = `Record CLA signature from ${signature.login}`;
  for (let attempt = 1; ; attempt += 1) {
    const { sha, signatures } = await readSignatures(github);
    if (signatures.some(({ id }) => id === signature.id)) return signatures;
    const updated = [...signatures, signature];
    try {
      if (sha) {
        await github.request('PUT', `/contents/${SIGNATURES_FILE}`, {
          message,
          sha,
          branch: SIGNATURES_BRANCH,
          content: Buffer.from(serialize(updated)).toString('base64'),
        });
      } else {
        await createSignaturesBranch(github, updated, message);
      }
      return updated;
    } catch (error) {
      // Someone else signed in between (409), or created the branch first (422).
      if (![409, 422].includes(error.status) || attempt === 3) throw error;
    }
  }
}

async function updateComment({ request, list }, number, result, claUrl) {
  const comments = await list(`/issues/${number}/comments`);
  const existing = comments.find(
    ({ user, body }) => user?.login === GITHUB_ACTIONS_LOGIN && body?.startsWith(COMMENT_MARKER),
  );
  const body = buildComment(result, claUrl);
  if (existing) {
    if (existing.body !== body) await request('PATCH', `/issues/comments/${existing.id}`, { body });
  } else if (!result.ok) {
    await request('POST', `/issues/${number}/comments`, { body });
  }
}

export async function run(github, event, { claUrl, runUrl }) {
  const { comment } = event;
  const signing = Boolean(comment) && isSignComment(comment.body);
  if (comment && !signing && !isRecheckComment(comment.body)) return null;

  const number = comment ? event.issue.number : event.pull_request.number;
  const pr = await github.request('GET', `/pulls/${number}`);
  const setStatus = (state, description) =>
    github.request('POST', `/statuses/${pr.head.sha}`, {
      state,
      description,
      context: STATUS_CONTEXT,
      target_url: runUrl,
    });

  try {
    const commits = await github.list(`/pulls/${number}/commits`);
    let { signatures } = await readSignatures(github);
    let result = evaluate(pr, commits, signatures);

    // Only someone this pull request is waiting on can sign, and only for themselves.
    if (signing && result.missing.some(({ id }) => id === comment.user.id)) {
      const cla = await github.request('GET', '/contents/CLA.md');
      signatures = await recordSignature(github, {
        id: comment.user.id,
        login: comment.user.login,
        signedAt: comment.created_at,
        comment: comment.html_url,
        claSha: cla.sha,
      });
      result = evaluate(pr, commits, signatures);
    }

    await setStatus(result.ok ? 'success' : 'failure', describe(result));
    await updateComment(github, number, result, claUrl);
    return result;
  } catch (error) {
    await setStatus('error', 'The CLA check could not finish. See the workflow run.');
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_EVENT_PATH, GITHUB_RUN_ID } = process.env;
  const event = JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8'));
  const repoUrl = `https://github.com/${GITHUB_REPOSITORY}`;
  const result = await run(createGitHub(GITHUB_TOKEN, GITHUB_REPOSITORY), event, {
    claUrl: `${repoUrl}/blob/main/CLA.md`,
    runUrl: `${repoUrl}/actions/runs/${GITHUB_RUN_ID}`,
  });
  console.log(result ? JSON.stringify(result) : 'Not a CLA comment, nothing to do.');
}
