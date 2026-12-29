import { describe, expect, it } from 'vitest';
import { SIGN_PHRASE, buildComment, evaluate, isRecheckComment, isSignComment, run } from './cla-check.js';

const owner = { id: 611100, login: 'kspears', type: 'User' };
const claude = { id: 81847, login: 'claude', type: 'User' };
const dependabot = { id: 49699333, login: 'dependabot[bot]', type: 'Bot' };
const otherBot = { id: 5, login: 'some-app[bot]', type: 'Bot' };
const alice = { id: 1, login: 'alice', type: 'User' };
const bob = { id: 2, login: 'bob', type: 'User' };

const commitsBy = (...authors) => authors.map((author, i) => ({ sha: `${i}`.repeat(40), author }));
const check = (user, authors, signatures = []) =>
  evaluate({ user, commits: authors.length }, commitsBy(...authors), signatures);
const logins = ({ missing }) => missing.map(({ login }) => login);

describe('evaluate', () => {
  it('passes the owner, with or without Claude commits', () => {
    expect(check(owner, [owner, claude]).ok).toBe(true);
  });

  it('passes Dependabot', () => {
    expect(check(dependabot, [dependabot]).ok).toBe(true);
  });

  it('requires the opener to sign when Claude wrote every commit', () => {
    expect(logins(check(alice, [claude]))).toEqual(['alice']);
  });

  it('requires the opener to sign when the commits claim to be from the owner', () => {
    expect(logins(check(alice, [owner]))).toEqual(['alice']);
  });

  it('requires other human commit authors to sign', () => {
    expect(logins(check(owner, [owner, alice, bob, alice]))).toEqual(['alice', 'bob']);
    expect(logins(check(dependabot, [dependabot, alice]))).toEqual(['alice']);
  });

  it('matches signatures by account id, not login', () => {
    expect(check(alice, [alice], [{ id: 1, login: 'old-name' }]).ok).toBe(true);
    expect(check(alice, [alice], [{ id: 9, login: 'alice' }]).ok).toBe(false);
  });

  it('fails when a bot or Claude opens the pull request', () => {
    expect(check(otherBot, [otherBot]).ok).toBe(false);
    expect(check(claude, [claude]).ok).toBe(false);
  });

  it('fails when an author has no GitHub account or commits are missing', () => {
    expect(check(owner, [null]).ok).toBe(false);
    expect(evaluate({ user: owner, commits: 251 }, commitsBy(owner), []).ok).toBe(false);
  });
});

describe('comments', () => {
  it('accepts the exact phrase only', () => {
    expect(isSignComment(`  ${SIGN_PHRASE}.\n`)).toBe(true);
    expect(isSignComment(`Should I post "${SIGN_PHRASE}"?`)).toBe(false);
    expect(isSignComment(`> ${SIGN_PHRASE}`)).toBe(false);
    expect(isRecheckComment('Recheck CLA')).toBe(true);
  });

  it('never makes the bot comment itself count as a signature', () => {
    expect(isSignComment(buildComment(check(alice, [alice]), 'url'))).toBe(false);
  });
});

function fakeGitHub({ pr, commits, signatures = null, conflicts = 0 }) {
  const state = { signatures, statuses: [], comments: [], conflicts };
  const notFound = () => Object.assign(new Error('not found'), { status: 404 });
  const request = async (method, path, body) => {
    const route = `${method} ${path}`;
    if (route === 'GET /pulls/7') return pr;
    if (route === 'GET /contents/CLA.md') return { sha: 'cla-sha' };
    if (route.startsWith('GET /contents/signatures.json')) {
      if (!state.signatures) throw notFound();
      return { sha: 'file-sha', content: Buffer.from(JSON.stringify(state.signatures)).toString('base64') };
    }
    if (route === 'PUT /contents/signatures.json') {
      if (state.conflicts > 0) {
        state.conflicts -= 1;
        state.signatures = [...state.signatures, { id: 100 + state.conflicts }];
        throw Object.assign(new Error('conflict'), { status: 409 });
      }
      expect(body.branch).toBe('cla-signatures');
      state.signatures = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
      return {};
    }
    if (route === 'POST /git/trees') {
      state.pending = JSON.parse(body.tree[0].content);
      return { sha: 'tree' };
    }
    if (route === 'POST /git/commits') return { sha: 'commit' };
    if (route === 'POST /git/refs') {
      state.signatures = state.pending;
      return {};
    }
    if (route === 'POST /statuses/head') return state.statuses.push(body.state);
    if (route === 'POST /issues/7/comments') {
      return state.comments.push({ id: 1, user: { login: 'github-actions[bot]' }, body: body.body });
    }
    if (route === 'PATCH /issues/comments/1') {
      state.comments[0].body = body.body;
      return {};
    }
    throw new Error(`Unexpected ${route}`);
  };
  const list = async (path) => (path.endsWith('/commits') ? commits : state.comments);
  return { github: { request, list }, state };
}

describe('run', () => {
  const pr = { user: alice, commits: 1, head: { sha: 'head' } };
  const commits = commitsBy(claude);
  const urls = { claUrl: 'cla-url', runUrl: 'run-url' };
  const opened = { pull_request: { number: 7 } };
  const commentFrom = (user, body = SIGN_PHRASE) => ({
    issue: { number: 7 },
    comment: { user, body, created_at: '2026-01-01T00:00:00Z', html_url: 'comment-url' },
  });

  it('asks once, then records the signature and passes', async () => {
    const { github, state } = fakeGitHub({ pr, commits });
    await run(github, opened, urls);
    await run(github, opened, urls);
    expect(state.statuses).toEqual(['failure', 'failure']);
    expect(state.comments).toHaveLength(1);
    expect(state.comments[0].body).toContain('@alice');

    await run(github, commentFrom(alice), urls);
    expect(state.signatures).toEqual([
      { id: 1, login: 'alice', signedAt: '2026-01-01T00:00:00Z', comment: 'comment-url', claSha: 'cla-sha' },
    ]);
    expect(state.statuses.at(-1)).toBe('success');
    expect(state.comments[0].body).not.toContain('@alice');
  });

  it('does not let someone else sign for the opener', async () => {
    const { github, state } = fakeGitHub({ pr, commits });
    await run(github, commentFrom(bob), urls);
    expect(state.signatures).toBeNull();
    expect(state.statuses).toEqual(['failure']);
  });

  it('keeps the other signature when two people sign at once', async () => {
    const { github, state } = fakeGitHub({ pr, commits, signatures: [], conflicts: 1 });
    await run(github, commentFrom(alice), urls);
    expect(state.signatures.map(({ id }) => id)).toEqual([100, 1]);
    expect(state.statuses).toEqual(['success']);
  });

  it('ignores ordinary comments and posts nothing on a passing pull request', async () => {
    const { github, state } = fakeGitHub({ pr: { ...pr, user: owner }, commits });
    expect(await run(github, commentFrom(alice, 'nice work'), urls)).toBeNull();
    await run(github, opened, urls);
    expect(state.statuses).toEqual(['success']);
    expect(state.comments).toHaveLength(0);
  });

  it('reports an error status when the check cannot finish', async () => {
    const { github, state } = fakeGitHub({ pr, commits });
    github.list = async () => {
      throw new Error('boom');
    };
    await expect(run(github, opened, urls)).rejects.toThrow('boom');
    expect(state.statuses).toEqual(['error']);
  });
});
