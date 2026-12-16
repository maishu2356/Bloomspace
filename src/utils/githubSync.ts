import { AppState } from '../types';

export interface SyncResult {
  ok: boolean;
  gistId?: string;
  data?: AppState;
  message: string;
}

const GIST_FILENAME = 'bloomspace-data.json';

export async function pushToGitHubGist(
  token: string,
  gistId: string,
  state: AppState
): Promise<SyncResult> {
  if (!token.trim()) {
    return { ok: false, message: 'Please enter a GitHub Personal Access Token first.' };
  }

  // Strip the token itself before saving to Gist for safety
  const sanitizedState: AppState = {
    ...state,
    settings: {
      ...state.settings,
      githubSync: {
        ...state.settings.githubSync,
        token: '',
      },
    },
  };

  const payload = {
    description: 'BloomSpace Personal Backup (Private)',
    public: false,
    files: {
      [GIST_FILENAME]: {
        content: JSON.stringify(sanitizedState, null, 2),
      },
    },
  };

  const isUpdate = Boolean(gistId.trim());
  const url = isUpdate
    ? `https://api.github.com/gists/${gistId.trim()}`
    : 'https://api.github.com/gists';

  try {
    const res = await fetch(url, {
      method: isUpdate ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        ok: false,
        message: `GitHub returned ${res.status}. Check token permissions (needs 'gist' scope). ${errText.slice(0, 80)}`,
      };
    }

    const json = await res.json();
    return {
      ok: true,
      gistId: json.id,
      message: isUpdate
        ? 'Synced your BloomSpace backup to GitHub!'
        : 'Created private GitHub Gist backup!',
    };
  } catch (err) {
    return {
      ok: false,
      message: `Network error syncing to GitHub: ${(err as Error).message}`,
    };
  }
}

export async function pullFromGitHubGist(token: string, gistId: string): Promise<SyncResult> {
  if (!token.trim() || !gistId.trim()) {
    return { ok: false, message: 'Both GitHub Token and Gist ID are required to restore.' };
  }

  try {
    const res = await fetch(`https://api.github.com/gists/${gistId.trim()}`, {
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/vnd.github+json',
      },
    });

    if (!res.ok) {
      return { ok: false, message: `Could not fetch Gist (${res.status}). Check token & Gist ID.` };
    }

    const json = await res.json();
    const file = json.files?.[GIST_FILENAME];
    if (!file?.content) {
      return { ok: false, message: `No ${GIST_FILENAME} found in that Gist.` };
    }

    const parsed = JSON.parse(file.content) as AppState;
    return {
      ok: true,
      gistId: json.id,
      data: parsed,
      message: 'Restored BloomSpace data from GitHub!',
    };
  } catch (err) {
    return {
      ok: false,
      message: `Error restoring from GitHub: ${(err as Error).message}`,
    };
  }
}
