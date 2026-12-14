import { formatTime, RULESET } from '../game/ranked.js';

async function request(query = '', payload) {
  const response = await fetch('./api/leaderboard' + query, payload ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  } : {});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Online rankings are unavailable. You can still play a practice run.');
    error.status = response.status;
    throw error;
  }
  return data;
}

const byId = id => document.getElementById(id);
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const queryFor = (route, page) => '?' + new URLSearchParams({ route, page });

function notice(element, text, error = false) {
  element.textContent = text;
  element.dataset.error = String(error);
}

export function onlineRankings({ routes, launch, profileChanged }) {
  const player = byId('player');
  const board = byId('leaderboard');
  const form = byId('player-form');
  const username = byId('player-name');
  const recovery = byId('player-code');
  const field = byId('recovery-field');
  const formStatus = byId('player-status');
  const submit = byId('player-submit');
  const switchMode = byId('player-switch');
  const playerOpen = byId('player-open');
  const recoveryPanel = byId('player-recovery');
  const sessionPanel = byId('player-session');
  const practice = byId('practice-start');
  const boardRoute = byId('board-route');
  const boardStatus = byId('board-status');
  const personal = byId('board-personal');
  const results = byId('board-results');
  const table = byId('board-rows');
  const pagination = byId('board-pages');
  const prev = byId('board-prev');
  const next = byId('board-next');
  let profile = null;
  let sessionRevision = 0;
  let startAfterJoin = false;
  let recovering = false;
  let activeRequest = 0;
  let currentPage = 1;

  function setProfile(value) {
    sessionRevision++;
    profile = value;
    playerOpen.textContent = profile ? '@' + profile.username : 'Join leaderboard';
    profileChanged();
  }

  function showForm(recoveringPlayer) {
    recovering = recoveringPlayer;
    byId('player-title').textContent = recovering ? 'Sign in' : 'Join leaderboard';
    byId('player-intro').textContent = recovering ? 'Enter the username and recovery code you saved.' :
      'Choose a unique username to rank your finished runs.';
    field.hidden = !recovering;
    recovery.required = recovering;
    recovery.value = '';
    submit.textContent = recovering ? 'Sign in' : 'Claim username';
    switchMode.textContent = recovering ? 'Create a username' : 'Returning player';
    form.hidden = false;
    recoveryPanel.hidden = true;
    sessionPanel.hidden = true;
    practice.hidden = false;
    notice(formStatus, '');
  }

  function openPlayer(shouldLaunch) {
    startAfterJoin = shouldLaunch;
    showForm(false);
    if (profile) {
      byId('player-title').textContent = 'Driver profile';
      byId('player-session-name').textContent = 'Signed in as @' + profile.username;
      sessionPanel.hidden = false;
      form.hidden = true;
    }
    if (!player.open) player.showModal();
    if (!form.hidden) username.focus();
  }

  function continueAfterLogin() {
    player.close();
    if (startAfterJoin && profile) launch(profile.username);
  }

  playerOpen.addEventListener('click', () => openPlayer(false));
  const playerClose = byId('player-close');
  playerClose.addEventListener('click', () => player.close());
  player.addEventListener('cancel', event => { if (submit.disabled) event.preventDefault(); });
  player.addEventListener('close', () => { byId('new-player-code').value = ''; });
  switchMode.addEventListener('click', () => { showForm(!recovering); username.focus(); });
  byId('player-continue').addEventListener('click', continueAfterLogin);
  practice.addEventListener('click', () => { player.close(); launch(null); });

  byId('player-copy').addEventListener('click', async () => {
    const code = byId('new-player-code');
    try {
      await navigator.clipboard.writeText(code.value);
      notice(formStatus, 'Recovery code copied.');
    } catch {
      code.focus();
      code.select();
      notice(formStatus, 'Copy the selected recovery code.');
    }
  });

  byId('player-sign-out').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await request('', { action: 'sign-out' });
      setProfile(null);
      showForm(false);
      username.focus();
      notice(formStatus, 'Signed out.');
    } catch (error) {
      notice(formStatus, error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    switchMode.disabled = true;
    playerClose.disabled = true;
    practice.disabled = true;
    notice(formStatus, recovering ? 'Signing in…' : 'Claiming username…');
    try {
      const data = await request('', { action: recovering ? 'recover' : 'join', username: username.value, code: recovery.value });
      setProfile(data.profile);
      recovery.value = '';
      notice(formStatus, '');
      if (!data.code) {
        if (player.open) continueAfterLogin();
        return;
      }
      form.hidden = true;
      recoveryPanel.hidden = false;
      practice.hidden = true;
      byId('player-title').textContent = 'Save recovery code';
      byId('new-player-code').value = data.code;
      if (!player.open) player.showModal();
      byId('player-continue').focus();
    } catch (error) {
      notice(formStatus, error.message, true);
    } finally {
      submit.disabled = false;
      switchMode.disabled = false;
      playerClose.disabled = false;
      practice.disabled = false;
    }
  });

  function renderRows(entries) {
    table.replaceChildren(...entries.map(entry => {
      const row = document.createElement('tr');
      row.dataset.own = entry.own;
      const rank = document.createElement('td');
      rank.textContent = '#' + entry.rank;
      const name = document.createElement('th');
      name.scope = 'row';
      name.textContent = entry.username;
      if (entry.own) {
        const label = document.createElement('span');
        label.className = 'rank-you';
        label.textContent = '(you)';
        name.append(label);
      }
      const time = document.createElement('td');
      time.className = 'rank-time';
      time.textContent = formatTime(entry.timeMs);
      const achieved = document.createElement('td');
      achieved.className = 'rank-date';
      const dateStamp = document.createElement('time');
      dateStamp.dateTime = entry.finishedAt;
      dateStamp.textContent = date.format(new Date(entry.finishedAt));
      achieved.append(dateStamp);
      row.append(rank, name, time, achieved);
      return row;
    }));
  }

  async function loadPage(page) {
    currentPage = page;
    const requestId = ++activeRequest;
    results.hidden = true;
    personal.hidden = true;
    notice(boardStatus, 'Loading leaderboard…');
    try {
      const data = await request(queryFor(boardRoute.value, page));
      if (requestId !== activeRequest) return;
      currentPage = data.page;
      notice(boardStatus, data.total
        ? data.total + (data.total === 1 ? ' ranked driver' : ' ranked drivers') + ' · Fastest first'
        : 'No verified finishes yet. Finish this terrain in a ranked run to set the first time.');
      if (data.personal) {
        personal.hidden = false;
        personal.textContent = 'Your best · #' + data.personal.rank + ' · ' + formatTime(data.personal.timeMs);
      }
      renderRows(data.entries);
      results.hidden = !data.entries.length;
      pagination.hidden = data.pages < 2;
      prev.disabled = data.page === 1;
      next.disabled = data.page === data.pages;
      byId('board-page').textContent = 'Page ' + data.page + ' of ' + data.pages;
    } catch (error) {
      if (requestId === activeRequest) notice(boardStatus, error.message, true);
    }
  }

  for (const route of routes) boardRoute.add(new Option(route.name, route.id));
  boardRoute.addEventListener('change', () => loadPage(1));
  byId('board-refresh').addEventListener('click', () => loadPage(currentPage));
  byId('leaderboard-close').addEventListener('click', () => board.close());
  prev.addEventListener('click', () => loadPage(currentPage - 1));
  next.addEventListener('click', () => loadPage(currentPage + 1));

  return {
    async initialize() {
      const revision = sessionRevision;
      try {
        const data = await request();
        if (revision === sessionRevision) setProfile(data.profile);
        return true;
      } catch { return revision !== sessionRevision; }
    },
    get profile() { return profile; },
    start() {
      if (profile) launch(profile.username);
      else openPlayer(true);
    },
    open(route) {
      boardRoute.value = route;
      board.showModal();
      currentPage = 1;
      loadPage(1);
    },
    handleController(edges) {
      if (board.open) {
        if (edges.has(1)) board.close();
        return true;
      }
      if (!player.open) return false;
      if (edges.has(1) && !submit.disabled) player.close();
      if (edges.has(0) && !submit.disabled) {
        if (!recoveryPanel.hidden) continueAfterLogin();
        else if (!practice.hidden) practice.click();
      }
      return true;
    },
    async personal(route) {
      const data = await request(queryFor(route, 1));
      return data.personal;
    },
    finish(route, playerName, tape) {
      return request('', { action: 'finish', route, username: playerName, ruleset: RULESET, tape });
    },
  };
}
