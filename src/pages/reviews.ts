/**
 * 口コミ画面（Phase 7）。原案: Claude（2026-12-17）。
 * 投稿は承認制。管理者タブで承認・却下・AIチェック記録。
 */
import type { Spot } from '../types';
import { API_BASE, el, findPrefecture, loadWithFallback } from './shared';

const BASE = API_BASE.replace(/\/+$/, '');
const PAGE_SIZE = 20;
const ADMIN_STATUSES: [string, string][] = [
  ['pending', '確認待ち'], ['reported', '通報あり'], ['approved', '公開中'],
  ['rejected', '却下'], ['hidden', '非表示'],
];
const AI_LABELS: Record<string, string> = { ok: '問題なし', warn: '注意', ng: '不適切' };

interface Review {
  id: number;
  spotId: string;
  displayName: string | null;
  rating: number;
  comment: string;
  visitedAt: string | null;
  createdAt: string;
}

interface AdminReview extends Review {
  status: string;
  spotName: string | null;
  aiCheck: unknown;
  reports: { reason: string; createdAt: string }[];
}

interface ListResponse {
  reviews: Review[];
  total: number;
  averageRating: number | null;
}

interface AdminListResponse {
  reviews: AdminReview[];
  total: number;
}

class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new ApiError('サーバーに接続できませんでした。時間をおいて再度お試しください。');
  }
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: unknown })
    | null;
  if (!response.ok) {
    throw new ApiError(
      typeof data?.error === 'string' ? data.error : 'エラーが発生しました。',
      response.status,
    );
  }
  if (!data) throw new ApiError('サーバーの応答を読み取れませんでした。');
  return data;
}

function postJson<T>(path: string, body: unknown, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return api<T>(path, { method: 'POST', headers, body: JSON.stringify(body) });
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'エラーが発生しました。';
}

function personalInfoWarning(text: string): string | null {
  const normalized = text.normalize('NFKC');
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(normalized)) {
    return 'メールアドレスらしき文字列';
  }
  const candidates = normalized.match(
    /(?<!\d)(?:\+81[-\s()]*|\(?0)\d{1,4}[-\s()]*\d{1,4}[-\s()]*\d{3,4}(?!\d)/g,
  ) ?? [];
  for (const candidate of candidates) {
    const digits = candidate.replace(/\D/g, '');
    if (digits.startsWith('81')) {
      if (digits.length >= 11 && digits.length <= 12) return '電話番号らしき文字列';
    } else if (digits.length >= 10 && digits.length <= 11) {
      return '電話番号らしき文字列';
    }
  }
  if (/\d{3}-\d{4}/.test(normalized)) return '郵便番号らしき文字列';
  if (/(?:https?:\/\/|www\.)/i.test(normalized)) return 'URLらしき文字列';
  return null;
}

function field(label: string, control: HTMLElement): HTMLElement {
  const node = el('label', 'review-field');
  node.append(el('span', 'review-label', label), control);
  return node;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const node = el('button', 'review-button', label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function messageArea(): { node: HTMLElement; show: (text: string, isError?: boolean) => void } {
  const node = el('p', 'review-message');
  node.setAttribute('role', 'status');
  return {
    node,
    show(text, isError = false) {
      node.textContent = text;
      node.classList.toggle('review-error', isError);
    },
  };
}

function pager(onMove: (delta: number) => void): {
  node: HTMLElement;
  update: (page: number, total: number) => void;
} {
  const node = el('div', 'review-pager');
  const previous = button('前へ', () => onMove(-1));
  const next = button('次へ', () => onMove(1));
  const label = el('span', 'review-meta');
  node.append(previous, label, next);
  node.hidden = true;
  return {
    node,
    update(page, total) {
      const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      node.hidden = pages <= 1;
      label.textContent = `${page + 1} / ${pages} ページ`;
      previous.disabled = page <= 0;
      next.disabled = page + 1 >= pages;
    },
  };
}

function reviewCard(review: Review): HTMLElement {
  const card = el('article', 'card review-card');
  const stars = el('span', 'review-stars', '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating));
  stars.setAttribute('role', 'img');
  stars.setAttribute('aria-label', `評価 5点中${review.rating}点`);
  card.append(
    stars,
    el('p', 'review-comment', review.comment),
    el('p', 'review-meta',
      `${review.displayName ?? '匿名'}${review.visitedAt ? `／訪問時期：${review.visitedAt.slice(0, 7)}` : ''}`),
  );
  return card;
}

function reportBox(reviewId: number): HTMLElement {
  const box = el('details', 'review-report-box');
  const reason = el('textarea', 'review-input');
  reason.rows = 3;
  reason.maxLength = 500;
  const message = messageArea();
  const send = button('通報を送信', async () => {
    if (!reason.value.trim()) {
      message.show('通報の理由を入力してください。', true);
      return;
    }
    send.disabled = true;
    message.show('送信中…');
    try {
      await postJson(`/api/reviews/${reviewId}/report`, { reason: reason.value });
      reason.value = '';
      message.show('通報を受け付けました。ご協力ありがとうございます。');
    } catch (error) {
      message.show(errorMessage(error), true);
    } finally {
      send.disabled = false;
    }
  });
  box.append(el('summary', '', '通報する'), field('理由（必須）', reason), send, message.node);
  return box;
}

function publicView(): HTMLElement {
  const root = el('section', 'review-public');
  const spotSelect = el('select', 'review-input');
  const spotMessage = messageArea();
  const summary = el('p', 'review-summary');
  const list = el('div', 'review-list');
  const listMessage = messageArea();

  let spots: Spot[] = [];
  let isSample = false;
  let page = 0;
  let sequence = 0;

  const load = async (): Promise<void> => {
    const current = ++sequence;
    const spotId = spotSelect.value;
    if (!spotId) {
      summary.textContent = '';
      list.replaceChildren();
      pages.update(0, 0);
      return;
    }
    listMessage.show('読み込み中…');
    try {
      const query = new URLSearchParams({
        spotId, limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE),
      });
      const data = await api<ListResponse>(`/api/reviews?${query}`);
      if (current !== sequence) return;
      summary.textContent = data.averageRating === null
        ? '評価はまだありません'
        : `平均評価 ${data.averageRating.toFixed(1)}（${data.total}件）`;
      list.replaceChildren(...data.reviews.map((review) => {
        const card = reviewCard(review);
        card.append(reportBox(review.id));
        return card;
      }));
      if (data.reviews.length === 0) {
        list.append(el('p', 'review-empty', 'まだ口コミはありません。最初の口コミを投稿してみてください。'));
      }
      pages.update(page, data.total);
      listMessage.show('');
    } catch (error) {
      if (current !== sequence) return;
      summary.textContent = '';
      list.replaceChildren();
      pages.update(0, 0);
      listMessage.show(errorMessage(error), true);
    }
  };

  const pages = pager((delta) => { page += delta; void load(); });

  const form = el('form', 'card review-form');
  const name = el('input', 'review-input');
  name.maxLength = 30;
  name.setAttribute('autocomplete', 'nickname');
  const rating = el('select', 'review-input');
  for (const value of [5, 4, 3, 2, 1]) {
    const option = el('option', '', `${value}（${'★'.repeat(value)}${'☆'.repeat(5 - value)}）`);
    option.value = String(value);
    rating.append(option);
  }
  const visited = el('input', 'review-input');
  visited.type = 'month';
  const comment = el('textarea', 'review-input');
  comment.required = true;
  comment.maxLength = 1000;
  comment.rows = 6;
  const trap = el('input', 'review-trap');
  trap.name = 'website';
  trap.autocomplete = 'off';
  trap.tabIndex = -1;
  trap.setAttribute('aria-hidden', 'true');
  const rules = el('ul', 'review-rules');
  for (const text of [
    '個人情報（氏名・住所・電話番号・メールアドレスなど）は書かないでください。',
    '誹謗中傷・差別的な表現は禁止です。',
    '実際に訪問していない内容や、事実と異なる内容は書かないでください。',
    '宣伝・スパム・URLの投稿は禁止です。',
    '投稿は確認（承認）後に公開されます。公開まで時間がかかる場合があります。',
  ]) {
    rules.append(el('li', '', text));
  }
  const warning = el('p', 'review-warning');
  warning.hidden = true;
  const submit = el('button', 'review-button', '口コミを投稿する');
  submit.type = 'submit';
  submit.disabled = true;
  const formMessage = messageArea();
  form.append(
    field('表示名（任意、空欄の場合は「匿名」）', name),
    field('評価', rating),
    field('訪問時期（任意）', visited),
    field('コメント', comment),
    trap,
    rules,
    warning,
    submit,
    formMessage.node,
  );

  let sending = false;
  const updateWarning = (): void => {
    const found = personalInfoWarning(`${name.value}\n${comment.value}`);
    warning.textContent = found
      ? `${found}が含まれています。個人情報やURLは書かないでください（このままでは投稿できません）。`
      : '';
    warning.hidden = !found;
    updateTarget();
  };
  const updateTarget = (): void => {
    const spot = spots.find((item) => item.id === spotSelect.value);
    submit.textContent = spot ? `「${spot.name}」に口コミを投稿する` : '口コミを投稿する';
    submit.disabled = sending || !spot || isSample
      || personalInfoWarning(`${name.value}\n${comment.value}`) !== null;
  };
  name.addEventListener('input', updateWarning);
  comment.addEventListener('input', updateWarning);
  spotSelect.addEventListener('change', () => {
    page = 0;
    formMessage.show('');
    updateTarget();
    void load();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;
    const found = personalInfoWarning(`${name.value}\n${comment.value}`);
    if (found) {
      formMessage.show(`${found}が含まれているため投稿できません。`, true);
      return;
    }
    sending = true;
    spotSelect.disabled = true;
    updateTarget();
    formMessage.show('送信中…');
    try {
      await postJson('/api/reviews', {
        spotId: spotSelect.value,
        displayName: name.value,
        rating: Number(rating.value),
        comment: comment.value,
        visitedAt: visited.value ? `${visited.value}-01` : null,
        website: trap.value,
      });
      name.value = '';
      comment.value = '';
      visited.value = '';
      updateWarning();
      formMessage.show('投稿を受け付けました。確認待ちです。承認されると公開されます。');
    } catch (error) {
      formMessage.show(errorMessage(error), true);
    } finally {
      sending = false;
      spotSelect.disabled = false;
      updateTarget();
    }
  });

  const spotSearch = el('input', 'review-input');
  spotSearch.type = 'search';
  spotSearch.placeholder = 'スポット名で検索（例：浅草寺）';
  const spotSearchButton = button('スポットを検索', async () => {
    const q = spotSearch.value.trim();
    if (!q) return;
    try {
      const result = await loadWithFallback(
        `/api/spots?limit=100&q=${encodeURIComponent(q)}`, 'spots', 'sample-spots.json',
      );
      if (!result.isSample && result.items.length > 0) {
        spots = result.items as Spot[];
        isSample = false;
        spotSelect.replaceChildren(...spots.map((spot) => {
          const option = el('option', '',
            `${spot.name}（${findPrefecture(spot.prefectureCode)?.name ?? spot.prefectureCode}）`);
          option.value = spot.id;
          return option;
        }));
        page = 0;
        updateTarget();
        void load();
        spotMessage.show(`${spots.length}件見つかりました。`);
      } else {
        spotMessage.show('見つかりませんでした。別のキーワードを試してください。', true);
      }
    } catch {
      spotMessage.show('検索できませんでした。', true);
    }
  });
  root.append(
    el('h3', '', '口コミ一覧'),
    field('スポット検索', spotSearch),
    spotSearchButton,
    field('スポット', spotSelect),
    spotMessage.node,
    summary,
    listMessage.node,
    list,
    pages.node,
    el('h3', '', '口コミを投稿'),
    form,
  );

  void (async () => {
    try {
      const result = await loadWithFallback('/api/spots?limit=100&sample=1', 'spots', 'sample-spots.json');
      spots = result.items as Spot[];
      isSample = result.isSample;
      spotSelect.replaceChildren(...spots.map((spot) => {
        const option = el('option', '',
          `${spot.name}（${findPrefecture(spot.prefectureCode)?.name ?? spot.prefectureCode}${spot.municipality === findPrefecture(spot.prefectureCode)?.name ? '' : ` ${spot.municipality}`}）`);
        option.value = spot.id;
        return option;
      }));
      if (isSample) {
        spotMessage.show('現在サンプルデータを表示中のため、口コミの投稿はできません。', true);
      } else if (result.total > spots.length) {
        spotMessage.show(`登録${result.total}件のうち${spots.length}件のスポットを表示しています。`);
      }
      updateTarget();
      await load();
    } catch {
      spotMessage.show('スポット一覧を読み込めませんでした。', true);
    }
  })();

  return root;
}

interface AiCheck {
  result: string;
  note: string;
  checkedAt: string;
}

function parseAiCheck(value: unknown): AiCheck | null {
  const data = (typeof value === 'string'
    ? (() => { try { return JSON.parse(value) as unknown; } catch { return null; } })()
    : value) as { result?: unknown; note?: unknown; checkedAt?: unknown } | null;
  return data && typeof data.result === 'string' && Object.hasOwn(AI_LABELS, data.result)
    ? data as AiCheck
    : null;
}

function adminView(): HTMLElement {
  const root = el('section', 'review-admin');
  const token = el('input', 'review-input');
  token.type = 'password';
  token.autocomplete = 'off';
  token.placeholder = 'ADMIN_TOKEN';
  const status = el('select', 'review-input');
  for (const [value, label] of ADMIN_STATUSES) {
    const option = el('option', '', label);
    option.value = value;
    status.append(option);
  }
  const message = messageArea();
  const list = el('div', 'review-list');
  let page = 0;
  let sequence = 0;

  const load = async (notice = ''): Promise<void> => {
    const current = ++sequence;
    if (!token.value) {
      message.show('管理者トークンを入力してください。', true);
      return;
    }
    message.show('読み込み中…');
    try {
      const query = new URLSearchParams({
        status: status.value, limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE),
      });
      const data = await api<AdminListResponse>(`/api/admin/reviews?${query}`, {
        headers: { Authorization: `Bearer ${token.value}` },
      });
      if (current !== sequence) return;
      if (data.reviews.length === 0 && page > 0) {
        page--;
        return load(notice);
      }
      message.show(notice || `${data.total}件`);
      list.replaceChildren(...data.reviews.map((review) => adminCard(review)));
      pages.update(page, data.total);
      if (data.reviews.length === 0) {
        list.append(el('p', 'review-empty', '該当する口コミはありません。'));
      }
    } catch (error) {
      if (current !== sequence) return;
      list.replaceChildren();
      pages.update(0, 0);
      message.show(
        error instanceof ApiError && error.status === 401
          ? 'トークンが違います。'
          : errorMessage(error),
        true,
      );
    }
  };

  const adminCard = (review: AdminReview): HTMLElement => {
    const statusLabel = ADMIN_STATUSES.find(([value]) => value === review.status)?.[1]
      ?? review.status;
    const card = reviewCard(review);
    card.prepend(el('h4', 'review-spot',
      `#${review.id} ${review.spotName ?? '削除されたスポット'}（${statusLabel}）`));
    if (review.reports.length > 0) {
      const reports = el('div', 'review-reports');
      reports.append(el('h5', '', '通報理由'));
      for (const report of review.reports) {
        reports.append(el('p', 'review-report',
          `${report.reason}（${new Date(report.createdAt).toLocaleString('ja-JP')}）`));
      }
      card.append(reports);
    }
    const check = parseAiCheck(review.aiCheck);
    const aiBox = el('div', `review-ai ${check ? `review-ai-${check.result}` : ''}`);
    aiBox.append(el('h5', '', 'AIチェック'));
    if (check) {
      aiBox.append(
        el('p', 'review-meta', `判定：${AI_LABELS[check.result]}`),
        el('p', 'review-comment', check.note || 'メモなし'),
        el('p', 'review-meta', `記録日時：${new Date(check.checkedAt).toLocaleString('ja-JP')}`),
      );
    } else {
      aiBox.append(el('p', 'review-meta', '未記録'));
    }
    const result = el('select', 'review-input');
    for (const [value, label] of Object.entries(AI_LABELS)) {
      const option = el('option', '', label);
      option.value = value;
      result.append(option);
    }
    if (check) result.value = check.result;
    const note = el('textarea', 'review-input');
    note.rows = 3;
    note.maxLength = 500;
    note.value = check?.note ?? '';
    const aiMessage = messageArea();
    const save = button('AIチェックを保存', async () => {
      save.disabled = true;
      aiMessage.show('保存中…');
      try {
        await postJson(`/api/admin/reviews/${review.id}/ai-check`,
          { result: result.value, note: note.value }, token.value);
        await load('AIチェックを保存しました。');
      } catch (error) {
        save.disabled = false;
        aiMessage.show(errorMessage(error), true);
      }
    });
    aiBox.append(field('判定', result), field('メモ', note), save, aiMessage.node);
    card.append(aiBox);
    const actions = el('div', 'review-actions');
    const act = (label: string, action: 'approve' | 'reject' | 'hide'): void => {
      const node = button(label, async () => {
        for (const child of actions.querySelectorAll('button')) child.disabled = true;
        message.show('処理中…');
        try {
          await postJson(`/api/admin/reviews/${review.id}/${action}`, {}, token.value);
          await load(`#${review.id} を${label}しました。`);
        } catch (error) {
          for (const child of actions.querySelectorAll('button')) child.disabled = false;
          message.show(errorMessage(error), true);
        }
      });
      actions.append(node);
    };
    if (review.status === 'pending') {
      act('承認', 'approve');
      act('却下', 'reject');
    } else if (review.status === 'reported') {
      act('公開を続ける（承認）', 'approve');
      act('非表示にする', 'hide');
    } else if (review.status === 'approved') {
      act('非表示にする', 'hide');
    } else if (review.status === 'hidden') {
      act('公開する（承認）', 'approve');
    } else if (review.status === 'rejected') {
      act('承認する', 'approve');
    }
    card.append(actions);
    return card;
  };

  const pages = pager((delta) => { page += delta; void load(); });
  status.addEventListener('change', () => { page = 0; void load(); });
  root.append(
    field('管理者トークン', token),
    field('状態', status),
    button('読み込む', () => { page = 0; void load(); }),
    message.node,
    list,
    pages.node,
  );
  return root;
}

export function renderReviews(container: HTMLElement): void {
  const root = el('div', 'review-page');
  const tabs = el('div', 'review-tabs');
  const views: [string, HTMLElement][] = [
    ['口コミ一覧・投稿', publicView()],
    ['管理者', adminView()],
  ];
  const buttons = views.map(([label], index) => {
    const node = button(label, () => show(index));
    node.classList.add('review-tab');
    tabs.append(node);
    return node;
  });
  const show = (index: number): void => {
    views.forEach(([, view], i) => { view.hidden = i !== index; });
    buttons.forEach((node, i) => {
      node.classList.toggle('review-tab-active', i === index);
      node.setAttribute('aria-pressed', String(i === index));
    });
  };
  root.append(tabs, ...views.map(([, view]) => view));
  container.replaceChildren(root);
  show(0);
}
